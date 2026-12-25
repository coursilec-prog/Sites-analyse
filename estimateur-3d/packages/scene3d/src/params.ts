import { PRESETS } from './presets/registry';
import type { PresetKit } from './presets/types';
import type { JoineryMotion } from './layout/joinery';
import type {
  CarportParams,
  FenceParams,
  GardenPath,
  GateParams,
  HexColor,
  FloorplanParams,
  FloorplanRoom,
  RoofCovering,
  RoofParams,
  RoofingParams,
  ExtensionParams,
  HouseEnergyParams,
  BathroomParams,
  BuildingStyle,
  JoineryItem,
  JoineryParams,
  KitchenParams,
  PergolaParams,
  PergolaSide,
  PoolParams,
  PropertyParams,
  PropertyParking,
  ScenePreset,
  SceneParams,
  SideClosure,
  SpaParams,
  TerraceParams,
  VerandaParams,
} from './types';

/** Longest fence line actually drawn, in metres. Longer fences are truncated. */
export const MAX_DRAWN_FENCE_LENGTH = 30;
/** Largest new lawn drawn in front of a terrace, in m², and longest garden path drawn, in metres. */
export const MAX_DRAWN_LAWN_AREA = 200;
export const MAX_DRAWN_PATH_LENGTH = 15;

/** Largest plot actually drawn around a house, in m². Larger plots are truncated. */
export const MAX_DRAWN_PLOT = 1500;

export const DEFAULT_COLORS = {
  anthracite: '#383e42', // RAL 7016, indicative
  white: '#f1f0ea', // RAL 9016, indicative
  black: '#0e0e10', // RAL 9005, indicative
  wood: '#9a6b3f',
  steel: '#4a4f55',
  fenceGreen: '#2f5d3a', // RAL 6005, indicative
  composite: '#6b5a4c',
} as const satisfies Record<string, HexColor>;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function safeColor(color: string | undefined, fallback: HexColor): HexColor {
  return color !== undefined && HEX_RE.test(color) ? (color.toLowerCase() as HexColor) : fallback;
}

type Resolved<T, Optional extends keyof T = never> = { [K in Exclude<keyof T, Optional>]-?: NonNullable<T[K]> };

export type ResolvedPergola = Omit<Resolved<PergolaParams>, 'sides'> & {
  sides: Record<PergolaSide, SideClosure>;
};
export type ResolvedCarport = Omit<Resolved<CarportParams>, 'sideWalls'> & {
  sideWalls: { left: boolean; right: boolean; back: boolean };
};
export type ResolvedVeranda = Resolved<VerandaParams>;
export type ResolvedGate = Resolved<GateParams>;
export type ResolvedFence = Omit<Resolved<FenceParams>, 'gate'> & {
  gate: ResolvedGate | null;
  /** Length actually drawn (≤ MAX_DRAWN_FENCE_LENGTH). */
  drawnLength: number;
  truncated: boolean;
};
export type ResolvedHouseEnergy = Resolved<HouseEnergyParams>;
export type ResolvedFloorplan = Omit<Resolved<FloorplanParams>, 'rooms'> & { rooms: Array<Required<FloorplanRoom>> };
export type ResolvedRoof = Resolved<RoofParams, 'covering' | 'modules'> & { covering: RoofCovering | null; modules: number | null };
export type ResolvedProperty = Omit<Resolved<PropertyParams>, 'parking'> & {
  parking: PropertyParking | null;
  /** Plot area actually drawn (≤ MAX_DRAWN_PLOT). */
  drawnPlot: number;
  plotTruncated: boolean;
};
export type ResolvedPath = Resolved<GardenPath> & {
  /** Length actually drawn (≤ MAX_DRAWN_PATH_LENGTH). */
  drawnLength: number;
  truncated: boolean;
};
export type ResolvedTerrace = Omit<Resolved<TerraceParams>, 'path'> & { path: ResolvedPath | null };
export type ResolvedSpa = Resolved<SpaParams>;
export type ResolvedPool = Omit<Resolved<PoolParams>, 'spa'> & { spa: ResolvedSpa | null };
export type ResolvedJoinery = Omit<Resolved<JoineryParams>, 'items'> & {
  items: Array<Required<JoineryItem>>;
  /** Animated opening of each kind of leaf (see `joineryMotion`). */
  motion: JoineryMotion;
};
export type ResolvedKitchen = Resolved<KitchenParams>;
export type ResolvedBathroom = Resolved<BathroomParams>;
export type ResolvedRoofing = Resolved<RoofingParams, 'coverColor'> & { coverColor: HexColor | null };
export type ResolvedExtension = Resolved<ExtensionParams>;
export type ResolvedParams =
  | ResolvedPergola
  | ResolvedCarport
  | ResolvedVeranda
  | ResolvedFence
  | ResolvedHouseEnergy
  | ResolvedFloorplan
  | ResolvedRoof
  | ResolvedProperty
  | ResolvedTerrace
  | ResolvedPool
  | ResolvedJoinery
  | ResolvedKitchen
  | ResolvedBathroom
  | ResolvedRoofing
  | ResolvedExtension;

export function resolveRoof(p: RoofParams): ResolvedRoof {
  const roofShape = p.roofShape ?? 'gable';
  const flat = roofShape === 'flat';
  return {
    family: 'energy',
    preset: 'roof',
    roofShape,
    // A set number of modules may need more room than a filled face.
    panArea: clamp(Number.isFinite(p.panArea) ? (p.panArea as number) : 30, 10, p.modules == null ? 80 : 140),
    pitch: flat ? 0 : clamp(Number.isFinite(p.pitch) ? (p.pitch as number) : 30, 0, 45),
    facing: p.facing ?? 'south',
    covering: p.covering ?? null,
    modules: p.modules == null ? null : Math.max(0, Math.round(p.modules)),
    blackModules: p.blackModules ?? false,
    battery: p.battery ?? false,
    scaffold: p.scaffold ?? false,
    birdGuard: p.birdGuard ?? false,
    southArrow: p.southArrow ?? true,
    timeOfDay: clamp(p.timeOfDay ?? 13, 6, 20),
  };
}

/** Most rooms drawn on a floor plan. */
export const MAX_FLOORPLAN_ROOMS = 8;

/** Indoor unit power from the area when none is given: about 0,11 kW per m², 2 to 7 kW. */
function defaultRoomKw(area: number): number {
  return clamp(Math.round(area * 0.1125 * 2) / 2, 2, 7);
}

export function resolveFloorplan(p: FloorplanParams): ResolvedFloorplan {
  const given = Array.isArray(p.rooms) ? p.rooms.slice(0, MAX_FLOORPLAN_ROOMS) : [];
  const rooms = (given.length > 0 ? given : [{ area: 20 }]).map((room) => {
    const area = clamp(Number.isFinite(room?.area) ? room.area : 20, 5, 60);
    const kw = room?.kw !== undefined && Number.isFinite(room.kw) ? clamp(room.kw, 2, 7) : defaultRoomKw(area);
    return { area, kw };
  });
  return {
    family: 'energy',
    preset: 'floorplan',
    rooms,
    unitKind: p.unitKind ?? 'wall',
    outdoor: p.outdoor ?? 'ground',
    concealedLines: p.concealedLines ?? false,
    lineLength: clamp(p.lineLength ?? 5, 1, 30),
    darkUnits: p.darkUnits ?? false,
    housing: p.housing ?? 'house',
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

export function resolveHouseEnergy(p: HouseEnergyParams): ResolvedHouseEnergy {
  return {
    family: 'energy',
    preset: 'house-energy',
    floorArea: clamp(p.floorArea, 40, 300),
    housing: p.housing ?? 'house',
    emitters: p.emitters ?? 'radiators',
    hotWaterTank: p.hotWaterTank ?? true,
    unitType: p.unitType ?? 'split',
    powerKw: clamp(p.powerKw ?? 8, 2, 30),
    oldHeating: p.oldHeating ?? 'none',
    bufferTank: p.bufferTank ?? false,
    neighbourDistance: clamp(p.neighbourDistance ?? 4, 1, 15),
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

export function resolvePergola(p: PergolaParams): ResolvedPergola {
  const roof = p.roof ?? 'louvers';
  const mount = p.mount ?? 'wall';
  const sides = p.sides ?? {};
  return {
    family: 'frame',
    preset: 'pergola',
    width: clamp(p.width, 2, 8),
    depth: clamp(p.depth, 2, 6),
    height: clamp(p.height, 2.2, 3.2),
    roof,
    louverAngle: clamp(p.louverAngle ?? 45, 0, 135),
    canvasDeployed: clamp(p.canvasDeployed ?? 1, 0, 1),
    mount,
    color: safeColor(p.color, roof === 'wood' ? DEFAULT_COLORS.wood : DEFAULT_COLORS.anthracite),
    sides: {
      left: sides.left ?? 'none',
      right: sides.right ?? 'none',
      front: sides.front ?? 'none',
      back: mount === 'wall' ? 'none' : (sides.back ?? 'none'),
    },
    led: p.led ?? false,
    heater: p.heater ?? false,
    sensors: p.sensors ?? false,
    base: p.base ?? 'terrace',
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

export function resolveCarport(p: CarportParams): ResolvedCarport {
  const material = p.material ?? 'aluminium';
  const mount = p.mount ?? 'freestanding';
  const fallback =
    material === 'wood' ? DEFAULT_COLORS.wood : material === 'steel' ? DEFAULT_COLORS.steel : DEFAULT_COLORS.anthracite;
  const walls = p.sideWalls ?? {};
  return {
    family: 'frame',
    preset: 'carport',
    width: clamp(p.width, 2.5, 8),
    depth: clamp(p.depth, 4.5, 8),
    height: clamp(p.height, 2.1, 2.8),
    material,
    roof: p.roof ?? 'polycarbonate',
    mount,
    vehicles: Math.round(clamp(p.vehicles ?? 1, 0, 3)),
    vehicleKind: p.vehicleKind ?? 'car',
    color: safeColor(p.color, fallback),
    sideWalls: {
      left: mount === 'freestanding' ? (walls.left ?? false) : false,
      right: mount === 'between-walls' ? false : (walls.right ?? false),
      back: walls.back ?? false,
    },
    noCenterPost: p.noCenterPost ?? false,
    floor: p.floor ?? 'gravel',
    led: p.led ?? false,
    gutter: p.gutter ?? false,
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

export function resolveVeranda(p: VerandaParams): ResolvedVeranda {
  const structure = p.structure ?? 'aluminium';
  const fallback =
    structure === 'pvc'
      ? DEFAULT_COLORS.white
      : structure === 'wood'
        ? DEFAULT_COLORS.wood
        : structure === 'steel'
          ? DEFAULT_COLORS.black
          : DEFAULT_COLORS.anthracite;
  return {
    family: 'glazed',
    preset: 'veranda',
    width: clamp(p.width, 2, 8),
    depth: clamp(p.depth, 2, 5),
    eaveHeight: clamp(p.eaveHeight ?? 2.2, 2, 2.6),
    shape: p.shape ?? 'rectangle',
    roof: p.roof ?? 'glass',
    roofPitch: clamp(p.roofPitch ?? 12, 5, 30),
    structure,
    color: safeColor(p.color, fallback),
    leaves: Math.round(clamp(p.leaves ?? 3, 1, 8)),
    opening: p.opening ?? 'sliding',
    openAmount: clamp(p.openAmount ?? 0, 0, 1),
    floor: p.floor ?? 'existing',
    tiles: p.tiles ?? false,
    glazing: p.glazing ?? 'double',
    blinds: p.blinds ?? false,
    shutters: p.shutters ?? false,
    radiators: Math.round(clamp(p.radiators ?? 0, 0, 3)),
    spots: p.spots ?? false,
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

/** What is drawn of a fence: its first metres. */
export const drawnFence = (length: number): Pick<ResolvedFence, 'length' | 'drawnLength' | 'truncated'> => ({
  length,
  drawnLength: Math.min(length, MAX_DRAWN_FENCE_LENGTH),
  truncated: length > MAX_DRAWN_FENCE_LENGTH,
});

export function resolveFence(p: FenceParams): ResolvedFence {
  const type = p.type ?? 'mesh-panel';
  const fallback =
    type === 'mesh-panel'
      ? DEFAULT_COLORS.fenceGreen
      : type === 'wood'
        ? DEFAULT_COLORS.wood
        : type === 'composite'
          ? DEFAULT_COLORS.composite
          : DEFAULT_COLORS.anthracite;
  const gate: ResolvedGate | null = p.gate
    ? {
        kind: p.gate.kind,
        width: clamp(p.gate.width, 2.5, 6),
        style: p.gate.style ?? 'semi-open',
        open: clamp(p.gate.open ?? 0, 0, 1),
        motor: p.gate.motor ?? false,
      }
    : null;
  return {
    family: 'fence',
    preset: 'cloture',
    ...drawnFence(clamp(p.length, 0, 200)),
    height: clamp(p.height, 1, 2),
    type,
    color: safeColor(p.color, fallback),
    gate,
    privacyStrips: p.privacyStrips ?? false,
    pedestrianGate: p.pedestrianGate ?? false,
    pillars: p.pillars ?? true,
    basePlates: p.basePlates ?? false,
    slope: p.slope ?? false,
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

const BUILDING_STYLES: readonly BuildingStyle[] = ['traditional', 'postwar', 'suburban', 'contemporary'];

export function resolveProperty(p: PropertyParams): ResolvedProperty {
  const plot = clamp(p.plot ?? 400, 0, 10_000);
  return {
    family: 'building',
    preset: 'immobilier',
    kind: p.kind === 'house' ? 'house' : 'apartment',
    area: clamp(p.area, 9, 500),
    rooms: Math.round(clamp(p.rooms ?? 3, 1, 15)),
    storeys: Math.round(clamp(p.storeys ?? 2, 1, 3)),
    plot,
    floor: Math.round(clamp(p.floor ?? 2, 0, 40)),
    topFloor: p.topFloor ?? false,
    style: p.style !== undefined && BUILDING_STYLES.includes(p.style) ? p.style : 'suburban',
    balcony: p.balcony ?? false,
    terrace: p.terrace ?? false,
    garden: p.garden ?? false,
    parking: p.parking === true ? (p.kind === 'house' ? 'both' : 'space') : p.parking || null,
    outbuilding: p.kind === 'house' && (p.outbuilding ?? false),
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
    drawnPlot: Math.min(plot, MAX_DRAWN_PLOT),
    plotTruncated: plot > MAX_DRAWN_PLOT,
  };
}

export function resolveTerrace(p: TerraceParams): ResolvedTerrace {
  let path: ResolvedPath | null = null;
  if (p.path) {
    const length = clamp(p.path.length, 1, 50);
    path = {
      length,
      width: clamp(p.path.width, 0.6, 3),
      material: p.path.material ?? 'pavers',
      drawnLength: Math.min(length, MAX_DRAWN_PATH_LENGTH),
      truncated: length > MAX_DRAWN_PATH_LENGTH,
    };
  }
  return {
    family: 'ground',
    preset: 'terrasse',
    terrace: p.terrace ?? true,
    length: clamp(p.length, 1, 15),
    width: clamp(p.width, 1, 10),
    shape: p.shape ?? 'rectangle',
    material: p.material ?? 'composite',
    raised: p.raised ?? false,
    railing: clamp(p.railing ?? 0, 0, 60),
    steps: Math.round(clamp(p.steps ?? 0, 0, 10)),
    lights: Math.round(clamp(p.lights ?? 0, 0, 20)),
    drain: p.drain ?? false,
    slab: p.slab ?? false,
    planter: p.planter ?? false,
    lawn: clamp(p.lawn ?? 0, 0, 2000),
    lawnKind: p.lawnKind ?? 'seeded',
    path,
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

export function resolvePool(p: PoolParams): ResolvedPool {
  return {
    family: 'pool',
    preset: 'piscine',
    length: clamp(p.length, 3, 12),
    width: clamp(p.width, 2, 6),
    shape: p.shape ?? 'rectangle',
    bottom: p.bottom ?? 'flat',
    finish: p.finish ?? 'white',
    safety: p.safety ?? 'none',
    stairs: p.stairs ?? false,
    lights: p.lights ?? false,
    heatPump: p.heatPump ?? false,
    robot: p.robot ?? false,
    deck: clamp(p.deck ?? 0, 0, 50),
    deckMaterial: p.deckMaterial ?? 'stone',
    spa: p.spa ? { seats: Math.round(clamp(p.spa.seats, 2, 8)), kind: p.spa.kind ?? 'freestanding' } : null,
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

/**
 * Kit of a preset (`./presets/<preset>.ts`): resolution, default values, text, 2D drawing.
 * The registry lists every preset; the build of a client keeps only the preset of its trade.
 */
export function presetKit(preset: string): PresetKit {
  const kit = Object.prototype.hasOwnProperty.call(PRESETS, preset) ? PRESETS[preset] : undefined;
  if (!kit) throw new Error(`scene3d: no preset ${preset} in this build`);
  return kit;
}

/** Clamps every value to its documented range and fills the defaults. Pure. */
export function resolveParams(params: SceneParams): ResolvedParams {
  return presetKit(params.preset).resolve(params);
}

/** A sensible starting configuration for each preset. */
export function defaultSceneParams(preset: ScenePreset): SceneParams {
  return presetKit(preset.preset).defaults();
}

export function assertPresetMatches(preset: ScenePreset, params: SceneParams): void {
  if (preset.family !== params.family || preset.preset !== params.preset) {
    throw new Error(
      `scene3d: params are for ${params.family}/${params.preset} but the scene is ${preset.family}/${preset.preset}`,
    );
  }
}
