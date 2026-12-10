/**
 * Pure layout rules of the `frame` family (pergola, carport).
 * Footprint convention: x ∈ [-width/2, width/2], z ∈ [0, depth]; the facade
 * (when there is one) is the plane z = 0.
 */
import type { CarportMaterial, VehicleKind } from '../types';
import type { ResolvedCarport, ResolvedPergola } from '../params';

/** `count` evenly spaced values from `from` to `to`, both included. */
export function spread(from: number, to: number, count: number): number[] {
  if (count <= 1) return [(from + to) / 2];
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(from + ((to - from) * i) / (count - 1));
  return out;
}

/** Number of equal spans needed so that none exceeds `maxSpan`. */
export function spanCount(length: number, maxSpan: number): number {
  return Math.max(1, Math.ceil(length / maxSpan - 1e-9));
}

/* ---------------------------------------------------------------- pergola */

export const PERGOLA = {
  /** Widest bay a louver or a beam spans without an intermediate post. */
  maxBayWidth: 4,
  /** Longest side beam without an intermediate post. */
  maxSideSpan: 5,
  louverPitch: 0.2,
  louverThickness: 0.035,
  beamHeight: 0.22,
  rafterSpacing: 0.5,
} as const;

export function pergolaSection(p: Pick<ResolvedPergola, 'roof'>): number {
  return p.roof === 'wood' ? 0.14 : 0.12;
}

export interface PergolaFrame {
  /** Post / beam section. */
  section: number;
  /** Bays along the width. */
  bays: number;
  /** Spans along the depth. */
  sideSpans: number;
  /** Post centres on the ground plane. */
  posts: Array<{ x: number; z: number }>;
  /** X of each longitudinal beam centre line (bays + 1 values). */
  beamXs: number[];
  /** Clear width of one bay (between beams). */
  bayInnerWidth: number;
  /** Clear depth between the back and the front beam. */
  innerDepth: number;
}

export function pergolaFrame(p: Pick<ResolvedPergola, 'width' | 'depth' | 'mount' | 'roof'>): PergolaFrame {
  const section = pergolaSection(p);
  const bays = spanCount(p.width, PERGOLA.maxBayWidth);
  const sideSpans = spanCount(p.depth, PERGOLA.maxSideSpan);
  const beamXs = spread(-p.width / 2 + section / 2, p.width / 2 - section / 2, bays + 1);
  const zs = spread(section / 2, p.depth - section / 2, sideSpans + 1);
  const posts: Array<{ x: number; z: number }> = [];
  beamXs.forEach((x, xi) => {
    const edgeRow = xi === 0 || xi === beamXs.length - 1;
    zs.forEach((z, zi) => {
      const back = zi === 0;
      const front = zi === zs.length - 1;
      // The facade carries the back beam of a wall-mounted pergola.
      if (back && p.mount === 'wall') return;
      // Inner rows only get posts under the front and back beams.
      if (!edgeRow && !back && !front) return;
      posts.push({ x, z });
    });
  });
  return {
    section,
    bays,
    sideSpans,
    posts,
    beamXs,
    bayInnerWidth: (p.width - (bays + 1) * section) / bays,
    innerDepth: p.depth - 2 * section,
  };
}

export interface LouverLayout {
  count: number;
  /** Actual centre-to-centre distance. */
  pitch: number;
  /** Louver chord (its width when closed). */
  chord: number;
  /** Z of each louver axis. */
  zs: number[];
}

/** Louvers run along the width and are distributed along the depth. */
export function louverLayout(innerDepth: number, zStart: number): LouverLayout {
  const count = Math.max(1, Math.round(innerDepth / PERGOLA.louverPitch));
  const pitch = innerDepth / count;
  const zs: number[] = [];
  for (let i = 0; i < count; i++) zs.push(zStart + pitch * (i + 0.5));
  return { count, pitch, chord: pitch - 0.006, zs };
}

/** X positions of the rafters of a wood pergola. */
export function rafterPositions(width: number): number[] {
  const count = Math.max(2, Math.round(width / PERGOLA.rafterSpacing) + 1);
  return spread(-width / 2 + 0.04, width / 2 - 0.04, count);
}

/* ---------------------------------------------------------------- carport */

export const VEHICLES: Record<VehicleKind, { length: number; width: number; height: number }> = {
  car: { length: 4.4, width: 1.8, height: 1.5 },
  van: { length: 5.4, width: 2.0, height: 2.45 },
};

export const CARPORT_RULES: Record<
  CarportMaterial,
  { section: number; beamHeight: number; maxDepthSpan: number; maxWidthSpan: number }
> = {
  aluminium: { section: 0.12, beamHeight: 0.2, maxDepthSpan: 5, maxWidthSpan: 6 },
  wood: { section: 0.14, beamHeight: 0.22, maxDepthSpan: 3, maxWidthSpan: 5 },
  steel: { section: 0.1, beamHeight: 0.18, maxDepthSpan: 5.5, maxWidthSpan: 6.5 },
};

export function carportPitch(roof: ResolvedCarport['roof']): number {
  return roof === 'solar' ? 8 : 5;
}

/** Vehicles that fit side by side with 0.6 m of clearance each. */
export function vehicleCapacity(width: number, kind: VehicleKind): number {
  return Math.max(0, Math.floor((width + 1e-9) / (VEHICLES[kind].width + 0.6)));
}

export interface CarportFrame {
  section: number;
  beamHeight: number;
  /** Roof slope in degrees; the roof is high at the front (z = depth), low at the back. */
  pitch: number;
  /** Bays across the width (post rows = bays + 1, minus the rows replaced by walls). */
  bays: number;
  /** X of every post row / longitudinal beam. */
  rowXs: number[];
  /** Rows that stand on posts (the others are carried by a house wall). */
  postRows: boolean[];
  /** Z of the posts in a row. */
  postZs: number[];
  posts: Array<{ x: number; z: number; height: number }>;
  /** Vehicles actually drawn. */
  vehicles: number;
  /** X of each vehicle centre. */
  vehicleXs: number[];
  /** Roof length measured along the slope. */
  slopeLength: number;
}

/** Height of the underside of the roof beams at depth z. */
export function carportHeightAt(p: Pick<ResolvedCarport, 'height' | 'roof'>, z: number): number {
  return p.height + z * Math.tan((carportPitch(p.roof) * Math.PI) / 180);
}

export function carportFrame(p: ResolvedCarport): CarportFrame {
  const rules = CARPORT_RULES[p.material];
  const vehicles = Math.min(p.vehicles, vehicleCapacity(p.width, p.vehicleKind));
  const wide = p.width > rules.maxWidthSpan;
  // Inner post rows always fall between two vehicles.
  const bays = p.noCenterPost || !wide ? 1 : vehicles >= 3 ? 3 : 2;
  const rowXs = spread(-p.width / 2 + rules.section / 2, p.width / 2 - rules.section / 2, bays + 1);
  const postRows = rowXs.map((_, i) => {
    if (i === 0) return p.mount === 'freestanding';
    if (i === rowXs.length - 1) return p.mount !== 'between-walls';
    return true;
  });
  const postZs = spread(rules.section / 2, p.depth - rules.section / 2, spanCount(p.depth, rules.maxDepthSpan) + 1);
  const posts: CarportFrame['posts'] = [];
  rowXs.forEach((x, i) => {
    if (!postRows[i]) return;
    for (const z of postZs) posts.push({ x, z, height: carportHeightAt(p, z) });
  });
  const vehicleXs: number[] = [];
  if (bays === 1) {
    for (let i = 0; i < vehicles; i++) vehicleXs.push(-p.width / 2 + ((i + 0.5) * p.width) / vehicles);
  } else {
    const bayWidth = p.width / bays;
    for (let i = 0; i < Math.min(vehicles, bays); i++) vehicleXs.push(-p.width / 2 + (i + 0.5) * bayWidth);
  }
  return {
    section: rules.section,
    beamHeight: rules.beamHeight,
    pitch: carportPitch(p.roof),
    bays,
    rowXs,
    postRows,
    postZs,
    posts,
    vehicles: vehicleXs.length,
    vehicleXs,
    slopeLength: p.depth / Math.cos((carportPitch(p.roof) * Math.PI) / 180),
  };
}

export const CARPORT_OVERHANG = 0.15;

/** Roof plane of a carport: it overhangs every free edge, not the house walls. */
export function carportRoof(p: Pick<ResolvedCarport, 'width' | 'depth' | 'mount' | 'roof'>): {
  u0: number;
  u1: number;
  width: number;
  length: number;
} {
  const u0 = -p.width / 2 - (p.mount === 'freestanding' ? CARPORT_OVERHANG : 0);
  const u1 = p.width / 2 + (p.mount === 'between-walls' ? 0 : CARPORT_OVERHANG);
  const slope = p.depth / Math.cos((carportPitch(p.roof) * Math.PI) / 180);
  return { u0, u1, width: u1 - u0, length: slope + 2 * CARPORT_OVERHANG };
}

export const SOLAR_MODULE = { long: 1.722, short: 1.134, thickness: 0.035, gap: 0.02, wattPeak: 425 } as const;

export interface SolarLayout {
  orientation: 'portrait' | 'landscape';
  columns: number;
  rows: number;
  count: number;
  /** Module size across the roof (u) and along the slope (v). */
  moduleU: number;
  moduleV: number;
  /** Module centres in roof coordinates: u across (0 = middle), v along the slope (0 = middle). */
  centers: Array<{ u: number; v: number }>;
}

/**
 * Lays out as many modules as fit on a `roofWidth` × `slopeLength` plane,
 * keeping `margin` free on every edge. Portrait = long side along the slope.
 */
export function solarLayout(roofWidth: number, slopeLength: number, margin = 0.08): SolarLayout {
  const { long, short, gap } = SOLAR_MODULE;
  const fit = (available: number, size: number): number =>
    Math.max(0, Math.floor((available - 2 * margin + gap + 1e-9) / (size + gap)));
  const portrait = { columns: fit(roofWidth, short), rows: fit(slopeLength, long) };
  const landscape = { columns: fit(roofWidth, long), rows: fit(slopeLength, short) };
  const usePortrait = portrait.columns * portrait.rows >= landscape.columns * landscape.rows;
  const { columns, rows } = usePortrait ? portrait : landscape;
  const moduleU = usePortrait ? short : long;
  const moduleV = usePortrait ? long : short;
  const centers: SolarLayout['centers'] = [];
  const totalU = columns * moduleU + (columns - 1) * gap;
  const totalV = rows * moduleV + (rows - 1) * gap;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      centers.push({
        u: -totalU / 2 + moduleU / 2 + c * (moduleU + gap),
        v: -totalV / 2 + moduleV / 2 + r * (moduleV + gap),
      });
    }
  }
  return {
    orientation: usePortrait ? 'portrait' : 'landscape',
    columns,
    rows,
    count: columns * rows,
    moduleU,
    moduleV,
    centers,
  };
}
