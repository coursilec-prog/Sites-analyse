/**
 * Interior trades on their built pages: joinery with the France Rénov' banner and dated aids,
 * the kitchen whose fronts and worktop change in the scene as they are chosen, the bathroom whose
 * MaPrimeAdapt' amount is estimated only with the age and the income bracket, never as granted.
 */
import type { Server } from 'node:http';
import { FRANCE_RENOV_BANNER_TEXT, findForbiddenWording } from '@e3d/legal';
import type { Browser, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { answerStep, closeServer, DEMOS, distOf, launch, open, originOf, reachResult, sceneSettled, serveDist } from './helpers';

const TRADES = new Set(['menuiseries', 'cuisine', 'salle-de-bain']);
const INTERIOR_DEMOS = DEMOS.filter((demo) => TRADES.has(demo.trade));
const demoOf = (trade: string) => INTERIOR_DEMOS.find((demo) => demo.trade === trade);
/** No-break and narrow no-break spaces read as plain spaces. */
const flat = (text: string | null): string => (text ?? '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
const RANGE = /^De (\d[\d ]*) € à (\d[\d ]*) €$/u;
const euros = (text: string): number => Number(text.replace(/\D/g, ''));

let browser: Browser;
const servers: Server[] = [];

beforeAll(async () => {
  for (const demo of INTERIOR_DEMOS) servers.push(await serveDist(distOf(demo), demo.port));
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map(closeServer));
});

const stepOf = (page: Page): Promise<string | null> => page.getAttribute('.app', 'data-step');

async function next(page: Page): Promise<void> {
  const step = await stepOf(page);
  await answerStep(page);
  await page.locator('.step__nav button[type="submit"]').click();
  await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step, { timeout: 10_000 });
}

/** Answers the steps with their defaults until the given one. */
async function goTo(page: Page, step: string): Promise<void> {
  for (let guard = 0; guard < 12 && (await stepOf(page)) !== step; guard += 1) await next(page);
  expect(await stepOf(page)).toBe(step);
}

async function choose(page: Page, field: string, option: string): Promise<void> {
  await page.locator(`#e3d-f-${field} input[value="${option}"]`).check({ force: true });
}

async function sceneText(page: Page): Promise<string> {
  return flat(await page.locator('.scene__details p').first().textContent());
}

describe('interior demonstrations', () => {
  it('cover the three interior trades', () => {
    expect(INTERIOR_DEMOS.map((demo) => demo.trade).sort()).toEqual(['cuisine', 'menuiseries', 'salle-de-bain']);
  });

  for (const demo of INTERIOR_DEMOS) {
    it(`${demo.id}: phone box worded as a callback request, no forbidden wording about aids`, async () => {
      const { context, page, watch } = await open(browser, originOf(demo));
      try {
        expect(await sceneSettled(page)).toBe('ready');
        await reachResult(page);
        const label = flat(await page.innerText('label[for="e3d-consent-phone"]'));
        if (demo.trade === 'cuisine') {
          // A kitchen is not an energy renovation: the usual opt-in.
          expect(label).not.toContain('Je demande à être rappelé(e)');
        } else {
          expect(label).toContain('Je demande à être rappelé(e) par ');
        }
        expect(await page.isChecked('#e3d-consent-phone')).toBe(false);
        expect(findForbiddenWording(flat(await page.innerText('main'))).map((match) => match.id)).toEqual([]);
        expect(watch.errors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }

  const joinery = demoOf('menuiseries');
  it.runIf(joinery)('demo-menuiseries: France Rénov’ banner, the facade drawn from the products, dated aids', async () => {
    const { context, page, watch } = await open(browser, originOf(joinery!));
    try {
      expect(await sceneSettled(page)).toBe('ready');
      const banner = page.locator('.app > .banner');
      expect(await banner.count()).toBe(1);
      expect(flat(await banner.innerText())).toContain(flat(FRANCE_RENOV_BANNER_TEXT));

      // Adding an entrance door adds it to the facade.
      expect(await sceneText(page)).not.toContain('porte d’entrée');
      await page.locator('#e3d-f-produits input[value="porte-entree"]').check({ force: true });
      await expect.poll(() => sceneText(page)).toContain('1 porte d’entrée');

      await goTo(page, 'pose');
      await choose(page, 'vitrageActuel', 'simple');
      await reachResult(page);
      expect(await page.getAttribute('.app', 'data-view')).toBe('result');
      const block = flat(await page.locator('.block--energy', { has: page.locator('[data-testid="energy-aids"]') }).innerText());
      expect(block).toMatch(/barème en vigueur au \d{2}\/\d{2}\/\d{4}/u);
      expect(block).toContain("sous réserve d'éligibilité");
      const net = page.locator('[data-testid="energy-net-cost"] .net-cost__value');
      if ((await net.count()) > 0) {
        const match = RANGE.exec(flat(await net.innerText()));
        expect(match).not.toBeNull();
        expect(euros(match![1]!)).toBeGreaterThan(0);
      }
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  const kitchen = demoOf('cuisine');
  it.runIf(kitchen)('demo-cuisine: layout, fronts and worktop change the scene as they are chosen', async () => {
    const { context, page, watch } = await open(browser, originOf(kitchen!));
    try {
      expect(await sceneSettled(page)).toBe('ready');
      expect(await sceneText(page)).toContain('Cuisine en L');
      await choose(page, 'implantation', 'ilot');
      await expect.poll(() => sceneText(page)).toContain('Cuisine avec îlot central');

      await goTo(page, 'finitions');
      await choose(page, 'facades', 'laque');
      await choose(page, 'couleurFacades', 'ral-5003');
      await choose(page, 'plan', 'quartz');
      await expect.poll(() => sceneText(page)).toContain('façades laquées');
      const text = await sceneText(page);
      expect(text).toContain('plan de travail en quartz');
      expect(await page.getAttribute('.scene', 'data-status')).toBe('ready');

      await reachResult(page);
      expect(flat(await page.textContent('[data-testid="price-range"]'))).toMatch(/^\d[\d ]* € à \d[\d ]* €/u);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  const bathroom = demoOf('salle-de-bain');
  it.runIf(bathroom)('demo-salle-de-bain: bathtub replaced by a shower, MaPrimeAdapt’ estimated with its schedule, never granted', async () => {
    const { context, page, watch } = await open(browser, originOf(bathroom!));
    try {
      expect(await sceneSettled(page)).toBe('ready');
      expect(await page.locator('.app > .banner').count()).toBe(0);
      await choose(page, 'projet', 'baignoire-douche');
      await choose(page, 'age', '70-plus');
      await expect.poll(() => sceneText(page)).toContain('à la place de l’ancienne baignoire');

      await goTo(page, 'piece');
      await choose(page, 'nouvelleDouche', 'securisee');
      await goTo(page, 'finitions');
      await page.locator('#e3d-f-securite input[value="siege"]').check({ force: true });
      await page.locator('#e3d-f-securite input[value="barres"]').check({ force: true });
      await goTo(page, 'aides');
      await choose(page, 'residencePrincipale', 'true');
      await page.fill('#e3d-f-foyer-input', '1');
      await page.locator('#e3d-f-foyer-input').blur();
      await choose(page, 'trancheRevenus', 'rfr-moins-15000');
      await reachResult(page);
      expect(await page.getAttribute('.app', 'data-view')).toBe('result');

      const aids = page.locator('[data-testid="energy-aids"]');
      expect(await aids.count()).toBe(1);
      const block = flat(await page.locator('.block--energy', { has: aids }).innerText());
      expect(block).toContain("MaPrimeAdapt'");
      expect(block).toMatch(/barème en vigueur au \d{2}\/\d{2}\/\d{4}/u);
      expect(block).toContain("sous réserve d'éligibilité");
      // What is left to pay is a range, never zero.
      const match = RANGE.exec(flat(await page.innerText('[data-testid="energy-net-cost"] .net-cost__value')));
      expect(match).not.toBeNull();
      expect(euros(match![1]!)).toBeGreaterThan(0);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it.runIf(bathroom)('demo-salle-de-bain: no amount without the income bracket', async () => {
    const { context, page, watch } = await open(browser, originOf(bathroom!));
    try {
      expect(await sceneSettled(page)).toBe('ready');
      await choose(page, 'age', '70-plus');
      await goTo(page, 'aides');
      await choose(page, 'residencePrincipale', 'true');
      await choose(page, 'trancheRevenus', 'non-communique');
      await reachResult(page);
      expect(await page.locator('[data-testid="energy-net-cost"]').count()).toBe(0);
      expect(flat(await page.innerText('main'))).toContain('Indiquez la tranche de revenu fiscal du foyer qui occupe le logement pour estimer cette aide.');
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
