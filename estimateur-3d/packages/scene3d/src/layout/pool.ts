/**
 * Pure geometry of the pool scene (pool, or spa alone). Plan coordinates (x, z) in metres: the facade
 * is the line z = 0, the garden extends towards +z. Heights are given above the lawn.
 */
import type { ResolvedPool } from '../params';

export type Pt = readonly [number, number];

/** Surround, levels and steps, in metres. */
export const POOL = {
  /** Width of the coping stones around the water. */
  coping: 0.3,
  /** Deck above the lawn, coping above the deck (or the lawn). */
  deckRise: 0.03,
  copingRise: 0.03,
  /** Water line under the top of the coping. */
  freeboard: 0.12,
  /** Water depth of a flat bottom: the mean depth used by the price module. */
  depth: 1.35,
  /** Water depth at both ends of a sloping bottom, same mean depth. */
  shallow: 1.1,
  deep: 1.6,
  /** Lawn between the facade and the pool surround. */
  gap: 2.5,
  /** Fence around the surround, at this distance from it. */
  fenceMargin: 0.7,
  fenceHeight: 1.2,
  stepRise: 0.25,
  stepTread: 0.3,
  /** Grating over the roller of a submerged slatted cover, and the deployed share of the slats. */
  coverBay: 0.45,
  coverDeployed: 0.5,
  /** Deployed share of a bar cover. */
  barCoverDeployed: 0.6,
  /** Spa: height of a freestanding tub, water depth of an inground one, deck band around the latter. */
  spaHeight: 0.9,
  spaDepth: 0.95,
  spaDeck: 1.2,
  /** Plant room (local technique) and heat pump footprints, x × z, and heights. */
  plantRoom: [1.3, 0.9, 0.85],
  heatPump: [0.95, 0.4, 0.7],
} as const;

const DEG = Math.PI / 180;

/* ------------------------------------------------------------ polygons */

/** Drops repeated consecutive points (and a closing point equal to the first). */
function clean(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 1e-6) out.push(point);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (out.length > 1 && first && last && Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-6) out.pop();
  return out;
}

export function polygonArea(points: readonly Pt[]): number {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    sum += p[0] * q[1] - q[0] * p[1];
  });
  return Math.abs(sum) / 2;
}

export function polygonPerimeter(points: readonly Pt[]): number {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    sum += Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  return sum;
}

export function polygonBounds(points: readonly Pt[]): { x0: number; x1: number; z0: number; z1: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [x, z] of points) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  return { x0, x1, z0, z1 };
}

/**
 * Intervals of the line `axis = value` that lie inside the region bounded by `outlines`
 * (even-odd rule: a ring is given by its outer and inner outlines).
 */
export function spans(outlines: ReadonlyArray<readonly Pt[]>, axis: 'x' | 'z', value: number): Array<[number, number]> {
  const along = (point: Pt): number => (axis === 'x' ? point[0] : point[1]);
  const across = (point: Pt): number => (axis === 'x' ? point[1] : point[0]);
  const hits: number[] = [];
  for (const outline of outlines) {
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length] ?? p;
      const pa = along(p);
      const qa = along(q);
      if ((pa <= value && value < qa) || (qa <= value && value < pa)) hits.push(across(p) + ((value - pa) * (across(q) - across(p))) / (qa - pa));
    });
  }
  hits.sort((m, n) => m - n);
  const out: Array<[number, number]> = [];
  for (let i = 0; i + 1 < hits.length; i += 2) out.push([hits[i] ?? 0, hits[i + 1] ?? 0]);
  return out;
}

/** True when the point lies inside the outline (even-odd rule). */
export function contains(outline: readonly Pt[], x: number, z: number): boolean {
  return spans([outline], 'z', z).some(([a, b]) => x >= a && x <= b);
}

const segments = (radius: number): number => Math.min(16, Math.max(3, Math.ceil(radius * 8)));

/** Rectangle of half-sizes hx × hz, corners rounded with radius r (square when r = 0). */
function roundedRect(hx: number, hz: number, r: number): Pt[] {
  if (r <= 1e-6) return [[hx, -hz], [hx, hz], [-hx, hz], [-hx, -hz]];
  const points: Pt[] = [];
  const n = segments(r);
  const corners: Array<[number, number, number]> = [
    [hx - r, -hz + r, -90],
    [hx - r, hz - r, 0],
    [-hx + r, hz - r, 90],
    [-hx + r, -hz + r, 180],
  ];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= n; i++) {
      const a = (a0 + (90 * i) / n) * DEG;
      points.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
    }
  }
  return clean(points);
}

/** Radius of the half-round bay of a roman pool, centred on the end wall at +x. */
export function romanRadius(width: number): number {
  return Math.min(1.5, Math.max(0.7, 0.35 * width));
}

/** Rectangle with the half-round bay at +x, offset outwards by d (square corners, round bay). */
function roman(hx: number, hz: number, R: number, d: number): Pt[] {
  const xs = hx - R;
  const zq = Math.sqrt((R + d) ** 2 - d ** 2);
  const a = Math.atan2(zq, d);
  const points: Pt[] = [[xs + d, -hz - d]];
  const n = 2 * segments(R + d);
  for (let i = 0; i <= n; i++) {
    const t = -a + (2 * a * i) / n;
    points.push([xs + (R + d) * Math.cos(t), (R + d) * Math.sin(t)]);
  }
  points.push([xs + d, hz + d], [-hx - d, hz + d], [-hx - d, -hz - d]);
  return clean(points);
}

/**
 * Kidney shape filling the box 2hx × 2hz: a larger lobe at +x, a hollow on the garden side (+z).
 * Returns the outline and the point from which it is star-shaped.
 */
function kidney(hx: number, hz: number): { outline: Pt[]; centre: Pt } {
  const raw: Array<[number, number]> = [];
  const n = 128;
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const ellipse = 1 / Math.sqrt((c * c) / (hx * hx) + (s * s) / (hz * hz));
    const r = ellipse * (1 + 0.2 * c) * (1 - 0.55 * Math.exp(-(((t - Math.PI / 2) / 0.5) ** 2)));
    raw.push([r * c, r * s]);
  }
  const box = polygonBounds(raw);
  const sx = (2 * hx) / (box.x1 - box.x0);
  const sz = (2 * hz) / (box.z1 - box.z0);
  const map = ([x, z]: Pt): Pt => [-hx + (x - box.x0) * sx, -hz + (z - box.z0) * sz];
  return { outline: raw.map(map), centre: map([0, 0]) };
}

/** Points along the outline, at most `step` apart. */
function densify(outline: readonly Pt[], step: number): Pt[] {
  const out: Pt[] = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length] ?? p;
    const count = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    for (let k = 0; k < count; k++) out.push([p[0] + ((q[0] - p[0]) * k) / count, p[1] + ((q[1] - p[1]) * k) / count]);
  });
  return out;
}

/**
 * Outline of the region within `d` of a star-shaped outline (rounded offset), sampled on rays from `centre`.
 * Hollows narrower than the offset fill up, as they would on site.
 */
export function roundOffset(outline: readonly Pt[], centre: Pt, d: number, rays = 144): Pt[] {
  const samples = densify(outline, 0.06);
  const [cx, cz] = centre;
  const out: Pt[] = [];
  for (let i = 0; i < rays; i++) {
    const a = (2 * Math.PI * i) / rays;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    let best = 0;
    for (const [qx, qz] of samples) {
      const px = qx - cx;
      const pz = qz - cz;
      const along = px * ux + pz * uz;
      const disc = d * d - (px * px + pz * pz - along * along);
      if (disc >= 0) best = Math.max(best, along + Math.sqrt(disc));
    }
    out.push([cx + best * ux, cz + best * uz]);
  }
  return clean(out);
}

/* --------------------------------------------------------------- basin */

export interface Basin {
  /** Centre of the basin box in the plan. */
  cx: number;
  cz: number;
  /** Half-sizes of the water outline's box. */
  hx: number;
  hz: number;
  /** Inner face of the walls, middle and outer edge of the coping, outer edge of the deck (or null). */
  water: Pt[];
  middle: Pt[];
  coping: Pt[];
  deck: Pt[] | null;
  /** Width of the deck band around the coping. */
  deckWidth: number;
  /** Heights above the lawn. */
  levels: { deck: number; coping: number; water: number };
  /** Water depth at x = cx − hx and at x = cx + hx (equal for a flat bottom). */
  depthStart: number;
  depthEnd: number;
}

/** Water depth at plan position x. */
export function depthAt(b: Basin, x: number): number {
  const f = Math.min(1, Math.max(0, (x - (b.cx - b.hx)) / (2 * b.hx)));
  return b.depthStart + (b.depthEnd - b.depthStart) * f;
}

/** Side of a spa tub for its number of seats. */
export function spaSide(seats: number): number {
  return seats <= 3 ? 1.8 : seats <= 5 ? 2 : seats <= 6 ? 2.15 : 2.3;
}

/** Band width that gives a deck of `area` m² around the coping outline. */
export function deckBandWidth(shape: 'rectangle' | 'other', coping: readonly Pt[], area: number): number {
  if (area <= 0) return 0;
  if (shape === 'rectangle') {
    // Square corners: (a + 2w)(b + 2w) − ab = area.
    const { x0, x1, z0, z1 } = polygonBounds(coping);
    const s = x1 - x0 + (z1 - z0);
    return (-2 * s + Math.sqrt(4 * s * s + 16 * area)) / 8;
  }
  // Rounded offset of a (nearly) convex outline: perimeter × w + π w² = area.
  const perimeter = polygonPerimeter(coping);
  return (-perimeter + Math.sqrt(perimeter * perimeter + 4 * Math.PI * area)) / (2 * Math.PI);
}

const translate = (points: readonly Pt[], dx: number, dz: number): Pt[] => points.map(([x, z]) => [x + dx, z + dz]);

/** Basin of the pool, or of an inground spa; null for a freestanding spa. */
export function basinLayout(p: ResolvedPool): Basin | null {
  if (p.spa && p.spa.kind === 'freestanding') return null;
  const spa = p.spa !== null;
  const hx = spa ? spaSide(p.spa?.seats ?? 2) / 2 : p.length / 2;
  const hz = spa ? hx : p.width / 2;
  const c = POOL.coping;
  let outline: (d: number) => Pt[];
  let kind: 'rectangle' | 'other' = 'other';
  if (spa) {
    outline = (d) => roundedRect(hx + d, hz + d, 0.35 + d);
  } else if (p.shape === 'rectangle') {
    kind = 'rectangle';
    outline = (d) => roundedRect(hx + d, hz + d, 0);
  } else if (p.shape === 'rounded') {
    const r = Math.min(0.9, p.width / 3);
    outline = (d) => roundedRect(hx + d, hz + d, r + d);
  } else if (p.shape === 'roman') {
    const R = romanRadius(p.width);
    outline = (d) => roman(hx, hz, R, d);
  } else {
    const k = kidney(hx, hz);
    outline = (d) => (d === 0 ? k.outline : roundOffset(k.outline, k.centre, d));
  }
  const water = outline(0);
  const coping = outline(c);
  const deckWidth = spa ? POOL.spaDeck : deckBandWidth(kind, coping, p.deck);
  const deck = deckWidth > 0.01 ? outline(c + deckWidth) : null;
  const outer = polygonBounds(deck ?? coping);
  const cz = POOL.gap + (p.safety === 'fence' && !spa ? POOL.fenceMargin : 0) - outer.z0;
  const deckLevel = deck ? POOL.deckRise : 0;
  const copingLevel = deckLevel + POOL.copingRise;
  const flat = spa ? POOL.spaDepth : POOL.depth;
  const slope = !spa && p.bottom === 'slope';
  return {
    cx: 0,
    cz,
    hx,
    hz,
    water: translate(water, 0, cz),
    middle: translate(outline(c / 2), 0, cz),
    coping: translate(coping, 0, cz),
    deck: deck ? translate(deck, 0, cz) : null,
    deckWidth: deck ? deckWidth : 0,
    levels: { deck: deckLevel, coping: copingLevel, water: copingLevel - POOL.freeboard },
    depthStart: slope ? POOL.deep : flat,
    depthEnd: slope ? POOL.shallow : flat,
  };
}

/** Outermost outline of the surround: the deck, or the coping. */
export function surround(b: Basin): Pt[] {
  return b.deck ?? b.coping;
}

/* ---------------------------------------------------------------- steps */

export interface StepBlock {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Top of the tread, above the lawn. */
  top: number;
}

/** Straight steps against the end wall at +x, as blocks standing on the floor (higher ones narrower). */
export function straightSteps(p: ResolvedPool, b: Basin): StepBlock[] {
  if (p.spa || !p.stairs || p.shape === 'roman') return [];
  const end = b.cx + b.hx;
  const depth = depthAt(b, end);
  const count = Math.min(4, Math.max(3, Math.floor(depth / 0.3)));
  const rise = depth / (count + 1);
  const width = Math.min(2, 2 * b.hz - 0.5);
  return Array.from({ length: count }, (_, i) => ({
    x0: end - (i + 1) * POOL.stepTread,
    x1: end + POOL.coping,
    z0: b.cz - width / 2,
    z1: b.cz + width / 2,
    top: b.levels.water - (i + 1) * rise,
  }));
}

export interface RomanStep {
  /** Half-ring between these radii, centred on the end wall line. */
  cx: number;
  cz: number;
  inner: number;
  outer: number;
  top: number;
}

/** Curved steps filling the bay of a roman pool, the highest along its rim. */
export function romanSteps(p: ResolvedPool, b: Basin): RomanStep[] {
  if (p.spa || p.shape !== 'roman') return [];
  const R = romanRadius(p.width);
  const tread = Math.min(0.4, (R - 0.15) / 3);
  const rise = Math.min(POOL.stepRise, depthAt(b, b.cx + b.hx) / 4);
  return [1, 2, 3].map((k) => ({
    cx: b.cx + b.hx - R,
    cz: b.cz,
    inner: R - k * tread,
    outer: R - (k - 1) * tread,
    top: b.levels.water - k * rise,
  }));
}

/** Half-ring outline (towards +x) for a roman step. */
export function halfRing(step: RomanStep): Pt[] {
  const n = 2 * segments(step.outer);
  const points: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = -90 * DEG + (Math.PI * i) / n;
    points.push([step.cx + step.outer * Math.cos(a), step.cz + step.outer * Math.sin(a)]);
  }
  for (let i = n; i >= 0; i--) {
    const a = -90 * DEG + (Math.PI * i) / n;
    points.push([step.cx + step.inner * Math.cos(a), step.cz + step.inner * Math.sin(a)]);
  }
  return clean(points);
}

/* --------------------------------------------------------- equipment */

export interface Slat {
  x: number;
  z0: number;
  z1: number;
}

/** Submerged slatted cover: grating over the roller at −x, floating slats half deployed. */
export function slattedCover(p: ResolvedPool, b: Basin): { bay: { x0: number; x1: number }; grating: Slat[]; slats: Slat[] } | null {
  if (p.spa || p.safety !== 'slatted-cover') return null;
  const x0 = b.cx - b.hx;
  const bay = { x0, x1: x0 + POOL.coverBay };
  const cut = (x: number, inset: number): Slat[] =>
    spans([b.water], 'x', x).map(([z0, z1]) => ({ x, z0: z0 + inset, z1: z1 - inset })).filter((s) => s.z1 - s.z0 > 0.1);
  const grating: Slat[] = [];
  for (let x = bay.x0 + 0.04; x < bay.x1 - 0.02; x += 0.055) grating.push(...cut(x, 0.01));
  const reach = (2 * b.hx - POOL.coverBay - (p.shape === 'roman' ? romanRadius(p.width) : 0)) * POOL.coverDeployed;
  const slats: Slat[] = [];
  for (let x = bay.x1 + 0.035; x < bay.x1 + reach; x += 0.07) slats.push(...cut(x, 0.025));
  return { bay, grating, slats };
}

/**
 * Bar cover over the −x part of the pool (the steps stay visible), resting on the coping; its roll, at x1,
 * marks how far it is drawn.
 */
export function barCover(p: ResolvedPool, b: Basin): { x0: number; x1: number; z0: number; z1: number; bars: number[] } | null {
  if (p.spa || p.safety !== 'bar-cover') return null;
  const overlap = POOL.coping + 0.05;
  const x0 = b.cx - b.hx - overlap;
  const x1 = x0 + POOL.barCoverDeployed * (2 * b.hx + 2 * overlap);
  const count = Math.max(2, Math.round((x1 - x0) / 1.1));
  const bars = Array.from({ length: count }, (_, i) => x0 + 0.15 + (i * (x1 - x0 - 0.3)) / (count - 1));
  return { x0, x1, z0: b.cz - b.hz - overlap, z1: b.cz + b.hz + overlap, bars };
}

export interface EnclosureModule {
  x0: number;
  x1: number;
  /** Half-width at the base and height of the arch. */
  half: number;
  height: number;
}

/** Low telescopic enclosure: arched modules over the pool, each a little smaller than the next. */
export function enclosureModules(p: ResolvedPool, b: Basin): EnclosureModule[] {
  if (p.spa || p.safety !== 'enclosure') return [];
  const margin = 0.45;
  const length = 2 * b.hx + 2 * margin;
  const count = Math.max(2, Math.round(length / 2.2));
  const each = length / count;
  const half = b.hz + margin;
  const height = Math.min(1.8, 0.75 + 0.06 * 2 * b.hz);
  return Array.from({ length: count }, (_, i) => ({
    x0: b.cx - b.hx - margin + i * each - (i > 0 ? 0.04 : 0),
    x1: b.cx - b.hx - margin + (i + 1) * each,
    half: half - 0.035 * (count - 1 - i),
    height: height - 0.03 * (count - 1 - i),
  }));
}

/** Rectangle of the safety barrier, with the gate on the house side, or null. */
export function poolFence(p: ResolvedPool, b: Basin): { x0: number; x1: number; z0: number; z1: number; gate: [number, number] } | null {
  if (p.spa || p.safety !== 'fence') return null;
  const box = polygonBounds(surround(b));
  const m = POOL.fenceMargin;
  return { x0: box.x0 - m, x1: box.x1 + m, z0: box.z0 - m, z1: box.z1 + m, gate: [b.cx - 0.5, b.cx + 0.5] };
}

/** Plant room beside the surround (right of it, or of the barrier), and the heat pump in front of it. */
export function plantRoom(p: ResolvedPool, b: Basin): { x: number; z: number; pump: { x: number; z: number } | null } | null {
  if (p.spa) return null;
  const box = polygonBounds(surround(b));
  const fence = poolFence(p, b);
  const [w, d] = POOL.plantRoom;
  const x = (fence ? fence.x1 : box.x1) + 0.6 + w / 2;
  const z = box.z0 + d / 2 + 0.2;
  return { x, z, pump: p.heatPump ? { x, z: z + d / 2 + 0.5 + POOL.heatPump[1] / 2 } : null };
}

/** Area used by the price module, whatever the shape (length × width). */
export function poolArea(p: ResolvedPool): number {
  return p.length * p.width;
}

/* ------------------------------------------------------------------ spa */

/** Freestanding spa tub on its slab, or null. */
export function freestandingSpa(p: ResolvedPool): { cx: number; cz: number; side: number; slab: number } | null {
  if (!p.spa || p.spa.kind !== 'freestanding') return null;
  const side = spaSide(p.spa.seats);
  const slab = side + 0.6;
  return { cx: 0, cz: POOL.gap + slab / 2, side, slab };
}
