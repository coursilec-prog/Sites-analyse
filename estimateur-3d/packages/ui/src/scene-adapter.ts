/**
 * Adapter between the form answers (field ids of the trade templates, in French)
 * and the `SceneParams` of `@e3d/scene3d` (typed per family, in English).
 *
 * The adapters themselves live in `./trades/<trade>.ts`, one per trade, listed by `./trades/registry.ts`
 * (generated from the trade manifest; the build of a client keeps only its own trade). They never
 * throw on an unknown option: the parameter is left out and the scene falls back to its default.
 */
import { normalizeInput } from '@e3d/core';
import type { EstimatorInput, TradeId, TradeTemplate } from '@e3d/core';
import type { SceneParams, ScenePreset } from '@e3d/scene3d';
import { UI_TRADES } from './trades/registry';
import type { ResultBlocks, SceneAdapter } from './trades/types';

function adapterOf(template: Pick<TradeTemplate, 'scene'>): SceneAdapter | undefined {
  const scene = template.scene;
  if (!scene) return undefined;
  for (const trade of Object.values(UI_TRADES)) {
    if (trade.scene && trade.scene.preset.family === scene.family && trade.scene.preset.preset === scene.preset) return trade.scene;
  }
  return undefined;
}

/** Typed preset of the template scene, or null when the trade has no 3D scene (or an unknown one). */
export function scenePresetOf(template: Pick<TradeTemplate, 'scene'>): ScenePreset | null {
  return adapterOf(template)?.preset ?? null;
}

/**
 * Scene parameters for the current answers. Hidden fields and missing answers fall back to the
 * template defaults, then to the scene defaults. Returns null when the trade has no scene.
 */
export function toSceneParams(template: TradeTemplate, input: EstimatorInput): SceneParams | null {
  const adapter = adapterOf(template);
  return adapter ? adapter.build(normalizeInput(template, input)) : null;
}

/** Result blocks of a trade beyond the common ones (energy family), or null. */
export function resultBlocksOf(trade: TradeId): ResultBlocks | null {
  return (Object.prototype.hasOwnProperty.call(UI_TRADES, trade) ? UI_TRADES[trade]?.blocks : undefined) ?? null;
}
