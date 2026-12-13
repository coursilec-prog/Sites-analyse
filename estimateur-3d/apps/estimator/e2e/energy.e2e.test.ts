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
import { answerStep, appRoot, closeServer, DEMOS, distOf, launch, open, originOf, reachResult, serveDist } from './helpers';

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

  const clim = ENERGY_DEMOS.find((demo) => demo.trade === 'climatisation');
  it.runIf(clim)('demo-climatisation: up to 8 rooms, VAT by part, the CEE premium left to its dated benchmark', async () => {
    const { context, page, watch } = await open(browser, originOf(clim!));
    try {
      await answerStep(page);
      await page.locator('.step__nav button[type="submit"]').click();
      await page.waitForFunction(() => document.querySelector('.app')?.getAttribute('data-step') === 'pieces');

      // Rooms: a new one starts at the smallest accepted area; the list stops at 8.
      const rooms = page.locator('#e3d-f-pieces');
      const areas = rooms.getByLabel('Surface (m²)');
      expect(await rooms.locator('.list__row').count()).toBe(2);
      const add = rooms.getByRole('button', { name: 'Ajouter une pièce' });
      await add.click();
      expect(await areas.nth(2).inputValue()).toBe('5');
      while ((await rooms.locator('.list__row').count()) < 8) await add.click();
      expect(await add.count()).toBe(0);
      // An area out of bounds is refused, with the bounds.
      await areas.nth(7).fill('80');
      await areas.nth(7).blur();
      await page.locator('.step__nav button[type="submit"]').click();
      await page.waitForSelector('#e3d-f-pieces-error');
      expect(flat(await page.innerText('#e3d-f-pieces-error'))).toBe('Indiquez pour chaque pièce une surface de 5 à 60 m².');
      for (let count = 8; count > 3; count -= 1) await rooms.getByRole('button', { name: `Supprimer : Pièce ${count}` }).click();
      expect(await add.count()).toBe(1);
      await areas.nth(2).fill('14,5');
      await areas.nth(2).blur();
      await reachResult(page);

      // Three rooms: a trisplit, equipment at 20 %, installation at 10 % (home of more than 2 years).
      const main = flat(await page.innerText('main'));
      expect(main).toContain('Climatisation trisplit réversible');
      expect(main).toContain('TVA : 20 % sur le matériel, exclu du taux de 10 %, et 10 % sur la pose');
      expect(flat(await page.innerText('[data-testid="energy-sizing"]'))).toMatch(/^Environ \d+(?:,5)? kW$/u);
      // The premium is never given an amount without the schedule of the company.
      const aids = flat(await page.innerText('[data-testid="energy-aids"]'));
      expect(aids).toContain('Prime CEE « pompe à chaleur air/air » (fiche BAR-TH-129)');
      expect(aids).toContain('Non chiffrée');
      expect(aids).toContain('Repère Selectra du 23/07/2026 : de 300 à 900 € environ, à confirmer.');
      expect(main).toContain('MaPrimeRénov’ ne finance ni la climatisation ni les pompes à chaleur air/air.');
      expect(await page.locator('[data-testid="energy-net-cost"]').count()).toBe(0);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  const pv = ENERGY_DEMOS.find((demo) => demo.trade === 'photovoltaique');
  it.runIf(pv)('demo-photovoltaique: the priced modules drawn, production and payback with their assumptions, no aid', async () => {
    const { context, page, watch } = await open(browser, originOf(pv!));
    try {
      // The scene fills the default face (30 m², 30°, south) exactly as the estimate does.
      expect(flat(await page.textContent('#e3d-scene-description'))).toContain('8 panneaux de 425 Wc (3,4 kWc) en 2 rangées');
      await reachResult(page);
      const main = flat(await page.innerText('main'));
      expect(main).toContain('Installation photovoltaïque de 3,4 kWc : 8 modules de 425 Wc');
      // One VAT paragraph: the rate retained, then when the reduced rate applies.
      expect(main).toContain('TVA retenue : 20 % (installation photovoltaïque). Le taux réduit de 5,5 % ne s’applique, depuis le 01/12/2026, qu’à une installation de 9 kWc au plus');
      expect((await page.locator('.block__note').allTextContents()).filter((text) => text.startsWith('TVA'))).toHaveLength(1);
      expect(flat(await page.innerText('[data-testid="energy-sizing"]'))).toMatch(/^Environ \d[\d ]* kWh par an$/u);
      expect(flat(await page.innerText('[data-testid="energy-savings"]'))).toMatch(/^De \d[\d ]* € à \d[\d ]* € par an$/u);

      // The payback comes with its basis, the items left to the company and the assumptions.
      const savings = page.locator('.block--energy', { has: page.locator('[data-testid="energy-savings"]') });
      expect(flat(await savings.innerText())).toMatch(
        /Retour sur investissement : de \d+ à \d+ ans environ \(estimation des travaux, sans aide chiffrée ÷ économies annuelles, hors postes chiffrés par l’entreprise\)\./u,
      );
      await savings.locator('summary', { hasText: 'Hypothèses du calcul' }).click();
      const assumptions = flat(await savings.innerText());
      expect(assumptions).toContain('Part autoconsommée : 65 % de la production');
      expect(assumptions).toContain('Surplus vendu 1,1 c€ le kWh');

      // No public aid is estimated: the notes say why; no total, no net cost.
      expect(main).toContain('Prime à l’autoconsommation supprimée pour les demandes de raccordement déposées depuis le 05/06/2026');
      expect(main).toContain('MaPrimeRénov’ ne finance pas les panneaux photovoltaïques.');
      expect(await page.locator('[data-testid="energy-aids"]').count()).toBe(0);
      expect(await page.locator('[data-testid="energy-net-cost"]').count()).toBe(0);
      expect(main).not.toContain('Total des aides');
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
