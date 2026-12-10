/**
 * Field types that no template of the repository uses yet (`select`, `address`, `rooms`,
 * `lines`), on a variant of the pergola demonstration whose template gets one of each
 * (see `global-setup.ts`): rendering, validation, keyboard labels, and what reaches the lead.
 */
import type { Server } from 'node:http';
import { validateSubmission } from '@e3d/lead';
import type { Browser, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { answerStep, closeServer, distOf, fillContact, launch, open, originOf, serveDist, VARIANTS } from './helpers';

const variant = VARIANTS[2]!;
/**
 * Fictitious address, typed by the visitor: it must reach the company, and the address suggestions
 * service (answered here by a local stand-in) must receive it alone.
 */
const ADDRESS = '12 rue des Essais, 69003 Ville-Test';
let browser: Browser;
let server: Server;

beforeAll(async () => {
  server = await serveDist(distOf(variant), variant.port);
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await closeServer(server);
});

const stepOf = (page: Page): Promise<string | null> => page.getAttribute('.app', 'data-step');

async function next(page: Page): Promise<void> {
  await page.locator('.step__nav button[type="submit"]').click();
}

describe('field types outside the four demonstrations', () => {
  it('renders, validates and sends a select, an address, rooms and lines', async () => {
    const { context, page, watch } = await open(browser, originOf(variant));
    try {
      for (let guard = 0; guard < 8 && (await stepOf(page)) !== 'projet'; guard += 1) {
        const step = await stepOf(page);
        await answerStep(page);
        await next(page);
        await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step);
      }
      expect(await stepOf(page)).toBe('projet');

      // Every control has a label; the lists start empty.
      expect(await page.locator('label[for="e3d-f-acces-input"]').textContent()).toContain('Accès au chantier');
      expect(await page.locator('label[for="e3d-f-adresse-input"]').textContent()).toContain('Adresse du chantier');
      expect(await page.locator('#e3d-f-pieces legend').first().textContent()).toContain('Pièces concernées');
      expect(await page.locator('#e3d-f-prestations legend').first().textContent()).toContain('Prestations complémentaires');
      expect(await page.locator('#e3d-f-pieces .list__row, #e3d-f-prestations .list__row').count()).toBe(0);

      // The required select blocks the step until an option is chosen.
      await answerStep(page);
      await next(page);
      await page.waitForSelector('#e3d-f-acces-error');
      expect(await stepOf(page)).toBe('projet');
      expect(await page.getAttribute('#e3d-f-acces-input', 'aria-invalid')).toBe('true');
      expect(await page.getAttribute('#e3d-f-acces-input', 'aria-describedby')).toContain('e3d-f-acces-error');
      await page.selectOption('#e3d-f-acces-input', 'etroit');
      const geocoding: string[] = [];
      await page.route('https://data.geopf.fr/**', async (route) => {
        geocoding.push(route.request().url());
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ type: 'FeatureCollection', features: [] }),
        });
      });
      const suggested = page.waitForRequest((request) => request.url().startsWith('https://data.geopf.fr/'));
      await page.fill('#e3d-f-adresse-input', ADDRESS);
      await suggested;
      // Without any suggestion, the list stays closed and the typed address stays as it is.
      expect(await page.getAttribute('#e3d-f-adresse-input', 'aria-expanded')).toBe('false');
      expect(geocoding.length).toBeGreaterThan(0);
      for (const url of geocoding) {
        const target = new URL(url);
        expect(`${target.origin}${target.pathname}`).toBe('https://data.geopf.fr/geocodage/search');
        expect(target.searchParams.get('q')).toBe(ADDRESS);
        expect([...target.searchParams.keys()].sort()).toEqual(['autocomplete', 'index', 'limit', 'q']);
      }

      // Rooms: two added, the second removed, the first filled (French decimal comma).
      const rooms = page.locator('#e3d-f-pieces');
      await rooms.getByRole('button', { name: 'Ajouter une pièce' }).click();
      await rooms.getByRole('button', { name: 'Ajouter une pièce' }).click();
      expect(await rooms.locator('.list__row').count()).toBe(2);
      await rooms.getByRole('button', { name: 'Supprimer : Pièce 2' }).click();
      expect(await rooms.locator('.list__row').count()).toBe(1);
      await rooms.getByLabel('Nom de la pièce').fill('Salon');
      await rooms.getByLabel('Surface (m²)').fill('24,5');
      await rooms.getByLabel('Surface (m²)').blur();

      // Lines: one designation and its quantity.
      const lines = page.locator('#e3d-f-prestations');
      await lines.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await lines.getByLabel('Désignation').fill('Éclairage');
      await lines.getByLabel('Quantité').fill('3');
      await lines.getByLabel('Quantité').blur();

      // Touch targets of the new controls.
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('#e3d-f-acces select, #e3d-f-adresse input, #e3d-f-pieces button, #e3d-f-pieces input, #e3d-f-prestations button, #e3d-f-prestations input')]
          .map((element) => ({ rect: element.getBoundingClientRect(), html: element.outerHTML.slice(0, 80) }))
          .filter(({ rect }) => rect.height < 44 || rect.width < 44)
          .map(({ html }) => html),
      );
      expect(small).toEqual([]);

      await next(page);
      await page.waitForFunction(() => document.querySelector('.app')?.getAttribute('data-view') === 'result');

      // The share link keeps the select, and neither the address nor the lists.
      await page.click('[data-testid="share"]');
      await page.waitForFunction(() => document.querySelector('[data-testid="share"]')?.textContent?.includes('Lien copié'));
      const link = await page.evaluate(() => navigator.clipboard.readText());
      const payload = Buffer.from(link.split('#e=')[1] ?? '', 'base64url').toString('utf8');
      expect(payload).toContain('etroit');
      for (const value of ['Essais', 'Ville-Test', 'Salon', 'Éclairage']) expect(payload).not.toContain(value);

      await fillContact(page);
      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
      const checked = validateSubmission(watch.leads[0]);
      expect(checked.ok).toBe(true);
      if (checked.ok) {
        const { inputs, summary } = checked.value.lead.project;
        expect(inputs.acces).toBe('etroit');
        expect(inputs.adresse).toBe(ADDRESS);
        expect(inputs.pieces).toEqual([{ name: 'Salon', area: 24.5 }]);
        expect(inputs.prestations).toEqual([{ label: 'Éclairage', quantity: 3 }]);
        expect(summary).toContainEqual({ label: 'Accès au chantier', value: 'Passage étroit' });
        expect(summary).toContainEqual({ label: 'Adresse du chantier', value: ADDRESS });
      }
      expect(watch.errors).toEqual([]);
      // Besides the address suggestions checked above, nothing but the anti-robot script (replaced by
      // a local stand-in) was asked to another host.
      expect(watch.external.filter((url) => new URL(url).origin !== 'https://challenges.cloudflare.com')).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
