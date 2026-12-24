/** What was added around the house, each piece made by the model of its trade. Same frame as `house.ts`. */
import { printOf } from '../layout/site';
import { buildCarport } from '../model/carport';
import type { Part, SceneModel, Vec3 } from '../model/parts';
import { boxFrom, sphere } from '../model/parts';
import { buildPergola } from '../model/pergola';
import { buildPool } from '../model/pool';
import { studioModel } from '../model/studio';
import { buildTerrace } from '../model/terrace';
import { buildVeranda } from '../model/veranda';
import { buildExtension } from '../model/volume';
import { resolveCarport, resolvePergola, resolvePool, resolveTerrace, resolveVeranda } from '../params';
import { resolveExtension } from '../presets/extension';
import { BOARDS, FLOOR, GROUND, HOUSE, VERANDA_DOOR } from './house';
import type { Kit, Row } from './kit';
import { both, kit, lay, place, shallower, tagged, take, together } from './kit';

const HALF_PI = Math.PI / 2;

/** Wooden terrace along the front, its boards a step above the turf. */
export const DECK = { x: 7.1, z: -0.15, length: 8.4, width: 3.9, top: BOARDS } as const;
/** Outside of the coping of the pool, right in front of the terrace. */
export const POOL = { x0: 1.7, x1: 9.3, z0: 3.8, z1: 7.6 } as const;
/** Middle of the carport, and the line of its rear posts. */
export const CARPORT = { x: -9.44, z: -4.7, width: 5.2, depth: 5.2 } as const;
/** Right and front sides of the extension: beside the left gable, under the edge of its roof. */
const EXTENSION = { x: HOUSE.x0 - 0.045, z: -0.85 } as const;

const FURNITURE = { 'decor-wood': 'decor-wood', 'decor-cloth': 'decor-cloth', 'decor-cushion': 'decor-cushion', 'decor-frame': 'structure' } as const;

function terrace(): Kit {
  const deck = buildTerrace(resolveTerrace({ family: 'ground', preset: 'terrasse', length: DECK.length, width: DECK.width, material: 'pine', lights: 8 }));
  const wood = take(deck, { 'deck-0': 'deck-0', 'deck-1': 'deck-1', 'deck-2': 'deck-0', 'deck-joint': 'soil', 'deck-light': 'led' });
  // Two seats in the sun, looking at the water.
  const seat = (x: number, turn: number): Part[] => lay(LOUNGER, [x, DECK.top, 1.75], turn);
  // Two plants in their pots, at the foot of the wall and at the far corner.
  const pots = ([[3.35, 0.35, 0.7], [10.95, 0.25, 0.78]] as const).flatMap(([x, z, size]) => [...lay([['coping', 0, 0, 0, 0.4, 0.4, 0.4]], [x, DECK.top, z]), sphere('decor-shrub', [x, DECK.top + 0.4 + size * 0.4, z], [size, size, size])]);
  return together(place(wood, [DECK.x, 0, DECK.z]), kit([...seat(9.05, 0.1), ...seat(10.35, -0.06), ...lay(SIDE_TABLE, [9.72, DECK.top, 1.2]), ...pots]));
}

const LOUNGER: readonly Row[] = [
  ...both((i) => both((j) => [['decor-wood', i * 0.28, 0, j * 0.62, 0.06, 0.24, 0.06]])),
  ['decor-wood', 0, 0.24, 0.1, 0.68, 0.05, 1.5],
  ['decor-cloth', 0, 0.29, 0.14, 0.6, 0.08, 1.36],
  ['decor-cloth', 0, 0.42, -0.78, 0.6, 0.08, 0.72, 0.62],
  // A towel.
  ['decor-cushion', 0, 0.366, 0.42, 0.62, 0.02, 0.5],
];
const SIDE_TABLE: readonly Row[] = [['decor-wood', 0, 0, 0, 0.3, 0.36, 0.3], ['coping', 0, 0.36, 0, 0.4, 0.03, 0.4]];

/** Against the front, over the bay window, just under the eave; a table for six in its shade. */
function pergola(): Kit {
  const params = resolvePergola({ family: 'frame', preset: 'pergola', width: 4.2, depth: 3.3, height: 2.25, mount: 'wall', louverAngle: 48, led: true });
  const model = studioModel(buildPergola(params), params);
  const { x0, x1 } = HOUSE;
  return place(take(model, { structure: 'structure', louver: 'louver', led: 'led', ...FURNITURE }), [(x0 + x1) / 2 + 3.1, DECK.top, DECK.z]);
}

/** On the right gable, open on the living room. */
function veranda(): Kit {
  const params = resolveVeranda({ family: 'glazed', preset: 'veranda', width: 4.4, depth: 3.2, eaveHeight: 2.05, roofPitch: 10, roof: 'mixed', leaves: 4 });
  const model = studioModel(buildVeranda(params), params);
  const z = (VERANDA_DOOR.x0 + VERANDA_DOOR.x1) / 2;
  const [out, half] = [3.34, 2.3];
  const floor = [
    boxFrom('plinth', [HOUSE.x1 + 0.032, GROUND - 0.04, z - half], [out, FLOOR - 0.03 - GROUND + 0.04, 2 * half]),
    boxFrom('decor-paving', [HOUSE.x1 + 0.034, FLOOR - 0.03, z - half + 0.03], [out - 0.032, 0.03, 2 * half - 0.06]),
  ];
  return together(place(take(model, { structure: 'structure', glass: 'glass', 'roof-panel': 'louver', ...FURNITURE }), [HOUSE.x1 + 0.04, FLOOR, z], HALF_PI), kit(floor));
}

/** Two cars under a light roof, set back from the street at the end of the drive. */
function carport(): Kit {
  const params = resolveCarport({ family: 'frame', preset: 'carport', width: CARPORT.width, depth: CARPORT.depth, height: 2.3, vehicles: 2 });
  const names = {
    structure: 'structure',
    polycarbonate: 'polycarbonate',
    'car-body-0': 'car-body-0',
    'car-body-1': 'car-body-1',
    'car-glass': 'car-glass',
    'car-tire': 'structure',
    'car-hub': 'chrome',
    'car-light': 'ceramic',
    'car-tail': 'decor-ridge',
  };
  return place(take(studioModel(buildCarport(params), params), names), [CARPORT.x, GROUND + 0.03, CARPORT.z]);
}

/** Upright boards from `from` to `to` along a wall, its face at z = 0, a joint between them. */
function boards(from: number, to: number, low: number, high: number): Part[] {
  const count = Math.round((to - from) / 0.196);
  const step = (to - from) / count;
  return Array.from({ length: count }, (_, i) => boxFrom((i * 5 + Math.round(from * 7)) % 3 === 0 ? 'cladding-board' : 'cladding', [from + i * step + 0.004, low, 0], [step - 0.008, high - low, 0.016]));
}

/** A room more on the left gable, clad with wood under a flat roof. The model has it on the right of its house. */
function extension(): Kit {
  const model: SceneModel = buildExtension(resolveExtension({ family: 'volume', preset: 'extension', area: 15.4, kind: 'ground-floor', roof: 'flat', cladding: 'timber', bays: 1 }));
  // What is behind the boards shows in their joints.
  const names = { cladding: 'soil', coping: 'structure', 'bay-frame': 'structure', glass: 'window', 'flat-membrane': 'gravel' };
  const block = printOf(model.parts.find((part) => part.mat === 'cladding') as Part);
  const frame = printOf(model.parts.find((part) => part.mat === 'bay-frame') as Part);
  const parapet = printOf(model.parts.find((part) => part.mat === 'coping') as Part).y0;
  // From the right side to the left one: everything in it is square to the walls.
  const { parts } = take(model, names, ({ p }) => p[0] > block.x0 - 0.05);
  const turned = parts.map((part): Part => ({ ...part, p: [-part.p[0], part.p[1], part.p[2]] as Vec3 }));
  const [x0, x1, z0, z1] = [-block.x1, -block.x0, block.z0, block.z1];
  const foot = 0.16;
  const [left, right] = [-frame.x1, -frame.x0];
  const skin = 0.016;
  const cladding = [
    ...place(kit([...boards(x0 - skin, left, foot, parapet), ...boards(left, right, frame.y1, parapet), ...boards(right, x1, foot, parapet)]), [0, 0, z1]).parts,
    ...place(kit(boards(z0, z1, foot, parapet)), [x0, 0, 0], -HALF_PI).parts,
    ...place(kit(boards(-x1, skin - x0, foot, parapet)), [0, 0, z0], Math.PI).parts,
  ];
  // Inside of the parapet, above the gravel.
  const [wall, line] = [0.18, 0.01];
  const lining = [
    ...[z0 + wall, z1 - wall - line].map((z) => boxFrom('plinth', [x0 + wall, block.y1, z], [x1 - x0 - wall, parapet - block.y1, line])),
    boxFrom('plinth', [x0 + wall, block.y1, z0 + wall + line], [line, parapet - block.y1, z1 - z0 - 2 * (wall + line)]),
  ];
  const plinth = boxFrom('plinth', [x0 - 0.02, GROUND - 0.04, z0 - 0.02], [x1 - x0 + 0.012, foot - GROUND + 0.04, z1 - z0 + 0.04]);
  // Skylight in the middle of the roof.
  const [cx, cz, roof] = [(x0 + x1) / 2, (z0 + z1) / 2, block.y1 + 0.08];
  const skylight = lay([['structure', cx, roof, cz, 1.3, 0.2, 1.3], ['window', cx, roof + 0.2, cz, 1.14, 0.02, 1.14]]);
  // A few slabs at its door.
  const doorstep = boxFrom('decor-paving', [left + 0.15, GROUND - 0.04, z1 + 0.05], [right - left - 0.3, 0.08, 1.2]);
  return place(kit([...turned, ...cladding, ...lining, ...skylight, plinth, doorstep]), [EXTENSION.x - x1, 0, EXTENSION.z - z1]);
}

/** Pool and spa. The block of land is not as deep as a real pool: it is made shallower. */
function pool(): Kit {
  const basin = buildPool(resolvePool({ family: 'pool', preset: 'piscine', length: 7, width: 3.2, stairs: true, lights: true, finish: 'white' }));
  const names = { coping: 'coping', 'coping-joint': 'joint', 'pool-wall': 'pool-wall', 'pool-floor': 'pool-floor', 'pool-line': 'joint', 'pool-light': 'led', skimmer: 'structure', water: 'water' };
  const water = shallower(take(basin, names), -0.09, 0.69);
  const tub = buildPool(resolvePool({ family: 'pool', preset: 'piscine', length: 7, width: 3.2, spa: { seats: 4, kind: 'freestanding' } }));
  const spa = take(tub, { 'spa-slab': 'coping', 'spa-skirt': 'cladding-board', 'spa-shell': 'unit', 'spa-pillow': 'structure', water: 'water' });
  // Both models start 2,5 m away from their house.
  const start = 2.5;
  return together(place(water, [(POOL.x0 + POOL.x1) / 2, 0, POOL.z0 - start]), place(spa, [10.85, 0, 4.2 - start]));
}

export function additions(): Kit {
  return together(
    tagged('terrasse', terrace()),
    tagged('pergola', pergola()),
    tagged('veranda', veranda()),
    tagged('carport', carport()),
    tagged('extension', extension()),
    tagged('piscine-spa', pool()),
  );
}

