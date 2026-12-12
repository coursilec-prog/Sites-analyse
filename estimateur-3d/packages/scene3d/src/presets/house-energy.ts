import { describeHouseEnergy } from '../describe';
import { houseEnergy as sketch } from '../fallback-svg';
import type { ResolvedHouseEnergy } from '../params';
import { resolveHouseEnergy } from '../params';
import type { HouseEnergyParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<HouseEnergyParams, ResolvedHouseEnergy> = {
  resolve: resolveHouseEnergy,
  defaults: () => ({ family: 'energy', preset: 'house-energy', floorArea: 100, powerKw: 8, oldHeating: 'boiler' }),
  describe: describeHouseEnergy,
  notice: () => null,
  sketch,
};
