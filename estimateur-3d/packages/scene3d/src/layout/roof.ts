/**
 * Pure layout of the `roof` scene: a house whose best roof face (the "pan") has the requested
 * area, and the photovoltaic modules laid out on it with margins. Same rules as the estimate of
 * `@e3d/core` (`pvLayout`): rectangular faces use the carport's `solarLayout`, a hip face is a
 * trapezoid whose usable width is taken at the top of the highest row, a flat roof carries rows of
 * landscape modules on 10° frames. House frame: X along the eaves, Z towards the equipped face,
 * origin at the centre of the footprint on the ground; the house is then turned to its facing.
 */
import type { ResolvedRoof } from '../params';
import type { RoofFacing, RoofShape } from '../types';
import { SOLAR_MODULE, solarLayout } from './frame';

export const ROOF = {
  /** Width of a rectangular face = 2 × its length along the slope. */
  panRatio: 2,
  margin: 0.3,
  flatRatio: 1.5,
  flatMargin: 1,
  flatTilt: 10,
  flatRowGap: 0.6,
  wallHeight: 2.7,
  roofThickness: 0.16,
  parapet: 0.35,
  /** Modules stand on rails this far above the roof surface. */
  rail: 0.1,
} as const;

/** Yaw of the house (degrees, towards the east): the equipped face looks south, south-east or east. */
export const FACING_YAW: Record<RoofFacing, number> = { south: 0, 'south-east': 45, 'east-west': 90 };

export interface RoofPan {
  width: number;
  length: number;
  topWidth: number;
}

export function roofPan(shape: RoofShape, area: number, pitch: number): RoofPan {
  if (shape === 'flat') {
    const length = Math.sqrt(area / ROOF.flatRatio);
    return { width: length * ROOF.flatRatio, length, topWidth: length * ROOF.flatRatio };
  }
  const length = Math.sqrt(area / ROOF.panRatio);
  if (shape !== 'hip') return { width: length * ROOF.panRatio, length, topWidth: length * ROOF.panRatio };
  const run = length * Math.cos((pitch * Math.PI) / 180);
  return { width: 2 * length + run, length, topWidth: 2 * length - run };
}

export interface RoofPanels {
  orientation: 'portrait' | 'landscape';
  columns: number;
  rows: number;
  count: number;
  /** Module size across the face (u) and along the slope (v). */
  moduleU: number;
  moduleV: number;
  /** Module centres: u across (0 = middle), v along the slope from the eave (or from the front edge when flat). */
  centers: Array<{ u: number; v: number }>;
}

function fitInside(available: number, size: number): number {
  return Math.max(0, Math.floor((available + SOLAR_MODULE.gap + 1e-9) / (size + SOLAR_MODULE.gap)));
}

function grid(columns: number, rows: number, moduleU: number, moduleV: number, v0: number, pitchV: number): RoofPanels['centers'] {
  const { gap } = SOLAR_MODULE;
  const totalU = columns * moduleU + (columns - 1) * gap;
  const centers: RoofPanels['centers'] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) centers.push({ u: -totalU / 2 + moduleU / 2 + c * (moduleU + gap), v: v0 + r * pitchV });
  }
  return centers;
}

export function roofPanels(shape: RoofShape, pan: RoofPan): RoofPanels {
  const { long, short, gap } = SOLAR_MODULE;
  if (shape === 'flat') {
    const depth = short * Math.cos((ROOF.flatTilt * Math.PI) / 180);
    const rows = Math.max(0, Math.floor((pan.length - 2 * ROOF.flatMargin + ROOF.flatRowGap + 1e-9) / (depth + ROOF.flatRowGap)));
    const columns = fitInside(pan.width - 2 * ROOF.flatMargin, long);
    const centers = grid(columns, rows, long, short, ROOF.flatMargin + depth / 2, depth + ROOF.flatRowGap);
    return { orientation: 'landscape', columns, rows, count: columns * rows, moduleU: long, moduleV: short, centers };
  }
  if (pan.topWidth >= pan.width) {
    // Rectangular face: the carport's layout, centred on the face.
    const layout = solarLayout(pan.width, pan.length, ROOF.margin);
    const centers = layout.centers.map((c) => ({ u: c.u, v: pan.length / 2 + c.v }));
    return { ...layout, centers };
  }
  // Hip face: rows from the eave; the narrowest width is at the top of the highest row.
  const inset = (pan.width - pan.topWidth) / 2 / pan.length;
  let best: { orientation: 'portrait' | 'landscape'; columns: number; rows: number } = { orientation: 'portrait', columns: 0, rows: 0 };
  for (const orientation of ['portrait', 'landscape'] as const) {
    const sizeU = orientation === 'portrait' ? short : long;
    const sizeV = orientation === 'portrait' ? long : short;
    for (let rows = fitInside(pan.length - 2 * ROOF.margin, sizeV); rows >= 1; rows -= 1) {
      const top = ROOF.margin + rows * sizeV + (rows - 1) * gap;
      const columns = fitInside(pan.width - 2 * inset * top - 2 * ROOF.margin, sizeU);
      if (columns * rows > best.columns * best.rows) best = { orientation, columns, rows };
    }
  }
  const moduleU = best.orientation === 'portrait' ? short : long;
  const moduleV = best.orientation === 'portrait' ? long : short;
  const centers = grid(best.columns, best.rows, moduleU, moduleV, ROOF.margin + moduleV / 2, moduleV + gap);
  return { ...best, count: best.columns * best.rows, moduleU, moduleV, centers };
}

/**
 * A set number of modules on a face that could carry more: full rows of the same length when the
 * number allows it, each row centred, the block in the middle of the face.
 */
export function limitPanels(all: RoofPanels, wanted: number, length: number): RoofPanels {
  if (wanted >= all.count || all.columns === 0) return all;
  const least = Math.max(1, Math.ceil(wanted / all.columns));
  let rows = least;
  for (let r = least; r <= all.rows; r++) {
    if (wanted % r === 0) {
      rows = r;
      break;
    }
  }
  const pitchV = all.rows > 1 ? (all.centers[all.columns]?.v ?? 0) - (all.centers[0]?.v ?? 0) : 0;
  const stepU = all.moduleU + SOLAR_MODULE.gap;
  const columns = Math.ceil(wanted / rows);
  const centers: RoofPanels['centers'] = [];
  for (let r = 0; r < rows; r++) {
    const inRow = Math.min(columns, wanted - r * columns);
    for (let c = 0; c < inRow; c++) {
      centers.push({ u: (c - (inRow - 1) / 2) * stepU, v: length / 2 + ((rows - 1) / 2 - r) * pitchV });
    }
  }
  return { ...all, columns, rows, count: wanted, centers };
}

export interface RoofLayout {
  shape: RoofShape;
  pitch: number;
  pan: RoofPan;
  panels: RoofPanels;
  kWc: number;
  /** Footprint of the house (X along the eaves, Z across) and heights. */
  width: number;
  depth: number;
  wallHeight: number;
  /** Highest point of the roof surface. */
  ridgeHeight: number;
  yaw: number;
}

export function roofLayout(p: ResolvedRoof): RoofLayout {
  const pitch = p.roofShape === 'flat' ? 0 : p.pitch;
  const pan = roofPan(p.roofShape, p.panArea, pitch);
  const filled = roofPanels(p.roofShape, pan);
  const panels = p.modules === null ? filled : limitPanels(filled, p.modules, pan.length);
  const rad = (pitch * Math.PI) / 180;
  const run = pan.length * Math.cos(rad);
  const rise = pan.length * Math.sin(rad);
  const depth = p.roofShape === 'flat' ? pan.length : p.roofShape === 'shed' ? run : 2 * run;
  return {
    shape: p.roofShape,
    pitch,
    pan,
    panels,
    kWc: Math.round(panels.count * SOLAR_MODULE.wattPeak) / 1000,
    width: pan.width,
    depth,
    wallHeight: ROOF.wallHeight,
    ridgeHeight: ROOF.wallHeight + (p.roofShape === 'flat' ? 0 : rise),
    yaw: FACING_YAW[p.facing],
  };
}
