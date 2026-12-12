/**
 * Adapter between the form answers (field ids of the trade templates, in French)
 * and the `SceneParams` of `@e3d/scene3d` (typed per family, in English).
 *
 * This is the only place that knows both vocabularies. It never throws on an
 * unknown option: the parameter is left out and the scene falls back to its default.
 */
import { climRooms, departmentFromPostcode, normalizeInput, pacHeatingPower, ralHex } from '@e3d/core';
import type { EstimatorInput, TradeTemplate } from '@e3d/core';
import type {
  CarportParams,
  FenceParams,
  FloorplanParams,
  GardenPath,
  GateParams,
  HeatEmitter,
  HexColor,
  HouseEnergyParams,
  HousingKind,
  IndoorUnitKind,
  OldHeating,
  OutdoorPlacement,
  PergolaParams,
  PergolaSide,
  PoolParams,
  RoofFacing,
  RoofParams,
  RoofShape,
  PropertyParams,
  SceneParams,
  ScenePreset,
  SideClosure,
  SpaParams,
  TerraceParams,
  VerandaParams,
} from '@e3d/scene3d';

type Values = Readonly<Record<string, unknown>>;

function text(values: Values, id: string): string | undefined {
  const value = values[id];
  return typeof value === 'string' ? value : undefined;
}

function number(values: Values, id: string): number | undefined {
  const value = values[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function list(values: Values, id: string): string[] {
  const value = values[id];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** Value of `table[key]`, or undefined for an unknown key (never an inherited property). */
function pick<T>(table: Readonly<Record<string, T>>, key: string | undefined): T | undefined {
  return key !== undefined && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/** Drops the keys whose value is undefined, so that the scene applies its own defaults. */
function compact<T extends object>(params: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) if (value !== undefined) out[key] = value;
  return out as T;
}

function colorOf(values: Values, id = 'ral'): HexColor | undefined {
  const option = text(values, id);
  return option === undefined ? undefined : (ralHex(option).toLowerCase() as HexColor);
}

/* ---------------------------------------------------------------- pergola */

const PERGOLA_ROOF: Record<string, NonNullable<PergolaParams['roof']>> = {
  bioclimatique: 'louvers',
  'alu-toit-fixe': 'fixed',
  'toile-retractable': 'canvas',
  bois: 'wood',
};
const PERGOLA_MOUNT: Record<string, NonNullable<PergolaParams['mount']>> = {
  adossee: 'wall',
  autoportee: 'freestanding',
};
const PERGOLA_CLOSURE: Record<string, SideClosure> = {
  aucune: 'none',
  'store-zip': 'zip-screen',
  'vitrage-coulissant': 'glass',
  claustra: 'slats',
};
/** The template closes the lateral sides first, then the front. */
const PERGOLA_CLOSING_ORDER: readonly PergolaSide[] = ['left', 'right', 'front'];

function pergola(values: Values): PergolaParams {
  const closure = pick(PERGOLA_CLOSURE, text(values, 'fermeture')) ?? 'none';
  const closedCount = Math.max(0, Math.min(PERGOLA_CLOSING_ORDER.length, Math.round(number(values, 'cotesFermes') ?? 0)));
  const sides: Partial<Record<PergolaSide, SideClosure>> = {};
  if (closure !== 'none') {
    for (const side of PERGOLA_CLOSING_ORDER.slice(0, closedCount)) sides[side] = closure;
  }
  const options = list(values, 'options');
  return compact<PergolaParams>({
    family: 'frame',
    preset: 'pergola',
    width: number(values, 'largeur') ?? 4,
    depth: number(values, 'avancee') ?? 3,
    height: number(values, 'hauteur') ?? 2.5,
    roof: pick(PERGOLA_ROOF, text(values, 'type')),
    mount: pick(PERGOLA_MOUNT, text(values, 'implantation')),
    color: colorOf(values),
    sides,
    led: options.includes('led'),
    heater: options.includes('chauffage-infrarouge'),
  });
}

/* ---------------------------------------------------------------- carport */

const CARPORT_VEHICLES: Record<string, Pick<CarportParams, 'vehicles' | 'vehicleKind'>> = {
  '1-vehicule': { vehicles: 1, vehicleKind: 'car' },
  '2-vehicules': { vehicles: 2, vehicleKind: 'car' },
  '3-vehicules': { vehicles: 3, vehicleKind: 'car' },
  'camping-car': { vehicles: 1, vehicleKind: 'van' },
};
const CARPORT_MATERIAL: Record<string, NonNullable<CarportParams['material']>> = {
  alu: 'aluminium',
  bois: 'wood',
  acier: 'steel',
};
const CARPORT_ROOF: Record<string, NonNullable<CarportParams['roof']>> = {
  polycarbonate: 'polycarbonate',
  'bac-acier': 'steel-deck',
  solaire: 'solar',
};
const CARPORT_MOUNT: Record<string, NonNullable<CarportParams['mount']>> = {
  autoporte: 'freestanding',
  adosse: 'wall',
  'entre-murs': 'between-walls',
};

function carport(values: Values): CarportParams {
  const options = list(values, 'options');
  const vehicles = pick(CARPORT_VEHICLES, text(values, 'vehicules'));
  return compact<CarportParams>({
    family: 'frame',
    preset: 'carport',
    width: number(values, 'largeur') ?? 6,
    depth: number(values, 'profondeur') ?? 5,
    height: number(values, 'hauteur') ?? 2.3,
    material: pick(CARPORT_MATERIAL, text(values, 'materiau')),
    roof: pick(CARPORT_ROOF, text(values, 'toit')),
    mount: pick(CARPORT_MOUNT, text(values, 'implantation')),
    vehicles: vehicles?.vehicles,
    vehicleKind: vehicles?.vehicleKind,
    color: colorOf(values),
    sideWalls: options.includes('parois-laterales') ? { left: true, right: true } : undefined,
    noCenterPost: options.includes('sans-poteau-central'),
  });
}

/* ---------------------------------------------------------------- veranda */

const VERANDA_SHAPE: Record<string, NonNullable<VerandaParams['shape']>> = {
  rectangulaire: 'rectangle',
  'en-l': 'l-shape',
  'pan-coupe': 'cut-corner',
};
const VERANDA_ROOF: Record<string, NonNullable<VerandaParams['roof']>> = {
  verre: 'glass',
  polycarbonate: 'polycarbonate',
  'toit-plein-isole': 'insulated',
  mixte: 'mixed',
};
const VERANDA_STRUCTURE: Record<string, NonNullable<VerandaParams['structure']>> = {
  alu: 'aluminium',
  pvc: 'pvc',
  bois: 'wood',
  acier: 'steel',
};
const VERANDA_OPENING: Record<string, NonNullable<VerandaParams['opening']>> = {
  coulissant: 'sliding',
  galandage: 'pocket',
  frappe: 'hinged',
};

function veranda(values: Values): VerandaParams {
  return compact<VerandaParams>({
    family: 'glazed',
    preset: 'veranda',
    width: number(values, 'largeur') ?? 5,
    depth: number(values, 'avancee') ?? 3.5,
    shape: pick(VERANDA_SHAPE, text(values, 'forme')),
    roof: pick(VERANDA_ROOF, text(values, 'toit')),
    structure: pick(VERANDA_STRUCTURE, text(values, 'structure')),
    color: colorOf(values),
    leaves: number(values, 'vantaux'),
    opening: pick(VERANDA_OPENING, text(values, 'ouvertures')),
  });
}

/* ---------------------------------------------------------------- clôture */

const FENCE_TYPE: Record<string, NonNullable<FenceParams['type']>> = {
  'grillage-rigide': 'mesh-panel',
  'alu-lames': 'aluminium-slats',
  bois: 'wood',
  composite: 'composite',
  'muret-grille': 'wall-railing',
};
const GATE_KIND: Record<string, GateParams['kind']> = {
  battant: 'swing',
  coulissant: 'sliding',
  // A cantilever gate slides too: the scene has no separate drawing for it.
  autoportant: 'sliding',
};
const GATE_STYLE: Record<string, NonNullable<GateParams['style']>> = {
  plein: 'solid',
  ajoure: 'open',
  'semi-ajoure': 'semi-open',
  // Contemporary gates are drawn with full horizontal slats.
  contemporain: 'solid',
};
const FENCE_PROJECTS: Record<string, { gate: boolean; fence: boolean }> = {
  portail: { gate: true, fence: false },
  cloture: { gate: false, fence: true },
  'les-deux': { gate: true, fence: true },
};

function fence(values: Values): FenceParams {
  const project = pick(FENCE_PROJECTS, text(values, 'projet')) ?? { gate: true, fence: true };
  const gate: GateParams | null = project.gate
    ? compact<GateParams>({
        kind: pick(GATE_KIND, text(values, 'ouverture')) ?? 'swing',
        width: number(values, 'largeurPortail') ?? 3.5,
        style: pick(GATE_STYLE, text(values, 'stylePortail')),
      })
    : null;
  return compact<FenceParams>({
    family: 'fence',
    preset: 'cloture',
    length: project.fence ? (number(values, 'longueur') ?? 20) : 0,
    height: number(values, 'hauteur') ?? 1.5,
    type: project.fence ? pick(FENCE_TYPE, text(values, 'typeCloture')) : undefined,
    color: colorOf(values),
    gate,
    pedestrianGate: values['portillon'] === true,
    // Existing or to be built: masonry pillars stand around the gate in both cases.
    pillars: project.gate ? true : undefined,
  });
}

/* ------------------------------------------------------------ PAC air/eau */

const PAC_HOUSING: Record<string, HousingKind> = {
  maison: 'house',
  appartement: 'apartment',
};
const PAC_EMITTERS: Record<string, HeatEmitter> = {
  'radiateurs-fonte-acier': 'radiators',
  'radiateurs-alu': 'radiators',
  'plancher-chauffant': 'underfloor',
};
/** « À définir » keeps the scene default (bi-bloc, the more common layout). */
const PAC_UNIT: Record<string, NonNullable<HouseEnergyParams['unitType']>> = {
  monobloc: 'monobloc',
  'bi-bloc': 'split',
};
/** The heating that the heat pump replaces, drawn greyed out. Electric heaters have no boiler. */
const PAC_OLD_HEATING: Record<string, OldHeating> = {
  fioul: 'boiler-and-tank',
  gaz: 'boiler',
  bois: 'boiler',
  charbon: 'boiler',
  electrique: 'none',
};
/** Range of the scene parameter: two fans are drawn beyond 11 kW whatever the power. */
const SCENE_POWER = { min: 2, max: 30 } as const;

function houseEnergy(values: Values): HouseEnergyParams {
  const surface = number(values, 'surface') ?? 100;
  // Same computation as the estimate, so that the outdoor unit follows the displayed power.
  const power = pacHeatingPower({
    surface,
    insulation: text(values, 'isolation') ?? 'moyenne',
    department: departmentFromPostcode(values['cp']),
    altitude: text(values, 'altitude') ?? 'moins-400',
  });
  const housing = pick(PAC_HOUSING, text(values, 'logement'));
  const hotWaterTank = values['ecs'];
  return compact<HouseEnergyParams>({
    family: 'energy',
    preset: 'house-energy',
    floorArea: surface,
    housing,
    emitters: pick(PAC_EMITTERS, text(values, 'emetteurs')),
    hotWaterTank: typeof hotWaterTank === 'boolean' ? hotWaterTank : undefined,
    unitType: pick(PAC_UNIT, text(values, 'typePac')),
    powerKw: power ? Math.min(SCENE_POWER.max, Math.max(SCENE_POWER.min, power.kw)) : undefined,
    oldHeating: pick(PAC_OLD_HEATING, text(values, 'chauffageActuel')),
    neighbourDistance: housing === 'apartment' ? undefined : number(values, 'distanceVoisin'),
  });
}

/* ---------------------------------------------------------- Climatisation */

const CLIM_UNITS: Record<string, IndoorUnitKind> = {
  mural: 'wall',
  console: 'console',
  cassette: 'cassette',
  gainable: 'ducted',
};
const CLIM_OUTDOOR: Record<string, OutdoorPlacement> = {
  sol: 'ground',
  mur: 'wall',
  balcon: 'balcony',
  toit: 'roof',
};

/** Rooms drawn by the scene; the estimate stops at the same number (beyond, the price is to be established). */
const MAX_FLOORPLAN_ROOMS = 8;

function floorplan(values: Values): FloorplanParams {
  // Same rooms and unit sizes as the estimate (surfaces bounded to 5–60 m²); names stay out of the scene.
  const rooms = climRooms(values['pieces'])
    .slice(0, MAX_FLOORPLAN_ROOMS)
    .map((room) => ({ area: room.area, kw: room.unitKw }));
  const finish = text(values, 'finition');
  const range = text(values, 'gamme');
  return compact<FloorplanParams>({
    family: 'energy',
    preset: 'floorplan',
    rooms,
    unitKind: pick(CLIM_UNITS, text(values, 'typeUnite')),
    outdoor: pick(CLIM_OUTDOOR, text(values, 'emplacementExterieur')),
    concealedLines: finish === undefined ? undefined : finish === 'encastrees',
    lineLength: number(values, 'distanceLiaisons'),
    darkUnits: range === undefined ? undefined : range === 'design',
    housing: pick(PAC_HOUSING, text(values, 'logement')),
  });
}

/* ---------------------------------------------------------- Photovoltaïque */

const PV_SHAPE: Record<string, RoofShape> = {
  'deux-pans': 'gable',
  'quatre-pans': 'hip',
  plat: 'flat',
  appentis: 'shed',
};
/** « Sud-est ou sud-ouest » is drawn south-east, « est ou ouest » east (the scene says so). */
const PV_FACING: Record<string, RoofFacing> = {
  sud: 'south',
  'sud-est-ouest': 'south-east',
  'est-ouest': 'east-west',
};

function roof(values: Values): RoofParams {
  // Same face, pitch and margins as the estimate (`pvLayout`), so the drawn modules are the priced ones.
  const battery = text(values, 'batterie');
  return compact<RoofParams>({
    family: 'energy',
    preset: 'roof',
    roofShape: pick(PV_SHAPE, text(values, 'formeToit')),
    panArea: number(values, 'surfacePan'),
    pitch: number(values, 'inclinaison'),
    facing: pick(PV_FACING, text(values, 'orientation')),
    battery: battery === undefined ? undefined : battery === 'oui',
  });
}

/* ------------------------------------------------------------- immobilier */

const PROPERTY_KIND: Record<string, PropertyParams['kind']> = {
  appartement: 'apartment',
  maison: 'house',
};
const PROPERTY_STOREYS: Record<string, number> = {
  'plain-pied': 1,
  etage: 2,
};
/** Construction period → look of the building; an unknown period keeps the scene default. */
const PROPERTY_STYLE: Record<string, NonNullable<PropertyParams['style']>> = {
  'avant-1948': 'traditional',
  '1948-1974': 'postwar',
  '1975-2000': 'suburban',
  '2001-2012': 'suburban',
  'apres-2012': 'contemporary',
};

function property(values: Values): PropertyParams {
  const kind = pick(PROPERTY_KIND, text(values, 'type')) ?? 'apartment';
  const assets = list(values, 'atouts');
  return compact<PropertyParams>({
    family: 'building',
    preset: 'immobilier',
    kind,
    area: number(values, 'surface') ?? 65,
    rooms: number(values, 'pieces'),
    storeys: kind === 'house' ? pick(PROPERTY_STOREYS, text(values, 'niveaux')) : undefined,
    plot: kind === 'house' ? number(values, 'terrain') : undefined,
    floor: kind === 'apartment' ? number(values, 'etage') : undefined,
    style: pick(PROPERTY_STYLE, text(values, 'epoque')),
    balcony: assets.includes('balcon'),
    terrace: assets.includes('terrasse'),
    garden: assets.includes('jardin'),
    parking: assets.includes('stationnement'),
  });
}

/* --------------------------------------------------------------- terrasse */

const TERRACE_SHAPE: Record<string, NonNullable<TerraceParams['shape']>> = {
  rectangle: 'rectangle',
  'en-l': 'l-shape',
};
const TERRACE_MATERIAL: Record<string, NonNullable<TerraceParams['material']>> = {
  'pin-traite': 'pine',
  exotique: 'exotic',
  composite: 'composite',
  'gres-cerame': 'porcelain',
  pierre: 'stone',
  'beton-desactive': 'concrete',
};
const LAWN_KIND: Record<string, NonNullable<TerraceParams['lawnKind']>> = {
  seme: 'seeded',
  rouleau: 'turf',
};
const PATH_MATERIAL: Record<string, NonNullable<GardenPath['material']>> = {
  gravier: 'gravel',
  paves: 'pavers',
  dalles: 'slabs',
  'beton-desactive': 'concrete',
};

function terrasse(values: Values): TerraceParams {
  // A fence or gate asked for in the same project is not drawn: the clôture trade has its own scene.
  const projects = list(values, 'projet');
  const path: GardenPath | null = projects.includes('allee')
    ? compact<GardenPath>({
        length: number(values, 'alleeLongueur') ?? 8,
        width: number(values, 'alleeLargeur') ?? 1.2,
        material: pick(PATH_MATERIAL, text(values, 'alleeMateriau')),
      })
    : null;
  return compact<TerraceParams>({
    family: 'ground',
    preset: 'terrasse',
    terrace: projects.includes('terrasse'),
    length: number(values, 'longueur') ?? 5,
    width: number(values, 'largeur') ?? 4,
    shape: pick(TERRACE_SHAPE, text(values, 'forme')),
    material: pick(TERRACE_MATERIAL, text(values, 'revetement')),
    raised: text(values, 'hauteur') === 'surelevee',
    railing: number(values, 'gardeCorps'),
    steps: number(values, 'marches'),
    lights: number(values, 'eclairage'),
    planter: values['jardiniere'] === true,
    lawn: projects.includes('gazon') ? (number(values, 'gazonSurface') ?? 0) : 0,
    lawnKind: pick(LAWN_KIND, text(values, 'gazonType')),
    path,
  });
}

/* ---------------------------------------------------------------- piscine */

const POOL_SHAPE: Record<string, NonNullable<PoolParams['shape']>> = {
  rectangle: 'rectangle',
  arrondie: 'rounded',
  roman: 'roman',
  libre: 'freeform',
};
const POOL_FINISH: Record<string, NonNullable<PoolParams['finish']>> = {
  'liner-bleu': 'liner-blue',
  'liner-sable': 'liner-sand',
  'liner-gris': 'liner-grey',
  'liner-noir': 'liner-black',
  membrane: 'membrane',
  carrelage: 'tiles',
};
const POOL_SAFETY: Record<string, NonNullable<PoolParams['safety']>> = {
  alarme: 'alarm',
  barriere: 'fence',
  volet: 'slatted-cover',
  couverture: 'bar-cover',
  abri: 'enclosure',
};
const POOL_BOTTOM: Record<string, NonNullable<PoolParams['bottom']>> = {
  plat: 'flat',
  pente: 'slope',
};
const POOL_DECK: Record<string, NonNullable<PoolParams['deckMaterial']>> = {
  'beton-desactive': 'concrete',
  composite: 'composite',
  pierre: 'stone',
};
const SPA_KIND: Record<string, NonNullable<SpaParams['kind']>> = {
  rigide: 'freestanding',
  encastrable: 'inground',
};

function piscine(values: Values): PoolParams {
  if (text(values, 'projet') === 'spa') {
    return {
      family: 'pool',
      preset: 'piscine',
      length: 8,
      width: 4,
      spa: compact<SpaParams>({ seats: number(values, 'spaPlaces') ?? 4, kind: pick(SPA_KIND, text(values, 'spaType')) }),
    };
  }
  // Hidden answers are absent: a shell or a mini pool comes with its own (white) finish, and a
  // renovation that keeps its lining or its safety device does not say which one it has.
  const confort = list(values, 'confort');
  return compact<PoolParams>({
    family: 'pool',
    preset: 'piscine',
    length: number(values, 'longueur') ?? 8,
    width: number(values, 'largeur') ?? 4,
    shape: pick(POOL_SHAPE, text(values, 'forme') ?? text(values, 'formeStandard')),
    bottom: pick(POOL_BOTTOM, text(values, 'fond')),
    finish: pick(POOL_FINISH, text(values, 'revetement')),
    safety: pick(POOL_SAFETY, text(values, 'securite')),
    stairs: confort.includes('escalier'),
    lights: confort.includes('led'),
    heatPump: confort.includes('pac'),
    robot: confort.includes('robot'),
    deck: number(values, 'plageSurface') ?? 0,
    deckMaterial: pick(POOL_DECK, text(values, 'plageMateriau')),
    spa: null,
  });
}

/* ----------------------------------------------------------------- public */

const ADAPTERS: Record<string, { preset: ScenePreset; build: (values: Values) => SceneParams }> = {
  'frame/pergola': { preset: { family: 'frame', preset: 'pergola' }, build: pergola },
  'frame/carport': { preset: { family: 'frame', preset: 'carport' }, build: carport },
  'glazed/veranda': { preset: { family: 'glazed', preset: 'veranda' }, build: veranda },
  'fence/cloture': { preset: { family: 'fence', preset: 'cloture' }, build: fence },
  'energy/house-energy': { preset: { family: 'energy', preset: 'house-energy' }, build: houseEnergy },
  'energy/floorplan': { preset: { family: 'energy', preset: 'floorplan' }, build: floorplan },
  'energy/roof': { preset: { family: 'energy', preset: 'roof' }, build: roof },
  'building/immobilier': { preset: { family: 'building', preset: 'immobilier' }, build: property },
  'ground/terrasse': { preset: { family: 'ground', preset: 'terrasse' }, build: terrasse },
  'pool/piscine': { preset: { family: 'pool', preset: 'piscine' }, build: piscine },
};

function adapterOf(template: Pick<TradeTemplate, 'scene'>): (typeof ADAPTERS)[string] | undefined {
  return template.scene ? pick(ADAPTERS, `${template.scene.family}/${template.scene.preset}`) : undefined;
}

/** Typed preset of the template scene, or null when the trade has no 3D scene (or an unknown one). */
export function scenePresetOf(template: Pick<TradeTemplate, 'scene'>): ScenePreset | null {
  return adapterOf(template)?.preset ?? null;
}

/**
 * Scene parameters for the current answers. Hidden fields and missing answers fall back to the
 * template defaults, then to the scene defaults. Returns null when the trade has no scene.
 */
export function toSceneParams(template: TradeTemplate, input: EstimatorInput): SceneParams | null {
  const adapter = adapterOf(template);
  return adapter ? adapter.build(normalizeInput(template, input)) : null;
}
