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
  | { family: 'energy'; preset: 'house-energy' | 'floorplan' | 'roof' }
  | { family: 'building'; preset: 'immobilier' }
  | { family: 'ground'; preset: 'terrasse' }
  | { family: 'pool'; preset: 'piscine' }
  | { family: 'interior'; preset: 'joinery' | 'kitchen' | 'bathroom' }
  | { family: 'roof'; preset: 'toiture' }
  | { family: 'volume'; preset: 'extension' };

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
  /** Along the facade, 2–8 m. */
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
  /** Rain and wind sensors on the front beam. Default false. */
  sensors?: boolean;
  /** What the posts stand on: the terrace that is already there, a slab cast for them, or a concrete pad each. Default `terrace`. */
  base?: 'terrace' | 'slab' | 'pads';
  /** Solar hour, 6–20, drives the sun direction and the cast shadow. Default 15. */
  timeOfDay?: number;
}

export type CarportMaterial = 'aluminium' | 'wood' | 'steel';
/** `insulated`: sandwich panels, two steel skins around a foam core. */
export type CarportRoof = 'polycarbonate' | 'steel-deck' | 'insulated' | 'solar';
/** `yard`: the hard ground that is already there. */
export type CarportFloor = 'yard' | 'gravel' | 'concrete' | 'pavers';
/** `wall`: one house wall on the left side. `between-walls`: walls on both sides, no posts. */
export type CarportMount = 'freestanding' | 'wall' | 'between-walls';
export type VehicleKind = 'car' | 'van';

export interface CarportParams {
  family: 'frame';
  preset: 'carport';
  /** Across the parking bays, 2.5–8 m. */
  width: number;
  /** Along the vehicles, 4.5–8 m. */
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
  /** Ground under the roof. Default `gravel`. */
  floor?: CarportFloor;
  /** Two LED battens on the front beam and their motion detector. Default false. */
  led?: boolean;
  /** Gutter along the low edge of the roof, and its downpipe. Default false. */
  gutter?: boolean;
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
  /** `existing`: the slab that is already there. `slab`: cast for the project. Default `existing`. */
  floor?: 'existing' | 'slab';
  /** Tiles laid on the slab. Default false. */
  tiles?: boolean;
  /** Panes of the walls: clear, tinted against the sun, or triple. Default `double`. */
  glazing?: 'double' | 'solar' | 'triple';
  /** Fabric blinds under the glazed bays of the roof: none under solid panels. Default false. */
  blinds?: boolean;
  /** Roller shutters outside the glazed sides, drawn partly down. Default false. */
  shutters?: boolean;
  /** Radiators against the wall of the house, 0–3. Default 0. */
  radiators?: number;
  /** Spotlights under the rafters. Default false. */
  spots?: boolean;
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
  /** Opens by itself: arms or a drive on the leaves, and a flashing light. Default false. */
  motor?: boolean;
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
  /** Privacy strips woven into a mesh panel. Default false. */
  privacyStrips?: boolean;
  /** Vehicle gate. `null` or missing: no gate. */
  gate?: GateParams | null;
  /** Pedestrian gate ("portillon") next to the vehicle gate, or alone. */
  pedestrianGate?: boolean;
  /** Masonry pillars around the gates (otherwise metal posts). Default true. */
  pillars?: boolean;
  /** Concrete plates, 25 cm high, between the posts under the panels. Default false. */
  basePlates?: boolean;
  /** Land that rises away from the gates: the panels climb it in steps ("redans"). Default false. */
  slope?: boolean;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type FenceSceneParams = FenceParams;

/* ----------------------------------------------------------------- energy */

export type HousingKind = 'house' | 'apartment';
export type HeatEmitter = 'radiators' | 'underfloor';
/** Heating replaced by the heat pump, drawn greyed out ("to remove"). */
export type OldHeating = 'none' | 'boiler' | 'tank' | 'boiler-and-tank';

/**
 * Cutaway house with an air-to-water heat pump: outdoor unit on its pad, hot-water tank and
 * indoor module, suggested emitters, and the distance from the outdoor unit to the property line.
 */
export interface HouseEnergyParams {
  family: 'energy';
  preset: 'house-energy';
  /** Heated floor area, 40–300 m². Drives the footprint (two storeys beyond 130 m², ground floor drawn). */
  floorArea: number;
  /** Default `house`. An apartment gets a balcony carrying the outdoor unit, and no property line. */
  housing?: HousingKind;
  /** Default `radiators`. */
  emitters?: HeatEmitter;
  /** Domestic hot-water tank. Default true. */
  hotWaterTank?: boolean;
  /** `split`: outdoor unit and indoor module; `monobloc`: everything outdoors. Default `split`. */
  unitType?: 'split' | 'monobloc';
  /** Heating power, 2–30 kW: one fan up to 11 kW, two beyond. Default 8. */
  powerKw?: number;
  /** Default `none`. */
  oldHeating?: OldHeating;
  /** Small buffer tank beside the hot-water tank. Default false. */
  bufferTank?: boolean;
  /** Outdoor unit to property line, 1–15 m (noise). Default 4. */
  neighbourDistance?: number;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

/** Indoor units of an air-to-air heat pump or air conditioner. `ducted`: one hidden unit, an outlet per room. */
export type IndoorUnitKind = 'wall' | 'console' | 'cassette' | 'ducted';
export type OutdoorPlacement = 'ground' | 'wall' | 'balcony' | 'roof';

export interface FloorplanRoom {
  /** Floor area, 5–60 m². */
  area: number;
  /** Power of the room's indoor unit, 2–7 kW: drives the unit width. Default from the area (about 0,11 kW per m²). */
  kw?: number;
}

/**
 * Floor plan (rooms extruded to a cut height) with an air-to-air heat pump or air conditioner:
 * an indoor unit per room on its back wall, an outdoor unit per group of four rooms on the right
 * side, and the refrigerant lines between them.
 */
export interface FloorplanParams {
  family: 'energy';
  preset: 'floorplan';
  /** 1–8 rooms with their exact areas: one row up to 4 rooms, two rows beyond (one outdoor unit per row). */
  rooms: FloorplanRoom[];
  /** Default `wall`. */
  unitKind?: IndoorUnitKind;
  /** Default `ground`. */
  outdoor?: OutdoorPlacement;
  /** Lines inside the walls (copper on the wall tops) instead of a white trunking. Default false. */
  concealedLines?: boolean;
  /** Line length, 1–30 m: moves an outdoor unit on the ground away from the wall (4 m at most drawn). Default 5. */
  lineLength?: number;
  /** Indoor units in anthracite (design range). Default false. */
  darkUnits?: boolean;
  /** Default `house`. An apartment stands on a paved floor instead of a lawn. */
  housing?: HousingKind;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type RoofShape = 'gable' | 'hip' | 'flat' | 'shed';
/** Direction the equipped roof face looks at. `south-east`: also stands for south-west. */
export type RoofFacing = 'south' | 'south-east' | 'east-west';

/**
 * House with a parametric roof and photovoltaic modules laid out on its best face, with margins
 * (`solarLayout` of the carport; a hip face is a trapezoid). A ground arrow points south.
 */
export interface RoofParams {
  family: 'energy';
  preset: 'roof';
  /** Default `gable`. */
  roofShape?: RoofShape;
  /** Area of the equipped face, 10–80 m² (the whole roof when flat). Default 30. */
  panArea?: number;
  /** Roof pitch, 0–45°. Ignored when flat (modules on 10° frames). Default 30. */
  pitch?: number;
  /** Side that the modules look at: the house turns with them. Default `south`. */
  facing?: RoofFacing;
  /** Covering of a pitched roof. Default: clay tiles. */
  covering?: RoofCovering | null;
  /** Exact number of modules, laid out in centred rows, as many as the face can carry. Default: the face is filled. */
  modules?: number | null;
  /** Black cells in a black frame instead of blue ones in an aluminium frame. Default false. */
  blackModules?: boolean;
  /** Storage battery against the side wall. Default false. */
  battery?: boolean;
  /** Scaffolding in front of the equipped side, up to the eave. Default false. */
  scaffold?: boolean;
  /** Mesh around the modules that keeps the birds out. Default false. */
  birdGuard?: boolean;
  /** Arrow on the ground that points south. Default true. */
  southArrow?: boolean;
  /** Solar hour, 6–20. Default 13. */
  timeOfDay?: number;
}

export type EnergySceneParams = HouseEnergyParams | FloorplanParams | RoofParams;

/* --------------------------------------------------------------- building */

/** `house`: a detached house on its plot. `apartment`: one flat, highlighted in its building. */
export type PropertyKind = 'house' | 'apartment';
/**
 * Look of the building, from its construction period: `traditional` (before 1948),
 * `postwar` (1948–1974), `suburban` (1975–2012), `contemporary` (after 2012).
 */
export type BuildingStyle = 'traditional' | 'postwar' | 'suburban' | 'contemporary';
export type PropertyParking = 'garage' | 'space' | 'both';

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
  /** Flat: nothing above it but the roof, whatever its floor. Default false. */
  topFloor?: boolean;
  /** Default `suburban`. */
  style?: BuildingStyle;
  /** Balcony: upstairs on a house of two storeys or more, in front of the flat. */
  balcony?: boolean;
  /** Terrace: in front of the house, or a deep balcony in front of the flat. */
  terrace?: boolean;
  /** Garden: lawn and trees on the plot; a lawn in front of the building for a flat. */
  garden?: boolean;
  /**
   * Parking. `true`: for a house, an attached garage and a car on its drive; for a flat, a space
   * beside the building. Or exactly what goes with it: a closed `garage` (for a flat, a box beside
   * the building), an open `space` with its car, `both`.
   */
  parking?: boolean | PropertyParking;
  /** House: a small outbuilding at the end of the garden, when the plot has room for it. Ignored for a flat. */
  outbuilding?: boolean;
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
  /** Channel drain along the facade, under a grating, 5 m at most. Default false. */
  drain?: boolean;
  /** Low deck laid on a concrete slab that shows around it, instead of the ground. Default false. */
  slab?: boolean;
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

/* --------------------------------------------------------------- interior */

/** `window` sits on a sill; the others stand on the floor. `shutter`: a roller shutter alone, on an existing window. */
export type JoineryKind = 'window' | 'french-window' | 'bay' | 'entrance-door' | 'shutter';
/** `tilt-turn` is drawn tilted, `pocket` slides into the wall. Doors always open as `casement`. */
export type JoineryOpening = 'casement' | 'tilt-turn' | 'sliding' | 'fixed' | 'pocket';
/** `mixed`: aluminium outside, wood inside. */
export type JoineryMaterial = 'pvc' | 'aluminium' | 'wood' | 'mixed';
/** `acoustic` and `security` use a thicker laminated pane. */
export type JoineryGlazing = 'double' | 'triple' | 'acoustic' | 'security';
export type ShutterDrive = 'manual' | 'electric' | 'solar';

export interface JoineryItem {
  kind: JoineryKind;
  /** Identical units, 1–20: at most 4 drawn per item and 8 in all. */
  count: number;
  /** Width, 0.4–4 m. Default from the kind. */
  width?: number;
  /** Height, 0.4–2.6 m. Default from the kind. */
  height?: number;
  /** Default `casement` (`sliding` for a bay). Ignored for doors and shutters. */
  opening?: JoineryOpening;
}

/**
 * Facade of a two-storey house in 2.5D, with the chosen windows, French windows, bays, entrance
 * door and roller shutters set in it: frames with their leaves, glazing, sills and shutter boxes.
 */
export interface JoineryParams {
  family: 'interior';
  preset: 'joinery';
  /** 1–5 items, one per kind, in the order of the form. */
  items: JoineryItem[];
  /** Default `pvc`. */
  material?: JoineryMaterial;
  /** Outside colour. Default white. */
  color?: HexColor;
  /** Inside colour (two-tone joinery). Default: the outside colour, wood for `mixed`. */
  innerColor?: HexColor;
  /** Default `double`. */
  glazing?: JoineryGlazing;
  /** Roller shutters on the glazed items, or none. Default `none`. */
  shutter?: ShutterDrive | 'none';
  /** Drive of the stand-alone shutters (`shutter` items). Default `electric`. */
  shutterOnlyDrive?: ShutterDrive;
  /** Opening of the leaves, 0–1 (animated). Default 0.5. */
  openAmount?: number;
  /** Lowered part of the shutter aprons, 0–1 (animated). Default 0.3. */
  shutterClosure?: number;
  /** Solar hour, 6–20. Default 11. */
  timeOfDay?: number;
}

/** `galley`: two facing runs. `peninsula`: a run without a wall, at the end of the back run. */
export type KitchenLayout = 'straight' | 'l-shape' | 'u-shape' | 'galley' | 'island' | 'peninsula';
export type KitchenWallUnits = 'none' | 'partial' | 'full';
/** `solid-wood`: frame-and-panel fronts. `lacquer`: glossy. */
export type KitchenFronts = 'melamine' | 'laminate' | 'lacquer' | 'solid-wood';
export type KitchenWorktop = 'laminate' | 'wood' | 'quartz' | 'granite' | 'ceramic';
export type KitchenAppliances = 'none' | 'essential' | 'comfort' | 'premium';
/** What the island top carries. */
export type KitchenIsland = 'plain' | 'sink' | 'hob';

/**
 * Kitchen in a room cut open at the front: base units filled with standard widths (as many
 * 60 cm as possible, then one adjusting unit), wall units, tall columns at the end of the last
 * wall run, a continuous worktop through the corners, appliances as blocks, an island.
 */
export interface KitchenParams {
  family: 'interior';
  preset: 'kitchen';
  /** Default `l-shape`. */
  layout?: KitchenLayout;
  /** Main wall, 1.8–6 m. Default 3.6. */
  wallA?: number;
  /** Second wall (L, U, galley) or peninsula length, 1.8–6 m. Default 2.4. */
  wallB?: number;
  /** Third wall (U), 1.8–6 m. Default 2.4. */
  wallC?: number;
  /** Default `partial` (half of each wall run). */
  wallUnits?: KitchenWallUnits;
  /** Tall columns, 0–4, as many as fit. Default 1. */
  columns?: number;
  /** Default `plain`. Island layout only. */
  island?: KitchenIsland;
  /** An island in front of a straight, L or U kitchen (the `island` layout always has one). Default false. */
  withIsland?: boolean;
  /** Longest an added island is drawn, 1.2 to 3 m. Default 2.4. */
  islandMax?: number;
  /** Bar handles on the fronts. Default true; false draws plain fronts, the oven keeps its own. */
  handles?: boolean;
  /** Default `melamine`. */
  fronts?: KitchenFronts;
  /** Front colour. Default white. */
  frontColor?: HexColor;
  /** Default `laminate`. */
  worktop?: KitchenWorktop;
  /** Default `comfort`. */
  appliances?: KitchenAppliances;
  /** Splashback panel between the worktop and the wall units. Default false. */
  splashback?: boolean;
  /** New floor covering (tiles drawn). Default false. */
  newFloor?: boolean;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

/** `attic`: a low back wall under a sloping roof. `l-shape`: a corner cut out at the front right. */
export type BathroomShape = 'rectangle' | 'l-shape' | 'attic';
/** `walk-in`: level-access shower. `low-tray`: extra-flat tray. `safe-shower`: low tray with a pivot door. */
export type BathroomBathing = 'walk-in' | 'low-tray' | 'safe-shower' | 'bathtub' | 'both';
export type BathroomWalls = 'tiles' | 'panels' | 'paint';
export type BathroomFloor = 'tiles' | 'vinyl';
export type BathroomRange = 'essential' | 'comfort' | 'premium';
/** `raised`: on the floor, its seat 10 cm higher. */
export type BathroomWc = 'wall-hung' | 'raised' | 'floor' | 'none';
/** `wc-bar`: one bar by the WC; `grab-bars`: there, and in the shower or over the bath. */
export type BathroomSafety = 'seat' | 'grab-bars' | 'wc-bar' | 'pivot-door' | 'thermostatic' | 'non-slip';

/**
 * Bathroom cut open at the front: walls with a door and a window, fittings placed on fixed
 * templates along the walls (bathing in the back left corner, then basins and WC), tiled or
 * panelled walls, and the bathtub that a shower replaces drawn as a ghost (before / after).
 */
export interface BathroomParams {
  family: 'interior';
  preset: 'bathroom';
  /** Floor area, 2–15 m². Default 6. */
  area?: number;
  /** Default `rectangle`. */
  shape?: BathroomShape;
  /** Default `low-tray`. */
  bathing?: BathroomBathing;
  /** The shower replaces a bathtub: the bathtub is drawn as a ghost. Default false. */
  replacedBathtub?: boolean;
  /** Default false. */
  doubleBasin?: boolean;
  /** Default `floor`. */
  wc?: BathroomWc;
  /** Default `tiles`. */
  walls?: BathroomWalls;
  /** Default `tiles`. */
  floor?: BathroomFloor;
  /** Default `comfort`. */
  range?: BathroomRange;
  /** Safety equipment, each at most once. Default none. */
  safety?: BathroomSafety[];
  /** Chrome towel radiator on a free part of a wall. Default false. */
  towelRail?: boolean;
  /** Solar hour, 6–20. Default 11. */
  timeOfDay?: number;
}

export type InteriorSceneParams = JoineryParams | KitchenParams | BathroomParams;

/* ------------------------------------------------------------------ roof */

export type RoofingShape = 'gable' | 'hip' | 'shed' | 'flat' | 'complex';
export type RoofCovering = 'clay-tile' | 'concrete-tile' | 'slate' | 'metal' | 'shingle';
export type RoofInsulation = 'none' | 'sarking' | 'under-rafters';

/**
 * A house seen from the front right, its roof drawn in full: faces with their covering courses
 * (seams for metal), ridge and hip caps, gutters, roof windows, dormers and chimneys. The cutaway
 * opens the right end of the front face on the layers: rafters, insulation, underlay, battens, tiles.
 */
export interface RoofingParams {
  family: 'roof';
  preset: 'toiture';
  /** Default `gable`. `complex`: a main gable roof and a lower wing, with valleys. */
  shape?: RoofingShape;
  /** Ground area under the roof, 10–600 m². Default 100. */
  groundArea?: number;
  /** Roof pitch, 15–50°. Ignored when flat. Default 35. */
  pitch?: number;
  /** Default `clay-tile`. Ignored when flat (waterproofing membrane). */
  covering?: RoofCovering;
  /** Tint of the covering, or the usual colour of the material. */
  coverColor?: HexColor | null;
  /** Storeys under the roof, 1–3. Default 2. */
  storeys?: number;
  /** Roof windows, 0–10. Default 0. */
  roofWindows?: number;
  /** Dormers on the front face, 0–6 (pitched roofs). Default 0. */
  dormers?: number;
  /** Chimneys, 0–4. Default 0. */
  chimneys?: number;
  /** Gutters and downpipes. Default true. */
  gutters?: boolean;
  /** Insulation shown in the cutaway. Default `none`. */
  insulation?: RoofInsulation;
  /** Share of the layer cutaway opened in the front face, 0–1 (animated). Ignored when flat. Default 0. */
  cutaway?: number;
  /** Solar hour, 6–20. Default 14. */
  timeOfDay?: number;
}

export type RoofSceneParams = RoofingParams;

/* ---------------------------------------------------------------- volume */

export type ExtensionKind = 'ground-floor' | 'raised-storey' | 'garage' | 'glazed-room' | 'timber-house';
export type ExtensionRoof = 'flat' | 'shed' | 'gable';
export type ExtensionCladding = 'timber' | 'render';

/**
 * A generic house (a box and a two-face roof) and a parametric extension: a ground-floor volume
 * against its right side, a storey added on top, an attached garage, a glazed room, or a whole
 * timber-frame house. Bays are separate panels laid on the facade.
 */
export interface ExtensionParams {
  family: 'volume';
  preset: 'extension';
  /** Default `ground-floor`. */
  kind?: ExtensionKind;
  /** Created floor area, 5–200 m² (the whole house for `timber-house`). Default 25. */
  area?: number;
  /** Floor area of the existing house, 30–400 m². Ignored for `timber-house`. Default 100. */
  houseArea?: number;
  /** Roof of the extension. Default `flat`. */
  roof?: ExtensionRoof;
  /** Default `timber`. */
  cladding?: ExtensionCladding;
  /** Planted flat roof. Default false. */
  greenRoof?: boolean;
  /** Glazed bays on the extension, 0–4. Default 1. */
  bays?: number;
  /** Wide sliding bays instead of windows. Default true. */
  wideBays?: boolean;
  /** Solar hour, 6–20. Default 15. */
  timeOfDay?: number;
}

export type VolumeSceneParams = ExtensionParams;

/* ------------------------------------------------------------------ union */

export type SceneParams = FrameSceneParams | GlazedSceneParams | FenceSceneParams | EnergySceneParams | BuildingSceneParams
  | GroundSceneParams
  | PoolSceneParams
  | InteriorSceneParams
  | RoofSceneParams
  | VolumeSceneParams;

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
  /**
   * `studio`: light from a drawn sky, surface textures, a lawn that fades into `background` and trees
   * behind the product. `plain` (default): flat colours, for the smallest devices and for tests.
   */
  look?: 'plain' | 'studio';
  /** Trees and shrubs around an outdoor scene in the `studio` look (default true). */
  trees?: boolean;
  /** In the `studio` look, the scene stands on a block of land, like an architect's model, in front of the plain page. */
  land?: boolean;
  /**
   * In the `studio` look, the model is staged: it can build itself piece by piece (`build`), open to show
   * its layers (`explode`), and what a choice adds comes in instead of appearing. Off by default.
   */
  staging?: boolean;
  /**
   * First picture of a staged scene: `play` builds the model at once, `wait` shows the empty land until
   * `build()` or `setProgress()`. Default: the finished model. Without effect with `reducedMotion`.
   */
  intro?: 'play' | 'wait';
  /** Called after each picture that is drawn: the page puts its labels in place, see `anchors()`. */
  onDraw?: () => void;
  /**
   * Page background behind the scene. Default `#eef2f5`. `transparent`: a `studio` model on its block of `land`
   * is cut out, and whatever the page draws under the canvas shows around it.
   */
  background?: HexColor | 'transparent';
  /** Called when the WebGL context is lost (the scene stops rendering) or restored. */
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

/** Point of a layer of the model on screen, in CSS pixels from the corner of the canvas. */
export interface LayerAnchor {
  /** Name of the layer, see `staging/layers.ts`. */
  id: string;
  x: number;
  y: number;
  /** Other pieces stand in front of all of it. */
  hidden?: boolean;
}

/** Edge of some layers of the model on screen, for a page that lets the client pull it. */
export interface LayerEdge {
  /** Middle of the edge, in CSS pixels from the corner of the canvas. */
  x: number;
  y: number;
  /** How far one more metre goes on screen, in CSS pixels. */
  dx: number;
  dy: number;
  /** The model grows on both sides at once: the edge moves by half of what is added. */
  centred: boolean;
  /** Metres between this edge and the opposite one. */
  size: number;
}

/** Turn of a layer in the works, as shares of their time. */
export interface LayerStep {
  id: string;
  from: number;
  to: number;
}

/** Bands of the canvas covered by the page, in CSS pixels. */
export interface SceneInsets {
  top: number;
  bottom: number;
  left?: number;
  right?: number;
}

export interface SceneHandle {
  /** Idempotent and cheap; call it on every form change. */
  update(params: SceneParams): void;
  /** PNG of the current view (for the PDF and the lead). */
  snapshot(): Promise<Blob>;
  setView?(view: SceneView): void;
  /**
   * Bands of the canvas covered by the page (view buttons on top, figures at the bottom, labels on the
   * sides): the product is framed between them. They never take more than half the height, or the width.
   * Negative: the picture runs over that side by as much, for a closer look.
   */
  setInsets?(insets: SceneInsets): void;
  /** Staged scenes: builds the model piece by piece, from the empty land. */
  build?(): void;
  /** Staged scenes: puts the works at a given point, 0 to 1. `led`: the camera follows. */
  setProgress?(progress: number, led?: boolean): void;
  /**
   * Staged scenes: opens the model layer by layer, or closes it. A number opens it that far at once, 0 to 1,
   * for a page that leads it; the camera follows unless `led` is false.
   */
  explode?(open: boolean | number, led?: boolean): void;
  /** Staged scenes: leans over the model, in degrees, after the pointer or the page. */
  lean?(azimuth: number, polar: number): void;
  /** Staged scenes: keeps the colours of these layers only. Null: all of them. */
  highlight?(layers: readonly string[] | null): void;
  /** Staged scenes: where each layer of the project is on screen, by its right end or its left one. */
  anchors?(side?: 'left' | 'right'): LayerAnchor[];
  /** Staged scenes: the layers in the order of the works, with their turns. */
  steps?(): LayerStep[];
  /** Staged scenes: where the right side (`x`) or the front (`z`) of these layers is on screen. */
  edge?(layers: readonly string[], axis: 'x' | 'z'): LayerEdge | null;
  /** Staged scenes: the client is pulling the model by an edge, the camera waits. */
  hold?(on: boolean): void;
  /** Renderer counters of the last frame (budget checks, test bench). */
  getStats?(): SceneStats;
  /** Frees geometries, materials, textures and listeners. The canvas can be reused. */
  dispose(): void;
}

/* --------------------------------------------------------------- showcase */

/** A place where the story of the property stops: what it shows there, and what the way to it has built. */
export interface ShowcaseStop {
  /** Domains to frame there; the whole property without any. */
  look?: readonly string[];
  /** Angles of the camera, those that show the first domain best without them. */
  azimuth?: number;
  polar?: number;
  /** Metres left free around the domains. */
  room?: number;
  /** Domains built on the way to this stop, one after the other; also `murs`, `interieur` and `jardin`. */
  builds?: readonly string[];
  /** The roof is lifted, and the rooms show. */
  roofless?: boolean;
  /** Evening, 0 to 1. */
  dusk?: number;
  /** Only for the first stop: everything is there, then goes back to the bare land on the way to the second one. */
  built?: boolean;
}

export interface ShowcaseOptions extends Pick<SceneOptions, 'reducedMotion' | 'lowPower' | 'onDraw' | 'onContextLost' | 'onContextRestored'> {
  story: readonly ShowcaseStop[];
  /** Page background behind the property. Default `#eef2f5`. */
  background?: HexColor;
  /** Where the story starts, 0 by default. */
  at?: number;
  /** Colour of the page around the property once the evening has fallen. */
  nightBackground?: string;
}

export interface ShowcaseLabel extends LayerAnchor {
  /** How much of the domain is there, 0 to 1. */
  built: number;
}

export interface ShowcaseHandle {
  /** Goes to a point of the story: 2.4 is on the way from the third stop to the fourth one. `now`: at once. */
  go(at: number, now?: boolean): void;
  /** Leans over the property, in degrees: after the pointer, or a finger. */
  lean(azimuth: number, polar: number): void;
  /** Where the story is on screen. */
  readonly at: number;
  /** Each domain on screen, in CSS pixels from the corner of the canvas. */
  labels(): ShowcaseLabel[];
  /** Domain under a point of the canvas. */
  pick(x: number, y: number): string | null;
  /** Keeps the colours of these domains only. Null: those of all of them. */
  highlight(domains: readonly string[] | null): void;
  setInsets(insets: SceneInsets): void;
  snapshot(): Promise<Blob>;
  getStats(): SceneStats;
  dispose(): void;
}
