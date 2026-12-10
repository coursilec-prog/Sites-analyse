/**
 * Printable summary and presentation mode, on the built page.
 */
import type { Server } from 'node:http';
import { join } from 'node:path';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeServer, DEMOS, distOf, fillContact, launch, OK_REFERENCE, open, originOf, reachResult, sceneSettled, serveDist, shotsRoot, TEST_CONTACT } from './helpers';

const veranda = DEMOS[2]!;
const pergola = DEMOS[0]!;
const keepShots = process.env.E3D_SHOTS === '1';
let browser: Browser;
const servers: Server[] = [];

beforeAll(async () => {
  for (const demo of [pergola, veranda]) servers.push(await serveDist(distOf(demo), demo.port));
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map(closeServer));
});

describe('printable summary', () => {
  it('prints an « Estimation budgétaire » with the view, the answers, the range and the legal mentions', async () => {
    const { context, page, watch } = await open(browser, originOf(veranda));
    try {
      await sceneSettled(page);
      // Nothing to print as a summary before the result.
      expect(await page.locator('.print-sheet').count()).toBe(0);
      await reachResult(page);
      const range = ((await page.textContent('[data-testid="price-range"]')) ?? '').replace(/\s+/g, ' ').trim();
      await fillContact(page);
      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });

      // The print dialog is replaced by a counter: the button must prepare the picture, then print.
      await page.evaluate(() => {
        (window as unknown as { __prints: number }).__prints = 0;
        window.print = () => {
          (window as unknown as { __prints: number }).__prints += 1;
        };
      });
      await page.click('.success__actions button:has-text("Imprimer")');
      await page.waitForFunction(() => (window as unknown as { __prints: number }).__prints === 1, undefined, { timeout: 15_000 });
      const picture = page.locator('.print-sheet__image');
      expect((await picture.getAttribute('src'))?.startsWith('blob:')).toBe(true);
      expect(await picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 100)).toBe(true);

      // On screen the sheet is hidden; on paper it is the only thing left.
      expect(await page.locator('.print-sheet').isVisible()).toBe(false);
      await page.emulateMedia({ media: 'print' });
      expect(await page.locator('.print-sheet').isVisible()).toBe(true);
      for (const hidden of ['.header', '.panel', '.stage', '.footer']) expect(await page.locator(hidden).isVisible(), hidden).toBe(false);

      const sheet = (await page.locator('.print-sheet').innerText()).replace(/[  ]/g, ' ');
      expect(await page.textContent('.print-sheet__title')).toMatch(/^Estimation budgétaire\s: Véranda$/u);
      expect(sheet).toContain(range.replace(/[  ]/g, ' '));
      expect(sheet).toContain(`Référence : ${OK_REFERENCE}`);
      expect(sheet).toContain('Estimation indicative et non contractuelle');
      expect(sheet).toContain("Taxe d'aménagement");
      expect(sheet).toContain('Votre configuration');
      expect(await page.locator('.print-sheet__summary > div').count()).toBeGreaterThan(5);
      expect(await page.locator('.print-sheet__table tbody tr').count()).toBeGreaterThan(1);
      // The summary describes the project, never the person.
      for (const value of [TEST_CONTACT.firstName, TEST_CONTACT.lastName, TEST_CONTACT.email, TEST_CONTACT.phone]) expect(sheet).not.toContain(value);
      if (keepShots) await page.pdf({ path: join(shotsRoot, 'demo-veranda-recapitulatif.pdf'), format: 'A4' });
      if (keepShots) await page.screenshot({ path: join(shotsRoot, 'demo-veranda-recapitulatif.png'), fullPage: true });
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('uses the schematic drawing when no picture of the 3D view was taken', async () => {
    const { context, page } = await open(browser, originOf(pergola));
    try {
      await reachResult(page);
      await page.emulateMedia({ media: 'print' });
      expect((await page.locator('.print-sheet__image').getAttribute('src'))?.startsWith('data:image/svg+xml')).toBe(true);
      expect(await page.textContent('.print-sheet__title')).toMatch(/^Estimation budgétaire/);
    } finally {
      await context.close();
    }
  });
});

describe('presentation mode', () => {
  it('fills the screen without margins, and can be left', async () => {
    const { context, page, watch } = await open(browser, originOf(pergola), { viewport: { width: 1280, height: 800 }, deviceScaleFactor: keepShots ? 2 : 1 });
    try {
      await sceneSettled(page);
      const toggle = page.locator('.header__presentation');
      expect(await toggle.getAttribute('aria-pressed')).toBe('false');
      await toggle.click();
      await page.waitForSelector('.app--presentation');
      expect(await toggle.getAttribute('aria-pressed')).toBe('true');
      const box = await page.locator('.scene__view').boundingBox();
      const panel = await page.locator('.panel').boundingBox();
      expect(box?.x).toBe(0);
      expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(800);
      expect(Math.round((panel?.x ?? 0) + (panel?.width ?? 0))).toBe(1280);
      expect(await page.locator('.footer').isVisible()).toBe(false);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(800);
      await page.waitForTimeout(500);
      if (keepShots) await page.screenshot({ path: join(shotsRoot, 'demo-pergola-presentation.png') });

      // The journey still works there.
      await reachResult(page);
      expect(await page.locator('[data-testid="price-range"]').count()).toBe(1);
      await toggle.click();
      await page.waitForFunction(() => document.querySelector('.app--presentation') === null);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('can be opened directly with ?presentation=1', async () => {
    const { context, page } = await open(browser, `${originOf(pergola)}/?presentation=1`);
    try {
      expect(await page.locator('.app--presentation').count()).toBe(1);
    } finally {
      await context.close();
    }
  });
});
