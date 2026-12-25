/**
 * Pure layout of the `building` family: a house on its plot, or a building with one flat.
 * The street facade is the plane z = 0 and faces +Z (the street and the default view);
 * the house or the building stands in z ≤ 0, centred on x = 0.
 */
import type { BuildingStyle } from '../types';
import type { ResolvedProperty } from '../params';
import { clamp } from '../params';

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface WindowSpec {
  width: number;
  height: number;
  /** Height of the sill above the floor of the storey. */
  sill: number;
}

/** Look of each period: indicative colours and proportions, not a survey of real buildings. */
export interface StyleLook {
  wall: string;
  /** Tiles or roofing of a house. */
  roof: string;
  /** Zinc, tiles or roofing of a building. */
  buildingRoofColor: string;
  /** Ridge, eaves, copings. */
  edge: string;
  frame: string;
  /** Open shutters on both sides of the windows, or none. */
  shutter: string | null;
  door: string;
  /** Pitch of a house roof in degrees; 0 for a flat roof. */
  housePitch: number;
  houseWindow: WindowSpec;
  buildingRoof: 'mansard' | 'flat' | 'gable';
  buildingWindow: WindowSpec;
  /** Floor-to-floor height of a building, and of its ground floor. */
  storeyHeight: number;
  groundHeight: number;
  /** Usual number of storeys of a building of the period (ground floor included). */
  typicalStoreys: number;
}

export const STYLE_LOOKS: Record<BuildingStyle, StyleLook> = {
  traditional: {
    wall: '#dccbb0',
    roof: '#a65a3d',
    buildingRoofColor: '#7b8389',
    edge: '#6a5247',
    frame: '#f3efe6',
    shutter: '#7d9488',
    door: '#5b4636',
    housePitch: 40,
    houseWindow: { width: 1.0, height: 1.45, sill: 0.9 },
    buildingRoof: 'mansard',
    buildingWindow: { width: 1.1, height: 2.1, sill: 0.4 },
    storeyHeight: 3.2,
    groundHeight: 4.0,
    typicalStoreys: 6,
  },
  postwar: {
    wall: '#d3cdc2',
    roof: '#6e5f57',
    buildingRoofColor: '#8d8f8f',
    edge: '#77706a',
    frame: '#ebe8e1',
    shutter: '#a39a8c',
    door: '#6b6f72',
    housePitch: 30,
    houseWindow: { width: 1.3, height: 1.25, sill: 1.0 },
    buildingRoof: 'flat',
    buildingWindow: { width: 1.6, height: 1.35, sill: 0.95 },
    storeyHeight: 2.8,
    groundHeight: 3.0,
    typicalStoreys: 5,
  },
  suburban: {
    wall: '#efe4d0',
    roof: '#b5663f',
    buildingRoofColor: '#b5663f',
    edge: '#6a5247',
    frame: '#ffffff',
    shutter: '#8c6b52',
    door: '#7a5a44',
    housePitch: 30,
    houseWindow: { width: 1.1, height: 1.3, sill: 0.95 },
    buildingRoof: 'gable',
    buildingWindow: { width: 1.2, height: 1.4, sill: 0.9 },
    storeyHeight: 2.9,
    groundHeight: 3.0,
    typicalStoreys: 4,
  },
  contemporary: {
    wall: '#f3f2ee',
    roof: '#4a4f55',
    buildingRoofColor: '#4a4f55',
    edge: '#383e42',
    frame: '#383e42',
    shutter: null,
    door: '#383e42',
    housePitch: 0,
    houseWindow: { width: 1.6, height: 1.7, sill: 0.5 },
    buildingRoof: 'flat',
    buildingWindow: { width: 1.8, height: 2.2, sill: 0.25 },
    storeyHeight: 3.0,
    groundHeight: 3.4,
    typicalStoreys: 5,
  },
};

/** Street in front of the property: sidewalk then road, along X. */
export interface StreetLayout {
  /** z of the sidewalk edge on the property side. */
  z0: number;
  sidewalk: number;
  road: number;
  x0: number;
  x1: number;
}

export const STREET = { sidewalk: 1.8, road: 6.5 } as const;

/* ------------------------------------------------------------------ house */

export const HOUSE_STOREY = 2.7;
export const GARAGE = { width: 3.4, depth: 6, height: 2.6 } as const;
export const SHED = { width: 3.6, depth: 3, height: 2.1 } as const;
const TERRACE_DEPTH = 3.2;
const BALCONY = { width: 2.6, depth: 1.2 } as const;

export interface HouseLayout {
  width: number;
  depth: number;
  storeys: number;
  wallHeight: number;
  /** Degrees; 0 for a flat roof. */
  pitch: number;
  /** Ridge above the top of the walls (pitched roof), or parapet height (flat roof). */
  rise: number;
  overhang: number;
  window: WindowSpec;
  /** Window centres along X on the street facade, per storey (index 0: ground floor). */
  windows: number[][];
  doorX: number;
  /** Shutters fit only when the windows are far enough apart. */
  shutters: boolean;
  garage: Rect | null;
  /** Where a car stands beside a house without a garage. */
  space: Rect | null;
  /** Small outbuilding at the end of the garden. */
  shed: Rect | null;
  terrace: Rect | null;
  /** Upstairs balcony, centred on a window of the first floor. */
  balcony: { x: number; width: number; depth: number } | null;
  /** Plot drawn around the house, or null without land. */
  plot: Rect | null;
  /** Distance from the facade to the street. */
  front: number;
  path: Rect;
  driveway: Rect | null;
  car: { x: number; z: number } | null;
  trees: Array<{ x: number; z: number; size: number }>;
  street: StreetLayout;
  /** Highest point of the roof. */
  top: number;
}

/** `count` centres evenly spread over [x0, x1], each in the middle of its share. */
export function centres(x0: number, x1: number, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(x0 + ((i + 0.5) * (x1 - x0)) / count);
  return out;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

export function houseLayout(p: ResolvedProperty): HouseLayout {
  const look = STYLE_LOOKS[p.style];
  const storeys = p.storeys;
  // Footprint: living area spread over the storeys, plus the walls.
  const footprint = (p.area * 1.1) / storeys;
  const depth = clamp(Math.sqrt(footprint / 1.4), 5, 12);
  const width = clamp(footprint / depth, 5.5, 30);
  const wallHeight = storeys * HOUSE_STOREY + 0.25;
  const pitch = look.housePitch;
  const rise = pitch > 0 ? (depth / 2) * Math.tan((pitch * Math.PI) / 180) : 0.45;
  const overhang = pitch > 0 ? 0.35 : 0.08;
  const window = { ...look.houseWindow };

  // One window per main room on the street facade, spread over the storeys (ground floor first),
  // at least one per storey, and no more than the facade can take.
  const slots = Math.max(2, Math.floor((width - 0.6) / (window.width + 0.8)));
  const windows: number[][] = [];
  let doorX = 0;
  for (let storey = 0; storey < storeys; storey++) {
    const share = Math.floor(p.rooms / storeys) + (storey < p.rooms % storeys ? 1 : 0);
    if (storey === 0) {
      const count = clamp(share, 1, slots - 1);
      const xs = centres(-width / 2, width / 2, count + 1);
      const doorIndex = Math.ceil(count / 2);
      doorX = xs[doorIndex] ?? 0;
      windows.push(xs.filter((_, index) => index !== doorIndex));
    } else {
      windows.push(centres(-width / 2, width / 2, clamp(share, 1, slots)));
    }
  }

  let spacing = Infinity;
  windows.forEach((xs, storey) => {
    const all = [...xs, ...(storey === 0 ? [doorX] : [])].sort((a, b) => a - b);
    for (let i = 1; i < all.length; i++) spacing = Math.min(spacing, (all[i] ?? 0) - (all[i - 1] ?? 0));
    const first = all[0];
    if (first !== undefined) spacing = Math.min(spacing, 2 * (first + width / 2));
  });
  const shutters = look.shutter !== null && spacing >= 2 * window.width + 0.3;

  const garage: Rect | null = p.parking === 'garage' || p.parking === 'both'
    ? { x0: width / 2, x1: width / 2 + GARAGE.width, z0: -Math.min(depth, GARAGE.depth), z1: 0 }
    : null;
  const space: Rect | null = p.parking === 'space' ? { x0: width / 2 + 0.6, x1: width / 2 + 3.4, z0: -Math.min(depth, 5.6), z1: 0 } : null;
  const terraceWidth = Math.min(width * 0.55, 6);
  const terrace: Rect | null = p.terrace ? { x0: -width / 2 - 0.4, x1: -width / 2 + terraceWidth, z0: 0, z1: TERRACE_DEPTH } : null;
  const upstairs = windows[1];
  const balconyX = upstairs ? (upstairs[Math.floor((upstairs.length - 1) / 2)] ?? 0) : 0;
  const balcony =
    p.balcony && upstairs ? { x: balconyX, width: Math.min(BALCONY.width + (window.width - 1.1), width - 1), depth: BALCONY.depth } : null;

  const left = terrace ? terrace.x0 : -width / 2;
  const right = (garage ?? space)?.x1 ?? width / 2;
  let plot: Rect | null = null;
  let front: number;
  if (p.drawnPlot > 0) {
    // Room in front for the terrace, or for a car parked before the garage; some room behind.
    const minFront = Math.max(2.5, terrace ? TERRACE_DEPTH + 1 : 0, garage ? 6 : 0);
    const minBack = 2;
    const minSide = 1.5;
    const plotWidth = Math.max(right - left + 2 * minSide, Math.sqrt(p.drawnPlot * 0.8));
    const plotDepth = Math.max(depth + minFront + minBack, p.drawnPlot / plotWidth);
    const free = plotDepth - depth;
    front = Math.min(Math.max(minFront, Math.min(8, free * 0.3)), free - minBack);
    const cx = (left + right) / 2;
    plot = { x0: cx - plotWidth / 2, x1: cx + plotWidth / 2, z0: front - plotDepth, z1: front };
  } else {
    // A town house on the street: only a terrace may separate it from the sidewalk.
    front = terrace ? TERRACE_DEPTH : 0.4;
  }

  const path: Rect = { x0: doorX - 0.6, x1: doorX + 0.6, z0: 0, z1: front };
  const driveway: Rect | null = garage ? { x0: garage.x0 + 0.3, x1: garage.x1 - 0.3, z0: 0, z1: front } : space ? { ...space, z0: 0, z1: front } : null;
  const car = garage
    ? p.parking === 'both' && front >= 5.4 ? { x: (garage.x0 + garage.x1) / 2, z: front / 2 } : null
    : space ? { x: (space.x0 + space.x1) / 2, z: (space.z0 + space.z1) / 2 + 0.2 } : null;

  let shed: Rect | null = null;
  if (plot && p.outbuilding) {
    const x1 = plot.x1 - 1.3;
    const z0 = plot.z0 + 1.3;
    const rect: Rect = { x0: x1 - SHED.width, x1, z0, z1: z0 + SHED.depth };
    if (!overlaps(rect, { x0: left - 1, x1: right + 1, z0: -depth - 1, z1: front })) shed = rect;
  }

  const trees: HouseLayout['trees'] = [];
  if (plot && p.garden) {
    const size = p.drawnPlot >= 600 ? 3.4 : 2.6;
    const inset = size / 2 + 0.6;
    const house: Rect = { x0: left - 0.8, x1: right + 0.8, z0: -depth - 0.8, z1: Math.max(terrace?.z1 ?? 0, 0) + 0.8 };
    const wanted = clamp(Math.round(p.drawnPlot / 250), 1, 6);
    const candidates: Array<[number, number]> = [
      [plot.x0 + inset, plot.z0 + inset],
      [plot.x1 - inset, plot.z0 + inset],
      [plot.x0 + inset, -depth / 2],
      [(plot.x0 + plot.x1) / 2, plot.z0 + inset],
      [plot.x1 - inset, -depth / 2],
      [plot.x0 + inset, plot.z1 - inset],
    ];
    for (const [x, z] of candidates) {
      if (trees.length >= wanted) break;
      const crown: Rect = { x0: x - size / 2, x1: x + size / 2, z0: z - size / 2, z1: z + size / 2 };
      const clash = [house, path, ...(driveway ? [driveway] : []), ...(shed ? [{ x0: shed.x0 - 0.6, x1: shed.x1 + 0.6, z0: shed.z0, z1: shed.z1 + 1.2 }] : [])].some((rect) => overlaps(rect, crown));
      const inside = crown.x0 >= plot.x0 && crown.x1 <= plot.x1 && crown.z0 >= plot.z0 && crown.z1 <= plot.z1;
      if (!clash && inside && !trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < size)) trees.push({ x, z, size });
    }
  }

  const x0 = Math.min(plot?.x0 ?? left, left) - 6;
  const x1 = Math.max(plot?.x1 ?? right, right) + 6;
  return {
    width,
    depth,
    storeys,
    wallHeight,
    pitch,
    rise,
    overhang,
    window,
    windows,
    doorX,
    shutters,
    garage,
    space,
    shed,
    terrace,
    balcony,
    plot,
    front,
    path,
    driveway,
    car,
    trees,
    street: { z0: front, sidewalk: STREET.sidewalk, road: STREET.road, x0, x1 },
    top: wallHeight + rise + 0.2,
  };
}

/* --------------------------------------------------------------- building */

const SIDE_SECTION = 6;
const BUILDING_DEPTH = 11;
const SETBACK = 6;

export interface BuildingLayout {
  width: number;
  depth: number;
  /** Storeys, ground floor and roof storey included. */
  storeys: number;
  /** Storeys with a vertical facade (a mansard roof holds the last one). */
  facadeStoreys: number;
  /** Floor height of each storey, and the top of the facade walls as the last value. */
  levels: number[];
  wallTop: number;
  roof: StyleLook['buildingRoof'];
  /** Height of the roof above `wallTop`. */
  roofRise: number;
  top: number;
  window: WindowSpec;
  /** Window centres of every storey, along X. */
  windowXs: number[];
  /** The flat: its facade span and its storey. */
  flat: { x0: number; x1: number; floor: number; y0: number; y1: number };
  entranceX: number;
  /** Shutters fit only when the windows are far enough apart. */
  shutters: boolean;
  /** In front of the flat (street side). */
  outdoor: { kind: 'terrace' | 'balcony'; x0: number; x1: number; depth: number } | null;
  /** Balcony on the courtyard side, when the flat has both a terrace and a balcony. */
  backBalcony: { x0: number; x1: number; depth: number } | null;
  /** Lawn in front of the building: the flat's own garden, or a shared one. */
  garden: { kind: 'private' | 'shared'; rects: Rect[] } | null;
  /** Closed garage beside the building, its door towards the street. */
  box: Rect | null;
  parking: Rect | null;
  car: { x: number; z: number } | null;
  setback: number;
  street: StreetLayout;
}

export function buildingLayout(p: ResolvedProperty): BuildingLayout {
  const look = STYLE_LOOKS[p.style];
  const attic = look.buildingRoof === 'mansard' ? 1 : 0;
  // One storey above the flat at the least, unless it is the last one below the roof.
  const storeys = p.topFloor ? p.floor + 1 + attic : Math.max(look.typicalStoreys, p.floor + 2);
  const facadeStoreys = storeys - attic;
  const levels: number[] = [];
  for (let k = 0; k <= facadeStoreys; k++) levels.push(k === 0 ? 0 : look.groundHeight + (k - 1) * look.storeyHeight);
  const wallTop = (levels[facadeStoreys] ?? 0) + 0.3;
  const flatWidth = clamp(p.area / 8.5, 4, 30);
  const width = flatWidth + 2 * SIDE_SECTION;
  const depth = BUILDING_DEPTH;
  const roofRise =
    look.buildingRoof === 'mansard'
      ? look.storeyHeight + 0.3
      : look.buildingRoof === 'gable'
        ? (depth / 2) * Math.tan((25 * Math.PI) / 180)
        : 0.5;

  // One window per main room in the flat, two in each neighbouring section; every storey alike.
  const flatCount = clamp(p.rooms, 1, Math.floor(flatWidth / 1.5));
  const flatXs = centres(-flatWidth / 2, flatWidth / 2, flatCount);
  const leftXs = centres(-width / 2, -flatWidth / 2, 2);
  const rightXs = centres(flatWidth / 2, width / 2, 2);
  const windowXs = [...leftXs, ...flatXs, ...rightXs];
  let spacing = Infinity;
  for (let i = 1; i < windowXs.length; i++) spacing = Math.min(spacing, (windowXs[i] ?? 0) - (windowXs[i - 1] ?? 0));
  const window = { ...look.buildingWindow, width: Math.min(look.buildingWindow.width, spacing - 0.4) };
  const shutters = look.shutter !== null && spacing >= 2 * window.width + 0.3;

  const floor = p.floor;
  const y0 = levels[floor] ?? 0;
  const y1 = levels[floor + 1] ?? y0 + look.storeyHeight;
  const flat = { x0: -flatWidth / 2, x1: flatWidth / 2, floor, y0, y1 };

  let outdoor: BuildingLayout['outdoor'] = null;
  if (p.terrace) outdoor = { kind: 'terrace', x0: flat.x0 + 0.3, x1: flat.x1 - 0.3, depth: 2.4 };
  else if (p.balcony) {
    const w = Math.min(flatWidth - 0.6, Math.max(2.6, flatWidth * 0.6));
    outdoor = { kind: 'balcony', x0: -w / 2, x1: w / 2, depth: 1.2 };
  }
  const backBalcony = p.terrace && p.balcony ? { x0: -Math.min(flatWidth - 0.6, 3.2) / 2, x1: Math.min(flatWidth - 0.6, 3.2) / 2, depth: 1.2 } : null;

  const entranceX = (rightXs[0] ?? 0) / 2 + (rightXs[1] ?? 0) / 2;
  let garden: BuildingLayout['garden'] = null;
  if (p.garden) {
    garden =
      floor === 0
        ? { kind: 'private', rects: [{ x0: flat.x0, x1: flat.x1, z0: outdoor ? outdoor.depth : 0.3, z1: SETBACK - 0.4 }] }
        : {
            kind: 'shared',
            rects: [
              { x0: -width / 2, x1: entranceX - 1, z0: 0.3, z1: SETBACK - 0.6 },
              { x0: entranceX + 1, x1: width / 2, z0: 0.3, z1: SETBACK - 0.6 },
            ],
          };
  }
  const box: Rect | null = p.parking === 'garage' || p.parking === 'both' ? { x0: width / 2 + 0.8, x1: width / 2 + 0.8 + GARAGE.width, z0: -GARAGE.depth, z1: 0 } : null;
  const beside = box?.x1 ?? width / 2;
  const parking: Rect | null = p.parking === 'space' || p.parking === 'both' ? { x0: beside + 0.8, x1: beside + 3.8, z0: -1.5, z1: SETBACK } : null;
  const car = parking ? { x: (parking.x0 + parking.x1) / 2, z: (parking.z0 + parking.z1) / 2 } : null;
  const top = wallTop + roofRise + 0.2;
  return {
    width,
    depth,
    storeys,
    facadeStoreys,
    levels,
    wallTop,
    roof: look.buildingRoof,
    roofRise,
    top,
    window,
    windowXs,
    flat,
    entranceX,
    shutters,
    outdoor,
    backBalcony,
    garden,
    box,
    parking,
    car,
    setback: SETBACK,
    street: { z0: SETBACK, sidewalk: STREET.sidewalk, road: STREET.road, x0: -width / 2 - 8, x1: ((parking ?? box)?.x1 ?? width / 2) + 8 },
  };
}
