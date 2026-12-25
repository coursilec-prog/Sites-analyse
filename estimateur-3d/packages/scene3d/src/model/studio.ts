/**
 * Decor of the « studio » look. The house behind a product gets a tiled roof, gutters, sills, shutters
 * and a real door; a garden gets a path and a few seats, a room its furniture. Pure: decor is added
 * (materials `decor-…`) or redrawn, nothing of the product changes, nor the framing and the bounds.
 */
import { rotate } from '../layout/site';
import type { ResolvedParams } from '../params';
import { HOUSE_DEPTH, SITE_MATERIALS, facade } from './common';
import type { MaterialSpec, Part, PolyPart, SceneModel, Vec3 } from './parts';
import { box, boxFrom, placeParts, sphere, tagged, wedge } from './parts';
import { gutterParts } from './roof-parts';

const HALF_PI = Math.PI / 2;

const matter = (color: string, roughness = 0.85, more: Partial<MaterialSpec> = {}): MaterialSpec => ({ kind: 'solid', color, roughness, castShadow: true, receiveShadow: true, ...more });

const DECOR: Record<string, MaterialSpec> = {
  ...SITE_MATERIALS,
  'decor-roof': matter('#b4694c'),
  'decor-ridge': matter('#a35a40'),
  'decor-gutter': matter('#aab1b5', 0.35, { metalness: 0.4 }),
  'decor-trim': matter('#f4efe5', 0.8),
  'decor-stone': matter('#d8d0c2', 0.9),
  'decor-shutter': matter('#8ea496', 0.6),
  'decor-door': matter('#4d6656', 0.5),
  'decor-steel': matter('#c4c9cc', 0.25),
  'decor-frame': matter('#4a4f53', 0.5),
  'decor-wood': matter('#b58b5e', 0.8, { surface: 'wood' }),
  'decor-cloth': matter('#efeae0', 0.95),
  'decor-cushion': matter('#93a79b', 0.95),
  'decor-paving': matter('#d5cfc4', 0.95, { castShadow: false }),
  'decor-shrub': matter('#6f8a4c', 1),
};

/* ------------------------------------------------------------- furniture */

/** What the furniture is told to be, whatever it is made of. */
const SEATS = 'meuble';

/** Material, middle of the foot (x, y, z), size, tilt. */
type Row = readonly [mat: string, x: number, y: number, z: number, w: number, h: number, d: number, tilt?: number];

const lay = (rows: readonly Row[], at: Vec3, yaw = 0): Part[] => placeParts(rows.map(([mat, x, y, z, w, h, d, tilt = 0]) => box(mat, [x, y + h / 2, z], [w, h, d], [tilt, 0, 0])), at, yaw);

/** Four legs under a top of `w` × `d`. */
const legs = (mat: string, w: number, d: number, h: number, t = 0.04): Row[] => [-1, 1].flatMap((i) => [-1, 1].map((j): Row => [mat, (i * (w - t)) / 2, 0, (j * (d - t)) / 2, t, h, t]));

const CHAIR: readonly Row[] = [...legs('decor-frame', 0.46, 0.46, 0.43, 0.03), ['decor-cloth', 0, 0.43, 0, 0.46, 0.05, 0.46], ['decor-cloth', 0, 0.5, -0.24, 0.46, 0.4, 0.04, -0.14]];
const LOUNGER: readonly Row[] = [
  ...legs('decor-wood', 0.62, 1.3, 0.24, 0.06),
  ['decor-wood', 0, 0.24, 0.1, 0.68, 0.05, 1.5],
  ['decor-cloth', 0, 0.29, 0.14, 0.6, 0.08, 1.36],
  ['decor-cloth', 0, 0.42, -0.78, 0.6, 0.08, 0.72, 0.62],
];
const SOFA: readonly Row[] = [
  ['decor-cushion', 0, 0.05, 0, 2, 0.35, 0.9],
  ['decor-cushion', 0, 0.4, -0.35, 2, 0.35, 0.2],
  ...[-1, 1].map((i): Row => ['decor-cushion', i * 1.06, 0.05, 0, 0.16, 0.52, 0.9]),
  ...[-1, 1].map((i): Row => ['decor-cloth', i * 0.48, 0.4, 0.08, 0.92, 0.1, 0.66]),
];
const BED: readonly Row[] = [
  ['decor-wood', 0, 0.05, 0, 1.64, 0.25, 2.05],
  ['decor-wood', 0, 0.05, -1.04, 1.7, 0.85, 0.06],
  ['decor-cloth', 0, 0.3, 0, 1.6, 0.2, 2],
  ['decor-cushion', 0, 0.36, 0.4, 1.68, 0.17, 1.2],
  ...[-1, 1].map((i): Row => ['decor-trim', i * 0.4, 0.5, -0.72, 0.62, 0.1, 0.4]),
];

export function table(length: number, seats: number, at: Vec3, yaw = 0): Part[] {
  const out = lay([...legs('decor-frame', length - 0.1, 0.8, 0.7, 0.05), ['decor-wood', 0, 0.7, 0, length, 0.04, 0.9]], [0, 0, 0]);
  for (let i = 0; i < seats; i++) for (const side of [-1, 1]) out.push(...lay(CHAIR, [((i + 0.5) / seats - 0.5) * (length - 0.1), 0, side * -0.62], side < 0 ? Math.PI : 0));
  return tagged(SEATS, placeParts(out, at, yaw));
}

export const bedroom = (at: Vec3): Part[] => tagged(SEATS, lay(BED, [at[0], at[1], at[2] - 0.1]));

/* ------------------------------------------------------------------ cars */

type Outline = ReadonlyArray<readonly [number, number]>;

/** Wheel arch, seen from the side. */
const arch = (at: number, r = 0.41): Outline => Array.from({ length: 8 }, (_, k) => [at - r * Math.cos((k * Math.PI) / 7), r * (0.66 + 1.05 * Math.sin((k * Math.PI) / 7))]);
/** Side views, nose to the right: material, outline, width, rounding. */
type Body = ReadonlyArray<readonly [mat: string, outline: Outline, width: number, bevel: number]>;
const CAR: Body = [
  ['body', [[-2.14, 0.32], ...arch(-1.38), ...arch(1.38), [2.13, 0.32], [2.19, 0.46], [2.19, 0.72], [2.08, 0.84], [1.7, 0.92], [1.1, 0.98], [-1.6, 1.03], [-2.06, 0.99], [-2.18, 0.86], [-2.19, 0.5]], 1.8, 0.09],
  ['car-glass', [[-1.98, 0.96], [1.14, 0.94], [0.4, 1.38], [0, 1.45], [-1.2, 1.45], [-1.72, 1.34]], 1.52, 0.12],
  ['body', [[-1.68, 1.33], [-1.2, 1.42], [0, 1.42], [0.36, 1.36], [0.34, 1.41], [0, 1.5], [-1.2, 1.5], [-1.76, 1.37]], 1.34, 0.03],
];
const VAN: Body = [
  ['body', [[-2.66, 0.36], ...arch(-1.75, 0.46), ...arch(1.85, 0.46), [2.64, 0.36], [2.7, 0.52], [2.7, 0.94], [2.56, 1.08], [1.9, 1.22], [1.06, 2.14], [0.76, 2.37], [0.3, 2.45], [-2.52, 2.45], [-2.66, 2.32], [-2.7, 1.1], [-2.7, 0.5]], 2, 0.1],
  ['car-glass', [[0.3, 1.36], [1.6, 1.36], [1.06, 1.98], [0.3, 1.98]], 2.02, 0],
];

/** Cars and vans with a rounded body in place of their boxes. Wheels, lights and pillars stay where they were. */
function restyled(parts: Part[], polys: PolyPart[]): Part[] {
  const cars = parts.filter(({ mat, s }) => mat.startsWith('car-body') && ((s[2] === 4.4 && s[1] === 0.42) || s[2] === 5.4));
  if (cars.length === 0) return parts;
  const out = parts.filter(({ mat, s }) => !(mat === 'car-glass' ? s[2] > 0.03 : mat.startsWith('car-body') && s[2] > 0.1));
  for (const { mat, p, r, s } of cars) {
    const yaw = r?.[1] ?? 0;
    const van = s[2] > 5;
    const at: Vec3 = [p[0], p[1] - (van ? 0.7 : 0.41), p[2]];
    (van ? VAN : CAR).forEach(([id, outline, width, bevel], i) => {
      const x = width / 2;
      polys.push({ key: `car-${s[2]}-${i}`, mat: id === 'body' ? mat : id, outline, thickness: width, bevel, p: [at[0] + x * Math.cos(yaw), at[1], at[2] - x * Math.sin(yaw)], r: [0, yaw - HALF_PI, 0] });
    });
    const mirrors = [-1, 1].map((side) => (van ? box(mat, [side * 1.1, 1.46, 1.5], [0.2, 0.32, 0.1]) : box(mat, [side * 0.96, 1.01, 0.72], [0.2, 0.13, 0.1])));
    const windows = van ? [box('car-glass', [0, 1.68, 1.48], [1.72, 1.1, 0.02], [-0.73, 0, 0]), box('car-glass', [0, 1.7, -1.2], [2.02, 0.5, 1.2])] : [];
    out.push(...placeParts([...mirrors, ...windows], at, yaw));
  }
  return out;
}

/* --------------------------------------------------------------- toilet */

/** Pieces of a toilet seen from above, straight against the wall and round in front: height of the foot, thickness, width, length, distance to the wall, rounding. */
const HUNG: ReadonlyArray<readonly [y: number, h: number, w: number, l: number, v: number, bevel: number]> = [
  [0.24, 0.18, 0.36, 0.52, 0.2, 0.05],
  [0.42, 0.03, 0.37, 0.5, 0.22, 0.012],
];
const STANDING: typeof HUNG = [
  [0, 0.24, 0.24, 0.42, 0.1, 0],
  [0.2, 0.2, 0.35, 0.5, 0.15, 0.05],
  [0.4, 0.035, 0.38, 0.51, 0.17, 0.012],
];

/** Rounded bowl and seat in place of their boxes, on the same spot. */
function seated(parts: Part[], polys: PolyPart[], { min, max }: SceneModel['focus']): Part[] {
  const seat = parts.find(({ mat, p, s }) => mat === 'ceramic' && s[1] < 0.035 && p[1] > 0.4 && p[1] < 0.6);
  if (!seat) return parts;
  const close = ({ mat, p }: Part): boolean => mat === 'ceramic' && p[1] < 0.6 && Math.hypot(p[0] - seat.p[0], p[2] - seat.p[2]) < 0.1;
  const hung = parts.some((p) => close(p) && Math.abs(p.s[1] - 0.12) < 0.01);
  const yaw = seat.s[2] > seat.s[0] ? 0 : seat.p[0] > (min[0] + max[0]) / 2 ? -HALF_PI : HALF_PI;
  const back = hung ? 0.46 : 0.42;
  // A raised bowl: its foot takes the extra height.
  const up = hung ? 0 : Math.max(0, seat.p[1] - 0.415);
  for (const [low, high, w, l, v, bevel] of hung ? HUNG : STANDING) {
    const [y, h] = low ? [low + up, high] : [low, high + up];
    const round = Array.from({ length: 10 }, (_, k): [number, number] => [(-w / 2) * Math.cos((k * Math.PI) / 9), 0.6 * w * (1 - Math.sin((k * Math.PI) / 9)) - l]);
    polys.push({ key: `wc-${y}-${h}`, mat: 'ceramic', ...(seat.tag ? { tag: seat.tag } : {}), outline: [[-w / 2, 0], ...round, [w / 2, 0]], thickness: h, bevel, p: [seat.p[0] + (v - back) * Math.sin(yaw), y, seat.p[2] + (v - back) * Math.cos(yaw)], r: [-HALF_PI, yaw, 0] });
  }
  return parts.filter((p) => !close(p));
}

/* ---------------------------------------------------------------- houses */

/** An opening in a wall: middle of its foot on the face of the wall, and where that face looks. */
interface Opening {
  at: Vec3;
  yaw: number;
  w: number;
  h: number;
  door: boolean;
}

const PANE = /^(window|opening)$/;
const DOOR = /^(door|entrance-door)$/;

/** Windows and doors of a house, told by their panes and their leaves. */
function openingsOf(parts: readonly Part[], house: Part): Opening[] {
  return parts.filter((p) => (PANE.test(p.mat) || DOOR.test(p.mat)) && !p.r?.[0]).map((part) => {
    const aside = part.s[0] < part.s[2];
    const turn = (part.r?.[1] ?? 0) + (aside ? HALF_PI : 0);
    const [dx, dz] = [part.p[0] - house.p[0], part.p[2] - house.p[2]];
    const out = dx * Math.sin(turn) + dz * Math.cos(turn);
    const yaw = out < 0 ? turn + Math.PI : turn;
    const square = Math.abs(Math.sin(turn - (house.r?.[1] ?? 0))) > 0.7;
    const back = Math.abs(out) - (square ? house.s[0] : house.s[2]) / 2;
    return {
      at: [part.p[0] - Math.sin(yaw) * back, part.p[1] - part.s[1] / 2, part.p[2] - Math.cos(yaw) * back],
      yaw,
      w: aside ? part.s[2] : part.s[0],
      h: part.s[1],
      // French windows count as doors, on a raised terrace too.
      door: DOOR.test(part.mat) || part.s[1] > 1.7 || part.p[1] - part.s[1] / 2 < 0.3,
    };
  });
}

/** Surround, sill and shutters of a window; panels, handle and step of a door. */
function dressed(o: Opening, shutters: boolean): Part[] {
  const w = o.w + 0.2;
  const rows: Row[] = [];
  if (o.door) {
    for (const side of [-1, 1]) rows.push(['decor-trim', side * (w / 2 + 0.05), -0.06, 0, 0.12, o.h + 0.16, 0.07]);
    rows.push(['decor-trim', 0, o.h + 0.1, 0, w + 0.22, 0.14, 0.07]);
    if (o.w < 1.3) rows.push(['decor-stone', 0, -0.06, 0.25, o.w + 0.5, 0.05, 0.5]);
  } else {
    rows.push(['decor-trim', 0, -0.1, 0, w + 0.2, o.h + 0.3, 0.036]);
    rows.push(['decor-stone', 0, -0.16, 0.06, w + 0.24, 0.07, 0.18]);
    if (shutters) {
      const leaf = w / 2 - 0.02;
      for (const side of [-1, 1]) {
        const x = side * (w / 2 + leaf / 2 + 0.03);
        rows.push(['decor-shutter', x, -0.09, 0.04, leaf, o.h + 0.2, 0.035]);
        for (const y of [0.12, 0.76]) rows.push(['decor-shutter', x, o.h * y, 0.065, leaf - 0.04, 0.08, 0.02]);
      }
    }
  }
  return lay(rows, o.at, o.yaw);
}

/** Leaf of a front door: two raised panels, a small pane, a handle. */
const leaf = (o: Opening, face: number): Part[] =>
  lay(
    [
      ['decor-door', 0, 0, face - 0.03, o.w, o.h, 0.06],
      ['decor-door', 0, 0.2, face, o.w - 0.34, 0.75, 0.03],
      ['window', 0, 1.16, face, o.w - 0.34, 0.68, 0.03],
      ['decor-steel', o.w / 2 - 0.09, 0.9, face + 0.03, 0.03, 0.26, 0.04],
      ['decor-frame', o.w / 2 + 0.36, 1.75, 0.07, 0.11, 0.24, 0.13],
    ],
    o.at,
    o.yaw,
  );

/**
 * Boxes with round edges in place of cylinders: they are drawn along with the other plain parts. A little
 * thicker, so that no sun gets through between the gutter and the roof.
 */
const gutters = (...of: [Parameters<typeof gutterParts>[1], Parameters<typeof gutterParts>[2]]): Part[] =>
  gutterParts('decor-gutter', ...of).map((p) => ({ ...p, shape: 'box', s: [p.s[0] * 1.15, p.s[1], p.s[2] * 1.15] }));

/** Slope of the roofs drawn over the generic houses. */
const SLOPE = 0.38;

/** Two tiled slopes over the lid of a generic house, its ridge along the longest side. */
function roofOver(lid: Part): Part[] {
  const along = lid.s[0] >= lid.s[2];
  const length = along ? lid.s[0] : lid.s[2];
  const half = (along ? lid.s[2] : lid.s[0]) / 2;
  const y = lid.p[1] + lid.s[1] / 2;
  const rise = half * SLOPE;
  const phi = Math.atan(SLOPE);
  const slope = half / Math.cos(phi) + 0.06;
  const out: Part[] = [box('decor-ridge', [0, y + rise + 0.09, 0], [length + 0.04, 0.17, 0.17], [HALF_PI / 2, 0, 0])];
  for (const side of [1, -1]) {
    const at = (x: number, lift: number): Vec3 => [x, y + rise / 2 + lift, (side * half) / 2];
    out.push(box('decor-roof', at(0, 0.06), [length, 0.1, slope], [side * phi, 0, 0]));
    out.push(wedge('decor-gable', at(0, 0), [half, rise, length - 0.12], [0, -side * HALF_PI, 0]));
    for (const end of [-1, 1]) out.push(box('decor-trim', at((end * length) / 2, 0.03), [0.05, 0.19, slope], [side * phi, 0, 0]));
  }
  const x = 0.42 - length / 2;
  const eaves = [half, -half].map((z) => ({ a: [-length / 2, y, z] as Vec3, b: [length / 2, y, z] as Vec3, yaw: z > 0 ? 0 : Math.PI }));
  out.push(...gutters(eaves, [{ x, z: half - 0.36, top: [x, y, half] }]));
  out.push(...lay([['decor-stone', length * 0.28, y + rise - 0.3, -0.5, 0.5, 0.95, 0.5], ['decor-ridge', length * 0.28, y + rise + 0.65, -0.5, 0.62, 0.07, 0.62]], [0, 0, 0]));
  return placeParts(out, [lid.p[0], 0, lid.p[2]], along ? 0 : HALF_PI);
}

/** Window drawn on a blank stretch of wall. */
const newWindow = (x: number, z: number): Part[] => lay([['window-frame', 0, 0, 0.01, 1.2, 1.3, 0.08], ['window', 0, 0.1, 0.03, 1, 1.1, 0.05], ['window-frame', 0, 0.1, 0.05, 0.06, 1.1, 0.03]], [x, 0.9, z]);

const biggest = (parts: readonly Part[], mat: RegExp): Part | undefined => parts.filter((p) => p.shape === 'box' && mat.test(p.mat)).sort((a, b) => b.s[0] * b.s[1] * b.s[2] - a.s[0] * a.s[1] * a.s[2])[0];

/** Roof boxes and polygons of the houses that have one. */
const ROOF = /^(house-roof|roof|tiles|roof-tiles)$/;

/** Lowest edges of the sloping boxes and polygons of a roof, with the way they look. */
function eavesOf(model: SceneModel): Array<{ a: Vec3; b: Vec3; yaw: number }> {
  const out: Array<{ a: Vec3; b: Vec3; yaw: number }> = [];
  const edge = (p: Vec3, r: Vec3, a: Vec3, b: Vec3): void => {
    const place = (q: Vec3): Vec3 => {
      const [x, y, z] = rotate(r, ...q);
      return [p[0] + x, p[1] + y, p[2] + z];
    };
    const [from, to] = [place(a), place(b)];
    const yaw = Math.atan2(from[2] - to[2], to[0] - from[0]);
    out.push({ a: from, b: to, yaw });
  };
  for (const { mat: id, shape, p, r, s, tag } of model.parts) {
    // An outbuilding does without gutters.
    if (!r || shape !== 'box' || tag === 'annexe' || !ROOF.test(id) || Math.abs(r[0]) < 0.05) continue;
    const z = (Math.sign(r[0]) * s[2]) / 2;
    edge(p, r, [(-Math.sign(z) * s[0]) / 2, s[1] / 2, z], [(Math.sign(z) * s[0]) / 2, s[1] / 2, z]);
  }
  for (const { mat: id, outline, thickness, p, r } of model.polys) {
    const foot = outline.filter(([, v]) => v < 0.01).map(([u]) => u);
    if (r && ROOF.test(id) && foot.length > 1) edge(p, r, [Math.min(...foot), 0, thickness], [Math.max(...foot), 0, thickness]);
  }
  return out;
}

/** Gutters along the eaves, and a downpipe against the wall near the left corner of each one. */
function drained(model: SceneModel, { p, s, r }: Part): Part[] {
  const eaves = eavesOf(model);
  const pipes = eaves.map(({ a, b, yaw }) => {
    const [ux, uz] = [Math.cos(yaw), -Math.sin(yaw)];
    const square = Math.abs(Math.sin(yaw - (r?.[1] ?? 0))) > 0.7;
    const [along, deep] = square ? [s[2], s[0]] : [s[0], s[2]];
    const back = Math.abs((a[0] - p[0]) * uz - (a[2] - p[2]) * ux) - deep / 2 - 0.06;
    const k = Math.max(0.2, (p[0] - a[0]) * ux + (p[2] - a[2]) * uz - along / 2 + 0.2);
    const top: Vec3 = [a[0] + ux * k, a[1], a[2] + uz * k];
    return { x: top[0] + uz * back, z: top[2] - ux * back, top };
  });
  return gutters(eaves, pipes);
}

/** Slabs in the grass from a door, and round shrubs at the foot of the wall between the openings. */
function approach(openings: readonly Opening[], ground: number): Part[] {
  const door = openings.find((o) => o.door);
  if (!door) return [];
  const out = lay(Array.from({ length: 6 }, (_, i): Row => ['decor-paving', 0, 0, 0.9 + i * 0.72, 1.2, 0.05, 0.6]), [door.at[0], ground, door.at[2]], door.yaw);
  const row = openings.filter((o) => Math.abs(o.yaw - door.yaw) < 0.1 && o.at[1] < 1.5);
  for (const o of row) {
    if (o === door) continue;
    for (const [aside, size] of [[-0.5, 0.95], [0.35, 0.7]] as const) {
      const [x, z] = [aside, 0.45];
      out.push(sphere('decor-shrub', [o.at[0] + x * Math.cos(o.yaw) + z * Math.sin(o.yaw), ground + size * 0.4, o.at[2] - x * Math.sin(o.yaw) + z * Math.cos(o.yaw)], [size, size * 0.85, size]));
    }
  }
  return out;
}

/**
 * The roof that carries the solar panels has no overhang: its walls are drawn in, up to the slabs, so
 * that the eaves throw their shade. The roof, which counts, keeps its size.
 */
function underEaves(model: SceneModel): Part[] {
  const slabs = model.parts.filter((p) => p.mat === 'tiles');
  const wall = biggest(model.parts, /^wall$/);
  const hip = model.polys.length === 4;
  if (!wall || !(hip || slabs.length === 2)) return model.parts;
  const pitch = hip ? (model.polys[0]?.r?.[0] ?? 0) + HALF_PI : Math.abs(slabs[0]?.r?.[0] ?? 0);
  const thick = slabs[0]?.s[1] ?? 0;
  const yaw = wall.r?.[1] ?? 0;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const [inX, inZ] = [slabs.length ? 0.3 : 0.4, 0.4];
  // A hair under the slabs, or the two would flicker on a flat roof.
  const top = wall.s[1] - thick + inZ * Math.tan(pitch) - 0.01;
  return model.parts.map((part) => {
    const [px, py, pz] = part.p;
    const [x, z] = [px * c - pz * s, px * s + pz * c];
    const at = (lx: number, y: number, lz: number): Vec3 => [lx * c + lz * s, y, lz * c - lx * s];
    if (part === wall) return { ...part, p: at(x, top / 2, z), s: [part.s[0] - 2 * inX, top, part.s[2] - 2 * inZ] };
    if (part.mat === 'opening') return { ...part, p: at(x, py, z - inZ) };
    if (part.mat === 'battery') return { ...part, p: at(x - inX, py, z - inZ) };
    if (part.mat !== 'wall' || part.shape !== 'wedge') return part;
    const run = part.s[0] - inZ;
    const rise = (part.s[1] * run) / part.s[0];
    return { ...part, mat: 'decor-gable', p: at(x - Math.sign(x) * inX, top + rise / 2, (Math.sign(z) * run) / 2), s: [run, rise, part.s[2]] };
  });
}

/** Seats and tables, on what the product leaves free. */
function furnished({ parts, focus }: SceneModel, preset: string): Part[] {
  const [w, d] = [focus.max[0] - focus.min[0], focus.max[2] - focus.min[2]];
  const [x, z] = [(focus.min[0] + focus.max[0]) / 2, (focus.min[2] + focus.max[2]) / 2];
  const boards = parts.find((p) => /^deck-\d$/.test(p.mat));
  const y = boards ? boards.p[1] + boards.s[1] / 2 : 0;
  if (preset === 'pergola' && Math.min(w, d) > 3) return table(1.8, 3, [x, 0, z - 0.2]);
  if (preset === 'veranda' && Math.min(w, d) > 3) return [...lay(SOFA, [focus.min[0] + 1.1, 0, z], HALF_PI), ...lay([['decor-wood', 0, 0.02, 0, 0.9, 0.34, 0.55]], [focus.min[0] + 2.3, 0, z], HALF_PI)];
  if (preset === 'terrasse' && boards && w > 5 && d > 3) return table(1.6, 2, [focus.min[0] + 1.7, y, z + 0.1], HALF_PI);
  if (preset === 'piscine') return [-3.7, -2.6].flatMap((at) => lay(LOUNGER, [at, boards ? y : focus.min[1], 1.05]));
  const rooms = parts.filter((p) => /^floor(-alt)?$/.test(p.mat)).sort((a, b) => b.s[0] * b.s[2] - a.s[0] * a.s[2]);
  if (preset === 'floorplan') return rooms.flatMap(({ p, s }, i) => (Math.min(s[0], s[2]) < 2.6 ? [] : i ? lay(BED, [p[0], 0.05, p[2] + 0.1], HALF_PI) : living(p[0] - s[0] * 0.2, p[2] + 0.3, s[0] > 5.5 ? p[0] + s[0] * 0.27 : null)));
  const [floor] = rooms;
  if (preset !== 'house-energy' || !floor) return [];
  const [fw, fd] = [floor.s[0], floor.s[2]];
  const splits = parts.filter((p) => p.mat === 'wall' && p.s[0] < 0.3 && Math.abs(p.p[0]) < fw / 2 - 0.5).map((p) => p.p[0]);
  return [...living(-fw * 0.3, fd * 0.16, fw * 0.17), ...splits.flatMap((at, i) => lay(BED, [((splits[i + 1] ?? fw / 2) + at) / 2 - 0.2, 0.05, -fd * 0.24], HALF_PI))];
}

/** Sofa on its rug in front of a low table, and a place to eat further on. */
export const living = (x: number, z: number, dining: number | null): Part[] => tagged(SEATS, [
  ...lay([['decor-cushion', 0, 0, 0.5, 2.6, 0.02, 1.9], ['decor-wood', 0, 0.02, 0.75, 1.1, 0.3, 0.6]], [x, 0.05, z]),
  ...lay(SOFA, [x, 0.05, z - 0.55]),
  ...(dining === null ? [] : table(1.6, 2, [dining, 0.05, z])),
]);

/** Boards of a wooden floor, each on its own tone; the lines that stood for their joints are gone. */
function planked(parts: Part[]): Part[] {
  const floor = parts.find((p) => /^(kitchen|bath)-floor$/.test(p.mat));
  const joints = parts.filter((p) => p.mat === 'floor-joint');
  // Boards have joints one way only, tiles both ways.
  if (!floor || joints.length === 0 || joints.some((p) => p.s[0] < p.s[2])) return parts;
  const [x0, z0] = [floor.p[0] - floor.s[0] / 2, floor.p[2] - floor.s[2] / 2];
  const cuts = [z0, ...joints.map((p) => p.p[2]).sort((a, b) => a - b), z0 + floor.s[2]];
  const boards = cuts.slice(1).flatMap((z, i) => {
    const [from, first] = [cuts[i] as number, floor.s[0] * (0.25 + ((i * 0.381) % 0.5))];
    const y = floor.p[1] - floor.s[1] / 2;
    return [[x0, first], [x0 + first, floor.s[0] - first]].map(([x = 0, w = 0]) => boxFrom(floor.mat, [x, y, from], [w, floor.s[1], z - from]));
  });
  return [...parts.filter((p) => p !== floor && p.mat !== 'floor-joint'), ...boards];
}

/** Depth of the house behind a product on a block of land, and its length on each side of the product. */
const SLICE = { depth: 2.4, aside: 0.85 };

/**
 * A house cut down to what its product needs: on a block of land the whole of it is in the picture, and
 * a large one would make the product small.
 */
function sliced(parts: readonly Part[], { min, max }: SceneModel['focus']): Part[] {
  const less = HOUSE_DEPTH - SLICE.depth;
  return parts.map((part) => {
    const { mat, p, s, r } = part;
    if (r || !/^(wall|plinth|roof-edge)$/.test(mat)) return part;
    const over = mat === 'roof-edge' ? 0.25 : 0;
    let [x0, x1, z0, z1] = [p[0] - s[0] / 2, p[0] + s[0] / 2, p[2] - s[2] / 2, p[2] + s[2] / 2];
    if (Math.abs(z0 + HOUSE_DEPTH) < 0.1 && z1 < 0.5) {
      // Behind the product.
      z0 += less;
      x0 = Math.max(x0, min[0] - SLICE.aside - over);
      x1 = Math.min(x1, max[0] + SLICE.aside + over);
    } else if (Math.abs(s[0] - HOUSE_DEPTH - (mat === 'roof-edge' ? 0.4 : 0)) < 0.05 && x1 < (min[0] + max[0]) / 2) {
      // On its left.
      x0 += less;
    } else {
      return part;
    }
    return { ...part, p: [(x0 + x1) / 2, p[1], (z0 + z1) / 2], s: [x1 - x0, s[1], z1 - z0] };
  });
}

/**
 * On a block of land, a fence is seen from higher and closer: its gate, and a panel or two on each side.
 * A longer fence has a longer block, by ten centimetres for each metre: the gate stays readable.
 */
const GATE_VIEW = ({ focus: { min, max }, bounds }: SceneModel, length: number): Pick<SceneModel, 'focus' | 'view'> => {
  const more = Math.max(0, max[0] - min[0] - 8.4);
  const longer = Math.min(9, Math.max(0, length - 10) * 0.1);
  const x0 = Math.max(bounds.min[0] + 0.3, min[0] + more * 0.72 - longer * 0.6);
  const x1 = Math.min(bounds.max[0] - 0.3, max[0] - more * 0.28 + longer * 0.4);
  return { focus: { min: [x0, min[1], min[2]], max: [x1, max[1], max[2]] }, view: { azimuth: 30, polar: 66 } };
};

/** White windows are lost on a light wall: an ochre render around them, and rooms in the shade behind their panes. */
const AROUND_WINDOWS: Record<string, string> = { facade: '#cba888', 'interior-wall': '#8b857c', 'interior-floor': '#6d5b49' };

/** Scenes that are a home themselves: no house stands behind what they show. */
const HOME = /^(floorplan|house-energy|immobilier|kitchen|bathroom)$/;

/** Decor of a model; `params` tell which scene it is. `compact`: only what stands near the product. */
export function studioModel(model: SceneModel, params: ResolvedParams, compact = false): SceneModel {
  const { preset } = params;
  const { focus } = model;
  const ground = model.polys.find((poly) => poly.mat === 'lawn')?.p[1] ?? model.ground.y;
  let parts = preset === 'roof' ? underEaves(model) : compact && !HOME.test(preset) ? sliced(model.parts, focus) : model.parts.slice();
  const polys: PolyPart[] = model.polys.slice();
  const materials = { ...DECOR, ...model.materials };
  // Under a roof, a gable has no shadow of its own to cast; a road has none either, but the walls it is drawn with do.
  if (materials.wall) materials['decor-gable'] = { ...materials.wall, castShadow: false };
  if (materials.road) materials.road = { ...materials.road, castShadow: true };
  if (preset === 'joinery') for (const [name, color] of Object.entries(AROUND_WINDOWS)) materials[name] = { ...(materials[name] as MaterialSpec), color };
  parts = planked(restyled(parts, polys));
  if (preset === 'bathroom') parts = seated(parts, polys, focus);

  if (preset === 'cloture' && !compact) {
    // The house that the fence belongs to, at the end of its driveway.
    const [x0, z] = [focus.min[0] - 7, -11];
    const drive = parts.find((p) => p.mat === 'gravel');
    if (drive) parts.push(boxFrom('gravel', [drive.p[0] - drive.s[0] / 2, 0, z - 1], [drive.s[0], 0.014, 6.5]));
    parts.push(...placeParts([...facade({ x0: 0, x1: 11, height: 2.7, opening: { x: 7.4, width: 1.6, height: 2.15 } }), ...newWindow(3, 0)], [x0, 0, z], 0));
  }

  // What the project removes, a hair away from the wall it stood against.
  parts = parts.map((p) => (p.mat === 'ghost' ? { ...p, s: [p.s[0] - 0.02, p.s[1] - 0.02, p.s[2] - 0.02] } : p));

  let house = biggest(parts, /^(wall|facade|cladding|render)$/);
  // The house of the windows is two side walls and a pierced front.
  if (house && preset === 'joinery') house = { ...house, p: [0, house.p[1], house.p[2]], s: [house.s[0] + 2 * Math.abs(house.p[0]), house.s[1], house.s[2] + 0.6] };
  const lid = biggest(parts, /^roof-edge$/);
  if (house && !HOME.test(preset)) {
    const face = house.p[2] + house.s[2] / 2;
    if (lid && lid.s[2] > 2 && lid.s[0] > 2) {
      const [left, right] = [house.p[0] - house.s[0] / 2, house.p[0] + house.s[0] / 2];
      parts.push(...roofOver(lid));
      materials['roof-edge'] = DECOR['decor-trim'] as MaterialSpec;
      if (preset !== 'cloture') for (const [a, b] of [[left, focus.min[0]], [focus.max[0], right]] as const) if (b - a > 2.15) parts.push(...newWindow((a + b) / 2, face));
      // The plinth stops at a French window.
      const frames = parts.filter((p) => p.mat === 'window-frame' && p.p[1] - p.s[1] / 2 < 0.2);
      const [f0, f1] = [Math.min(...frames.map((p) => p.p[0] - p.s[0] / 2)), Math.max(...frames.map((p) => p.p[0] + p.s[0] / 2))];
      parts = parts.flatMap((p) => {
        const [a, b] = [p.p[0] - p.s[0] / 2, p.p[0] + p.s[0] / 2];
        if (p.mat !== 'plinth' || frames.length === 0 || a > f0 || b < f1) return [p];
        const [y, zed] = [p.p[1] - p.s[1] / 2, p.p[2] - p.s[2] / 2];
        return [boxFrom('plinth', [a, y, zed], [f0 - a, p.s[1], p.s[2]]), boxFrom('plinth', [f1, y, zed], [b - f1, p.s[1], p.s[2]])];
      });
    }
    const openings = openingsOf(parts, house);
    const spread = (o: Opening): boolean => openings.every((q) => q === o || Math.abs(q.yaw - o.yaw) > 0.1 || Math.abs(q.at[1] - o.at[1]) > 1 || Math.hypot(q.at[0] - o.at[0], q.at[2] - o.at[2]) > (q.door ? q.w / 2 + 0.15 : q.w + 0.25) + o.w + 0.25);
    for (const o of openings) parts.push(...dressed(o, o.w < 1.5 && spread(o)));
    const door = openings.find((o) => o.door && o.w < 1.2);
    if (door) {
      parts = parts.filter((p) => !(DOOR.test(p.mat) || (p.mat === 'opening' && p.s[1] > 2)));
      parts.push(...leaf(door, 0.07));
    }
    if (!lid || lid.s[2] < 2) parts.push(...approach(openings, ground));
  }
  if (house && !materials.gutter) parts.push(...drained(model, house));
  parts.push(...tagged(SEATS, furnished(model, preset)));
  if (params.preset === 'cloture' && compact) return { ...model, parts, polys, materials, ...GATE_VIEW(model, params.length) };
  if (preset === 'joinery' && compact) return { ...model, parts, polys, materials, view: { azimuth: 26, polar: 73 } };
  return { ...model, parts, polys, materials };
}
