import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as viteBuild, defineConfig, runnerImport } from 'vite';
import type { Plugin } from 'vite';
import { tradeRegistries } from './build/trades';

const appRoot = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(appRoot, '../..');
const embedRoot = resolve(repoRoot, 'packages/embed');
const VIRTUAL_ID = 'virtual:e3d-client';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const MAX_BODY = 512 * 1024;

type BuildSupport = typeof import('./build/client');

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((done, fail) => {
    let size = 0;
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        fail(new Error('body too large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => done(Buffer.concat(chunks).toString('utf8')));
    request.on('error', fail);
  });
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(body));
}

/**
 * One build per client: `E3D_CLIENT=<id>` picks `configs/clients/<id>/config.json`.
 * The config and its trade template are validated here; an invalid one fails the build.
 */
function e3dClient(): Plugin[] {
  const clientId = process.env.E3D_CLIENT?.trim() || 'demo-pergola';
  // Client configurations may live outside this repository: `E3D_CONFIG_ROOT` is the folder that holds `configs/`.
  const configRoot = process.env.E3D_CONFIG_ROOT?.trim() ? resolve(process.env.E3D_CONFIG_ROOT.trim()) : repoRoot;
  let support: BuildSupport;
  let loaded: ReturnType<BuildSupport['loadClientBuild']>;
  let isBuild = false;

  const client: Plugin = {
    name: 'e3d-client',
    config(_config, env) {
      isBuild = env.command === 'build';
      // Files a client ships as they are (its logo) live in `configs/clients/<id>/public`.
      const clientPublic = resolve(configRoot, 'configs/clients', clientId, 'public');
      return { publicDir: /^[a-z0-9][a-z0-9-]{1,62}$/.test(clientId) && existsSync(clientPublic) ? clientPublic : false };
    },
    async buildStart() {
      // The build helpers are TypeScript importing the workspace packages: Vite's runner loads them.
      support = (await runnerImport<BuildSupport>(resolve(appRoot, 'build/client.ts'), { root: appRoot, logLevel: 'error' })).module;
      try {
        loaded = support.loadClientBuild(clientId, configRoot);
      } catch (error) {
        this.error(error instanceof Error ? error.message : String(error));
      }
      for (const warning of loaded.warnings) this.warn(`[${clientId}] ${warning}`);
      if (isBuild) {
        // The iframe loader is built from its own package, then shipped next to the page.
        await viteBuild({ root: embedRoot, configFile: resolve(embedRoot, 'vite.config.ts'), logLevel: 'warn' });
      }
    },
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },
    load(id) {
      if (id !== RESOLVED_ID) return null;
      return [
        `export const template = ${JSON.stringify(loaded.template)};`,
        `export const client = ${JSON.stringify(loaded.publicClient)};`,
        `export const turnstileSiteKey = ${JSON.stringify(loaded.turnstileSiteKey)};`,
      ].join('\n');
    },
    transformIndexHtml: {
      // Before Vite reads the page, so that the inline theme goes through its CSS pipeline.
      order: 'pre',
      handler(html) {
      const values: Record<string, string> = {
        title: escapeHtml(loaded.page.title),
        description: escapeHtml(loaded.page.description),
        noscript: escapeHtml(loaded.page.noScript),
        themeColor: escapeHtml(loaded.page.themeColor),
        // Colours and font names only, checked at load: safe inside a style element.
        themeCss: loaded.page.themeCss,
      };
      return html.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);
      },
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: loaded.headers });
      // Read by the Function (`ASSETS`) to recompute each lead with the data of this very page.
      this.emitFile({ type: 'asset', fileName: loaded.estimatorData.fileName, source: loaded.estimatorData.source });
      this.emitFile({ type: 'asset', fileName: 'embed.js', source: readFileSync(resolve(embedRoot, 'dist/embed.js')) });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: loaded.robots });
    },
    configureServer(server) {
      // Development only: `/api/lead` is simulated, nothing is sent anywhere.
      // `?lead=fail` (502) or `?lead=slow` (delayed success) on the page address picks the scenario.
      server.middlewares.use('/api/lead', (request, response) => {
        if (request.method !== 'POST') {
          sendJson(response, 405, { ok: false, error: 'invalid' });
          return;
        }
        let mode: 'ok' | 'fail' | 'slow' = 'ok';
        try {
          const wanted = new URL(request.headers.referer ?? '', 'http://localhost').searchParams.get('lead');
          if (wanted === 'fail' || wanted === 'slow') mode = wanted;
        } catch {
          mode = 'ok';
        }
        readBody(request)
          .then((text) => {
            let body: unknown = null;
            try {
              body = JSON.parse(text);
            } catch {
              body = null;
            }
            const answer = support.devLeadAnswer(body, mode);
            setTimeout(() => sendJson(response, answer.status, answer.body), mode === 'slow' ? 6000 : 400);
          })
          .catch(() => sendJson(response, 400, { ok: false, error: 'invalid' }));
      });
    },
  };
  // Production build: each trade registry keeps only the trade of this client (build/trades.ts).
  return [client, tradeRegistries(() => loaded.template)];
}

/** Shifts the dev and preview ports, so that several checkouts can run side by side. */
const PORT_OFFSET = Number(process.env.E3D_PORT_OFFSET ?? 0);

export default defineConfig({
  root: appRoot,
  plugins: [e3dClient()],
  // One Pages project per client: the estimator is served from the root of its own host.
  base: '/',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  server: { port: 5331 + PORT_OFFSET, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5332 + PORT_OFFSET, strictPort: true, host: '127.0.0.1' },
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
    // The 3D chunk is loaded on demand and held to its own gzip budget (tests/build.test.ts, scripts/size.mjs).
    chunkSizeWarningLimit: 700,
  },
});
