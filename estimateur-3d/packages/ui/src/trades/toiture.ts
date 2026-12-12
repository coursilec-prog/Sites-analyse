import { TOITURE_SLOPE_DEGREES, slopeFactor } from '@e3d/core';
import type { RoofCovering, RoofingParams, RoofingShape, RoofInsulation } from '@e3d/scene3d';
import { ENERGY_BLOCKS } from '../components/EnergyBlocks';
import type { UiTrade } from './types';
import { compact, number, pick, text } from './values';
import type { Values } from './values';

const ROOF_SHAPE: Record<string, RoofingShape> = {
  'deux-pans': 'gable',
  'quatre-pans': 'hip',
  monopente: 'shed',
  plat: 'flat',
  complexe: 'complex',
};
const ROOF_COVERING: Record<string, RoofCovering> = {
  'tuile-terre-cuite': 'clay-tile',
  'tuile-beton': 'concrete-tile',
  ardoise: 'slate',
  'zinc-bac-acier': 'metal',
  shingle: 'shingle',
};
const ROOF_INSULATION: Record<string, RoofInsulation> = {
  aucune: 'none',
  sarking: 'sarking',
  'sous-rampants': 'under-rafters',
};
const STOREYS: Record<string, number> = { 'plain-pied': 1, r1: 2, r2: 3 };
/** Works that open the roof down to its structure: the scene shows the layers in a cutaway. */
const HEAVY_WORKS = new Set(['refection', 'refection-sarking', 'charpente-couverture']);

function toiture(values: Values): RoofingParams {
  // Same pitch and same ground area as the estimate (`slopeFactor`), the roof area given or not.
  const works = text(values, 'travaux');
  const shape = pick(ROOF_SHAPE, text(values, 'forme'));
  const slope = text(values, 'pente');
  const flat = shape === 'flat';
  const roofArea = number(values, 'surfaceToit');
  const groundArea =
    text(values, 'modeSurface') === 'toit' && roofArea !== undefined
      ? Math.round((roofArea / slopeFactor(flat ? null : (slope ?? null))) * 10) / 10
      : number(values, 'surfaceSol');
  const level = text(values, 'niveaux');
  const gutters = values.zinguerie;
  return compact<RoofingParams>({
    family: 'roof',
    preset: 'toiture',
    shape,
    groundArea,
    pitch: flat ? undefined : pick(TOITURE_SLOPE_DEGREES, slope),
    covering: pick(ROOF_COVERING, text(values, 'materiau')),
    storeys: level === undefined ? undefined : pick(STOREYS, level),
    roofWindows: number(values, 'fenetresToit'),
    dormers: flat ? undefined : number(values, 'lucarnes'),
    chimneys: number(values, 'cheminees'),
    gutters: typeof gutters === 'boolean' ? gutters : undefined,
    insulation: works === 'refection-sarking' ? 'sarking' : pick(ROOF_INSULATION, text(values, 'isolation')),
    cutaway: works === undefined ? undefined : !flat && HEAVY_WORKS.has(works) ? 1 : 0,
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'roof', preset: 'toiture' }, build: toiture }, blocks: ENERGY_BLOCKS };
