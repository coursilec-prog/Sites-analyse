/**
 * `toiture` preset (roof family): resolution of the parameters, text alternative, notice and the
 * schematic front elevation. The 3D model is in `../model/presets/toiture.ts`.
 */
import { formatNumber } from '../describe';
import type { Sketch } from '../fallback-svg';
import { ROOFING, roofingLayout } from '../layout/roofing';
import type { ResolvedRoofing } from '../params';
import { clamp } from '../params';
import type { RoofCovering, RoofingParams, RoofingShape, RoofInsulation } from '../types';
import type { PresetKit } from './types';

const NBSP = ' ';
const finiteOr = (value: number | undefined, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const count = (value: number | undefined, fallback: number, max: number): number => Math.round(clamp(finiteOr(value, fallback), 0, max));
const metres = (value: number): string => `${formatNumber(value, 1)}${NBSP}m`;
const plural = (n: number, singular: string, pluralForm = `${singular}s`): string => `${n}${NBSP}${n > 1 ? pluralForm : singular}`;

const SHAPES: readonly RoofingShape[] = ['gable', 'hip', 'shed', 'flat', 'complex'];
const COVERINGS: readonly RoofCovering[] = ['clay-tile', 'concrete-tile', 'slate', 'metal', 'shingle'];
const INSULATIONS: readonly RoofInsulation[] = ['none', 'sarking', 'under-rafters'];
const oneOf = <T extends string>(list: readonly T[], value: T | undefined, fallback: T): T => (value !== undefined && list.includes(value) ? value : fallback);

export function resolveRoofing(p: RoofingParams): ResolvedRoofing {
  const shape = oneOf(SHAPES, p.shape, 'gable');
  const flat = shape === 'flat';
  return {
    family: 'roof',
    preset: 'toiture',
    shape,
    groundArea: clamp(finiteOr(p.groundArea, 100), 10, 600),
    pitch: flat ? 0 : clamp(finiteOr(p.pitch, 35), 15, 50),
    covering: oneOf(COVERINGS, p.covering, 'clay-tile'),
    coverColor: p.coverColor ?? null,
    storeys: Math.round(clamp(finiteOr(p.storeys, 2), 1, 3)),
    roofWindows: count(p.roofWindows, 0, 10),
    dormers: flat ? 0 : count(p.dormers, 0, 6),
    chimneys: count(p.chimneys, 0, 4),
    gutters: p.gutters ?? true,
    insulation: oneOf(INSULATIONS, p.insulation, 'none'),
    cutaway: flat ? 0 : clamp(finiteOr(p.cutaway, 0), 0, 1),
    timeOfDay: clamp(finiteOr(p.timeOfDay, 14), 6, 20),
  };
}

const SHAPE_TEXT: Record<RoofingShape, string> = {
  gable: 'toit à deux pans',
  hip: 'toit à quatre pans',
  shed: 'toit à un seul pan',
  flat: 'toit plat',
  complex: 'toiture à plusieurs pans, avec une aile en retour et ses noues',
};

const COVERING_TEXT: Record<RoofCovering, string> = {
  'clay-tile': 'tuiles en terre cuite',
  'concrete-tile': 'tuiles en béton',
  slate: 'ardoises',
  metal: 'zinc ou bac acier à joints debout',
  shingle: 'bardeaux bitumés (shingle)',
};

const STOREYS_TEXT = ['de plain-pied', 'à un étage', 'à deux étages'];

export function describeToiture(p: ResolvedRoofing): string {
  const L = roofingLayout(p);
  const house = `Maison de ${formatNumber(p.groundArea, 0)}${NBSP}m² au sol ${STOREYS_TEXT[p.storeys - 1] ?? ''}`;
  const sentences: string[] = [];
  if (p.shape === 'flat') {
    sentences.push(`${house}, toit plat étanché derrière un acrotère.`);
  } else {
    sentences.push(`${house}, ${SHAPE_TEXT[p.shape]}. Pans inclinés à ${formatNumber(p.pitch, 0)}°, couverts de ${COVERING_TEXT[p.covering]}.`);
  }
  const items: string[] = [];
  if (L.drawn.dormers > 0) items.push(`${plural(L.drawn.dormers, 'lucarne')} sur le pan avant`);
  if (L.drawn.roofWindows > 0) {
    const back = L.items.filter((item) => item.kind === 'window' && item.face.id === 'main-back').length;
    const name = p.shape === 'flat' ? plural(L.drawn.roofWindows, 'lanterneau', 'lanterneaux') : plural(L.drawn.roofWindows, 'fenêtre de toit', 'fenêtres de toit');
    items.push(back > 0 ? `${name}, dont ${back} sur le pan arrière` : name);
  }
  if (L.drawn.chimneys > 0) items.push(plural(L.drawn.chimneys, 'cheminée'));
  if (L.gutters.length > 0) items.push('gouttières et descentes');
  if (items.length > 0) sentences.push(`${items.join(', ').replace(/^./, (c) => c.toUpperCase())}.`);
  if (p.cutaway > 0 && L.cut) {
    const insulation =
      p.insulation === 'sarking'
        ? "panneaux d'isolation posés sur les chevrons (sarking)"
        : p.insulation === 'under-rafters'
          ? 'isolant entre les chevrons'
          : 'chevrons sans isolant';
    sentences.push(`Une ouverture dans le pan avant montre les couches de la toiture, de l'égout vers le faîtage${NBSP}: chevrons, ${insulation}, écran de sous-toiture, liteaux, puis la couverture.`);
  }
  return sentences.join(' ');
}

export function toitureNotice(p: ResolvedRoofing, params: RoofingParams): string | null {
  const L = roofingLayout(p);
  const out: string[] = [];
  const askedDormers = count(params.dormers, 0, 6);
  if (p.shape === 'flat' && askedDormers > 0) out.push(`Un toit plat ne reçoit pas de lucarne${NBSP}: elles ne sont pas représentées.`);
  else if (L.drawn.dormers < p.dormers) {
    out.push(
      L.drawn.dormers === 0
        ? `Le pan avant ne laisse pas la place d'une lucarne avec cette pente et cette surface${NBSP}: elles ne sont pas représentées.`
        : `${plural(p.dormers, 'lucarne')} demandées${NBSP}: ${L.drawn.dormers} seulement tiennent sur le pan avant.`,
    );
  }
  if (L.drawn.roofWindows < p.roofWindows) out.push(`${plural(p.roofWindows, 'fenêtre de toit', 'fenêtres de toit')} demandées${NBSP}: ${L.drawn.roofWindows} représentées.`);
  if (L.drawn.chimneys < p.chimneys) out.push(`${plural(p.chimneys, 'cheminée')} demandées${NBSP}: ${L.drawn.chimneys} représentées.`);
  return out.length > 0 ? out.join(' ') : null;
}

const SKETCH_COVER: Record<RoofCovering, string> = {
  'clay-tile': '#b5654a',
  'concrete-tile': '#77706a',
  slate: '#555c66',
  metal: '#9aa3a9',
  shingle: '#64544b',
};

/** Door and windows of the front wall, as in the 3D model. */
function facadeOpenings(s: Sketch, x0: number, x1: number, storeys: number): void {
  const span = x1 - x0;
  const count = Math.max(1, Math.floor(span / 3));
  for (let st = 0; st < storeys; st++) {
    for (let i = 0; i < count; i++) {
      const x = x0 + (span * (i + 0.5)) / count;
      const y = st * ROOFING.storey;
      if (st === 0 && i === 0) s.rect(x - 0.47, 0, 0.94, 2.1, '#5b4636');
      else s.rect(x - 0.55, y + 0.9, 1.1, 1.3, '#93a4b2');
    }
  }
}

/** Front elevation: walls, the roof as seen from the street, dormers, roof windows, chimneys. */
export function sketchToiture(p: ResolvedRoofing, s: Sketch): string {
  const L = roofingLayout(p);
  const { width: W, wallTop: H } = L;
  const o = ROOFING.overhang;
  const wall = '#e6dfd2';
  const roofFill = SKETCH_COVER[p.covering];
  if (!L.roof) {
    for (const c of L.chimneys) s.rect(c.x - 0.3, H, 0.6, c.top - H, '#d7cfc2');
    s.rect(-W / 2, 0, W, H + ROOFING.parapet, wall);
    s.rect(-W / 2 - 0.05, H + ROOFING.parapet, W + 0.1, 0.08, '#9a9690');
    facadeOpenings(s, -W / 2, W / 2, p.storeys);
    s.width(-W / 2, W / 2, `Façade ${metres(W)}`);
    return 'Façade avant schématique, toit plat derrière son acrotère.';
  }
  const pitch = (p.pitch * Math.PI) / 180;
  const eaveY = L.roof.faces[0]?.eave[1] ?? H;
  for (const c of L.chimneys) s.rect(c.x - 0.3, L.ridgeHeight - 0.6, 0.6, c.top - L.ridgeHeight + 0.6, '#d7cfc2');
  s.rect(-W / 2, 0, W, H, wall);
  if (p.shape === 'hip') {
    const half = Math.max(0, W / 2 - L.depth / 2);
    s.polygon([[-W / 2 - o, eaveY], [W / 2 + o, eaveY], [half, L.ridgeHeight], [-half, L.ridgeHeight]], roofFill);
  } else {
    s.rect(-W / 2 - o, eaveY, W + 2 * o, L.ridgeHeight - eaveY, roofFill);
  }
  facadeOpenings(s, L.wing ? L.wing.x1 : -W / 2, W / 2, p.storeys);
  if (L.wing) {
    const g = L.wing;
    const xc = (g.x0 + g.x1) / 2;
    const ridge = eaveY + ((g.x1 - g.x0) / 2 + o) * Math.tan(pitch);
    s.rect(g.x0, 0, g.x1 - g.x0, H, wall);
    s.polygon([[g.x0 - o, eaveY], [g.x1 + o, eaveY], [xc, ridge]], roofFill);
  }
  for (const item of L.items) {
    if (item.face.id !== 'main-front') continue;
    const y = eaveY + item.v * Math.sin(pitch);
    if (item.kind === 'dormer') {
      const d = ROOFING.dormer;
      const rise = (d.width / 2) * Math.tan((d.pitch * Math.PI) / 180);
      s.rect(item.u - d.width / 2, y, d.width, d.height, wall);
      s.rect(item.u - d.width / 2 + 0.2, y + 0.15, d.width - 0.4, d.height - 0.35, '#93a4b2');
      s.polygon([[item.u - d.width / 2 - 0.15, y + d.height], [item.u + d.width / 2 + 0.15, y + d.height], [item.u, y + d.height + rise]], roofFill);
    } else {
      const h = ROOFING.window.height * Math.sin(pitch);
      s.rect(item.u - ROOFING.window.width / 2, y - h / 2, ROOFING.window.width, h, '#93a4b2');
    }
  }
  s.width(-W / 2, W / 2, `Façade ${metres(W)}`);
  return `Façade avant schématique, pente de ${formatNumber(p.pitch, 0)}°${NBSP}: toiture, lucarnes, fenêtres de toit et cheminées.`;
}

export const preset: PresetKit<RoofingParams, ResolvedRoofing> = {
  resolve: resolveRoofing,
  defaults: () => ({ family: 'roof', preset: 'toiture', shape: 'gable', groundArea: 100, pitch: 35, covering: 'clay-tile' }),
  describe: describeToiture,
  notice: toitureNotice,
  sketch: sketchToiture,
};
