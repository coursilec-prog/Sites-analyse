/**
 * Pure layout of the `toiture` scene: a house of the requested ground area (twice as long as deep,
 * like the estimate's gutter rule), its roof as faces, and what sits on the roof: dormers and roof
 * windows in a row on the front face, chimneys behind the ridge, gutters along the eaves, and the
 * zone of the front face kept for the cutaway on the layers. House frame: X along the long walls,
 * Z towards the front, origin at the centre of the main footprint on the ground.
 */
import type { ResolvedRoofing } from '../params';
import type { Gable, PitchedRoof, Point3, RoofFace } from './roof-faces';
import { outlineBounds, pitchedRoof, spanAt, turnRoof } from './roof-faces';

export const ROOFING = {
  storey: 2.7,
  overhang: 0.35,
  /** Main footprint: length = 2 × depth. */
  ratio: 2,
  /** `complex`: the wing takes this share of the ground area, its width this share of the depth. */
  wingShare: 0.25,
  wingWidth: 0.75,
  /** Covering above the face plane; the layers below it, from the top (cutaway). */
  cover: 0.05,
  battens: 0.03,
  membrane: 0.01,
  sarking: 0.08,
  rafter: 0.14,
  /** Cutaway window on the front face: width and distance kept from the edges. */
  cut: { width: 2.4, margin: 0.8, top: 0.72 },
  dormer: { width: 1.3, height: 1.2, pitch: 40, gap: 0.9, setback: 0.6, overhang: 0.15 },
  window: { width: 0.78, height: 0.98, gap: 0.6 },
  chimney: { size: 0.6, above: 0.7 },
  parapet: 0.4,
} as const;

/** Thickness of the roof below the face plane (rafters, sarking boards, underlay, battens). */
export function layersDepth(p: Pick<ResolvedRoofing, 'insulation'>): number {
  const r = ROOFING;
  return r.battens + r.membrane + (p.insulation === 'sarking' ? r.sarking : 0) + r.rafter;
}

export interface RoofItem {
  kind: 'dormer' | 'window';
  face: RoofFace;
  /** Centre along the eave, and position up the slope (window centre; dormer front). */
  u: number;
  v: number;
}

export interface Gutter {
  a: Point3;
  b: Point3;
  /** Direction its face looks at. */
  yaw: number;
}

export interface Downpipe {
  /** Foot of the pipe, against the wall. */
  x: number;
  z: number;
  /** Where it joins the gutter. */
  top: Point3;
}

export interface Chimney {
  x: number;
  z: number;
  top: number;
}

export interface RoofingLayout {
  width: number;
  depth: number;
  wallTop: number;
  /** `complex`: the wing standing in front of the left end of the main volume. */
  wing: { x0: number; x1: number; z0: number; z1: number } | null;
  pitch: number;
  /** Null for a flat roof. */
  roof: PitchedRoof | null;
  /** Face carrying the dormers, the roof windows first and the cutaway. */
  front: RoofFace | null;
  /** Wall triangles under the verges, up to the underside of the roof; `inside` is a point of the house. */
  gables: Gable[];
  /** Zone of the front face opened by the cutaway when fully open (u0..u1, v0..v1). */
  cut: { u0: number; u1: number; v0: number; v1: number } | null;
  items: RoofItem[];
  chimneys: Chimney[];
  gutters: Gutter[];
  downpipes: Downpipe[];
  ridgeHeight: number;
  /** What could be drawn of what was asked. */
  drawn: { dormers: number; roofWindows: number; chimneys: number };
  /** Roof area by the estimate's rule: ground area × 1,05 ÷ cos(pitch). */
  roofArea: number;
}

/** Positions of `count` items of `width`, `gap` apart, centred in [a, b]; as many as fit. */
function row(a: number, b: number, widths: number[], gap: number): number[] {
  const out: number[] = [];
  let used = 0;
  for (const w of widths) {
    const next = used + (out.length > 0 ? gap : 0) + w;
    if (next > b - a + 1e-9) break;
    used = next;
    out.push(w);
  }
  const centres: number[] = [];
  let x = (a + b) / 2 - used / 2;
  for (const w of out) {
    centres.push(x + w / 2);
    x += w + gap;
  }
  return centres;
}

function faceById(roof: PitchedRoof, id: string): RoofFace | null {
  return roof.faces.find((face) => face.id === id) ?? null;
}

export function roofingLayout(p: ResolvedRoofing): RoofingLayout {
  const R = ROOFING;
  const o = R.overhang;
  const complex = p.shape === 'complex';
  const mainArea = complex ? p.groundArea * (1 - R.wingShare) : p.groundArea;
  const D = Math.sqrt(mainArea / R.ratio);
  const W = D * R.ratio;
  const H = p.storeys * R.storey;
  const pitchRad = (p.pitch * Math.PI) / 180;
  const tan = Math.tan(pitchRad);
  const roofArea = Math.round(((p.groundArea * 1.05) / Math.cos(pitchRad)) * 10) / 10;
  const depth = layersDepth(p);
  const drop = depth / Math.cos(pitchRad);

  if (p.shape === 'flat') {
    const top = H + R.parapet;
    const chimneys = Array.from({ length: p.chimneys }, (_, i) => ({
      x: -W / 2 + (W * (i + 1)) / (p.chimneys + 1),
      z: -D / 4,
      top: top + R.chimney.above + 0.3,
    }));
    const skylights = row(-W / 2 + 1, W / 2 - 1, Array.from({ length: p.roofWindows }, () => 1), 1.2);
    return {
      width: W,
      depth: D,
      wallTop: H,
      wing: null,
      pitch: 0,
      roof: null,
      front: null,
      gables: [],
      cut: null,
      items: skylights.map((u) => ({ kind: 'window', face: { id: 'flat', outline: [], eave: [0, H, D / 4], yaw: 0, pitch: 0 }, u, v: 0 })),
      chimneys,
      gutters: [],
      downpipes: [],
      ridgeHeight: top,
      drawn: { dormers: 0, roofWindows: skylights.length, chimneys: chimneys.length },
      roofArea,
    };
  }

  const kind = p.shape === 'hip' ? 'hip' : p.shape === 'shed' ? 'shed' : 'gable';
  const main = pitchedRoof(kind, { cx: 0, cz: 0, width: W, depth: D, wallTop: H }, p.pitch, o, 'main-');
  const roof: PitchedRoof = { ...main, faces: [...main.faces], ridges: [...main.ridges], eaves: [] };
  const gables: RoofingLayout['gables'] = [];
  const gutters: Gutter[] = [];
  const downpipes: Downpipe[] = [];
  let wing: RoofingLayout['wing'] = null;
  const eaveY = main.eaveHeight;

  /** Downpipe from a point of a gutter down the wall behind it. */
  const pipe = (end: Point3, yaw: number): void => {
    const back = o - 0.06;
    downpipes.push({ x: end[0] - Math.sin(yaw) * back, z: end[2] - Math.cos(yaw) * back, top: end });
  };

  if (kind === 'gable') {
    for (const sx of [1, -1]) {
      gables.push({ a: [(sx * W) / 2, H, D / 2], b: [(sx * W) / 2, H, -D / 2], apex: [(sx * W) / 2, H + (D / 2) * tan - drop, 0], inside: [0, 0] });
    }
  } else if (kind === 'shed') {
    for (const sx of [1, -1]) {
      gables.push({ a: [(sx * W) / 2, H, D / 2], b: [(sx * W) / 2, H, -D / 2], apex: [(sx * W) / 2, H + D * tan - drop, -D / 2], inside: [0, 0] });
    }
  }

  if (complex) {
    const ww = D * R.wingWidth;
    const lw = (p.groundArea * R.wingShare) / ww;
    wing = { x0: -W / 2, x1: -W / 2 + ww, z0: D / 2, z1: D / 2 + lw };
    // The wing roof runs back to the main ridge: the main faces hide what is behind the valleys.
    const length = D / 2 + lw - o;
    const local = pitchedRoof('gable', { cx: 0, cz: 0, width: length, depth: ww, wallTop: H }, p.pitch, o, 'wing-');
    const turned = turnRoof(local, Math.PI / 2, (wing.x0 + wing.x1) / 2, (o + D / 2 + lw) / 2);
    roof.faces.push(...turned.faces);
    roof.ridges.push(...turned.ridges);
    const xc = (wing.x0 + wing.x1) / 2;
    gables.push({ a: [wing.x0, H, wing.z1], b: [wing.x1, H, wing.z1], apex: [xc, H + (ww / 2) * tan - drop, wing.z1], inside: [xc, wing.z1 - 1] });
    // Gutters: main front eave right of the wing, the two wing eaves, the main back eave.
    const zf = D / 2 + o;
    const front: Gutter = { a: [wing.x1 + o, eaveY, zf], b: [W / 2 + o, eaveY, zf], yaw: 0 };
    const left: Gutter = { a: [wing.x0 - o, eaveY, zf], b: [wing.x0 - o, eaveY, wing.z1 + o], yaw: -Math.PI / 2 };
    const right: Gutter = { a: [wing.x1 + o, eaveY, zf], b: [wing.x1 + o, eaveY, wing.z1 + o], yaw: Math.PI / 2 };
    const back: Gutter = { a: [-W / 2 - o, eaveY, -zf], b: [W / 2 + o, eaveY, -zf], yaw: Math.PI };
    gutters.push(front, left, right, back);
    pipe([W / 2 + o - 0.25, eaveY, zf], 0);
    pipe([wing.x0 - o, eaveY, wing.z1 + o - 0.25], -Math.PI / 2);
    pipe([wing.x1 + o, eaveY, wing.z1 + o - 0.25], Math.PI / 2);
    pipe([-W / 2 - o + 0.25, eaveY, -zf], Math.PI);
  } else {
    for (const eave of main.eaves) gutters.push(eave);
    for (const eave of main.eaves) {
      if (kind === 'hip' && (eave.yaw === Math.PI / 2 || eave.yaw === -Math.PI / 2)) continue;
      // A pipe near each end of the long gutters.
      const dir = [eave.b[0] - eave.a[0], eave.b[2] - eave.a[2]];
      const len = Math.hypot(dir[0]!, dir[1]!);
      const ux = dir[0]! / len;
      const uz = dir[1]! / len;
      const inset = kind === 'hip' ? o + 0.25 : 0.25;
      pipe([eave.a[0] + ux * inset, eaveY, eave.a[2] + uz * inset], eave.yaw);
      pipe([eave.b[0] - ux * inset, eaveY, eave.b[2] - uz * inset], eave.yaw);
    }
  }

  const front = faceById(roof, 'main-front');
  const back = faceById(roof, 'main-back');
  const faceLength = (face: RoofFace): number => outlineBounds(face.outline).v1;

  /* Cutaway zone: right part of the front face, clear of the verge (and of the hips). */
  let cut: RoofingLayout['cut'] = null;
  if (front) {
    const len = faceLength(front);
    const v1 = len * R.cut.top;
    // Above the wall line, so that the wall top does not show between the rafters.
    const v0 = (o + 0.25) / Math.cos(pitchRad);
    const right = Math.min(spanAt(front.outline, 1, v1)?.[1] ?? 0, spanAt(front.outline, 1, v0)?.[1] ?? 0) - R.cut.margin;
    const left = (spanAt(front.outline, 1, v1)?.[0] ?? 0) + R.cut.margin;
    const width = Math.min(R.cut.width, (right - left) * 0.3);
    if (width > 0.8 && v1 - v0 > 0.8) cut = { u0: right - width, u1: right, v0, v1 };
  }

  /* Chimneys along the ridge, between the hips. */
  const ridgeHalf = kind === 'hip' ? Math.max(0, W / 2 - D / 2) : W / 2 - 1.2;
  const chimneyXs = Array.from({ length: p.chimneys }, (_, i) => -ridgeHalf + ((2 * ridgeHalf) * (i + 1)) / (p.chimneys + 1));

  /* Dormers then roof windows in a row on the front face, left of the cutaway. */
  const items: RoofItem[] = [];
  let dormers = 0;
  let windowsDrawn = 0;
  if (front) {
    const d = R.dormer;
    const len = faceLength(front);
    const dormerRise = d.height + (d.width / 2) * Math.tan((d.pitch * Math.PI) / 180);
    const vFront = (o + d.setback) / Math.cos(pitchRad);
    const vBack = vFront + dormerRise / Math.sin(pitchRad);
    const dormersFit = p.dormers > 0 && vBack + 0.3 <= len;
    const vRow = dormersFit ? vBack : len * 0.5;
    const span = spanAt(front.outline, 1, Math.min(vRow, len - 0.05));
    let a = (span?.[0] ?? 0) + 0.6;
    if (wing) a = Math.max(a, wing.x1 + o + 0.4);
    const b = (cut ? cut.u0 : (span?.[1] ?? 0)) - 0.6;
    const wanted = [
      ...Array.from({ length: dormersFit ? p.dormers : 0 }, () => d.width),
      ...Array.from({ length: p.roofWindows }, () => R.window.width),
    ];
    const centres = row(a, b, wanted, d.gap);
    centres.forEach((u, i) => {
      const isDormer = dormersFit && i < p.dormers;
      if (isDormer) dormers++;
      else windowsDrawn++;
      items.push({ kind: isDormer ? 'dormer' : 'window', face: front, u, v: isDormer ? vFront : Math.max(R.window.height, len * 0.45) });
    });
    // Roof windows that do not fit in front go on the back face.
    const rest = p.roofWindows - windowsDrawn;
    if (rest > 0 && back) {
      const blen = faceLength(back);
      const bspan = spanAt(back.outline, 1, blen * 0.45);
      const [from, to] = [(bspan?.[0] ?? 0) + 0.6, (bspan?.[1] ?? 0) - 0.6];
      // They stand on both sides of the stacks, which come out on this slope: never behind or against them.
      const room = R.chimney.size / 2 + 0.25;
      const stacks = chimneyXs.map((x) => -x).sort((m, n) => m - n);
      const free = [...stacks, to + room].map((x, i): { a: number; b: number; widths: number[] } => ({ a: i === 0 ? from : (stacks[i - 1] as number) + room, b: x - room, widths: [] }));
      const left = (stretch: (typeof free)[number]): number => stretch.b - stretch.a - stretch.widths.length * (R.window.width + R.window.gap);
      for (let i = 0; i < rest; i++) free.reduce((best, stretch) => (left(stretch) > left(best) + 1e-9 ? stretch : best)).widths.push(R.window.width);
      const centresBack = free.flatMap(({ a, b, widths }) => row(a, b, widths, R.window.gap));
      for (const u of centresBack) items.push({ kind: 'window', face: back, u, v: blen * 0.45 });
      windowsDrawn += centresBack.length;
    }
  }

  /* Chimneys just behind the ridge (near the high edge of a single face). */
  const chimneys = chimneyXs.map((x): Chimney => {
    const z = kind === 'shed' ? -D / 2 + 0.8 : -0.7;
    // Height of the roof plane on the uphill side of the stack.
    const uphill = z - R.chimney.size / 2;
    const surface = kind === 'shed' ? eaveY + (D / 2 + o - uphill) * tan : main.ridgeHeight - (Math.abs(z) - R.chimney.size / 2) * tan;
    return { x, z, top: surface + R.chimney.above + 0.2 };
  });

  return {
    width: W,
    depth: D,
    wallTop: H,
    wing,
    pitch: p.pitch,
    roof,
    front,
    gables,
    cut,
    items,
    chimneys,
    gutters: p.gutters ? gutters : [],
    downpipes: p.gutters ? downpipes : [],
    ridgeHeight: main.ridgeHeight,
    drawn: { dormers, roofWindows: windowsDrawn, chimneys: chimneys.length },
    roofArea,
  };
}
