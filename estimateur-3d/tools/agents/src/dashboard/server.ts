/**
 * Local dashboard: a Vite server bound to 127.0.0.1 only, with a small JSON API. Every request must
 * name this host and port (no DNS rebinding), every change needs the token written in the page and
 * a JSON body from the same origin; the server reads nothing outside `dashboard/` and the data
 * folder is never served. Decisions go through the same jobs as the CLI (`approve`, `reject`,
 * `approve-reply`, `reject-reply`).
 */
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import { createServer } from 'vite';
import type { Clock } from '../clock';
import { systemClock } from '../clock';
import type { LoadedConfig } from '../config';
import type { Database } from '../db';
import { openDatabase } from '../db';
import { findJob } from '../jobs/index';
import type { DataStore, RunMode } from '../paths';
import { AGENTS_ROOT } from '../paths';
import { runJob } from '../runner';
import { draftBatches, overview, pendingReplies } from './data';

export const DASHBOARD_DIR = join(AGENTS_ROOT, 'dashboard');
/** Base ports, before the worktree offset: 5356 for `pnpm dashboard`, 5357 for the tests. */
export const DASHBOARD_PORT = 5356;
export const DASHBOARD_TEST_PORT = 5357;

export interface DashboardOptions {
  port: number;
  mode: RunMode;
  store: DataStore;
  config: LoadedConfig;
  clock?: Clock;
}

export interface Dashboard {
  url: string;
  token: string;
  db: Database;
  close(): Promise<void>;
}

const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
};

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage, max = 10_000): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) throw new Error('corps trop long');
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function apiPlugin(options: DashboardOptions, db: Database, token: string): Plugin {
  const hosts = new Set([`127.0.0.1:${options.port}`, `localhost:${options.port}`]);
  const origins = new Set([...hosts].map((host) => `http://${host}`));
  const clock = options.clock ?? systemClock;

  const decide = async (job: string, id: string): Promise<{ status: number; body: unknown }> => {
    const definition = findJob(job);
    if (!definition) return { status: 404, body: { error: 'inconnu' } };
    const result = await runJob({ definition, mode: options.mode, store: options.store, config: options.config, clock, db, options: { id }, log: () => {} });
    const ok = result.record.status === 'ok';
    return { status: ok ? 200 : 409, body: { status: result.record.status, message: ok ? result.summary : (result.record.errors[0]?.message ?? result.summary) } };
  };

  return {
    name: 'e3d-dashboard-api',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
        if (!hosts.has(req.headers.host ?? '')) {
          send(res, 403, { error: 'hôte refusé' });
          return;
        }
        const path = (req.url ?? '/').split('?')[0] ?? '/';
        if (!path.startsWith('/api/')) {
          next();
          return;
        }
        void (async () => {
          try {
            if (req.method === 'GET') {
              if (path === '/api/overview') return send(res, 200, { mode: options.mode, ...overview(db, options.config, clock) });
              if (path === '/api/batches') return send(res, 200, draftBatches(db));
              if (path === '/api/replies') return send(res, 200, pendingReplies(db));
              return send(res, 404, { error: 'inconnu' });
            }
            if (req.method !== 'POST') return send(res, 405, { error: 'méthode refusée' });
            const origin = req.headers.origin;
            const fetchSite = req.headers['sec-fetch-site'];
            if (req.headers['x-e3d-token'] !== token || (origin !== undefined && !origins.has(origin)) || (fetchSite !== undefined && fetchSite !== 'same-origin')) {
              return send(res, 403, { error: 'requête refusée' });
            }
            if (!(req.headers['content-type'] ?? '').startsWith('application/json')) return send(res, 415, { error: 'JSON attendu' });
            await readBody(req);
            const batch = /^\/api\/batches\/([a-z0-9-]{1,80})\/(approve|reject)$/.exec(path);
            if (batch) {
              const { status, body } = await decide(batch[2] === 'approve' ? 'approve' : 'reject', batch[1] as string);
              return send(res, status, body);
            }
            const reply = /^\/api\/replies\/(\d{1,9})\/(approve|reject)$/.exec(path);
            if (reply) {
              const { status, body } = await decide(reply[2] === 'approve' ? 'approve-reply' : 'reject-reply', reply[1] as string);
              return send(res, status, body);
            }
            return send(res, 404, { error: 'inconnu' });
          } catch {
            return send(res, 500, { error: 'erreur interne' });
          }
        })();
      });
    },
    transformIndexHtml(html) {
      return html.replace('<!-- e3d-token -->', `<meta name="e3d-token" content="${token}">`);
    },
  };
}

export async function startDashboard(options: DashboardOptions): Promise<Dashboard> {
  const token = randomBytes(24).toString('hex');
  const db = openDatabase(options.store.databaseFile);
  const server = await createServer({
    configFile: false,
    root: DASHBOARD_DIR,
    appType: 'mpa',
    logLevel: 'warn',
    clearScreen: false,
    envDir: false,
    plugins: [apiPlugin(options, db, token)],
    optimizeDeps: { noDiscovery: true, include: [] },
    server: {
      host: '127.0.0.1',
      port: options.port,
      strictPort: true,
      hmr: false,
      cors: false,
      allowedHosts: ['127.0.0.1', 'localhost'],
      fs: { strict: true, allow: [DASHBOARD_DIR], deny: ['**/data/**', '**/*.sqlite*', '**/.env*'] },
    },
  });
  await server.listen();
  return {
    url: `http://127.0.0.1:${options.port}/`,
    token,
    db,
    async close() {
      await server.close();
      db.close();
    },
  };
}
