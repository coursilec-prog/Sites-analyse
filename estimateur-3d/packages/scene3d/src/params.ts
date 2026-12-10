import type {
  CarportParams,
  FenceParams,
  GateParams,
  HexColor,
  BuildingStyle,
  PergolaParams,
  PergolaSide,
  PropertyParams,
  ScenePreset,
  SceneParams,
  SideClosure,
  VerandaParams,
} from './types';

/** Longest fence line actually drawn, in metres. Longer fences are truncated. */
export const MAX_DRAWN_FENCE_LENGTH = 30;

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
export type ResolvedProperty = Resolved<PropertyParams> & {
  /** Plot area actually drawn (≤ MAX_DRAWN_PLOT). */
  drawnPlot: number;
  plotTruncated: boolean;
};
export type ResolvedParams = ResolvedPergola | ResolvedCarport | ResolvedVeranda | ResolvedFence | ResolvedProperty;

export function resolvePergola(p: PergolaParams): ResolvedPergola {
  const roof = p.roof ?? 'louvers';
  const mount = p.mount ?? 'wall';
  const sides = p.sides ?? {};
  return {
    family: 'frame',
    preset: 'pergola',
    width: clamp(p.width, 2, 7),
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
    depth: clamp(p.depth, 4.5, 7.5),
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
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
  };
}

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
  const length = clamp(p.length, 0, 200);
  const gate: ResolvedGate | null = p.gate
    ? {
        kind: p.gate.kind,
        width: clamp(p.gate.width, 2.5, 6),
        style: p.gate.style ?? 'semi-open',
        open: clamp(p.gate.open ?? 0, 0, 1),
      }
    : null;
  return {
    family: 'fence',
    preset: 'cloture',
    length,
    height: clamp(p.height, 1, 2),
    type,
    color: safeColor(p.color, fallback),
    gate,
    pedestrianGate: p.pedestrianGate ?? false,
    pillars: p.pillars ?? true,
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
    drawnLength: Math.min(length, MAX_DRAWN_FENCE_LENGTH),
    truncated: length > MAX_DRAWN_FENCE_LENGTH,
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
    style: p.style !== undefined && BUILDING_STYLES.includes(p.style) ? p.style : 'suburban',
    balcony: p.balcony ?? false,
    terrace: p.terrace ?? false,
    garden: p.garden ?? false,
    parking: p.parking ?? false,
    timeOfDay: clamp(p.timeOfDay ?? 15, 6, 20),
    drawnPlot: Math.min(plot, MAX_DRAWN_PLOT),
    plotTruncated: plot > MAX_DRAWN_PLOT,
  };
}

/** Clamps every value to its documented range and fills the defaults. Pure. */
export function resolveParams(params: SceneParams): ResolvedParams {
  switch (params.preset) {
    case 'pergola':
      return resolvePergola(params);
    case 'carport':
      return resolveCarport(params);
    case 'veranda':
      return resolveVeranda(params);
    case 'cloture':
      return resolveFence(params);
    case 'immobilier':
      return resolveProperty(params);
  }
}

/** A sensible starting configuration for each preset. */
export function defaultSceneParams(preset: ScenePreset): SceneParams {
  switch (preset.preset) {
    case 'pergola':
      return { family: 'frame', preset: 'pergola', width: 4, depth: 3, height: 2.5 };
    case 'carport':
      return { family: 'frame', preset: 'carport', width: 6, depth: 5, height: 2.3, vehicles: 2 };
    case 'veranda':
      return { family: 'glazed', preset: 'veranda', width: 5, depth: 3.5 };
    case 'cloture':
      return {
        family: 'fence',
        preset: 'cloture',
        length: 20,
        height: 1.5,
        gate: { kind: 'swing', width: 3.5 },
      };
    case 'immobilier':
      return { family: 'building', preset: 'immobilier', kind: 'house', area: 110, rooms: 5, plot: 500, garden: true };
  }
}

export function assertPresetMatches(preset: ScenePreset, params: SceneParams): void {
  if (preset.family !== params.family || preset.preset !== params.preset) {
    throw new Error(
      `scene3d: params are for ${params.family}/${params.preset} but the scene is ${preset.family}/${preset.preset}`,
    );
  }
}
