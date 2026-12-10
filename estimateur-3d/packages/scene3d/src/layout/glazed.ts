/**
 * Pure layout rules of the `glazed` family (veranda).
 * Footprint convention: the facade is the plane z = 0, the veranda projects
 * towards +Z, its main body spans x ∈ [-width/2, width/2].
 */
import type { VerandaStructure } from '../types';
import type { ResolvedVeranda } from '../params';
import { spread } from './frame';

/** Profile section per structure material: thin steel, bulky PVC and wood. */
export const PROFILE_SECTION: Record<VerandaStructure, number> = {
  aluminium: 0.07,
  pvc: 0.1,
  wood: 0.11,
  steel: 0.045,
};

export interface VerandaLayout {
  /** Profile section. */
  section: number;
  /** Rise of the roof over the projection. */
  rise: number;
  /** Roof height against the facade. */
  ridgeHeight: number;
  /** Roof length along the slope. */
  slopeLength: number;
  /** Size of the 45° cut at each front corner (0 unless `cut-corner`). */
  cut: number;
  /** Length of the return wing along the side of the house (0 unless `l-shape`). */
  wingLength: number;
  /** Width of the front face that carries the opening leaves. */
  frontWidth: number;
  /** X of the rafters of the main roof plane. */
  rafterXs: number[];
  /** Fixed glazing bays on each side wall. */
  sideBays: number;
  /** Floor area in m². */
  area: number;
}

/** Roof height above a point at distance `z` from the facade. */
export function verandaHeightAt(p: Pick<ResolvedVeranda, 'eaveHeight' | 'depth' | 'roofPitch'>, z: number): number {
  return p.eaveHeight + (p.depth - z) * Math.tan((p.roofPitch * Math.PI) / 180);
}

/** Depth at which the rafter standing at `x` meets the eave (shorter in a cut corner). */
export function rafterEnd(p: Pick<ResolvedVeranda, 'width' | 'depth'>, cut: number, x: number): number {
  const over = Math.abs(x) - (p.width / 2 - cut);
  return over > 0 ? p.depth - over : p.depth;
}

export function verandaLayout(p: ResolvedVeranda): VerandaLayout {
  const section = PROFILE_SECTION[p.structure];
  const tan = Math.tan((p.roofPitch * Math.PI) / 180);
  const rise = p.depth * tan;
  const cut = p.shape === 'cut-corner' ? Math.min(1.2, p.depth * 0.35, p.width * 0.25) : 0;
  const wingLength = p.shape === 'l-shape' ? Math.min(3, Math.max(1.8, p.width * 0.55)) : 0;
  const frontWidth = p.shape === 'l-shape' ? p.width + p.depth : p.width - 2 * cut;

  // Rafters every ~0.8 m; a cut corner adds one exactly where each cut starts.
  const half = p.width / 2 - section / 2;
  let rafterXs: number[];
  if (cut > 0) {
    const inner = p.width / 2 - cut;
    const mid = spread(-inner, inner, Math.max(2, Math.round((2 * inner) / 0.8) + 1));
    const steps = Math.max(1, Math.round(cut / 0.7));
    const outer: number[] = [];
    for (let i = 1; i <= steps; i++) outer.push(inner + ((half - inner) * i) / steps);
    rafterXs = [...outer.map((x) => -x).reverse(), ...mid, ...outer];
  } else {
    rafterXs = spread(-half, half, Math.max(2, Math.round(p.width / 0.8) + 1));
  }

  const area =
    p.shape === 'l-shape'
      ? (p.width + p.depth) * p.depth + wingLength * p.depth
      : p.width * p.depth - cut * cut;
  return {
    section,
    rise,
    ridgeHeight: p.eaveHeight + rise,
    slopeLength: p.depth / Math.cos((p.roofPitch * Math.PI) / 180),
    cut,
    wingLength,
    frontWidth,
    rafterXs,
    sideBays: Math.max(1, Math.round((p.depth - cut) / 1.1)),
    area,
  };
}
