/**
 * The built draft of the site in Chromium, with the real demonstrations served beside it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright';
import { consentVersion } from '@e3d/legal';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import siteConfig from '../site.config';
import { consentText } from '../src/pages/contact';
import { repoRoot } from '../tools/demos';
import { DEMO_ORIGINS, launch, recordRequests, settledHeight, SITE, TRADES, waitForDemo } from './helpers';

const EXTERNAL_SOURCES = ['https://hbr.org', 'https://www.cnil.fr'];

let browser: Browser;

beforeAll(async () => {
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
});

/** Errors of the page and of its frames (a refused request of the CSP shows here too). */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

function firstStepCta(trade: string): string {
  const template = JSON.parse(readFileSync(join(repoRoot, 'configs/templates', `${trade}.json`), 'utf8')) as { steps: { cta: string }[] };
  return template.steps[0]!.cta;
}

describe('navigation', () => {
  it('reaches every section from the menu, and the legal pages from the footer', async () => {
    const page = await browser.newPage();
    const errors = collectErrors(page);
    await page.goto(`${SITE}/`);
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    for (const [label, path, heading] of [
      ['Fonctionnement', '/methode/', 'Fonctionnement'],
      ['Tarif', '/tarif/', 'Tarif'],
      ['FAQ', '/faq/', 'Questions fréquentes'],
    ] as const) {
      await nav.getByRole('link', { name: label }).click();
      await expect.poll(() => new URL(page.url()).pathname).toBe(path);
      expect(await page.locator('h1').textContent()).toContain(heading);
    }
    await page.getByRole('link', { name: 'Demander une démo' }).first().click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/demo/');
    await page.getByRole('navigation', { name: 'Informations légales' }).getByRole('link', { name: 'Mentions légales' }).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/mentions-legales/');
    await page.getByRole('link', { name: 'Accueil' }).click();
    await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Métiers' }).click();
    await expect.poll(() => page.url()).toBe(`${SITE}/#metiers`);
    for (const trade of TRADES) expect(await page.locator(`#metiers a[href="/estimateur-${trade}/"]`).count()).toBe(1);
    expect(errors).toEqual([]);
    await page.close();
  });

  it('has no broken link: every internal link and anchor leads somewhere', async () => {
    const page = await browser.newPage();
    // Links to a demonstration open it on its own origin, which only the browser resolves (*.localhost).
    const probe = await browser.newPage();
    const demos = new Set<string>();
    const seen = new Set<string>(['/']);
    const queue = ['/'];
    const anchors: { from: string; href: string }[] = [];
    while (queue.length > 0) {
      const path = queue.shift()!;
      const response = await page.goto(`${SITE}${path}`);
      expect(response?.status(), path).toBe(200);
      const hrefs = await page.locator('a[href]').evaluateAll((links) => links.map((link) => link.getAttribute('href')!));
      for (const href of hrefs) {
        if (href.startsWith('mailto:')) continue;
        const url = new URL(href, `${SITE}${path}`);
        // Cited sources, opened by the visitor only: the study on response time, the CNIL.
        if (EXTERNAL_SOURCES.includes(url.origin)) continue;
        if (DEMO_ORIGINS.includes(url.origin)) {
          if (!demos.has(url.href)) {
            demos.add(url.href);
            expect((await probe.goto(url.href, { waitUntil: 'commit' }))?.status(), href).toBe(200);
          }
          continue;
        }
        expect(url.origin, `${path} → ${href}`).toBe(SITE);
        if (url.hash) anchors.push({ from: path, href: url.pathname + url.hash });
        if (!seen.has(url.pathname)) {
          seen.add(url.pathname);
          queue.push(url.pathname);
        }
      }
    }
    expect([...seen].sort()).toEqual(
      [
        '/',
        ...TRADES.map((trade) => `/estimateur-${trade}/`),
        '/methode/',
        '/tarif/',
        '/faq/',
        '/demo/',
        '/mentions-legales/',
        '/confidentialite/',
        '/cgv/',
      ].sort(),
    );
    expect(demos.size).toBe(DEMO_ORIGINS.length);
    await probe.close();
    for (const anchor of anchors) {
      const [path, id] = anchor.href.split('#') as [string, string];
      await page.goto(`${SITE}${path}`);
      expect(await page.locator(`[id="${id}"]`).count(), `${anchor.from} → ${anchor.href}`).toBe(1);
    }
    expect((await page.goto(`${SITE}/page-inexistante/`))?.status()).toBe(404);
    expect(await page.locator('h1').textContent()).toBe('Page introuvable');
    await page.close();
  });

  it('starts with a skip link to the content, for keyboard users', async () => {
    const page = await browser.newPage();
    await page.goto(`${SITE}/tarif/`);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Aller au contenu');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('contenu');
    await page.close();
  });
});

describe('demonstrations', () => {
  for (const trade of TRADES) {
    it(`embeds the ${trade} demonstration, whose iframe follows its content`, async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const errors = collectErrors(page);
      await page.goto(`${SITE}/estimateur-${trade}/`);
      await waitForDemo(page, trade);
      const selector = `#demo-${trade} iframe`;
      const iframe = page.locator(selector);
      expect(await iframe.getAttribute('src')).toBe(`${DEMO_ORIGINS[TRADES.indexOf(trade)]}/?embed=1`);
      expect(await iframe.getAttribute('title')).toContain(trade === 'veranda' ? 'véranda' : trade === 'cloture' ? 'clôture' : trade);
      const frame = page.frameLocator(selector);
      const cta = frame.getByRole('button', { name: firstStepCta(trade) });
      await cta.waitFor();
      const contentHeight = (): Promise<number> =>
        frame.locator('html').evaluate((element) => Math.ceil(element.getBoundingClientRect().height));
      expect(Math.abs((await settledHeight(page, selector)) - (await contentHeight()))).toBeLessThanOrEqual(2);
      await cta.click();
      const after = await settledHeight(page, selector);
      expect(Math.abs(after - (await contentHeight()))).toBeLessThanOrEqual(2);
      expect(errors).toEqual([]);
      await page.close();
    });
  }

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    it(`does not move the page while a demonstration loads (${viewport.width}×${viewport.height})`, async () => {
      for (const path of ['/', ...TRADES.map((trade) => `/estimateur-${trade}/`)]) {
        const page = await browser.newPage({ viewport });
        await page.addInitScript(() => {
          const shifts: number[] = [];
          (window as unknown as { __shifts: number[] }).__shifts = shifts;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
              if (!entry.hadRecentInput) shifts.push(entry.value);
            }
          }).observe({ type: 'layout-shift', buffered: true });
        });
        await page.goto(`${SITE}${path}`);
        const trade = path === '/' ? 'pergola' : path.split('-')[1]!.replace('/', '');
        await waitForDemo(page, trade);
        const height = await settledHeight(page, `#demo-${trade} iframe`);
        const reserved = await page
          .locator(`#demo-${trade}`)
          .evaluate((element) => Number.parseFloat(getComputedStyle(element).minHeight));
        expect(height, `${path}: iframe ${height} px, réservé ${reserved} px`).toBeLessThanOrEqual(reserved);
        await page.waitForTimeout(300);
        const shift = await page.evaluate(() => (window as unknown as { __shifts: number[] }).__shifts.reduce((sum, value) => sum + value, 0));
        expect(shift, path).toBeLessThan(0.001);
        await page.close();
      }
    });
  }
});

describe('contact form', () => {
  it('explains what is missing, then sends the request and confirms only after the answer', async () => {
    const page = await browser.newPage();
    await page.goto(`${SITE}/demo/?metier=carport`);
    expect(await page.locator('#metier').inputValue()).toBe('carport');
    expect(await page.locator('#accord').isChecked()).toBe(false);
    await page.getByRole('button', { name: 'Envoyer ma demande' }).click();
    const summary = page.locator('.form__errors');
    await summary.waitFor();
    expect(await summary.locator('li').allTextContents()).toEqual([
      'Indiquez le nom de votre entreprise.',
      'Indiquez une adresse email complète, par exemple prenom@entreprise.fr.',
      'Cochez la case pour que nous puissions vous répondre.',
    ]);
    expect(await page.evaluate(() => document.activeElement?.className)).toBe('form__errors');
    expect(await page.locator('#email').getAttribute('aria-invalid')).toBe('true');

    let posted: URLSearchParams | null = null;
    await page.route('**/api/contact', async (route) => {
      posted = new URLSearchParams(route.request().postData() ?? '');
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.locator('#entreprise').fill('Entreprise Fictive');
    await page.locator('#email').fill('contact@entreprise-fictive.example');
    await page.locator('#accord').check();
    await page.getByRole('button', { name: 'Envoyer ma demande' }).click();
    await page.getByRole('heading', { name: 'Demande envoyée' }).waitFor();
    const body = posted as URLSearchParams | null;
    expect(body?.get('entreprise')).toBe('Entreprise Fictive');
    expect(body?.get('metier')).toBe('carport');
    expect(body?.get('email')).toBe('contact@entreprise-fictive.example');
    expect(body?.get('accord')).toBe('oui');
    expect(body?.get('accord_texte')).toBe(consentText(siteConfig));
    expect(body?.get('accord_version')).toBe(consentVersion('recontact', consentText(siteConfig)));
    expect(body?.get('telecopie')).toBe('');
    expect(page.url()).toBe(`${SITE}/demo/?metier=carport`);
    await page.close();
  });

  it('keeps the form and says so when the sending fails', async () => {
    const page = await browser.newPage();
    await page.goto(`${SITE}/demo/`);
    await page.route('**/api/contact', (route) => route.fulfill({ status: 502, body: '' }));
    await page.locator('#entreprise').fill('Entreprise Fictive');
    await page.locator('#metier').selectOption('autre');
    await page.locator('#email').fill('contact@entreprise-fictive.example');
    await page.locator('#accord').check();
    await page.getByRole('button', { name: 'Envoyer ma demande' }).click();
    await expect.poll(() => page.locator('.form__status').textContent()).toContain('L’envoi n’a pas abouti');
    expect(await page.getByRole('heading', { name: 'Demande envoyée' }).count()).toBe(0);
    expect(await page.getByRole('button', { name: 'Envoyer ma demande' }).isEnabled()).toBe(true);
    await page.close();
  });

  it('works without JavaScript, through the confirmation page', async () => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`${SITE}/demo/`);
    await page.locator('#entreprise').fill('Entreprise Fictive');
    await page.locator('#metier').selectOption('pergola');
    await page.locator('#email').fill('contact@entreprise-fictive.example');
    await page.locator('#accord').check();
    await page.getByRole('button', { name: 'Envoyer ma demande' }).click();
    await page.waitForURL(`${SITE}/demo/merci/`);
    expect(await page.locator('h1').textContent()).toBe('Demande envoyée');
    await context.close();
  });
});

describe('privacy and weight', () => {
  it('requests nothing from a third party, on any page', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const requests = recordRequests(context);
    const page = await context.newPage();
    const errors = collectErrors(page);
    for (const path of ['/', ...TRADES.map((trade) => `/estimateur-${trade}/`), '/methode/', '/tarif/', '/faq/', '/demo/', '/cgv/']) {
      await page.goto(`${SITE}${path}`);
      const trade = path === '/' ? 'pergola' : /^\/estimateur-([a-z]+)\/$/.exec(path)?.[1];
      if (trade) {
        await waitForDemo(page, trade);
        await settledHeight(page, `#demo-${trade} iframe`);
      }
    }
    const origins = new Set(requests.map((request) => new URL(request.url()).origin).filter((origin) => origin !== 'null'));
    for (const origin of origins) expect([SITE, ...DEMO_ORIGINS], origin).toContain(origin);
    expect(errors).toEqual([]);
    await context.close();
  });

  it('keeps the home page under 100 KB transferred, the demonstration inside the iframe excluded', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const responses: Promise<number>[] = [];
    page.on('requestfinished', (request) => {
      if (request.frame() !== page.mainFrame()) return;
      responses.push(request.sizes().then((sizes) => sizes.responseBodySize + sizes.responseHeadersSize));
    });
    await page.goto(`${SITE}/`);
    await waitForDemo(page, 'pergola');
    await settledHeight(page, '#demo-pergola iframe');
    const total = (await Promise.all(responses)).reduce((sum, size) => sum + size, 0);
    console.log(`[site] accueil : ${total} octets transférés hors iframe (${responses.length} requêtes)`);
    expect(total).toBeLessThan(100 * 1024);
    await context.close();
  });

  it('stores nothing in the browser: no cookie, no storage, on the site or in a demonstration', async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${SITE}/estimateur-pergola/`);
    await waitForDemo(page, 'pergola');
    const frame = page.frameLocator('#demo-pergola iframe');
    await frame.getByRole('button', { name: firstStepCta('pergola') }).click();
    await page.goto(`${SITE}/demo/`);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    await page.goto(`${SITE}/estimateur-pergola/`);
    await waitForDemo(page, 'pergola');
    const demo = page.frames().find((candidate) => candidate.url().startsWith(DEMO_ORIGINS[0]!));
    expect(await demo?.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    await context.close();
  });
});
