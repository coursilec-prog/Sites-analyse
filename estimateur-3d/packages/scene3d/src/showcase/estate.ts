/**
 * A whole property as an architect's model: every piece of it is one of the domains that the site prices.
 * It is no preset of the scenes: it has no parameter, and its pieces are staged by their `tag`.
 *
 * Tags: `toiture`, `photovoltaique`, `pergola`, `veranda`, `carport`, `cloture-portail`, `terrasse`,
 * `piscine-spa`, `pompe-a-chaleur`, `climatisation`, `extension`, `menuiseries`, `cuisine`, `salle-de-bain`
 * and `agence-immobiliere` for the domains; for the rest, `sol` (turf, drive, slab and floors), `murs`,
 * `interieur` (furniture) and `jardin` (plants). The roof is a lid: its gables and its ceiling go with it.
 * The property has its own trees: a stage must not add any (`trees: false`).
 */
import { cornersOf } from '../layout/site';
import { SITE_COLORS } from '../model/common';
import { hullOf } from '../model/land';
import type { SceneModel, Vec3 } from '../model/parts';
import { additions } from './additions';
import { LAND, garden } from './garden';
import { GROUND, house } from './house';
import { together } from './kit';
import { PALETTE } from './palette';

export interface Zone {
  /** Box to frame. */
  min: Vec3;
  max: Vec3;
  /** Angles from which it shows best, in degrees, as in `SceneModel.view`. */
  azimuth: number;
  polar: number;
}

/** Where to look at each domain. */
export const ZONES: Record<string, Zone> = {
  toiture: { min: [-3, 2.4, -8.7], max: [8.8, 6.95, 0.3], azimuth: 25, polar: 55 },
  photovoltaique: { min: [1.2, 3.4, -3.5], max: [8.5, 5.6, -0.4], azimuth: 12, polar: 48 },
  pergola: { min: [3.8, 0, -0.2], max: [8.2, 2.6, 3.2], azimuth: 35, polar: 64 },
  veranda: { min: [8.3, -0.1, -8], max: [11.9, 2.9, -3.2], azimuth: 44, polar: 58 },
  carport: { min: [-12.3, -0.1, -5], max: [-6.6, 3.1, 0.7], azimuth: 10, polar: 66 },
  'cloture-portail': { min: [-12.7, -0.1, 9], max: [-3, 1.6, 9.7], azimuth: -14, polar: 70 },
  terrasse: { min: [2.8, -0.1, -0.2], max: [11.4, 1.2, 3.8], azimuth: 24, polar: 54 },
  'piscine-spa': { min: [1.6, -0.1, 3.7], max: [12.3, 1.1, 7.7], azimuth: 26, polar: 54 },
  'pompe-a-chaleur': { min: [8.4, -0.1, -3.3], max: [9.4, 1.5, -1.8], azimuth: 58, polar: 70 },
  climatisation: { min: [8.4, 1.3, -1.5], max: [8.9, 2.4, -0.3], azimuth: 60, polar: 74 },
  extension: { min: [-6.7, -0.1, -4.9], max: [-2.6, 3.2, 0.5], azimuth: 6, polar: 66 },
  menuiseries: { min: [-2.5, 0, -0.5], max: [4.4, 2.5, 0.1], azimuth: -10, polar: 78 },
  cuisine: { min: [0.8, 0, -8], max: [4.6, 2.4, -5], azimuth: 14, polar: 44 },
  'salle-de-bain': { min: [-2.4, 0, -8], max: [0.8, 2.4, -5.7], azimuth: 8, polar: 38 },
  'agence-immobiliere': { min: [-6.2, -0.1, 8.2], max: [-4.6, 2.3, 8.9], azimuth: 10, polar: 74 },
};

export function buildEstate(): SceneModel {
  const { parts, polys } = together(house(), additions(), garden());
  const { min, max, depth } = LAND;
  const block = [min[0], max[0]].flatMap((x) => [min[1], max[1]].flatMap((z): Vec3[] => [[x, GROUND, z], [x, GROUND - depth, z]]));
  const frame = hullOf([...block, ...parts.flatMap(cornersOf)]);
  const top = Math.max(...frame.map((point) => point[1]));
  return {
    parts,
    polys,
    materials: { ...PALETTE },
    focus: { min: [min[0], GROUND, min[1]], max: [max[0], top, max[1]] },
    frame,
    bounds: { min: [min[0], GROUND - depth, min[1]], max: [max[0], top, max[1]] },
    ground: { color: SITE_COLORS.lawn, y: GROUND },
    timeOfDay: 10,
    view: { azimuth: 32, polar: 61 },
    land: LAND,
  };
}
