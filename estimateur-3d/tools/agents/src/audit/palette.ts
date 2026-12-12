/**
 * Brand colours read from a site's own CSS, for a demo. Only colour values in hexadecimal or
 * `rgb()` notation are read, in colour properties and custom properties; anything else (names,
 * `url()`, `expression()`, strings, broken values) is ignored. Every colour returned matches
 * `PALETTE_COLOR`; it is never inserted as raw CSS from the page.
 */
export const PALETTE_COLOR = /^#[0-9a-f]{6}$/;

const DECLARATION = /(?:^|[;{\s])(--[A-Za-z0-9_-]{1,60}|color|background-color|background|border-color|border|fill|stroke|outline-color)\s*:\s*([^;{}]{1,200})/g;
const HEX = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g;
const RGB = /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(?:0?\.\d+|1|0|\d{1,3}%)\s*)?\)/g;

function toHex(r: number, g: number, b: number): string | null {
  if ([r, g, b].some((c) => c > 255)) return null;
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Greys, near-white and near-black say nothing about a brand. */
function isNeutral(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min < 24 || max < 32 || min > 235;
}

/** Strips CSS strings and comments, where nothing is a colour declaration. */
function withoutStrings(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
}

export function extractPalette(styles: readonly string[], max = 3): string[] {
  const counts = new Map<string, number>();
  for (const css of styles) {
    for (const declaration of withoutStrings(css).matchAll(DECLARATION)) {
      const value = declaration[2] as string;
      const colors: string[] = [];
      for (const match of value.matchAll(HEX)) {
        const raw = (match[1] as string).toLowerCase();
        colors.push(raw.length === 3 ? `#${[...raw].map((c) => c + c).join('')}` : `#${raw}`);
      }
      for (const match of value.matchAll(RGB)) {
        const hex = toHex(Number(match[1]), Number(match[2]), Number(match[3]));
        if (hex) colors.push(hex);
      }
      for (const color of colors) {
        if (!PALETTE_COLOR.test(color) || isNeutral(color)) continue;
        counts.set(color, (counts.get(color) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([color]) => color);
}
