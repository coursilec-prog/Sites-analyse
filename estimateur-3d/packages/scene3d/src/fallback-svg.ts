import type { SceneParams, ScenePreset } from './types';
import { assertPresetMatches } from './params';

export function renderFallbackSvg(preset: ScenePreset, params: SceneParams): string {
  assertPresetMatches(preset, params);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>';
}
