import type { ResolvedParams } from '../params';
import { buildProperty } from './building';
import { buildCarport } from './carport';
import { buildFence } from './fence';
import { buildPergola } from './pergola';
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
  }
}
