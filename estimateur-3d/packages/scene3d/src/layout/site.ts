/**
 * Contact shading of a scene, computed from its parts: a plan of the site telling, for each level that
 * receives something (the ground, a floor, a worktop), how much of the sky is hidden by what stands on
 * it or hangs over it. Also the plan of the grass, to plant blades along the edges of what is built.
 * Pure and deterministic: whatever part of a model is given, the shade is the one of these parts.
 */
import type { Land, MaterialSpec, Part, PolyPart, SceneModel } from '../model/parts';

export interface SiteShade {
  /** Corner of the plan and its size, in metres. */
  x: number;
  z: number;
  width: number;
  depth: number;
  columns: number;
  rows: number;
  /** Heights that receive the shade: the ground first, then the two largest floors (or the ground again). */
  levels: [number, number, number];
  /** Hidden share of the sky, 0 to 255: one channel per level, RGBA. */
  data: Uint8Array;
}

/** Shadow of a part on the plan: its bounds and its height range. */
export interface Print {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  /** Where a row of the plan enters it and leaves it, in pairs. Null for a plain rectangle. */
  row: ((z: number) => number[]) | null;
}

type Line = ReadonlyArray<readonly [number, number]>;

const LAWN = /^(lawn|lawn-new|turf-\d)$/;
const CELLS = 144;
/** Two levels closer than this are read as one by the shader. */
const LEVEL_GAP = 0.045;

/** Rotation yaw · pitch · roll of `Part.r`, applied to a point. */
export function rotate(r: readonly [number, number, number], x: number, y: number, z: number): [number, number, number] {
  const [px, yw, rl] = r;
  const x1 = x * Math.cos(rl) - y * Math.sin(rl);
  const y1 = x * Math.sin(rl) + y * Math.cos(rl);
  const y2 = y1 * Math.cos(px) - z * Math.sin(px);
  const z2 = y1 * Math.sin(px) + z * Math.cos(px);
  return [x1 * Math.cos(yw) + z2 * Math.sin(yw), y2, -x1 * Math.sin(yw) + z2 * Math.cos(yw)];
}

const EPS = 1e-4;
const squared = (a: number): boolean => Math.abs(Math.sin(2 * a)) < 1e-3;
const nowhere = (): Print => ({ x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y0: Infinity, y1: -Infinity, row: null });

/** Corners of a part or of the outline of a polygon, in the space of the model. */
export function cornersOf(part: Part | PolyPart): Array<[number, number, number]> {
  const { p } = part;
  const r = part.r ?? [0, 0, 0];
  const place = (x: number, y: number, z: number): [number, number, number] => {
    const [a, b, c] = rotate(r, x, y, z);
    return [p[0] + a, p[1] + b, p[2] + c];
  };
  if ('outline' in part) return part.outline.flatMap(([x, y]) => [place(x, y, 0), place(x, y, part.thickness)]);
  const [x, y, z] = [part.s[0] / 2, part.s[1] / 2, part.s[2] / 2];
  return [-x, x].flatMap((a) => [-y, y].flatMap((b) => [-z, z].map((c) => place(a, b, c))));
}

/** Rows across outlines, holes included. */
const across = (lines: readonly Line[]) => (z: number): number[] =>
  lines
    .flatMap((line) =>
      line.flatMap(([xi, zi], i) => {
        const [xj, zj] = line[(i || line.length) - 1] as readonly [number, number];
        return zi > z !== zj > z ? [((xj - xi) * (z - zi)) / (zj - zi) + xi] : [];
      }),
    )
    .sort((a, b) => a - b);

function reach(print: Print, x: number, y: number, z: number): void {
  print.x0 = Math.min(print.x0, x);
  print.x1 = Math.max(print.x1, x);
  print.y0 = Math.min(print.y0, y);
  print.y1 = Math.max(print.y1, y);
  print.z0 = Math.min(print.z0, z);
  print.z1 = Math.max(print.z1, z);
}

export function printOf(part: Part): Print {
  const [cx, cy, cz] = part.p;
  const r = part.r ?? [0, 0, 0];
  const hx = part.s[0] / 2;
  const hy = part.s[1] / 2;
  const hz = part.s[2] / 2;
  const upright = Math.abs(r[0]) < EPS && Math.abs(r[2]) < EPS;
  const round = part.shape === 'cylinder' || part.shape === 'sphere';
  if (upright && (squared(r[1]) || round)) {
    const turned = Math.abs(Math.sin(r[1])) > 0.7 && !round;
    const ax = turned ? hz : hx;
    const az = turned ? hx : hz;
    const chord = (z: number): number[] => {
      const half = ax * Math.sqrt(Math.max(0, 1 - ((z - cz) / az) ** 2));
      return [cx - half, cx + half];
    };
    return { x0: cx - ax, x1: cx + ax, z0: cz - az, z1: cz + az, y0: cy - hy, y1: cy + hy, row: round ? chord : null };
  }
  const print = nowhere();
  for (const sx of [-hx, hx]) {
    for (const sy of [-hy, hy]) {
      for (const sz of [-hz, hz]) {
        const [x, y, z] = rotate(r, sx, sy, sz);
        reach(print, cx + x, cy + y, cz + z);
      }
    }
  }
  if (upright) {
    const corner = (x: number, z: number): [number, number] => {
      const [dx, , dz] = rotate(r, x, 0, z);
      return [cx + dx, cz + dz];
    };
    print.row = across([[corner(-hx, -hz), corner(hx, -hz), corner(hx, hz), corner(-hx, hz)]]);
  }
  return print;
}

export function printOfPoly(poly: PolyPart): Print {
  const r = poly.r ?? [0, 0, 0];
  const print = nowhere();
  const place = (line: Line, w: number): Line =>
    line.map(([u, v]) => {
      const [x, y, z] = rotate(r, u, v, w);
      reach(print, poly.p[0] + x, poly.p[1] + y, poly.p[2] + z);
      return [poly.p[0] + x, poly.p[2] + z];
    });
  const lines = [poly.outline, ...(poly.holes ?? [])].map((line) => place(line, 0));
  place(poly.outline, poly.thickness);
  // A wall standing on edge covers its own bounds; anything else, its outline.
  if (Math.abs(Math.sin(r[0])) > 0.2) print.row = across(lines);
  return print;
}

/** Plan drawn as a grid of coverages (0 to 1), pieces laid one over the other. */
class Plan {
  readonly cells: Float32Array;

  constructor(
    readonly x: number,
    readonly z: number,
    readonly cell: number,
    readonly columns: number,
    readonly rows: number,
  ) {
    this.cells = new Float32Array(columns * rows);
  }

  /** Coverage of a cell, 0 outside the plan. */
  at(i: number, j: number): number {
    return i < 0 || j < 0 || i >= this.columns || j >= this.rows ? 0 : (this.cells[j * this.columns + i] as number);
  }

  draw(print: Print, weight: number): void {
    const { cells, cell, columns, rows } = this;
    const last = Math.min(columns - 1, Math.floor((print.x1 - this.x) / cell));
    const first = Math.max(0, Math.floor((print.x0 - this.x) / cell));
    const c = (print.z0 - this.z) / cell;
    const d = (print.z1 - this.z) / cell;
    const shares = new Float32Array(columns);
    for (let j = Math.max(0, Math.floor(c)); j <= Math.min(rows - 1, Math.floor(d)); j++) {
      const deep = Math.min(d, j + 1) - Math.max(c, j);
      if (deep <= 0) continue;
      const spans = print.row ? [print.row(this.z + (j + 0.25) * cell), print.row(this.z + (j + 0.75) * cell)] : [[print.x0, print.x1]];
      shares.fill(0);
      for (const cuts of spans) {
        for (let n = 1; n < cuts.length; n += 2) {
          const a = ((cuts[n - 1] as number) - this.x) / cell;
          const b = ((cuts[n] as number) - this.x) / cell;
          for (let i = Math.max(first, Math.floor(a)); i <= Math.min(last, Math.floor(b)); i++) shares[i]! += (Math.min(b, i + 1) - Math.max(a, i)) / spans.length;
        }
      }
      for (let i = first; i <= last; i++) {
        const k = j * columns + i;
        cells[k]! += deep * Math.max(0, shares[i] as number) * weight * (1 - (cells[k] as number));
      }
    }
  }

  /** Box blur along both axes, twice: close to a bell curve of `radius` metres. */
  blur(radius: number): void {
    const n = Math.max(1, Math.round(radius / this.cell));
    const line = new Float32Array(Math.max(this.columns, this.rows));
    for (let pass = 0; pass < 2; pass++) {
      this.sweep(line, n, this.rows, this.columns, this.columns, 1);
      this.sweep(line, n, this.columns, this.rows, 1, this.columns);
    }
  }

  private sweep(line: Float32Array, n: number, lines: number, length: number, lineStep: number, step: number): void {
    const { cells } = this;
    const share = 1 / (2 * n + 1);
    for (let l = 0; l < lines; l++) {
      const base = l * lineStep;
      let sum = 0;
      for (let i = 0; i < length; i++) line[i] = cells[base + i * step] as number;
      for (let i = 0; i <= n && i < length; i++) sum += line[i] as number;
      for (let i = 0; i < length; i++) {
        cells[base + i * step] = sum * share;
        if (i + n + 1 < length) sum += line[i + n + 1] as number;
        if (i - n >= 0) sum -= line[i - n] as number;
      }
    }
  }
}

function planOf(model: SceneModel, margin: number, cells: number): Plan {
  // Far from the product, nothing is worth a precise shade.
  const far = 7;
  const x0 = Math.max(model.bounds.min[0], model.focus.min[0] - far) - margin;
  const x1 = Math.min(model.bounds.max[0], model.focus.max[0] + far) + margin;
  const z0 = Math.max(model.bounds.min[2], model.focus.min[2] - far) - margin;
  const z1 = Math.min(model.bounds.max[2], model.focus.max[2] + far) + margin;
  const cell = Math.max(0.03, Math.max(x1 - x0, z1 - z0) / cells);
  return new Plan(x0, z0, cell, Math.max(2, Math.ceil((x1 - x0) / cell)), Math.max(2, Math.ceil((z1 - z0) / cell)));
}

/** Whether a point of the plan is on a block of land, `inset` metres from its edge. */
export function within({ min, max, radius }: Land, x: number, z: number, inset = 0.07): boolean {
  const over = (v: number, lo: number, hi: number): number => Math.max(0, lo + radius - v, v - hi + radius);
  return Math.hypot(over(x, min[0], max[0]), over(z, min[1], max[1])) < radius - inset;
}

/** Height of the ground that carries the product: the lawn around a pool, else the ground plane. */
export function groundLevel(model: SceneModel): number {
  const lawn = model.polys.find((poly) => poly.mat === 'lawn');
  return lawn ? lawn.p[1] : model.ground.y;
}

/** The two largest horizontal surfaces above the ground, up to the height of a worktop. */
function floors(prints: readonly Print[], ground: number): number[] {
  const areas = new Map<number, number>();
  for (const print of prints) {
    const w = print.x1 - print.x0;
    const d = print.z1 - print.z0;
    // Neither a joint, nor the top of a wall: a floor or a table is wider than it is high.
    if (print.y1 > ground + 1.3 || print.y1 < ground + LEVEL_GAP || Math.min(w, d) < Math.max(0.06, print.y1 - print.y0)) continue;
    const y = Math.round(print.y1 * 200) / 200;
    areas.set(y, (areas.get(y) ?? 0) + w * d);
  }
  const out: number[] = [];
  for (const [y, area] of [...areas].sort((a, b) => b[1] - a[1])) {
    if (area < 0.6 || out.length === 2) break;
    if (out.every((level) => Math.abs(level - y) >= LEVEL_GAP)) out.push(y);
  }
  return out;
}

/** Share of the sky that a matter hides: sheets of glass and lit strips hide none. */
function hides(spec: MaterialSpec | undefined): number {
  if (!spec || spec.kind === 'glass' || spec.kind === 'emissive') return 0;
  return spec.kind === 'translucent' ? (spec.castShadow ? 0.35 : 0) : 1;
}

export function siteShade(model: SceneModel, cells = CELLS): SiteShade {
  const ground = groundLevel(model);
  const prints: Array<Print & { weight: number }> = [];
  const add = (mat: string, print: () => Print): void => {
    const weight = LAWN.test(mat) ? 0 : hides(model.materials[mat]);
    if (weight > 0) prints.push({ ...print(), weight });
  };
  for (const part of model.parts) add(part.mat, () => printOf(part));
  for (const poly of model.polys) add(poly.mat, () => printOfPoly(poly));
  const upper = floors(prints, ground);
  const levels: [number, number, number] = [ground, upper[0] ?? ground, upper[1] ?? ground];
  const { x, z, cell, columns, rows } = planOf(model, 1.6, cells);
  const data = new Uint8Array(columns * rows * 4);
  const plan = (radius: number, weigh: (print: Print) => number): Float32Array => {
    const out = new Plan(x, z, cell, columns, rows);
    for (const print of prints) {
      const weight = weigh(print) * print.weight;
      if (weight > 0) out.draw(print, weight);
    }
    out.blur(radius);
    return out.cells;
  };
  for (let channel = 0; channel <= upper.length; channel++) {
    const level = levels[channel] as number;
    const rise = (p: Print): number => p.y1 - level;
    const gap = (p: Print): number => p.y0 - level;
    const stands = (p: Print): boolean => rise(p) > 0.02 && gap(p) < 0.05;
    const near = plan(0.09, (p) => (stands(p) ? Math.min(1, 0.35 + rise(p) * 3) : 0));
    const wide = plan(0.34, (p) => (stands(p) ? Math.min(1, rise(p) / 1.6) : gap(p) >= 0.05 ? Math.max(0, 1 - gap(p) / 0.9) : 0));
    const over = plan(0.8, (p) => (gap(p) >= 0.05 ? Math.max(0, 1 - gap(p) / 4.4) : 0));
    // Where that floor or that table is: the wall further on has no shade at its height.
    const here = channel === 0 ? null : plan(0.09, (p) => (Math.abs(rise(p)) < 0.01 ? 1 : 0));
    for (let k = 0; k < columns * rows; k++) {
      const shade = ((near[k] as number) * 0.62 + (wide[k] as number) * 0.5 + (over[k] as number) * 0.34) * Math.min(1, here ? 2 * (here[k] as number) : 1);
      data[k * 4 + channel] = Math.round(255 * Math.min(0.86, shade));
    }
  }
  // Fourth channel: what stands higher than a table. Two walls that meet hide the sky from each other.
  const tall = plan(0.3, (p) => (p.y1 - ground > 1.2 && p.y0 - ground < 0.5 ? 1 : 0));
  for (let k = 0; k < columns * rows; k++) data[k * 4 + 3] = Math.round(255 * (tall[k] as number));
  return { x, z, width: columns * cell, depth: rows * cell, columns, rows, levels, data };
}

export interface GrassSpot {
  x: number;
  y: number;
  z: number;
  /** Height of the tuft, in metres. */
  size: number;
  /** Turn around the vertical, in radians. */
  turn: number;
}

/** Distance between two candidate tufts, in metres. */
const PITCH = 0.13;
/** Width of the fringe along an edge, in metres. */
const FRINGE = 0.16;
/** Numbers from 0 to 1 that belong to a place: a tuft stays where it is while the product changes. */
function chance(i: number, j: number, k: number): number {
  const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Tufts of grass: a fringe along whatever is built on the lawn, and a few more around the product.
 * None on a path, a slab, a road or in the water.
 */
export function grassSpots(model: SceneModel, max: number): GrassSpot[] {
  const ground = groundLevel(model);
  const built = planOf(model, 1.2, 200);
  const lawns: Print[] = [];
  const cover = (print: Print, mat: string): void => {
    if (LAWN.test(mat)) lawns.push(print);
    else if (print.y0 < ground + 0.12 && print.y1 > ground - 0.35) built.draw(print, 1);
  };
  for (const part of model.parts) cover(printOf(part), part.mat);
  // The lawn around a pool is the ground itself; its hole is covered by the coping and the water.
  for (const poly of model.polys) if (poly.mat !== 'lawn') cover(printOfPoly(poly), poly.mat);
  // The edge of a block of land has its fringe too, and nothing grows beyond.
  const at = (x: number, z: number): number => (model.land && !within(model.land, x, z) ? 1 : built.at(Math.floor((x - built.x) / built.cell), Math.floor((z - built.z) / built.cell)));
  const fringe: GrassSpot[] = [];
  const meadow: GrassSpot[] = [];
  for (let j = Math.ceil(built.z / PITCH); j * PITCH < built.z + built.rows * built.cell; j++) {
    for (let i = Math.ceil(built.x / PITCH); i * PITCH < built.x + built.columns * built.cell; i++) {
      const x = (i + chance(i, j, 1) * 0.9) * PITCH;
      const z = (j + chance(i, j, 2) * 0.9) * PITCH;
      if (at(x, z) > 0.04) continue;
      const edge = Math.max(at(x + FRINGE, z), at(x - FRINGE, z), at(x, z + FRINGE), at(x, z - FRINGE)) > 0.5;
      const luck = chance(i, j, 3);
      if (!edge && luck > 0.05) continue;
      let y = ground;
      for (const lawn of lawns) if (x > lawn.x0 && x < lawn.x1 && z > lawn.z0 && z < lawn.z1) y = Math.max(y, lawn.y1);
      (edge ? fringe : meadow).push({ x, y, z, size: (edge ? 0.07 : 0.05) + luck * (edge ? 0.08 : 0.9), turn: chance(i, j, 4) * Math.PI * 2 });
    }
  }
  // Too many of them: evenly thinned out, by the place of each tuft again.
  const thin = (list: GrassSpot[], room: number): GrassSpot[] => (list.length <= room ? list : list.filter((s) => chance(s.x * 9.7, s.z * 7.3, 5) < room / list.length).slice(0, room));
  const kept = thin(fringe, Math.floor(max * 0.75));
  return [...kept, ...thin(meadow, max - kept.length)];
}
