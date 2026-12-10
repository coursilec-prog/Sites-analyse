/**
 * Embed mode on the built page: the estimator inside an iframe of a host site, loaded by the
 * shipped `embed.js`. The host site is played by intercepted pages on the origin the
 * demonstration allows (`domain.embedOrigins`) and on one it does not.
 */
import type { Server } from 'node:http';
import type { Browser, BrowserContext, Frame, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeServer, DEMOS, distOf, FAKE_TURNSTILE, fillContact, launch, OK_REFERENCE, originOf, serveDist, TEST_CONTACT } from './helpers';

const pergola = DEMOS[0]!;
const LOCAL = originOf(pergola);
/**
 * The browser refuses a public page that loads a script from a loopback address, so the built
 * page is reached through the public host of the demonstration (`domain.host`), which the test
 * maps to the local static server, response headers included.
 */
const CHILD = 'https://estimation.entreprise-demo.example';
const ALLOWED_HOST = 'https://www.entreprise-demo.example';
const OTHER_HOST = 'https://autre-site.example';

let browser: Browser;
let server: Server;

beforeAll(async () => {
  server = await serveDist(distOf(pergola), pergola.port);
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await closeServer(server);
});

const hostPage = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Site hôte de test</title></head>
<body style="margin:0"><h1>Site hôte de test</h1><div id="estimateur"></div>
<script>
  window.__events = [];
  for (const name of ['e3d:step', 'e3d:lead-sent']) {
    document.getElementById('estimateur').addEventListener(name, (event) => window.__events.push({ name, detail: event.detail }));
  }
</script>
<script src="${CHILD}/embed.js" data-target="#estimateur" async></script></body></html>`;

async function openHost(host: string): Promise<{ context: BrowserContext; page: Page; leads: unknown[]; errors: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 }, locale: 'fr-FR' });
  const leads: unknown[] = [];
  const errors: string[] = [];
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === host) {
      await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: hostPage });
    } else if (url.origin === CHILD && url.pathname === '/api/lead') {
      leads.push(request.postDataJSON());
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, reference: OK_REFERENCE }) });
    } else if (url.origin === CHILD) {
      const upstream = await context.request.get(`${LOCAL}${url.pathname}${url.search}`);
      await route.fulfill({ status: upstream.status(), headers: upstream.headers(), body: await upstream.body() });
    } else if (url.origin === LOCAL) {
      await route.continue();
    } else if (url.origin === 'https://challenges.cloudflare.com') {
      await route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: FAKE_TURNSTILE });
    } else {
      await route.abort('blockedbyclient');
    }
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${host}/`);
  return { context, page, leads, errors };
}

async function childFrame(page: Page): Promise<Frame> {
  await page.waitForSelector('#estimateur iframe');
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const frame = page.frames().find((candidate) => candidate.url().startsWith(CHILD));
    if (frame) return frame;
    await page.waitForTimeout(100);
  }
  throw new Error('embed: frame not found');
}

describe('embed mode', () => {
  it('runs inside an allowed host: no outer page chrome, height follows, events without personal data', async () => {
    const { context, page, leads, errors } = await openHost(ALLOWED_HOST);
    try {
      const frame = await childFrame(page);
      expect(new URL(frame.url()).searchParams.get('embed')).toBe('1');
      await frame.waitForSelector('.app--embed');
      expect(await frame.getAttribute('html', 'data-embed')).toBe('1');
      // No viewport-height layout inside the frame.
      expect(await frame.evaluate(() => getComputedStyle(document.querySelector('.app')!).minHeight)).toBe('0px');
      expect(await frame.evaluate(() => getComputedStyle(document.body).marginTop)).toBe('0px');

      const iframe = page.locator('#estimateur iframe');
      const heightOf = async (): Promise<number> => Math.round((await iframe.boundingBox())?.height ?? 0);
      await page.waitForFunction(() => (document.querySelector('#estimateur iframe')?.getBoundingClientRect().height ?? 0) > 300);
      const first = await heightOf();
      const content = await frame.evaluate(() => document.documentElement.scrollHeight);
      expect(Math.abs(first - content)).toBeLessThanOrEqual(4);

      // Walk to the result inside the frame.
      for (let guard = 0; guard < 12 && (await frame.getAttribute('.app', 'data-view')) === 'config'; guard += 1) {
        const step = await frame.getAttribute('.app', 'data-step');
        for (const input of await frame.locator('.step .input--postcode').all()) if ((await input.inputValue()) === '') await input.fill('69003');
        const groups = frame.locator('.step fieldset.field');
        for (let index = 0; index < (await groups.count()); index += 1) {
          const group = groups.nth(index);
          if ((await group.locator('input[type="radio"]').count()) > 0 && (await group.locator('input[type="radio"]:checked').count()) === 0) {
            await group.locator('input[type="radio"]').first().check({ force: true });
          }
        }
        await frame.locator('.step__nav button[type="submit"]').click();
        await frame.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step);
      }
      expect(await frame.getAttribute('.app', 'data-view')).toBe('result');
      // The frame grew with the result: the host page scrolls, not the frame.
      await page.waitForFunction((previous) => (document.querySelector('#estimateur iframe')?.getBoundingClientRect().height ?? 0) > previous + 200, first);
      expect(await frame.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(4);

      const steps = await page.evaluate(() => (window as unknown as { __events: { name: string; detail: Record<string, unknown> }[] }).__events);
      expect(steps.length).toBeGreaterThanOrEqual(4);
      expect(steps.every((event) => event.name === 'e3d:step')).toBe(true);
      expect(steps[0]?.detail).toEqual({ step: expect.any(String), index: 2 });

      await fillContact(frame as unknown as Page);
      await frame.click('[data-testid="lead-submit"]');
      await frame.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
      await page.waitForFunction(() => (window as unknown as { __events: { name: string }[] }).__events.some((event) => event.name === 'e3d:lead-sent'));
      const events = await page.evaluate(() => (window as unknown as { __events: { name: string; detail: Record<string, unknown> }[] }).__events);
      const sent = events.filter((event) => event.name === 'e3d:lead-sent');
      expect(sent).toEqual([{ name: 'e3d:lead-sent', detail: { trade: 'pergola' } }]);
      // Nothing about the visitor crosses the frame.
      const serialized = JSON.stringify(events);
      for (const value of [TEST_CONTACT.firstName, TEST_CONTACT.lastName, 'courriel.example', '0199', '69003', OK_REFERENCE]) {
        expect(serialized).not.toContain(value);
      }
      expect(leads).toHaveLength(1);
      expect((leads[0] as { lead: { source: { embed: boolean } } }).lead.source.embed).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('cannot be framed by a site that is not in the allowed origins', async () => {
    const { context, page } = await openHost(OTHER_HOST);
    try {
      await page.waitForSelector('#estimateur iframe');
      await page.waitForTimeout(1500);
      const frame = page.frames().find((candidate) => candidate !== page.mainFrame());
      // The content policy of the page refuses the framing: the estimator never renders there.
      const rendered = frame ? await frame.locator('.app').count().catch(() => 0) : 0;
      expect(rendered).toBe(0);
    } finally {
      await context.close();
    }
  });

  it('ignores ?embed=1 outside a frame', async () => {
    const context = await browser.newContext({ locale: 'fr-FR' });
    try {
      await context.route('https://challenges.cloudflare.com/**', (route) => route.abort());
      const page = await context.newPage();
      await page.goto(`${LOCAL}/?embed=1`);
      await page.waitForSelector('.app');
      expect(await page.locator('.app--embed').count()).toBe(0);
      expect(await page.getAttribute('html', 'data-embed')).toBeNull();
    } finally {
      await context.close();
    }
  });
});
