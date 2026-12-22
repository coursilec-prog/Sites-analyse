/**
 * `extension` preset (volume family): resolution of the parameters, text alternative, notice and
 * the schematic front elevation. The 3D model is in `../model/presets/extension.ts`.
 */
import { formatNumber } from '../describe';
import type { Sketch } from '../fallback-svg';
import { VOLUME, extensionLayout } from '../layout/volume';
import type { ResolvedExtension } from '../params';
import { clamp } from '../params';
import type { ExtensionCladding, ExtensionKind, ExtensionParams, ExtensionRoof } from '../types';
import type { PresetKit } from './types';

const NBSP = ' ';
const finiteOr = (value: number | undefined, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const area = (value: number): string => `${formatNumber(value, 0)}${NBSP}m²`;
const metres = (value: number): string => `${formatNumber(value, 1)}${NBSP}m`;
const plural = (n: number, singular: string, pluralForm = `${singular}s`): string => `${n}${NBSP}${n > 1 ? pluralForm : singular}`;

const KINDS: readonly ExtensionKind[] = ['ground-floor', 'raised-storey', 'garage', 'glazed-room', 'timber-house'];
const ROOFS: readonly ExtensionRoof[] = ['flat', 'shed', 'gable'];
const CLADDINGS: readonly ExtensionCladding[] = ['timber', 'render'];
const oneOf = <T extends string>(list: readonly T[], value: T | undefined, fallback: T): T => (value !== undefined && list.includes(value) ? value : fallback);

export function resolveExtension(p: ExtensionParams): ResolvedExtension {
  const kind = oneOf(KINDS, p.kind, 'ground-floor');
  const house = kind === 'timber-house';
  return {
    family: 'volume',
    preset: 'extension',
    kind,
    area: clamp(finiteOr(p.area, 25), 5, 200),
    houseArea: clamp(finiteOr(p.houseArea, 100), 30, 400),
    roof: oneOf(ROOFS, p.roof, 'flat'),
    cladding: house ? 'timber' : oneOf(CLADDINGS, p.cladding, 'timber'),
    greenRoof: p.greenRoof ?? false,
    // A glazed room is glass all round: its bays are not drawn one by one.
    bays: house ? 0 : Math.round(clamp(finiteOr(p.bays, 1), 0, 4)),
    wideBays: p.wideBays ?? true,
    timeOfDay: clamp(finiteOr(p.timeOfDay, 15), 6, 20),
  };
}

const ROOF_TEXT: Record<ExtensionRoof, string> = {
  flat: 'toit plat derrière un acrotère',
  shed: 'toit à un pan en bac acier',
  gable: 'toit à deux pans en tuiles',
};
const CLADDING_TEXT: Record<ExtensionCladding, string> = {
  timber: 'bardage bois à lames verticales',
  render: 'enduit blanc',
};
const LEVELS = ['sur un niveau', 'sur deux niveaux'];

export function describeExtension(p: ResolvedExtension): string {
  const L = extensionLayout(p);
  const roof = ROOF_TEXT[p.roof];
  const bays =
    L.bays.length === 0
      ? ''
      : `, ${p.wideBays ? plural(L.bays.length, 'baie coulissante', 'baies coulissantes') : plural(L.bays.length, 'fenêtre')} en menuiseries sombres`;
  if (p.kind === 'timber-house') {
    return `Maison à ossature bois de ${area(p.area)} ${LEVELS[L.storeys - 1] ?? ''}, ${CLADDING_TEXT.timber}, ${roof}.`;
  }
  const house = `Maison existante de ${area(p.houseArea)} ${LEVELS[(L.house?.storeys ?? 1) - 1] ?? ''}, enduite, sous un toit de tuiles à deux pans.`;
  const clad = CLADDING_TEXT[p.cladding];
  let work: string;
  if (p.kind === 'raised-storey') {
    work = `Surélévation de ${area(L.drawnArea)} sur la partie droite de la maison, en ${clad}, ${roof}${bays}.`;
  } else if (p.kind === 'garage') {
    work = `Garage de ${area(p.area)} accolé au pignon droit, en ${clad}, ${roof}, porte sectionnelle en façade${bays}.`;
  } else if (p.kind === 'glazed-room') {
    work = `Pièce vitrée de ${area(p.area)} accolée au pignon droit, parois vitrées sur menuiseries sombres, ${roof}.`;
  } else {
    work = `Extension de plain-pied de ${area(p.area)} accolée au pignon droit, en ${clad}, ${roof}${bays}.`;
  }
  return `${house} ${work}`;
}

export function extensionNotice(p: ResolvedExtension): string | null {
  const L = extensionLayout(p);
  const out: string[] = [];
  if (p.kind === 'raised-storey' && L.drawnArea < p.area) {
    out.push(`Surélévation de ${area(p.area)}${NBSP}: seuls ${area(L.drawnArea)} tiennent sur l'emprise de la maison et sont représentés.`);
  }
  if (p.kind !== 'glazed-room' && L.bays.length < p.bays) {
    out.push(`${plural(p.bays, 'baie')} demandées${NBSP}: ${L.bays.length} seulement ${L.bays.length > 1 ? 'tiennent' : 'tient'} sur les façades de l'extension.`);
  }
  return out.length > 0 ? out.join(' ') : null;
}

const SKETCH = { wall: '#e6dfd2', tiles: '#b5654a', metal: '#8b9399', timber: '#c09a6e', render: '#f5f3ee', pane: '#93a4b2', frame: '#3a3f44' };

/** Front elevation: the house, the new volume and its bays. */
export function sketchExtension(p: ResolvedExtension, s: Sketch): string {
  const L = extensionLayout(p);
  const v = L.volume;
  const fill = p.kind === 'glazed-room' ? '#d7e7ec' : p.cladding === 'timber' || p.kind === 'timber-house' ? SKETCH.timber : SKETCH.render;
  const tan = (deg: number): number => Math.tan((deg * Math.PI) / 180);
  if (L.house) {
    const h = L.house.box;
    if (L.house.roof) {
      const right = p.kind === 'raised-storey' ? v.x0 : h.x1;
      const o = VOLUME.houseOverhang;
      const eave = h.y1 - o * tan(VOLUME.housePitch);
      s.rect(h.x0 - o, eave, right - h.x0 + o + (p.kind === 'raised-storey' ? 0 : o), L.house.roof.ridgeHeight - eave, SKETCH.tiles);
    }
    s.rect(h.x0, 0, h.x1 - h.x0, h.y1, SKETCH.wall);
  }
  s.rect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0, fill);
  if (!L.roof) {
    s.rect(v.x0, v.y1, v.x1 - v.x0, VOLUME.parapet, fill);
  } else {
    const o = VOLUME.overhang;
    const eave = v.y1 - o * tan(L.roofPitch);
    const color = p.roof === 'gable' ? SKETCH.tiles : SKETCH.metal;
    if (p.roof === 'shed' && L.house && p.kind !== 'raised-storey') {
      const rise = (v.x1 - v.x0 + o) * tan(L.roofPitch);
      s.polygon([[v.x0, eave + rise], [v.x1 + o, eave], [v.x1 + o, eave + 0.2], [v.x0, eave + rise + 0.2]], color);
    } else {
      s.rect(v.x0 - o, eave, v.x1 - v.x0 + 2 * o, L.roof.ridgeHeight - eave, color);
    }
  }
  for (const bay of L.bays) {
    if (bay.side !== 'front') continue;
    s.rect(bay.at - bay.width / 2, bay.y, bay.width, bay.height, SKETCH.pane, SKETCH.frame);
  }
  if (L.door) s.rect(L.door.at - L.door.width / 2, 0, L.door.width, L.door.height, '#d9dbdc');
  s.width(v.x0, v.x1, `${p.kind === 'timber-house' ? 'Maison' : 'Extension'} ${metres(v.x1 - v.x0)}`);
  return p.kind === 'timber-house'
    ? `Façade avant schématique de la maison à ossature bois, ${area(p.area)}.`
    : `Façade avant schématique : maison existante à gauche, ${p.kind === 'raised-storey' ? 'surélévation' : 'extension'} de ${area(L.drawnArea)}.`;
}

export const preset: PresetKit<ExtensionParams, ResolvedExtension> = {
  resolve: resolveExtension,
  defaults: () => ({ family: 'volume', preset: 'extension', kind: 'ground-floor', area: 25, houseArea: 100 }),
  describe: describeExtension,
  notice: extensionNotice,
  sketch: sketchExtension,
};
