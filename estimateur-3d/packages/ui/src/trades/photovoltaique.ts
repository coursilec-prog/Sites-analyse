import type { RoofFacing, RoofParams, RoofShape } from '@e3d/scene3d';
import { ENERGY_BLOCKS } from '../components/EnergyBlocks';
import type { UiTrade } from './types';
import { compact, number, pick, text } from './values';
import type { Values } from './values';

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

export const trade: UiTrade = { scene: { preset: { family: 'energy', preset: 'roof' }, build: roof }, blocks: ENERGY_BLOCKS };
