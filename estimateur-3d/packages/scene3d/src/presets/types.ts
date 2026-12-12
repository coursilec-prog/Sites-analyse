import type { Sketch } from '../fallback-svg';
import type { ResolvedParams } from '../params';
import type { SceneParams } from '../types';

/**
 * What the light entry knows about one preset, in one place (`./<preset>.ts`). The dispatchers
 * (`resolveParams`, `defaultSceneParams`, `describeScene`, `sceneNotice`, `renderFallbackSvg`) look
 * the kit up in `./registry.ts`, generated from the trade manifest (apps/estimator/build/trades.ts).
 */
export interface PresetKit<P extends SceneParams = any, R extends ResolvedParams = any> {
  /** Clamps every value to its documented range and fills the defaults. Pure. */
  resolve(params: P): R;
  /** A sensible starting configuration. */
  defaults(): P;
  /** French text alternative (accessibility). */
  describe(p: R): string;
  /** Message when the drawing departs from the request, or null. */
  notice(p: R, params: P): string | null;
  /** Schematic 2D drawing; returns its caption. */
  sketch(p: R, s: Sketch): string;
}
