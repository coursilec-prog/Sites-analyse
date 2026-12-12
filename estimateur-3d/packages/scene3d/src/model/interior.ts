/** Helpers shared by the scenes of the interior family (joinery, kitchen, bathroom). */
import type { Part } from './parts';
import { boxFrom } from './parts';

export interface Hole {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * A wall in a plane z = const, from `x0` to `x1` and `y0` to `y1`, around rectangular holes:
 * vertical strips between the hole edges, filled between the holes they cross.
 */
export function wallWithHoles(mat: string, x0: number, x1: number, y0: number, y1: number, z0: number, depth: number, holes: readonly Hole[]): Part[] {
  const xs = [...new Set([x0, x1, ...holes.flatMap((h) => [h.x0, h.x1])])].filter((x) => x >= x0 && x <= x1).sort((a, b) => a - b);
  const parts: Part[] = [];
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1] as number;
    const b = xs[i] as number;
    if (b - a < 1e-6) continue;
    const inside = holes.filter((h) => h.x0 <= a + 1e-6 && h.x1 >= b - 1e-6).sort((p, q) => p.y0 - q.y0);
    let y = y0;
    for (const h of inside) {
      if (h.y0 > y + 1e-6) parts.push(boxFrom(mat, [a, y, z0], [b - a, h.y0 - y, depth]));
      y = Math.max(y, h.y1);
    }
    if (y1 > y + 1e-6) parts.push(boxFrom(mat, [a, y, z0], [b - a, y1 - y, depth]));
  }
  return parts;
}

/** Darker (factor < 1) or lighter (factor > 1, towards white) shade of a `#rrggbb` colour. */
export function shade(hex: string, factor: number): string {
  const v = Number.parseInt(hex.slice(1), 16);
  const c = (shift: number): string => {
    const channel = (v >> shift) & 255;
    const out = factor <= 1 ? channel * factor : channel + (255 - channel) * (factor - 1);
    return Math.round(Math.min(255, Math.max(0, out))).toString(16).padStart(2, '0');
  };
  return `#${c(16)}${c(8)}${c(0)}`;
}
