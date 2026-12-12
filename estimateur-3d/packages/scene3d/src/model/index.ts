import type { ResolvedParams } from '../params';
import { buildProperty } from './building';
import { buildCarport } from './carport';
import { buildFence } from './fence';
import { buildPergola } from './pergola';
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
    case 'immobilier':
      return buildProperty(params);
    case 'terrasse':
      return buildTerrace(params);
    case 'piscine':
      return buildPool(params);
  }
}
