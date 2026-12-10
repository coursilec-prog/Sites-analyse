/**
 * `pnpm --filter @e3d/site measure`: measures, in Chromium, the height each demonstration takes
 * on its trade page for viewport widths from 320 to 1440 px, and writes the space to reserve,
 * band by band, to `src/demo-heights.json` (see `src/demo-frame.ts`). Run it again after a change
 * of the estimator, of a template or of the layout of the site; commit the file.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import config from '../site.config';
import { buildSite, writeSite } from '../src/build';
import { bandOf, BREAKPOINTS, HEIGHT_MARGIN, HEIGHTS_FILE, type DemoHeights } from '../src/demo-frame';
import { isoDate } from '../src/text';
import { PORTS } from '../tools/ports';
import { startLocalServers } from '../tools/serve';
import { localDemos } from './serve-common';

export const CHROMIUM_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const WIDTHS: number[] = [];
for (let width = 320; width <= 1440; width += 12) WIDTHS.push(width);
for (const lower of BREAKPOINTS) if (lower >= 320) WIDTHS.push(lower, lower - 1);
WIDTHS.sort((a, b) => a - b);

/** Height of the iframe once it has stopped changing. */
async function settledHeight(page: Page, selector: string): Promise<number> {
  let last = -1;
  let stableSince = Date.now();
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const height = await page.locator(selector).evaluate((element) => element.getBoundingClientRect().height);
    if (height !== last) {
      last = height;
      stableSince = Date.now();
    } else if (Date.now() - stableSince > 400) {
      return height;
    }
    await page.waitForTimeout(50);
  }
  throw new Error(`${selector} : hauteur instable`);
}

const siteDir = mkdtempSync(join(tmpdir(), 'e3d-site-measure-'));
const empty: DemoHeights = { measuredAt: null, breakpoints: [...BREAKPOINTS], heights: {} };
const site = await buildSite(config, { mode: 'draft', demos: { kind: 'local', port: PORTS.devDemos }, heights: empty });
writeSite(site, siteDir);
const servers = await startLocalServers({ siteDir, sitePort: PORTS.dev, demoPort: PORTS.devDemos, demos: await localDemos() });
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
const result: DemoHeights = { measuredAt: isoDate(new Date()), breakpoints: [...BREAKPOINTS], heights: {} };
try {
  for (const trade of site.ctx.ready) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${servers.siteUrl}${trade.path}`);
    const iframe = `#demo-${trade.id} iframe`;
    await page.waitForFunction((selector) => {
      const element = document.querySelector<HTMLIFrameElement>(selector);
      return element !== null && element.style.height !== '' && element.style.height !== element.style.minHeight;
    }, iframe);
    const bands = BREAKPOINTS.map(() => 0);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const height = await settledHeight(page, iframe);
      const band = bandOf(width);
      bands[band] = Math.max(bands[band]!, Math.ceil(height));
      console.log(`[measure] ${trade.id} ${width} px : ${height} px`);
    }
    result.heights[trade.id] = bands.map((height, index) => (height > 0 ? height : bands[index + 1] ?? bands[index - 1]!) + HEIGHT_MARGIN);
    await page.close();
  }
} finally {
  await browser.close();
  await servers.stop();
  rmSync(siteDir, { recursive: true, force: true });
}
writeFileSync(HEIGHTS_FILE, `${JSON.stringify(result, null, 2)}\n`);
console.log(`[measure] ${HEIGHTS_FILE}`);
