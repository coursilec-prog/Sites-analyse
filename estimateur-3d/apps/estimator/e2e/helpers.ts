/**
 * Shared tools of the end-to-end tests: the four demonstrations are built once, each build is
 * served by a small static server that applies its `_headers` file (content policy included),
 * and every page is opened with all third-party requests intercepted.
 */
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import type { Browser, BrowserContext, Page, Route } from 'playwright';

export const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const buildRoot = join(appRoot, 'node_modules/.cache/e3d-e2e');
export const shotsRoot = join(appRoot, 'e2e/shots');

export interface Demo {
  id: string;
  trade: string;
  port: number;
}

/**
 * Every port of the suite is shifted by `E3D_PORT_OFFSET` (0 by default), so that several checkouts
 * can run their tests at the same time on one machine.
 */
export const PORT_OFFSET = Number(process.env.E3D_PORT_OFFSET ?? 0);

/** Ports 5332 to 5335 (plus the offset): one static server per demonstration. */
export const DEMOS: readonly Demo[] = [
  { id: 'demo-pergola', trade: 'pergola', port: 5332 + PORT_OFFSET },
  { id: 'demo-carport', trade: 'carport', port: 5333 + PORT_OFFSET },
  { id: 'demo-veranda', trade: 'veranda', port: 5334 + PORT_OFFSET },
  { id: 'demo-cloture', trade: 'cloture', port: 5335 + PORT_OFFSET },
  { id: 'demo-pac', trade: 'pac', port: 5342 + PORT_OFFSET },
  { id: 'demo-climatisation', trade: 'climatisation', port: 5343 + PORT_OFFSET },
  { id: 'demo-photovoltaique', trade: 'photovoltaique', port: 5344 + PORT_OFFSET },
  { id: 'demo-immobilier', trade: 'immobilier', port: 5345 + PORT_OFFSET },
  { id: 'demo-terrasse', trade: 'terrasse', port: 5340 + PORT_OFFSET },
  { id: 'demo-piscine', trade: 'piscine', port: 5341 + PORT_OFFSET },
  { id: 'demo-menuiseries', trade: 'menuiseries', port: 5348 + PORT_OFFSET },
  { id: 'demo-cuisine', trade: 'cuisine', port: 5349 + PORT_OFFSET },
  { id: 'demo-salle-de-bain', trade: 'salle-de-bain', port: 5350 + PORT_OFFSET },
  { id: 'demo-extension', trade: 'extension', port: 5346 + PORT_OFFSET },
  { id: 'demo-toiture', trade: 'toiture', port: 5347 + PORT_OFFSET },
];

/**
 * Variants of the pergola demonstration, built from a temporary copy of its configuration to
 * exercise the settings and the field types no demonstration of the repository uses
 * (ports 5336 to 5338).
 */
export const VARIANTS: readonly Demo[] = [
  { id: 'demo-sans-prix', trade: 'pergola', port: 5336 + PORT_OFFSET },
  { id: 'demo-prix-apres-contact', trade: 'pergola', port: 5337 + PORT_OFFSET },
  { id: 'demo-tous-champs', trade: 'pergola', port: 5338 + PORT_OFFSET },
];

/** Fictitious phone number (range reserved for fiction) and booking page of the second variant. */
export const VARIANT_PHONE = '01 99 00 56 78';
export const VARIANT_BOOKING = 'https://rendez-vous.entreprise-demo.example/visite';

export const originOf = (demo: Demo): string => `http://127.0.0.1:${demo.port}`;
export const distOf = (demo: Demo): string => join(buildRoot, demo.id);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/** Parses a Pages `_headers` file: path pattern -> header lines. */
export function parseHeadersFile(text: string): { pattern: string; headers: [string, string][] }[] {
  const blocks: { pattern: string; headers: [string, string][] }[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) {
      blocks.push({ pattern: line.trim(), headers: [] });
      continue;
    }
    const index = line.indexOf(':');
    const block = blocks[blocks.length - 1];
    if (block && index > 0) block.headers.push([line.slice(0, index).trim(), line.slice(index + 1).trim()]);
  }
  return blocks;
}

function matches(pattern: string, path: string): boolean {
  return pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : pattern === path;
}

/** Serves a built `dist` the way Pages does: static files, `_headers` applied, nothing else. */
export async function serveDist(dir: string, port: number): Promise<Server> {
  const rules = parseHeadersFile(await readFile(join(dir, '_headers'), 'utf8'));
  const server = createServer((request, response) => {
    void (async () => {
      const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
      const file = normalize(join(dir, path === '/' ? 'index.html' : path));
      if (!file.startsWith(dir + sep) || path === '/_headers' || request.method !== 'GET') {
        response.writeHead(404).end('Not found');
        return;
      }
      try {
        if (!(await stat(file)).isFile()) throw new Error('not a file');
        const body = await readFile(file);
        response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
        for (const rule of rules) {
          if (matches(rule.pattern, path)) for (const [name, value] of rule.headers) response.setHeader(name, value);
        }
        response.writeHead(200).end(body);
      } catch {
        response.writeHead(404).end('Not found');
      }
    })();
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', done);
  });
  return server;
}

export function closeServer(server: Server): Promise<void> {
  return new Promise((done) => {
    server.closeAllConnections();
    server.close(() => done());
  });
}

/** Software WebGL, so that the 3D view really renders in the headless browser. */
export const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export function launch(options: { webgl?: boolean } = {}): Promise<Browser> {
  return chromium.launch({ args: options.webgl === false ? ['--disable-gpu', '--disable-3d-apis'] : WEBGL_ARGS });
}

/** Stand-in for the anti-robot script: the real one is never fetched during the tests. */
export const FAKE_TURNSTILE = `
(() => {
  const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
  const widgets = new Map();
  let next = 0;
  window.__turnstileRenders = 0;
  window.turnstile = {
    render(container, options) {
      const id = 'fake-' + (next += 1);
      window.__turnstileRenders += 1;
      const box = document.createElement('div');
      box.textContent = 'Vérification anti-robot (simulée pour les tests)';
      box.style.cssText = 'display:flex;align-items:center;height:65px;padding:0 16px;border:1px solid #c9ccd1;border-radius:6px;background:#fafafa;font:14px system-ui,sans-serif;color:#333';
      container.append(box);
      widgets.set(id, options);
      setTimeout(() => options.callback(TOKEN), 30);
      return id;
    },
    reset(id) {
      const options = widgets.get(id);
      if (options) setTimeout(() => options.callback(TOKEN), 30);
    },
    remove(id) {
      widgets.delete(id);
    },
  };
})();
`;

export interface Watch {
  /** Console messages of level error, and uncaught page errors. */
  errors: string[];
  /** Every request that left the origin of the page, intercepted or not. */
  external: string[];
  /** Bodies posted to `/api/lead`. */
  leads: unknown[];
}

export type LeadReply = (attempt: number, body: unknown) => { status: number; body: unknown; delayMs?: number } | 'abort';

export interface OpenOptions {
  /** `fake` (default): local stand-in. `blocked`: the script request fails. */
  turnstile?: 'fake' | 'blocked';
  /** Answer of the intercepted `/api/lead`. Default: 200 with a reference. */
  lead?: LeadReply | undefined;
  /** Lets `/api/lead` reach the server of the page (the simulated endpoint of the dev server). */
  passLead?: boolean;
  viewport?: { width: number; height: number };
  deviceScaleFactor?: number;
  reducedMotion?: boolean;
}

export const OK_REFERENCE = 'EST-261210-TESTAB';
export const leadOk: LeadReply = () => ({ status: 200, body: { ok: true, reference: OK_REFERENCE } });

/**
 * A fresh context and page on `url`, with the watchers in place. Nothing leaves the machine:
 * the anti-robot script is replaced or blocked, any other external request is aborted and recorded.
 */
export async function open(browser: Browser, url: string, options: OpenOptions = {}): Promise<{ context: BrowserContext; page: Page; watch: Watch }> {
  const context = await browser.newContext({
    viewport: options.viewport ?? { width: 1280, height: 800 },
    deviceScaleFactor: options.deviceScaleFactor ?? 1,
    locale: 'fr-FR',
    reducedMotion: options.reducedMotion ? 'reduce' : 'no-preference',
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const watch: Watch = { errors: [], external: [], leads: [] };
  const origin = new URL(url).origin;
  let attempt = 0;

  await context.route('**/*', async (route: Route) => {
    const request = route.request();
    const target = new URL(request.url());
    if (target.origin === origin) {
      if (target.pathname === '/api/lead' && request.method() === 'POST' && !options.passLead) {
        attempt += 1;
        let body: unknown = null;
        try {
          body = request.postDataJSON() as unknown;
        } catch {
          body = null;
        }
        watch.leads.push(body);
        const reply = (options.lead ?? leadOk)(attempt, body);
        if (reply === 'abort') {
          await route.abort('connectionfailed');
          return;
        }
        if (reply.delayMs) await new Promise((done) => setTimeout(done, reply.delayMs));
        await route.fulfill({ status: reply.status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(reply.body) });
        return;
      }
      await route.continue();
      return;
    }
    if (target.protocol === 'data:' || target.protocol === 'blob:') {
      await route.continue();
      return;
    }
    watch.external.push(request.url());
    if (target.origin === 'https://challenges.cloudflare.com' && options.turnstile !== 'blocked') {
      await route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: FAKE_TURNSTILE });
      return;
    }
    await route.abort('blockedbyclient');
  });

  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') watch.errors.push(message.text());
  });
  page.on('pageerror', (error) => watch.errors.push(`pageerror: ${error.message}`));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('.app');
  return { context, page, watch };
}

/** Waits for the 3D view to be either rendered or replaced by its fallback. */
export async function sceneSettled(page: Page): Promise<string> {
  await page.waitForSelector('.scene[data-status="ready"], .scene[data-status="fallback"]', { timeout: 30_000 });
  return (await page.getAttribute('.scene', 'data-status')) ?? '';
}

/**
 * Answers what a step still needs, without knowing the trade: an empty postcode gets a value,
 * a question with no selected option gets its first one.
 */
export async function answerStep(page: Page): Promise<void> {
  for (const input of await page.locator('.step .input--postcode').all()) {
    if ((await input.inputValue()) === '') await input.fill('69003');
  }
  const groups = page.locator('.step fieldset.field');
  for (let index = 0; index < (await groups.count()); index += 1) {
    const group = groups.nth(index);
    const radios = group.locator('input[type="radio"]');
    if ((await radios.count()) > 0 && (await group.locator('input[type="radio"]:checked').count()) === 0) {
      await radios.first().check({ force: true });
    }
  }
}

/** Goes from the first step to the result, answering only what is required. */
export async function reachResult(page: Page): Promise<void> {
  for (let guard = 0; guard < 12; guard += 1) {
    if ((await page.getAttribute('.app', 'data-view')) !== 'config') return;
    const step = await page.getAttribute('.app', 'data-step');
    await answerStep(page);
    await page.locator('.step__nav button[type="submit"]').click();
    await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step, { timeout: 10_000 });
  }
  throw new Error('result not reached');
}

export interface ContactInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  message?: string;
  consent?: boolean;
}

/** Obviously fictitious identity, on a reserved domain. */
export const TEST_CONTACT: Required<ContactInput> = {
  firstName: 'Camille',
  lastName: 'Exemple-Test',
  email: 'camille.exemple-test@courriel.example',
  phone: '01 99 00 12 34',
  message: 'Message de test automatique.',
  consent: true,
};

export async function fillContact(page: Page, contact: ContactInput = TEST_CONTACT): Promise<void> {
  if (contact.firstName !== undefined) await page.fill('#e3d-contact-firstName', contact.firstName);
  if (contact.lastName !== undefined) await page.fill('#e3d-contact-lastName', contact.lastName);
  if (contact.email !== undefined) await page.fill('#e3d-contact-email', contact.email);
  if (contact.phone !== undefined) await page.fill('#e3d-contact-phone', contact.phone);
  if (contact.message !== undefined) await page.fill('#e3d-contact-message', contact.message);
  if (contact.consent) await page.check('#e3d-consent-recontact');
}
