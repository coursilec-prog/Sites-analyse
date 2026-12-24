/**
 * @e3d/scene3d — light entry.
 *
 * This module must stay small and must never import `three` statically: the
 * Three.js code lives in ./three and is fetched by `loadScene()` through a
 * dynamic import, so bundlers emit it as a separate on-demand chunk.
 */
import { assertPresetMatches } from './params';
import type { SceneHandle, SceneOptions, SceneParams, ScenePreset, ShowcaseHandle, ShowcaseOptions } from './types';
import { canUseWebGL } from './webgl';

export type * from './types';
export { canUseWebGL, isLowPowerDevice } from './webgl';
export { MAX_DRAWN_FENCE_LENGTH, MAX_DRAWN_PLOT, defaultSceneParams, resolveParams } from './params';
export { MAX_DRAWN_LAWN_AREA, MAX_DRAWN_PATH_LENGTH } from './params';
export { describeScene, sceneNotice } from './describe';
export { renderFallbackSvg } from './fallback-svg';
export * from './ar/index';

/** Thrown (as a rejection) by `loadScene` when no WebGL context is available. */
export class WebGLUnavailableError extends Error {
  constructor() {
    super('scene3d: WebGL is not available; use renderFallbackSvg() instead');
    this.name = 'WebGLUnavailableError';
  }
}

/**
 * Mounts a 3D scene on `canvas`. The canvas must be sized by CSS (the scene
 * follows it with a ResizeObserver). Rejects with `WebGLUnavailableError`
 * when WebGL is missing: show `renderFallbackSvg()` in that case.
 */
export async function loadScene(
  canvas: HTMLCanvasElement,
  preset: ScenePreset,
  params: SceneParams,
  opts?: SceneOptions,
): Promise<SceneHandle> {
  assertPresetMatches(preset, params);
  if (!canUseWebGL()) throw new WebGLUnavailableError();
  const { createScene } = await import('./three/index');
  return createScene(canvas, preset, params, opts);
}

/** Mounts the property of the showcase, whose story the page tells (see `ShowcaseHandle`). Same rules as `loadScene`. */
export async function loadShowcase(canvas: HTMLCanvasElement, opts: ShowcaseOptions): Promise<ShowcaseHandle> {
  if (!canUseWebGL()) throw new WebGLUnavailableError();
  const { createShowcase } = await import('./three/showcase');
  return createShowcase(canvas, opts);
}
