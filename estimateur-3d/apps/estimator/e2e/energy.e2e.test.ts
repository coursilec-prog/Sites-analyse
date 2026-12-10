/**
 * Energy trades (heat pump, air conditioning, solar): the France Rénov' banner at the top of the
 * page, the phone box worded as a callback request (phone canvassing is banned for energy
 * renovation), and, where aids are estimated, the dated schedule next to every amount.
 */
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import { consentRequests, FRANCE_RENOV_BANNER_TEXT, FRANCE_RENOV_URL, findForbiddenWording } from '@e3d/legal';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appRoot, closeServer, DEMOS, distOf, launch, open, originOf, reachResult, serveDist } from './helpers';

const ENERGY_TRADES = new Set(['pac', 'climatisation', 'photovoltaique']);
const ENERGY_DEMOS = DEMOS.filter((demo) => ENERGY_TRADES.has(demo.trade));
/** No-break and narrow no-break spaces read as plain spaces. */
const flat = (text: string | null): string => (text ?? '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

let browser: Browser;
const servers: Server[] = [];

beforeAll(async () => {
  for (const demo of ENERGY_DEMOS) servers.push(await serveDist(distOf(demo), demo.port));
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map(closeServer));
});

function configOf(id: string): { template: never; client: never } {
  const root = join(appRoot, '../..');
  const client = JSON.parse(readFileSync(join(root, 'configs/clients', id, 'config.json'), 'utf8')) as { trade: string };
  const template = JSON.parse(readFileSync(join(root, 'configs/templates', `${client.trade}.json`), 'utf8')) as never;
  return { template, client: client as never };
}

describe('energy demonstrations', () => {
  it('cover the three energy trades present in the repository', () => {
    expect(ENERGY_DEMOS.length).toBeGreaterThan(0);
  });

  for (const demo of ENERGY_DEMOS) {
    it(`${demo.id}: France Rénov' banner on top, callback request instead of a phone opt-in`, async () => {
      const { context, page, watch } = await open(browser, originOf(demo));
      try {
        // The banner is the first thing of the page, before the header, on every step.
        const banner = page.locator('.app > .banner');
        expect(await banner.count()).toBe(1);
        expect(await page.evaluate(() => document.querySelector('.app')?.firstElementChild?.classList.contains('banner'))).toBe(true);
        expect(flat(await banner.innerText())).toContain(flat(FRANCE_RENOV_BANNER_TEXT));
        expect(await banner.locator(`a[href="${FRANCE_RENOV_URL}"]`).count()).toBe(1);

        await reachResult(page);
        expect(await page.getAttribute('.app', 'data-view')).toBe('result');
        expect(await page.locator('.app > .banner').count()).toBe(1);

        // Phone box: an explicit request to be called back, never an agreement to receive calls.
        const { template, client } = configOf(demo.id);
        const phone = consentRequests(template, client).find((request) => request.kind === 'phone');
        expect(phone?.text).toMatch(/^Je demande à être rappelé\(e\) par /u);
        const label = flat(await page.innerText('label[for="e3d-consent-phone"]'));
        expect(label).toContain(flat(phone?.text ?? '-'));
        expect(label).not.toMatch(/j'accepte d'être (?:appelé|contacté)/iu);
        expect(await page.isChecked('#e3d-consent-phone')).toBe(false);

        // No forbidden wording about aids anywhere on the result.
        const text = flat(await page.innerText('main'));
        expect(findForbiddenWording(text).map((match) => match.id)).toEqual([]);
        expect(watch.errors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }

  const pac = ENERGY_DEMOS.find((demo) => demo.trade === 'pac');
  it.runIf(pac)('demo-pac: dated aids, estimated net cost and cumulative savings', async () => {
    const { context, page, watch } = await open(browser, originOf(pac!));
    try {
      await reachResult(page);
      const aids = page.locator('[data-testid="energy-aids"]');
      expect(await aids.count()).toBe(1);
      // Every amount comes with the date of its schedule, never as granted.
      const block = flat(await page.locator('.block--energy', { has: aids }).innerText());
      expect(block).toContain("Aides estimées selon le barème en vigueur au 10/12/2026, sous réserve d'éligibilité. Entreprise RGE requise.");
      expect(block).toContain('Nouveau dispositif au 01/01/2027, montants à confirmer.');
      expect(flat(await page.innerText('[data-testid="energy-net-cost"] .net-cost__value'))).toMatch(/^De \d[\d ]* € à \d[\d ]* €$/u);
      expect(flat(await page.innerText('[data-testid="energy-sizing"]'))).toMatch(/^Environ \d+(?:,5)? kW$/u);
      expect(flat(await page.innerText('[data-testid="energy-savings"]'))).toMatch(/^De \d[\d ]* € à \d[\d ]* € par an$/u);

      // The chart answers the keyboard and keeps its values in a table.
      const plot = page.locator('[data-testid="energy-savings-chart"] .savings-chart__plot');
      await plot.focus();
      await page.keyboard.press('End');
      expect(flat(await page.innerText('.savings-chart__tip'))).toMatch(/^Après \d+ ans De \d[\d ]* € à \d[\d ]* € Économies cumulées estimées$/u);
      expect(await page.locator('.savings-chart__table tbody tr').count()).toBeGreaterThanOrEqual(10);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
