/**
 * A prospect demonstration for the tests: manifest as `tools/agents` writes it, for an obviously
 * fictitious company, its build, and a static server of the site root that answers the way Pages would.
 */
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { build } from 'vite';
import { appRoot, parseHeadersFile } from './helpers';

export const PROSPECT_COMPANY = 'Ferronnerie Témoin Fictive';
export const PROSPECT_TOKEN = 'abcdefghijkmnopqrstuvwxy';
export const PROSPECT_HOST = 'demos.exemple.example';

export function fictitiousManifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slug: 'ferronnerie-temoin-fictive',
    url: `https://${PROSPECT_HOST}/d/${PROSPECT_TOKEN}`,
    trade: 'pergola',
    company: { name: PROSPECT_COMPANY },
    colors: { primary: '#2d6a4f', accent: '#e9c46a' },
    logo: null,
    prices: { label: 'prix d’exemple' },
    banner: `Maquette non contractuelle, préparée sans lien avec ${PROSPECT_COMPANY} pour une démonstration. Les montants affichés sont des prix d’exemple.`,
    robots: { meta: 'noindex, nofollow', header: 'noindex, nofollow' },
    createdAt: '2026-12-10T09:00:00.000Z',
    expiresAt: '2027-01-24T09:00:00.000Z',
    ...overrides,
  };
}

/** Builds the demonstration of `manifest` into `out` (site root: `out/d/<token>/`), as it ships. */
export async function buildProspectDemo(options: { manifest: string; out: string; editor: string }): Promise<void> {
  const previous = { ...process.env };
  try {
    process.env.E3D_PROSPECT_DEMO = options.manifest;
    process.env.E3D_PROSPECT_DEMO_OUT = options.out;
    process.env.E3D_PROSPECT_DEMO_EDITOR = options.editor;
    // Vitest sets NODE_ENV to "test": the page under test must be the one that ships.
    process.env.NODE_ENV = 'production';
    await build({ root: appRoot, configFile: join(appRoot, 'vite.config.ts'), logLevel: 'error' });
  } finally {
    for (const key of ['E3D_PROSPECT_DEMO', 'E3D_PROSPECT_DEMO_OUT', 'E3D_PROSPECT_DEMO_EDITOR', 'NODE_ENV']) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

function matchesRule(pattern: string, path: string): boolean {
  const source = pattern
    .split(/(\*|:[A-Za-z]\w*)/)
    .map((part) => (part === '*' ? '.*' : part.startsWith(':') ? '[^/]+' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`^${source}$`).test(path);
}

/** Static server of the site root: `_headers` rules applied, a folder answered by its index, 404.html otherwise. */
export async function serveSite(dir: string, port: number): Promise<Server> {
  const rules = parseHeadersFile(await readFile(join(dir, '_headers'), 'utf8'));
  const server = createServer((request, response) => {
    void (async () => {
      const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
      for (const rule of rules) if (matchesRule(rule.pattern, path)) for (const [name, value] of rule.headers) response.setHeader(name, value);
      const file = normalize(join(dir, path.endsWith('/') ? `${path}index.html` : path));
      const ok = file.startsWith(dir + sep) && path !== '/_headers' && (await stat(file).then((info) => info.isFile(), () => false));
      if (!ok) {
        response.setHeader('Content-Type', TYPES['.html'] ?? '');
        response.writeHead(404).end(await readFile(join(dir, '404.html')));
        return;
      }
      response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
      response.writeHead(200).end(await readFile(file));
    })();
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', done);
  });
  return server;
}

