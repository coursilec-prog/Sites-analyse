import { joineryItems } from '@e3d/core';
import type { JoineryItem, JoineryKind, JoineryMaterial, JoineryOpening, JoineryParams, JoineryGlazing, ShutterDrive } from '@e3d/scene3d';
import { ENERGY_BLOCKS } from '../components/EnergyBlocks';
import type { UiTrade } from './types';
import { colorOf, compact, pick, text } from './values';
import type { Values } from './values';

const KINDS: Record<string, JoineryKind> = {
  fenetre: 'window',
  'porte-fenetre': 'french-window',
  'baie-coulissante': 'bay',
  'porte-entree': 'entrance-door',
  'volet-roulant': 'shutter',
};
const OPENINGS: Record<string, JoineryOpening> = {
  battant: 'casement',
  'oscillo-battant': 'tilt-turn',
  coulissant: 'sliding',
  fixe: 'fixed',
  galandage: 'pocket',
};
const MATERIALS: Record<string, JoineryMaterial> = { pvc: 'pvc', alu: 'aluminium', bois: 'wood', mixte: 'mixed' };
const GLAZING: Record<string, JoineryGlazing> = { double: 'double', triple: 'triple', phonique: 'acoustic', retardateur: 'security' };
const DRIVES: Record<string, ShutterDrive> = { manuel: 'manual', electrique: 'electric', solaire: 'solar' };
const SHUTTERS: Record<string, ShutterDrive | 'none'> = { aucun: 'none', ...DRIVES };
/** Two-tone joinery: anthracite outside, white inside (indicative colours). */
const TWO_TONE = { outside: '#383e42', inside: '#f1f0ea' } as const;

function joinery(values: Values): JoineryParams {
  // Same products, sizes and openings as the estimate (core `joineryItems`), in metres.
  const items: JoineryItem[] = joineryItems(values).map((item) =>
    compact<JoineryItem>({
      kind: KINDS[item.product] as JoineryKind,
      count: item.quantity,
      width: item.width / 100,
      height: item.height / 100,
      opening: item.opening === null ? undefined : pick(OPENINGS, item.opening),
    }),
  );
  const finish = text(values, 'couleur');
  const twoTone = finish === 'bicolore';
  return compact<JoineryParams>({
    family: 'interior',
    preset: 'joinery',
    items,
    material: pick(MATERIALS, text(values, 'materiau')),
    color: twoTone ? TWO_TONE.outside : finish === undefined || finish === 'bicolore' ? undefined : colorOf(values, 'couleur'),
    innerColor: twoTone ? TWO_TONE.inside : undefined,
    glazing: pick(GLAZING, text(values, 'vitrage')),
    shutter: pick(SHUTTERS, text(values, 'volet')),
    shutterOnlyDrive: pick(DRIVES, text(values, 'voletManoeuvre')),
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'interior', preset: 'joinery' }, build: joinery }, blocks: ENERGY_BLOCKS };
