// Shared helpers of the Playwright scripts: start the Vite bench, launch Chromium with WebGL.
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');

export const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PORT = Number(process.env.BENCH_PORT ?? 5311);
export const ORIGIN = `http://127.0.0.1:${PORT}`;

/** Software WebGL for headless runs (no GPU in CI containers). */
export const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export async function startBench() {
  const server = await createServer({
    configFile: resolve(packageDir, 'vite.config.ts'),
    root: resolve(packageDir, 'dev'),
    logLevel: 'warn',
    server: { port: PORT, strictPort: true, host: '127.0.0.1' },
  });
  await server.listen();
  return server;
}

export function benchUrl(preset, params = {}, extra = {}) {
  const query = new URLSearchParams({ preset, p: JSON.stringify(params), ...extra });
  return `${ORIGIN}/?${query}`;
}

/** Opens the bench and waits for the first frame. Console errors are collected in `page.errors`. */
export async function openBench(browser, url, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.dpr ?? 1 });
  const page = await context.newPage();
  page.errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') page.errors.push(message.text());
  });
  page.on('pageerror', (error) => page.errors.push(String(error)));
  await page.goto(url);
  await page.evaluate(() => window.__bench.ready);
  await settle(page);
  return page;
}

/** Waits until the render-on-demand loop has gone idle (animations finished). */
export async function settle(page, quietMs = 250) {
  await page.evaluate(
    (quiet) =>
      new Promise((done) => {
        let last = -1;
        let since = performance.now();
        const check = () => {
          const frames = window.__bench.stats()?.frames ?? 0;
          const now = performance.now();
          if (frames !== last) {
            last = frames;
            since = now;
          }
          if (now - since >= quiet) done();
          else setTimeout(check, 50);
        };
        check();
      }),
    quietMs,
  );
}
