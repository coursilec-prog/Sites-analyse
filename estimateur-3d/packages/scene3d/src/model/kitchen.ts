/**
 * `kitchen`: the kitchen in a room cut open at the front, stylised (no textures): base units on
 * a recessed plinth with doors or drawers and bar handles, wall units, tall columns, a worktop
 * running through the corners, the sink and the appliances as blocks, an island with stools.
 * Front finish and colour, worktop and appliances change the materials only.
 */
import { KITCHEN, kitchenLayout, runPoint, runRect } from '../layout/kitchen';
import type { KitchenRun } from '../layout/kitchen';
import type { ResolvedKitchen } from '../params';
import { SITE_COLORS, pick } from './common';
import { shade, wallWithHoles } from './interior';
import type { MaterialSpec, Part, SceneModel } from './parts';
import { boxFrom, cylinder } from './parts';

const WALL_T = 0.12;
const FRONT_D = 0.56;
const GAP = 0.003;

const WORKTOPS: Record<ResolvedKitchen['worktop'], { color: string; roughness: number; thickness: number }> = {
  laminate: { color: '#d3ccc0', roughness: 0.55, thickness: 0.038 },
  wood: { color: '#b98352', roughness: 0.7, thickness: 0.04 },
  quartz: { color: '#efede8', roughness: 0.25, thickness: 0.03 },
  granite: { color: '#38393c', roughness: 0.22, thickness: 0.03 },
  ceramic: { color: '#a8a39b', roughness: 0.45, thickness: 0.02 },
};
const FRONT_ROUGHNESS: Record<ResolvedKitchen['fronts'], number> = { melamine: 0.65, laminate: 0.45, lacquer: 0.12, 'solid-wood': 0.75 };

const KITCHEN_MATERIALS: Record<string, MaterialSpec> = {
  'room-wall': { kind: 'solid', color: '#e1e3de', roughness: 0.95, castShadow: true, receiveShadow: true },
  'bar-handle': { kind: 'solid', color: '#a9afb5', roughness: 0.3, castShadow: true },
  'sink-steel': { kind: 'solid', color: '#c9cdd1', roughness: 0.28, castShadow: true, receiveShadow: true },
  'sink-basin': { kind: 'solid', color: '#8f959b', roughness: 0.35, receiveShadow: true },
  'black-glass': { kind: 'solid', color: '#17191c', roughness: 0.12, castShadow: true, receiveShadow: true },
  'hob-ring': { kind: 'solid', color: '#3d4046', roughness: 0.4 },
  'appliance-white': { kind: 'solid', color: '#ecebe7', roughness: 0.4, castShadow: true, receiveShadow: true },
  'stool-metal': { kind: 'solid', color: '#34363a', roughness: 0.45, castShadow: true },
  'stool-seat': { kind: 'solid', color: '#b5885c', roughness: 0.7, castShadow: true, receiveShadow: true },
  'plant-pot': { kind: 'solid', color: '#d9cfc2', roughness: 0.8, castShadow: true },
  'plant-leaf': { kind: 'solid', color: '#5f8a52', roughness: 0.9, castShadow: true },
};

type Rect = { x0: number; x1: number; z0: number; z1: number };
const slab = (mat: string, r: Rect, y0: number, y1: number): Part => boxFrom(mat, [r.x0, y0, r.z0], [r.x1 - r.x0, y1 - y0, r.z1 - r.z0]);

/** A front between t0 and t1 along the run, y0 to y1, at depth `d` (fronts face the room). */
function front(p: ResolvedKitchen, run: KitchenRun, t0: number, t1: number, y0: number, y1: number, d: number): Part[] {
  const a = t0 + GAP;
  const b = t1 - GAP;
  const lo = y0 + GAP;
  const hi = y1 - GAP;
  if (p.fronts !== 'solid-wood' || b - a < 0.2 || hi - lo < 0.2) return [slab('front', runRect(run, a, b, d, d + 0.019), lo, hi)];
  // Frame and recessed panel.
  const f = 0.065;
  return [
    slab('front', runRect(run, a + f, b - f, d, d + 0.011), lo + f, hi - f),
    slab('front', runRect(run, a, b, d, d + 0.021), hi - f, hi),
    slab('front', runRect(run, a, b, d, d + 0.021), lo, lo + f),
    slab('front', runRect(run, a, a + f, d, d + 0.021), lo + f, hi - f),
    slab('front', runRect(run, b - f, b, d, d + 0.021), lo + f, hi - f),
  ];
}

const hBar = (run: KitchenRun, t: number, y: number, d: number): Part => slab('bar-handle', runRect(run, t - 0.09, t + 0.09, d + 0.02, d + 0.042), y - 0.006, y + 0.006);
const vBar = (run: KitchenRun, t: number, y0: number, y1: number, d: number): Part => slab('bar-handle', runRect(run, t - 0.006, t + 0.006, d + 0.02, d + 0.042), y0, y1);

type BaseStyle = 'doors' | 'drawers' | 'oven';

function baseUnit(p: ResolvedKitchen, run: KitchenRun, t0: number, t1: number, style: BaseStyle): Part[] {
  const K = KITCHEN;
  const top = K.plinth + K.carcass;
  const parts: Part[] = [slab('carcass', runRect(run, t0 + 0.001, t1 - 0.001, 0, FRONT_D), K.plinth, top), slab('carcass', runRect(run, t0, t1, 0, FRONT_D - 0.06), 0, K.plinth)];
  const mid = (t0 + t1) / 2;
  if (style === 'drawers') {
    const ys = [K.plinth, K.plinth + 0.24, K.plinth + 0.48, top];
    for (let i = 0; i < 3; i++) {
      parts.push(...front(p, run, t0, t1, ys[i] as number, ys[i + 1] as number, FRONT_D));
      parts.push(hBar(run, mid, (ys[i + 1] as number) - 0.05, FRONT_D));
    }
  } else if (style === 'oven') {
    parts.push(...front(p, run, t0, t1, top - 0.12, top, FRONT_D));
    parts.push(hBar(run, mid, top - 0.05, FRONT_D));
    parts.push(slab('black-glass', runRect(run, t0 + 0.01, t1 - 0.01, FRONT_D, FRONT_D + 0.02), K.plinth + 0.02, top - 0.13));
    parts.push({ ...hBar(run, mid, top - 0.17, FRONT_D + 0.002), tag: 'oven' });
  } else if (t1 - t0 > 0.61) {
    parts.push(...front(p, run, t0, mid, K.plinth, top, FRONT_D), ...front(p, run, mid, t1, K.plinth, top, FRONT_D));
    parts.push(vBar(run, mid - 0.04, top - 0.2, top - 0.04, FRONT_D), vBar(run, mid + 0.04, top - 0.2, top - 0.04, FRONT_D));
  } else {
    parts.push(...front(p, run, t0, t1, K.plinth, top, FRONT_D));
    parts.push(vBar(run, t1 - 0.04, top - 0.2, top - 0.04, FRONT_D));
  }
  return parts;
}

function wallUnit(p: ResolvedKitchen, run: KitchenRun, t0: number, t1: number): Part[] {
  const K = KITCHEN;
  const y0 = K.wallUnitY;
  const y1 = y0 + K.wallUnitHeight;
  const d = K.wallUnitDepth - 0.02;
  const parts: Part[] = [slab('carcass', runRect(run, t0 + 0.001, t1 - 0.001, 0, d), y0, y1)];
  const mid = (t0 + t1) / 2;
  if (t1 - t0 > 0.61) {
    parts.push(...front(p, run, t0, mid, y0, y1, d), ...front(p, run, mid, t1, y0, y1, d));
    parts.push(vBar(run, mid - 0.04, y0 + 0.04, y0 + 0.2, d), vBar(run, mid + 0.04, y0 + 0.04, y0 + 0.2, d));
  } else {
    parts.push(...front(p, run, t0, t1, y0, y1, d));
    parts.push(vBar(run, t1 - 0.04, y0 + 0.04, y0 + 0.2, d));
  }
  return parts;
}

function column(p: ResolvedKitchen, run: KitchenRun, t0: number, t1: number, oven: boolean): Part[] {
  const K = KITCHEN;
  const top = K.wallUnitY + K.wallUnitHeight;
  const parts: Part[] = [slab('carcass', runRect(run, t0 + 0.001, t1 - 0.001, 0, FRONT_D), K.plinth, top), slab('carcass', runRect(run, t0, t1, 0, FRONT_D - 0.06), 0, K.plinth)];
  if (oven) {
    parts.push(...front(p, run, t0, t1, K.plinth, 0.78, FRONT_D), ...front(p, run, t0, t1, 1.78, top, FRONT_D));
    parts.push(slab('black-glass', runRect(run, t0 + 0.01, t1 - 0.01, FRONT_D, FRONT_D + 0.02), 0.8, 1.38));
    parts.push(slab('black-glass', runRect(run, t0 + 0.01, t1 - 0.01, FRONT_D, FRONT_D + 0.02), 1.4, 1.76));
    parts.push({ ...hBar(run, (t0 + t1) / 2, 1.33, FRONT_D + 0.002), tag: 'oven' });
    parts.push(vBar(run, t1 - 0.04, 0.55, 0.74, FRONT_D), vBar(run, t1 - 0.04, 1.82, 2, FRONT_D));
  } else {
    parts.push(...front(p, run, t0, t1, K.plinth, 1.3, FRONT_D), ...front(p, run, t0, t1, 1.3, top, FRONT_D));
    parts.push(vBar(run, t1 - 0.04, 1.05, 1.25, FRONT_D), vBar(run, t1 - 0.04, 1.35, 1.55, FRONT_D));
  }
  return parts;
}

function sinkAt(cx: number, cz: number, alongX: boolean, towards: readonly [number, number], y: number): Part[] {
  const lx = alongX ? 0.8 : 0.48;
  const lz = alongX ? 0.48 : 0.8;
  const parts: Part[] = [
    boxFrom('sink-steel', [cx - lx / 2, y, cz - lz / 2], [lx, 0.006, lz]),
    boxFrom('sink-basin', [cx - lx / 2 + 0.05, y + 0.001, cz - lz / 2 + 0.05], [alongX ? 0.42 : lx - 0.1, 0.006, alongX ? lz - 0.1 : 0.42]),
  ];
  // Tap behind the basin, its spout reaching over it.
  const tx = cx - towards[0] * 0.2;
  const tz = cz - towards[1] * 0.2;
  parts.push(cylinder('sink-steel', [tx, y + 0.16, tz], [0.045, 0.32, 0.045]));
  parts.push(boxFrom('sink-steel', [Math.min(tx, tx + towards[0] * 0.16) - 0.015, y + 0.3, Math.min(tz, tz + towards[1] * 0.16) - 0.015], [Math.abs(towards[0]) * 0.16 + 0.03, 0.03, Math.abs(towards[1]) * 0.16 + 0.03]));
  return parts;
}

function hobAt(cx: number, cz: number, alongX: boolean, width: number, y: number): Part[] {
  const lx = alongX ? width : 0.52;
  const lz = alongX ? 0.52 : width;
  const parts: Part[] = [boxFrom('black-glass', [cx - lx / 2, y, cz - lz / 2], [lx, 0.008, lz])];
  const rings = width > 0.7 ? [[-0.3, -0.12], [-0.3, 0.12], [0, 0], [0.3, -0.12], [0.3, 0.12]] : [[-0.14, -0.12], [-0.14, 0.12], [0.14, -0.12], [0.14, 0.12]];
  for (const [u, v] of rings as Array<[number, number]>) {
    parts.push(cylinder('hob-ring', [cx + (alongX ? u : v), y + 0.009, cz + (alongX ? v : u)], [0.17, 0.002, 0.17]));
  }
  return parts;
}

export function buildKitchen(p: ResolvedKitchen): SceneModel {
  const L = kitchenLayout(p);
  const K = KITCHEN;
  const parts: Part[] = [];
  const wt = WORKTOPS[p.worktop];
  const topY = K.plinth + K.carcass;
  const surface = topY + wt.thickness;
  const W = L.width;
  const D = L.depth;

  /* Room: floor with its joints, back wall (with the window), side walls. */
  parts.push(boxFrom('kitchen-floor', [-WALL_T, -0.05, -WALL_T], [W + 2 * WALL_T, 0.05, D + WALL_T]));
  if (p.newFloor) {
    for (let x = 0.6; x < W; x += 0.6) parts.push(boxFrom('floor-joint', [x - 0.004, 0, 0], [0.008, 0.002, D]));
    for (let z = 0.6; z < D; z += 0.6) parts.push(boxFrom('floor-joint', [0, 0, z - 0.004], [W, 0.002, 0.008]));
  } else {
    for (let z = 0.19; z < D; z += 0.19) parts.push(boxFrom('floor-joint', [0, 0, z - 0.002], [W, 0.001, 0.004]));
  }
  const holes = L.window ? [{ x0: L.window.x - L.window.width / 2, x1: L.window.x + L.window.width / 2, y0: 1.05, y1: 2.1 }] : [];
  parts.push(...wallWithHoles('room-wall', L.walls.left > 0 ? -WALL_T : 0, L.walls.back + (L.walls.right > 0 ? WALL_T : 0), 0, K.wallHeight, -WALL_T, WALL_T, holes));
  if (L.walls.left > 0) parts.push(boxFrom('room-wall', [-WALL_T, 0, 0], [WALL_T, K.wallHeight, L.walls.left]));
  if (L.walls.right > 0) parts.push(boxFrom('room-wall', [W, 0, 0], [WALL_T, K.wallHeight, L.walls.right]));
  if (L.window) {
    const w = L.window;
    const x0 = w.x - w.width / 2;
    const x1 = w.x + w.width / 2;
    const f = 0.06;
    parts.push(boxFrom('window-frame', [x0, 1.05, -0.08], [w.width, f, 0.06]), boxFrom('window-frame', [x0, 2.1 - f, -0.08], [w.width, f, 0.06]));
    parts.push(boxFrom('window-frame', [x0, 1.05, -0.08], [f, 1.05, 0.06]), boxFrom('window-frame', [x1 - f, 1.05, -0.08], [f, 1.05, 0.06]));
    parts.push(boxFrom('window-frame', [w.x - 0.025, 1.05, -0.08], [0.05, 1.05, 0.06]));
    parts.push(boxFrom('glass', [x0 + f, 1.05 + f, -0.06], [w.width - 2 * f, 1.05 - 2 * f, 0.01]));
  }

  const ovenInColumn = L.columns > 0 && p.appliances !== 'none';
  const hob = L.hob;

  /* Runs. */
  for (const run of L.runs) {
    let t = 0;
    run.cabinets.forEach((w, index) => {
      const t1 = t + w;
      const underHob = hob !== null && hob.run === run.id && hob.at >= t && hob.at < t1;
      const style: BaseStyle = underHob && !ovenInColumn ? 'oven' : underHob || index === 0 ? 'drawers' : 'doors';
      parts.push(...baseUnit(p, run, t, t1, style));
      t = t1;
    });
    for (let i = 0; i < run.columns; i++) {
      const t0 = run.length + i * K.column;
      parts.push(...column(p, run, t0, t0 + K.column, i === 0 && ovenInColumn));
    }
    let w0 = run.wallStart;
    for (const w of run.wallCabinets) {
      parts.push(...wallUnit(p, run, w0, w0 + w));
      w0 += w;
    }
    // Worktop over the base units, through the corner for the back run.
    if (run.length > 0) {
      const start = run.id === 'B' || run.id === 'C' || run.id === 'peninsula' ? 0.02 : 0;
      const back = run.id === 'peninsula' ? -K.overhang : 0;
      parts.push(slab('worktop', runRect(run, start, run.length, back, K.depth + 0.02), topY, surface));
      if (p.splashback && run.hasWall) parts.push(slab('splashback', runRect(run, start, run.length, 0, 0.012), surface, K.wallUnitY));
    }
    // Finishing panels where the run ends in the room.
    for (const end of [0, run.length + run.columns * K.column]) {
      const [ex, ez] = runPoint(run, end, 0);
      const alongX = run.dir[0] !== 0;
      const againstWall = alongX
        ? (Math.abs(ex) < 1e-3 && L.walls.left > 0) || (Math.abs(ex - W) < 1e-3 && L.walls.right > 0)
        : Math.abs(ez) < 1e-3 || Math.abs(ez - K.depth) < 1e-3;
      if (againstWall || end === 0 && run.id === 'A' && p.layout === 'peninsula') continue;
      const height = end > 0 && run.columns > 0 ? K.wallUnitY + K.wallUnitHeight : surface;
      const sign = end === 0 ? -1 : 1;
      const back = run.id === 'peninsula' ? -K.overhang : 0;
      parts.push(slab('front', runRect(run, end + (sign < 0 ? -0.02 : 0), end + (sign < 0 ? 0 : 0.02), back, K.depth + 0.02), 0, height));
    }
    if (run.id === 'peninsula') parts.push(slab('front', runRect(run, 0.02, run.length, -0.02, 0), 0, topY));
  }

  /* Corner fillers between wall units on two walls. */
  const runA = L.runs[0] as KitchenRun;
  for (const side of L.runs.filter((run) => (run.id === 'B' || run.id === 'C') && run.wallStart === 0 && run.wallCabinets.length > 0)) {
    if (p.wallUnits !== 'full' || runA.wallCabinets.length === 0) continue;
    const x0 = side.id === 'B' ? 0 : W - K.wallUnitDepth;
    parts.push(boxFrom('front', [x0, K.wallUnitY, K.wallUnitDepth], [K.wallUnitDepth, K.wallUnitHeight, K.depth - K.wallUnitDepth]));
  }

  /* Island: units facing the back run, seating overhang towards the room, stools. */
  if (L.island) {
    const i = L.island;
    const back = i.z + KITCHEN.islandDepth / 2 - K.overhang;
    const run: KitchenRun = { id: 'A', start: [i.x - i.length / 2, back], dir: [1, 0], normal: [0, -1], length: i.length, cabinets: i.cabinets, wallStart: 0, wallCabinets: [], columns: 0, hasWall: false };
    let t = 0;
    i.cabinets.forEach((w, index) => {
      const underHob = hob !== null && hob.run === 'island' && hob.at >= t && hob.at < t + w;
      parts.push(...baseUnit(p, run, t, t + w, index === 0 || underHob ? 'drawers' : 'doors'));
      t += w;
    });
    parts.push(slab('front', runRect(run, 0, i.length, -0.02, 0), 0, topY));
    parts.push(slab('front', runRect(run, -0.02, 0, -K.overhang, K.depth), 0, topY), slab('front', runRect(run, i.length, i.length + 0.02, -K.overhang, K.depth), 0, topY));
    parts.push(slab('worktop', runRect(run, -0.03, i.length + 0.03, -K.overhang, K.depth + 0.02), topY, surface));
    const stools = Math.max(1, Math.floor(i.length / 0.6));
    for (let s = 0; s < stools; s++) {
      const x = i.x - i.length / 2 + (i.length * (s + 0.5)) / stools;
      const z = back + K.overhang + 0.12;
      parts.push(cylinder('stool-metal', [x, 0.01, z], [0.36, 0.02, 0.36]), cylinder('stool-metal', [x, 0.33, z], [0.05, 0.64, 0.05]));
      parts.push(cylinder('stool-metal', [x, 0.25, z], [0.3, 0.015, 0.3]), cylinder('stool-seat', [x, 0.67, z], [0.36, 0.05, 0.36]));
    }
  }
  const peninsula = L.runs.find((run) => run.id === 'peninsula');
  if (peninsula && peninsula.length >= 0.6) {
    const stools = Math.max(1, Math.floor(peninsula.length / 0.6));
    for (let s = 0; s < stools; s++) {
      const [x, z] = runPoint(peninsula, (peninsula.length * (s + 0.5)) / stools, -K.overhang - 0.12);
      parts.push(cylinder('stool-metal', [x, 0.01, z], [0.36, 0.02, 0.36]), cylinder('stool-metal', [x, 0.33, z], [0.05, 0.64, 0.05]));
      parts.push(cylinder('stool-metal', [x, 0.25, z], [0.3, 0.015, 0.3]), cylinder('stool-seat', [x, 0.67, z], [0.36, 0.05, 0.36]));
    }
  }

  /* Sink, hob, hood, a plant. */
  const fixturePoint = (fixture: { run: string; at: number }, d: number): { x: number; z: number; alongX: boolean; towards: readonly [number, number] } => {
    if (fixture.run === 'island' && L.island) {
      const i = L.island;
      return { x: i.x - i.length / 2 + fixture.at, z: i.z - 0.05, alongX: true, towards: [0, -1] };
    }
    const run = L.runs.find((r) => r.id === fixture.run) as KitchenRun;
    const [x, z] = runPoint(run, fixture.at, d);
    return { x, z, alongX: run.dir[0] !== 0, towards: run.normal };
  };
  const sink = fixturePoint(L.sink, 0.32);
  parts.push(...sinkAt(sink.x, sink.z, sink.alongX, sink.towards, surface));
  if (hob) {
    const h = fixturePoint(hob, 0.3);
    const width = p.appliances === 'premium' ? 0.9 : 0.6;
    parts.push(...hobAt(h.x, h.z, h.alongX, width, surface));
    if (hob.run !== 'island') {
      const run = L.runs.find((r) => r.id === hob.run) as KitchenRun;
      const covered = run.wallCabinets.length > 0 && hob.at > run.wallStart && hob.at < run.wallStart + run.wallCabinets.reduce((a, b) => a + b, 0);
      const mat = p.appliances === 'essential' ? 'appliance-white' : 'sink-steel';
      if (covered) {
        parts.push(slab(mat, runRect(run, hob.at - 0.3, hob.at + 0.3, 0, 0.32), K.wallUnitY - 0.04, K.wallUnitY));
      } else {
        parts.push(slab(mat, runRect(run, hob.at - width / 2 - 0.1, hob.at + width / 2 + 0.1, 0, 0.5), 1.6, 1.68));
        parts.push(slab(mat, runRect(run, hob.at - 0.15, hob.at + 0.15, 0, 0.26), 1.68, K.wallHeight));
      }
    }
  }
  if (runA.length >= 1.8) {
    const [px, pz] = runPoint(runA, Math.max(0.25, runA.length - 0.25), 0.22);
    parts.push(cylinder('plant-pot', [px, surface + 0.09, pz], [0.16, 0.18, 0.16]));
    parts.push(boxFrom('plant-leaf', [px - 0.11, surface + 0.18, pz - 0.11], [0.22, 0.2, 0.22]));
  }

  const frontColor = p.frontColor;
  const materials: Record<string, MaterialSpec> = {
    ...pick(['window-frame', 'glass']),
    ...KITCHEN_MATERIALS,
    'kitchen-floor': { kind: 'solid', color: p.newFloor ? '#dcd7cf' : '#bea485', roughness: p.newFloor ? 0.5 : 0.75, receiveShadow: true },
    'floor-joint': { kind: 'solid', color: p.newFloor ? '#b9b2a6' : '#9f8768', roughness: 0.9, receiveShadow: true },
    front: { kind: 'solid', color: frontColor, roughness: FRONT_ROUGHNESS[p.fronts], metalness: 0, castShadow: true, receiveShadow: true, ...(p.fronts === 'solid-wood' ? { surface: 'wood' as const } : {}) },
    carcass: { kind: 'solid', color: shade(frontColor, 0.78), roughness: 0.7, castShadow: true, receiveShadow: true },
    worktop: { kind: 'solid', color: wt.color, roughness: wt.roughness, castShadow: true, receiveShadow: true, ...(p.worktop === 'wood' ? { surface: 'wood' as const } : {}) },
    splashback: { kind: 'solid', color: shade(wt.color, 1.08), roughness: Math.max(0.15, wt.roughness - 0.1), receiveShadow: true },
  };
  const left = L.walls.left > 0 ? -WALL_T : 0;
  const columnsFront = L.runs.some((run) => run.columns > 0 && run.dir[1] !== 0 && run.start[0] > 0);
  const sideWalls = p.layout === 'u-shape' || p.layout === 'galley' || p.layout === 'straight';
  return {
    parts: p.handles ? parts : parts.filter((x) => x.mat !== 'bar-handle' || x.tag !== undefined),
    polys: [],
    materials,
    focus: { min: [left, 0, -WALL_T], max: [W + (L.walls.right > 0 ? WALL_T : 0), K.wallHeight, D] },
    bounds: { min: [left - 0.5, -0.05, -0.6], max: [W + 0.6, K.wallHeight + 0.1, D + 1] },
    ground: { color: SITE_COLORS.slab, y: -0.06 },
    timeOfDay: p.timeOfDay,
    view: { azimuth: sideWalls ? (columnsFront ? -8 : 8) : 26, polar: 57 },
  };
}
