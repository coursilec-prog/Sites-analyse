/**
 * Local run of the deliverable with `wrangler pages dev`: the same static files, `_headers` and
 * Function as on Pages, in workerd. The outgoing calls of the Function (Turnstile, Brevo, Resend,
 * webhook, Sheet) are sent to a local stand-in by a middleware that exists only in the temporary
 * copy and is never deployed; every other outgoing call is refused. No account, no real service.
 */
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buildPagesVariables } from '@e3d/lead';
import type { ClientConfig } from '@e3d/core';
import { DeliverError, EXIT } from './context';
import { TURNSTILE_DUMMY_TOKEN, TURNSTILE_TEST_SECRET_KEYS } from './defaults';
import type { ClientPaths } from './paths';

/** Compatibility date of the local runtime, supported by the workerd installed with wrangler. */
export const COMPATIBILITY_DATE = '2026-12-01';

/** Fictitious addresses given to the Function locally, routed to the stand-in by the middleware. */
export const LOCAL_WEBHOOK_URL = 'https://webhook.recette-locale.invalid/e3d';
export const LOCAL_SHEET_URL = 'https://sheet.recette-locale.invalid/exec';

export type StubService = 'turnstile' | 'brevo' | 'resend' | 'webhook' | 'sheet' | 'inconnu';

export interface StubCall {
  service: StubService;
  path: string;
  status: number;
  /** What the checks need, without the content of the emails. */
  to?: string[];
  subject?: string;
  attachments?: string[];
  reference?: string | null;
  signed?: boolean;
  tokenAccepted?: boolean;
}

export interface Stub {
  url: string;
  calls: StubCall[];
  close(): Promise<void>;
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((done, fail) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => done(Buffer.concat(chunks).toString('utf8')));
    request.on('error', fail);
  });
}

function json(text: string): Record<string, unknown> {
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Local stand-in for the services the Function calls. It answers like them and records each call. */
export async function startStub(port: number, hostname: string): Promise<Stub> {
  const calls: StubCall[] = [];
  const server: Server = createServer((request, response) => {
    void (async () => {
      const path = request.url ?? '/';
      const text = await readBody(request);
      const reply = (status: number, body: unknown, call: Omit<StubCall, 'path' | 'status'>): void => {
        calls.push({ path, status, ...call });
        response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
      };
      if (request.method !== 'POST') return reply(405, { error: 'method' }, { service: 'inconnu' });
      if (path.startsWith('/turnstile/v0/siteverify')) {
        const form = new URLSearchParams(text);
        const accepted = TURNSTILE_TEST_SECRET_KEYS.includes(form.get('secret') ?? '') && form.get('response') === TURNSTILE_DUMMY_TOKEN;
        // Like Cloudflare: the host name the widget was solved on, the real host of the estimator.
        const answer = accepted ? { success: true, 'error-codes': [], hostname, challenge_ts: new Date().toISOString(), action: '', cdata: '' } : { success: false, 'error-codes': ['invalid-input-response'] };
        return reply(200, answer, { service: 'turnstile', tokenAccepted: accepted });
      }
      if (path.startsWith('/brevo/v3/smtp/email')) {
        const body = json(text);
        const to = Array.isArray(body.to) ? body.to.map((item) => String((item as { email?: unknown }).email ?? '')) : [];
        const attachments = Array.isArray(body.attachment) ? body.attachment.map((item) => String((item as { name?: unknown }).name ?? '')) : [];
        if (!request.headers['api-key']) return reply(401, { code: 'unauthorized' }, { service: 'brevo' });
        return reply(201, { messageId: `<recette-locale-${calls.length + 1}@stub.invalid>` }, { service: 'brevo', to, subject: String(body.subject ?? ''), attachments });
      }
      if (path.startsWith('/resend/emails')) {
        const body = json(text);
        const to = Array.isArray(body.to) ? body.to.map(String) : typeof body.to === 'string' ? [body.to] : [];
        const attachments = Array.isArray(body.attachments) ? body.attachments.map((item) => String((item as { filename?: unknown }).filename ?? '')) : [];
        if (!/^Bearer \S+/.test(String(request.headers.authorization ?? ''))) return reply(401, { name: 'missing_api_key' }, { service: 'resend' });
        return reply(200, { id: `recette-locale-${calls.length + 1}` }, { service: 'resend', to, subject: String(body.subject ?? ''), attachments });
      }
      if (path.startsWith('/webhook/')) {
        return reply(200, { ok: true }, { service: 'webhook', reference: String(request.headers['x-e3d-reference'] ?? '') || null, signed: /^sha256=[0-9a-f]{64}$/.test(String(request.headers['x-e3d-signature'] ?? '')) });
      }
      if (path.startsWith('/sheet/')) return reply(200, { ok: true }, { service: 'sheet' });
      return reply(404, { error: 'unknown' }, { service: 'inconnu' });
    })().catch(() => response.writeHead(500).end());
  });
  await new Promise<void>((done, fail) => {
    server.once('error', (error: NodeJS.ErrnoException) =>
      fail(error.code === 'EADDRINUSE' ? new DeliverError(`Port ${port} déjà occupé : un autre serveur tourne (E3D_PORT_OFFSET décale les ports).`, EXIT.refused) : error),
    );
    server.listen(port, '127.0.0.1', () => done());
  });
  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    close: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}

/**
 * Middleware of the local copy only. `fetch` is looked up on the global object at each call by
 * `@e3d/lead`, so replacing it routes the calls of the Function without touching its code.
 */
export const LOCAL_MIDDLEWARE = `// Recette locale seulement : ce fichier n'existe que dans la copie temporaire, il n'est jamais déployé.
const ROUTES = [
  ['https://challenges.cloudflare.com/turnstile/', '/turnstile/'],
  ['https://api.brevo.com/', '/brevo/'],
  ['https://api.resend.com/', '/resend/'],
  ['${LOCAL_WEBHOOK_URL}', '/webhook/e3d'],
  ['${LOCAL_SHEET_URL}', '/sheet/exec'],
];
let installed = false;
function install(stub) {
  const original = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const request = new Request(input, init);
    for (const [from, to] of ROUTES) {
      if (request.url === from || request.url.startsWith(from)) {
        return original(new Request(stub + to + request.url.slice(from.length), request));
      }
    }
    console.log('recette locale : sortie refusée vers ' + new URL(request.url).host);
    return Promise.reject(new Error('sortie refusée en recette locale'));
  };
}
export async function onRequest(context) {
  if (!installed) {
    install(context.env.E3D_LOCAL_STUB);
    installed = true;
  }
  return context.next();
}
`;

export interface LocalSite {
  dir: string;
  /** Origin the estimator is served from, and the only one the Function accepts. */
  origin: string;
  remove(): void;
}

/** Temporary copy of the deliverable, plus the middleware and the local variables (fictitious values). */
export function prepareLocalSite(paths: ClientPaths, config: ClientConfig, leadFrom: string, origin: string, stubUrl: string): LocalSite {
  const dir = mkdtempSync(join(tmpdir(), `e3d-recette-${config.clientId}-`));
  cpSync(paths.dist, join(dir, 'dist'), { recursive: true });
  cpSync(paths.functionsDir, join(dir, 'functions'), { recursive: true });
  writeFileSync(join(dir, 'functions/_middleware.js'), LOCAL_MIDDLEWARE);
  const { vars, secrets } = buildPagesVariables(config, { leadFrom });
  const values: Record<string, string> = { ...(vars as Record<string, string>), ALLOWED_ORIGINS: origin, E3D_LOCAL_STUB: stubUrl };
  if (vars.WEBHOOK_URL) values.WEBHOOK_URL = LOCAL_WEBHOOK_URL;
  const local: Record<string, string> = {
    TURNSTILE_SECRET_KEY: TURNSTILE_TEST_SECRET_KEYS[0] ?? '',
    IP_SALT: randomBytes(16).toString('hex'),
    BREVO_API_KEY: 'cle-factice-recette-locale',
    RESEND_API_KEY: 'cle-factice-recette-locale',
    WEBHOOK_SECRET: randomBytes(16).toString('hex'),
    SHEET_URL: LOCAL_SHEET_URL,
  };
  for (const name of secrets) values[name] = local[name] ?? '';
  writeFileSync(join(dir, '.dev.vars'), `${Object.entries(values).map(([key, value]) => `${key}=${dotenvValue(key, value)}`).join('\n')}\n`, { mode: 0o600 });
  return { dir, origin, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

/** A value of `.dev.vars`: single quotes keep it literal; a value that cannot be quoted is refused. */
function dotenvValue(key: string, value: string): string {
  if (/[\r\n]/.test(value)) throw new DeliverError(`Variable ${key} : retour à la ligne refusé.`);
  if (!value.includes("'")) return `'${value}'`;
  if (!value.includes('"')) return `"${value}"`;
  throw new DeliverError(`Variable ${key} : guillemets simples et doubles à la fois, valeur refusée.`);
}

export interface PagesDev {
  url: string;
  pid: number;
  output(): string;
  stop(): Promise<void>;
}

export function wranglerBin(): string {
  return join(dirname(createRequire(import.meta.url).resolve('wrangler/package.json')), 'bin/wrangler.js');
}

/** Environment of wrangler for a local run: no account, no token, no telemetry, no download. */
export function localWranglerEnv(env: Readonly<Record<string, string | undefined>>, logDir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || /^(?:CLOUDFLARE_|CF_)/.test(key)) continue;
    out[key] = value;
  }
  return { ...out, CLOUDFLARE_CF_FETCH_ENABLED: 'false', WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: logDir, NO_COLOR: '1', FORCE_COLOR: '0' };
}

async function waitFor(url: string, child: ChildProcess, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new DeliverError(`wrangler pages dev s'est arrêté (code ${child.exitCode}).`, EXIT.refused);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      await response.arrayBuffer();
      if (response.status < 500) return;
    } catch {
      // not ready yet
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new DeliverError(`wrangler pages dev ne répond pas sur ${url} après ${Math.round(timeoutMs / 1000)} s.`, EXIT.refused);
}

/** Starts `wrangler pages dev` on the local copy, in its own process group so that it stops with its workerd. */
export async function startPagesDev(site: LocalSite, options: { port: number; inspectorPort: number; env: Readonly<Record<string, string | undefined>> }): Promise<PagesDev> {
  const logDir = join(site.dir, 'logs');
  mkdirSync(logDir, { recursive: true });
  const child = spawn(
    process.execPath,
    [
      wranglerBin(), 'pages', 'dev', 'dist',
      '--ip', '127.0.0.1', '--port', String(options.port), '--inspector-port', String(options.inspectorPort),
      '--compatibility-date', COMPATIBILITY_DATE, '--show-interactive-dev-session=false', '--persist-to', join(site.dir, 'etat'),
    ],
    { cwd: site.dir, env: localWranglerEnv(options.env, logDir), stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  );
  let output = '';
  child.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
  child.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
  const pid = child.pid ?? 0;
  const stop = async (): Promise<void> => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = new Promise<void>((done) => child.once('exit', () => done()));
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
    const timer = setTimeout(() => {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        // already gone
      }
    }, 5000);
    await exited;
    clearTimeout(timer);
  };
  const url = `http://127.0.0.1:${options.port}`;
  try {
    await waitFor(`${url}/`, child, 90_000);
  } catch (error) {
    await stop();
    if (error instanceof DeliverError) throw new DeliverError(error.message, error.exitCode, output.trim().split('\n').slice(-10));
    throw error;
  }
  return { url, pid, output: () => output, stop };
}

/** The `.dev.vars` written for the local run, names only (for the report). */
export function localVariableNames(site: LocalSite): string[] {
  return readFileSync(join(site.dir, '.dev.vars'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('=')[0] ?? '');
}
