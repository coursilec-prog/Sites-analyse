import { departmentFromPostcode, pacHeatingPower } from '@e3d/core';
import type { HeatEmitter, HouseEnergyParams, OldHeating } from '@e3d/scene3d';
import { ENERGY_BLOCKS } from '../components/EnergyBlocks';
import type { UiTrade } from './types';
import { compact, number, PAC_HOUSING, pick, text } from './values';
import type { Values } from './values';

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

export const trade: UiTrade = { scene: { preset: { family: 'energy', preset: 'house-energy' }, build: houseEnergy }, blocks: ENERGY_BLOCKS };
