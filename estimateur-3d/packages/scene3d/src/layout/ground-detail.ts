/**
 * Pieces of the terrace and of the path that only the 3D model draws (boards, tiles, concrete bays,
 * pavers). Kept apart from `ground.ts`, which the description and the plan of the 2D fallback also
 * use, so that this code ships with the 3D chunk only.
 */
import type { ResolvedTerrace } from '../params';
import type { Board, Tile, Zone } from './ground';
import { DECK, bayCount, pathLayout, terraceZones } from './ground';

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
