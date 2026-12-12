/**
 * Space reserved for a demonstration before its iframe reports its height, so that nothing below
 * it moves when it loads. `embed.js` starts the iframe at 600 px and resizes it to the height of
 * the estimator; the frame around it is given, for each band of viewport widths, the height the
 * estimator was measured to take there (`pnpm --filter @e3d/site measure`, file
 * `src/demo-heights.json`), plus a margin for fonts that differ from the measuring browser.
 * Visitors read the estimator in their system font (Segoe UI, San Francisco, Roboto, DejaVu…):
 * the same text can take about 7 % more height than in the measuring browser, hence a margin in
 * proportion to the height.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Lower bounds of the bands of viewport widths, in CSS pixels. */
export const BREAKPOINTS = [0, 360, 400, 480, 560, 640, 720, 800, 880, 960, 1040, 1120, 1200] as const;

/** Smallest margin added to a measured height, in CSS pixels. */
export const HEIGHT_MARGIN = 24;
/** Margin in proportion to the measured height, for the system fonts of the visitors. */
export const HEIGHT_MARGIN_RATIO = 0.1;

/** Height to reserve for a measured one: the larger of the two margins. */
export function withMargin(height: number): number {
  return Math.max(height + HEIGHT_MARGIN, Math.ceil(height * (1 + HEIGHT_MARGIN_RATIO)));
}

/** Used for a trade that was never measured: the largest height of the measured trades, band by band. */
const FALLBACK_HEIGHT = 1100;

export interface DemoHeights {
  /** Date of the measurement (AAAA-MM-JJ). */
  measuredAt: string | null;
  breakpoints: number[];
  /** Height of the first step of each demonstration, by trade, one value per band (margin included). */
  heights: Record<string, number[]>;
}

export const HEIGHTS_FILE = join(import.meta.dirname, 'demo-heights.json');

export function loadDemoHeights(file = HEIGHTS_FILE): DemoHeights {
  if (!existsSync(file)) return { measuredAt: null, breakpoints: [...BREAKPOINTS], heights: {} };
  const data = JSON.parse(readFileSync(file, 'utf8')) as DemoHeights;
  if (JSON.stringify(data.breakpoints) !== JSON.stringify(BREAKPOINTS)) {
    throw new Error('src/demo-heights.json ne correspond plus aux bandes de largeur : relancez la mesure (pnpm --filter @e3d/site measure).');
  }
  return data;
}

/** Reserved height of a trade, band by band. */
export function reservedHeights(heights: DemoHeights, tradeId: string): number[] {
  const own = heights.heights[tradeId];
  if (own && own.length === BREAKPOINTS.length) return own;
  const known = Object.values(heights.heights).filter((values) => values.length === BREAKPOINTS.length);
  return BREAKPOINTS.map((_, index) => (known.length > 0 ? Math.max(...known.map((values) => values[index]!)) : FALLBACK_HEIGHT));
}

/** Band of a viewport width. */
export function bandOf(viewportWidth: number): number {
  let band = 0;
  BREAKPOINTS.forEach((lower, index) => {
    if (viewportWidth >= lower) band = index;
  });
  return band;
}

/** CSS of the frames, mobile first: one rule per trade, then one media query per band that changes something. */
export function demoFrameCss(heights: DemoHeights, tradeIds: readonly string[]): string {
  const rules = new Map<number, string[]>();
  for (const id of tradeIds) {
    const values = reservedHeights(heights, id);
    values.forEach((value, index) => {
      if (index > 0 && value === values[index - 1]) return;
      const list = rules.get(index) ?? [];
      list.push(`.demo__frame--${id}{min-height:${value}px}`);
      rules.set(index, list);
    });
  }
  let css = '';
  for (const [index, list] of [...rules.entries()].sort(([a], [b]) => a - b)) {
    const body = list.join('');
    css += index === 0 ? body : `@media (min-width:${BREAKPOINTS[index]}px){${body}}`;
  }
  return css;
}
