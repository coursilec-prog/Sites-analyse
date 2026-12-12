import type { BathroomBathing, BathroomFloor, BathroomParams, BathroomRange, BathroomSafety, BathroomShape, BathroomWalls, BathroomWc } from '@e3d/scene3d';
import { ENERGY_BLOCKS } from '../components/EnergyBlocks';
import type { UiTrade } from './types';
import { compact, list, number, pick, text } from './values';
import type { Values } from './values';

const SHAPES: Record<string, BathroomShape> = { rectangle: 'rectangle', 'en-l': 'l-shape', 'sous-pente': 'attic' };
const SHOWERS: Record<string, BathroomBathing> = { italienne: 'walk-in', 'extra-plat': 'low-tray', securisee: 'safe-shower' };
const BATHING: Record<string, BathroomBathing> = { italienne: 'walk-in', 'extra-plat': 'low-tray', baignoire: 'bathtub', 'les-deux': 'both' };
const WALLS: Record<string, BathroomWalls> = { carrelage: 'tiles', panneaux: 'panels', peinture: 'paint' };
const FLOORS: Record<string, BathroomFloor> = { carrelage: 'tiles', vinyle: 'vinyl' };
const RANGES: Record<string, BathroomRange> = { essentiel: 'essential', confort: 'comfort', premium: 'premium' };
const WCS: Record<string, BathroomWc> = { suspendu: 'wall-hung', 'au-sol': 'floor', absent: 'none' };
/** In the order of the scene's list, so that the scene keeps the array as given. */
const SAFETY: ReadonlyArray<[string, BathroomSafety]> = [
  ['siege', 'seat'],
  ['barres', 'grab-bars'],
  ['porte-pivotante', 'pivot-door'],
  ['mitigeur-thermostatique', 'thermostatic'],
  ['antiderapant', 'non-slip'],
];

function bathroom(values: Values): BathroomParams {
  const project = text(values, 'projet');
  // Replacing the bathtub: only the new shower is chosen; the rest of the room stays as it is.
  const replacement = project === 'baignoire-douche';
  const chosen = list(values, 'securite');
  return compact<BathroomParams>({
    family: 'interior',
    preset: 'bathroom',
    area: number(values, 'surface'),
    shape: pick(SHAPES, text(values, 'forme')),
    bathing: replacement ? pick(SHOWERS, text(values, 'nouvelleDouche')) ?? 'low-tray' : pick(BATHING, text(values, 'douche')),
    replacedBathtub: project === undefined ? undefined : replacement,
    doubleBasin: replacement ? undefined : text(values, 'vasque') === undefined ? undefined : text(values, 'vasque') === 'double',
    wc: replacement ? undefined : pick(WCS, text(values, 'wc')),
    walls: pick(WALLS, text(values, 'murs')),
    floor: pick(FLOORS, text(values, 'sol')),
    range: pick(RANGES, text(values, 'gamme')),
    safety: SAFETY.filter(([option]) => chosen.includes(option)).map(([, item]) => item),
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'interior', preset: 'bathroom' }, build: bathroom }, blocks: ENERGY_BLOCKS };
