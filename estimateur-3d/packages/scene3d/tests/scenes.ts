/** Every kind of scene, with its default settings then with those that change its shape. */
import { defaultSceneParams, resolveParams } from '../src/index';
import type { PresetName, SceneParams, ScenePreset } from '../src/index';

export const PRESETS: ScenePreset[] = [
  { family: 'frame', preset: 'pergola' },
  { family: 'frame', preset: 'carport' },
  { family: 'glazed', preset: 'veranda' },
  { family: 'fence', preset: 'cloture' },
  { family: 'energy', preset: 'house-energy' },
  { family: 'energy', preset: 'floorplan' },
  { family: 'energy', preset: 'roof' },
  { family: 'building', preset: 'immobilier' },
  { family: 'ground', preset: 'terrasse' },
  { family: 'pool', preset: 'piscine' },
  { family: 'interior', preset: 'joinery' },
  { family: 'interior', preset: 'kitchen' },
  { family: 'interior', preset: 'bathroom' },
  { family: 'roof', preset: 'toiture' },
  { family: 'volume', preset: 'extension' },
];

/** Settings that change the shape of each scene, on top of its default ones. */
const OTHERS: Record<PresetName, object[]> = {
  pergola: [{ width: 7, depth: 6, roof: 'canvas', sides: { left: 'zip-screen', front: 'glass', right: 'slats' }, led: true, heater: true }, { width: 2, depth: 2, mount: 'freestanding', roof: 'wood' }],
  carport: [{ width: 8, vehicles: 3, roof: 'solar', mount: 'wall', sideWalls: { right: true, back: true } }, { width: 3, vehicles: 1, vehicleKind: 'van', mount: 'between-walls', roof: 'steel-deck' }],
  veranda: [{ width: 8, depth: 5, shape: 'l-shape', roof: 'mixed', opening: 'hinged', openAmount: 1 }, { width: 2, depth: 2, shape: 'cut-corner', roof: 'glass' }],
  cloture: [{ length: 80, type: 'wall-railing', gate: { kind: 'sliding', width: 4, open: 1 }, pedestrianGate: true }, { length: 6, type: 'wood', gate: undefined, pillars: false }],
  'house-energy': [{ floorArea: 300, emitters: 'underfloor', hotWaterTank: true, unitType: 'split', powerKw: 16, oldHeating: 'boiler-and-tank' }, { floorArea: 40, housing: 'apartment' }],
  floorplan: [{ rooms: [60, 50, 40, 30, 20, 10, 5, 60].map((area) => ({ area })), unitKind: 'cassette', outdoor: 'balcony', darkUnits: true }, { rooms: [{ area: 5 }], housing: 'apartment', outdoor: 'roof' }],
  roof: [{ roofShape: 'hip', panArea: 80, pitch: 45, facing: 'south-east', battery: true }, { roofShape: 'flat', panArea: 20 }, { roofShape: 'shed', facing: 'east-west', battery: true }],
  immobilier: [{ area: 500, rooms: 15, storeys: 3, plot: 5000, style: 'traditional', garden: true, terrace: true, balcony: true, parking: true }, { kind: 'apartment', area: 30, floor: 4, balcony: true }],
  terrasse: [{ length: 15, width: 10, shape: 'l-shape', material: 'stone', raised: true, railing: 40, steps: 6, lights: 12, planter: true, lawn: 300, path: true }, { terrace: false, lawn: 200, lawnKind: 'turf' }],
  piscine: [{ length: 12, width: 6, shape: 'freeform', safety: 'enclosure', heatPump: true, robot: true, deck: 50, deckMaterial: 'composite' }, { spa: { seats: 5, kind: 'freestanding' } }],
  joinery: [
    { items: [{ kind: 'bay', count: 2, width: 4, height: 2.6, opening: 'sliding' }, { kind: 'entrance-door', count: 1 }, { kind: 'shutter', count: 4 }], material: 'wood', shutter: 'solar', openAmount: 0.5 },
    { items: [{ kind: 'french-window', count: 3, opening: 'casement' }], shutter: 'electric', shutterClosure: 1 },
  ],
  kitchen: [{ layout: 'u-shape', wallA: 4, wallB: 3, wallC: 3, fronts: 'solid-wood', newFloor: true, splashback: true }, { layout: 'island', wallUnits: 'none', columns: 3, appliances: 'none' }],
  bathroom: [{ area: 12, shape: 'attic', bathing: 'both', doubleBasin: true, wc: 'wall-hung', walls: 'tiles', floor: 'vinyl' }, { area: 3, bathing: 'bathtub', wc: 'none', walls: 'paint', newFloor: true }],
  toiture: [{ shape: 'complex', groundArea: 200, pitch: 45, covering: 'slate', storeys: 3, roofWindows: 6, dormers: 2, chimneys: 2, gutters: false, insulation: 'sarking', cutaway: 1 }, { shape: 'flat', gutters: false }, { shape: 'hip', gutters: false }],
  extension: [{ kind: 'raised-storey', area: 60, roof: 'gable', cladding: 'render', bays: 2 }, { kind: 'garage', area: 20, roof: 'shed' }, { kind: 'timber-house', area: 120, roof: 'gable' }],
};

export const SCENES = PRESETS.flatMap((preset) =>
  [{}, ...OTHERS[preset.preset]].map((more, i) => [`${preset.preset} ${i}`, resolveParams({ ...defaultSceneParams(preset), ...more } as SceneParams)] as const),
);
