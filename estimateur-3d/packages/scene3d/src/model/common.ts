import type { MaterialSpec, Part } from './parts';
import { box, boxFrom, cylinder } from './parts';

/** Distance between the finished floor (y = 0) and the surrounding ground. */
export const GROUND_DROP = 0.06;

export const SITE_COLORS = {
  lawn: '#b9c9a3',
  /** Land around a plot that has its own lawn. */
  meadow: '#c9d3b6',
  slab: '#cfcbc2',
  gravel: '#bdb6a8',
  wall: '#ece4d6',
  plinth: '#b8ad9d',
  roofEdge: '#6a5247',
  window: '#7d93a3',
  glassTint: '#cfe3ea',
  road: '#8f9296',
  masonry: '#ddd5c6',
} as const;

export function structureMaterial(color: string, finish: 'metal' | 'wood' | 'pvc'): MaterialSpec {
  return {
    kind: 'solid',
    color,
    // No environment map in these scenes: metalness would only darken the paint colour.
    roughness: finish === 'metal' ? 0.5 : finish === 'pvc' ? 0.35 : 0.85,
    metalness: 0,
    castShadow: true,
    receiveShadow: true,
  };
}

export const SITE_MATERIALS: Record<string, MaterialSpec> = {
  slab: { kind: 'solid', color: SITE_COLORS.slab, roughness: 0.95, receiveShadow: true },
  wall: { kind: 'solid', color: SITE_COLORS.wall, roughness: 0.95, castShadow: true, receiveShadow: true, grain: 'stucco' },
  plinth: { kind: 'solid', color: SITE_COLORS.plinth, roughness: 0.95, receiveShadow: true },
  'roof-edge': { kind: 'solid', color: SITE_COLORS.roofEdge, roughness: 0.85, castShadow: true, receiveShadow: true },
  'window-frame': { kind: 'solid', color: '#f4f2ec', roughness: 0.5, receiveShadow: true },
  window: { kind: 'solid', color: SITE_COLORS.window, roughness: 0.15, receiveShadow: true },
  glass: { kind: 'glass', color: SITE_COLORS.glassTint, opacity: 0.28 },
};

export function pick(ids: readonly string[]): Record<string, MaterialSpec> {
  const out: Record<string, MaterialSpec> = {};
  for (const id of ids) {
    const spec = SITE_MATERIALS[id];
    if (spec) out[id] = spec;
  }
  return out;
}

export interface FacadeOptions {
  /** X range covered by the wall. */
  x0: number;
  x1: number;
  /** Wall height above the finished floor. */
  height: number;
  /** French window centred on `openingX`, or none. */
  opening?: { x: number; width: number; height: number } | null;
}

/** Hard floors laid for a project: their tones, so that one is never taken for another. */
export const FLOOR_MATERIALS: Record<string, MaterialSpec> = {
  'new-slab': { kind: 'solid', color: '#d3d1cb', roughness: 0.95, receiveShadow: true },
  'slab-joint': { kind: 'solid', color: '#8d8a83', roughness: 1, receiveShadow: true },
  pavers: { kind: 'solid', color: '#b9a48f', roughness: 0.95, receiveShadow: true },
  'paver-edge': { kind: 'solid', color: '#9c9a94', roughness: 0.95, receiveShadow: true },
  'old-yard': { kind: 'solid', color: '#96938c', roughness: 1, receiveShadow: true },
  'floor-tile': { kind: 'solid', color: '#c89f74', roughness: 0.45, receiveShadow: true },
  'tile-joint': { kind: 'solid', color: '#efe4d4', roughness: 1, receiveShadow: true },
};

/** Rectangle seen from above. */
export interface Plan {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Slab cast on a plan, its top at `top`: saw cuts every 3 m at most keep it from cracking elsewhere. */
export function castSlab({ x0, x1, z0, z1 }: Plan, top = 0, thickness = GROUND_DROP): Part[] {
  const [w, d] = [x1 - x0, z1 - z0];
  const parts = [boxFrom('new-slab', [x0, top - thickness, z0], [w, thickness, d])];
  const cuts = (length: number): number[] => {
    const count = Math.max(1, Math.ceil(length / 3 - 0.05));
    return Array.from({ length: count - 1 }, (_, i) => ((i + 1) * length) / count);
  };
  for (const at of cuts(w)) parts.push(box('slab-joint', [x0 + at, top + 0.001, (z0 + z1) / 2], [0.012, 0.004, d]));
  for (const at of cuts(d)) parts.push(box('slab-joint', [(x0 + x1) / 2, top + 0.001, z0 + at], [w, 0.004, 0.012]));
  return parts;
}

/** Tiles of 60 cm laid straight on a slab, from the middle of the plan. */
export function tiledFloor({ x0, x1, z0, z1 }: Plan, top: number): Part[] {
  const [w, d] = [x1 - x0, z1 - z0];
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const parts = [boxFrom('floor-tile', [x0, top - 0.012, z0], [w, 0.012, d])];
  const joints = (length: number): number[] => {
    const half = Math.floor(length / 1.2);
    return Array.from({ length: 2 * half + 1 }, (_, i) => (i - half) * 0.6).filter((at) => Math.abs(at) < length / 2 - 0.05);
  };
  for (const at of joints(w)) parts.push(box('tile-joint', [cx + at, top, cz], [0.012, 0.002, d]));
  for (const at of joints(d)) parts.push(box('tile-joint', [cx, top, cz + at], [w, 0.002, 0.012]));
  return parts;
}

/** The same paint in full light: a part told apart from the structure it matches. */
export const lighter = (color: string): string =>
  `#${[1, 3, 5].map((at) => Math.round(255 - (255 - parseInt(color.slice(at, at + 2), 16)) * 0.78).toString(16).padStart(2, '0')).join('')}`;

/** Pool of warm light on the floor under a lamp: a sheet of light, which the « studio » look fades towards its edges. */
export const glow = (x: number, y: number, z: number, wide: number, deep = wide): Part => box('glow', [x, y, z], [wide, 0.002, deep]);
export const GLOW: MaterialSpec = { kind: 'translucent', color: '#ffd896', opacity: 0.62 };

/** Pavers on a plan, held by a kerb. */
export function pavedYard({ x0, x1, z0, z1 }: Plan, top = 0, thickness = GROUND_DROP): Part[] {
  const [w, d, e] = [x1 - x0, z1 - z0, 0.1];
  return [
    boxFrom('pavers', [x0 + e, top - thickness, z0 + e], [w - 2 * e, thickness, d - 2 * e]),
    ...([[x0, z0, w, e], [x0, z1 - e, w, e], [x0, z0 + e, e, d - 2 * e], [x1 - e, z0 + e, e, d - 2 * e]] as const).map(([x, z, sx, sz]) =>
      boxFrom('paver-edge', [x, top - thickness, z], [sx, thickness + 0.012, sz])),
  ];
}

export const FACADE_THICKNESS = 0.3;
/** Depth of the generic house volume drawn behind a facade. */
export const HOUSE_DEPTH = 3.6;

/** Generic house in the half-space z ≤ 0, its facade in the plane z = 0. */
export function facade(o: FacadeOptions): Part[] {
  const parts: Part[] = [];
  const w = o.x1 - o.x0;
  const t = HOUSE_DEPTH;
  parts.push(boxFrom('wall', [o.x0, -GROUND_DROP, -t], [w, o.height + GROUND_DROP, t]));
  parts.push(boxFrom('plinth', [o.x0 - 0.001, -GROUND_DROP, -t], [w + 0.002, 0.3 + GROUND_DROP, t + 0.012]));
  // Roof edge overhanging the facade.
  parts.push(boxFrom('roof-edge', [o.x0 - 0.25, o.height, -t - 0.05], [w + 0.5, 0.14, t + 0.45]));
  if (o.opening) {
    const { x, width, height } = o.opening;
    const f = 0.07;
    // Frame ring proud of the wall, glazing slightly recessed in it.
    const x0 = x - width / 2;
    parts.push(boxFrom('window-frame', [x0, 0, -0.05], [width, f, 0.08]));
    parts.push(boxFrom('window-frame', [x0, height - f, -0.05], [width, f, 0.08]));
    parts.push(boxFrom('window-frame', [x0, f, -0.05], [f, height - 2 * f, 0.08]));
    parts.push(boxFrom('window-frame', [x0 + width - f, f, -0.05], [f, height - 2 * f, 0.08]));
    parts.push(box('window-frame', [x, height / 2, -0.01], [f, height - 2 * f, 0.08]));
    parts.push(boxFrom('window', [x0 + f, f, -0.04], [width - 2 * f, height - 2 * f, 0.05]));
  }
  return parts;
}

/**
 * Wall or house volume beside the structure, its inner face in the plane x = `x`
 * and its body extending towards `dir` (−1 = left, +1 = right) over `thickness`.
 */
export function sideWall(x: number, dir: -1 | 1, z0: number, z1: number, height: number, thickness: number): Part[] {
  const t = thickness;
  const xMin = dir < 0 ? x - t : x;
  return [
    boxFrom('wall', [xMin, -GROUND_DROP, z0], [t, height + GROUND_DROP, z1 - z0]),
    boxFrom('plinth', [xMin - 0.012, -GROUND_DROP, z0 - 0.012], [t + 0.024, 0.3 + GROUND_DROP, z1 - z0 + 0.024]),
    boxFrom('roof-edge', [xMin - 0.2, height, z0 - 0.2], [t + 0.4, 0.14, z1 - z0 + 0.4]),
  ];
}
