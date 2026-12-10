/**
 * `pnpm --filter @e3d/site measure`: measures, in Chromium, the height each demonstration takes
 * once loaded, on its trade page (and on the home page for the demonstration shown there), for
 * viewport widths from 320 to 1440 px, and writes the space to reserve, band by band, to
 * `src/demo-heights.json` (see `src/demo-frame.ts`). Each width is a fresh load: the estimator
 * does not lay out the same after a resize as after a load. Run it again after a change of the
 * estimator, of a template or of the layout of the site; commit the file.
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

const WIDTHS = new Set<number>();
for (let width = 320; width <= 1440; width += 16) WIDTHS.add(width);
for (const lower of BREAKPOINTS) if (lower >= 320) WIDTHS.add(lower).add(lower - 1);
const CONCURRENCY = 3;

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
    } else if (Date.now() - stableSince > 600) {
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

/** Settled height of the demonstration of `trade` on `path`, loaded afresh at `width`. */
async function measure(path: string, trade: string, width: number): Promise<number> {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.goto(`${servers.siteUrl}${path}`);
    const iframe = `#demo-${trade} iframe`;
    await page.waitForFunction(
      (selector) => {
        const element = document.querySelector<HTMLIFrameElement>(selector);
        return element !== null && element.style.height !== '' && element.style.height !== element.style.minHeight;
      },
      iframe,
      { timeout: 60_000 },
    );
    return Math.ceil(await settledHeight(page, iframe));
  } finally {
    await page.close();
  }
}

try {
  const jobs = site.ctx.ready.flatMap((trade) => {
    const paths = trade.id === config.demos.home ? [trade.path, '/'] : [trade.path];
    return paths.flatMap((path) => [...WIDTHS].map((width) => ({ trade: trade.id, path, width })));
  });
  const bands = new Map(site.ctx.ready.map((trade) => [trade.id, BREAKPOINTS.map(() => 0)]));
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < jobs.length) {
        const job = jobs[next++]!;
        const height = await measure(job.path, job.trade, job.width);
        const band = bandOf(job.width);
        const heights = bands.get(job.trade)!;
        heights[band] = Math.max(heights[band]!, height);
        console.log(`[measure] ${job.trade} ${job.path} ${job.width} px : ${height} px`);
      }
    }),
  );
  for (const [trade, heights] of bands) {
    result.heights[trade] = heights.map((height, index) => (height > 0 ? height : heights[index + 1] ?? heights[index - 1]!) + HEIGHT_MARGIN);
  }
} finally {
  await browser.close();
  await servers.stop();
  rmSync(siteDir, { recursive: true, force: true });
}
writeFileSync(HEIGHTS_FILE, `${JSON.stringify(result, null, 2)}\n`);
console.log(`[measure] ${HEIGHTS_FILE}`);
