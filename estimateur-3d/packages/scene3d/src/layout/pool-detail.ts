/**
 * Details of the pool scene that only the 3D model draws (deck boards and flagstones, joints, lights,
 * skimmers, arches, posts, spa headrests). Kept apart from `pool.ts`, which the description and the
 * plan of the 2D fallback also use, so that this code ships with the 3D chunk only.
 */
import type { ResolvedPool } from '../params';
import type { Basin, EnclosureModule, Pt } from './pool';
import { polygonBounds, polygonPerimeter, spans } from './pool';

/* ----------------------------------------------------------------- deck */

export interface DeckPiece {
  x0: number;
  x1: number;
  /** Centre of the row and its depth along z. */
  z: number;
  depth: number;
  tone: 0 | 1 | 2;
}

/** Joint line drawn on the deck: along x (z0 = z1) or along z (x0 = x1). */
export interface DeckJoint {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Intersection of two sorted lists of intervals. */
function intersect(a: ReadonlyArray<[number, number]>, b: ReadonlyArray<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const [a0, a1] = a[i] ?? [0, 0];
    const [b0, b1] = b[j] ?? [0, 0];
    const lo = Math.max(a0, b0);
    const hi = Math.min(a1, b1);
    if (hi > lo) out.push([lo, hi]);
    if (a1 < b1) i++;
    else j++;
  }
  return out;
}

/**
 * Boards (composite) or flagstones (stone) on the deck band, in rows parallel to the facade, with their
 * joints. A piece is laid only where the whole row depth is on the deck; along curves, the deck slab
 * below (same colour) fills the rest. Concrete is one slab: no pieces.
 */
export function deckLayout(p: ResolvedPool, b: Basin): { pieces: DeckPiece[]; joints: DeckJoint[] } {
  const material = p.spa ? 'composite' : p.deckMaterial;
  if (!b.deck || material === 'concrete') return { pieces: [], joints: [] };
  const ring = [b.deck, b.coping];
  const boards = material === 'composite';
  const pitch = boards ? 0.145 : 0.4;
  const lengths = boards ? [3.6] : [0.6, 0.4, 0.8, 0.5, 0.7];
  const { z0, z1 } = polygonBounds(b.deck);
  const rows = Math.max(1, Math.round((z1 - z0) / pitch));
  const step = (z1 - z0) / rows;
  const pieces: DeckPiece[] = [];
  const joints: DeckJoint[] = [];
  for (let row = 0; row < rows; row++) {
    const lo = z0 + row * step;
    const hi = lo + step;
    const z = lo + step / 2;
    if (row > 0) for (const [a, c] of spans(ring, 'z', lo)) joints.push({ x0: a, x1: c, z0: lo, z1: lo });
    // Cut positions on a grid shifted by row, so that the joints are staggered.
    const cuts: number[] = [];
    let x = -40 + (boards ? (row * 1.3) % 3.6 : (row * 0.37) % 0.6);
    for (let i = row; x < 40; i++) {
      cuts.push(x);
      x += lengths[i % lengths.length] ?? 0.6;
    }
    const free = intersect(intersect(spans(ring, 'z', lo + 0.002), spans(ring, 'z', z)), spans(ring, 'z', hi - 0.002));
    let k = 0;
    for (const [a, c] of free) {
      const inner = cuts.filter((cut) => cut > a + 0.05 && cut < c - 0.05);
      const edges = [a, ...inner, c];
      for (let i = 0; i + 1 < edges.length; i++) {
        pieces.push({ x0: edges[i] ?? a, x1: edges[i + 1] ?? c, z, depth: step, tone: ((row * 7 + k * 5) % 3) as 0 | 1 | 2 });
        k++;
      }
      for (const cut of inner) joints.push({ x0: cut, x1: cut, z0: lo, z1: hi });
    }
  }
  return { pieces, joints };
}

export interface Joint {
  x: number;
  z: number;
  /** Direction across the coping (unit normal of the outline). */
  nx: number;
  nz: number;
}

/** Joints between the coping stones, about every 50 cm along the middle of the coping. */
export function copingJoints(b: Basin): Joint[] {
  const middle = b.middle;
  const joints: Joint[] = [];
  const total = polygonPerimeter(middle);
  const count = Math.max(4, Math.round(total / 0.5));
  const spacing = total / count;
  let walked = 0;
  let next = spacing / 2;
  middle.forEach((p, i) => {
    const q = middle[(i + 1) % middle.length] ?? p;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 1e-9) return;
    while (next <= walked + len) {
      const f = (next - walked) / len;
      // Outlines run counter-clockwise: the outward normal is on the right of the edge.
      joints.push({ x: p[0] + (q[0] - p[0]) * f, z: p[1] + (q[1] - p[1]) * f, nx: (q[1] - p[1]) / len, nz: -(q[0] - p[0]) / len });
      next += spacing;
    }
    walked += len;
  });
  return joints;
}

/** Wall of the basin on the house side (smallest z) at plan position x. */
export function backWallZ(b: Basin, x: number): number {
  const hit = spans([b.water], 'x', x)[0];
  return hit ? hit[0] : b.cz - b.hz;
}

/** Points of an arch (half-ellipse) across z, from one rail to the other. */
export function archPoints(module: EnclosureModule, cz: number, base: number, segmentsCount = 10): Pt[] {
  return Array.from({ length: segmentsCount + 1 }, (_, i): Pt => {
    const a = (Math.PI * i) / segmentsCount;
    return [cz + module.half * Math.cos(a), base + module.height * Math.sin(a)];
  });
}

/** Posts along a straight run, at most `spacing` apart, ends included. */
export function postsAlong(a: number, c: number, spacing: number): number[] {
  const count = Math.max(1, Math.ceil(Math.abs(c - a) / spacing));
  return Array.from({ length: count + 1 }, (_, i) => a + ((c - a) * i) / count);
}

/** Underwater lights on the back wall: one, or two for pools of 7 m and more. */
export function poolLights(p: ResolvedPool, b: Basin): Pt[] {
  if (p.spa || !p.lights) return [];
  const xs = p.length >= 7 ? [b.cx - b.hx / 2, b.cx + b.hx / 2] : [b.cx];
  return xs.map((x): Pt => [x, backWallZ(b, x)]);
}

/** Skimmers on the back wall, towards the plant room. */
export function skimmers(p: ResolvedPool, b: Basin): Pt[] {
  if (p.spa) return [];
  const xs = p.length >= 7 ? [b.cx + 0.3 * 2 * b.hx - 2.4, b.cx + 0.3 * 2 * b.hx] : [b.cx + 0.25 * b.hx];
  return xs.map((x): Pt => [x, backWallZ(b, x)]);
}

export interface Seat {
  x: number;
  z: number;
  /** The headrest lies along x (back and front sides) or along z. */
  alongX: boolean;
  /** Unit vector from the rim towards the inside of the tub. */
  inward: Pt;
}

/** Headrests on the inner rim of a square tub, spread over its sides. */
export function spaSeats(seats: number, cx: number, cz: number, half: number): Seat[] {
  const perSide = [0, 0, 0, 0];
  for (let i = 0; i < seats; i++) {
    const side = [0, 2, 3, 1][i % 4] ?? 0;
    perSide[side] = (perSide[side] ?? 0) + 1;
  }
  const out: Seat[] = [];
  perSide.forEach((count, side) => {
    for (let j = 0; j < count; j++) {
      const t = -half + (2 * half * (j + 0.5)) / count;
      if (side === 0) out.push({ x: cx + t, z: cz - half, alongX: true, inward: [0, 1] });
      else if (side === 1) out.push({ x: cx + half, z: cz + t, alongX: false, inward: [-1, 0] });
      else if (side === 2) out.push({ x: cx - t, z: cz + half, alongX: true, inward: [0, -1] });
      else out.push({ x: cx - half, z: cz - t, alongX: false, inward: [1, 0] });
    }
  });
  return out;
}
