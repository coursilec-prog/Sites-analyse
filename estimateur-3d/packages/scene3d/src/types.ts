/**
 * Public types of @e3d/scene3d.
 *
 * Conventions: lengths in metres, angles in degrees, colours as `#rrggbb`,
 * enumerations in English. These types are independent from the form field ids
 * (an adapter maps form answers to SceneParams).
 *
 * World axes: X runs along the facade (right when looking at the facade from
 * the garden), Y is up, Z points away from the facade towards the viewer.
 */

export type HexColor = `#${string}`;

export type ScenePreset =
  | { family: 'frame'; preset: 'pergola' | 'carport' }
  | { family: 'glazed'; preset: 'veranda' }
  | { family: 'fence'; preset: 'cloture' }
  | { family: 'building'; preset: 'immobilier' }
  | { family: 'ground'; preset: 'terrasse' }
  | { family: 'pool'; preset: 'piscine' };

export type PresetName = ScenePreset['preset'];

/* ------------------------------------------------------------------ frame */

export type PergolaRoof = 'louvers' | 'fixed' | 'canvas' | 'wood';
export type PergolaMount = 'wall' | 'freestanding';
/** `back` is the facade side: ignored when the pergola is wall-mounted. */
export type PergolaSide = 'left' | 'right' | 'front' | 'back';
export type SideClosure = 'none' | 'zip-screen' | 'glass' | 'slats';

export interface PergolaParams {
  family: 'frame';
  preset: 'pergola';
  /** Along the facade, 2–7 m. */
  width: number;
  /** Projection from the facade ("avancée"), 2–6 m. */
  depth: number;
  /** Clear height under the beams, 2.2–3.2 m. */
  height: number;
  /** Default `louvers` (bioclimatic). */
  roof?: PergolaRoof;
  /** Louver opening, 0 (closed, watertight) to 135 degrees. Animated. Default 45. */
  louverAngle?: number;
  /** Deployed fraction of a retractable canvas roof, 0–1. Animated. Default 1. */
  canvasDeployed?: number;
  /** Default `wall` (facade wall drawn behind the pergola). */
  mount?: PergolaMount;
  /** Structure colour. Default RAL 7016 (`#383e42`), or a wood tone for a wood roof. */
  color?: HexColor;
  /** Closure per side. Missing sides are open. */
  sides?: Partial<Record<PergolaSide, SideClosure>>;
  /** LED strips under the louvers / along the beams. */
  led?: boolean;
  /** Infrared heater under the back beam. */
  heater?: boolean;
  /** Solar hour, 6–20, drives the sun direction and the cast shadow. Default 15. */
  timeOfDay?: number;
}

export type CarportMaterial = 'aluminium' | 'wood' | 'steel';
export type CarportRoof = 'polycarbonate' | 'steel-deck' | 'solar';
/** `wall`: one house wall on the left side. `between-walls`: walls on both sides, no posts. */
export type CarportMount = 'freestanding' | 'wall' | 'between-walls';
export type VehicleKind = 'car' | 'van';

export interface CarportParams {
  family: 'frame';
  preset: 'carport';
  /** Across the parking bays, 2.5–8 m. */
  width: number;
  /** Along the vehicles, 4.5–7.5 m. */
  depth: number;
  /** Clear height at the low (rear) edge, 2.1–2.8 m. */
  height: number;
  /** Default `aluminium`. */
  material?: CarportMaterial;
  /** Default `polycarbonate`. */
  roof?: CarportRoof;
  /** Default `freestanding`. */
  mount?: CarportMount;
  /** Scale vehicles parked under the roof, 0–3 (capped to what fits in the width). Default 1. */
  vehicles?: number;
  /** Default `car` (4.4 × 1.8 × 1.5 m). `van`: 5.4 × 2.0 × 2.45 m. */
  vehicleKind?: VehicleKind;
  /** Structure colour. Default depends on the material. */
  color?: HexColor;
  /** Cladded sides ("parois latérales"). A side that is a house wall is ignored. */
  sideWalls?: { left?: boolean; right?: boolean; back?: boolean };
  /** Remove the centre post row of wide carports ("sans poteau central"). */
  noCenterPost?: boolean;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type FrameSceneParams = PergolaParams | CarportParams;

/* ----------------------------------------------------------------- glazed */

export type VerandaShape = 'rectangle' | 'l-shape' | 'cut-corner';
export type VerandaRoof = 'glass' | 'polycarbonate' | 'insulated' | 'mixed';
export type VerandaStructure = 'aluminium' | 'pvc' | 'wood' | 'steel';
export type VerandaOpening = 'sliding' | 'pocket' | 'hinged';

export interface VerandaParams {
  family: 'glazed';
  preset: 'veranda';
  /** Along the facade, 2–8 m. */
  width: number;
  /** Projection from the facade, 2–5 m. */
  depth: number;
  /** Height of the front eave, 2.0–2.6 m. Default 2.2. */
  eaveHeight?: number;
  /** Default `rectangle`. */
  shape?: VerandaShape;
  /** Default `glass`. */
  roof?: VerandaRoof;
  /** Roof slope in degrees, 5–30. Default 12. */
  roofPitch?: number;
  /** Default `aluminium`. Drives the profile section. */
  structure?: VerandaStructure;
  /** Profile colour. Default depends on the structure. */
  color?: HexColor;
  /** Number of opening leaves on the front face, 1–8. Default 3. */
  leaves?: number;
  /** Default `sliding`. */
  opening?: VerandaOpening;
  /** How far the leaves are open, 0–1. Animated. Default 0. */
  openAmount?: number;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type GlazedSceneParams = VerandaParams;

/* ------------------------------------------------------------------ fence */

export type FenceType = 'mesh-panel' | 'aluminium-slats' | 'wood' | 'composite' | 'wall-railing';
export type GateKind = 'swing' | 'sliding';
export type GateStyle = 'solid' | 'open' | 'semi-open';

export interface GateParams {
  kind: GateKind;
  /** Clear opening, 2.5–6 m. */
  width: number;
  /** Default `semi-open`. */
  style?: GateStyle;
  /** Opening fraction, 0 (closed) to 1 (fully open). Animated. Default 0. */
  open?: number;
}

export interface FenceParams {
  family: 'fence';
  preset: 'cloture';
  /**
   * Fence length along one straight line, 0–200 m (0 = gate only).
   * At most `MAX_DRAWN_FENCE_LENGTH` metres are drawn; see `sceneNotice()`.
   */
  length: number;
  /** Fence height, 1.0–2.0 m. */
  height: number;
  /** Default `mesh-panel`. */
  type?: FenceType;
  /** Colour of the panels, posts and gate. Default depends on the type. */
  color?: HexColor;
  /** Vehicle gate. `null` or missing: no gate. */
  gate?: GateParams | null;
  /** Pedestrian gate ("portillon") next to the vehicle gate, or alone. */
  pedestrianGate?: boolean;
  /** Masonry pillars around the gates (otherwise metal posts). Default true. */
  pillars?: boolean;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type FenceSceneParams = FenceParams;

/* --------------------------------------------------------------- building */

/** `house`: a detached house on its plot. `apartment`: one flat, highlighted in its building. */
export type PropertyKind = 'house' | 'apartment';
/**
 * Look of the building, from its construction period: `traditional` (before 1948),
 * `postwar` (1948–1974), `suburban` (1975–2012), `contemporary` (after 2012).
 */
export type BuildingStyle = 'traditional' | 'postwar' | 'suburban' | 'contemporary';

/**
 * A property to value: a schematic house, or a building with the flat highlighted. Only the
 * answers that change its look are given; nothing here comes from the real property.
 */
export interface PropertyParams {
  family: 'building';
  preset: 'immobilier';
  kind: PropertyKind;
  /** Living area, 9–500 m². Sets the footprint of the house, or the facade length of the flat. */
  area: number;
  /** Main rooms, 1–15: windows of the street facade. Default 3. */
  rooms?: number;
  /** House: storeys, 1 (single-storey) to 3. Default 2. Ignored for a flat. */
  storeys?: number;
  /**
   * House: plot area, 0–10 000 m², house included. At most `MAX_DRAWN_PLOT` m² are drawn;
   * see `sceneNotice()`. Default 400. Ignored for a flat.
   */
  plot?: number;
  /** Flat: floor, 0 (ground floor) to 40. The building has at least one storey above. Default 2. Ignored for a house. */
  floor?: number;
  /** Default `suburban`. */
  style?: BuildingStyle;
  /** Balcony: upstairs on a house of two storeys or more, in front of the flat. */
  balcony?: boolean;
  /** Terrace: in front of the house, or a deep balcony in front of the flat. */
  terrace?: boolean;
  /** Garden: lawn and trees on the plot; a lawn in front of the building for a flat. */
  garden?: boolean;
  /** Parking: an attached garage for a house, a parking space beside the building for a flat. */
  parking?: boolean;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type BuildingSceneParams = PropertyParams;

/* ----------------------------------------------------------------- ground */

/** Decking boards (`pine`, `exotic`, `composite`), tiles (`porcelain`), flagstones (`stone`) or exposed-aggregate concrete. */
export type TerraceMaterial = 'pine' | 'exotic' | 'composite' | 'porcelain' | 'stone' | 'concrete';
/** `l-shape`: the front corner on the right of the rectangle is left out (a quarter of its area). */
export type TerraceShape = 'rectangle' | 'l-shape';
export type LawnKind = 'seeded' | 'turf';
export type PathMaterial = 'gravel' | 'pavers' | 'slabs' | 'concrete';

export interface GardenPath {
  /** 1–50 m, from the terrace (or the house) into the garden. At most `MAX_DRAWN_PATH_LENGTH` metres are drawn. */
  length: number;
  /** 0.6–3 m. */
  width: number;
  /** Default `pavers`. */
  material?: PathMaterial;
}

export interface TerraceParams {
  family: 'ground';
  preset: 'terrasse';
  /** Terrace against the facade. Default true; false shows the lawn and the path only. */
  terrace?: boolean;
  /** Along the facade, 1–15 m. */
  length: number;
  /** Projection from the facade, 1–10 m. */
  width: number;
  /** Default `rectangle`. */
  shape?: TerraceShape;
  /** Default `composite`. */
  material?: TerraceMaterial;
  /** Raised deck, more than 60 cm above the garden, on posts or on a masonry base. */
  raised?: boolean;
  /** Railing length along the free edges, 0–60 m (capped to the edges available). */
  railing?: number;
  /** Steps down to the garden, 0–10. */
  steps?: number;
  /** Recessed light points along the edges, 0–20. */
  lights?: number;
  /** Planter box at a corner of the terrace. */
  planter?: boolean;
  /** New lawn in front of the terrace, 0–2 000 m². At most `MAX_DRAWN_LAWN_AREA` m² are drawn. */
  lawn?: number;
  /** Default `seeded`. Turf shows its rolls. */
  lawnKind?: LawnKind;
  /** Garden path, or none. */
  path?: GardenPath | null;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type GroundSceneParams = TerraceParams;

/* ------------------------------------------------------------------- pool */

/** `roman`: a half-round bay with curved steps at one end. `freeform`: a kidney shape. */
export type PoolShape = 'rectangle' | 'rounded' | 'roman' | 'freeform';
/** `flat`: one depth everywhere. `slope`: shallow at the stairs end, deeper at the other end. */
export type PoolBottom = 'flat' | 'slope';
/** Inner finish, which also tints the water. `white`: gelcoat of a one-piece shell. */
export type PoolFinish = 'white' | 'liner-blue' | 'liner-sand' | 'liner-grey' | 'liner-black' | 'membrane' | 'tiles';
/** Safety device: immersion alarm, glass barrier, submerged slatted cover, bar cover or low enclosure. */
export type PoolSafety = 'none' | 'alarm' | 'fence' | 'slatted-cover' | 'bar-cover' | 'enclosure';
export type PoolDeckMaterial = 'concrete' | 'composite' | 'stone';
export type SpaKind = 'freestanding' | 'inground';

export interface SpaParams {
  /** 2–8 seats; drives the size of the tub. */
  seats: number;
  /** Default `freestanding` (rigid tub on a slab). `inground`: sunk in a deck. */
  kind?: SpaKind;
}

export interface PoolParams {
  family: 'pool';
  preset: 'piscine';
  /** Along the facade, 3–12 m, the bay of a roman shape included. */
  length: number;
  /** 2–6 m. */
  width: number;
  /** Default `rectangle`. */
  shape?: PoolShape;
  /** Default `flat` (1.35 m deep). `slope`: 1.10 m to 1.60 m. */
  bottom?: PoolBottom;
  /** Default `white`. */
  finish?: PoolFinish;
  /** Default `none`. */
  safety?: PoolSafety;
  /** Straight steps inside the pool. A roman shape always has its curved steps. */
  stairs?: boolean;
  /** Underwater lights on the back wall. */
  lights?: boolean;
  /** Heat pump next to the plant room. */
  heatPump?: boolean;
  /** Cleaning robot on the floor. */
  robot?: boolean;
  /** Paved surround, 0–50 m², laid as an even band around the coping. */
  deck?: number;
  /** Default `stone`. */
  deckMaterial?: PoolDeckMaterial;
  /** A spa alone instead of the pool. `null` or missing: the pool. */
  spa?: SpaParams | null;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type PoolSceneParams = PoolParams;

/* ------------------------------------------------------------------ union */

export type SceneParams = FrameSceneParams | GlazedSceneParams | FenceSceneParams | BuildingSceneParams
  | GroundSceneParams
  | PoolSceneParams;

/** Params type matching a given preset. */
export type ParamsFor<P extends ScenePreset> = Extract<SceneParams, { family: P['family']; preset: P['preset'] }>;

export type SceneView = 'default' | 'top' | 'front';

export interface SceneStats {
  /** Draw calls of the last rendered frame, shadow and transmission passes included. */
  drawCalls: number;
  /** Highest draw-call count of any frame since the scene was mounted. */
  peakDrawCalls: number;
  triangles: number;
  /** Live GPU resources (`renderer.info.memory`). */
  geometries: number;
  textures: number;
  pixelRatio: number;
  /** Frames rendered since the scene was mounted (render on demand). */
  frames: number;
}

export interface SceneOptions {
  /**
   * Weak-device mode: pixel ratio capped at 1.5, 512 px shadows, glass as a
   * plain transparent material (no transmission pass). Default: `isLowPowerDevice()`.
   */
  lowPower?: boolean;
  /** Skip animations and jump to the final state. Default: `prefers-reduced-motion`. */
  reducedMotion?: boolean;
  /** Orbit controls (drag to rotate, pinch / wheel to zoom). Default true. */
  interactive?: boolean;
  /** Wheel zoom. Turn off when the canvas sits in a scrolling page. Default true. */
  wheelZoom?: boolean;
  /** Page background behind the scene. Default `#eef2f5`. */
  background?: HexColor;
  /** Called when the WebGL context is lost (the scene stops rendering) or restored. */
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface SceneHandle {
  /** Idempotent and cheap; call it on every form change. */
  update(params: SceneParams): void;
  /** PNG of the current view (for the PDF and the lead). */
  snapshot(): Promise<Blob>;
  setView?(view: SceneView): void;
  /** Renderer counters of the last frame (budget checks, test bench). */
  getStats?(): SceneStats;
  /** Frees geometries, materials, textures and listeners. The canvas can be reused. */
  dispose(): void;
}
