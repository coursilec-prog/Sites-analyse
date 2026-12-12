import type { GardenPath, TerraceParams } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { compact, list, number, pick, text } from './values';
import type { Values } from './values';

const TERRACE_SHAPE: Record<string, NonNullable<TerraceParams['shape']>> = {
  rectangle: 'rectangle',
  'en-l': 'l-shape',
};
const TERRACE_MATERIAL: Record<string, NonNullable<TerraceParams['material']>> = {
  'pin-traite': 'pine',
  exotique: 'exotic',
  composite: 'composite',
  'gres-cerame': 'porcelain',
  pierre: 'stone',
  'beton-desactive': 'concrete',
};
const LAWN_KIND: Record<string, NonNullable<TerraceParams['lawnKind']>> = {
  seme: 'seeded',
  rouleau: 'turf',
};
const PATH_MATERIAL: Record<string, NonNullable<GardenPath['material']>> = {
  gravier: 'gravel',
  paves: 'pavers',
  dalles: 'slabs',
  'beton-desactive': 'concrete',
};

function terrasse(values: Values): TerraceParams {
  // A fence or gate asked for in the same project is not drawn: the clôture trade has its own scene.
  const projects = list(values, 'projet');
  const path: GardenPath | null = projects.includes('allee')
    ? compact<GardenPath>({
        length: number(values, 'alleeLongueur') ?? 8,
        width: number(values, 'alleeLargeur') ?? 1.2,
        material: pick(PATH_MATERIAL, text(values, 'alleeMateriau')),
      })
    : null;
  return compact<TerraceParams>({
    family: 'ground',
    preset: 'terrasse',
    terrace: projects.includes('terrasse'),
    length: number(values, 'longueur') ?? 5,
    width: number(values, 'largeur') ?? 4,
    shape: pick(TERRACE_SHAPE, text(values, 'forme')),
    material: pick(TERRACE_MATERIAL, text(values, 'revetement')),
    raised: text(values, 'hauteur') === 'surelevee',
    railing: number(values, 'gardeCorps'),
    steps: number(values, 'marches'),
    lights: number(values, 'eclairage'),
    planter: values['jardiniere'] === true,
    lawn: projects.includes('gazon') ? (number(values, 'gazonSurface') ?? 0) : 0,
    lawnKind: pick(LAWN_KIND, text(values, 'gazonType')),
    path,
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'ground', preset: 'terrasse' }, build: terrasse } };
