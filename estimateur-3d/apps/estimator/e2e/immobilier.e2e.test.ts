/**
 * The property valuation (immobilier) on its built page: address suggestions of the national
 * geocoding service, answered here by a local stand-in with fictitious addresses; the value range,
 * its basis and its legal mentions; the address kept out of the link, the storage and the share link.
 */
import type { Server } from 'node:http';
import { validateSubmission } from '@e3d/lead';
import { ADDRESS_SERVICE_LABEL, IMMO_RANGE_MENTION } from '@e3d/legal';
import type { Browser, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { answerStep, closeServer, DEMOS, distOf, fillContact, launch, open, originOf, reachResult, sceneSettled, serveDist, TEST_CONTACT } from './helpers';

const demo = DEMOS.find((candidate) => candidate.trade === 'immobilier')!;
const GEOCODING = 'https://data.geopf.fr/geocodage/search';
const TYPED = '12 rue des Ess';
/** Fictitious addresses, in the format of the service. */
const ADDRESS = '12 Rue des Essais 69003 Ville-Test';
const SUGGESTIONS = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { label: ADDRESS, postcode: '69003', city: 'Ville-Test', type: 'housenumber', score: 0.93 } },
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [0, 0] },
      properties: { label: '12 Rue des Essais 69100 Autre-Ville-Test', postcode: '69100', city: 'Autre-Ville-Test', type: 'housenumber', score: 0.71 },
    },
  ],
};
const PRICE_RANGE = /^\d[\d\s]*\s€\sà\s\d[\d\s]*\s€$/u;

let browser: Browser;
let server: Server;

beforeAll(async () => {
  server = await serveDist(distOf(demo), demo.port);
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await closeServer(server);
});

interface Asked {
  url: URL;
  headers: Record<string, string>;
}

/** Answers the geocoding requests of the page with the fictitious addresses, and records them. */
async function standIn(page: Page): Promise<Asked[]> {
  const asked: Asked[] = [];
  await page.route('https://data.geopf.fr/**', async (route) => {
    asked.push({ url: new URL(route.request().url()), headers: route.request().headers() });
    await route.fulfill({
      status: 200,
      contentType: 'application/json; charset=utf-8',
      // Like the real service: readable from any page, no cookie involved.
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(SUGGESTIONS),
    });
  });
  return asked;
}

const stepOf = (page: Page): Promise<string | null> => page.getAttribute('.app', 'data-step');

async function next(page: Page): Promise<void> {
  const step = await stepOf(page);
  await answerStep(page);
  await page.locator('.step__nav button[type="submit"]').click();
  await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step);
}

describe('property valuation', () => {
  it('suggests addresses, fills the postcode, values the flat and keeps the address private', async () => {
    const { context, page, watch } = await open(browser, originOf(demo));
    try {
      const asked = await standIn(page);
      expect(await sceneSettled(page)).toBe('ready');
      expect(await stepOf(page)).toBe('bien');

      // The field names the service that receives the typed characters, before anything is typed.
      const input = page.locator('#e3d-f-adresse-input');
      expect(await page.textContent('#e3d-f-adresse-help')).toContain(ADDRESS_SERVICE_LABEL);
      expect(await input.getAttribute('aria-describedby')).toBe('e3d-f-adresse-help');
      expect(await input.getAttribute('role')).toBe('combobox');
      expect(await input.getAttribute('aria-expanded')).toBe('false');
      // Nothing is asked under three characters.
      await input.fill('12');
      await page.waitForTimeout(500);
      expect(asked).toHaveLength(0);

      await input.fill(TYPED);
      const listbox = page.locator('#e3d-f-adresse-listbox');
      await listbox.waitFor({ state: 'visible' });
      expect(await input.getAttribute('aria-expanded')).toBe('true');
      expect(await listbox.locator('[role="option"]').allTextContents()).toEqual([ADDRESS, '12 Rue des Essais 69100 Autre-Ville-Test']);
      expect(await page.textContent('.field--address [aria-live="polite"]')).toContain('2');

      // Keyboard choice: the address and its postcode are filled in, the list closes.
      await input.press('ArrowDown');
      expect(await input.getAttribute('aria-activedescendant')).toBe('e3d-f-adresse-option-0');
      await input.press('Enter');
      expect(await input.inputValue()).toBe(ADDRESS);
      expect(await page.inputValue('#e3d-f-cp-input')).toBe('69003');
      expect(await input.getAttribute('aria-expanded')).toBe('false');

      // Only the typed text went out, without cookie nor referrer, and only once it was long enough.
      expect(asked.length).toBeGreaterThan(0);
      for (const { url, headers } of asked) {
        expect(`${url.origin}${url.pathname}`).toBe(GEOCODING);
        expect([...url.searchParams.keys()].sort()).toEqual(['autocomplete', 'index', 'limit', 'q']);
        expect(url.searchParams.get('q')).toBe(TYPED);
        expect(headers.cookie).toBeUndefined();
        expect(headers.referer).toBeUndefined();
      }
      const requests = asked.length;

      for (let guard = 0; guard < 6 && (await page.getAttribute('.app', 'data-view')) === 'config'; guard += 1) await next(page);
      // Choosing a suggestion asks nothing more.
      expect(asked).toHaveLength(requests);
      expect(await page.getAttribute('.app', 'data-view')).toBe('result');

      // A value range with its basis: comparable sales, step-by-step calculation, confidence, visit.
      expect(((await page.textContent('[data-testid="price-range"]')) ?? '').trim()).toMatch(PRICE_RANGE);
      expect(await page.textContent('.price [aria-live="polite"]')).toMatch(/^Estimation de la valeur de votre bien\s: de .+ à .+\.$/u);
      expect(await page.textContent('[data-testid="confidence"]')).toMatch(/Indice de confiance\s: (élevé|moyen|faible)/u);
      const market = (await page.textContent('[data-testid="valuation-market"]')) ?? '';
      expect(market).toContain('69003');
      expect(market).toMatch(/ventes d.appartements/u);
      expect(await page.locator('[data-testid="valuation-adjustments"] li').count()).toBeGreaterThan(1);
      expect(await page.getByRole('button', { name: 'Demander une visite' }).count()).toBe(1);

      // Legal mentions: range, data source with its update date, fee schedule of the agency; the
      // information on the data under the form names the geocoding service as well.
      const text = (await page.textContent('.app')) ?? '';
      expect(text).toContain(IMMO_RANGE_MENTION);
      expect(text).toContain(ADDRESS_SERVICE_LABEL);
      expect(text).toMatch(/Demandes de valeurs foncières \(DGFiP\), Licence Ouverte 2\.0, mise à jour du 18\/05\/2026\./u);
      const fees = page.locator('a[href="https://estimation.entreprise-demo.example/honoraires"]');
      expect(await fees.count()).toBeGreaterThan(0);
      expect(await fees.first().textContent()).toContain("Barème d'honoraires de l'agence");
      // The result is never presented as an expert appraisal: those words only appear in the mention that says it is not one.
      expect(text.split(IMMO_RANGE_MENTION).join(' ')).not.toMatch(/expertise|avis de valeur/iu);

      // The share link and the page address carry no trace of the address.
      await page.click('[data-testid="share"]');
      await page.waitForFunction(() => document.querySelector('[data-testid="share"]')?.textContent?.includes('Lien copié'));
      const link = await page.evaluate(() => navigator.clipboard.readText());
      const payload = Buffer.from(link.split('#e=')[1] ?? '', 'base64url').toString('utf8');
      expect(payload).toContain('69003');
      for (const value of ['Essais', 'Ville-Test', ADDRESS]) {
        expect(payload).not.toContain(value);
        expect(decodeURIComponent(page.url())).not.toContain(value);
      }

      await fillContact(page);
      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
      const checked = validateSubmission(watch.leads[0]);
      expect(checked.ok, JSON.stringify(checked)).toBe(true);
      if (checked.ok) {
        const { lead } = checked.value;
        expect(lead.trade).toBe('immobilier');
        expect(lead.project.inputs.adresse).toBe(ADDRESS);
        expect(lead.project.inputs.cp).toBe('69003');
        expect(lead.estimate?.valuation?.propertyType).toBe('appartement');
        expect(lead.estimate?.valuation?.sales).toBeGreaterThan(0);
        expect(lead.identity.lastName).toBe(TEST_CONTACT.lastName);
      }
      // No storage, no cookie, no address in the page address.
      expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0, 0, '']);
      expect(decodeURIComponent(page.url())).not.toContain('Essais');
      expect(watch.errors).toEqual([]);
      // Besides the geocoding stand-in, only the anti-robot script (also a stand-in) was asked to another host.
      expect([...new Set(watch.external.map((url) => new URL(url).origin))]).toEqual(['https://challenges.cloudflare.com']);
    } finally {
      await context.close();
    }
  });

  it('shows no value where too few sales are known, and offers a visit instead', async () => {
    const { context, page, watch } = await open(browser, originOf(demo));
    try {
      await sceneSettled(page);
      // A house in the historic centre: too few comparable sales in the demonstration data.
      await page.fill('#e3d-f-cp-input', '69001');
      await page.locator('#e3d-f-type input[value="maison"]').check({ force: true });
      await reachResult(page);
      expect(((await page.textContent('[data-testid="price-range"]')) ?? '').trim()).toBe("À estimer lors d'une visite");
      expect(await page.textContent('.price [aria-live="polite"]')).toBe("Votre bien sera estimé lors d'une visite.");
      expect(await page.locator('[data-testid="valuation-adjustments"]').count()).toBe(0);
      expect(await page.locator('[data-testid="confidence"]').count()).toBe(0);
      expect(await page.getByRole('button', { name: 'Demander une visite' }).count()).toBe(1);
      expect((await page.textContent('.app')) ?? '').not.toMatch(/\d\s?€/u);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('declares the geocoding service in the content policy, and keeps the page out of search engines', async () => {
    const response = await fetch(originOf(demo));
    const policy = response.headers.get('content-security-policy') ?? '';
    expect(policy).toContain("connect-src 'self' https://data.geopf.fr;");
    expect(policy).not.toMatch(/geopf[^;]*;.*geopf/u);
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    await response.body?.cancel();
  });
});
