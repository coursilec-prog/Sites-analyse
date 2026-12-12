/**
 * Client settings that change what the visitor sees: hidden prices, price shown only after
 * the request, phone number, booking page and logo. Tested on variants of the pergola demonstration
 * built from a temporary configuration (see `global-setup.ts`).
 */
import type { Server } from 'node:http';
import { validateSubmission } from '@e3d/lead';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeServer, distOf, fillContact, launch, open, originOf, reachResult, serveDist, VARIANT_BOOKING, VARIANT_PHONE, VARIANTS } from './helpers';
import type { LeadReply } from './helpers';

const hidden = VARIANTS[0]!;
const gated = VARIANTS[1]!;
let browser: Browser;
const servers: Server[] = [];

beforeAll(async () => {
  for (const variant of [hidden, gated]) servers.push(await serveDist(distOf(variant), variant.port));
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map(closeServer));
});

describe('flags.hidePrice', () => {
  it('never shows an amount, before or after the request, and sends no estimate', async () => {
    const { context, page, watch } = await open(browser, originOf(hidden));
    try {
      await reachResult(page);
      const noAmount = async (): Promise<void> => {
        expect(await page.locator('[data-testid="price-range"], .lines, .totals, .offers, .separate').count()).toBe(0);
        expect(await page.locator('.panel').innerText()).not.toMatch(/\d\s?€/u);
        expect(await page.locator('.print-sheet').count()).toBe(1);
        expect(await page.locator('.print-sheet').evaluate((sheet) => sheet.textContent ?? '')).not.toMatch(/\d\s?€/u);
      };
      await noAmount();
      expect(await page.textContent('.panel__title')).toBe('Votre projet est prêt');
      expect(await page.textContent('.price--hidden')).toContain('ne publie pas de prix en ligne');
      // What does not depend on a price is still said.
      expect(await page.locator('.block--warning').count()).toBe(1);

      await fillContact(page);
      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
      await noAmount();
      const checked = validateSubmission(watch.leads[0]);
      expect(checked.ok).toBe(true);
      if (checked.ok) expect(checked.value.lead.estimate).toBeNull();
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});

describe('flags.showPriceBeforeContact = false, phone and booking', () => {
  it('shows the estimate only once the request is confirmed', async () => {
    const lead: LeadReply = (attempt) =>
      attempt === 1 ? { status: 502, body: { ok: false, error: 'delivery-failed' } } : { status: 200, body: { ok: true, reference: 'EST-261210-TESTCD' } };
    const { context, page, watch } = await open(browser, originOf(gated), { lead });
    try {
      await reachResult(page);
      const priceShown = (): Promise<number> => page.locator('[data-testid="price-range"], .lines, .offers').count();
      expect(await priceShown()).toBe(0);
      expect(await page.locator('.panel').innerText()).not.toMatch(/\d\s?€/u);
      expect(await page.textContent('.result--gated')).toContain('Votre estimation est prête');
      expect(await page.locator('.print-sheet').count()).toBe(0);
      // The phone of the company is offered in the header.
      expect(await page.getAttribute('.header__phone', 'href')).toBe('tel:0199005678');
      // Its logo, shipped from the public folder of the client, comes before its name.
      const logo = page.locator('img.header__logo');
      expect(await logo.getAttribute('src')).toBe('/logo.svg');
      expect(await logo.getAttribute('alt')).toBe('Entreprise Démo');
      await page.waitForFunction(() => (document.querySelector('img.header__logo') as HTMLImageElement | null)?.naturalWidth);
      expect(await page.locator('.header__brand').evaluate((brand) => [...brand.children].map((child) => child.className))).toEqual(['header__logo', 'header__text']);

      await fillContact(page);
      await page.click('[data-testid="lead-submit"]');
      // A failed request unlocks nothing, and gives the direct contact of the company.
      const failure = page.locator('[data-testid="lead-failure"]');
      await failure.waitFor({ timeout: 20_000 });
      expect(await priceShown()).toBe(0);
      expect(await failure.locator('a[href="tel:0199005678"]').textContent()).toContain(VARIANT_PHONE);
      expect(await failure.locator('a[href^="mailto:"]').count()).toBe(1);

      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
      await page.waitForSelector('[data-testid="price-range"]');
      expect(await page.locator('.lines__row').count()).toBeGreaterThan(0);
      // The booking page of the company, in a new tab, without giving it the referrer.
      const booking = page.locator(`a[href="${VARIANT_BOOKING}"]`);
      expect(await booking.getAttribute('target')).toBe('_blank');
      expect(await booking.getAttribute('rel')).toBe('noopener noreferrer');
      const checked = validateSubmission(watch.leads[1]);
      expect(checked.ok).toBe(true);
      if (checked.ok) expect(checked.value.lead.estimate).not.toBeNull();
      expect(watch.errors.filter((text) => !text.includes('502'))).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
