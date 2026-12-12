/**
 * Serves a built demonstration site (`data/demos/<slug>/site/`) on 127.0.0.1, the way Pages would:
 * static files only, the rules of `_headers` applied (placeholders and splats included), a folder
 * answered by its `index.html`, `404.html` for anything else. For the local preview and the video:
 * nothing here is reachable from another machine, and nothing is deployed.
 */
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

/** Read by Pages, never served. */
const PAGES_FILES = new Set(['/_headers', '/_redirects', '/_routes.json', '/_worker.js']);

export interface HeaderRule {
  pattern: string;
  headers: [string, string][];
}

/** Parses a Pages `_headers` file: path pattern, then indented `Name: value` lines. */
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

/** `/d/:token/assets/*` matches `/d/abc/assets/x.js`: a placeholder is one segment, a splat anything. */
export function matchesRule(pattern: string, path: string): boolean {
  const source = pattern
    .split(/(\*|:[A-Za-z]\w*)/)
    .map((part) => (part === '*' ? '.*' : part.startsWith(':') ? '[^/]+' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`^${source}$`).test(path);
}

export interface ServedSite {
  /** `http://127.0.0.1:<port>` */
  origin: string;
  close(): Promise<void>;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

export async function serveSite(dir: string, port: number): Promise<ServedSite> {
  const root = resolve(dir);
  const rules = parseHeadersFile(await readFile(join(root, '_headers'), 'utf8'));
  const server = createServer((request, response) => {
    void (async () => {
      let path: string;
      try {
        path = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      } catch {
        response.writeHead(400).end();
        return;
      }
      const apply = (target: string): void => {
        for (const rule of rules) if (matchesRule(rule.pattern, target)) for (const [name, value] of rule.headers) response.setHeader(name, value);
      };
      const notFound = async (): Promise<void> => {
        apply(path);
        const page = join(root, '404.html');
        if (await isFile(page)) {
          response.setHeader('Content-Type', TYPES['.html'] ?? 'text/html');
          response.writeHead(404).end(await readFile(page));
        } else {
          response.writeHead(404).end('Not found');
        }
      };
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405).end();
        return;
      }
      const file = normalize(join(root, path));
      if ((file !== root && !file.startsWith(root + sep)) || PAGES_FILES.has(path)) {
        await notFound();
        return;
      }
      let target = file;
      if (path.endsWith('/')) target = join(file, 'index.html');
      else if (await isDirectory(file)) {
        // Like Pages: a folder is only answered under its address with a final slash.
        response.writeHead(308, { Location: `${path}/` }).end();
        return;
      }
      if (!(await isFile(target))) {
        await notFound();
        return;
      }
      apply(path);
      response.setHeader('Content-Type', TYPES[extname(target)] ?? 'application/octet-stream');
      response.writeHead(200).end(request.method === 'HEAD' ? undefined : await readFile(target));
    })().catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', done);
  });
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}
