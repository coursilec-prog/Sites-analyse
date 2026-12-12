import type { PoolParams, SpaParams } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { compact, list, number, pick, text } from './values';
import type { Values } from './values';

const POOL_SHAPE: Record<string, NonNullable<PoolParams['shape']>> = {
  rectangle: 'rectangle',
  arrondie: 'rounded',
  roman: 'roman',
  libre: 'freeform',
};
const POOL_FINISH: Record<string, NonNullable<PoolParams['finish']>> = {
  'liner-bleu': 'liner-blue',
  'liner-sable': 'liner-sand',
  'liner-gris': 'liner-grey',
  'liner-noir': 'liner-black',
  membrane: 'membrane',
  carrelage: 'tiles',
};
const POOL_SAFETY: Record<string, NonNullable<PoolParams['safety']>> = {
  alarme: 'alarm',
  barriere: 'fence',
  volet: 'slatted-cover',
  couverture: 'bar-cover',
  abri: 'enclosure',
};
const POOL_BOTTOM: Record<string, NonNullable<PoolParams['bottom']>> = {
  plat: 'flat',
  pente: 'slope',
};
const POOL_DECK: Record<string, NonNullable<PoolParams['deckMaterial']>> = {
  'beton-desactive': 'concrete',
  composite: 'composite',
  pierre: 'stone',
};
const SPA_KIND: Record<string, NonNullable<SpaParams['kind']>> = {
  rigide: 'freestanding',
  encastrable: 'inground',
};

function piscine(values: Values): PoolParams {
  if (text(values, 'projet') === 'spa') {
    return {
      family: 'pool',
      preset: 'piscine',
      length: 8,
      width: 4,
      spa: compact<SpaParams>({ seats: number(values, 'spaPlaces') ?? 4, kind: pick(SPA_KIND, text(values, 'spaType')) }),
    };
  }
  // Hidden answers are absent: a shell or a mini pool comes with its own (white) finish, and a
  // renovation that keeps its lining or its safety device does not say which one it has.
  const confort = list(values, 'confort');
  return compact<PoolParams>({
    family: 'pool',
    preset: 'piscine',
    length: number(values, 'longueur') ?? 8,
    width: number(values, 'largeur') ?? 4,
    shape: pick(POOL_SHAPE, text(values, 'forme') ?? text(values, 'formeStandard')),
    bottom: pick(POOL_BOTTOM, text(values, 'fond')),
    finish: pick(POOL_FINISH, text(values, 'revetement')),
    safety: pick(POOL_SAFETY, text(values, 'securite')),
    stairs: confort.includes('escalier'),
    lights: confort.includes('led'),
    heatPump: confort.includes('pac'),
    robot: confort.includes('robot'),
    deck: number(values, 'plageSurface') ?? 0,
    deckMaterial: pick(POOL_DECK, text(values, 'plageMateriau')),
    spa: null,
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'pool', preset: 'piscine' }, build: piscine } };
