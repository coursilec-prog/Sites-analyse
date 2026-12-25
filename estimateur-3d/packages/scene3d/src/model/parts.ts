/**
 * Renderer-agnostic description of a scene: a flat list of primitive parts
 * grouped by material. Builders are pure functions (params → SceneModel), so
 * they can be unit-tested without WebGL. The Three.js layer turns each
 * (material, shape) group into one InstancedMesh.
 */

export type Vec3 = readonly [number, number, number];

/**
 * - `box`: unit cube centred on the origin.
 * - `cylinder`: radius 0.5, height 1, axis Y.
 * - `wedge`: right-triangle prism. Triangle in the XY plane with the right
 *   angle at (-0.5, -0.5), legs along +X and +Y, extruded over Z ∈ [-0.5, 0.5].
 * - `sphere`: diameter 1 (an ellipsoid once scaled): tree crowns, shrubs.
 */
export type PartShape = 'box' | 'cylinder' | 'wedge' | 'sphere';

export interface Part {
  shape: PartShape;
  /** Material id, a key of `SceneModel.materials`. */
  mat: string;
  /** Centre of the part. */
  p: Vec3;
  /** Size along the local axes. */
  s: Vec3;
  /** Rotation in radians, [pitch X, yaw Y, roll Z], applied as yaw · pitch · roll. */
  r?: Vec3;
  /** Which piece of the project it belongs to, when its material does not tell (see `staging/layers.ts`). */
  tag?: string;
}

/** A flat polygon extruded by `thickness` along its local +Z, then rotated and moved. */
export interface PolyPart {
  /** Geometry cache key: changes only when the outline or thickness changes. */
  key: string;
  mat: string;
  /** Outline in the local XY plane, counter-clockwise. */
  outline: ReadonlyArray<readonly [number, number]>;
  /** Openings through the polygon (a ring: the pool coping, a deck around a pool). */
  holes?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
  thickness: number;
  /** Rounding of the edges, taken from the outline and the thickness. The facets are then smoothed. */
  bevel?: number;
  p: Vec3;
  r?: Vec3;
  /** As for `Part.tag`. */
  tag?: string;
}

/** Block of land cut out of its garden, like the base of an architect's model. */
export interface Land {
  /** Corners of the block, in metres. */
  min: readonly [x: number, z: number];
  max: readonly [x: number, z: number];
  /** Rounding of its corners seen from above, and how deep the earth is cut. */
  radius: number;
  depth: number;
}

export type MaterialKind =
  /** Opaque PBR surface. */
  | 'solid'
  /** Clear glazing: physical transmission, or plain transparency on weak devices. */
  | 'glass'
  /** Semi-transparent sheet (zip screen, polycarbonate, ghost panels). */
  | 'translucent'
  /** Self-lit surface (LED strip, heater element). */
  | 'emissive';

export interface MaterialSpec {
  kind: MaterialKind;
  color: string;
  roughness?: number;
  metalness?: number;
  /** For `translucent` and the weak-device glass. */
  opacity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /**
   * Procedural surface grain generated at runtime (no external texture): `stucco` for render,
   * `aggregate` for gravel and exposed-aggregate concrete, `ripple` for water (a normal map that
   * drifts while frames are drawn; meant for polygons, whose texture coordinates are in metres).
   */
  grain?: 'stucco' | 'aggregate' | 'ripple';
  /** Real matter of the surface, when its colour alone does not tell it. Only the « studio » look draws it. */
  surface?: 'wood';
}

/** Pieces that a model only shows while it builds itself or once it is open (see `aside.ts`). */
export interface Aside {
  works: { parts: Part[]; polys: PolyPart[] };
  open: { parts: Part[]; polys: PolyPart[] };
  /** Pieces of the model that these ones replace. */
  instead: ReadonlySet<Part | PolyPart>;
  materials: Record<string, MaterialSpec>;
}

export interface SceneModel {
  parts: Part[];
  polys: PolyPart[];
  materials: Record<string, MaterialSpec>;
  /** Box framed by the default view (the product, without its surroundings). */
  focus: { min: Vec3; max: Vec3 };
  /** Points that the default view keeps in the picture, instead of the corners of `focus`. */
  frame?: readonly Vec3[];
  /** Everything that casts or receives a shadow; also the limit of the zoom-out. */
  bounds: { min: Vec3; max: Vec3 };
  /** Colour of the infinite ground plane at y = 0 minus `groundDrop`. */
  ground: { color: string; y: number };
  /** Solar hour used for the sun direction. */
  timeOfDay: number;
  /** When set, the orbit is limited to ±this azimuth (degrees) around the front view. */
  maxAzimuth?: number;
  /** Default camera angles in degrees, when the standard three-quarter view does not suit. */
  view?: { azimuth: number; polar: number };
  /** Camera of the front view, in degrees: lower than usual when what counts lies flat or behind a wall, turned towards it. */
  front?: { azimuth?: number; polar?: number };
  /** When set, the « studio » look draws this block of land instead of a garden without end. */
  land?: Land;
  /** Worked out when it is asked for: most models are only looked at. */
  aside?: () => Aside | null;
}

/* -------------------------------------------------------------- helpers */

export function box(mat: string, p: Vec3, s: Vec3, r?: Vec3): Part {
  return r ? { shape: 'box', mat, p, s, r } : { shape: 'box', mat, p, s };
}

/** Box given by its min corner and size: convenient for things standing on the ground. */
export function boxFrom(mat: string, min: Vec3, s: Vec3): Part {
  return { shape: 'box', mat, p: [min[0] + s[0] / 2, min[1] + s[1] / 2, min[2] + s[2] / 2], s };
}

export function cylinder(mat: string, p: Vec3, s: Vec3, r?: Vec3): Part {
  return r ? { shape: 'cylinder', mat, p, s, r } : { shape: 'cylinder', mat, p, s };
}

export function wedge(mat: string, p: Vec3, s: Vec3, r?: Vec3): Part {
  return r ? { shape: 'wedge', mat, p, s, r } : { shape: 'wedge', mat, p, s };
}

export function sphere(mat: string, p: Vec3, s: Vec3): Part {
  return { shape: 'sphere', mat, p, s };
}

/**
 * Moves parts expressed in a local frame into the world: rotation `yaw`
 * (radians, around Y) about the local origin, then translation to `origin`.
 */
export function placeParts(parts: readonly Part[], origin: Vec3, yaw: number): Part[] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return parts.map((part) => {
    const [x, y, z] = part.p;
    const r = part.r ?? [0, 0, 0];
    return {
      ...part,
      p: [origin[0] + x * c + z * s, origin[1] + y, origin[2] - x * s + z * c],
      r: [r[0], r[1] + yaw, r[2]],
    };
  });
}

/** The same pieces, told to belong to a piece of the project (see `staging/layers.ts`). */
export const tagged = <T extends Part | PolyPart>(tag: string, pieces: readonly T[]): T[] => pieces.map((piece) => ({ ...piece, tag }));

export function countParts(model: SceneModel, mat: string, shape?: PartShape): number {
  let n = 0;
  for (const part of model.parts) if (part.mat === mat && (shape === undefined || part.shape === shape)) n++;
  return n;
}

export const DEG = Math.PI / 180;
