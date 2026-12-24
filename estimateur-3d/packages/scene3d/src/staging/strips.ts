/**
 * Sheets that are laid strip after strip: the tiles of a slope go up from the eave, a membrane is unrolled
 * over the rafters. In one piece, a whole slope would come at once.
 */
import type { PolyPart } from '../model/parts';

type Point = readonly [x: number, y: number];

/** What an outline keeps on one side of a line across the sheet. */
function keep(outline: readonly Point[], line: number, above: boolean): Point[] {
  const inside = ([, y]: Point): boolean => (above ? y >= line : y <= line);
  const kept = outline.flatMap((b, i): Point[] => {
    const a = outline[(i || outline.length) - 1] as Point;
    if (inside(a) === inside(b)) return inside(b) ? [b] : [];
    const crossing: Point = [a[0] + ((b[0] - a[0]) * (line - a[1])) / (b[1] - a[1]), line];
    return inside(b) ? [crossing, b] : [crossing];
  });
  // A corner on the line has been met twice.
  return kept.filter(([x, y], i) => {
    const [u, v] = kept[(i || kept.length) - 1] as Point;
    return Math.abs(x - u) > 1e-4 || Math.abs(y - v) > 1e-4;
  });
}

const known = new WeakMap<PolyPart, PolyPart[]>();

/** The strips of a sheet, about `width` wide, from its lowest edge up. A sheet with a hole stays whole. */
export function stripsOf(sheet: PolyPart, width: number): PolyPart[] {
  const there = known.get(sheet);
  if (there) return there;
  const heights = sheet.outline.map(([, y]) => y);
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  const count = sheet.holes?.length ? 1 : Math.round((high - low) / width);
  const lines = Array.from({ length: Math.max(0, count - 1) }, (_, i) => low + ((high - low) * (i + 1)) / count);
  const strips = [-Infinity, ...lines].flatMap((from, i): PolyPart[] => {
    const above = i ? keep(sheet.outline, from, true) : sheet.outline;
    const outline = i < lines.length ? keep(above, lines[i] as number, false) : above;
    return outline.length > 2 ? [{ ...sheet, key: `${sheet.key}/${i + 1}:${count}`, outline }] : [];
  });
  const out = count > 1 ? strips : [sheet];
  known.set(sheet, out);
  return out;
}
