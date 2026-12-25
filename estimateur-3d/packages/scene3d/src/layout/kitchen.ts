/**
 * Pure layout of the `kitchen` scene. The cabinets follow the rules of the estimate (core
 * `kitchenPlan`): wall runs with the corners deducted, as many 60 cm units as possible then one
 * adjusting unit, columns at the end of the last wall run, partial wall units over half a run.
 * Room: back wall at z = 0, left wall at x = 0, floor towards +X and +Z, open at the front.
 */
import type { ResolvedKitchen } from '../params';

export const KITCHEN = {
  depth: 0.6,
  plinth: 0.14,
  carcass: 0.72,
  /** Bottom and height of the wall units. */
  wallUnitY: 1.45,
  wallUnitHeight: 0.72,
  wallUnitDepth: 0.35,
  column: 0.6,
  wallHeight: 2.5,
  /** Passage between two facing runs, and between a run and the island. */
  aisle: 1.2,
  islandGap: 1.1,
  islandDepth: 0.9,
  /** Worktop overhang of an island or a peninsula (seating side). */
  overhang: 0.3,
} as const;

/** Standard unit widths, in cm (same list as the estimate). */
export const CABINET_WIDTHS = [30, 40, 45, 50, 60, 80, 90, 100, 120] as const;

/** Same rule as the estimate: 60 cm units, then one adjusting unit; returns widths in metres. */
export function fillCabinets(length: number): number[] {
  const total = Math.floor(Math.round(length * 1000) / 10 + 1e-6);
  if (total < 30) return [];
  const count60 = Math.floor(total / 60);
  const rest = total - count60 * 60;
  const widths: number[] = Array.from({ length: count60 }, () => 60);
  const largestUpTo = (max: number): number | undefined => [...CABINET_WIDTHS].reverse().find((width) => width <= max);
  if (rest >= 30) {
    widths.push(largestUpTo(rest) as number);
  } else if (rest > 0 && count60 > 0) {
    const wider = largestUpTo(60 + rest);
    if (wider !== undefined && wider > 60) widths[widths.length - 1] = wider;
  }
  return widths.map((width) => width / 100);
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export type RunId = 'A' | 'B' | 'C' | 'peninsula';

export interface KitchenRun {
  id: RunId;
  /** Point of the wall line where the run starts, and its direction along the wall (unit, axis-aligned). */
  start: readonly [number, number];
  dir: readonly [number, number];
  /** Direction the fronts face (into the room). */
  normal: readonly [number, number];
  /** Length of base units (columns excluded). */
  length: number;
  cabinets: number[];
  /** Wall units: offset of their first unit along the run, and their widths. */
  wallStart: number;
  wallCabinets: number[];
  columns: number;
  hasWall: boolean;
}

export interface KitchenFixture {
  run: RunId | 'island';
  /** Distance of the centre along the run (or the island). */
  at: number;
}

export interface KitchenLayout {
  runs: KitchenRun[];
  island: { x: number; z: number; length: number; cabinets: number[] } | null;
  /** Floor of the room. */
  width: number;
  depth: number;
  /** Walls drawn: back (along X at z = 0), left (along Z at x = 0), right (along Z at x = width). */
  walls: { back: number; left: number; right: number };
  sink: KitchenFixture;
  hob: KitchenFixture | null;
  /** Window in the back wall: centre and width, or null. */
  window: { x: number; width: number } | null;
  columns: number;
  columnsDropped: number;
  cabinetCount: number;
}

/** Axis-aligned box of a run between distances t0–t1 along it and depths d0–d1 from its wall line. */
export function runRect(run: KitchenRun, t0: number, t1: number, d0: number, d1: number): { x0: number; x1: number; z0: number; z1: number } {
  const ax = run.start[0] + run.dir[0] * t0 + run.normal[0] * d0;
  const az = run.start[1] + run.dir[1] * t0 + run.normal[1] * d0;
  const bx = run.start[0] + run.dir[0] * t1 + run.normal[0] * d1;
  const bz = run.start[1] + run.dir[1] * t1 + run.normal[1] * d1;
  return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
}

/** Point of a run at distance `t` along it and `d` from its wall line. */
export function runPoint(run: KitchenRun, t: number, d: number): [number, number] {
  return [run.start[0] + run.dir[0] * t + run.normal[0] * d, run.start[1] + run.dir[1] * t + run.normal[1] * d];
}

/** Island added to a straight, L or U kitchen: between the runs when they leave the passage, in front of them otherwise. */
function addedIsland(layout: ResolvedKitchen['layout'], back: number, side: number, max: number): KitchenLayout['island'] {
  const d = KITCHEN.depth;
  if (layout === 'galley' || layout === 'peninsula') return null;
  const gap = KITCHEN.islandGap;
  const left = layout === 'straight' ? 0 : d + gap;
  const right = layout === 'u-shape' ? back - d - gap : back;
  const free = right - left;
  const inside = layout === 'straight' || free >= 1.2;
  const length = round2(Math.min(max, Math.max(1.2, inside ? (layout === 'straight' ? back * 0.6 : free) : back * 0.6)));
  const x = !inside || layout !== 'l-shape' ? back / 2 : left + length / 2;
  const z = (inside ? d : Math.max(side, d)) + gap + KITCHEN.islandDepth / 2;
  return { x, z, length, cabinets: fillCabinets(length) };
}

export function kitchenLayout(p: ResolvedKitchen): KitchenLayout {
  const d = KITCHEN.depth;
  const { wallA: A, wallB: B, wallC: C } = p;
  type Raw = { id: RunId; length: number; hasWall: boolean };
  // Lengths of the estimate, corners deducted.
  const raw: Raw[] = [{ id: 'A', length: A, hasWall: true }];
  if (p.layout === 'l-shape') raw.push({ id: 'B', length: B - d, hasWall: true });
  if (p.layout === 'u-shape') raw.push({ id: 'B', length: B - d, hasWall: true }, { id: 'C', length: C - d, hasWall: true });
  if (p.layout === 'galley') raw.push({ id: 'B', length: B, hasWall: true });
  if (p.layout === 'peninsula') raw.push({ id: 'peninsula', length: B - d, hasWall: false });
  const columnRun = [...raw].reverse().find((run) => run.hasWall) as Raw;
  const fit = Math.max(0, Math.floor((columnRun.length - 0.6 + 1e-6) / KITCHEN.column));
  const columns = Math.min(p.columns, fit);

  // Room and run geometry per layout.
  let width = A;
  let depth = 3;
  const walls = { back: 0, left: 0, right: 0 };
  const geometry: Record<RunId, { start: [number, number]; dir: [number, number]; normal: [number, number] }> = {
    A: { start: [0, 0], dir: [1, 0], normal: [0, 1] },
    B: { start: [0, d], dir: [0, 1], normal: [1, 0] },
    C: { start: [A, d], dir: [0, 1], normal: [-1, 0] },
    peninsula: { start: [A, d], dir: [0, 1], normal: [-1, 0] },
  };
  switch (p.layout) {
    case 'straight':
      depth = 2.6;
      Object.assign(walls, { back: width, left: depth, right: depth });
      break;
    case 'l-shape':
      depth = Math.max(B, 2.4) + 0.6;
      Object.assign(walls, { back: width, left: B });
      break;
    case 'u-shape':
      depth = Math.max(B, C) + 0.6;
      Object.assign(walls, { back: width, left: B, right: C });
      break;
    case 'galley': {
      // Two runs on the side walls, facing each other; the back wall closes the aisle.
      width = 2 * d + KITCHEN.aisle;
      depth = Math.max(A, B) + 0.4;
      geometry.A = { start: [0, 0], dir: [0, 1], normal: [1, 0] };
      // The second run starts at the front so that its columns end in the back corner.
      geometry.B = { start: [width, B], dir: [0, -1], normal: [-1, 0] };
      Object.assign(walls, { back: width, left: A, right: B });
      break;
    }
    case 'island':
      depth = d + KITCHEN.islandGap + KITCHEN.islandDepth + 1;
      Object.assign(walls, { back: width, left: depth });
      break;
    case 'peninsula':
      // The back run starts at the peninsula end so that its columns end in the left corner.
      width = A + 0.9;
      depth = B + 0.8;
      geometry.A = { start: [A, 0], dir: [-1, 0], normal: [0, 1] };
      Object.assign(walls, { back: width, left: depth });
      break;
  }

  const runs: KitchenRun[] = raw.map((run) => {
    const own = run === columnRun ? columns : 0;
    const length = round2(Math.max(0, run.length - own * KITCHEN.column));
    const wallLength = !run.hasWall || p.wallUnits === 'none' ? 0 : round2(p.wallUnits === 'partial' ? length / 2 : length);
    const g = geometry[run.id];
    return {
      id: run.id,
      start: g.start,
      dir: g.dir,
      normal: g.normal,
      length,
      cabinets: fillCabinets(length),
      // Partial wall units hang over the second half of the run, next to the columns.
      wallStart: p.wallUnits === 'partial' ? round2(length - wallLength) : 0,
      wallCabinets: fillCabinets(wallLength),
      columns: own,
      hasWall: run.hasWall,
    };
  });

  const island =
    p.layout === 'island'
      ? (() => {
          const length = round2(Math.min(2.4, Math.max(1.2, Math.round(A * 0.6 * 10) / 10)));
          return { x: A / 2, z: d + KITCHEN.islandGap + KITCHEN.islandDepth / 2, length, cabinets: fillCabinets(length) };
        })()
      : p.withIsland
        ? addedIsland(p.layout, A, Math.max(B, p.layout === 'u-shape' ? C : 0), p.islandMax)
        : null;
  if (island && p.layout !== 'island') depth = Math.max(depth, round2(island.z + KITCHEN.islandDepth / 2 + 1));

  const runA = runs[0] as KitchenRun;
  const second = runs.find((run) => run.id === 'B' && run.hasWall);
  const sink: KitchenFixture = island && p.island === 'sink' ? { run: 'island', at: island.length / 2 } : { run: 'A', at: round2(runA.length * 0.3) };
  let hob: KitchenFixture | null = null;
  if (p.appliances !== 'none') {
    if (island && p.island === 'hob') hob = { run: 'island', at: island.length / 2 };
    else if (second && second.length >= 1.2) hob = { run: 'B', at: round2(second.length * 0.55) };
    else hob = { run: 'A', at: round2(runA.length * (sink.run === 'A' ? 0.74 : 0.5)) };
  }
  let window: KitchenLayout['window'] = null;
  if (p.layout === 'galley') {
    window = { x: width / 2, width: 1 };
  } else if (sink.run === 'A' && runA.length >= 2.4) {
    const [sx] = runPoint(runA, sink.at, 0);
    const covered = runA.wallCabinets.length > 0 && sink.at > runA.wallStart - 0.45 && sink.at < runA.wallStart + runA.wallCabinets.reduce((a, b) => a + b, 0) + 0.45;
    if (!covered) window = { x: sx, width: 0.9 };
  }

  const cabinetCount = runs.reduce((sum, run) => sum + run.cabinets.length + run.wallCabinets.length, 0) + columns;
  return {
    runs,
    island,
    width,
    depth,
    walls,
    sink,
    hob,
    window,
    columns,
    columnsDropped: p.columns - columns,
    cabinetCount,
  };
}
