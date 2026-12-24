/** Land of the property: the turf and the drive, the fence and its gates, what grows there, the sale board. Same frame as `house.ts`. */
import { buildFence } from '../model/fence';
import type { Land, Part, PolyPart } from '../model/parts';
import { DEG, box, boxFrom, cylinder, sphere } from '../model/parts';
import { resolveFence } from '../params';
import { CARPORT, POOL } from './additions';
import { FRONT_STEP, GROUND, HOUSE } from './house';
import type { Kit, Row } from './kit';
import { both, kit, lay, place, slab, tagged, take, together } from './kit';

const HALF_PI = Math.PI / 2;

export const LAND: Land = { min: [-13, -10], max: [13, 10], radius: 1, depth: 1.2 };

/** Lines of the fence, and the middle of the group of gates on the left of the front one. */
const FENCE = { x: 12.4, front: 9.4, back: -9.4 } as const;
const GATES = -9.8;

type Point = readonly [x: number, z: number];

/** From one level to another, without a corner. */
const ease = (t: number): number => t * t * (3 - 2 * t);
const steps = (count: number): number[] => Array.from({ length: count + 1 }, (_, i) => i / count);
const rectangle = (x0: number, x1: number, z0: number, z1: number): Point[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/* --------------------------------------------------------------- ground */

/** Turf over the whole block, up to the rounding of its edge, open over the pool. */
function turf(): PolyPart {
  const { min, max, radius } = LAND;
  const edge = 0.05;
  const corner = (x: number, z: number, quarter: number): Point[] =>
    steps(9).map((t): Point => {
      const a = (quarter + t) * HALF_PI;
      return [x + Math.cos(a) * (radius - edge), z + Math.sin(a) * (radius - edge)];
    });
  const outline = [...corner(max[0] - radius, max[1] - radius, 0), ...corner(min[0] + radius, max[1] - radius, 1), ...corner(min[0] + radius, min[1] + radius, 2), ...corner(max[0] - radius, min[1] + radius, 3)];
  const { x0, x1, z0, z1 } = POOL;
  return slab('turf', 'lawn', outline, GROUND, 0.05, [rectangle(x0 + 0.02, x1 - 0.02, z0 + 0.02, z1 - 0.02)]);
}

/** Earth around the basin: the hole in the turf has a bottom before the pool gets there. */
function pit(): Part[] {
  const [skin, gap] = [0.1, 0.01];
  const [low, top] = [GROUND - LAND.depth + 0.02, GROUND - 0.06];
  const [x0, x1, z0, z1] = [POOL.x0 - gap, POOL.x1 + gap, POOL.z0 - gap, POOL.z1 + gap];
  return [
    boxFrom('soil', [x0 - skin, low, z0 - skin], [x1 - x0 + 2 * skin, 0.05, z1 - z0 + 2 * skin]),
    ...[z0 - skin, z1].map((z) => boxFrom('soil', [x0 - skin, low + 0.05, z], [x1 - x0 + 2 * skin, top - low - 0.05, skin])),
    ...[x0 - skin, x1].map((x) => boxFrom('soil', [x, low + 0.05, z0], [skin, top - low - 0.05, z1 - z0])),
  ];
}

/** Gravel from the gate to the back of the carport, wider as it gets there. */
function drive(): PolyPart {
  const [left, gate] = [GATES - 2.37, GATES + 0.97];
  const wide = CARPORT.x + CARPORT.width / 2 + 0.15;
  const [from, to] = [2.2, 8];
  const curve = steps(12).map((t): Point => [wide + (gate - wide) * ease(t), from + (to - from) * t]);
  return slab('drive', 'gravel', [[left, CARPORT.z - 0.25], [wide, CARPORT.z - 0.25], ...curve, [gate, LAND.max[1] - 0.07], [left, LAND.max[1] - 0.07]], GROUND + 0.025, 0.06);
}

/** Stepping stones from the small gate to the front door. */
const WALK: readonly Point[] = [[GATES + 1.9, 9.69], [GATES + 1.9, 8.2], [-6.5, 6.1], [-3.6, 4.6], [-0.7, 3.7], [1.3, 2.4], [1.3, 1]];

/** A smooth line through points, `t` from 0 to 1 between each of them. */
function along(points: readonly Point[], count: number): Point[] {
  const at = (i: number): Point => points[Math.max(0, Math.min(points.length - 1, i))] as Point;
  const line = steps((points.length - 1) * 24).map((s): Point => {
    const u = s * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(u));
    const t = u - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const mix = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    return [mix(0), mix(1)];
  });
  // Evenly spread along its length.
  const far = line.reduce<number[]>((sum, p, i) => [...sum, i ? (sum[i - 1] ?? 0) + Math.hypot(p[0] - (line[i - 1]?.[0] ?? 0), p[1] - (line[i - 1]?.[1] ?? 0)) : 0], []);
  const total = far[far.length - 1] ?? 0;
  return steps(count - 1).map((s) => line[Math.max(0, far.findIndex((d) => d >= s * total - 1e-9))] as Point);
}

function walk(): Part[] {
  const stones = along(WALK, 19);
  return stones.map(([x, z], i) => {
    const [a, b] = [stones[Math.max(0, i - 1)] as Point, stones[Math.min(stones.length - 1, i + 1)] as Point];
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    return box('coping', [x, GROUND + 0.005, z], [0.8, 0.05, 0.48], [0, yaw, 0]);
  });
}

/* ---------------------------------------------------------------- fence */

const FENCED = { masonry: 'wall', 'masonry-cap': 'coping', fence: 'structure' } as const;

function run(length: number, type: 'wall-railing' | 'aluminium-slats', height: number): Kit {
  return take(buildFence(resolveFence({ family: 'fence', preset: 'cloture', length, height, type })), FENCED);
}

function fence(): Kit {
  const gates = take(buildFence(resolveFence({ family: 'fence', preset: 'cloture', length: 0, height: 1.3, type: 'wall-railing', gate: { kind: 'swing', width: 3.4 }, pedestrianGate: true })), FENCED);
  const foot = GROUND - 0.04;
  const half = 0.18;
  const from = GATES + 2.8;
  const { x, front, back } = FENCE;
  const corner = (z: number): Row[] => [['wall', x, foot, z, 2 * half, 1.42, 2 * half], ['coping', x, foot + 1.42, z, 2 * half + 0.07, 0.05, 2 * half + 0.07]];
  return together(
    place(gates, [GATES, foot, front]),
    place(run(x - half - from, 'wall-railing', 1.15), [(x - half + from) / 2, foot, front]),
    place(run(front - back - 2 * half, 'wall-railing', 1.15), [x, foot, (front + back) / 2], HALF_PI),
    place(run(front - 0.2 - back, 'aluminium-slats', 1.4), [-x, foot, (front - 0.2 + back) / 2], HALF_PI),
    kit(lay([...corner(front), ...corner(back)])),
    // Letter box on the pillar between the two gates.
    kit(lay([['structure', GATES + 1.2, foot + 0.86, front + 0.225, 0.26, 0.34, 0.05], ['unit', GATES + 1.2, foot + 1.12, front + 0.2515, 0.19, 0.03, 0.004]])),
  );
}

/* --------------------------------------------------------------- plants */

/** Trunk and crown of a tree of height `h`: a heart, a top, and a ring of boughs, a little different on each one. */
function tree(x: number, z: number, h: number, leaf = 'decor-shrub', turn = 0): Part[] {
  const ring = 7;
  return [
    cylinder('trunk', [x, GROUND + h * 0.17, z], [h * 0.05, h * 0.38, h * 0.05]),
    sphere(leaf, [x, GROUND + h * 0.62, z], [h * 0.5, h * 0.44, h * 0.5]),
    sphere(leaf, [x + h * 0.02, GROUND + h * 0.84, z - h * 0.02], [h * 0.31, h * 0.3, h * 0.31]),
    ...Array.from({ length: ring }, (_, i) => {
      const a = turn + (i / ring) * 2 * Math.PI;
      const size = h * (0.32 + 0.09 * ((i * 0.618) % 1));
      return sphere(leaf, [x + Math.cos(a) * h * 0.19, GROUND + h * (0.47 + 0.25 * ((i * 0.382 + 0.2) % 1)), z + Math.sin(a) * h * 0.19], [size, size * 0.86, size]);
    }),
  ];
}

/** Cypress of height `h`: bushes one above the other, narrow at the top. */
function cypress(x: number, z: number, h: number): Part[] {
  const widths = [0.78, 1, 0.94, 0.74, 0.46];
  return [
    cylinder('trunk', [x, GROUND + 0.12, z], [h * 0.035, 0.3, h * 0.035]),
    ...widths.map((share, i) => sphere('decor-shrub', [x, GROUND + h * (0.17 + i * 0.172), z], [h * 0.21 * share, h * 0.31, h * 0.21 * share])),
  ];
}

const bush = (leaf: string, x: number, z: number, size: number, tall = 0.82): Part => sphere(leaf, [x, GROUND + size * tall * 0.42, z], [size, size * tall, size]);

/** Lavender: a grey foot under its flowers. */
const lavender = (x: number, z: number, size: number): Part[] => [bush('plant-leaf', x, z, size, 0.7), sphere('plant-top', [x, GROUND + size * 0.52, z], [size * 0.94, size * 0.52, size * 0.94])];

/** Low light beside a path. */
const light = (x: number, z: number): Part[] => lay([['structure', 0, -0.04, 0, 0.09, 0.4, 0.09], ['led', 0, 0.36, 0, 0.07, 0.07, 0.07], ['structure', 0, 0.43, 0, 0.09, 0.02, 0.09]], [x, GROUND, z]);

/** Flower bed with its stone edging, from corner to corner. */
function bed(x0: number, x1: number, z0: number, z1: number): Part[] {
  const [edge, high] = [0.07, 0.07];
  const foot = GROUND - 0.05;
  return [
    boxFrom('soil', [x0 + edge, foot, z0 + edge], [x1 - x0 - 2 * edge, 0.05 + high - 0.03, z1 - z0 - 2 * edge]),
    ...[z0, z1 - edge].map((z) => boxFrom('coping', [x0, foot, z], [x1 - x0, 0.05 + high, edge])),
    ...[x0, x1 - edge].map((x) => boxFrom('coping', [x, foot, z0 + edge], [edge, 0.05 + high, z1 - z0 - 2 * edge])),
  ];
}

/** Where a number of plants stand along a line, no two gaps alike. */
const spots = (count: number, from: number, to: number): Array<readonly [x: number, chance: number]> =>
  Array.from({ length: count }, (_, i) => [from + ((to - from) * (i + 0.5 + (((i * 0.618) % 1) - 0.5) * 0.35)) / count, (i * 0.618) % 1] as const);

function plants(): Part[] {
  const { x0, z1 } = HOUSE;
  const front = z1 + 0.09;
  return [
    boxFrom('hedge', [-11.9, GROUND, FENCE.back - 0.32], [2 * 11.95, 1.25, 0.64]),
    ...tree(-10.5, -7.3, 4.8, 'decor-shrub', 0.4),
    ...tree(-3.4, 6.9, 2.7, 'plant-leaf', 0.2),
    ...cypress(9.35, -8.52, 3.7),
    ...cypress(10.55, -8.5, 4.2),
    ...cypress(11.7, -8.52, 3.5),
    // At the foot of the front, under the first window.
    ...bed(x0 + 0.06, FRONT_STEP, front + 0.08, front + 0.9),
    bush('decor-shrub', x0 + 0.52, front + 0.5, 0.78),
    ...lavender(x0 + 1.12, front + 0.56, 0.46),
    bush('decor-shrub', x0 + 1.72, front + 0.46, 0.66),
    ...lavender(x0 + 2.24, front + 0.54, 0.44),
    ...lavender(x0 + 2.68, front + 0.56, 0.42),
    // Lavender between the pool and the street.
    ...bed(POOL.x0, POOL.x1, 8.4, 9.12),
    ...spots(17, POOL.x0 + 0.1, POOL.x1 - 0.1).flatMap(([x, chance]) => lavender(x, 8.76 + (chance - 0.5) * 0.16, 0.45 + 0.09 * chance)),
    // Around the corner of the spa, and beside the gate.
    bush('decor-shrub', 11.55, 8.5, 0.95),
    bush('plant-leaf', 10.85, 8.72, 0.6),
    bush('decor-shrub', -6.35, 8.78, 0.6),
    // Lights along the path.
    ...([[-6.55, 7.35], [-4.7, 4.55], [-1.75, 4.85], [0.35, 2.35]] as const).flatMap(([x, z]) => light(x, z)),
  ];
}

/* ----------------------------------------------------------- sale board */

/** Outline of a house with its door, the middle of its foot at the origin: the sign says it without a word. */
const PICTOGRAM: readonly Point[] = [[-0.21, 0], [-0.045, 0], [-0.045, 0.17], [0.075, 0.17], [0.075, 0], [0.21, 0], [0.21, 0.24], [0.29, 0.24], [0, 0.5], [-0.29, 0.24], [-0.21, 0.24]];

/** Board on its two posts behind the front fence, turned a little to those who drive in. */
function board(): Kit {
  const [w, h, low] = [1.35, 0.96, 1.3];
  const face = 0.0202;
  const rows: Row[] = [
    ...both((side): Row[] => [['decor-wood', side * (w / 2 - 0.12), -0.1, -0.066, 0.07, low + h + 0.14, 0.07]]),
    ['decor-trim', 0, low, 0, w, h, 0.04],
    ['front', 0, low - 0.004, 0.001, w + 0.008, 0.19, 0.05],
  ];
  const house: PolyPart = { key: 'estate-pictogram', mat: 'front', outline: PICTOGRAM, thickness: 0.008, p: [0, low + 0.31, face] };
  return place(kit(lay(rows), [house]), [-5.4, GROUND, 8.55], 16 * DEG);
}

export function garden(): Kit {
  return together(
    tagged('sol', kit([...pit(), ...walk()], [turf(), drive()])),
    tagged('cloture-portail', fence()),
    tagged('jardin', kit(plants())),
    tagged('agence-immobiliere', board()),
  );
}
