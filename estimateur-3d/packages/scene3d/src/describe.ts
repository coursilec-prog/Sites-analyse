import type { SceneParams, ScenePreset } from './types';
import { assertPresetMatches } from './params';

/** French text alternative of the scene (accessibility). Placeholder, completed below. */
export function describeScene(preset: ScenePreset, params: SceneParams): string {
  assertPresetMatches(preset, params);
  return '';
}

export function sceneNotice(preset: ScenePreset, params: SceneParams): string | null {
  assertPresetMatches(preset, params);
  return null;
}
