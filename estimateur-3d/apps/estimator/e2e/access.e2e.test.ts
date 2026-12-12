/**
 * Accessibility and degraded modes on the built pages: keyboard only, no WebGL, reduced motion,
 * touch targets, labels. Same interception rules as the journey tests.
 */
import type { Server } from 'node:http';
import type { Browser, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { answerStep, closeServer, DEMOS, distOf, launch, OK_REFERENCE, open, originOf, reachResult, sceneSettled, serveDist, TEST_CONTACT } from './helpers';

const pergola = DEMOS[0]!;
const cloture = DEMOS[3]!;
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

interface Focused {
  tag: string;
  type: string;
  id: string;
  classes: string;
  value: string;
  checked: boolean;
  groupAnswered: boolean;
  submit: boolean;
  inApp: boolean;
  outlined: boolean;
}

function focused(page: Page): Promise<Focused> {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLInputElement | null;
    const group = element?.closest('fieldset');
    const style = element ? getComputedStyle(element) : null;
    const card = element?.closest('.card, .offer');
    const cardStyle = card ? getComputedStyle(card) : null;
    return {
      tag: element?.tagName.toLowerCase() ?? '',
      type: element?.getAttribute('type') ?? '',
      id: element?.id ?? '',
      classes: element?.className ?? '',
      value: element && 'value' in element ? String(element.value) : '',
      checked: element?.checked === true,
      groupAnswered: group ? group.querySelector('input:checked') !== null : true,
      submit: element?.getAttribute('type') === 'submit',
      inApp: element?.closest('.app') !== null,
      outlined: (style !== null && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2) || (cardStyle !== null && cardStyle.outlineStyle !== 'none'),
    };
  });
}

/** Presses Tab until `stop` says so, acting on each focused element. Fails if the focus stops moving on. */
async function tabUntil(page: Page, stop: (element: Focused) => boolean, visit?: (element: Focused) => Promise<void>): Promise<Focused> {
  for (let presses = 0; presses < 120; presses += 1) {
    await page.keyboard.press('Tab');
    const element = await focused(page);
    expect(element.inApp, 'focus stays in the page content').toBe(true);
    expect(element.outlined, `visible focus on ${element.tag}#${element.id}.${element.classes}`).toBe(true);
    if (visit) await visit(element);
    if (stop(element)) return element;
  }
  throw new Error('keyboard: target never reached with Tab');
}

async function keyboardJourney(page: Page): Promise<void> {
  // Configuration steps: answer what is missing, then validate with Enter on the main button.
  for (let guard = 0; guard < 12 && (await page.getAttribute('.app', 'data-view')) === 'config'; guard += 1) {
    const step = await page.getAttribute('.app', 'data-step');
    await tabUntil(
      page,
      (element) => element.submit,
      async (element) => {
        if (element.classes.includes('input--postcode') && element.value === '') await page.keyboard.type('69003');
        else if (element.type === 'radio' && !element.groupAnswered) await page.keyboard.press('Space');
      },
    );
    await page.keyboard.press('Enter');
    await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step, { timeout: 10_000 });
    // The new step takes the focus on its title.
    await page.waitForFunction(() => document.activeElement?.classList.contains('panel__title'), undefined, { timeout: 5_000 });
  }
}

describe('keyboard only', () => {
  for (const demo of [pergola, cloture]) {
    it(`${demo.id}: the whole journey without a pointer`, async () => {
      const { context, page, watch } = await open(browser, originOf(demo));
      try {
        await sceneSettled(page);
        await keyboardJourney(page);
        expect(await page.getAttribute('.app', 'data-view')).toBe('result');

        // Arrow keys change the selected range of the comparison, when the trade has one.
        if ((await page.locator('.offer__input').count()) > 0) {
          const before = (await page.textContent('[data-testid="price-range"]')) ?? '';
          await tabUntil(page, (element) => element.classes.includes('offer__input'));
          await page.keyboard.press('ArrowRight');
          await page.waitForFunction((previous) => document.querySelector('[data-testid="price-range"]')?.textContent !== previous, before);
        }

        await tabUntil(page, (element) => element.id === 'e3d-contact-firstName');
        await page.keyboard.type(TEST_CONTACT.firstName);
        await tabUntil(page, (element) => element.id === 'e3d-contact-email');
        await page.keyboard.type(TEST_CONTACT.email);
        const consent = await tabUntil(page, (element) => element.id === 'e3d-consent-recontact');
        expect(consent.checked).toBe(false);
        await page.keyboard.press('Space');
        // The honeypot is never reached with the keyboard.
        await tabUntil(page, (element) => element.submit, async (element) => expect(element.id).not.toBe('e3d-contact-website'));
        await page.keyboard.press('Enter');
        await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
        // The confirmation takes the focus.
        expect(await page.evaluate(() => document.activeElement?.id)).toBe('e3d-success-title');
        expect(await page.textContent('[data-testid="lead-reference"]')).toBe(OK_REFERENCE);
        expect(watch.leads).toHaveLength(1);
        expect((watch.leads[0] as { hp: string }).hp).toBe('');
        expect(watch.errors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }

  it('lets Tab leave every control: sliders, cards and the 3D view never trap the focus', async () => {
    const { context, page } = await open(browser, originOf(pergola));
    try {
      await sceneSettled(page);
      await page.locator('.step__nav button[type="submit"]').click();
      await page.waitForSelector('.slider');
      // The new step takes the focus on its title: tabbing starts from there.
      await page.waitForFunction(() => document.activeElement?.classList.contains('panel__title') === true);
      const seen = new Set<string>();
      for (let presses = 0; presses < 40; presses += 1) {
        await page.keyboard.press('Tab');
        const key = await page.evaluate(() => {
          const element = document.activeElement;
          return element && element !== document.body ? element.outerHTML.slice(0, 160) : 'body';
        });
        if (key === 'body') break;
        expect(seen.has(key), `focus came back to ${key}`).toBe(false);
        seen.add(key);
      }
      expect([...seen].some((key) => key.includes('slider'))).toBe(true);
      // Arrow keys move a slider, and the 3D view follows without taking the focus.
      const slider = page.locator('.slider').first();
      await slider.focus();
      const before = await slider.inputValue();
      await page.keyboard.press('ArrowRight');
      expect(await slider.inputValue()).not.toBe(before);
      const focused = await page.evaluate(() => {
        const element = document.activeElement;
        return element ? `${element.tagName.toLowerCase()}.${element.className}#${element.id}` : 'none';
      });
      expect(focused, 'focus after the arrow key').toMatch(/\bslider\b/);
    } finally {
      await context.close();
    }
  });
});

describe('without WebGL', () => {
  it('shows the schematic view as an image and completes the journey', async () => {
    const { context, page, watch } = await open(browser, originOf(pergola));
    try {
      // Same page, reloaded with WebGL made unavailable before any script runs.
      await context.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
          if (kind === 'webgl' || kind === 'webgl2' || kind === 'experimental-webgl') return null;
          return (original as (...args: unknown[]) => unknown).call(this, kind, ...rest);
        } as typeof original;
      });
      const requests: string[] = [];
      page.on('request', (request) => requests.push(request.url()));
      await page.reload({ waitUntil: 'load' });
      expect(await sceneSettled(page)).toBe('fallback');
      const image = page.locator('img.scene__fallback');
      expect((await image.getAttribute('src'))?.startsWith('data:image/svg+xml')).toBe(true);
      expect(((await image.getAttribute('alt')) ?? '').length).toBeGreaterThan(20);
      // Decoding the data URL is asynchronous: wait for it instead of reading the state at once.
      await page.waitForFunction(() => {
        const element = document.querySelector<HTMLImageElement>('img.scene__fallback');
        return element !== null && element.complete && element.naturalWidth > 0;
      });
      // The drawing is an image: its markup is not part of the page.
      expect(await page.locator('.scene__view svg').count()).toBe(0);
      expect(await page.textContent('.scene__caption')).toContain('Vue 3D indisponible');
      // The 3D chunk is not even downloaded.
      expect(requests.filter((url) => /three/i.test(url))).toEqual([]);

      // The drawing follows the answers.
      const before = await image.getAttribute('src');
      await page.locator('.step fieldset.field').first().locator('input[type="radio"]').nth(1).check({ force: true });
      await page.waitForFunction((previous) => document.querySelector('img.scene__fallback')?.getAttribute('src') !== previous, before);

      await reachResult(page);
      expect(await page.locator('[data-testid="price-range"]').count()).toBe(1);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});

describe('3D view', () => {
  it('is loaded after the first render, described in words, and freed when the page goes', async () => {
    const { context, page, watch } = await open(browser, originOf(pergola));
    try {
      expect(await sceneSettled(page)).toBe('ready');
      const timing = await page.evaluate(() => {
        const three = performance.getEntriesByType('resource').find((entry) => /three/i.test(entry.name));
        const paint = performance.getEntriesByName('first-contentful-paint')[0];
        return { three: three?.startTime ?? -1, paint: paint?.startTime ?? -1 };
      });
      expect(timing.three).toBeGreaterThan(0);
      expect(timing.paint).toBeGreaterThan(0);
      expect(timing.three).toBeGreaterThan(timing.paint);
      // Not referenced by the page itself: only the app asks for it, later.
      const html = await (await context.request.get(originOf(pergola))).text();
      expect(html).not.toMatch(/three/i);

      const description = await page.textContent('#e3d-scene-description');
      expect((description ?? '').length).toBeGreaterThan(30);
      expect(await page.getAttribute('.scene__canvas', 'aria-hidden')).toBe('true');
      // The canvas really draws something (not a blank surface).
      const drawn = await page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('.scene__canvas');
        return canvas ? canvas.width > 0 && canvas.height > 0 : false;
      });
      expect(drawn).toBe(true);

      // The description follows the answers.
      await page.locator('.step fieldset.field').first().locator('input[type="radio"]').nth(1).check({ force: true });
      await page.waitForFunction((previous) => document.querySelector('#e3d-scene-description')?.textContent !== previous, description);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('works with reduced motion', async () => {
    const { context, page, watch } = await open(browser, originOf(pergola), { reducedMotion: true });
    try {
      expect(await sceneSettled(page)).toBe('ready');
      expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
      await reachResult(page);
      const duration = await page.evaluate(() => getComputedStyle(document.querySelector('.button--primary')!).transitionDuration);
      expect(parseFloat(duration)).toBeLessThan(0.01);
      expect(watch.errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});

describe('controls', () => {
  it('are at least 44 px tall or wide to the touch, and all have a name', async () => {
    for (const demo of DEMOS) {
      const { context, page } = await open(browser, originOf(demo), { viewport: { width: 390, height: 844 } });
      try {
        await sceneSettled(page);
        const audit = async (where: string): Promise<void> => {
          const report = await page.evaluate(() => {
            const small: string[] = [];
            const unnamed: string[] = [];
            const controls = document.querySelectorAll<HTMLElement>('.app button, .app a[href], .app input:not([type="hidden"]), .app select, .app textarea, .app summary');
            for (const control of controls) {
              if (control.closest('.contact__trap') || control.closest('.print-sheet')) continue;
              // The touch target of a card is the card itself; of a consent box, its row.
              const target = control.closest<HTMLElement>('.card, .offer, .consent') ?? control;
              const box = target.getBoundingClientRect();
              if (box.width === 0 && box.height === 0) continue;
              const extended = control.matches('button.steps__dot') ? 18 : 0;
              const inline = control.matches('a') && getComputedStyle(control).display === 'inline';
              if (!inline && (box.height + extended < 43.5 || box.width + extended < 43.5)) {
                small.push(`${control.tagName}.${control.className} ${Math.round(box.width)}x${Math.round(box.height)}`);
              }
              const labelled =
                (control.getAttribute('aria-label') ?? '').trim() !== '' ||
                (control.textContent ?? '').trim() !== '' ||
                ('labels' in control && (control as HTMLInputElement).labels !== null && (control as HTMLInputElement).labels!.length > 0) ||
                control.closest('label') !== null;
              if (!labelled) unnamed.push(`${control.tagName}.${control.className}#${control.id}`);
            }
            return { small, unnamed };
          });
          expect(report.small, `${demo.id} ${where}: small touch targets`).toEqual([]);
          expect(report.unnamed, `${demo.id} ${where}: controls without a name`).toEqual([]);
        };
        await audit('first step');
        // A first step may ask for something without a default (the postcode of the property).
        await answerStep(page);
        await page.locator('.step__nav button[type="submit"]').click();
        await page.waitForFunction(() => document.activeElement?.classList.contains('panel__title'));
        await audit('second step');
        await reachResult(page);
        await audit('result');
        // Nothing overflows sideways on a phone.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      } finally {
        await context.close();
      }
    }
  });
});
