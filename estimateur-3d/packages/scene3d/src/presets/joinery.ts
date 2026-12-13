import { colorName, formatNumber } from '../describe';
import type { Sketch } from '../fallback-svg';
import { JOINERY, JOINERY_DEFAULT_SIZE, joineryLayout, joineryMotion } from '../layout/joinery';
import type { ResolvedJoinery } from '../params';
import { clamp, DEFAULT_COLORS, safeColor } from '../params';
import type { JoineryGlazing, JoineryItem, JoineryKind, JoineryMaterial, JoineryOpening, JoineryParams, ShutterDrive } from '../types';
import type { PresetKit } from './types';

const NBSP = ' ';
const KINDS: readonly JoineryKind[] = ['window', 'french-window', 'bay', 'entrance-door', 'shutter'];
const OPENINGS: readonly JoineryOpening[] = ['casement', 'tilt-turn', 'sliding', 'fixed', 'pocket'];
const MATERIALS: readonly JoineryMaterial[] = ['pvc', 'aluminium', 'wood', 'mixed'];
const GLAZINGS: readonly JoineryGlazing[] = ['double', 'triple', 'acoustic', 'security'];
const DRIVES: readonly ShutterDrive[] = ['manual', 'electric', 'solar'];
const MAX_ITEMS = 5;

const oneOf = <T extends string>(values: readonly T[], value: unknown, fallback: T): T =>
  typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : fallback;
const num = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

export function resolveJoinery(p: JoineryParams): ResolvedJoinery {
  const given = Array.isArray(p.items) ? p.items.filter((item) => item && KINDS.includes(item.kind)).slice(0, MAX_ITEMS) : [];
  // No list: one window. An empty list (nothing chosen yet): the bare facade.
  const items: Array<Required<JoineryItem>> = (Array.isArray(p.items) ? given : [{ kind: 'window', count: 1 } as JoineryItem]).map((item) => {
    const size = JOINERY_DEFAULT_SIZE[item.kind];
    return {
      kind: item.kind,
      count: Math.round(clamp(num(item.count, 1), 1, 20)),
      width: clamp(num(item.width, size.width), 0.4, 4),
      height: clamp(num(item.height, size.height), 0.4, 2.6),
      opening: oneOf(OPENINGS, item.opening, item.kind === 'bay' ? 'sliding' : 'casement'),
    };
  });
  const material = oneOf(MATERIALS, p.material, 'pvc');
  const color = safeColor(p.color, DEFAULT_COLORS.white);
  const shutter = oneOf<ShutterDrive | 'none'>(['none', ...DRIVES], p.shutter, 'none');
  const openAmount = clamp(num(p.openAmount, 0.5), 0, 1);
  const shutterClosure = clamp(num(p.shutterClosure, 0.3), 0, 1);
  return {
    family: 'interior',
    preset: 'joinery',
    items,
    material,
    color,
    innerColor: safeColor(p.innerColor, material === 'mixed' ? DEFAULT_COLORS.wood : color),
    glazing: oneOf(GLAZINGS, p.glazing, 'double'),
    shutter,
    shutterOnlyDrive: oneOf(DRIVES, p.shutterOnlyDrive, 'electric'),
    openAmount,
    shutterClosure,
    timeOfDay: clamp(num(p.timeOfDay, 11), 6, 20),
    motion: joineryMotion(items, shutter, openAmount, shutterClosure),
  };
}

/* ------------------------------------------------------------------ text */

const KIND_NAMES: Record<JoineryKind, [string, string]> = {
  window: ['fenêtre', 'fenêtres'],
  'french-window': ['porte-fenêtre', 'portes-fenêtres'],
  bay: ['baie vitrée', 'baies vitrées'],
  'entrance-door': ['porte d’entrée', 'portes d’entrée'],
  shutter: ['volet roulant sur une fenêtre existante', 'volets roulants sur des fenêtres existantes'],
};
const OPENING_TEXT: Record<JoineryOpening, string> = {
  casement: 'ouverture à la française',
  'tilt-turn': 'ouverture oscillo-battante',
  sliding: 'ouverture coulissante',
  fixed: 'châssis fixe',
  pocket: 'ouverture à galandage',
};
const MATERIAL_TEXT: Record<JoineryMaterial, string> = {
  pvc: 'en PVC',
  aluminium: 'en aluminium',
  wood: 'en bois',
  mixed: 'mixtes aluminium et bois',
};
const GLAZING_TEXT: Record<JoineryGlazing, string> = {
  double: 'double vitrage',
  triple: 'triple vitrage',
  acoustic: 'vitrage phonique',
  security: 'vitrage retardateur d’effraction',
};
const DRIVE_TEXT: Record<ShutterDrive, [string, string]> = {
  manual: ['manuel', 'manuels'],
  electric: ['électrique', 'électriques'],
  solar: ['solaire', 'solaires'],
};

const size = (width: number, height: number): string => `${formatNumber(width)}${NBSP}×${NBSP}${formatNumber(height)}${NBSP}m`;

function itemText(item: Required<JoineryItem>, leaves: number): string {
  const [one, many] = KIND_NAMES[item.kind];
  const name = `${item.count}${NBSP}${item.count > 1 ? many : one} de ${size(item.width, item.height)}`;
  if (item.kind === 'entrance-door' || item.kind === 'shutter') return name;
  if (item.opening === 'fixed') return `${name}, ${OPENING_TEXT.fixed}`;
  return `${name}, ${leaves}${NBSP}${leaves > 1 ? 'vantaux' : 'vantail'}, ${OPENING_TEXT[item.opening]}`;
}

function colorText(p: ResolvedJoinery): string {
  if (p.innerColor !== p.color) return `, ${colorName(p.color)} dehors et ${colorName(p.innerColor)} dedans`;
  return ` ${colorName(p.color)}`;
}

export function describeJoinery(p: ResolvedJoinery): string {
  if (p.items.length === 0) return 'Façade de maison sur deux niveaux en vue de face, sans menuiserie choisie pour l’instant.';
  const layout = joineryLayout(p);
  const parts = [
    `Façade de maison sur deux niveaux en vue de face : ${p.items
      .map((item, index) => itemText(item, layout.units.find((unit) => unit.item === index)?.leaves.length ?? 0))
      .join(`${NBSP}; `)}`,
  ];
  if (p.items.some((item) => item.kind !== 'shutter')) {
    parts.push(`menuiseries ${MATERIAL_TEXT[p.material]}${colorText(p)}${p.items.some((item) => item.kind !== 'entrance-door' && item.kind !== 'shutter') ? `, ${GLAZING_TEXT[p.glazing]}` : ''}`);
  }
  const glazed = p.items.some((item) => item.kind === 'window' || item.kind === 'french-window' || item.kind === 'bay');
  if (glazed && p.shutter !== 'none') parts.push(`volets roulants ${DRIVE_TEXT[p.shutter][1]} avec coffre extérieur`);
  if (p.items.some((item) => item.kind === 'shutter')) parts.push(`volets seuls à manœuvre ${DRIVE_TEXT[p.shutterOnlyDrive][0]}`);
  return `${parts.join(`${NBSP}; `)}.`;
}

export function joineryNotice(p: ResolvedJoinery): string | null {
  const layout = joineryLayout(p);
  const notes: string[] = [];
  if (layout.drawn < layout.requested) {
    notes.push(`${layout.drawn}${NBSP}menuiseries dessinées sur ${layout.requested} : les autres sont identiques.`);
  }
  if (layout.units.some((unit) => unit.clipped)) {
    notes.push(`Hauteur dessinée limitée à ${formatNumber(JOINERY.head)}${NBSP}m par niveau : les cotes demandées restent celles du chiffrage.`);
  }
  return notes.length > 0 ? notes.join(' ') : null;
}

/* ---------------------------------------------------------------- sketch */

const INK = '#1f2933';
const WALL = '#e6dfd2';
const GLASS = '#cfe3ea';

export function sketchJoinery(p: ResolvedJoinery, s: Sketch): string {
  const layout = joineryLayout(p);
  const top = layout.top;
  s.rect(layout.x0, 0, layout.x1 - layout.x0, top, WALL, '#b8ad9d');
  s.polygon([[layout.x0 - 0.3, top], [layout.x1 + 0.3, top], [layout.x1 - 1.2, top + 1.6], [layout.x0 + 1.2, top + 1.6]], '#b5654a');
  s.rect(layout.x0, JOINERY.storey - 0.1, layout.x1 - layout.x0, 0.1, '#d6cdbd', '#b8ad9d');
  for (const unit of layout.units) {
    const w = unit.x1 - unit.x0;
    const h = unit.y1 - unit.y0;
    if (unit.kind === 'entrance-door') {
      s.rect(unit.x0, unit.y0, w, h, p.color);
      s.rect(unit.x0 + w * 0.62, unit.y0 + 0.4, w * 0.2, h - 0.8, GLASS);
    } else {
      s.rect(unit.x0, unit.y0, w, h, GLASS, INK, ' fill-opacity="0.85"');
      s.rect(unit.x0, unit.y0, w, h, 'none', p.color, ' stroke-width="5"');
      for (const leaf of unit.leaves.slice(1)) s.rect(leaf.x0 - 0.025, leaf.y0, 0.05, leaf.y1 - leaf.y0, p.color);
      if (unit.kind === 'window' || unit.kind === 'shutter') s.rect(unit.x0 - 0.05, unit.y0 - 0.06, w + 0.1, 0.06, '#d9d4ca');
    }
    if (unit.shutter) {
      s.rect(unit.x0 - 0.05, unit.y1, w + 0.1, 0.2, '#f4f2ec');
      const apron = h * p.motion.shutter;
      if (apron > 0.02) s.rect(unit.x0, unit.y1 - apron, w, apron, '#d6d4cf', INK, ' fill-opacity="0.9"');
    }
  }
  s.width(layout.x0, layout.x1, `Façade de ${formatNumber(layout.x1 - layout.x0, 1)}${NBSP}m (schéma)`);
  return `Vue de face schématique : ${layout.drawn}${NBSP}menuiserie${layout.drawn > 1 ? 's' : ''} dessinée${layout.drawn > 1 ? 's' : ''}.`;
}

export const preset: PresetKit<JoineryParams, ResolvedJoinery> = {
  resolve: resolveJoinery,
  defaults: () => ({
    family: 'interior',
    preset: 'joinery',
    items: [
      { kind: 'window', count: 4, width: 1.35, height: 1.2, opening: 'tilt-turn' },
      { kind: 'entrance-door', count: 1 },
    ],
    shutter: 'electric',
  }),
  describe: describeJoinery,
  notice: joineryNotice,
  sketch: sketchJoinery,
};
