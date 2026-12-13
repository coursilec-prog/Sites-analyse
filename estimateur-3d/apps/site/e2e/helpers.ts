/**
 * Shared tools of the end-to-end tests: URLs of the built site and of the demonstrations, the
 * browser, and a recorder of every request a page makes.
 */
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page, type Request } from 'playwright';
import siteConfig from '../site.config';
import { siteRoot } from '../tools/demos';
import { localDemoOrigin, PORTS, siteOrigins } from '../tools/ports';

export const SITE = siteOrigins(PORTS.e2e)[0]!;
/** Every trade with a demonstration, in the order of the configuration, and its demonstration. */
export const TRADES = siteConfig.trades.flatMap((trade) => (trade.demo ? [trade.id] : []));
export const DEMO_IDS = siteConfig.trades.flatMap((trade) => (trade.demo ? [trade.demo] : []));
export const DEMO_ORIGINS = DEMO_IDS.map((id) => localDemoOrigin(id, PORTS.e2eDemos));
export const e2eRoot = join(siteRoot, 'node_modules/.cache/e3d-site-e2e');
export const e2eDist = join(e2eRoot, 'dist');
export const shotsRoot = join(siteRoot, 'e2e/shots');

/** Software WebGL: the demonstrations draw their 3D scene in a headless browser. */
export const CHROMIUM_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export function launch(): Promise<Browser> {
  return chromium.launch({ args: CHROMIUM_ARGS });
}

/** Every request of a context, with the frame it comes from (main page or demonstration). */
export function recordRequests(context: BrowserContext): Request[] {
  const requests: Request[] = [];
  context.on('request', (request) => requests.push(request));
  return requests;
}

/** Waits until `embed.js` has resized the iframe of the page at least once. */
export async function waitForDemo(page: Page, trade: string): Promise<void> {
  await page.waitForFunction((selector) => {
    const element = document.querySelector<HTMLIFrameElement>(selector);
    return element !== null && element.style.height !== '' && element.style.height !== element.style.minHeight;
  }, `#demo-${trade} iframe`, { timeout: 30_000 });
}

/** Height of the iframe once it has stopped changing. */
export async function settledHeight(page: Page, selector: string): Promise<number> {
  let last = -1;
  let stableSince = Date.now();
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const height = await page.locator(selector).evaluate((element) => element.getBoundingClientRect().height);
    if (height !== last) {
      last = height;
      stableSince = Date.now();
    } else if (Date.now() - stableSince > 500) {
      return height;
    }
    await page.waitForTimeout(50);
  }
  throw new Error(`${selector}: height never settled`);
}
