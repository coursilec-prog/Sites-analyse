/**
 * The works of a model: when each of its pieces comes, and from where; then where it goes once the model
 * opens to show its layers. Pure: the renderer only asks where a piece is at a given moment.
 */
import { cornersOf } from '../layout/site';
import { hullOf, isLawn } from '../model/land';
import type { SceneModel, Vec3 } from '../model/parts';
import { layerOf } from './layers';
import { hiddenFrom } from './sight';
import type { Come, Layer, Piece } from './layers';

/** What a piece does. Distances are in metres, along the axes of the scene unless said otherwise. */
export interface Move {
  /** Index of its layer, and its turn among the pieces of that layer, 0 to 1. */
  layer: number;
  from: number;
  to: number;
  come: Come;
  /** The point that keeps its place while the piece grows, in its own axes, from its `p`. */
  foot: Vec3;
  /** Its own axis that looks up when it lies on the ground: 1 for a box, 2 for an outline. */
  thin: 1 | 2;
  /** Middle of the piece once in place, and half its size along the axes of the scene. */
  at: Vec3;
  half: Vec3;
  /** Where it comes from. */
  away: Vec3;
  /** Where it goes when the model opens, and how much thicker it gets, along its own axes. */
  open: Vec3;
  swell?: Vec3;
  /** New in a model that was already there, or on its way out of it. */
  fresh?: boolean;
  leaving?: boolean;
}

/** The moves of a model, and the turn of each layer in the works, 0 to 1: null without a piece of it. */
export interface Plan {
  layers: readonly Layer[];
  moves: ReadonlyMap<Piece, Move>;
  turns: ReadonlyArray<readonly [number, number] | null>;
  /** Materials one sees through: what stands behind them is not hidden. */
  clear: ReadonlySet<string>;
}

/** Share of the time of a layer after which the next one starts. */
const NEXT = 0.5;
/** Farther layers leave first when the model opens: share of the time between the first and the last. */
const SPREAD = 0.35;

const clamp = (t: number): number => Math.min(1, Math.max(0, t));
const out3 = (t: number): number => 1 - (1 - t) ** 3;
/** Goes a little past its place, by `k`, then comes back to it. */
const settle = (t: number, k: number): number => 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2;
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Extents of a piece along the axes of the scene, and along its own. */
interface Extent {
  min: Vec3;
  max: Vec3;
  /** Middle of the piece in its own axes, from its `p`, and half its size along them. */
  middle: Vec3;
  half: Vec3;
}

function extentOf(piece: Piece): Extent {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const corner of cornersOf(piece)) {
    corner.forEach((v, i) => {
      lo[i] = Math.min(lo[i] as number, v);
      hi[i] = Math.max(hi[i] as number, v);
    });
  }
  let middle: Vec3 = [0, 0, 0];
  let half: Vec3;
  if ('outline' in piece) {
    const xs = piece.outline.map(([x]) => x);
    const ys = piece.outline.map(([, y]) => y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    middle = [(x0 + x1) / 2, (y0 + y1) / 2, piece.thickness / 2];
    half = [(x1 - x0) / 2, (y1 - y0) / 2, piece.thickness / 2];
  } else {
    half = [piece.s[0] / 2, piece.s[1] / 2, piece.s[2] / 2];
  }
  return { min: lo as unknown as Vec3, max: hi as unknown as Vec3, middle, half };
}

/** Turns a direction of a piece into the axes of the scene: yaw · pitch · roll. */
function turned(piece: Piece, x: number, y: number, z: number): Vec3 {
  const at = cornersOf({ shape: 'box', mat: '', p: [0, 0, 0], s: [2 * x, 2 * y, 2 * z], ...(piece.r ? { r: piece.r } : {}) });
  return at[at.length - 1] as Vec3;
}

const lean = (piece: Piece): number => Math.max(Math.abs(Math.sin(piece.r?.[0] ?? 0)), Math.abs(Math.sin(piece.r?.[2] ?? 0)));

/** Which way the thin side of an upright piece looks, or its place seen from the middle: along the ground. */
function facing(piece: Piece, { min, max, half }: Extent, from: readonly [number, number]): readonly [number, number] {
  const [x, z] = [(min[0] + max[0]) / 2 - from[0], (min[2] + max[2]) / 2 - from[1]];
  const poly = 'outline' in piece;
  if (poly || (lean(piece) < 0.2 && Math.min(half[0], half[2]) * 3 < Math.max(half[0], half[2]))) {
    const n = poly || half[2] < half[0] ? turned(piece, 0, 0, 1) : turned(piece, 1, 0, 0);
    const long = Math.hypot(n[0], n[2]);
    if (long > 0.2) {
      const side = n[0] * x + n[2] * z;
      const sign = Math.abs(side) < 0.05 ? (n[2] < -0.1 ? -1 : 1) : Math.sign(side);
      return [(sign * n[0]) / long, (sign * n[2]) / long];
    }
  }
  const long = Math.hypot(x, z);
  return long < 0.3 ? [0, 1] : [x / long, z / long];
}

/** The same for several pieces that make one object. */
function facingOf(pieces: ReadonlyArray<{ extent: Extent }>, from: readonly [number, number]): readonly [number, number] {
  const [min, max] = [Math.min, Math.max].map((pick, k) => [0, 1, 2].map((i) => pick(...pieces.map(({ extent }) => (k ? extent.max : extent.min)[i] as number)))) as [number[], number[]];
  const all: Piece = { shape: 'box', mat: '', p: min.map((v, i) => (v + (max[i] as number)) / 2) as unknown as Vec3, s: min.map((v, i) => (max[i] as number) - v) as unknown as Vec3 };
  return facing(all, extentOf(all), from);
}

/** Where the piece stands among those of its layer, as a length: they come in that order. */
function placeOf({ min, max }: Extent, along: Layer['along'] | undefined, come: Come, wide: boolean): number {
  const [x, y, z] = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  if (along) return along === 'y' ? y : along.endsWith('x') ? (along === 'x' ? x : -x) : along === 'z' ? z : -z;
  // Walls go up floor by floor; the rest is laid along its longest side, a little aslant.
  if (come === 'rise') return y * 2 + x * 0.25;
  return wide ? x + z * 0.35 : z + x * 0.35;
}

/** Tells how a piece of a layer comes in the end: a beam in the air cannot grow out of the ground. */
function comeOf(layer: Layer, piece: Piece, { min, max }: Extent, ground: number): Come {
  // The earth around a hole stays, what was in it goes.
  if (layer.come === 'dig') return piece.tag === 'fouille' ? 'dig' : 'stay';
  const tall = max[1] - min[1];
  const wide = Math.max(max[0] - min[0], max[2] - min[2]);
  return layer.come === 'rise' && min[1] > ground + 0.6 && tall < 0.7 * wide ? 'drop' : layer.come;
}

/** Objects of a layer, as the feet around which they grow: pieces that touch, or nearly, are one object. */
function objectsOf(pieces: ReadonlyArray<{ extent: Extent }>): Vec3[] {
  const reach = 0.3;
  const group = pieces.map((_, i) => i);
  const rootOf = (i: number): number => (group[i] === i ? i : (group[i] = rootOf(group[i] as number)));
  pieces.forEach(({ extent: a }, i) => {
    for (let j = 0; j < i; j++) {
      const b = (pieces[j] as { extent: Extent }).extent;
      if (a.min[0] < b.max[0] + reach && b.min[0] < a.max[0] + reach && a.min[2] < b.max[2] + reach && b.min[2] < a.max[2] + reach) group[rootOf(i)] = rootOf(j);
    }
  });
  const boxes = new Map<number, Extent>();
  pieces.forEach(({ extent }, i) => {
    const root = rootOf(i);
    const known = boxes.get(root);
    const pick = (f: typeof Math.min, a: Vec3, b: Vec3): Vec3 => [f(a[0], b[0]), f(a[1], b[1]), f(a[2], b[2])];
    boxes.set(root, known ? { ...known, min: pick(Math.min, known.min, extent.min), max: pick(Math.max, known.max, extent.max) } : extent);
  });
  return pieces.map((_, i): Vec3 => {
    const { min, max } = boxes.get(rootOf(i)) as Extent;
    return [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  });
}

/** Moves of every piece of a model, from the table of its layers. */
export function planOf(model: SceneModel, layers: readonly Layer[]): Plan {
  const { min, max } = model.focus;
  const middle = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2] as const;
  const deep = max[2] - min[2];
  // The front of the project: a house can look elsewhere than its plot.
  const ahead = ((model.front?.azimuth ?? 0) * Math.PI) / 180;
  const room = !isLawn(model);
  const ground = model.ground.y;
  const members = layers.map((): Array<{ piece: Piece; extent: Extent }> => []);
  let lowest = ground;
  for (const piece of [...model.parts, ...model.polys]) {
    const extent = extentOf(piece);
    lowest = Math.min(lowest, extent.min[1]);
    members[layerOf(layers, piece)]?.push({ piece, extent });
  }

  const moves = new Map<Piece, Move>();
  members.forEach((pieces, index) => {
    const layer = layers[index] as Layer;
    const span = (axis: 0 | 2): number => Math.max(...pieces.map((m) => m.extent.max[axis])) - Math.min(...pieces.map((m) => m.extent.min[axis]));
    const wide = pieces.length === 0 || span(0) >= span(2);
    const objects = layer.come === 'whole' ? objectsOf(pieces) : null;
    const places = pieces.map(({ extent }, i) => {
      const foot = objects?.[i];
      return foot ? foot[0] + foot[2] * 0.35 : placeOf(extent, layer.along, layer.come, wide);
    });
    const [first, last] = [Math.min(...places), Math.max(...places)];
    // Many pieces come one after the other, a few of them nearly together.
    const own = pieces.length > 40 ? 0.34 : pieces.length > 8 ? 0.45 : 0.62;
    const single = layer.one && pieces.length > 0 ? facingOf(pieces, middle) : null;
    pieces.forEach(({ piece, extent }, i) => {
      const from = last - first < 0.02 ? 0 : (((places[i] as number) - first) / (last - first)) * (1 - own);
      const come = comeOf(layer, piece, extent, ground);
      const [hx, hz] = single ?? facing(piece, extent, middle);
      const { half, middle: m } = extent;
      const poly = 'outline' in piece;
      const object = objects?.[i] ?? piece.p;
      // From the room to its walls, from the garden to the house.
      const inwards = room ? -1 : 1;
      const away: Record<Come, Vec3> = {
        rise: [0, 0, 0],
        drop: [0, 1.5, 0],
        lay: [0, 0.55, 0],
        spread: [0, 0, 0],
        slide: [hx * 1.1 * inwards, 0, hz * 1.1 * inwards],
        grow: [0, 0, 0],
        whole: [object[0] - piece.p[0], object[1] - piece.p[1], object[2] - piece.p[2]],
        fill: [0, lowest - piece.p[1] + 0.06, 0],
        dig: [0, 1.7, 0],
        stay: [0, 0, 0],
      };
      const { up = 0, over = 0, out = 0, into = 0, lift = 0, front = 0, right = 0 } = layer.open ?? {};
      const longest = half.indexOf(Math.max(...half));
      const slope = lift ? turned(piece, 0, 1, 0) : ([0, 0, 0] as const);
      const side = out - into;
      moves.set(piece, {
        layer: index,
        from,
        to: last - first < 0.02 ? 1 : from + own,
        come,
        // The foot of what stands up, the side of the house for what is unrolled over the ground.
        foot: come === 'whole' ? [0, 0, 0] : come === 'dig' ? m : come !== 'spread' ? [m[0], m[1] - half[1], m[2]] : poly ? m : [m[0], m[1], m[2] - half[2]],
        thin: poly ? 2 : 1,
        at: [0, 1, 2].map((i) => ((extent.min[i] as number) + (extent.max[i] as number)) / 2) as unknown as Vec3,
        half: [0, 1, 2].map((i) => ((extent.max[i] as number) - (extent.min[i] as number)) / 2) as unknown as Vec3,
        away: away[come],
        open: [
          hx * side + slope[0] * lift + right * Math.cos(ahead) + front * Math.sin(ahead),
          up + over * deep + slope[1] * lift,
          hz * side + slope[2] * lift - right * Math.sin(ahead) + front * Math.cos(ahead),
        ],
        ...(layer.swell && { swell: [0, 1, 2].map((i) => (i === longest ? 1 : (layer.swell as number))) as unknown as Vec3 }),
      });
    });
  });

  let start = 0;
  let end = 0;
  const windows = members.map((pieces, index): [number, number] | null => {
    const { time = 1, turn: told } = layers[index] as Layer;
    if (!pieces.length || told !== undefined) return null;
    const turn: [number, number] = [start, start + time];
    start += time * NEXT;
    end = Math.max(end, turn[1]);
    return turn;
  });
  const clear = new Set(Object.entries(model.materials).flatMap(([id, { kind, opacity = 1 }]) => (kind === 'glass' || (kind === 'translucent' && opacity < 0.7 && !/^water/.test(id)) ? [id] : [])));
  return { layers, moves, turns: windows.map((turn, i) => layers[i]?.turn ?? (turn && [turn[0] / end, turn[1] / end])), clear };
}

/* ------------------------------------------------------------------ moments */

/** Moment of each layer: how much of it has come, how far it is open, how pale it is, all 0 to 1. */
export interface Moment {
  come: number[];
  open: number[];
  pale: number[];
  /** How far the new pieces of a layer have come, and the wave of a new colour: 1 once it is over. */
  fresh: number[];
  wave: number[];
  /** Same for the pieces that go away. */
  leave: number;
}

/** Where a piece is: moved by `d`, and `s` times its size around its foot, along its own axes. */
export interface Stand {
  d: [number, number, number];
  s: [number, number, number];
}

/** How much of each layer has come after a share `progress` of the works. */
export function comeAt({ turns }: Plan, progress: number): number[] {
  return turns.map((turn) => (turn ? clamp((progress - turn[0]) / (turn[1] - turn[0])) : 1));
}

/** How far each layer is after a share `opening` of the time the model takes to open. */
export function openAt({ layers }: Plan, opening: number): number[] {
  // A share of the depth of the project is worth a few metres.
  const reach = layers.map(({ open: { over = 0, ...open } = {} }) => Math.max(0, ...Object.values(open).map(Math.abs)) + over * 5);
  const most = Math.max(...reach, 1e-6);
  return reach.map((r) => smooth(clamp((opening - SPREAD * (1 - r / most)) / (1 - SPREAD))));
}

/** Size of what is not there: nothing would leave the matrix of the piece without a direction. */
const GONE = 1e-4;

/** Writes in `stand` where a piece is at that moment. */
export function standOf(move: Move, moment: Moment, stand: Stand): Stand {
  const { d, s } = stand;
  const { layer, come, away, open } = move;
  const opened = moment.open[layer] ?? 0;
  const arrived = move.fresh ? Math.min(moment.come[layer] ?? 1, moment.fresh[layer] ?? 1) : (moment.come[layer] ?? 1);
  let t = clamp((arrived - move.from) / (move.to - move.from));
  if (move.leaving) t = 1 - (moment.leave ?? 1);
  for (let i = 0; i < 3; i++) {
    d[i] = (open[i] as number) * opened;
    s[i] = 1 + ((move.swell?.[i] ?? 1) - 1) * opened;
  }
  const shift = (share: number): void => {
    for (let i = 0; i < 3; i++) d[i] = (d[i] as number) + (away[i] as number) * share;
  };
  if (move.leaving) {
    s.fill(Math.max(GONE, smooth(t)));
  } else if (come === 'dig') {
    // Lifted out of its hole, then away.
    shift(smooth(t));
    s.fill(Math.max(GONE, 1 - smooth(clamp((t - 0.45) / 0.55))));
  } else if (come === 'stay') {
    return stand;
  } else if (t <= 0) {
    s.fill(GONE);
  } else if (t < 1) {
    if (come === 'rise') s[1] = Math.max(GONE, settle(t, 0.7));
    else if (come === 'grow') s.fill(Math.max(GONE, settle(t, 1.3)));
    else if (come === 'spread') s[0] = s[move.thin === 1 ? 2 : 1] = Math.max(GONE, out3(t));
    else if (come === 'whole') {
      const size = Math.max(GONE, settle(t, 1.2));
      s.fill(size);
      shift(1 - size);
    } else {
      shift(come === 'fill' ? 1 - smooth(t) : 1 - settle(t, come === 'drop' ? 0.5 : 0.9));
      if (come !== 'fill') s.fill(Math.max(GONE, out3(clamp(t / 0.35))));
    }
  }
  // A change of colour runs over the pieces, which jump a little as it passes.
  const wave = moment.wave[layer] ?? 1;
  if (wave < 1) d[1] += 0.05 * Math.sin(Math.PI * passed(move, wave));
  return stand;
}

/** How far a wave has gone over a piece, 0 to 1. */
export function passed(move: Move, wave: number): number {
  return clamp((wave - move.from) / (move.to - move.from));
}

/** End of a layer once the model is open: where it is while closed, what is added to it, seen from above. */
interface Tip {
  at: Vec3;
  open: Vec3;
}

const known = new WeakMap<Plan, Tip[][]>();
const within = new WeakMap<Plan, Tip[][]>();

/** Points along the pieces of each layer, for when its ends are out of sight: a splashback between two columns. */
function middlesOf(plan: Plan): Tip[][] {
  const there = within.get(plan);
  if (there) return there;
  const { layers, moves } = plan;
  const members = layers.map((): Array<[Piece, Move]> => []);
  for (const [piece, move] of moves) if (!move.leaving && (layers[move.layer]?.tip?.test(piece.mat) ?? true)) members[move.layer]?.push([piece, move]);
  const points = members.map((own) => {
    const step = Math.ceil(own.length / 12);
    return own.filter((_, i) => i % step === 0).flatMap(([piece, { at, half, open }]) => {
      // The middle of a ring is not on it.
      if ('outline' in piece && piece.holes?.length) return [];
      // Along its longest side, seen from above.
      const long = half[0] >= half[2] ? 0 : 2;
      const straight = !piece.r || Math.abs(Math.sin(2 * piece.r[1])) < 0.05;
      const parts = !('outline' in piece) && straight && half[long] > 0.6 ? [-0.7, -0.35, 0, 0.35, 0.7] : [0];
      return parts.map((k): Tip => ({ at: at.map((v, i) => (i === long ? v + k * half[long] : v)) as unknown as Vec3, open }));
    });
  });
  within.set(plan, points);
  return points;
}

/** Whether the eye reached these ends, once asked, since it last moved enough to look again. */
const sights = new WeakMap<Plan, { eye: Vec3; open: number; seen: Array<Map<Tip, boolean>> }>();
/** Points tried before a layer is said to be hidden. */
const TRIES = 24;

function sightOf(plan: Plan, moment: Moment, eye: Vec3): Array<Map<Tip, boolean>> {
  const open = moment.open.reduce((sum, far) => sum + far, 0);
  const last = sights.get(plan);
  if (last && Math.abs(last.open - open) < 0.05 && Math.hypot(...eye.map((v, i) => v - (last.eye[i] as number))) < 0.04 * Math.hypot(...eye)) return last.seen;
  const seen = plan.layers.map(() => new Map<Tip, boolean>());
  sights.set(plan, { eye, open, seen });
  return seen;
}

/** Outline of each layer seen from above, once the model is open. */
function tipsOf(plan: Plan): Tip[][] {
  const there = known.get(plan);
  if (there) return there;
  const { layers, moves, turns } = plan;
  const corners = layers.map((): Tip[] => []);
  for (const [piece, { layer, at, open, leaving }] of moves) {
    const { site, known: named, tip } = layers[layer] as Layer;
    if ((site && !named) || !turns[layer] || leaving || !(tip?.test(piece.mat) ?? true)) continue;
    // A little inside the piece: a label has to touch it.
    for (const corner of cornersOf(piece)) {
      const inside = Math.min(0.07, 0.06 / Math.max(1e-6, Math.hypot(...corner.map((v, i) => (at[i] as number) - v))));
      corners[layer]?.push({ at: corner.map((v, i) => v + ((at[i] as number) - v) * inside) as unknown as Vec3, open });
    }
  }
  const across = ({ at, open }: Tip): number => at[0] + open[0];
  const along = ({ at, open }: Tip): number => at[2] + open[2];
  const tips = corners.map((points) => {
    // Corners one above the other are one end, at mid-height.
    const ends = new Map<string, { tip: Tip; low: number; high: number }>();
    for (const tip of points) {
      const key = `${Math.round(across(tip) * 20)},${Math.round(along(tip) * 20)}`;
      const end = ends.get(key);
      if (!end) ends.set(key, { tip, low: tip.at[1], high: tip.at[1] });
      else Object.assign(end, { low: Math.min(end.low, tip.at[1]), high: Math.max(end.high, tip.at[1]) });
    }
    const sorted = [...ends.values()]
      .map(({ tip: { at, open }, low, high }): Tip => ({ at: [at[0], (low + high) / 2, at[2]], open }))
      .sort((a, b) => across(a) - across(b) || along(a) - along(b));
    // Convex outline, one half after the other.
    const half = (list: readonly Tip[]): Tip[] => {
      const kept: Tip[] = [];
      for (const tip of list) {
        for (; kept.length > 1; kept.pop()) {
          const [a, b] = kept.slice(-2) as [Tip, Tip];
          if ((across(b) - across(a)) * (along(tip) - along(a)) - (along(b) - along(a)) * (across(tip) - across(a)) > 0) break;
        }
        kept.push(tip);
      }
      return kept;
    };
    return [...half(sorted), ...half([...sorted].reverse())];
  });
  known.set(plan, tips);
  return tips;
}

/**
 * For each layer of the project, the point where the page ties its label: its end on one side of the
 * picture, the right one for `side` 1, the left one for -1, seen from `azimuth`. With an `eye`, an end
 * that it reaches is preferred; `hidden` when there is none.
 */
export function anchorsOf(plan: Plan, moment: Moment, azimuth: number, side: 1 | -1 = 1, eye?: Vec3): Array<{ id: string; at: Vec3; hidden?: boolean }> {
  const [sin, cos] = [Math.sin((azimuth * Math.PI) / 180), Math.cos((azimuth * Math.PI) / 180)];
  const seen = eye && sightOf(plan, moment, eye);
  const found = tipsOf(plan).flatMap((tips, i): Array<{ id: string; at: Vec3; hidden?: boolean; score: number }> => {
    if (!tips.length) return [];
    const far = moment.open[i] ?? 0;
    const placeOfTip = ({ at, open }: Tip): Vec3 => [at[0] + open[0] * far, at[1] + open[1] * far, at[2] + open[2] * far];
    const own = ({ at, open }: Tip): number => side * ((at[0] + open[0]) * cos - (at[2] + open[2]) * sin) + 0.08 * ((at[0] + open[0]) * sin + (at[2] + open[2]) * cos);
    const id = (plan.layers[i] as Layer).id;
    if (!seen || !eye) {
      const end = tips.reduce((most, tip) => (own(tip) > own(most) ? tip : most));
      return [{ id, at: placeOfTip(end), score: own(end) }];
    }
    // From the end of that side inwards, until one is in sight.
    const there = seen[i] as Map<Tip, boolean>;
    const points = [...tips, ...(middlesOf(plan)[i] as Tip[])].map((tip) => ({ tip, score: own(tip) })).sort((a, b) => b.score - a.score);
    const step = Math.ceil(points.length / TRIES);
    for (let k = 0; k < points.length; k += step) {
      const { tip, score } = points[k] as { tip: Tip; score: number };
      const at = placeOfTip(tip);
      if (!there.has(tip)) there.set(tip, !hiddenFrom(plan, moment, eye, at, i));
      if (there.get(tip)) return [{ id, at, score }];
    }
    const { tip, score } = points[0] as { tip: Tip; score: number };
    return [{ id, at: placeOfTip(tip), hidden: true, score }];
  });
  // Two entries of the table can hold the same layer: wall units and base units.
  const best = new Map<string, (typeof found)[number]>();
  for (const anchor of found) {
    const rival = best.get(anchor.id);
    if (!rival || (rival.hidden && !anchor.hidden) || (rival.hidden === anchor.hidden && anchor.score > rival.score)) best.set(anchor.id, anchor);
  }
  return [...best.values()].map(({ id, at, hidden }) => ({ id, at, ...(hidden && { hidden }) }));
}

/** Box around the pieces of some layers, once they are in place. Null without any. */
export function boxOf({ layers, moves }: Plan, ids: readonly string[]): { min: Vec3; max: Vec3 } | null {
  const wanted = layers.map(({ id }) => ids.includes(id));
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { layer, at, half, leaving } of moves.values()) {
    if (!wanted[layer] || leaving) continue;
    for (const i of [0, 1, 2] as const) {
      min[i] = Math.min(min[i], at[i] - half[i]);
      max[i] = Math.max(max[i], at[i] + half[i]);
    }
  }
  return min[0] <= max[0] ? { min, max } : null;
}

/** Points to frame once the model is open: those of the closed one, and its pieces where they go. */
export function openHull(model: SceneModel, { layers, moves }: Plan): Vec3[] {
  const points: Vec3[] = [...(model.frame ?? [])];
  for (const [piece, { layer, open }] of moves) {
    if (layers[layer]?.site || !open.some(Boolean)) continue;
    for (const [x, y, z] of cornersOf(piece)) points.push([x + open[0], y + open[1], z + open[2]]);
  }
  return hullOf(points);
}
