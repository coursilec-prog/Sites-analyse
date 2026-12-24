/**
 * Block of land under a model of the « studio » look, instead of a garden without end: what stands on
 * it keeps its place, what runs out of it (a road, a long fence, a path) is cut at its edge. Pure.
 */
import { cornersOf, printOf } from '../layout/site';
import type { Print } from '../layout/site';
import { SITE_COLORS } from './common';
import type { Land, Part, PolyPart, SceneModel, Vec3 } from './parts';

/** Room left around what stands on the block, in metres: left, back, right, front. */
interface Margins {
  left: number;
  back: number;
  right: number;
  front: number;
}
/** The far corner of the usual three quarter view, on the left at the back, is the one that has trees. */
const AROUND: Margins = { left: 1.9, back: 1.1, right: 1, front: 1.1 };
const ROOM: Margins = { left: 0.2, back: 0.2, right: 0.2, front: 0.2 };

/** Drawn at the level of the ground: it neither stands on the block nor makes it larger. */
const FLAT = /^(road|sidewalk|line|pavement|paving|pavers|paver-edge|gravel|lawn|yard|old-yard|decor-paving|decor-stone|arrow|measure)$/;
/** The same for a floor laid with the project, whatever it is made of. */
const isFlat = ({ mat, tag }: { mat: string; tag?: string }): boolean => FLAT.test(mat) || tag === 'sol';
export const isLawn = ({ ground }: SceneModel): boolean => ground.color === SITE_COLORS.lawn || ground.color === SITE_COLORS.meadow;

const round = (v: number): number => Math.round(v * 20) / 20;

/** The block that carries a model. `street`: it is a piece of a long line, a fence along a road. */
export function landOf(model: SceneModel, ground: number, street = false): Land {
  const garden = isLawn(model);
  const margins = garden ? AROUND : ROOM;
  const { focus } = model;
  const lo = [focus.min[0], focus.min[2]];
  const hi = [focus.max[0], focus.max[2]];
  let low = ground;
  // A fence goes on from one side of the picture to the other: the block is that of its gates.
  const endless = street && model.bounds.max[0] - model.bounds.min[0] > 1.2 * ((hi[0] as number) - (lo[0] as number));
  for (const part of model.parts) {
    const print = printOf(part);
    low = Math.min(low, print.y0);
    if (isFlat(part)) continue;
    if (!endless) {
      lo[0] = Math.min(lo[0] as number, print.x0);
      hi[0] = Math.max(hi[0] as number, print.x1);
    }
    lo[1] = Math.min(lo[1] as number, print.z0);
    hi[1] = Math.max(hi[1] as number, print.z1);
  }
  // Its driveway runs into the garden behind.
  if (street) lo[1] = (lo[1] as number) - 2.4;
  const [x0, z0] = lo as [number, number];
  const [x1, z1] = hi as [number, number];
  // As seen from the left, the trees change sides.
  const turned = (model.view?.azimuth ?? 32) < -10;
  return {
    min: [round(x0 - (turned ? margins.right : margins.left)), round(z0 - margins.back)],
    max: [round(x1 + (turned ? margins.left : margins.right)), round(z1 + margins.front)],
    radius: garden ? 0.7 : 0.1,
    depth: garden ? Math.max(0.7, round(ground - low + 0.35)) : 0.28,
  };
}

/** Directions in which a shape is measured: enough to tell its outline from any point of view. */
const WAYS: readonly Vec3[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z]))).filter((w) => w.some(Boolean));

/** The farthest points of a cloud in each of these directions: they fill the same picture. */
export function hullOf(points: Iterable<Vec3>): Vec3[] {
  const best = WAYS.map(() => -Infinity);
  const kept: Array<Vec3 | undefined> = [];
  for (const point of points) {
    WAYS.forEach((way, i) => {
      const reach = way[0] * point[0] + way[1] * point[1] + way[2] * point[2];
      if (reach <= (best[i] as number) + 1e-6) return;
      best[i] = reach;
      kept[i] = point;
    });
  }
  return [...new Set(kept.filter((p) => p !== undefined))];
}

/** The whole model, on the whole of its block: like an object put down on the page. */
function frameOf(parts: readonly Part[], polys: readonly PolyPart[], { min, max, depth }: Land, ground: number): Vec3[] {
  const points: Vec3[] = [];
  for (const x of [min[0], max[0]]) for (const z of [min[1], max[1]]) points.push([x, ground, z], [x, ground - depth, z]);
  for (const part of [...parts, ...polys]) if (!isFlat(part)) points.push(...cornersOf(part));
  return hullOf(points);
}

/** Cuts an upright box at the edges of the block. Null when nothing of it is left. */
function cut(part: Part, print: Print, { min, max }: Land, inset: number): Part | null {
  const [x0, z0, x1, z1] = [min[0] + inset, min[1] + inset, max[0] - inset, max[1] - inset];
  if (print.x0 >= x0 && print.x1 <= x1 && print.z0 >= z0 && print.z1 <= z1) return part;
  const from = [Math.max(print.x0, x0), Math.max(print.z0, z0)] as const;
  const to = [Math.min(print.x1, x1), Math.min(print.z1, z1)] as const;
  const [w, d] = [to[0] - from[0], to[1] - from[1]];
  if (w < 0.02 || d < 0.02) return null;
  const upright = part.shape === 'box' && !part.r?.[0] && !part.r?.[2];
  const turn = part.r?.[1] ?? 0;
  const square = Math.abs(Math.sin(2 * turn)) < 1e-3;
  // Something that cannot be cut stays whole or goes away.
  if (!upright || !square) return part.p[0] > x0 && part.p[0] < x1 && part.p[2] > z0 && part.p[2] < z1 ? part : null;
  const aside = Math.abs(Math.sin(turn)) > 0.7;
  const s: Vec3 = aside ? [d, part.s[1], w] : [w, part.s[1], d];
  return { ...part, p: [(from[0] + to[0]) / 2, part.p[1], (from[1] + to[1]) / 2], s };
}

/** The arrow that shows the south, beside the house rather than out in the garden. */
function nearer(parts: readonly Part[]): Part[] {
  const arrow = parts.filter((part) => part.mat === 'arrow');
  const others = parts.filter((part) => !isFlat(part)).map(printOf);
  if (!arrow.length || !others.length) return [...parts];
  const prints = arrow.map(printOf);
  const dx = Math.max(...others.map((print) => print.x1)) + 0.12 - Math.min(...prints.map((print) => print.x0));
  const dz = Math.max(...others.map((print) => print.z1)) - Math.max(...prints.map((print) => print.z1));
  return parts.map((part) => (part.mat === 'arrow' ? { ...part, p: [part.p[0] + dx, part.p[1], part.p[2] + dz] } : part));
}

/** `model` on its block. `ground`: level of the turf; `street`: see `landOf`. */
export function onLand(full: SceneModel, ground: number, street = false): SceneModel {
  const model = { ...full, parts: nearer(full.parts) };
  const land = landOf(model, ground, street);
  const parts = model.parts.flatMap((part) => {
    // Slabs of a path are dropped rather than cut.
    const loose = part.mat === 'decor-paving';
    const kept = cut(part, printOf(part), land, 0.04);
    return kept && !(loose && kept !== part) ? [kept] : [];
  });
  const polys = model.polys.map((poly): PolyPart => {
    if (poly.mat !== 'lawn') return poly;
    const { min, max, radius: r } = land;
    const e = 0.05;
    const corner = (x: number, z: number, quarter: number): Array<readonly [number, number]> =>
      Array.from({ length: 10 }, (_, i) => {
        const a = ((quarter + i / 9) * Math.PI) / 2;
        return [x + Math.cos(a) * (r - e), z + Math.sin(a) * (r - e)] as const;
      });
    const outline = [...corner(max[0] - r, max[1] - r, 0), ...corner(min[0] + r, max[1] - r, 1), ...corner(min[0] + r, min[1] + r, 2), ...corner(max[0] - r, min[1] + r, 3)];
    return { ...poly, key: `${poly.key}:${min.join()}:${max.join()}`, outline };
  });
  const { min, max } = model.bounds;
  return {
    ...model,
    parts,
    polys,
    land,
    frame: frameOf(parts, polys, land, ground),
    bounds: { min: [land.min[0], Math.min(min[1], ground - land.depth), land.min[1]], max: [land.max[0], max[1], land.max[1]] },
  };
}
