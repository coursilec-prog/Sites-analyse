/**
 * Pure layout of the energy scenes: house footprint, emitters, heat-pump units.
 * Plan coordinates: X along the front wall, Z towards the viewer, origin at the centre of the house.
 */
import type { ResolvedHouseEnergy } from '../params';
import { spread } from './frame';

export const HOUSE = {
  /** Width / depth ratio of the footprint. */
  aspect: 1.45,
  /** Beyond this floor area the house has two storeys; only the ground floor is drawn. */
  twoStoreysFrom: 130,
  wallHeight: 2.6,
  wall: 0.25,
  /** Height of the walls cut open on the viewer's side. */
  cutHeight: 0.9,
} as const;

/** One fan up to this power, two (stacked) beyond. */
export const ONE_FAN_MAX_KW = 11;

export interface Placement {
  x: number;
  z: number;
  /** Rotation around the vertical axis, radians (0: facing +Z). */
  yaw: number;
}

export interface HouseEnergyLayout {
  storeys: 1 | 2;
  width: number;
  depth: number;
  radiators: Placement[];
  /** Windows of the two full walls: over the radiators, and there without them, for the house stays the same whatever heats it. */
  windows: Placement[];
  /** Where the technical corner ends along the back wall. */
  corner: number;
  tank: { x: number; z: number } | null;
  bufferTank: { x: number; z: number } | null;
  indoorModule: { x: number; z: number } | null;
  oldBoiler: { x: number; z: number } | null;
  oilTank: { x: number; z: number } | null;
  unit: Placement & { width: number; height: number; depth: number; fans: number; y: number };
  balcony: { x0: number; x1: number; z0: number; z1: number } | null;
  /** Property line (house only): X of the hedge, and the measured distance from the unit. */
  propertyLine: { x: number; distance: number } | null;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

export function houseFootprint(floorArea: number): { storeys: 1 | 2; width: number; depth: number } {
  const storeys: 1 | 2 = floorArea > HOUSE.twoStoreysFrom ? 2 : 1;
  const ground = floorArea / storeys;
  const width = round1(Math.sqrt(ground * HOUSE.aspect));
  return { storeys, width, depth: round1(ground / width) };
}

/** Radiators: about one per 14 m² of ground floor, 3 to 10, under the windows of the two full walls. */
export function radiatorCount(groundArea: number): number {
  return Math.min(10, Math.max(3, Math.round(groundArea / 14)));
}

export function houseEnergyLayout(p: ResolvedHouseEnergy): HouseEnergyLayout {
  const { storeys, width: W, depth: D } = houseFootprint(p.floorArea);
  const t = HOUSE.wall;
  const inX0 = -W / 2 + t;
  const inZ0 = -D / 2 + t;

  /* Technical corner, back left: tank, indoor module, old boiler, oil tank. */
  const tank = p.hotWaterTank ? { x: inX0 + 0.45, z: inZ0 + 0.45 } : null;
  const indoorModule = p.unitType === 'split' ? { x: inX0 + (tank ? 1.25 : 0.5), z: inZ0 + 0.2 } : null;
  let cursor = inX0 + (tank ? 0.95 : 0.1) + (indoorModule ? 0.75 : 0);
  const bufferTank = p.bufferTank ? { x: cursor + 0.3, z: inZ0 + 0.34 } : null;
  if (bufferTank) cursor += 0.65;
  const oldBoiler = /boiler/.test(p.oldHeating) ? { x: cursor + 0.45, z: inZ0 + 0.3 } : null;
  if (oldBoiler) cursor += 0.95;
  const oilTank = /tank/.test(p.oldHeating) ? { x: cursor + 0.85, z: inZ0 + 0.55 } : null;
  if (oilTank) cursor += 1.8;

  /*
   * Radiators under the windows of the back wall (after the technical corner) and of the left wall,
   * each wall taking its share by length, within what fits (0.9 m radiator, 0.4 m apart).
   */
  const windows: Placement[] = [];
  const count = radiatorCount((W * D) | 0);
  const backFrom = Math.max(cursor + 0.4, inX0 + 1.2);
  const backTo = W / 2 - t - 0.9;
  const leftFrom = inZ0 + 1.2;
  const leftTo = D / 2 - t - 0.5;
  const fits = (length: number): number => (length >= 0.9 ? Math.floor((length + 0.4) / 1.3) : 0);
  const backRoom = fits(backTo - backFrom);
  const leftRoom = fits(leftTo - leftFrom);
  const backShare = backRoom === 0 ? 0 : Math.round((count * (backTo - backFrom)) / (backTo - backFrom + Math.max(0, leftTo - leftFrom)));
  const onBack = Math.min(backRoom, Math.max(backRoom > 0 ? 1 : 0, backShare));
  const onLeft = Math.min(leftRoom, count - onBack);
  if (onBack > 0) for (const x of spread(backFrom + 0.45, backTo - 0.45, onBack)) windows.push({ x, z: inZ0 + 0.08, yaw: 0 });
  if (onLeft > 0) for (const z of spread(leftFrom + 0.45, leftTo - 0.45, onLeft)) windows.push({ x: inX0 + 0.08, z, yaw: Math.PI / 2 });
  const radiators = p.emitters === 'radiators' ? windows : [];

  /* Outdoor unit: against the right wall for a house, on a balcony for an apartment. */
  const fans = p.powerKw > ONE_FAN_MAX_KW ? 2 : 1;
  const size = { width: 1.0, height: fans === 2 ? 1.35 : 0.75, depth: 0.4 };
  let unit: HouseEnergyLayout['unit'];
  let balcony: HouseEnergyLayout['balcony'] = null;
  let propertyLine: HouseEnergyLayout['propertyLine'] = null;
  if (p.housing === 'apartment') {
    balcony = { x0: W / 2 - 4.2, x1: W / 2 - 0.3, z0: D / 2, z1: D / 2 + 1.5 };
    unit = { ...size, fans, x: W / 2 - 1.2, z: D / 2 + 0.45, yaw: 0, y: 0.12 };
  } else {
    unit = { ...size, fans, x: W / 2 + 0.25 + size.depth / 2, z: -D / 2 + 1.6, yaw: Math.PI / 2, y: 0.12 };
    propertyLine = { x: unit.x + size.depth / 2 + p.neighbourDistance, distance: p.neighbourDistance };
  }
  return { storeys, width: W, depth: D, radiators, windows, corner: cursor, tank, bufferTank, indoorModule, oldBoiler, oilTank, unit, balcony, propertyLine };
}
