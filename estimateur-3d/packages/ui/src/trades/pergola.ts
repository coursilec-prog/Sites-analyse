import type { PergolaParams, PergolaSide, SideClosure } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { colorOf, compact, list, number, pick, text } from './values';
import type { Values } from './values';

const PERGOLA_ROOF: Record<string, NonNullable<PergolaParams['roof']>> = {
  bioclimatique: 'louvers',
  'alu-toit-fixe': 'fixed',
  'toile-retractable': 'canvas',
  bois: 'wood',
};
const PERGOLA_MOUNT: Record<string, NonNullable<PergolaParams['mount']>> = {
  adossee: 'wall',
  autoportee: 'freestanding',
};
const PERGOLA_CLOSURE: Record<string, SideClosure> = {
  aucune: 'none',
  'store-zip': 'zip-screen',
  'vitrage-coulissant': 'glass',
  claustra: 'slats',
};
/** The template closes the lateral sides first, then the front. */
const PERGOLA_CLOSING_ORDER: readonly PergolaSide[] = ['left', 'right', 'front'];

function pergola(values: Values): PergolaParams {
  const closure = pick(PERGOLA_CLOSURE, text(values, 'fermeture')) ?? 'none';
  const closedCount = Math.max(0, Math.min(PERGOLA_CLOSING_ORDER.length, Math.round(number(values, 'cotesFermes') ?? 0)));
  const sides: Partial<Record<PergolaSide, SideClosure>> = {};
  if (closure !== 'none') {
    for (const side of PERGOLA_CLOSING_ORDER.slice(0, closedCount)) sides[side] = closure;
  }
  const options = list(values, 'options');
  return compact<PergolaParams>({
    family: 'frame',
    preset: 'pergola',
    width: number(values, 'largeur') ?? 4,
    depth: number(values, 'avancee') ?? 3,
    height: number(values, 'hauteur') ?? 2.5,
    roof: pick(PERGOLA_ROOF, text(values, 'type')),
    mount: pick(PERGOLA_MOUNT, text(values, 'implantation')),
    color: colorOf(values),
    sides,
    led: options.includes('led'),
    heater: options.includes('chauffage-infrarouge'),
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'frame', preset: 'pergola' }, build: pergola } };
