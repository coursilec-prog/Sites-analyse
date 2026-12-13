import type { KitchenAppliances, KitchenFronts, KitchenIsland, KitchenLayout, KitchenParams, KitchenWallUnits, KitchenWorktop } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { colorOf, compact, list, number, pick, text } from './values';
import type { Values } from './values';

const LAYOUTS: Record<string, KitchenLayout> = {
  i: 'straight',
  l: 'l-shape',
  u: 'u-shape',
  parallele: 'galley',
  ilot: 'island',
  peninsule: 'peninsula',
};
const WALL_UNITS: Record<string, KitchenWallUnits> = { aucun: 'none', partiels: 'partial', 'pleine-longueur': 'full' };
const FRONTS: Record<string, KitchenFronts> = { melamine: 'melamine', stratifie: 'laminate', laque: 'lacquer', 'bois-massif': 'solid-wood' };
const WORKTOPS: Record<string, KitchenWorktop> = { stratifie: 'laminate', bois: 'wood', quartz: 'quartz', granit: 'granite', ceramique: 'ceramic' };
const APPLIANCES: Record<string, KitchenAppliances> = { aucun: 'none', essentiel: 'essential', confort: 'comfort', premium: 'premium' };
const ISLANDS: Record<string, KitchenIsland> = { simple: 'plain', evier: 'sink', plaque: 'hob' };

function kitchen(values: Values): KitchenParams {
  // The scene fills the walls with the same rules as the estimate (core `kitchenPlan`).
  const extras = list(values, 'annexes');
  return compact<KitchenParams>({
    family: 'interior',
    preset: 'kitchen',
    layout: pick(LAYOUTS, text(values, 'implantation')),
    wallA: number(values, 'murA'),
    wallB: number(values, 'murB'),
    wallC: number(values, 'murC'),
    wallUnits: pick(WALL_UNITS, text(values, 'meublesHauts')),
    columns: number(values, 'colonnes'),
    island: pick(ISLANDS, text(values, 'ilot')),
    fronts: pick(FRONTS, text(values, 'facades')),
    frontColor: colorOf(values, 'couleurFacades'),
    worktop: pick(WORKTOPS, text(values, 'plan')),
    appliances: pick(APPLIANCES, text(values, 'electromenager')),
    splashback: extras.includes('credence'),
    newFloor: extras.includes('sol'),
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'interior', preset: 'kitchen' }, build: kitchen } };
