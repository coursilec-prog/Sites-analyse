/**
 * End-to-end journeys on the built pages (never the dev server), in a real browser.
 * `/api/lead` is intercepted: no email is sent, no real service is called. The anti-robot
 * script is replaced by a local stand-in (see `helpers.ts`); nothing else may leave the page.
 */
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import { validateSubmission } from '@e3d/lead';
import { consentRequests } from '@e3d/legal';
import type { Browser, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  appRoot,
  closeServer,
  DEMOS,
  distOf,
  fillContact,
  launch,
  OK_REFERENCE,
  open,
  originOf,
  reachResult,
  sceneSettled,
  serveDist,
  TEST_CONTACT,
} from './helpers';
import type { Demo, LeadReply } from './helpers';

const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
const PRICE_RANGE = /^\d[\d\s]*\s€\sà\s\d[\d\s]*\s€$/u;
const pergola = DEMOS[0]!;

let browser: Browser;
const servers: Server[] = [];

beforeAll(async () => {
  for (const demo of DEMOS) servers.push(await serveDist(distOf(demo), demo.port));
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map(closeServer));
});

function configOf(demo: Demo): { template: never; client: never } {
  const root = join(appRoot, '../..');
  const client = JSON.parse(readFileSync(join(root, 'configs/clients', demo.id, 'config.json'), 'utf8')) as { trade: string };
  const template = JSON.parse(readFileSync(join(root, 'configs/templates', `${client.trade}.json`), 'utf8')) as never;
  return { template, client: client as never };
}

async function priceRange(page: Page): Promise<string> {
  return ((await page.textContent('[data-testid="price-range"]')) ?? '').trim();
}

async function storageSizes(page: Page): Promise<{ local: number; session: number; cookies: string }> {
  return page.evaluate(() => ({ local: window.localStorage.length, session: window.sessionStorage.length, cookies: document.cookie }));
}

/** No trace of the test identity outside the request body. */
async function expectNoPersonalDataLeft(page: Page): Promise<void> {
  expect(await storageSizes(page)).toEqual({ local: 0, session: 0, cookies: '' });
  const url = page.url();
  for (const value of [TEST_CONTACT.firstName, TEST_CONTACT.lastName, 'courriel.example', '0199001234']) {
    expect(url).not.toContain(value);
    expect(decodeURIComponent(url)).not.toContain(value);
  }
}

describe('full journey of each demonstration', () => {
  for (const demo of DEMOS) {
    it(`${demo.id}: from the first step to the confirmed request`, async () => {
      const { context, page, watch } = await open(browser, originOf(demo));
      try {
        expect(await sceneSettled(page)).toBe('ready');
        expect(await page.title()).toContain('Entreprise Démo');
        expect(await page.getAttribute('.app', 'data-view')).toBe('config');
        // A client build offers the share link and the presentation mode (a prospect demonstration does not).
        expect(await page.locator('.header [data-testid="share"]').count()).toBe(1);
        expect(await page.locator('.header__presentation').count()).toBe(1);
        // The price is not shown while configuring.
        expect(await page.locator('[data-testid="price-range"]').count()).toBe(0);

        await reachResult(page);
        expect(await page.getAttribute('.app', 'data-view')).toBe('result');
        expect(await priceRange(page)).toMatch(PRICE_RANGE);
        // A range, announced politely, never called a quote.
        const live = page.locator('.price [aria-live="polite"]');
        // A property is valued, not priced: no VAT, and the step-by-step calculation replaces the lines.
        const valuation = demo.trade === 'immobilier';
        expect(await live.textContent()).toMatch(valuation ? /^Estimation de la valeur de votre bien\s: de .+ à .+\.$/u : /^Estimation de votre projet\s: de .+ à .+ TTC\.$/u);
        expect(await page.textContent('.price__label')).toMatch(/^Estimation/);
        expect(await page.locator('.price .mentions__item').first().textContent()).toContain('Estimation indicative');
        expect(await page.locator(valuation ? '[data-testid="valuation-adjustments"] li' : '.lines__row').count()).toBeGreaterThan(0);
        // The detail is to the euro, like the range: no cents.
        expect((await page.locator('.lines, .totals').allTextContents()).join(' ')).not.toMatch(/\d,\d{2}\s?€/u);
        expect(await page.locator('[data-testid="lead-success"]').count()).toBe(0);

        // Consent boxes are never ticked in advance.
        const boxes = page.locator('.consent__input');
        expect(await boxes.count()).toBeGreaterThan(0);
        for (const box of await boxes.all()) expect(await box.isChecked()).toBe(false);

        const displayed = new Map<string, string>();
        for (const box of await boxes.all()) {
          const id = (await box.getAttribute('id')) ?? '';
          displayed.set(id.replace('e3d-consent-', ''), (await page.textContent(`label[for="${id}"]`)) ?? '');
        }

        await fillContact(page);
        await page.click('[data-testid="lead-submit"]');
        await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
        expect(await page.textContent('[data-testid="lead-reference"]')).toBe(OK_REFERENCE);
        expect(await page.getAttribute('.app', 'data-view')).toBe('sent');
        expect(await page.locator('.contact').count()).toBe(0);

        // What was posted is exactly what the Function accepts.
        expect(watch.leads).toHaveLength(1);
        const checked = validateSubmission(watch.leads[0]);
        expect(checked.ok, JSON.stringify(checked)).toBe(true);
        if (!checked.ok) return;
        const { lead, hp, elapsedMs, turnstileToken } = checked.value;
        expect(hp).toBe('');
        expect(elapsedMs).toBeGreaterThanOrEqual(3000);
        expect(turnstileToken).toBe('XXXX.DUMMY.TOKEN.XXXX');
        expect(lead.trade).toBe(demo.trade);
        expect(lead.clientId).toBe(demo.id);
        expect(lead.identity.firstName).toBe(TEST_CONTACT.firstName);
        expect(lead.contact.email).toBe(TEST_CONTACT.email);
        expect(lead.source.embed).toBe(false);
        expect(lead.source.page).toBe(`${originOf(demo)}/`);
        // The proof keeps the exact wording that was on screen, and only the ticked boxes are true.
        const { template, client } = configOf(demo);
        const wording = new Map(consentRequests(template, client).map((request) => [request.kind, request]));
        expect(lead.consents.recontact.granted).toBe(true);
        for (const [kind, proof] of Object.entries(lead.consents)) {
          const request = wording.get(kind as 'recontact');
          expect(proof.text, kind).toBe(request?.text);
          expect(proof.version, kind).toBe(request?.version);
          // The wording kept as proof is, word for word, what was displayed next to the box.
          expect(displayed.get(kind), kind).toContain(proof.text);
          if (kind !== 'recontact') expect(proof.granted, kind).toBe(false);
        }
        expect(Object.keys(lead.consents).sort()).toEqual([...wording.keys()].sort());

        await expectNoPersonalDataLeft(page);
        expect(watch.errors).toEqual([]);
        expect([...new Set(watch.external.map((url) => new URL(url).origin))]).toEqual([TURNSTILE_ORIGIN]);
      } finally {
        await context.close();
      }
    });
  }
});

describe('sending the request', () => {
  it('shows a clear failure on a 502, keeps the answers, then succeeds on retry', async () => {
    const lead: LeadReply = (attempt) =>
      attempt === 1 ? { status: 502, body: { ok: false, error: 'delivery-failed' } } : { status: 200, body: { ok: true, reference: OK_REFERENCE } };
    const { context, page, watch } = await open(browser, originOf(pergola), { lead });
    try {
      await reachResult(page);
      const before = await priceRange(page);
      await fillContact(page);
      await page.click('[data-testid="lead-submit"]');
      const failure = page.locator('[data-testid="lead-failure"]');
      await failure.waitFor({ timeout: 20_000 });
      expect(await page.locator('[data-testid="lead-success"]').count()).toBe(0);
      expect(await failure.getAttribute('role')).toBe('alert');
      expect(await failure.textContent()).toContain("n'a pas pu être envoyée");
      expect(await failure.textContent()).toContain('Vos réponses sont conservées');
      // Direct contact of the company, from its configuration.
      expect(await failure.locator('a[href="mailto:contact@entreprise-demo.example"]').count()).toBe(1);
      // Nothing typed is lost.
      expect(await page.inputValue('#e3d-contact-firstName')).toBe(TEST_CONTACT.firstName);
      expect(await page.inputValue('#e3d-contact-email')).toBe(TEST_CONTACT.email);
      expect(await page.inputValue('#e3d-contact-phone')).toBe(TEST_CONTACT.phone);
      expect(await page.inputValue('#e3d-contact-message')).toBe(TEST_CONTACT.message);
      expect(await page.isChecked('#e3d-consent-recontact')).toBe(true);
      expect(await priceRange(page)).toBe(before);
      const retry = page.locator('[data-testid="lead-submit"]');
      expect((await retry.textContent())?.trim()).toBe('Réessayer');
      expect(await retry.isEnabled()).toBe(true);

      await retry.click();
      await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
      expect(await page.locator('[data-testid="lead-failure"]').count()).toBe(0);
      expect(watch.leads).toHaveLength(2);
      expect(watch.errors.filter((text) => !text.includes('502'))).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('never shows the success screen before the answer, and sends only once', async () => {
    const lead: LeadReply = () => ({ status: 200, body: { ok: true, reference: OK_REFERENCE }, delayMs: 2500 });
    const { context, page, watch } = await open(browser, originOf(pergola), { lead });
    try {
      await reachResult(page);
      await fillContact(page);
      const submit = page.locator('[data-testid="lead-submit"]');
      await submit.click();
      await page.waitForFunction(() => document.querySelector<HTMLButtonElement>('[data-testid="lead-submit"]')?.disabled === true);
      expect((await submit.textContent())?.trim()).toBe('Envoi en cours…');
      // A second activation while sending does nothing.
      await page.evaluate(() => document.querySelector<HTMLFormElement>('form.contact')?.requestSubmit());
      // The request has left, the answer has not come back yet.
      await page.waitForFunction(() => performance.getEntriesByType('resource').length >= 0);
      const deadline = Date.now() + 15_000;
      while (watch.leads.length === 0 && Date.now() < deadline) await page.waitForTimeout(100);
      expect(watch.leads).toHaveLength(1);
      await page.waitForTimeout(1200);
      expect(await page.locator('[data-testid="lead-success"]').count()).toBe(0);
      expect(await submit.isDisabled()).toBe(true);
      await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
      expect(watch.leads).toHaveLength(1);
    } finally {
      await context.close();
    }
  });

  it('treats a 200 without ok: true, a lost connection and a refused request as failures', async () => {
    const replies: LeadReply[] = [
      () => ({ status: 200, body: { ok: false, error: 'server' } }),
      () => ({ status: 200, body: {} }),
      () => 'abort',
      () => ({ status: 403, body: { ok: false, error: 'forbidden' } }),
    ];
    for (const lead of replies) {
      const { context, page } = await open(browser, originOf(pergola), { lead });
      try {
        await reachResult(page);
        await fillContact(page);
        await page.click('[data-testid="lead-submit"]');
        await page.waitForSelector('[data-testid="lead-failure"]', { timeout: 20_000 });
        expect(await page.locator('[data-testid="lead-success"]').count()).toBe(0);
        expect(await page.locator('[data-testid="lead-reference"]').count()).toBe(0);
      } finally {
        await context.close();
      }
    }
  });

  it('says so when the anti-robot check cannot load, and sends nothing', async () => {
    const { context, page, watch } = await open(browser, originOf(pergola), { turnstile: 'blocked' });
    try {
      await reachResult(page);
      await page.waitForSelector('.robot[data-status="error"]');
      expect(await page.textContent('.robot__status')).toContain("n'a pas pu se charger");
      await fillContact(page);
      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('[data-testid="lead-failure"]', { timeout: 20_000 });
      expect(await page.textContent('[data-testid="lead-failure"]')).toContain('anti-robot');
      expect(await page.locator('[data-testid="lead-success"]').count()).toBe(0);
      expect(watch.leads).toHaveLength(0);
      expect(await page.inputValue('#e3d-contact-email')).toBe(TEST_CONTACT.email);
    } finally {
      await context.close();
    }
  });
});

describe('validation', () => {
  it('blocks an incomplete step and points at the answer to give', async () => {
    const { context, page } = await open(browser, originOf(pergola));
    try {
      // Walk to the step that asks for the postcode, answering nothing there.
      for (let guard = 0; guard < 8 && (await page.locator('.step .input--postcode').count()) === 0; guard += 1) {
        const step = await page.getAttribute('.app', 'data-step');
        await page.locator('.step__nav button[type="submit"]').click();
        await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step);
      }
      const step = await page.getAttribute('.app', 'data-step');
      await page.locator('.step__nav button[type="submit"]').click();
      await page.waitForSelector('.step .field__error');
      expect(await page.getAttribute('.app', 'data-step')).toBe(step);
      expect(await page.getAttribute('.app', 'data-view')).toBe('config');
      expect(await page.locator('[data-testid="price-range"]').count()).toBe(0);
      const postcode = page.locator('.step .input--postcode');
      expect(await postcode.getAttribute('aria-invalid')).toBe('true');
      const described = (await postcode.getAttribute('aria-describedby')) ?? '';
      const errorId = described.split(' ').find((id) => id.endsWith('-error')) ?? '';
      expect(await page.textContent(`[id="${errorId}"]`)).toMatch(/\S/);
      expect(await page.locator('.step__alert[role="alert"]').textContent()).toMatch(/à compléter ou à corriger/);
      // The focus is on the first field to correct.
      expect(await page.evaluate(() => document.activeElement?.classList.contains('input--postcode'))).toBe(true);

      // A wrong postcode is refused too, a right one unblocks the step.
      await postcode.fill('12');
      await page.locator('.step__nav button[type="submit"]').click();
      await page.waitForSelector('.step .field__error');
      expect(await page.getAttribute('.app', 'data-step')).toBe(step);
      await postcode.fill('69003');
      await reachResult(page);
      expect(await page.getAttribute('.app', 'data-view')).toBe('result');
    } finally {
      await context.close();
    }
  });

  it('refuses the contact form without a name, a way to reach the visitor and the consent', async () => {
    const { context, page, watch } = await open(browser, originOf(pergola));
    try {
      await reachResult(page);
      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('#e3d-contact-firstName-error');
      expect(await page.getAttribute('#e3d-contact-firstName', 'aria-invalid')).toBe('true');
      expect(await page.getAttribute('#e3d-contact-email', 'aria-invalid')).toBe('true');
      expect(await page.getAttribute('#e3d-consent-recontact', 'aria-invalid')).toBe('true');
      await page.waitForFunction(() => document.activeElement?.id === 'e3d-contact-firstName');

      await fillContact(page, { firstName: 'Camille', email: 'pas-une-adresse', consent: false });
      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('#e3d-contact-email-error');
      await fillContact(page, { email: TEST_CONTACT.email });
      await page.click('[data-testid="lead-submit"]');
      await page.waitForSelector('#e3d-consent-recontact-error');
      expect(watch.leads).toHaveLength(0);
      expect(await page.locator('[data-testid="lead-success"]').count()).toBe(0);
    } finally {
      await context.close();
    }
  });
});

describe('offers', () => {
  const clean = (text: string | null): string => (text ?? '').replace(/\s+/gu, ' ').trim();

  for (const demo of DEMOS.filter((candidate) => ['pergola', 'veranda', 'cloture'].includes(candidate.trade))) {
    it(`${demo.id}: three comparable offers, the chosen one drives the price, the form and the request`, async () => {
      const { context, page, watch } = await open(browser, originOf(demo));
      try {
        await reachResult(page);
        const offers = page.locator('.offer');
        expect(await offers.count()).toBe(3);
        expect(await page.locator('.offer.is-selected').count()).toBe(1);

        const labels: string[] = [];
        const ranges: string[] = [];
        for (let index = 0; index < 3; index += 1) {
          const offer = offers.nth(index);
          await offer.locator('.offer__input').check({ force: true });
          await page.waitForFunction((position) => document.querySelectorAll('.offer')[position]?.classList.contains('is-selected'), index);
          expect(await page.locator('.offer.is-selected').count()).toBe(1);
          const price = clean(await offer.locator('.offer__price').textContent());
          expect(price).toMatch(PRICE_RANGE);
          // The big range is the one of the chosen offer.
          expect(clean(await priceRange(page))).toBe(price);
          ranges.push(price);
          const option = offer.locator('.offer__option');
          labels.push(clean(await ((await option.count()) > 0 ? option : offer.locator('.offer__name')).textContent()));
        }
        expect(new Set(ranges).size).toBe(3);
        expect(new Set(labels).size).toBe(3);
        const chosen = labels[2]!;

        // The form follows: back in the steps, the question that the offers vary shows the chosen option.
        let found = false;
        for (let guard = 0; guard < 8 && !found; guard += 1) {
          const back = (await page.getAttribute('.app', 'data-view')) === 'result' ? '.panel__tools button' : '.step__nav button[type="button"]';
          await page.locator(back).first().click();
          await page.waitForSelector('.step');
          const groups = page.locator('.step fieldset.field');
          for (let index = 0; index < (await groups.count()) && !found; index += 1) {
            const group = groups.nth(index);
            const cards = (await group.locator('.card__label').allTextContents()).map(clean);
            if (labels.every((label) => cards.includes(label))) {
              expect(clean(await group.locator('.card.is-selected .card__label').textContent())).toBe(chosen);
              found = true;
            }
          }
        }
        expect(found, 'the question behind the offers was found in the steps').toBe(true);

        // And the request carries it.
        await reachResult(page);
        expect(clean(await priceRange(page))).toBe(ranges[2]);
        await fillContact(page);
        await page.click('[data-testid="lead-submit"]');
        await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
        const checked = validateSubmission(watch.leads[0]);
        expect(checked.ok).toBe(true);
        if (checked.ok) expect(checked.value.lead.project.summary.map((line) => line.value)).toContain(chosen);
        expect(watch.errors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});

describe('share link', () => {
  it('copies a link that restores the configuration in a new tab, without personal data', async () => {
    const { context, page } = await open(browser, originOf(pergola));
    try {
      // Change two answers so that the link differs from the defaults.
      await page.locator('.step fieldset.field').first().locator('input[type="radio"]').nth(1).check({ force: true });
      await reachResult(page);
      const offers = page.locator('.offer__input');
      if ((await offers.count()) > 0) await offers.last().check({ force: true });
      const range = await priceRange(page);
      await fillContact(page);

      await page.click('[data-testid="share"]');
      await page.waitForFunction(() => document.querySelector('[data-testid="share"]')?.textContent?.includes('Lien copié'));
      const link = await page.evaluate(() => navigator.clipboard.readText());
      expect(link.startsWith(`${originOf(pergola)}/#e=`)).toBe(true);
      // The address bar is not rewritten, and the link holds no contact detail.
      expect(page.url()).toBe(`${originOf(pergola)}/`);
      const payload = Buffer.from(link.split('#e=')[1] ?? '', 'base64url').toString('utf8');
      for (const value of [TEST_CONTACT.firstName, TEST_CONTACT.lastName, 'courriel.example', '0199', 'Message de test']) {
        expect(link).not.toContain(value);
        expect(payload).not.toContain(value);
      }

      const tab = await context.newPage();
      await tab.goto(link);
      await tab.waitForSelector('[data-testid="price-range"]');
      expect(await tab.getAttribute('.app', 'data-view')).toBe('result');
      expect(((await tab.textContent('[data-testid="price-range"]')) ?? '').trim()).toBe(range);
      expect(await tab.inputValue('#e3d-contact-firstName')).toBe('');
      expect(await tab.inputValue('#e3d-contact-email')).toBe('');
    } finally {
      await context.close();
    }
  });

  it('ignores a tampered link silently: default journey, nothing injected', async () => {
    const forged = Buffer.from(JSON.stringify({ v: 1, i: { type: '<img src=x onerror="window.__pwned=1">', cp: '"><script>window.__pwned=1</script>' } })).toString('base64url');
    const hashes = [`#e=${forged}`, '#e=@@@', `#e=${'A'.repeat(6000)}`, '#e=%3Cscript%3Ewindow.__pwned%3D1%3C%2Fscript%3E', '#<img src=x onerror=window.__pwned=1>'];
    const reference = await open(browser, originOf(pergola));
    const expectedStep = await reference.page.getAttribute('.app', 'data-step');
    const expectedChecked = await reference.page.locator('.step input:checked').evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
    await reference.context.close();

    for (const hash of hashes) {
      const { context, page, watch } = await open(browser, `${originOf(pergola)}/${hash}`);
      try {
        expect(await page.getAttribute('.app', 'data-view')).toBe('config');
        expect(await page.getAttribute('.app', 'data-step')).toBe(expectedStep);
        expect(await page.locator('.step input:checked').evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(expectedChecked);
        expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
        expect(await page.locator('img[onerror], .app script').count()).toBe(0);
        expect(watch.errors).toEqual([]);
        await reachResult(page);
        expect(await priceRange(page)).toMatch(PRICE_RANGE);
      } finally {
        await context.close();
      }
    }
  });
});
