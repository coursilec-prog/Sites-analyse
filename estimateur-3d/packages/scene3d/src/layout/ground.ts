/**
 * Pure layout rules of the `ground` family (terrace, lawn, garden path).
 * Footprint convention: x ∈ [-length/2, length/2], z ∈ [0, width]; the facade is the
 * plane z = 0. An L-shaped terrace leaves out its front right quarter
 * (x > 0, z > width / 2).
 */
import type { ResolvedTerrace } from '../params';
import { MAX_DRAWN_LAWN_AREA } from '../params';
import type { TerraceMaterial } from '../types';

export const DECK = {
  /** Deck top of a ground-level terrace without steps, and rise of its steps. */
  groundTop: 0.15,
  groundMaxTop: 0.6,
  /** Deck top of a raised terrace: at least this, more when more steps are asked for. */
  raisedMinTop: 0.75,
  raisedMaxTop: 1.9,
  raisedRise: 0.17,
  tread: 0.3,
  stairWidth: 1.2,
  boardWidth: 0.145,
  boardGap: 0.008,
  boardThickness: 0.028,
  boardLength: 3.6,
  /** Butt joint between two boards of a row. */
  buttGap: 0.005,
  tile: 0.6,
  joint: 0.01,
  tileThickness: 0.02,
  railingHeight: 1.0,
  railingPostSpacing: 1.3,
  /** Raised deck: spacing of the posts and height of the joists. */
  postSpacing: 1.6,
  joistHeight: 0.15,
} as const;

export function isDecking(material: TerraceMaterial): boolean {
  return material === 'pine' || material === 'exotic' || material === 'composite';
}

/**
 * Height of the deck surface above the garden (J): a ground-level terrace rises with its
 * steps up to 60 cm; a raised one stands at least 75 cm high, higher when more steps are asked.
 */
export function deckTop(p: Pick<ResolvedTerrace, 'raised' | 'steps'>): number {
  if (p.raised) return Math.min(DECK.raisedMaxTop, Math.max(DECK.raisedMinTop, DECK.raisedRise * (p.steps + 1)));
  return Math.min(DECK.groundMaxTop, Math.max(DECK.groundTop, DECK.groundTop * (p.steps + 1)));
}

export interface Zone {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** The terrace as one rectangle, or two for the L shape (full-depth left part first). */
export function terraceZones(p: Pick<ResolvedTerrace, 'length' | 'width' | 'shape'>): Zone[] {
  const L = p.length;
  const W = p.width;
  if (p.shape === 'l-shape') {
    return [
      { x0: -L / 2, x1: 0, z0: 0, z1: W },
      { x0: 0, x1: L / 2, z0: 0, z1: W / 2 },
    ];
  }
  return [{ x0: -L / 2, x1: L / 2, z0: 0, z1: W }];
}

export function terraceArea(p: Pick<ResolvedTerrace, 'length' | 'width' | 'shape'>): number {
  return terraceZones(p).reduce((sum, z) => sum + (z.x1 - z.x0) * (z.z1 - z.z0), 0);
}

export type Point = readonly [number, number];
export interface Segment {
  a: Point;
  b: Point;
}

/** Free edges (not against the facade), from the facade on the left round to the facade on the right. */
export function freeEdges(p: Pick<ResolvedTerrace, 'length' | 'width' | 'shape'>): Segment[] {
  const L = p.length;
  const W = p.width;
  if (p.shape === 'l-shape') {
    return [
      { a: [-L / 2, 0], b: [-L / 2, W] },
      { a: [-L / 2, W], b: [0, W] },
      { a: [0, W], b: [0, W / 2] },
      { a: [0, W / 2], b: [L / 2, W / 2] },
      { a: [L / 2, W / 2], b: [L / 2, 0] },
    ];
  }
  return [
    { a: [-L / 2, 0], b: [-L / 2, W] },
    { a: [-L / 2, W], b: [L / 2, W] },
    { a: [L / 2, W], b: [L / 2, 0] },
  ];
}

const segmentLength = (s: Segment): number => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);

export function perimeterLength(segments: readonly Segment[]): number {
  return segments.reduce((sum, s) => sum + segmentLength(s), 0);
}

/** Point at distance `d` along a segment, moved `inset` towards the inside of the terrace. */
function along(s: Segment, d: number, inset = 0): Point {
  const length = segmentLength(s) || 1;
  const dx = (s.b[0] - s.a[0]) / length;
  const dz = (s.b[1] - s.a[1]) / length;
  // Every free edge is oriented so that the terrace lies towards (dz, -dx).
  return [s.a[0] + dx * d + dz * inset, s.a[1] + dz * d - dx * inset];
}

export interface Stairs {
  /** Centre of the flight along x, its width and the edge it starts from. */
  x: number;
  width: number;
  z: number;
  count: number;
  rise: number;
  tread: number;
}

/** Flight of steps down to the garden, centred on the front edge of the full-depth part. */
export function stairsLayout(p: ResolvedTerrace): Stairs | null {
  if (!p.terrace || p.steps <= 0) return null;
  const front = p.shape === 'l-shape' ? p.length / 2 : p.length;
  const x = p.shape === 'l-shape' ? -p.length / 4 : 0;
  const width = Math.max(0.4, Math.min(DECK.stairWidth, front - 0.3));
  return { x, width, z: p.width, count: p.steps, rise: deckTop(p) / (p.steps + 1), tread: DECK.tread };
}

/** Rows of decking boards, parallel to the facade, with staggered butt joints. */
export interface Board {
  x0: number;
  x1: number;
  z: number;
  /** Board width across the row (the gap is left out). */
  w: number;
  /** 0, 1 or 2: shade of the board. */
  tone: number;
}

/** Deterministic hash of two integers into [0, 1). */
function hash(a: number, b: number): number {
  let h = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/** Pieces of a rectangle that fall on the terrace (a piece crossing the inner corner of an L is split). */
function onTerrace(zones: readonly Zone[], x0: number, x1: number, z0: number, z1: number): Zone[] {
  const pieces: Zone[] = [];
  for (const zone of zones) {
    const a = Math.max(x0, zone.x0);
    const b = Math.min(x1, zone.x1);
    const c = Math.max(z0, zone.z0);
    const d = Math.min(z1, zone.z1);
    if (b - a > 1e-6 && d - c > 1e-6) pieces.push({ x0: a, x1: b, z0: c, z1: d });
  }
  return pieces;
}

/**
 * Decking boards parallel to the facade, with butt joints staggered by a third of a board
 * from one row to the next. The rows run over the whole depth; on an L the notch line falls
 * between two rows.
 */
export function boardLayout(p: ResolvedTerrace): Board[] {
  const boards: Board[] = [];
  const zones = terraceZones(p);
  const L = p.length;
  const pitch = DECK.boardWidth + DECK.boardGap;
  const rows = p.shape === 'l-shape' ? 2 * Math.max(1, Math.round(p.width / 2 / pitch)) : Math.max(1, Math.round(p.width / pitch));
  const actual = p.width / rows;
  for (let row = 0; row < rows; row++) {
    const z = (row + 0.5) * actual;
    const offset = ((row % 3) * DECK.boardLength) / 3;
    const cuts = [-L / 2];
    for (let x = -L / 2 + offset; x < L / 2 - 0.25; x += DECK.boardLength) if (x > -L / 2 + 0.25) cuts.push(x);
    cuts.push(L / 2);
    for (let j = 0; j + 1 < cuts.length; j++) {
      const a = (cuts[j] ?? 0) + (j === 0 ? 0 : DECK.buttGap / 2);
      const b = (cuts[j + 1] ?? 0) - (j + 2 === cuts.length ? 0 : DECK.buttGap / 2);
      const tone = Math.floor(hash(row, j) * 3);
      for (const piece of onTerrace(zones, a, b, z - 0.001, z + 0.001)) {
        if (piece.x1 - piece.x0 > 0.05) boards.push({ x0: piece.x0, x1: piece.x1, z, w: actual - DECK.boardGap, tone });
      }
    }
  }
  return boards;
}

export interface Tile {
  x: number;
  z: number;
  sx: number;
  sz: number;
  tone: number;
}

/**
 * Porcelain tiles on a 60 × 60 cm grid from the left corner against the facade, or natural
 * stone in rows of 40 and 32 cm with lengths of 35 to 80 cm. Tiles are cut at the edges.
 */
export function tileLayout(p: ResolvedTerrace): Tile[] {
  const tiles: Tile[] = [];
  const zones = terraceZones(p);
  const j = DECK.joint;
  const stone = p.material === 'stone';
  const L = p.length;
  for (let row = 0, z = 0; z < p.width - 1e-6; row++) {
    const z1 = Math.min(p.width, z + (stone ? (row % 2 === 0 ? 0.4 : 0.32) : DECK.tile));
    for (let k = 0, x = -L / 2; x < L / 2 - 1e-6; k++) {
      const x1 = Math.min(L / 2, x + (stone ? 0.35 + hash(row, k) * 0.45 : DECK.tile));
      const tone = Math.floor(hash(k, row + 101) * 3);
      for (const piece of onTerrace(zones, x, x1, z, z1)) {
        const sx = piece.x1 - piece.x0 - j;
        const sz = piece.z1 - piece.z0 - j;
        if (sx > 0.01 && sz > 0.01) tiles.push({ x: (piece.x0 + piece.x1) / 2, z: (piece.z0 + piece.z1) / 2, sx, sz, tone });
      }
      x = x1;
    }
    z = z1;
  }
  return tiles;
}

/** Number of concrete bays across a zone: saw cuts every 2.5 m or so. */
const bayCount = (size: number): number => Math.max(1, Math.round(size / 2.5));

/** Bays of a concrete slab between its saw cuts. */
export function concreteBays(p: ResolvedTerrace): Zone[] {
  const bays: Zone[] = [];
  for (const zone of terraceZones(p)) {
    const nx = bayCount(zone.x1 - zone.x0);
    const nz = bayCount(zone.z1 - zone.z0);
    const w = (zone.x1 - zone.x0) / nx;
    const d = (zone.z1 - zone.z0) / nz;
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) bays.push({ x0: zone.x0 + i * w, x1: zone.x0 + (i + 1) * w, z0: zone.z0 + k * d, z1: zone.z0 + (k + 1) * d });
    }
  }
  return bays;
}

/** Saw cuts of a concrete slab, every 2.5 m or so in both directions, and at the inner corner of an L. */
export function concreteJoints(p: ResolvedTerrace): Segment[] {
  const joints: Segment[] = p.shape === 'l-shape' ? [{ a: [0, 0], b: [0, p.width / 2] }] : [];
  for (const zone of terraceZones(p)) {
    const w = zone.x1 - zone.x0;
    const d = zone.z1 - zone.z0;
    const nx = bayCount(w);
    const nz = bayCount(d);
    for (let i = 1; i < nx; i++) {
      const x = zone.x0 + (w * i) / nx;
      joints.push({ a: [x, zone.z0], b: [x, zone.z1] });
    }
    for (let i = 1; i < nz; i++) {
      const z = zone.z0 + (d * i) / nz;
      joints.push({ a: [zone.x0, z], b: [zone.x1, z] });
    }
  }
  return joints;
}

const sign = (v: number): number => (Math.abs(v) < 1e-9 ? 0 : Math.sign(v));

/** True when the chain of free edges turns round the terrace between `u` and `v` (outer corner). */
export function convexCorner(u: Segment, v: Segment): boolean {
  const ux = sign(u.b[0] - u.a[0]);
  const uz = sign(u.b[1] - u.a[1]);
  const vx = sign(v.b[0] - v.a[0]);
  const vz = sign(v.b[1] - v.a[1]);
  return ux * vz - uz * vx < 0;
}

export interface Railing {
  runs: Segment[];
  posts: Point[];
  /** Length of edge covered: capped by the free edges, less the opening of the stairs. */
  drawn: number;
}

/**
 * Railing along the free edges, from the facade on the left, leaving the stairs open.
 * Posts at both ends of every run and at most `railingPostSpacing` apart; runs meet
 * exactly at the corners, set back a few centimetres from the edge.
 */
export function railingLayout(p: ResolvedTerrace): Railing {
  if (!p.terrace || p.railing <= 0) return { runs: [], posts: [], drawn: 0 };
  const inset = 0.035;
  const stairs = stairsLayout(p);
  const chain = freeEdges(p);
  /** Pieces of edge, as distances along it, with the shift of each end at a corner. */
  const pieces: Array<{ edge: Segment; from: number; to: number; shiftFrom: number; shiftTo: number }> = [];
  chain.forEach((edge, i) => {
    const before = chain[i - 1];
    const after = chain[i + 1];
    const shiftFrom = before ? (convexCorner(before, edge) ? inset : -inset) : 0;
    const shiftTo = after ? (convexCorner(edge, after) ? inset : -inset) : 0;
    const length = segmentLength(edge);
    const front = stairs && Math.abs(edge.a[1] - stairs.z) < 1e-9 && Math.abs(edge.b[1] - stairs.z) < 1e-9;
    if (!front) {
      pieces.push({ edge, from: 0, to: length, shiftFrom, shiftTo });
      return;
    }
    const dir = sign(edge.b[0] - edge.a[0]);
    const g0 = (stairs.x - stairs.width / 2 - edge.a[0]) * dir;
    const g1 = (stairs.x + stairs.width / 2 - edge.a[0]) * dir;
    const lo = Math.max(0, Math.min(g0, g1));
    const hi = Math.min(length, Math.max(g0, g1));
    if (hi <= lo) {
      pieces.push({ edge, from: 0, to: length, shiftFrom, shiftTo });
      return;
    }
    if (lo > 0.05) pieces.push({ edge, from: 0, to: lo, shiftFrom, shiftTo: 0 });
    if (length - hi > 0.05) pieces.push({ edge, from: hi, to: length, shiftFrom: 0, shiftTo });
  });
  const runs: Segment[] = [];
  const posts: Point[] = [];
  let left = p.railing;
  let drawn = 0;
  for (const piece of pieces) {
    if (left <= 0.05) break;
    const take = Math.min(piece.to - piece.from, left);
    left -= take;
    drawn += take;
    const a = piece.from + piece.shiftFrom;
    const b = piece.from + take - (take >= piece.to - piece.from - 1e-9 ? piece.shiftTo : 0);
    runs.push({ a: along(piece.edge, a, inset), b: along(piece.edge, b, inset) });
    const count = Math.max(1, Math.ceil((b - a) / DECK.railingPostSpacing - 1e-9));
    for (let i = 0; i <= count; i++) posts.push(along(piece.edge, a + ((b - a) * i) / count, inset));
  }
  return { runs, posts, drawn };
}

/** Recessed light points spread evenly along the free edges, 15 cm inside (none under the planter). */
export function lightSpots(p: ResolvedTerrace): Point[] {
  if (!p.terrace || p.lights <= 0) return [];
  const edges = freeEdges(p);
  const total = perimeterLength(edges);
  const planter = planterLayout(p);
  const spots: Point[] = [];
  for (let i = 0; i < p.lights; i++) {
    let d = ((i + 0.5) * total) / p.lights;
    for (const edge of edges) {
      const length = segmentLength(edge);
      if (d <= length + 1e-9) {
        const [x, z] = along(edge, Math.min(d, length), Math.min(0.15, p.width / 4));
        const hidden = planter && x > planter.x0 - 0.1 && x < planter.x1 + 0.1 && z < planter.z1 + 0.1;
        if (!hidden) spots.push([x, z]);
        break;
      }
      d -= length;
    }
  }
  return spots;
}

/** Planter box against the facade, at the right end of the terrace; null when it does not fit. */
export function planterLayout(p: ResolvedTerrace): Zone | null {
  if (!p.terrace || !p.planter) return null;
  const zones = terraceZones(p);
  const right = zones[zones.length - 1];
  if (!right) return null;
  const width = Math.min(1.2, (right.x1 - right.x0) - 0.2);
  const depth = 0.45;
  if (width < 0.5 || right.z1 - right.z0 < depth + 0.1) return null;
  return { x0: right.x1 - 0.1 - width, x1: right.x1 - 0.1, z0: 0.1, z1: 0.1 + depth };
}

/** Where the garden starts in front of the terrace (beyond the stairs). */
export function gardenStart(p: ResolvedTerrace): number {
  if (!p.terrace) return 0.6;
  const stairs = stairsLayout(p);
  return p.width + (stairs ? stairs.count * stairs.tread : 0) + 0.4;
}

export interface LawnLayout extends Zone {
  drawnArea: number;
  truncated: boolean;
}

/**
 * New lawn in front of the terrace, centred on it: at least as wide as the terrace plus 3 m,
 * wider for a large lawn so that it does not run too deep (6 to 20 m), as deep as the area needs.
 */
export function lawnLayout(p: ResolvedTerrace): LawnLayout | null {
  if (p.lawn <= 0) return null;
  const drawnArea = Math.min(p.lawn, MAX_DRAWN_LAWN_AREA);
  const width = Math.min(20, Math.max(6, (p.terrace ? p.length : 0) + 3, Math.sqrt(drawnArea) * 1.3));
  const z0 = gardenStart(p);
  return { x0: -width / 2, x1: width / 2, z0, z1: z0 + drawnArea / width, drawnArea, truncated: p.lawn > MAX_DRAWN_LAWN_AREA };
}

export interface PathLayout {
  x: number;
  z0: number;
  z1: number;
  width: number;
}

/** Straight path from the stairs (or the middle of the terrace, or the house) into the garden. */
export function pathLayout(p: ResolvedTerrace): PathLayout | null {
  if (!p.path) return null;
  const stairs = stairsLayout(p);
  const x = stairs ? stairs.x : p.terrace && p.shape === 'l-shape' ? -p.length / 4 : 0;
  const z0 = p.terrace ? gardenStart(p) - 0.4 : 0.3;
  return { x, z0, z1: z0 + p.path.drawnLength, width: p.path.width };
}

/** Pavers, flagstones or concrete bays of the path: rectangles in plan. */
export function pathPieces(p: ResolvedTerrace): Tile[] {
  const layout = pathLayout(p);
  if (!layout || !p.path) return [];
  const pieces: Tile[] = [];
  const { x, z0, z1, width } = layout;
  const material = p.path.material;
  if (material === 'gravel') {
    // Laid in one go; cut in lengths of 1.5 m at most only to keep the grain of the gravel even.
    const count = Math.max(1, Math.ceil((z1 - z0) / 1.5 - 1e-9));
    const step = (z1 - z0) / count;
    return Array.from({ length: count }, (_, i) => ({ x, z: z0 + (i + 0.5) * step, sx: width, sz: step, tone: 0 }));
  }
  // Size across the path (x), size along it (z), joint; pavers and slabs in running bond.
  const [sizeX, sizeZ, joint] = material === 'pavers' ? [0.2, 0.1, 0.008] : material === 'slabs' ? [0.6, 0.4, 0.012] : [width, 1.5, 0.012];
  const bond = material !== 'concrete';
  let row = 0;
  for (let z = z0; z < z1 - 1e-6; row++) {
    const zEnd = Math.min(z1, z + sizeZ);
    let xa = x - width / 2 - (bond && row % 2 === 1 ? sizeX / 2 : 0);
    let k = 0;
    while (xa < x + width / 2 - 1e-6) {
      const a = Math.max(xa, x - width / 2);
      const b = Math.min(xa + sizeX, x + width / 2);
      if (b - a > 0.02 && zEnd - z > 0.02) {
        pieces.push({ x: (a + b) / 2, z: (z + zEnd) / 2, sx: b - a - joint, sz: zEnd - z - joint, tone: Math.floor(hash(row, k + 7) * 3) });
      }
      xa += sizeX;
      k++;
    }
    z = zEnd;
  }
  return pieces;
}
