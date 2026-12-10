/**
 * Local stand-in for Cloudflare Pages, for development and tests: static files only, clean URLs
 * (`/tarif` -> `/tarif/`), `404.html`, the `_headers` file applied, gzip when the browser accepts it.
 * One server can serve several roots, picked by host name (one host per demonstration).
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.xml']);

export interface HeaderRule {
  pattern: string;
  headers: [string, string][];
}

/** Parses a Pages `_headers` file: a path pattern, then indented `Name: value` lines. */
export function parseHeadersFile(text: string): HeaderRule[] {
  const rules: HeaderRule[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      rules.push({ pattern: line.trim(), headers: [] });
      continue;
    }
    const index = line.indexOf(':');
    const rule = rules[rules.length - 1];
    if (rule && index > 0) rule.headers.push([line.slice(0, index).trim(), line.slice(index + 1).trim()]);
  }
  return rules;
}

export function ruleMatches(pattern: string, path: string): boolean {
  return pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : pattern === path;
}

/** Headers of a path: every matching rule, in file order (a later rule overrides a header of an earlier one). */
export function headersFor(rules: readonly HeaderRule[], path: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const rule of rules) {
    if (ruleMatches(rule.pattern, path)) for (const [name, value] of rule.headers) result.set(name.toLowerCase(), value);
  }
  return result;
}

export type ApiHandler = (request: IncomingMessage, response: ServerResponse) => void;

export interface StaticServerOptions {
  port: number;
  /** Folder served for a request, from its host name (`demo-pergola.localhost`), or null for a 404. */
  rootFor: (hostname: string) => string | null;
  /** Dynamic routes of development (`/api/contact`), by exact path. */
  api?: Record<string, ApiHandler>;
}

interface Resolved {
  file: string;
  status: number;
  redirect?: string;
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** Same lookup as Pages for a static project: exact file, folder index, clean URL redirect, 404 page. */
function resolvePath(root: string, path: string, search: string): Resolved | null {
  const target = normalize(join(root, path));
  if (target !== root && !target.startsWith(root + sep)) return null;
  if (path.endsWith('/')) {
    const index = join(target, 'index.html');
    if (isFile(index)) return { file: index, status: 200 };
  } else {
    if (isFile(target) && !path.endsWith('.html')) return { file: target, status: 200 };
    if (isFile(join(target, 'index.html'))) return { file: '', status: 308, redirect: `${path}/${search}` };
    if (path.endsWith('/index.html')) return { file: '', status: 308, redirect: `${path.slice(0, -'index.html'.length)}${search}` };
  }
  const notFound = join(root, '404.html');
  return isFile(notFound) ? { file: notFound, status: 404 } : null;
}

export async function startStaticServer(options: StaticServerOptions): Promise<Server> {
  const rulesCache = new Map<string, HeaderRule[]>();
  const rulesOf = (root: string): HeaderRule[] => {
    let rules = rulesCache.get(root);
    if (!rules) {
      const file = join(root, '_headers');
      rules = existsSync(file) ? parseHeadersFile(readFileSync(file, 'utf8')) : [];
      rulesCache.set(root, rules);
    }
    return rules;
  };

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', 'http://localhost');
      const handler = options.api?.[url.pathname];
      if (handler) {
        handler(request, response);
        return;
      }
      const hostname = (request.headers.host ?? '').replace(/:\d+$/, '').toLowerCase();
      const root = options.rootFor(hostname);
      const path = decodeURIComponent(url.pathname);
      if (!root || path.split('/').some((part) => part.startsWith('_'))) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
        return;
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { allow: 'GET, HEAD' }).end();
        return;
      }
      // Rules are read once per root and server: tests rebuild into a fresh folder, never in place.
      const resolved = resolvePath(root, path, url.search);
      if (!resolved) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
        return;
      }
      if (resolved.redirect) {
        response.writeHead(resolved.status, { location: resolved.redirect }).end();
        return;
      }
      const extension = extname(resolved.file);
      // `readFile` of `node:fs/promises`: the `node:fs` typings of `packages/legal` only declare the text form of `readFileSync`.
      let body = await readFile(resolved.file);
      const headers: Record<string, string> = { 'content-type': TYPES[extension] ?? 'application/octet-stream' };
      for (const [name, value] of headersFor(rulesOf(root), resolved.status === 404 ? '/404.html' : path)) headers[name] = value;
      if (COMPRESSIBLE.has(extension) && /\bgzip\b/.test(String(request.headers['accept-encoding'] ?? ''))) {
        body = gzipSync(body, { level: 9 });
        headers['content-encoding'] = 'gzip';
        headers.vary = 'Accept-Encoding';
      }
      headers['content-length'] = String(body.length);
      response.writeHead(resolved.status, headers);
      response.end(request.method === 'HEAD' ? undefined : body);
    } catch {
      if (!response.headersSent) response.writeHead(400).end();
    }
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(options.port, '127.0.0.1', () => done());
  });
  return server;
}

export function stopServer(server: Server): Promise<void> {
  return new Promise((done) => {
    server.closeAllConnections();
    server.close(() => done());
  });
}
