import type { ResolvedParams } from '../params';
import { buildProperty } from './building';
import { buildCarport } from './carport';
import { buildHouseEnergy } from './energy';
import { buildFence } from './fence';
import { buildFloorplan } from './floorplan';
import { buildPergola } from './pergola';
import { buildRoof } from './roof';
import { buildPool } from './pool';
import { buildTerrace } from './terrace';
import { buildVeranda } from './veranda';
import type { SceneModel } from './parts';

/** Pure: resolved params → renderer-agnostic scene description. */
export function buildModel(params: ResolvedParams): SceneModel {
  switch (params.preset) {
    case 'pergola':
      return buildPergola(params);
    case 'carport':
      return buildCarport(params);
    case 'veranda':
      return buildVeranda(params);
    case 'cloture':
      return buildFence(params);
    case 'house-energy':
      return buildHouseEnergy(params);
    case 'floorplan':
      return buildFloorplan(params);
    case 'roof':
      return buildRoof(params);
    case 'immobilier':
      return buildProperty(params);
    case 'terrasse':
      return buildTerrace(params);
    case 'piscine':
      return buildPool(params);
  }
}
