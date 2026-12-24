import type { ResolvedParams } from '../../params';
import type { SceneModel } from '../parts';

/**
 * What the on-demand 3D chunk knows about one preset (`./<preset>.ts`), looked up in
 * `./registry.ts`, generated from the trade manifest (apps/estimator/build/trades.ts).
 */
export interface ModelKit<R extends ResolvedParams = any> {
  /** Pure: resolved params → renderer-agnostic scene description. `whole`: walls in one piece, around their openings. */
  build(p: R, whole?: boolean): SceneModel;
  /** Values that are animated instead of applied at once (none when absent). */
  animated?(p: R): number[];
  /** `p` with the animated values replaced by `values`. */
  withAnimated?(p: R, values: readonly number[]): R;
}
