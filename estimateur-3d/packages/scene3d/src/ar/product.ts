/**
 * What leaves the picture for the client's home. At real size, the product alone: the house behind it,
 * the lawn and the cars were drawn to give the scale; at home, the real ones do. On a table, the whole
 * house with its decor, as in the picture.
 * Pure: scene parameters in, scene description out.
 */
import { buildModel } from '../model/index';
import type { SceneModel } from '../model/parts';
import type { ResolvedParams } from '../params';
import { resolveParams } from '../params';
import type { PresetName, SceneParams } from '../types';
import type { ArMode } from './support';
import { arMode } from './support';

/** Material ids drawn around each product. A name the list does not know stays: better one piece too many. */
const HOUSE = 'wall|plinth|roof-edge|window-frame|window';
/** The ground of a shelter, and the light on it: the client has a floor. */
const FLOOR = 'slab|new-slab|slab-joint|gravel|old-yard|pavers|paver-edge|glow';
const SITE: Partial<Record<PresetName, RegExp>> = {
  pergola: new RegExp(`^(${HOUSE}|${FLOOR})$`),
  carport: new RegExp(`^(${HOUSE}|${FLOOR}|car-.*)$`),
  // The slab stays: it is the floor of the room.
  veranda: new RegExp(`^(${HOUSE}|glow)$`),
  cloture: /^(pavement|road|gravel|lawn|ghost-.*)$/,
  terrasse: new RegExp(`^(${HOUSE}|lawn-new|turf-.*)$`),
  piscine: new RegExp(`^(${HOUSE}|doorstep|lawn)$`),
  // `glass` is the kitchen window; the glazed doors of the appliances have their own name.
  kitchen: /^(kitchen-floor|floor-joint|room-wall|window-frame|glass|plant-.*)$/,
  // The arrow points south in the picture, anywhere on a table.
  roof: /^arrow$/,
  // Without its street, the house stands larger on the table.
  immobilier: /^(road|line|sidewalk)$/,
};
/** The path to the door goes too, for the same reason. */
const PATH = 'decor-paving';

export interface Product {
  mode: ArMode;
  params: ResolvedParams;
  model: SceneModel;
}

export function productOf(params: SceneParams): Product {
  const resolved = resolveParams(params);
  const mode = arMode(params);
  const model = buildModel(resolved, mode === 'table' ? 'studio' : 'plain');
  const site = SITE[params.preset];
  const kept = (mat: string): boolean => mat !== PATH && !site?.test(mat);
  return {
    mode,
    params: resolved,
    model: { ...model, parts: model.parts.filter((part) => kept(part.mat)), polys: model.polys.filter((poly) => kept(poly.mat)) },
  };
}

/** Usual scales of models: 1/5, 1/10, 1/20… */
const SCALES = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 500];
/** Largest side of a model that stands on a table, in metres. */
export const TABLE_SPAN = 0.45;

/** Denominator of the scale that brings `span` metres down to a table: 25 for a model at 1/25. */
export function tableScale(span: number): number {
  return SCALES.find((n) => span / n <= TABLE_SPAN) ?? Math.ceil(span / TABLE_SPAN);
}
