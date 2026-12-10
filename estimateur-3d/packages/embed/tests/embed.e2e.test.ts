/**
 * Real-browser test: a host page and the estimator on two different origins (two local servers),
 * plus a third origin playing the attacker. It runs the built `dist/embed.js` and the real child code.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { type Browser, chromium, type Frame, type Page } from 'playwright';
import { build } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

/** Shifted by `E3D_PORT_OFFSET`, so that several checkouts can run their tests at the same time. */
const PORT_OFFSET = Number(process.env.E3D_PORT_OFFSET ?? 0);
const HOST_PORT = 5321 + PORT_OFFSET;
const CHILD_PORT = 5322 + PORT_OFFSET;
const ROGUE_PORT = 5323 + PORT_OFFSET;
const HOST = `http://127.0.0.1:${HOST_PORT}`;
const CHILD = `http://127.0.0.1:${CHILD_PORT}`;
const ROGUE = `http://127.0.0.1:${ROGUE_PORT}`;

const root = fileURLToPath(new URL('..', import.meta.url));
const embedPath = `${root}dist/embed.js`;
const cacheDir = `${root}node_modules/.cache/e3d-embed-e2e`;

/** What the estimator considers an allowed parent; a test can change it before loading a page. */
let allowedParents: string[] = [HOST];
let embedJs = '';
let childJs = '';
let browser: Browser;
let page: Page;
const servers: Server[] = [];

const html = (body: string, head = ''): string =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Test</title>${head}</head><body>${body}</body></html>`;

const SNIPPET = `<div id="estimateur"></div><script src="${CHILD}/embed.js" data-target="#estimateur" async></script>`;

const hostPages: Record<string, string> = {
  '/': html(`<h1>Site hôte</h1>${SNIPPET}<p>Pied de page</p>`),
  '/twice': html(`${SNIPPET}<script src="${CHILD}/embed.js" data-target="#estimateur" async></script>`),
  '/missing': html(`<h1>Sans cible</h1><script src="${CHILD}/embed.js" data-target="#absent" async></script><p id="after">suite</p>`),
  '/custom': html(
    `<div id="devis"></div><script src="${CHILD}/embed.js" data-target="#devis" data-min-height="420" data-title="Estimez votre pergola" async></script>`,
  ),
  // Blocking script in <head>: it runs before its target exists.
  '/early': html('<div id="estimateur"></div>', `<script src="${CHILD}/embed.js" data-target="#estimateur"></script>`),
};

/** The estimator page uses `height: 100%` on purpose: the child code must neutralize it to be able to shrink. */
const childPage = (): string =>
  html(
    `<div id="content" style="height:900px">Estimateur</div>
     <script>window.__ALLOWED__ = ${JSON.stringify(allowedParents)};</script>
     <script type="module" src="/child.js"></script>`,
    '<style>html,body{height:100%;margin:0}#content{background:#e4e4e7}</style>',
  );

/** A page that posts forged messages to whoever frames it. */
const forgerPage = html(
  `<script>window.forge = (message, target) => window.parent.postMessage(message, target || '*');</script>`,
);

function serve(port: number, handler: (path: string) => [string, string] | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const path = new URL(request.url ?? '/', 'http://localhost').pathname;
      const found = handler(path);
      if (!found) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { 'content-type': found[0], 'cache-control': 'no-store' }).end(found[1]);
    });
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
    servers.push(server);
  });
}

const HTML = 'text/html; charset=utf-8';
const JS = 'text/javascript';

beforeAll(async () => {
  embedJs = await readFile(embedPath, 'utf8');

  await mkdir(cacheDir, { recursive: true });
  await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      lib: { entry: `${root}tests/e2e/child-entry.ts`, formats: ['es'], fileName: () => 'child.js' },
      outDir: cacheDir,
      emptyOutDir: true,
      minify: false,
    },
  });
  childJs = await readFile(`${cacheDir}/child.js`, 'utf8');

  await serve(HOST_PORT, (path) => (hostPages[path] ? [HTML, hostPages[path]] : null));
  await serve(CHILD_PORT, (path) => {
    if (path === '/') return [HTML, childPage()];
    if (path === '/embed.js') return [JS, embedJs];
    if (path === '/child.js') return [JS, childJs];
    if (path === '/forger.html') return [HTML, forgerPage];
    return null;
  });
  await serve(ROGUE_PORT, (path) => (path === '/forger.html' ? [HTML, forgerPage] : null));

  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
});

afterEach(async () => {
  await page?.close();
  allowedParents = [HOST];
});

interface Recorded {
  messages: { origin: string; type?: string; height?: unknown }[];
  heights: string[];
  events: { type: string; on: string; detail: unknown }[];
}

/** Opens a host page with recorders installed before any script runs. */
async function open(path: string): Promise<{ warnings: string[]; errors: string[] }> {
  const warnings: string[] = [];
  const errors: string[] = [];
  page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  page.on('console', (message) => {
    if (message.type() === 'warning' || message.type() === 'error') warnings.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const recorded: Recorded = { messages: [], heights: [], events: [] };
    (window as any).__recorded = recorded;
    window.addEventListener('message', (event) => {
      recorded.messages.push({ origin: event.origin, type: event.data?.type, height: event.data?.height });
    });
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.target instanceof HTMLIFrameElement) recorded.heights.push(mutation.target.style.height);
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
    for (const type of ['e3d:step', 'e3d:lead-sent']) {
      document.addEventListener(type, (event) => {
        recorded.events.push({
          type: event.type,
          on: (event.target as Element).id,
          detail: (event as CustomEvent).detail,
        });
      });
    }
  });
  await page.goto(`${HOST}${path}`);
  return { warnings, errors };
}

const recorded = (): Promise<Recorded> => page.evaluate(() => (window as any).__recorded as Recorded);

const iframeHeight = (selector = '#estimateur iframe'): Promise<number> =>
  page.locator(selector).evaluate((element) => element.getBoundingClientRect().height);

/** The estimator frame, once the child code has started. */
async function estimatorFrame(selector = '#estimateur iframe'): Promise<Frame> {
  const handle = await page.locator(selector).elementHandle();
  const frame = await handle?.contentFrame();
  if (!frame) throw new Error('no estimator frame');
  await frame.waitForFunction(() => window.__embed !== undefined);
  return frame;
}

const setContentHeight = (frame: Frame, height: number): Promise<void> =>
  frame.evaluate((value) => {
    (document.getElementById('content') as HTMLElement).style.height = `${value}px`;
  }, height);

/** Adds a frame from another page to the host and returns it once loaded. */
async function addForger(origin: string): Promise<Frame> {
  const name = `forger-${origin.split(':').pop()}`;
  await page.evaluate(
    ([src, frameName]) =>
      new Promise<void>((resolve) => {
        const frame = document.createElement('iframe');
        frame.name = frameName as string;
        frame.addEventListener('load', () => resolve());
        frame.src = src as string;
        document.body.appendChild(frame);
      }),
    [`${origin}/forger.html`, name],
  );
  const frame = page.frame({ name });
  if (!frame) throw new Error('no forger frame');
  return frame;
}

describe('embed.js on a host page of another origin', () => {
  it('injects one accessible, lazy, full-width iframe pointing to the origin of the script', async () => {
    const { errors } = await open('/');
    const iframe = page.locator('#estimateur iframe');
    await expect.poll(() => iframe.count()).toBe(1);

    expect(await iframe.getAttribute('src')).toBe(`${CHILD}/?embed=1`);
    expect(await iframe.getAttribute('title')).toBe('Estimateur de prix en ligne');
    expect(await iframe.getAttribute('loading')).toBe('lazy');
    const style = await iframe.evaluate((element: HTMLIFrameElement) => {
      const computed = getComputedStyle(element);
      return {
        minHeight: element.style.minHeight,
        borderWidth: computed.borderTopWidth,
        display: computed.display,
        width: element.getBoundingClientRect().width,
        parentWidth: (element.parentElement as HTMLElement).getBoundingClientRect().width,
      };
    });
    expect(style.minHeight).toBe('600px');
    expect(style.borderWidth).toBe('0px');
    expect(style.display).toBe('block');
    expect(style.width).toBe(style.parentWidth);
    expect(errors).toEqual([]);
  });

  it('follows the height of the content when it grows and when it shrinks', async () => {
    await open('/');
    const frame = await estimatorFrame();
    expect(await frame.evaluate(() => window.__embed?.handle.parentOrigin())).toBe(HOST);
    expect(await frame.evaluate(() => document.documentElement.getAttribute('data-embed'))).toBe('1');

    await expect.poll(() => iframeHeight()).toBe(900);

    await setContentHeight(frame, 1500);
    await expect.poll(() => iframeHeight()).toBe(1500);

    await setContentHeight(frame, 2750);
    await expect.poll(() => iframeHeight()).toBe(2750);

    await setContentHeight(frame, 700);
    await expect.poll(() => iframeHeight()).toBe(700);

    // Below the minimum height the iframe keeps its floor.
    await setContentHeight(frame, 200);
    await expect.poll(() => iframeHeight()).toBe(600);

    // The paragraph after the iframe is pushed down by exactly the iframe: no inner scroll area is left.
    expect(await frame.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
  });

  it('ignores resize messages forged from another origin or from another window', async () => {
    await open('/');
    const frame = await estimatorFrame();
    await expect.poll(() => iframeHeight()).toBe(900);

    const foreign = await addForger(ROGUE);
    const sameOriginOtherWindow = await addForger(CHILD);
    const forged = { type: 'e3d:resize', height: 4321 };

    // 1. another origin, 2. the estimator origin but not the injected iframe, 3. the host page itself.
    await foreign.evaluate((message) => (window as any).forge(message), forged);
    await sameOriginOtherWindow.evaluate((message) => (window as any).forge(message), forged);
    await page.evaluate((message) => window.postMessage(message, '*'), forged);
    // 4. the right iframe with malformed payloads.
    for (const height of ['4321', null, -4321, Number.NaN]) {
      await frame.evaluate(([value, target]) => window.parent.postMessage({ type: 'e3d:resize', height: value }, target as string), [height, HOST]);
    }
    await frame.evaluate((target) => window.parent.postMessage({ type: 'other', height: 4321 }, target), HOST);

    // A genuine change sent afterwards proves that everything before it was received and processed.
    await setContentHeight(frame, 1234);
    await expect.poll(() => iframeHeight()).toBe(1234);

    const log = await recorded();
    const forgedOrigins = log.messages.filter((message) => message.height === 4321).map((message) => message.origin);
    expect(forgedOrigins).toEqual(expect.arrayContaining([ROGUE, CHILD, HOST]));
    expect(log.heights).not.toContain('4321px');
    expect(new Set(log.heights)).toEqual(new Set(['900px', '1234px']));

    // A valid message from the right iframe with an absurd height is clamped.
    await frame.evaluate((target) => window.parent.postMessage({ type: 'e3d:resize', height: 1e9 }, target), HOST);
    await expect.poll(() => iframeHeight()).toBe(20000);
  });

  it('stays at its minimum height when the host is not an allowed parent: the child sends nothing', async () => {
    allowedParents = ['https://autre-site.example'];
    await open('/');
    const frame = await estimatorFrame();
    await setContentHeight(frame, 1500);
    await frame.evaluate(() => window.__embed?.handle.refresh());
    await page.waitForTimeout(1500);

    expect(await frame.evaluate(() => window.__embed?.handle.parentOrigin())).toBeNull();
    expect(await iframeHeight()).toBe(600);
    const log = await recorded();
    expect(log.messages.filter((message) => message.origin === CHILD)).toEqual([]);
  });

  it('relays the optional events as CustomEvent on the target, without personal data', async () => {
    await open('/');
    const frame = await estimatorFrame();
    await expect.poll(() => iframeHeight()).toBe(900);

    await frame.evaluate(() => {
      window.__embed?.emitEmbedEvent('e3d:step', { step: 'dimensions', index: 2, email: 'camille@prospect.example' });
      window.__embed?.emitEmbedEvent('e3d:lead-sent', { trade: 'pergola' });
    });
    await expect.poll(async () => (await recorded()).events.length).toBe(2);
    expect((await recorded()).events).toEqual([
      { type: 'e3d:step', on: 'estimateur', detail: { step: 'dimensions', index: 2 } },
      { type: 'e3d:lead-sent', on: 'estimateur', detail: { trade: 'pergola' } },
    ]);

    // An event forged from another origin is not relayed.
    const foreign = await addForger(ROGUE);
    await foreign.evaluate(() => (window as any).forge({ type: 'e3d:lead-sent', detail: { trade: 'faux' } }));
    await setContentHeight(frame, 1000);
    await expect.poll(() => iframeHeight()).toBe(1000);
    expect((await recorded()).events).toHaveLength(2);
  });

  it('tolerates being included twice for the same target', async () => {
    const { errors } = await open('/twice');
    await estimatorFrame();
    await expect.poll(() => iframeHeight()).toBe(900);
    expect(await page.locator('#estimateur iframe').count()).toBe(1);
    expect(await page.locator('iframe').count()).toBe(1);
    expect(errors).toEqual([]);
  });

  it('does not break the page when the target is missing: one discreet console warning', async () => {
    const { warnings, errors } = await open('/missing');
    await expect.poll(() => warnings.length).toBe(1);

    expect(warnings[0]).toBe('[e3d] Estimateur non affiché : élément « #absent » introuvable sur cette page.');
    expect(errors).toEqual([]);
    expect(await page.locator('iframe').count()).toBe(0);
    expect(await page.locator('#after').textContent()).toBe('suite');
  });

  it('reads data-min-height and data-title, and any target selector', async () => {
    await open('/custom');
    const iframe = page.locator('#devis iframe');
    await expect.poll(() => iframe.count()).toBe(1);
    expect(await iframe.getAttribute('title')).toBe('Estimez votre pergola');
    expect(await iframe.evaluate((element: HTMLIFrameElement) => element.style.minHeight)).toBe('420px');

    const frame = await estimatorFrame('#devis iframe');
    await setContentHeight(frame, 300);
    await expect.poll(() => iframeHeight('#devis iframe')).toBe(420);
  });

  it('waits for the DOM when the script runs before its target exists', async () => {
    const { warnings, errors } = await open('/early');
    await estimatorFrame();
    await expect.poll(() => iframeHeight()).toBe(900);
    expect(warnings).toEqual([]);
    expect(errors).toEqual([]);
  });
});

describe('dist/embed.js', () => {
  it('is a small standalone ASCII script', () => {
    const gzip = gzipSync(Buffer.from(embedJs), { level: 9 }).byteLength;
    console.info(`dist/embed.js: ${Buffer.byteLength(embedJs)} bytes, ${gzip} bytes gzip`);

    expect(gzip).toBeLessThan(2048);
    expect(embedJs).toMatch(/^\(function\(\)\{/);
    expect(embedJs).not.toMatch(/[^\x00-\x7f]/);
    expect(embedJs).not.toMatch(/\b(?:import|export|require)\b/);
    // Never a wildcard target origin.
    expect(embedJs).not.toMatch(/postMessage\([^)]*["'`]\*["'`]/);
  });
});
