/**
 * A prospect demonstration, built from a manifest like the one `tools/agents` writes and served
 * under `/d/<token>/` the way Pages would serve it (`_headers` applied, placeholders included):
 * permanent banner, example prices, noindex in the page and in the headers, a form that sends
 * nothing, no request outside the page, « Démonstration expirée » after its date, and the initial
 * JavaScript of its one trade within the budget.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Browser, BrowserContext, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { answerStep, closeServer, launch, PORT_OFFSET, reachResult } from './helpers';
import { buildProspectDemo, fictitiousManifest, PROSPECT_COMPANY, PROSPECT_TOKEN, serveSite } from './prospect-fixture';

const PORT = 5355 + PORT_OFFSET;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const PAGE = `${ORIGIN}/d/${PROSPECT_TOKEN}/`;
const DAY = 86_400_000;
const INITIAL_JS_BUDGET = 80 * 1024;
const INITIAL_JS_TARGET = 72 * 1024;
const SCENE_JS_BUDGET = 250 * 1024;
const EDITOR = "Camille Exemple, entrepreneur individuel fictif, 1 rue de l'Exemple, 00000 Villefictive";

let workdir = '';
let site = '';
let server: Server | null = null;
let browser: Browser | null = null;
let expiresAt = '';

beforeAll(async () => {
  workdir = mkdtempSync(join(tmpdir(), 'e3d-prospect-e2e-'));
  site = join(workdir, 'site');
  const now = Date.now();
  expiresAt = new Date(now + 30 * DAY).toISOString();
  const manifest = join(workdir, 'demo.json');
  writeFileSync(manifest, JSON.stringify(fictitiousManifest({ createdAt: new Date(now - DAY).toISOString(), expiresAt })));
  await buildProspectDemo({ manifest, out: site, editor: EDITOR });
  server = await serveSite(site, PORT);
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  if (server) await closeServer(server);
  if (workdir) rmSync(workdir, { recursive: true, force: true });
});

interface Opened {
  context: BrowserContext;
  page: Page;
  /** Every request the page made, outside `data:` and `blob:`. */
  requests: string[];
  errors: string[];
}

async function openDemo(options: { at?: number; viewport?: { width: number; height: number } } = {}): Promise<Opened> {
  if (!browser) throw new Error('no browser');
  const context = await browser.newContext({ viewport: options.viewport ?? { width: 1280, height: 800 }, locale: 'fr-FR' });
  const requests: string[] = [];
  const errors: string[] = [];
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    requests.push(url.href);
    // Nothing may leave the page: anything else is cut and stays recorded.
    return url.origin === ORIGIN ? route.continue() : route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  if (options.at !== undefined) await page.clock.setFixedTime(new Date(options.at));
  return { context, page, requests, errors };
}

const read = (path: string): string => readFileSync(join(site, path), 'utf8');
const pageDir = (): string => join(site, 'd', PROSPECT_TOKEN);

describe('built prospect demonstration', () => {
  it('holds its page under /d/<token>/ and, at the root, only the files shared by every demonstration', () => {
    expect(readdirSync(site).sort()).toEqual(['404.html', '_headers', 'd', 'robots.txt']);
    expect(readdirSync(join(site, 'd'))).toEqual([PROSPECT_TOKEN]);
    // No Function, no data for a Function, no loader for other sites, no sitemap.
    expect(readdirSync(pageDir()).sort()).toEqual(['assets', 'index.html']);
    const everything = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? everything(join(dir, name)) : [name]));
    for (const name of everything(site)) expect(name).not.toMatch(/sitemap|e3d-estimator|embed\.js|^functions$|\.map$/);
  });

  it('says noindex in the page and in the headers, and blocks no robot', () => {
    const html = read(`d/${PROSPECT_TOKEN}/index.html`);
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(html).toMatch(new RegExp(`<title>Démonstration · Pergola\\s:\\sestimation en ligne \\| ${PROSPECT_COMPANY}</title>`));
    const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1] ?? '');
    expect(urls.length).toBeGreaterThanOrEqual(2);
    for (const url of urls) expect(url).toMatch(new RegExp(`^/d/${PROSPECT_TOKEN}/assets/[A-Za-z0-9_.-]+$`));
    expect(read('_headers')).toContain('X-Robots-Tag: noindex, nofollow');
    expect(read('_headers')).not.toContain('challenges.cloudflare.com');
    expect(read('robots.txt')).toBe('User-agent: *\nAllow: /\n');
  });

  it('keeps the initial JavaScript of its one trade within the budget', () => {
    const assets = readdirSync(join(pageDir(), 'assets'));
    const html = read(`d/${PROSPECT_TOKEN}/index.html`);
    const entry = new RegExp(`src="/d/${PROSPECT_TOKEN}/assets/([^"]+\\.js)"`).exec(html)?.[1] ?? '';
    const code = (name: string): string => readFileSync(join(pageDir(), 'assets', name), 'utf8');
    const staticImports = [...code(entry).matchAll(/(?:from|import)\s*["'`]\.\/([^"'`]+\.js)["'`]/g)].map((match) => match[1] ?? '');
    const initial = [entry, ...staticImports].filter((name) => !/three/i.test(name));
    const gzip = (name: string): number => gzipSync(readFileSync(join(pageDir(), 'assets', name)), { level: 9 }).length;
    const initialSize = initial.reduce((sum, name) => sum + gzip(name), 0);
    const scene = assets.filter((name) => /three/i.test(name) && name.endsWith('.js'));
    expect(scene).toHaveLength(1);
    expect(initialSize, `initial JS ${initialSize} B gzip`).toBeLessThanOrEqual(INITIAL_JS_BUDGET);
    expect(initialSize, `initial JS ${initialSize} B gzip`).toBeLessThanOrEqual(INITIAL_JS_TARGET);
    expect(gzip(scene[0] ?? '')).toBeLessThanOrEqual(SCENE_JS_BUDGET);
    // Only the code of the trade of the demonstration (see build/trades.ts).
    const all = initial.map(code).join('\n');
    expect(all).toContain('Toile déployée à ');
    for (const other of ['Motorisation du portail, posée', 'Toit en panneaux solaires', 'Désembouage du circuit de chauffage', 'Stationnement ou cave']) {
      expect(all.includes(other), other).toBe(false);
    }
  });
});

describe('prospect demonstration in the browser', () => {
  it('shows the permanent banner, which stays on screen and cannot be closed', async () => {
    const { context, page, errors } = await openDemo();
    try {
      const response = await page.goto(PAGE);
      expect(response?.status()).toBe(200);
      expect(response?.headers()['x-robots-tag']).toBe('noindex, nofollow');
      const banner = page.getByTestId('demo-banner');
      await expect.poll(() => banner.textContent()).toContain(`sans lien avec ${PROSPECT_COMPANY}`);
      expect(await banner.textContent()).toContain('prix d’exemple');
      expect(await banner.locator('button, a, [role="button"]').count()).toBe(0);
      expect(await page.locator('meta[name="robots"]').getAttribute('content')).toBe('noindex, nofollow');
      await reachResult(page);
      await page.mouse.wheel(0, 4000);
      await page.waitForTimeout(300);
      const box = await banner.boundingBox();
      expect(box?.y).toBe(0);
      expect(box?.height ?? 0).toBeGreaterThan(20);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
      expect(await banner.isVisible()).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('covers nothing with its banner: at each step, the header is whole below it or scrolled away', async () => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const { context, page, errors } = await openDemo({ viewport });
      try {
        await page.goto(PAGE);
        await page.waitForSelector('.app');
        const cut = (): Promise<number> =>
          page.evaluate(() => {
            const banner = document.querySelector('.demo-banner')?.getBoundingClientRect();
            const header = document.querySelector('.header')?.getBoundingClientRect();
            if (!banner || !header) return -1;
            // Height of the header hidden by the banner while some of it still shows below.
            return header.top < banner.bottom - 1 && header.bottom > banner.bottom + 1 ? Math.round(banner.bottom - header.top) : 0;
          });
        expect(await cut()).toBe(0);
        expect((await page.locator('.header').boundingBox())?.y).toBe((await page.getByTestId('demo-banner').boundingBox())?.height);
        for (let guard = 0; guard < 12 && (await page.getAttribute('.app', 'data-view')) === 'config'; guard += 1) {
          const step = await page.getAttribute('.app', 'data-step');
          await answerStep(page);
          await page.locator('.step__nav button[type="submit"]').click();
          await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step);
          expect(await cut(), `${viewport.width} px, after « ${step} »`).toBe(0);
          // The title of the new step is in view, below the banner.
          const title = await page.locator('.panel__title').boundingBox();
          const banner = await page.getByTestId('demo-banner').boundingBox();
          expect(title?.y ?? 0).toBeGreaterThanOrEqual((banner?.height ?? 0) - 1);
          expect((title?.y ?? 0) + (title?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
        }
        expect(await page.getAttribute('.app', 'data-view')).toBe('result');
        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    }
  });

  it('labels the prices as examples and speaks for the company nowhere else than its name', async () => {
    const { context, page } = await openDemo();
    try {
      await page.goto(`${PAGE}?presentation=1`);
      await page.waitForSelector('.app');
      // Neither share link nor presentation mode, even asked for in the address: absent from the page, not hidden.
      expect(await page.locator('[data-testid="share"], .header__presentation, .header button').count()).toBe(0);
      expect(await page.locator('.app--presentation').count()).toBe(0);
      await reachResult(page);
      const tags = page.getByTestId('price-tag');
      expect(await tags.count()).toBeGreaterThanOrEqual(1);
      expect(await tags.first().textContent()).toBe('Prix d’exemple');
      expect(await page.locator('.price').getByTestId('price-tag').isVisible()).toBe(true);
      const text = (await page.locator('body').textContent()) ?? '';
      // Nothing of the fictitious company of the template demonstration, no contact, no legal identity.
      expect(text).not.toMatch(/entreprise-demo|Entreprise Démo|société fictive|SIRET|000 000 000/);
      expect(await page.locator('a[href^="tel:"], a[href^="mailto:"], img').count()).toBe(0);
      expect(text).toContain(`Maquette réalisée par ${EDITOR}.`);
      expect(await page.locator('.header__name').textContent()).toBe(PROSPECT_COMPANY);
      // Without a logo, the name in text alone: nothing that would pass for a logo of the company.
      expect(await page.locator('.header__brand').evaluate((brand) => [...brand.children].map((child) => child.className))).toEqual(['header__text']);
      // No printable summary: a sheet with the company name would look like its own document.
      expect(await page.locator('.print-sheet').count()).toBe(0);
    } finally {
      await context.close();
    }
  });

  it('shows the form, which says it is a demonstration and sends nothing, to anyone', async () => {
    const { context, page, requests, errors } = await openDemo({ viewport: { width: 390, height: 844 } });
    try {
      await page.goto(PAGE);
      await page.waitForSelector('.app');
      await page.waitForSelector('.scene[data-status="ready"], .scene[data-status="fallback"]', { timeout: 30_000 });
      await reachResult(page);
      expect(await page.getByTestId('demo-form-notice').textContent()).toContain("ce formulaire n'envoie rien");
      expect(await page.locator('.robot').count()).toBe(0);
      await page.fill('#e3d-contact-firstName', 'Camille');
      await page.fill('#e3d-contact-email', 'camille.exemple-test@courriel.example');
      await page.check('#e3d-consent-recontact');
      const before = requests.length;
      await page.getByTestId('lead-submit').click();
      await expect.poll(() => page.getByTestId('demo-form-done').textContent()).toContain("rien n'a été envoyé");
      await page.waitForTimeout(500);
      expect(requests.slice(before)).toEqual([]);
      expect(await page.getAttribute('.app', 'data-view')).toBe('result');
      expect(await page.getByTestId('lead-success').count()).toBe(0);
      // Every request of the visit went to the page itself: no anti-robot, no sending, no font, no geocoding.
      expect(requests.length).toBeGreaterThan(2);
      for (const url of requests) expect(new URL(url).origin, url).toBe(ORIGIN);
      expect(requests.some((url) => url.includes('/api/'))).toBe(false);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('shows « Démonstration expirée » instead of the estimator after its date', async () => {
    const { context, page, requests } = await openDemo({ at: Date.parse(expiresAt) + 60_000 });
    try {
      await page.goto(PAGE);
      await expect.poll(() => page.getByTestId('demo-expired').textContent()).toContain('Démonstration expirée');
      expect(await page.title()).toBe('Démonstration expirée');
      expect(await page.locator('.app').count()).toBe(0);
      expect(await page.locator('body').textContent()).not.toContain(PROSPECT_COMPANY);
      // The 3D view is never asked for.
      expect(requests.some((url) => /three-/.test(url))).toBe(false);
      for (const url of requests) expect(new URL(url).origin).toBe(ORIGIN);
    } finally {
      await context.close();
    }
    const before = await openDemo({ at: Date.parse(expiresAt) - 60_000 });
    try {
      await before.page.goto(PAGE);
      await before.page.waitForSelector('.app');
      expect(await before.page.getByTestId('demo-expired').count()).toBe(0);
    } finally {
      await before.context.close();
    }
  });

  it('answers an unknown token with a page that gives nothing away', async () => {
    const { context, page } = await openDemo();
    try {
      const response = await page.goto(`${ORIGIN}/d/zzzzzzzzzzzzzzzzzzzzzzzz/`);
      expect(response?.status()).toBe(404);
      expect(response?.headers()['x-robots-tag']).toBe('noindex, nofollow');
      expect(await page.locator('body').textContent()).not.toContain(PROSPECT_COMPANY);
    } finally {
      await context.close();
    }
  });
});
