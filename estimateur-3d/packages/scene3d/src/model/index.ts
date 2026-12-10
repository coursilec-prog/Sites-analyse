import type { ResolvedParams } from '../params';
import { buildPergola } from './pergola';
import type { SceneModel } from './parts';

/** Pure: resolved params → renderer-agnostic scene description. */
export function buildModel(params: ResolvedParams): SceneModel {
  switch (params.preset) {
    case 'pergola':
      return buildPergola(params);
    default:
      throw new Error(`scene3d: preset "${params.preset}" is not implemented yet`);
  }
}
