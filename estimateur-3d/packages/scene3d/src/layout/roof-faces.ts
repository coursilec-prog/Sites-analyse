/**
 * Pitched roofs as flat faces, shared by the `toiture` and `extension` scenes. Pure geometry.
 *
 * A face is a convex polygon drawn in its own frame: u along the eave, v up the slope from the eave,
 * w along the outward normal. It is turned by its yaw (the direction its slope looks at: 0 = +Z,
 * π/2 = +X) and placed on the middle of its eave. House frame: X along the long walls, Z towards the
 * front, origin at the centre of the footprint on the ground.
 */

export type Point2 = readonly [number, number];
export type Point3 = readonly [number, number, number];

export interface RoofFace {
  id: string;
  /** Outline in the face frame (u, v), counter-clockwise, v = 0 on the eave. */
  outline: Point2[];
  /** Middle of the eave line, origin of the face frame. */
  eave: Point3;
  yaw: number;
  /** Slope, radians. */
  pitch: number;
}

/** Wall triangle under a verge, its base a → b at the wall top; `inside` is a point (x, z) of the building. */
export interface Gable {
  a: Point3;
  b: Point3;
  apex: Point3;
  inside: readonly [number, number];
}

export type RoofShapeKind = 'gable' | 'hip' | 'shed';

export interface PitchedRoof {
  faces: RoofFace[];
  /** Ridge and hip lines, for the caps. */
  ridges: Array<[Point3, Point3]>;
  /** Eave lines, for the gutters, with the direction their face looks at. */
  eaves: Array<{ a: Point3; b: Point3; yaw: number }>;
  /** Height of the eaves (below the wall top by the overhang) and of the ridge. */
  eaveHeight: number;
  ridgeHeight: number;
}

/** Point of a face given in its frame (u, v, w), in the house frame. */
export function faceToWorld(face: Pick<RoofFace, 'eave' | 'yaw' | 'pitch'>, u: number, v: number, w: number): Point3 {
  const sp = Math.sin(face.pitch);
  const cp = Math.cos(face.pitch);
  const y = v * sp + w * cp;
  const z = -v * cp + w * sp;
  const c = Math.cos(face.yaw);
  const s = Math.sin(face.yaw);
  return [face.eave[0] + u * c + z * s, face.eave[1] + y, face.eave[2] - u * s + z * c];
}

/** Keeps the part of a convex polygon where a·u + b·v ≤ c (Sutherland–Hodgman, one edge). */
export function clipPolygon(outline: readonly Point2[], a: number, b: number, c: number): Point2[] {
  const out: Point2[] = [];
  const inside = (p: Point2): boolean => a * p[0] + b * p[1] <= c + 1e-9;
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i]!;
    const q = outline[(i + 1) % outline.length]!;
    const pIn = inside(p);
    const qIn = inside(q);
    if (pIn) out.push(p);
    if (pIn !== qIn) {
      const dp = a * p[0] + b * p[1] - c;
      const dq = a * q[0] + b * q[1] - c;
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

/** Part of a convex polygon between u0 and u1. */
export function clipBand(outline: readonly Point2[], u0: number, u1: number): Point2[] {
  return clipPolygon(clipPolygon(outline, 1, 0, u1), -1, 0, -u0);
}

/** Extent of a convex polygon along a line u = c (`axis` 0) or v = c (`axis` 1), or null. */
export function spanAt(outline: readonly Point2[], axis: 0 | 1, c: number): [number, number] | null {
  const other = axis === 0 ? 1 : 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i]!;
    const q = outline[(i + 1) % outline.length]!;
    const lo = Math.min(p[axis], q[axis]);
    const hi = Math.max(p[axis], q[axis]);
    if (c < lo - 1e-9 || c > hi + 1e-9) continue;
    if (Math.abs(q[axis] - p[axis]) < 1e-9) {
      min = Math.min(min, p[other], q[other]);
      max = Math.max(max, p[other], q[other]);
    } else {
      const t = (c - p[axis]) / (q[axis] - p[axis]);
      const value = p[other] + (q[other] - p[other]) * t;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  return max > min ? [min, max] : null;
}

export function polygonArea(outline: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i]!;
    const q = outline[(i + 1) % outline.length]!;
    sum += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(sum) / 2;
}

export function outlineBounds(outline: readonly Point2[]): { u0: number; u1: number; v1: number } {
  return {
    u0: Math.min(...outline.map((p) => p[0])),
    u1: Math.max(...outline.map((p) => p[0])),
    v1: Math.max(...outline.map((p) => p[1])),
  };
}

const rect = (u0: number, u1: number, v1: number): Point2[] => [
  [u0, 0],
  [u1, 0],
  [u1, v1],
  [u0, v1],
];

/**
 * Pitched roof over a W × D box whose walls stop at `wallTop`, centred on (cx, cz):
 * `gable` (ridge along X), `hip` (four faces) or `shed` (one face rising towards the back).
 * The faces overhang the walls by `overhang` (on the gable ends too).
 */
export function pitchedRoof(
  shape: RoofShapeKind,
  box: { cx: number; cz: number; width: number; depth: number; wallTop: number },
  pitchDeg: number,
  overhang: number,
  idPrefix = '',
): PitchedRoof {
  const { cx, cz, width: W, depth: D, wallTop: H } = box;
  const p = (pitchDeg * Math.PI) / 180;
  const tan = Math.tan(p);
  const o = overhang;
  const eaveY = H - o * tan;
  const faces: RoofFace[] = [];
  const ridges: PitchedRoof['ridges'] = [];
  const eaves: PitchedRoof['eaves'] = [];
  const face = (id: string, outline: Point2[], eave: Point3, yaw: number): void => {
    faces.push({ id: `${idPrefix}${id}`, outline, eave, yaw, pitch: p });
  };

  if (shape === 'shed') {
    const run = D + 2 * o;
    const len = run / Math.cos(p);
    face('front', rect(-W / 2 - o, W / 2 + o, len), [cx, eaveY, cz + D / 2 + o], 0);
    const top = eaveY + run * tan;
    ridges.push([
      [cx - W / 2 - o, top, cz - D / 2 - o],
      [cx + W / 2 + o, top, cz - D / 2 - o],
    ]);
    eaves.push({ a: [cx - W / 2 - o, eaveY, cz + D / 2 + o], b: [cx + W / 2 + o, eaveY, cz + D / 2 + o], yaw: 0 });
    return { faces, ridges, eaves, eaveHeight: eaveY, ridgeHeight: top };
  }

  if (shape === 'gable') {
    const run = D / 2 + o;
    const len = run / Math.cos(p);
    face('front', rect(-W / 2 - o, W / 2 + o, len), [cx, eaveY, cz + D / 2 + o], 0);
    face('back', rect(-W / 2 - o, W / 2 + o, len), [cx, eaveY, cz - D / 2 - o], Math.PI);
    const top = eaveY + run * tan;
    ridges.push([
      [cx - W / 2 - o, top, cz],
      [cx + W / 2 + o, top, cz],
    ]);
    for (const side of [1, -1]) {
      eaves.push({ a: [cx - W / 2 - o, eaveY, cz + side * (D / 2 + o)], b: [cx + W / 2 + o, eaveY, cz + side * (D / 2 + o)], yaw: side > 0 ? 0 : Math.PI });
    }
    return { faces, ridges, eaves, eaveHeight: eaveY, ridgeHeight: top };
  }

  // Hip: four faces at the same pitch; the ridge shortens by the depth.
  const w = W + 2 * o;
  const d = D + 2 * o;
  const run = Math.min(d, w) / 2;
  const len = run / Math.cos(p);
  const top = eaveY + run * tan;
  const ridgeHalf = Math.max(0, w / 2 - run);
  face('front', [[-w / 2, 0], [w / 2, 0], [ridgeHalf, len], [-ridgeHalf, len]], [cx, eaveY, cz + d / 2], 0);
  face('back', [[-w / 2, 0], [w / 2, 0], [ridgeHalf, len], [-ridgeHalf, len]], [cx, eaveY, cz - d / 2], Math.PI);
  const endHalf = Math.max(0, d / 2 - run);
  face('right', [[-d / 2, 0], [d / 2, 0], [endHalf, len], [-endHalf, len]], [cx + w / 2, eaveY, cz], Math.PI / 2);
  face('left', [[-d / 2, 0], [d / 2, 0], [endHalf, len], [-endHalf, len]], [cx - w / 2, eaveY, cz], -Math.PI / 2);
  const r0: Point3 = [cx - ridgeHalf, top, cz];
  const r1: Point3 = [cx + ridgeHalf, top, cz];
  if (ridgeHalf > 0.01) ridges.push([r0, r1]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) ridges.push([[cx + (sx * w) / 2, eaveY, cz + (sz * d) / 2], sx < 0 ? r0 : r1]);
  }
  eaves.push(
    { a: [cx - w / 2, eaveY, cz + d / 2], b: [cx + w / 2, eaveY, cz + d / 2], yaw: 0 },
    { a: [cx - w / 2, eaveY, cz - d / 2], b: [cx + w / 2, eaveY, cz - d / 2], yaw: Math.PI },
    { a: [cx + w / 2, eaveY, cz - d / 2], b: [cx + w / 2, eaveY, cz + d / 2], yaw: Math.PI / 2 },
    { a: [cx - w / 2, eaveY, cz - d / 2], b: [cx - w / 2, eaveY, cz + d / 2], yaw: -Math.PI / 2 },
  );
  return { faces, ridges, eaves, eaveHeight: eaveY, ridgeHeight: top };
}

/** Turns a roof by `yaw` about the origin, then moves it by (dx, dz). */
export function turnRoof(roof: PitchedRoof, yaw: number, dx: number, dz: number): PitchedRoof {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const at = (p: Point3): Point3 => [p[0] * c + p[2] * s + dx, p[1], -p[0] * s + p[2] * c + dz];
  return {
    faces: roof.faces.map((face) => ({ ...face, eave: at(face.eave), yaw: face.yaw + yaw })),
    ridges: roof.ridges.map(([a, b]) => [at(a), at(b)]),
    eaves: roof.eaves.map((eave) => ({ a: at(eave.a), b: at(eave.b), yaw: eave.yaw + yaw })),
    eaveHeight: roof.eaveHeight,
    ridgeHeight: roof.ridgeHeight,
  };
}
