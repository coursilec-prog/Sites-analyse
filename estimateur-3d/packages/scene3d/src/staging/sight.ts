/**
 * What the eye reaches in an open model: a label should not be tied to the end of a piece that another
 * one hides, a worktop behind its column of ovens. Pure, like the works it reads.
 */
import { rotate } from '../layout/site';
import type { Vec3 } from '../model/parts';
import type { Piece } from './layers';
import type { Moment, Plan } from './works';

/** An opaque piece, in its own axes: from its middle for a solid, from its corner for an outline. */
interface Screen {
  layer: number;
  at: Vec3;
  open: Vec3;
  half: Vec3;
  axes: readonly [Vec3, Vec3, Vec3];
  /** Radius of the ball around a solid, for a first quick look; none for an outline. */
  ball: number;
  piece: Piece;
}

/** Bars and wires hide nothing: the middle one of their sizes is under this, in metres. */
const THIN = 0.06;
/** Nor does what touches the point, this close to it. */
const NEAR = 0.07;

const known = new WeakMap<Plan, Screen[]>();

function screensOf(plan: Plan): Screen[] {
  const there = known.get(plan);
  if (there) return there;
  const out: Screen[] = [];
  for (const [piece, { layer, open, leaving }] of plan.moves) {
    if (leaving || plan.clear.has(piece.mat)) continue;
    const r = piece.r ?? [0, 0, 0];
    const axes = [rotate(r, 1, 0, 0), rotate(r, 0, 1, 0), rotate(r, 0, 0, 1)] as const;
    if ('outline' in piece) {
      out.push({ layer, at: piece.p, open, half: [0, 0, piece.thickness], axes, ball: Infinity, piece });
    } else if ([...piece.s].sort((a, b) => a - b)[1] as number >= THIN) {
      out.push({ layer, at: piece.p, open, half: [piece.s[0] / 2, piece.s[1] / 2, piece.s[2] / 2], axes, ball: Math.hypot(...piece.s) / 2, piece });
    }
  }
  known.set(plan, out);
  return out;
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Whether a point of its plane is on the outline, and not in one of its holes. */
function covers({ outline, holes = [] }: Extract<Piece, { outline: unknown }>, x: number, y: number): boolean {
  let inside = false;
  for (const ring of [outline, ...holes]) {
    ring.forEach(([xi, yi], i) => {
      const [xj, yj] = ring[(i || ring.length) - 1] as readonly [number, number];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    });
  }
  return inside;
}

/** Whether a piece stands on the way from the eye, `way` long, to the point. `far`: how open its layer is. */
function stands({ at, open, half, axes, ball, piece }: Screen, far: number, eye: Vec3, to: Vec3, way: number): boolean {
  const from: Vec3 = [eye[0] - at[0] - open[0] * far, eye[1] - at[1] - open[1] * far, eye[2] - at[2] - open[2] * far];
  if (ball < Infinity) {
    const t = Math.min(1, Math.max(0, -dot(from, to) / (way * way)));
    const [x, y, z] = [from[0] + to[0] * t, from[1] + to[1] * t, from[2] + to[2] * t];
    if (x * x + y * y + z * z > ball * ball) return false;
  }
  const o = axes.map((axis) => dot(axis, from)) as unknown as Vec3;
  const d = axes.map((axis) => dot(axis, to)) as unknown as Vec3;
  const last = 1 - NEAR / way;
  if ('outline' in piece) {
    if (Math.abs(d[2]) < 1e-6) return false;
    const t = (half[2] / 2 - o[2]) / d[2];
    return t > 0 && t < last && covers(piece, o[0] + d[0] * t, o[1] + d[1] * t);
  }
  let [t0, t1] = [0, last];
  for (const i of [0, 1, 2] as const) {
    if (Math.abs(d[i]) < 1e-9) {
      if (Math.abs(o[i]) > half[i]) return false;
      continue;
    }
    const [a, b] = [(-half[i] - o[i]) / d[i], (half[i] - o[i]) / d[i]];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 >= t1) return false;
  }
  if (piece.shape === 'wedge') return [t0, t1].some((t) => (o[0] + d[0] * t) / half[0] + (o[1] + d[1] * t) / half[1] <= 0);
  if (piece.shape !== 'sphere') return true;
  const round = (t: number): number => Math.hypot(...([0, 1, 2] as const).map((i) => (o[i] + d[i] * t) / half[i]));
  return round((t0 + t1) / 2) < 1;
}

/** Whether some point of the layer `own` is behind a piece of another one, seen from `eye`. Two entries of the same name are one. */
export function hiddenFrom(plan: Plan, moment: Moment, eye: Vec3, at: Vec3, own: number): boolean {
  const to: Vec3 = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];
  const way = Math.hypot(...to) || 1;
  const name = plan.layers[own]?.id;
  return screensOf(plan).some((screen) => plan.layers[screen.layer]?.id !== name && stands(screen, moment.open[screen.layer] ?? 0, eye, to, way));
}
