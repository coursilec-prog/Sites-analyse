import type { ResolvedParams } from '../params';
import { MODELS } from './presets/registry';
import type { ModelKit } from './presets/types';
import type { SceneModel } from './parts';
import { studioModel } from './studio';

/**
 * Model kit of a preset (`./presets/<preset>.ts`). The registry lists every preset; the build of
 * a client keeps only the preset of its trade.
 */
export function modelKit(preset: string): ModelKit {
  const kit = Object.prototype.hasOwnProperty.call(MODELS, preset) ? MODELS[preset] : undefined;
  if (!kit) throw new Error(`scene3d: no 3D model for preset ${preset} in this build`);
  return kit;
}

/** Pure: resolved params → renderer-agnostic scene description, with its decor for the « studio » look. */
export function buildModel(params: ResolvedParams, look: 'plain' | 'studio' = 'plain'): SceneModel {
  const studio = look === 'studio';
  const model = modelKit(params.preset).build(params, studio);
  return studio ? studioModel(model, params) : model;
}
