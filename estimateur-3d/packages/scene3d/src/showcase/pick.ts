/** Which piece of a model a line of sight meets first. Pure. */
import { rotate } from '../layout/site';
import type { SceneModel, Vec3 } from '../model/parts';
import type { Piece } from '../staging/layers';

/** Middle and half size of a piece, in its own axes from its `p`. */
function boxOf(piece: Piece): { middle: Vec3; half: Vec3 } {
  if (!('outline' in piece)) return { middle: [0, 0, 0], half: [piece.s[0] / 2, piece.s[1] / 2, piece.s[2] / 2] };
  const xs = piece.outline.map(([x]) => x);
  const ys = piece.outline.map(([, y]) => y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { middle: [(x0 + x1) / 2, (y0 + y1) / 2, piece.thickness / 2], half: [(x1 - x0) / 2, (y1 - y0) / 2, piece.thickness / 2] };
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Distance from `from` along `way` to the box around a piece; null when the line misses it. */
export function reach(piece: Piece, from: Vec3, way: Vec3): number | null {
  const r = piece.r ?? [0, 0, 0];
  const axes = [rotate(r, 1, 0, 0), rotate(r, 0, 1, 0), rotate(r, 0, 0, 1)] as const;
  const { middle, half } = boxOf(piece);
  const start: Vec3 = [from[0] - piece.p[0], from[1] - piece.p[1], from[2] - piece.p[2]];
  let [near, far] = [0, Infinity];
  for (const i of [0, 1, 2] as const) {
    const at = dot(start, axes[i]) - middle[i];
    const go = dot(way, axes[i]);
    if (Math.abs(go) < 1e-9) {
      if (Math.abs(at) > half[i]) return null;
      continue;
    }
    const [a, b] = [(-half[i] - at) / go, (half[i] - at) / go];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}

/** The first piece on a line of sight, among those that `there` keeps. */
export function firstOn({ parts, polys }: Pick<SceneModel, 'parts' | 'polys'>, from: Vec3, way: Vec3, there: (piece: Piece) => boolean = () => true): Piece | null {
  let best: Piece | null = null;
  let least = Infinity;
  for (const piece of [...parts, ...polys]) {
    const at = reach(piece, from, way);
    if (at !== null && at < least && there(piece)) [best, least] = [piece, at];
  }
  return best;
}
