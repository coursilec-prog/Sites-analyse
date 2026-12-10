/**
 * Screenshots of the built pages, for visual review: `pnpm --filter @e3d/estimator shots`.
 * Written to `e2e/shots/` (not committed). Skipped in the normal test run.
 */
import { mkdir } from 'node:fs/promises';
import type { Server } from 'node:http';
import { join } from 'node:path';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeServer, DEMOS, distOf, fillContact, launch, open, originOf, reachResult, sceneSettled, serveDist, shotsRoot } from './helpers';

const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
} as const;

let browser: Browser;
const servers: Server[] = [];

beforeAll(async () => {
  await mkdir(shotsRoot, { recursive: true });
  for (const demo of DEMOS) servers.push(await serveDist(distOf(demo), demo.port));
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map(closeServer));
});

describe.runIf(process.env.E3D_SHOTS === '1')('screenshots', () => {
  for (const demo of DEMOS) {
    for (const [name, viewport] of Object.entries(VIEWPORTS)) {
      it(`${demo.id} ${name}`, async () => {
        const { context, page, watch } = await open(browser, originOf(demo), { viewport, deviceScaleFactor: 2 });
        const shot = (state: string, fullPage = false): Promise<Buffer> =>
          page.screenshot({ path: join(shotsRoot, `${demo.id}-${name}-${state}.png`), fullPage });
        try {
          expect(await sceneSettled(page)).toBe('ready');
          await page.waitForTimeout(700);
          await shot('1-configuration');

          await reachResult(page);
          await page.waitForTimeout(700);
          await page.evaluate(() => window.scrollTo(0, 0));
          await shot('2-resultat');
          await shot('2-resultat-page', true);

          await fillContact(page);
          await page.locator('#e3d-contact-title').scrollIntoViewIfNeeded();
          await page.evaluate(() => document.getElementById('e3d-contact-title')?.scrollIntoView({ block: 'start' }));
          await page.waitForTimeout(200);
          await shot('3-formulaire');

          await page.click('[data-testid="lead-submit"]');
          await page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
          await page.waitForTimeout(400);
          await shot('4-succes');
          expect(watch.errors).toEqual([]);
        } finally {
          await context.close();
        }
      });
    }
  }
});
