import { formatNumber } from '../describe';
import type { Sketch } from '../fallback-svg';
import { bathroomLayout } from '../layout/bathroom';
import type { Placed } from '../layout/bathroom';
import type { ResolvedBathroom } from '../params';
import { clamp } from '../params';
import type { BathroomBathing, BathroomFloor, BathroomParams, BathroomRange, BathroomSafety, BathroomShape, BathroomWalls, BathroomWc } from '../types';
import type { PresetKit } from './types';

const NBSP = ' ';
const SHAPES: readonly BathroomShape[] = ['rectangle', 'l-shape', 'attic'];
const BATHING: readonly BathroomBathing[] = ['walk-in', 'low-tray', 'safe-shower', 'bathtub', 'both'];
const WALLS: readonly BathroomWalls[] = ['tiles', 'panels', 'paint'];
const FLOORS: readonly BathroomFloor[] = ['tiles', 'vinyl'];
const RANGES: readonly BathroomRange[] = ['essential', 'comfort', 'premium'];
const WCS: readonly BathroomWc[] = ['wall-hung', 'raised', 'floor', 'none'];
const SAFETY: readonly BathroomSafety[] = ['seat', 'grab-bars', 'wc-bar', 'pivot-door', 'thermostatic', 'non-slip'];

const oneOf = <T extends string>(values: readonly T[], value: unknown, fallback: T): T =>
  typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : fallback;
const num = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

export function resolveBathroom(p: BathroomParams): ResolvedBathroom {
  const bathing = oneOf(BATHING, p.bathing, 'low-tray');
  const safety = Array.isArray(p.safety) ? SAFETY.filter((item) => (p.safety as unknown[]).includes(item)) : [];
  return {
    family: 'interior',
    preset: 'bathroom',
    area: clamp(num(p.area, 6), 2, 15),
    shape: oneOf(SHAPES, p.shape, 'rectangle'),
    bathing,
    replacedBathtub: p.replacedBathtub === true && bathing !== 'bathtub' && bathing !== 'both',
    doubleBasin: p.doubleBasin === true,
    wc: oneOf(WCS, p.wc, 'floor'),
    walls: oneOf(WALLS, p.walls, 'tiles'),
    floor: oneOf(FLOORS, p.floor, 'tiles'),
    range: oneOf(RANGES, p.range, 'comfort'),
    safety,
    towelRail: p.towelRail === true,
    timeOfDay: clamp(num(p.timeOfDay, 11), 6, 20),
  };
}

/* ------------------------------------------------------------------ text */

const SHAPE_TEXT: Record<BathroomShape, string> = {
  rectangle: 'rectangulaire',
  'l-shape': 'en L',
  attic: 'sous pente',
};
const BATHING_TEXT: Record<BathroomBathing, string> = {
  'walk-in': 'douche de plain-pied avec paroi fixe',
  'low-tray': 'douche à receveur extra-plat',
  'safe-shower': 'douche sécurisée à seuil réduit, porte pivotante et barre d’appui',
  bathtub: 'baignoire',
  both: 'baignoire et douche',
};
const WALL_TEXT: Record<BathroomWalls, string> = {
  tiles: 'murs carrelés',
  panels: 'murs en panneaux muraux',
  paint: 'murs peints, carrelage autour de la douche ou de la baignoire',
};
const FLOOR_TEXT: Record<BathroomFloor, string> = { tiles: 'sol carrelé', vinyl: 'sol vinyle imitation parquet' };
const RANGE_TEXT: Record<BathroomRange, string> = {
  essential: 'meuble vasque simple et miroir',
  comfort: 'meuble vasque et miroir',
  premium: 'meuble vasque haut de gamme, vasque posée et miroir lumineux',
};
const SAFETY_TEXT: Record<BathroomSafety, string> = {
  seat: 'siège de douche rabattable',
  'grab-bars': 'barres d’appui',
  'wc-bar': 'barre d’appui près du WC',
  'pivot-door': 'porte de douche pivotante',
  thermostatic: 'mitigeur thermostatique',
  'non-slip': 'sol de douche antidérapant',
};
const OMITTED_TEXT: Record<BathroomLayout['omitted'][number], string> = { shower: 'la douche', basins: 'le lavabo', wc: 'le WC', towel: 'le sèche-serviettes' };
type BathroomLayout = ReturnType<typeof bathroomLayout>;

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

export function describeBathroom(p: ResolvedBathroom): string {
  const layout = bathroomLayout(p);
  const parts = [
    `Salle de bain ${SHAPE_TEXT[p.shape]} de ${formatNumber(p.area, 1)}${NBSP}m², ouverte à l’avant${layout.door ? ', avec porte et ' : ' (côté de la porte), avec '}${p.shape === 'attic' ? 'fenêtre de toit' : 'fenêtre'}`,
  ];
  const bathing = BATHING_TEXT[p.bathing];
  parts.push(p.replacedBathtub ? `${bathing} à la place de l’ancienne baignoire, dessinée en transparence` : bathing);
  if (layout.basins) parts.push(p.doubleBasin ? `${RANGE_TEXT[p.range]}, double vasque` : RANGE_TEXT[p.range]);
  if (layout.wc) parts.push(p.wc === 'wall-hung' ? 'WC suspendu' : p.wc === 'raised' ? 'WC surélevé' : 'WC au sol');
  parts.push(`${WALL_TEXT[p.walls]}, ${FLOOR_TEXT[p.floor]}`);
  const safety = p.safety.filter((item) => !(item === 'pivot-door' && p.bathing === 'safe-shower'));
  if (safety.length > 0) parts.push(list(safety.map((item) => SAFETY_TEXT[item])));
  if (layout.towel) parts.push('sèche-serviettes');
  return `${parts.join(`${NBSP}; `)}.`;
}

export function bathroomNotice(p: ResolvedBathroom): string | null {
  const notes: string[] = [];
  const layout = bathroomLayout(p);
  if (layout.omitted.length > 0) {
    const what = list(layout.omitted.map((item) => OMITTED_TEXT[item]));
    notes.push(`Dans ${formatNumber(p.area, 1)}${NBSP}m², ${what} ne ${layout.omitted.length > 1 ? 'tiennent' : 'tient'} pas avec le reste : non dessiné${layout.omitted.length > 1 ? 's' : ''}.`);
  }
  if (p.shape !== 'rectangle') notes.push('Pièce dessinée sur un gabarit : la disposition réelle est relevée lors de la visite.');
  if (p.safety.includes('seat') && p.bathing === 'bathtub') notes.push('Le siège de douche est dessiné comme une planche de bain.');
  return notes.length > 0 ? notes.join(' ') : null;
}

/* ---------------------------------------------------------------- sketch */

const FLOOR = '#efe7da';
const WALL = '#cfc6b8';
const WHITE = '#ffffff';

/** Plan seen from above: the back wall at the top. */
export function sketchBathroom(p: ResolvedBathroom, s: Sketch): string {
  const layout = bathroomLayout(p);
  const D = layout.depth;
  const W = layout.width;
  const rect = (r: Pick<Placed, 'x0' | 'x1' | 'z0' | 'z1'>, fill: string, extra = ''): void => {
    s.rect(r.x0, D - r.z1, r.x1 - r.x0, r.z1 - r.z0, fill, undefined, extra);
  };
  rect({ x0: 0, x1: W, z0: 0, z1: D }, FLOOR);
  if (layout.notch) rect({ x0: layout.notch.x0, x1: W, z0: layout.notch.z0, z1: D }, '#ffffff', ' stroke-dasharray="6 4"');
  rect({ x0: -0.1, x1: W + 0.1, z0: -0.1, z1: 0 }, WALL);
  if (layout.door) {
    rect({ x0: -0.1, x1: 0, z0: 0, z1: layout.door.z0 }, WALL);
    rect({ x0: -0.1, x1: 0, z0: layout.door.z1, z1: D }, WALL);
  } else {
    rect({ x0: -0.1, x1: 0, z0: 0, z1: D }, WALL);
  }
  rect({ x0: W, x1: W + 0.1, z0: 0, z1: layout.notch ? layout.notch.z0 : D }, WALL);
  if (layout.ghost) rect(layout.ghost, 'none', ' stroke-dasharray="6 4"');
  if (layout.bathtub) {
    rect(layout.bathtub, WHITE);
    s.note((layout.bathtub.x0 + layout.bathtub.x1) / 2, D - (layout.bathtub.z0 + layout.bathtub.z1) / 2 - 0.1, 'Baignoire');
  }
  if (layout.shower) {
    rect(layout.shower, '#dfeaf0');
    s.note((layout.shower.x0 + layout.shower.x1) / 2, D - (layout.shower.z0 + layout.shower.z1) / 2 - 0.1, 'Douche');
  }
  if (layout.basins) rect(layout.basins, WHITE);
  if (layout.wc) {
    const wc = layout.wc;
    const cx = (wc.x0 + wc.x1) / 2;
    const cz = (wc.z0 + wc.z1) / 2;
    const along = wc.wall === 'back' ? [0.38, 0.55] : [0.55, 0.38];
    rect({ x0: cx - (along[0] as number) / 2, x1: cx + (along[0] as number) / 2, z0: cz - (along[1] as number) / 2, z1: cz + (along[1] as number) / 2 }, WHITE);
  }
  s.width(0, W, `${formatNumber(p.area, 1)}${NBSP}m²`);
  return 'Plan schématique vu de dessus : équipements placés le long des murs, porte à gauche.';
}

export const preset: PresetKit<BathroomParams, ResolvedBathroom> = {
  resolve: resolveBathroom,
  defaults: () => ({ family: 'interior', preset: 'bathroom', area: 6, bathing: 'low-tray', wc: 'floor', walls: 'tiles', floor: 'tiles', range: 'comfort' }),
  describe: describeBathroom,
  notice: bathroomNotice,
  sketch: sketchBathroom,
};
