/**
 * Screenshots of the built pages, for visual review: `pnpm --filter @e3d/estimator shots`.
 * Written to `e2e/shots/` (not committed). Skipped in the normal test run. Every demonstration,
 * then a prospect demonstration (permanent banner) built from the fictitious manifest of the tests.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeServer, DEMOS, distOf, fillContact, launch, open, originOf, PORT_OFFSET, reachResult, sceneSettled, serveDist, shotsRoot } from './helpers';
import { buildProspectDemo, fictitiousManifest, PROSPECT_TOKEN, serveSite } from './prospect-fixture';

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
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

/** Same port as the prospect demonstration test: the two never run at the same time. */
const PROSPECT_PORT = 5355 + PORT_OFFSET;

describe.runIf(process.env.E3D_SHOTS === '1')('screenshots of a prospect demonstration', () => {
  let workdir = '';
  let server: Server | null = null;

  beforeAll(async () => {
    workdir = await mkdtemp(join(tmpdir(), 'e3d-shots-prospect-'));
    const manifest = join(workdir, 'demo.json');
    const day = 86_400_000;
    await writeFile(manifest, JSON.stringify(fictitiousManifest({ createdAt: new Date(Date.now() - day).toISOString(), expiresAt: new Date(Date.now() + 30 * day).toISOString() })));
    await buildProspectDemo({ manifest, out: join(workdir, 'site'), editor: 'Camille Exemple, entrepreneur individuel fictif' });
    server = await serveSite(join(workdir, 'site'), PROSPECT_PORT);
  });

  afterAll(async () => {
    if (server) await closeServer(server);
    if (workdir) await rm(workdir, { recursive: true, force: true });
  });

  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    it(`prospect demonstration ${name}`, async () => {
      const { context, page, watch } = await open(browser, `http://127.0.0.1:${PROSPECT_PORT}/d/${PROSPECT_TOKEN}/`, { viewport, deviceScaleFactor: 2 });
      const shot = (state: string, fullPage = false): Promise<Buffer> =>
        page.screenshot({ path: join(shotsRoot, `demo-prospection-${name}-${state}.png`), fullPage });
      try {
        await sceneSettled(page);
        await page.waitForTimeout(700);
        await shot('1-configuration');
        // Second step: the page scrolls its title under the 3D view.
        await page.locator('.step__nav button[type="submit"]').click();
        await page.waitForTimeout(700);
        await shot('1-etape-2');
        await reachResult(page);
        await page.waitForTimeout(700);
        await shot('2-resultat');
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(200);
        await shot('2-resultat-haut');
        await shot('2-resultat-page', true);
        expect(watch.errors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});
