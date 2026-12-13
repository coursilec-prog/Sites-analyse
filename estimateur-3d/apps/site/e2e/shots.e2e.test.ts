/**
 * Screenshots of the built draft of the site, for visual review: `pnpm --filter @e3d/site shots`.
 * Written to `e2e/shots/` (not committed). Skipped in the normal test run.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { launch, settledHeight, shotsRoot, SITE, TRADES, waitForDemo } from './helpers';

const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
} as const;

/** `E3D_SHOTS_ONLY=terrasse,tarif` limits the captures to these pages. */
const ONLY = process.env.E3D_SHOTS_ONLY?.split(',').filter(Boolean) ?? null;

const PAGES: { name: string; path: string; demo: string | null }[] = [
  { name: 'accueil', path: '/', demo: 'pergola' },
  ...TRADES.map((trade) => ({ name: trade, path: `/estimateur-${trade}/`, demo: trade })),
  { name: 'methode', path: '/methode/', demo: null },
  { name: 'tarif', path: '/tarif/', demo: null },
  { name: 'faq', path: '/faq/', demo: null },
].filter((target) => !ONLY || ONLY.includes(target.name));

let browser: Browser;

beforeAll(async () => {
  await mkdir(shotsRoot, { recursive: true });
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
});

describe.runIf(process.env.E3D_SHOTS === '1')('screenshots', () => {
  for (const target of PAGES) {
    for (const [name, viewport] of Object.entries(VIEWPORTS)) {
      it(`${target.name} ${name}`, async () => {
        const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
        try {
          await page.goto(`${SITE}${target.path}`);
          if (target.demo) {
            // The demonstration loads lazily: bring it into view, let it settle, then go back up.
            await page.locator(`#demo-${target.demo}`).scrollIntoViewIfNeeded();
            await waitForDemo(page, target.demo);
            await settledHeight(page, `#demo-${target.demo} iframe`);
            await page.waitForTimeout(800);
            await page.evaluate(() => window.scrollTo(0, 0));
          }
          await page.waitForTimeout(200);
          await page.screenshot({ path: join(shotsRoot, `${target.name}-${name}.png`) });
          // Whole page: the window is stretched to the height of the page, so that lazy pictures load
          // and the demonstration, out of view, is painted (a capture beyond the window leaves it blank).
          const height = await page.evaluate(() => document.documentElement.scrollHeight);
          await page.setViewportSize({ width: viewport.width, height });
          await page.waitForLoadState('networkidle');
          await page.waitForTimeout(1500);
          await page.screenshot({ path: join(shotsRoot, `${target.name}-${name}-page.png`) });
        } finally {
          await page.close();
        }
      });
    }
  }
});
