/**
 * Parts of pitched roofs (`layout/roof-faces.ts`), shared by the `toiture` and `extension` models:
 * a face as an extruded polygon, boxes lying on a face, boxes and cylinders along a segment,
 * covering courses, caps, gable triangles, gutters and downpipes. Pure; material ids are given.
 */
import type { Point2, Point3, RoofFace } from '../layout/roof-faces';
import { clipBand, faceToWorld, outlineBounds, spanAt } from '../layout/roof-faces';
import type { Part, PolyPart, Vec3 } from './parts';
import { box, cylinder } from './parts';

const r3 = (value: number): string => value.toFixed(3);
const outlineKey = (outline: readonly Point2[]): string => outline.map(([u, v]) => `${r3(u)},${r3(v)}`).join(';');

/** The face as a slab from `w0` (below the face plane when negative) to `w0 + thickness`. */
export function facePoly(face: RoofFace, mat: string, w0: number, thickness: number, holes: Point2[][] = []): PolyPart {
  const key = `face-${outlineKey(face.outline)}|${holes.map(outlineKey).join('|')}|${r3(thickness)}`;
  const poly: PolyPart = {
    key,
    mat,
    outline: face.outline,
    thickness,
    p: faceToWorld(face, 0, 0, w0),
    r: [face.pitch - Math.PI / 2, face.yaw, 0],
  };
  return holes.length > 0 ? { ...poly, holes } : poly;
}

/** Box lying on a face: centre (u, v, w) in the face frame, size along the eave, the normal and the slope. */
export function faceBox(face: RoofFace, mat: string, u: number, v: number, w: number, size: Vec3): Part {
  return box(mat, faceToWorld(face, u, v, w), size, [face.pitch, face.yaw, 0]);
}

/** Box from `a` to `b` (its local Z), section `sx` × `sy`. */
export function segmentBox(mat: string, a: Point3, b: Point3, sx: number, sy: number): Part {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(d[0], d[1], d[2]);
  const pitch = -Math.asin(Math.max(-1, Math.min(1, d[1] / length)));
  const yaw = Math.atan2(d[0], d[2]);
  return box(mat, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [sx, sy, length], [pitch, yaw, 0]);
}

/** Cylinder from `a` to `b`. */
export function segmentCylinder(mat: string, a: Point3, b: Point3, diameter: number): Part {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(d[0], d[1], d[2]);
  const tilt = Math.acos(Math.max(-1, Math.min(1, d[1] / length)));
  const yaw = Math.atan2(d[0], d[2]);
  return cylinder(mat, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [diameter, length, diameter], [tilt, yaw, 0]);
}

/** A rectangle hole of the face frame (u0..u1, v0..v1), clockwise. */
export function holeOf(u0: number, u1: number, v0: number, v1: number): Point2[] {
  return [
    [u0, v0],
    [u0, v1],
    [u1, v1],
    [u1, v0],
  ];
}

export interface CourseOptions {
  /** Rows of tiles (`rows`, spacing along the slope) or standing seams (`seams`, spacing along the eave). */
  kind: 'rows' | 'seams';
  spacing: number;
  /** Height of the face top above the face plane. */
  top: number;
  /** Rectangles of the face frame left bare (u0, u1, v0, v1). */
  skip?: Array<readonly [number, number, number, number]>;
}

/** Splits [a, b] around the skipped intervals. */
function gaps(a: number, b: number, cuts: Array<readonly [number, number]>): Array<[number, number]> {
  let pieces: Array<[number, number]> = [[a, b]];
  for (const [c0, c1] of cuts) {
    pieces = pieces.flatMap(([p0, p1]): Array<[number, number]> => {
      if (c1 <= p0 || c0 >= p1) return [[p0, p1]];
      const out: Array<[number, number]> = [];
      if (c0 - p0 > 0.05) out.push([p0, c0]);
      if (p1 - c1 > 0.05) out.push([c1, p1]);
      return out;
    });
  }
  return pieces;
}

/** Lines of the covering: tile or slate courses across the face, or standing seams down it. */
export function courses(face: RoofFace, mat: string, o: CourseOptions): Part[] {
  const parts: Part[] = [];
  const { u0, u1, v1 } = outlineBounds(face.outline);
  const skip = o.skip ?? [];
  if (o.kind === 'rows') {
    for (let v = o.spacing; v < v1 - 0.05; v += o.spacing) {
      const span = spanAt(face.outline, 1, v);
      if (!span) continue;
      const cuts = skip.filter((s) => v >= s[2] && v <= s[3]).map((s) => [s[0], s[1]] as const);
      for (const [a, b] of gaps(span[0] + 0.02, span[1] - 0.02, cuts)) {
        parts.push(faceBox(face, mat, (a + b) / 2, v, o.top + 0.012, [b - a, 0.024, 0.05]));
      }
    }
  } else {
    const first = u0 + ((u1 - u0) % o.spacing) / 2 + o.spacing / 2;
    for (let u = first; u < u1 - 0.05; u += o.spacing) {
      const span = spanAt(face.outline, 0, u);
      if (!span) continue;
      const cuts = skip.filter((s) => u >= s[0] && u <= s[1]).map((s) => [s[2], s[3]] as const);
      for (const [a, b] of gaps(span[0] + 0.02, span[1] - 0.02, cuts)) {
        parts.push(faceBox(face, mat, u, (a + b) / 2, o.top + 0.02, [0.035, 0.04, b - a]));
      }
    }
  }
  return parts;
}

/** Part of a face between u0 and u1 (a band of its outline), as a face of its own. */
export function faceBand(face: RoofFace, u0: number, u1: number): RoofFace {
  return { ...face, outline: clipBand(face.outline, u0, u1) };
}

/** Wall triangle under a verge, `thickness` deep towards `inside`, its base on a → b. */
export function gableTriangle(mat: string, a: Point3, b: Point3, apex: Point3, inside: readonly [number, number], thickness = 0.2): PolyPart {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const base = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dz, dx);
  // Local Z of the polygon (its extrusion), outward or inward.
  const nx = Math.sin(yaw);
  const nz = Math.cos(yaw);
  const inward = (inside[0] - a[0]) * nx + (inside[1] - a[2]) * nz > 0;
  const along = ((apex[0] - a[0]) * dx + (apex[2] - a[2]) * dz) / base;
  const rise = apex[1] - a[1];
  const outline: Point2[] = [
    [0, 0],
    [base, 0],
    [along, rise],
  ];
  const shift = inward ? 0 : -thickness;
  return {
    key: `gable-${outlineKey(outline)}-${r3(thickness)}`,
    mat,
    outline,
    thickness,
    p: [a[0] + nx * shift, a[1], a[2] + nz * shift],
    r: [0, yaw, 0],
  };
}

/** Half-round gutter along an eave (slightly outside and below it), and its downpipes. */
export function gutterParts(
  mat: string,
  gutters: ReadonlyArray<{ a: Point3; b: Point3; yaw: number }>,
  pipes: ReadonlyArray<{ x: number; z: number; top: Point3 }>,
): Part[] {
  const parts: Part[] = [];
  for (const g of gutters) {
    const ox = Math.sin(g.yaw) * 0.07;
    const oz = Math.cos(g.yaw) * 0.07;
    parts.push(segmentCylinder(mat, [g.a[0] + ox, g.a[1] - 0.06, g.a[2] + oz], [g.b[0] + ox, g.b[1] - 0.06, g.b[2] + oz], 0.13));
  }
  for (const pipe of pipes) {
    const elbow = pipe.top[1] - 0.45;
    parts.push(cylinder(mat, [pipe.x, elbow / 2, pipe.z], [0.08, elbow, 0.08]));
    const outward = Math.hypot(pipe.top[0] - pipe.x, pipe.top[2] - pipe.z);
    const ux = outward > 0 ? (pipe.top[0] - pipe.x) / outward : 0;
    const uz = outward > 0 ? (pipe.top[2] - pipe.z) / outward : 0;
    parts.push(segmentCylinder(mat, [pipe.x, elbow, pipe.z], [pipe.top[0] + ux * 0.07, pipe.top[1] - 0.1, pipe.top[2] + uz * 0.07], 0.08));
  }
  return parts;
}
