import type { EnergyOutcome } from '@e3d/core';
import type { Mention } from '@e3d/legal';
import type { SceneParams, ScenePreset } from '@e3d/scene3d';
import type { JSX } from 'preact';
import type { Values } from './values';

/** Form answers (normalized, field ids of the template) → parameters of the trade scene. */
export interface SceneAdapter {
  preset: ScenePreset;
  build(values: Values): SceneParams;
}

/** Result blocks that only some trades show (energy family: sizing, aids, savings). */
export interface ResultBlocks {
  sizing(props: { energy: EnergyOutcome }): JSX.Element;
  aids(props: { energy: EnergyOutcome; mentions: Mention[] }): JSX.Element;
  savings(props: { energy: EnergyOutcome }): JSX.Element;
}

/**
 * What the interface knows about one trade (`./<trade>.ts`), looked up in `./registry.ts`,
 * generated from the trade manifest (apps/estimator/build/trades.ts).
 */
export interface UiTrade {
  /** Null when the trade has no 3D scene. */
  scene: SceneAdapter | null;
  blocks?: ResultBlocks;
}
