/**
 * Entry of the on-demand 3D chunk. Everything that imports `three` lives
 * behind this module; the light entry (src/index.ts) only reaches it through
 * a dynamic import().
 */
import { buildModel } from '../model/index';
import type { ResolvedParams } from '../params';
import { assertPresetMatches, resolveParams } from '../params';
import type { SceneHandle, SceneOptions, SceneParams, ScenePreset, SceneView } from '../types';
import { isLowPowerDevice, prefersReducedMotion } from '../webgl';
import { Stage } from './stage';

const TWEEN_MS = 550;

/** Values that are animated instead of applied at once, per preset. */
function animated(p: ResolvedParams): number[] {
  switch (p.preset) {
    case 'pergola':
      return [p.louverAngle, p.canvasDeployed];
    case 'veranda':
      return [p.openAmount];
    case 'cloture':
      return [p.gate ? p.gate.open : 0];
    case 'carport':
    case 'house-energy':
    case 'floorplan':
    case 'roof':
    case 'immobilier':
      return [];
    case 'terrasse':
      return [];
    case 'piscine':
      return [];
  }
}

function withAnimated(p: ResolvedParams, v: readonly number[]): ResolvedParams {
  switch (p.preset) {
    case 'pergola':
      return { ...p, louverAngle: v[0] ?? p.louverAngle, canvasDeployed: v[1] ?? p.canvasDeployed };
    case 'veranda':
      return { ...p, openAmount: v[0] ?? p.openAmount };
    case 'cloture':
      return p.gate ? { ...p, gate: { ...p.gate, open: v[0] ?? p.gate.open } } : p;
    case 'carport':
    case 'house-energy':
    case 'floorplan':
    case 'roof':
    case 'immobilier':
      return p;
    case 'terrasse':
      return p;
    case 'piscine':
      return p;
  }
}

const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function createScene(
  canvas: HTMLCanvasElement,
  preset: ScenePreset,
  params: SceneParams,
  opts: SceneOptions = {},
): SceneHandle {
  assertPresetMatches(preset, params);
  const reducedMotion = opts.reducedMotion ?? prefersReducedMotion();
  const stage = new Stage(canvas, {
    lowPower: opts.lowPower ?? isLowPowerDevice(),
    reducedMotion,
    interactive: opts.interactive ?? true,
    wheelZoom: opts.wheelZoom ?? true,
    background: opts.background ?? '#eef2f5',
    onContextLost: opts.onContextLost,
    onContextRestored: opts.onContextRestored,
  });

  let target = resolveParams(params);
  /** Animated values currently on screen. */
  let shown = animated(target);
  let from = shown;
  let tweenStart = -1;
  /** Everything except the animated values, to detect what an update changes. */
  const staticKey = (p: ResolvedParams): string => JSON.stringify(withAnimated(p, animated(p).map(() => 0)));
  let currentKey = '';
  let disposed = false;

  const rebuild = (): void => stage.setModel(buildModel(withAnimated(target, shown)));

  stage.onFrame = (now) => {
    if (tweenStart < 0) return false;
    if (tweenStart === 0) tweenStart = now;
    const t = Math.min(1, (now - tweenStart) / TWEEN_MS);
    const goal = animated(target);
    const k = ease(t);
    shown = goal.map((g, i) => {
      const f = from[i] ?? g;
      return f + (g - f) * k;
    });
    if (t >= 1) {
      shown = goal;
      tweenStart = -1;
    }
    rebuild();
    return tweenStart >= 0;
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
      tweenStart = -1;
      currentKey = key;
      if (changed) rebuild();
      return;
    }
    if (key !== currentKey) {
      currentKey = key;
      rebuild();
    }
    if (moved) {
      from = shown;
      tweenStart = 0;
      stage.invalidate();
    }
  };

  apply(params, true);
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
    getStats() {
      return stage.stats();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stage.dispose();
    },
  };
}
