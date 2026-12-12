import type { PropertyParams } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { compact, list, number, pick, text } from './values';
import type { Values } from './values';

const PROPERTY_KIND: Record<string, PropertyParams['kind']> = {
  appartement: 'apartment',
  maison: 'house',
};
const PROPERTY_STOREYS: Record<string, number> = {
  'plain-pied': 1,
  etage: 2,
};
/** Construction period → look of the building; an unknown period keeps the scene default. */
const PROPERTY_STYLE: Record<string, NonNullable<PropertyParams['style']>> = {
  'avant-1948': 'traditional',
  '1948-1974': 'postwar',
  '1975-2000': 'suburban',
  '2001-2012': 'suburban',
  'apres-2012': 'contemporary',
};

function property(values: Values): PropertyParams {
  const kind = pick(PROPERTY_KIND, text(values, 'type')) ?? 'apartment';
  const assets = list(values, 'atouts');
  return compact<PropertyParams>({
    family: 'building',
    preset: 'immobilier',
    kind,
    area: number(values, 'surface') ?? 65,
    rooms: number(values, 'pieces'),
    storeys: kind === 'house' ? pick(PROPERTY_STOREYS, text(values, 'niveaux')) : undefined,
    plot: kind === 'house' ? number(values, 'terrain') : undefined,
    floor: kind === 'apartment' ? number(values, 'etage') : undefined,
    style: pick(PROPERTY_STYLE, text(values, 'epoque')),
    balcony: assets.includes('balcon'),
    terrace: assets.includes('terrasse'),
    garden: assets.includes('jardin'),
    parking: assets.includes('stationnement'),
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'building', preset: 'immobilier' }, build: property } };
