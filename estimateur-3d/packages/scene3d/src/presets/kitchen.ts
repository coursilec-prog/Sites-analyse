import { colorName, formatNumber } from '../describe';
import type { Sketch } from '../fallback-svg';
import { KITCHEN, kitchenLayout, runRect } from '../layout/kitchen';
import type { ResolvedKitchen } from '../params';
import { clamp, safeColor } from '../params';
import type { KitchenAppliances, KitchenFronts, KitchenIsland, KitchenLayout, KitchenParams, KitchenWallUnits, KitchenWorktop } from '../types';
import type { PresetKit } from './types';

const NBSP = ' ';
const LAYOUTS: readonly KitchenLayout[] = ['straight', 'l-shape', 'u-shape', 'galley', 'island', 'peninsula'];
const WALL_UNITS: readonly KitchenWallUnits[] = ['none', 'partial', 'full'];
const FRONTS: readonly KitchenFronts[] = ['melamine', 'laminate', 'lacquer', 'solid-wood'];
const WORKTOPS: readonly KitchenWorktop[] = ['laminate', 'wood', 'quartz', 'granite', 'ceramic'];
const APPLIANCES: readonly KitchenAppliances[] = ['none', 'essential', 'comfort', 'premium'];
const ISLANDS: readonly KitchenIsland[] = ['plain', 'sink', 'hob'];

const oneOf = <T extends string>(values: readonly T[], value: unknown, fallback: T): T =>
  typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : fallback;
const num = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

export const KITCHEN_WHITE = '#f1ece1';

export function resolveKitchen(p: KitchenParams): ResolvedKitchen {
  return {
    family: 'interior',
    preset: 'kitchen',
    layout: oneOf(LAYOUTS, p.layout, 'l-shape'),
    withIsland: p.withIsland ?? false,
    islandMax: clamp(num(p.islandMax, 2.4), 1.2, 3),
    handles: p.handles !== false,
    wallA: clamp(num(p.wallA, 3.6), 1.8, 10),
    wallB: clamp(num(p.wallB, 2.4), 1.8, 6),
    wallC: clamp(num(p.wallC, 2.4), 1.8, 6),
    wallUnits: oneOf(WALL_UNITS, p.wallUnits, 'partial'),
    columns: Math.round(clamp(num(p.columns, 1), 0, 4)),
    island: oneOf(ISLANDS, p.island, 'plain'),
    fronts: oneOf(FRONTS, p.fronts, 'melamine'),
    frontColor: safeColor(p.frontColor, KITCHEN_WHITE),
    worktop: oneOf(WORKTOPS, p.worktop, 'laminate'),
    appliances: oneOf(APPLIANCES, p.appliances, 'comfort'),
    splashback: p.splashback === true,
    newFloor: p.newFloor === true,
    timeOfDay: clamp(num(p.timeOfDay, 15), 6, 20),
  };
}

/* ------------------------------------------------------------------ text */

const metres = (value: number): string => `${formatNumber(value)}${NBSP}m`;
const count = (n: number, one: string, many: string): string => `${n}${NBSP}${n > 1 ? many : one}`;

const LAYOUT_TEXT: Record<KitchenLayout, string> = {
  straight: 'Cuisine en I, le long d’un mur',
  'l-shape': 'Cuisine en L',
  'u-shape': 'Cuisine en U',
  galley: 'Cuisine en deux rangées face à face',
  island: 'Cuisine avec îlot central',
  peninsula: 'Cuisine avec péninsule',
};
const FRONT_TEXT: Record<KitchenFronts, string> = {
  melamine: 'façades mélaminées',
  laminate: 'façades stratifiées',
  lacquer: 'façades laquées brillantes',
  'solid-wood': 'façades en bois massif à cadre',
};
const WORKTOP_TEXT: Record<KitchenWorktop, string> = {
  laminate: 'plan de travail stratifié',
  wood: 'plan de travail en bois',
  quartz: 'plan de travail en quartz',
  granite: 'plan de travail en granit',
  ceramic: 'plan de travail en céramique',
};
const APPLIANCE_TEXT: Record<KitchenAppliances, string> = {
  none: 'sans électroménager',
  essential: 'électroménager essentiel (plaque, four, hotte)',
  comfort: 'électroménager confort (plaque, four, hotte)',
  premium: 'électroménager premium (grande plaque, four, hotte)',
};
const ISLAND_TEXT: Record<KitchenIsland, string> = { plain: '', sink: ' avec évier', hob: ' avec plaque de cuisson' };
/** Front colours of the form, by their indicative hex. */
const FRONT_COLORS: Record<string, string> = {
  '#f1ece1': 'blanc pur',
  '#c5c7c4': 'gris clair',
  '#383e42': 'gris anthracite',
  '#27352a': 'vert sapin',
  '#2a3756': 'bleu saphir',
  '#9a6b3f': 'ton bois',
};
export const frontColorName = (hex: string): string => FRONT_COLORS[hex.toLowerCase()] ?? colorName(hex);

function wallsText(p: ResolvedKitchen): string {
  switch (p.layout) {
    case 'l-shape':
      return `murs de ${metres(p.wallA)} et ${metres(p.wallB)}`;
    case 'u-shape':
      return `murs de ${metres(p.wallA)}, ${metres(p.wallB)} et ${metres(p.wallC)}`;
    case 'galley':
      return `rangées de ${metres(p.wallA)} et ${metres(p.wallB)}`;
    case 'peninsula':
      return `mur de ${metres(p.wallA)}, péninsule de ${metres(p.wallB)}`;
    default:
      return `mur de ${metres(p.wallA)}`;
  }
}

export function describeKitchen(p: ResolvedKitchen): string {
  const layout = kitchenLayout(p);
  const base = layout.runs.reduce((sum, run) => sum + run.cabinets.length, 0);
  const upper = layout.runs.reduce((sum, run) => sum + run.wallCabinets.length, 0);
  const parts = [`${LAYOUT_TEXT[p.layout]} (${wallsText(p)}), pièce ouverte à l’avant`];
  const units = [count(base, 'meuble bas', 'meubles bas')];
  if (upper > 0) units.push(count(upper, 'meuble haut', 'meubles hauts'));
  if (layout.columns > 0) units.push(count(layout.columns, 'colonne', 'colonnes'));
  parts.push(units.join(', '));
  if (layout.island) parts.push(`îlot de ${metres(layout.island.length)}${ISLAND_TEXT[p.island]}, avec tabourets`);
  parts.push(`${FRONT_TEXT[p.fronts]} ${frontColorName(p.frontColor)}, poignées en barre`);
  parts.push(`${WORKTOP_TEXT[p.worktop]} continu${p.splashback ? ', crédence assortie' : ''}`);
  parts.push(APPLIANCE_TEXT[p.appliances]);
  if (p.newFloor) parts.push('nouveau carrelage au sol');
  return `${parts.join(`${NBSP}; `)}.`;
}

export function kitchenNotice(p: ResolvedKitchen): string | null {
  const layout = kitchenLayout(p);
  if (layout.columnsDropped <= 0) return null;
  return layout.columns === 0
    ? 'Aucune colonne ne tient sur les murs indiqués : la cuisine est dessinée sans colonne.'
    : `${layout.columns > 1 ? 'Seules' : 'Seule'} ${count(layout.columns, 'colonne tient', 'colonnes tiennent')} sur les murs indiqués : la cuisine est dessinée avec ce nombre.`;
}

/* ---------------------------------------------------------------- sketch */

const FLOOR = '#efe7da';
const WALL = '#cfc6b8';
const WORKTOP: Record<KitchenWorktop, string> = {
  laminate: '#d8d2c8',
  wood: '#c79b6d',
  quartz: '#f1efea',
  granite: '#55565a',
  ceramic: '#b9b4ac',
};

/** Plan seen from above: the back wall at the top. */
export function sketchKitchen(p: ResolvedKitchen, s: Sketch): string {
  const layout = kitchenLayout(p);
  const y = (z: number): number => layout.depth - z;
  const rect = (r: { x0: number; x1: number; z0: number; z1: number }, fill: string, stroke?: string): void => {
    s.rect(r.x0, y(r.z1), r.x1 - r.x0, r.z1 - r.z0, fill, stroke);
  };
  rect({ x0: 0, x1: layout.width, z0: 0, z1: layout.depth }, FLOOR, '#b8ad9d');
  rect({ x0: -0.12, x1: layout.walls.back, z0: -0.12, z1: 0 }, WALL);
  if (layout.walls.left > 0) rect({ x0: -0.12, x1: 0, z0: 0, z1: layout.walls.left }, WALL);
  if (layout.walls.right > 0) rect({ x0: layout.width, x1: layout.width + 0.12, z0: 0, z1: layout.walls.right }, WALL);
  for (const run of layout.runs) {
    let t = 0;
    for (const w of run.cabinets) {
      rect(runRect(run, t, t + w, 0, KITCHEN.depth), WORKTOP[p.worktop]);
      t += w;
    }
    for (let i = 0; i < run.columns; i++) {
      rect(runRect(run, run.length + i * KITCHEN.column, run.length + (i + 1) * KITCHEN.column, 0, KITCHEN.depth), p.frontColor);
    }
  }
  if (layout.island) {
    const i = layout.island;
    rect({ x0: i.x - i.length / 2, x1: i.x + i.length / 2, z0: i.z - KITCHEN.islandDepth / 2, z1: i.z + KITCHEN.islandDepth / 2 }, WORKTOP[p.worktop]);
    s.note(i.x, y(i.z) - 0.1, 'Îlot');
  }
  const total = layout.runs.reduce((sum, run) => sum + run.cabinets.length, 0);
  s.width(0, layout.width, `${formatNumber(layout.width)}${NBSP}m`);
  return `Plan schématique vu de dessus : ${total}${NBSP}meuble${total > 1 ? 's' : ''} bas${layout.columns > 0 ? `, ${layout.columns}${NBSP}colonne${layout.columns > 1 ? 's' : ''}` : ''}.`;
}

export const preset: PresetKit<KitchenParams, ResolvedKitchen> = {
  resolve: resolveKitchen,
  defaults: () => ({ family: 'interior', preset: 'kitchen', layout: 'l-shape', wallA: 3.6, wallB: 2.4, columns: 1, wallUnits: 'partial' }),
  describe: describeKitchen,
  notice: kitchenNotice,
  sketch: sketchKitchen,
};
