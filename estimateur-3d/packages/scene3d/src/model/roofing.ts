/**
 * `toiture`: a house and its roof drawn in full — faces in the chosen covering with their courses
 * (standing seams for metal), ridge and hip caps, gutters and downpipes, roof windows, dormers and
 * chimneys — or a flat roof behind its parapet. The cutaway (animated) opens a window in the front
 * face on the layers, stepped from the eave up: rafters (insulation between them when it goes under
 * the rafters), sarking boards, underlay, battens, then the covering.
 */
import type { Point3, RoofFace } from '../layout/roof-faces';
import { faceToWorld } from '../layout/roof-faces';
import { ROOFING, layersDepth, roofingLayout } from '../layout/roofing';
import type { ResolvedRoofing } from '../params';
import type { RoofCovering } from '../types';
import { GROUND_DROP, SITE_COLORS, pick } from './common';
import type { MaterialSpec, Part, PolyPart, SceneModel, Vec3 } from './parts';
import { DEG, box, boxFrom, wedge, tagged } from './parts';
import { courses, facePoly, faceBox, gableTriangle, gutterParts, holeOf, segmentBox } from './roof-parts';

/** Covering colour, course colour, course spacing along the slope (0 = standing seams). */
export const COVERINGS: Record<RoofCovering, { color: string; course: string; spacing: number; roughness: number }> = {
  'clay-tile': { color: '#b0603f', course: '#80412b', spacing: 0.33, roughness: 0.85 },
  'concrete-tile': { color: '#6f6862', course: '#4c4642', spacing: 0.33, roughness: 0.9 },
  slate: { color: '#4b525b', course: '#2f343a', spacing: 0.22, roughness: 0.7 },
  metal: { color: '#8f989e', course: '#b4bcc1', spacing: 0, roughness: 0.45 },
  shingle: { color: '#5a4a42', course: '#3f332d', spacing: 0.2, roughness: 0.95 },
};

/** Joints and ridge of a tinted covering: the same hue, a third darker. */
function darker(color: string): string {
  const n = Number.parseInt(color.slice(1), 16);
  const part = (shift: number): string => Math.round(((n >> shift) & 255) * 0.68).toString(16).padStart(2, '0');
  return `#${part(16)}${part(8)}${part(0)}`;
}

const solid = (color: string, roughness = 0.85, shadow = true): MaterialSpec => ({
  kind: 'solid',
  color,
  roughness,
  castShadow: shadow,
  receiveShadow: true,
});

const LAYER_MATERIALS: Record<string, MaterialSpec> = {
  rafter: solid('#a9784a', 0.8),
  batten: solid('#c99a62', 0.8),
  membrane: solid('#5f7d95', 0.6),
  'sarking-board': solid('#d8c49a', 0.9),
  insulation: solid('#e8c25a', 0.95),
  'roof-void': solid('#3a3330', 1, false),
};

const FIXED_MATERIALS: Record<string, MaterialSpec> = {
  gutter: { kind: 'solid', color: '#9ba4a9', roughness: 0.4, metalness: 0.3, castShadow: true, receiveShadow: true },
  chimney: solid('#d7cfc2', 0.95),
  'chimney-cap': solid('#5d5a57', 0.8),
  'flat-membrane': solid('#6d7176', 0.95, false),
  coping: solid('#9a9690', 0.7),
  door: solid('#5b4636', 0.7),
};

export function buildToiture(p: ResolvedRoofing): SceneModel {
  const L = roofingLayout(p);
  const R = ROOFING;
  const { width: W, depth: D, wallTop: H } = L;
  const cover = COVERINGS[p.covering];
  const parts: Part[] = [];
  const polys: PolyPart[] = [];
  const depth = layersDepth(p);

  /* Walls, plinth, openings on the front and on the right side. */
  parts.push(boxFrom('wall', [-W / 2, -GROUND_DROP, -D / 2], [W, H + GROUND_DROP, D]));
  parts.push(boxFrom('plinth', [-W / 2 - 0.01, -GROUND_DROP, -D / 2 - 0.01], [W + 0.02, 0.35 + GROUND_DROP, D + 0.02]));
  if (L.wing) {
    const g = L.wing;
    parts.push(boxFrom('wall', [g.x0, -GROUND_DROP, g.z0 - 0.3], [g.x1 - g.x0, H + GROUND_DROP, g.z1 - g.z0 + 0.3]));
    parts.push(boxFrom('plinth', [g.x0 - 0.01, -GROUND_DROP, g.z0], [g.x1 - g.x0 + 0.02, 0.35 + GROUND_DROP, g.z1 - g.z0 + 0.01]));
    for (let s = 0; s < p.storeys; s++) windowOn(parts, [(g.x0 + g.x1) / 2, s * R.storey + 0.9, g.z1], 0);
  }
  const frontX0 = L.wing ? L.wing.x1 : -W / 2;
  const span = W / 2 - frontX0;
  const count = Math.max(1, Math.floor(span / 3));
  for (let s = 0; s < p.storeys; s++) {
    for (let i = 0; i < count; i++) {
      const x = frontX0 + (span * (i + 0.5)) / count;
      if (s === 0 && i === 0) {
        parts.push(boxFrom('door', [x - 0.47, 0, D / 2 - 0.02], [0.94, 2.1, 0.06]));
      } else {
        windowOn(parts, [x, s * R.storey + 0.9, D / 2], 0);
      }
    }
    windowOn(parts, [W / 2, s * R.storey + 0.9, 0], Math.PI / 2);
  }

  let top: number;
  if (!L.roof) {
    /* Flat roof: membrane, parapet with its coping, skylights, chimneys. */
    const q = R.parapet;
    parts.push(box('flat-membrane', [0, H + 0.04, 0], [W - 0.02, 0.08, D - 0.02]));
    for (const [x, z, sx, sz] of [
      [0, D / 2 - 0.1, W, 0.2],
      [0, -D / 2 + 0.1, W, 0.2],
      [W / 2 - 0.1, 0, 0.2, D - 0.4],
      [-W / 2 + 0.1, 0, 0.2, D - 0.4],
    ] as const) {
      parts.push(box('wall', [x, H + q / 2, z], [sx, q, sz]));
      parts.push(box('coping', [x, H + q + 0.03, z], [sx + (sx > sz ? 0.06 : 0.3), 0.06, sz + (sz > sx ? 0.06 : 0.3)]));
    }
    for (const item of L.items) {
      parts.push(box('window-frame', [item.u, H + 0.2, item.face.eave[2]], [1.1, 0.32, 1.1]));
      parts.push(box('glass', [item.u, H + 0.38, item.face.eave[2]], [0.95, 0.06, 0.95]));
    }
    for (const c of L.chimneys) chimney(parts, c.x, c.z, H, c.top);
    top = Math.max(H + q + 0.1, ...L.chimneys.map((c) => c.top + 0.1));
  } else {
    const roof = L.roof;
    const cutOpen = L.cut !== null && p.cutaway > 0.001 ? L.cut : null;
    const hole = cutOpen ? { ...cutOpen, v0: cutOpen.v1 - p.cutaway * (cutOpen.v1 - cutOpen.v0) } : null;

    /* Faces, gable triangles, covering lines, caps. */
    for (const face of roof.faces) {
      const holes = hole && face === L.front ? [holeOf(hole.u0, hole.u1, hole.v0, hole.v1)] : [];
      polys.push(facePoly(face, 'roof-cover', -depth, depth + R.cover, holes));
      const skip = hole && face === L.front ? [[hole.u0, hole.u1, hole.v0, hole.v1] as const] : [];
      parts.push(...courses(face, 'tile-course', cover.spacing > 0 ? { kind: 'rows', spacing: cover.spacing, top: R.cover, skip } : { kind: 'seams', spacing: 0.55, top: R.cover, skip }));
    }
    for (const g of L.gables) if (g.apex[1] - g.a[1] > 0.05) polys.push(gableTriangle('wall', g.a, g.b, g.apex, g.inside));
    if (p.shape === 'shed') {
      // Back wall up to the underside of the single face.
      const rise = D * Math.tan(p.pitch * DEG) - depth / Math.cos(p.pitch * DEG);
      if (rise > 0.05) parts.push(box('wall', [0, H + rise / 2, -D / 2 + 0.1], [W - 0.4, rise, 0.2]));
    }
    for (const [a, b] of roof.ridges) {
      const lift = R.cover + 0.04;
      parts.push(segmentBox('ridge-cap', [a[0], a[1] + lift, a[2]], [b[0], b[1] + lift, b[2]], 0.26, 0.1));
    }

    /* Layers in the cutaway, stepped from the eave up. */
    if (hole && L.front) layers(parts, L.front, hole, p.insulation, depth);

    /* Dormers and roof windows. */
    for (const item of L.items) {
      const own: Part[] = [];
      if (item.kind === 'window') roofWindow(own, item.face, item.u, item.v);
      else dormer(own, item.face, item.u, item.v);
      parts.push(...tagged('fenetre-de-toit', own));
    }
    for (const c of L.chimneys) chimney(parts, c.x, c.z, H, c.top);
    parts.push(...gutterParts('gutter', L.gutters, L.downpipes));
    top = Math.max(L.ridgeHeight + 0.3, ...L.chimneys.map((c) => c.top + 0.1));
  }

  const course = p.coverColor ? darker(p.coverColor) : cover.course;
  const o = L.roof ? R.overhang : 0.1;
  const front = (L.wing ? L.wing.z1 : D / 2) + o;
  const min: Vec3 = [-W / 2 - o, 0, -D / 2 - o];
  const max: Vec3 = [W / 2 + o, top, front];
  return {
    parts,
    polys,
    materials: {
      ...pick(['wall', 'plinth', 'window-frame', 'window', 'glass']),
      'roof-cover': { kind: 'solid', color: p.coverColor ?? cover.color, roughness: cover.roughness, castShadow: true, receiveShadow: true },
      'tile-course': solid(course, cover.roughness, false),
      'ridge-cap': solid(course, cover.roughness),
      ...FIXED_MATERIALS,
      ...LAYER_MATERIALS,
    },
    focus: { min, max },
    bounds: { min: [min[0] - 1, -GROUND_DROP, min[2] - 1], max: [max[0] + 1, top + 0.3, max[2] + 1.5] },
    ground: { color: SITE_COLORS.lawn, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    view: { azimuth: 30, polar: 60 },
  };
}

/** Window with its frame, in a wall whose outer face is at `at` and looks towards `yaw`. */
function windowOn(parts: Part[], at: Vec3, yaw: number): void {
  const [x, y, z] = at;
  const out = 0.02;
  const ox = Math.sin(yaw) * out;
  const oz = Math.cos(yaw) * out;
  parts.push(box('window-frame', [x + ox, y + 0.6, z + oz], [1.1, 1.3, 0.06], [0, yaw, 0]));
  parts.push(box('window', [x + ox * 2, y + 0.6, z + oz * 2], [0.9, 1.1, 0.05], [0, yaw, 0]));
}

function chimney(parts: Part[], x: number, z: number, base: number, top: number): void {
  const s = ROOFING.chimney.size;
  parts.push(box('chimney', [x, (base + top) / 2, z], [s, top - base, s]));
  parts.push(box('chimney-cap', [x, top + 0.04, z], [s + 0.12, 0.08, s + 0.12]));
}

function roofWindow(parts: Part[], face: RoofFace, u: number, v: number): void {
  const { width, height } = ROOFING.window;
  const w = ROOFING.cover;
  parts.push(faceBox(face, 'window-frame', u, v, w + 0.04, [width, 0.08, height]));
  parts.push(faceBox(face, 'window', u, v, w + 0.085, [width - 0.12, 0.02, height - 0.12]));
}

/** Dormer with a two-face roof: front wall and window, cheeks down to the roof, its own small roof. */
function dormer(parts: Part[], face: RoofFace, u: number, vFront: number): void {
  const d = ROOFING.dormer;
  const pitch = face.pitch;
  const dp = d.pitch * DEG;
  const base: Point3 = faceToWorld(face, u, vFront, 0);
  const [x, y, z] = base;
  const half = d.width / 2;
  const rise = half * Math.tan(dp);
  const t = 0.12;
  // Front wall from below the face plane up to the dormer eaves, then its gable.
  parts.push(box('wall', [x, y + (d.height - 0.15) / 2, z - t / 2], [d.width, d.height + 0.15, t]));
  parts.push(wedge('wall', [x + half / 2, y + d.height + rise / 2, z - t / 2], [half, rise, t]));
  parts.push(wedge('wall', [x - half / 2, y + d.height + rise / 2, z - t / 2], [half, rise, t], [0, Math.PI, 0]));
  parts.push(box('window-frame', [x, y + d.height / 2 + 0.05, z + 0.01], [d.width - 0.4, d.height - 0.35, 0.05]));
  parts.push(box('window', [x, y + d.height / 2 + 0.05, z + 0.03], [d.width - 0.56, d.height - 0.5, 0.04]));
  // Cheeks: right triangles whose slope edge lies on the roof.
  const deep = d.height / Math.tan(pitch);
  for (const sx of [-1, 1]) {
    parts.push(wedge('roof-cover', [x + sx * (half - 0.04), y + d.height / 2, z - t - deep / 2], [deep, d.height, 0.08], [0, -Math.PI / 2, Math.PI]));
  }
  // Roof: two slabs from the ridge, running back into the main roof.
  const back = (d.height + rise) / Math.tan(pitch) + 0.2;
  const length = back + d.overhang;
  const slope = (half + d.overhang) / Math.cos(dp);
  const ridgeZ = z + d.overhang - length / 2;
  for (const sx of [-1, 1]) {
    const cx = x + (sx * Math.cos(dp) * slope) / 2 + sx * Math.sin(dp) * 0.04;
    const cy = y + d.height + rise - (Math.sin(dp) * slope) / 2 + Math.cos(dp) * 0.04;
    parts.push(box('roof-cover', [cx, cy, ridgeZ], [length, 0.08, slope], [dp, (sx * Math.PI) / 2, 0]));
  }
  parts.push(box('ridge-cap', [x, y + d.height + rise + 0.09, ridgeZ], [0.16, 0.08, length]));
}

/** The layers seen through the cutaway: each one stops a step higher than the one below it. */
function layers(parts: Part[], face: RoofFace, hole: { u0: number; u1: number; v0: number; v1: number }, insulation: ResolvedRoofing['insulation'], depth: number): void {
  const R = ROOFING;
  const width = hole.u1 - hole.u0;
  const height = hole.v1 - hole.v0;
  const uc = (hole.u0 + hole.u1) / 2;
  const sarking = insulation === 'sarking';
  const steps = sarking ? [0, 0.28, 0.52, 0.76] : [0, 0, 0.4, 0.7];
  const band = (from: number): { v: number; h: number } => ({ v: hole.v1 - ((1 - from) * height) / 2, h: (1 - from) * height });
  const rafterTop = -R.battens - R.membrane - (sarking ? R.sarking : 0);
  const rafterBottom = -depth;
  // Rafters every 60 cm, running under the covering beyond the opening.
  for (let u = hole.u0 + 0.15; u < hole.u1 - 0.02; u += 0.6) {
    parts.push(faceBox(face, 'rafter', u, (hole.v0 + hole.v1) / 2, (rafterTop + rafterBottom) / 2, [0.06, rafterTop - rafterBottom, height + 0.3]));
  }
  // Between the rafters: insulation, or the dark void of the attic.
  if (insulation === 'under-rafters') {
    parts.push(faceBox(face, 'insulation', uc, (hole.v0 + hole.v1) / 2, (rafterTop - 0.015 + rafterBottom) / 2, [width, rafterTop - 0.015 - rafterBottom, height]));
  } else {
    parts.push(faceBox(face, 'roof-void', uc, (hole.v0 + hole.v1) / 2, rafterBottom + 0.005, [width, 0.01, height]));
  }
  if (sarking) {
    const b = band(steps[1]!);
    parts.push(faceBox(face, 'sarking-board', uc, b.v, rafterTop + R.sarking / 2, [width, R.sarking, b.h]));
  }
  const m = band(steps[2]!);
  parts.push(faceBox(face, 'membrane', uc, m.v, -R.battens - R.membrane / 2, [width, R.membrane, m.h]));
  const top = band(steps[3]!);
  for (let v = hole.v1 - 0.12; v > top.v - top.h / 2; v -= 0.33) {
    parts.push(faceBox(face, 'batten', uc, v, -R.battens / 2, [width, R.battens, 0.04]));
  }
}
