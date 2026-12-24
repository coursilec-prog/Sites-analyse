/**
 * Entry of the on-demand 3D chunk. Everything that imports `three` lives
 * behind this module; the light entry (src/index.ts) only reaches it through
 * a dynamic import().
 */
import { buildModel, modelKit } from '../model/index';
import type { ResolvedParams } from '../params';
import { assertPresetMatches, resolveParams } from '../params';
import type { SceneHandle, SceneInsets, SceneOptions, SceneParams, ScenePreset, SceneView } from '../types';
import { LAYERS, TURNS } from '../staging/layers';
import { Staging } from '../staging/staging';
import { isLowPowerDevice, prefersReducedMotion } from '../webgl';
import { Stage } from './stage';

/**
 * How fast the values on screen go after those of the page: a spring that never goes past its goal. It
 * starts and ends softly, and follows a slider that is being dragged.
 */
const PULL = 13;

/** Values that are animated instead of applied at once, per preset. */
function animated(p: ResolvedParams): number[] {
  return modelKit(p.preset).animated?.(p) ?? [];
}

function withAnimated(p: ResolvedParams, v: readonly number[]): ResolvedParams {
  return modelKit(p.preset).withAnimated?.(p, v) ?? p;
}

export function createScene(
  canvas: HTMLCanvasElement,
  preset: ScenePreset,
  params: SceneParams,
  opts: SceneOptions = {},
): SceneHandle {
  assertPresetMatches(preset, params);
  const reducedMotion = opts.reducedMotion ?? prefersReducedMotion();
  const staging = opts.staging && opts.look === 'studio' ? new Staging(LAYERS[preset.preset], reducedMotion) : null;
  const stage = new Stage(canvas, {
    lowPower: opts.lowPower ?? isLowPowerDevice(),
    reducedMotion,
    interactive: opts.interactive ?? true,
    wheelZoom: opts.wheelZoom ?? true,
    // Only a model on its block of land has an outline to be cut out along.
    background: opts.background === 'transparent' && !(opts.look === 'studio' && opts.land) ? '#eef2f5' : (opts.background ?? '#eef2f5'),
    look: opts.look ?? 'plain',
    trees: opts.trees ?? true,
    staging,
    turn: TURNS[preset.preset] ?? null,
    onDraw: opts.onDraw,
    onContextLost: opts.onContextLost,
    onContextRestored: opts.onContextRestored,
  });

  let target = resolveParams(params);
  /** Animated values currently on screen. */
  let shown = animated(target);
  let speed = shown.map(() => 0);
  /** Time of the last step of the spring: 0 before its first one, -1 at rest. */
  let last = -1;
  /** Everything except the animated values, to detect what an update changes. */
  const staticKey = (p: ResolvedParams): string => JSON.stringify(withAnimated(p, animated(p).map(() => 0)));
  let currentKey = '';
  let disposed = false;

  const rebuild = (how?: 'moving' | 'moved'): void => stage.setModel(buildModel(withAnimated(target, shown), opts.look, opts.land), how);

  stage.onFrame = (now) => {
    if (last < 0) return false;
    const dt = last === 0 ? 0.016 : Math.min(0.064, Math.max(0.001, (now - last) / 1000));
    last = now;
    const fade = Math.exp(-PULL * dt);
    let still = true;
    shown = animated(target).map((goal, i) => {
      const gap = (shown[i] ?? goal) - goal;
      const push = (speed[i] ?? 0) + gap * PULL;
      const next = (gap + push * dt) * fade;
      speed[i] = ((speed[i] ?? 0) - push * PULL * dt) * fade;
      const near = 0.002 * Math.max(1, Math.abs(goal));
      if (Math.abs(next) < near && Math.abs(speed[i] ?? 0) < near * 8) {
        speed[i] = 0;
        return goal;
      }
      still = false;
      return goal + next;
    });
    if (still) last = -1;
    rebuild(still ? 'moved' : 'moving');
    return !still;
  };

  const apply = (next: SceneParams, first: boolean): void => {
    assertPresetMatches(preset, next);
    target = resolveParams(next);
    const goal = animated(target);
    const key = staticKey(target);
    const moved = goal.some((g, i) => Math.abs(g - (shown[i] ?? g)) > 1e-6);
    if (first || reducedMotion) {
      // No animation: jump straight to the final state.
      const changed = first || moved || key !== currentKey;
      shown = goal;
      speed = goal.map(() => 0);
      last = -1;
      currentKey = key;
      if (changed) rebuild();
      return;
    }
    if (key !== currentKey) {
      currentKey = key;
      rebuild();
    }
    if (moved && last < 0) {
      last = 0;
      stage.invalidate();
    }
  };

  apply(params, true);
  if (opts.intro && !reducedMotion) {
    if (opts.intro === 'play') stage.build();
    else stage.setProgress(0, true);
  }
  stage.prepare();
  stage.renderNow();

  return {
    update(next: SceneParams): void {
      if (disposed) return;
      apply(next, false);
    },
    snapshot(): Promise<Blob> {
      return stage.snapshot();
    },
    setView(view: SceneView): void {
      stage.setView(view);
    },
    setInsets(insets: SceneInsets): void {
      stage.setInsets(insets);
    },
    getStats() {
      return stage.stats();
    },
    ...(staging && {
      build: () => stage.build(),
      setProgress: (progress: number, led = false) => stage.setProgress(progress, led),
      explode: (open: boolean | number, led = true) => (typeof open === 'number' ? stage.setOpening(open, led) : stage.explode(open)),
      lean: (azimuth: number, polar: number) => stage.lean(azimuth, polar),
      highlight: (layers: readonly string[] | null) => stage.highlight(layers),
      anchors: (side?: 'left' | 'right') => stage.anchors(side),
      steps: () => stage.steps(),
      edge: (layers: readonly string[], axis: 'x' | 'z') => stage.edge(layers, axis),
      hold: (on: boolean) => stage.hold(on),
    }),
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stage.dispose();
    },
  };
}
