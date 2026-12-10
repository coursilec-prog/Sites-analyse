/**
 * 2D fallback when WebGL is missing: a schematic front elevation per family
 * (a plan for the ground family), returned as a standalone SVG string. Pure, part of the light entry.
 */
import { describeScene, formatNumber } from './describe';
import { fenceLayout } from './layout/fence';
import { VEHICLES, carportFrame, carportHeightAt, pergolaFrame } from './layout/frame';
import { verandaLayout } from './layout/glazed';
import {
  concreteJoints,
  isDecking,
  lawnLayout,
  lightSpots,
  pathLayout,
  planterLayout,
  railingLayout,
  stairsLayout,
  terraceZones,
} from './layout/ground';
import type { ResolvedCarport, ResolvedFence, ResolvedPergola, ResolvedVeranda } from './params';
import type { ResolvedTerrace } from './params';
import { MAX_DRAWN_FENCE_LENGTH, assertPresetMatches, resolveParams } from './params';
import type { SceneParams, ScenePreset } from './types';

/** Pixels per metre. */
const S = 60;
const INK = '#1f2933';
const WALL = '#e6dfd2';
const GLASS = '#cfe3ea';

export function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

const n = (value: number): string => String(Math.round(value * 100) / 100);

/** A drawing in metres: x to the right, y up from the ground line. */
class Sketch {
  private readonly shapes: string[] = [];
  private readonly labels: string[] = [];
  private xMin = Infinity;
  private xMax = -Infinity;
  private yMax = 0;

  private grow(x0: number, x1: number, y1: number): void {
    this.xMin = Math.min(this.xMin, x0);
    this.xMax = Math.max(this.xMax, x1);
    this.yMax = Math.max(this.yMax, y1);
  }

  rect(x: number, y: number, w: number, h: number, fill: string, stroke = INK, extra = ''): this {
    if (w <= 0 || h <= 0) return this;
    this.grow(x, x + w, y + h);
    this.shapes.push(
      `<rect x="${n(x * S)}" y="${n(-(y + h) * S)}" width="${n(w * S)}" height="${n(h * S)}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"${extra}/>`,
    );
    return this;
  }

  polygon(points: Array<[number, number]>, fill: string, extra = ''): this {
    for (const [x, y] of points) this.grow(x, x, y);
    const d = points.map(([x, y]) => `${n(x * S)},${n(-y * S)}`).join(' ');
    this.shapes.push(`<polygon points="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.5"${extra}/>`);
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, extra = ''): this {
    this.grow(Math.min(x0, x1), Math.max(x0, x1), Math.max(y0, y1));
    this.shapes.push(
      `<line x1="${n(x0 * S)}" y1="${n(-y0 * S)}" x2="${n(x1 * S)}" y2="${n(-y1 * S)}" stroke="${INK}" stroke-width="1.5"${extra}/>`,
    );
    return this;
  }

  /** Horizontal dimension under the ground line. */
  width(x0: number, x1: number, label: string): this {
    const y = 0.45 * S;
    this.labels.push(
      `<path d="M${n(x0 * S)} ${y - 5}v10M${n(x1 * S)} ${y - 5}v10M${n(x0 * S)} ${y}H${n(x1 * S)}" stroke="${INK}" fill="none"/>` +
        `<text x="${n(((x0 + x1) / 2) * S)}" y="${y + 20}" text-anchor="middle">${escapeXml(label)}</text>`,
    );
    return this;
  }

  /** Vertical dimension at the left of `x`. */
  height(x: number, h: number, label: string): this {
    const px = x * S - 22;
    this.grow(x - 1.1, x, h);
    this.labels.push(
      `<path d="M${n(px - 5)} 0h10M${n(px - 5)} ${n(-h * S)}h10M${n(px)} 0V${n(-h * S)}" stroke="${INK}" fill="none"/>` +
        `<text x="${n(px - 8)}" y="${n((-h * S) / 2)}" text-anchor="end" dominant-baseline="middle">${escapeXml(label)}</text>`,
    );
    return this;
  }

  note(x: number, y: number, label: string): this {
    this.labels.push(`<text x="${n(x * S)}" y="${n(-y * S)}" text-anchor="middle">${escapeXml(label)}</text>`);
    return this;
  }

  render(description: string, caption: string): string {
    const pad = 0.5 * S;
    const x = this.xMin * S - pad;
    const y = -this.yMax * S - pad;
    const w = (this.xMax - this.xMin) * S + 2 * pad;
    const h = this.yMax * S + 2 * pad + 62;
    const cx = x + w / 2;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}" role="img" ` +
      `aria-label="${escapeXml(description)}" font-family="system-ui, sans-serif" font-size="15" fill="${INK}">` +
      `<title>${escapeXml(description)}</title>` +
      `<line x1="${n(x)}" y1="0" x2="${n(x + w)}" y2="0" stroke="${INK}" stroke-width="2"/>` +
      this.shapes.join('') +
      this.labels.join('') +
      `<text x="${n(cx)}" y="${n(y + h - 10)}" text-anchor="middle" font-size="13">${escapeXml(caption)}</text>` +
      `</svg>`
    );
  }
}

const m = (value: number): string => `${formatNumber(value)} m`;

function pergola(p: ResolvedPergola, s: Sketch): string {
  const frame = pergolaFrame(p);
  const t = frame.section;
  const W = p.width;
  if (p.mount === 'wall') s.rect(-W / 2 - 1, 0, W + 2, p.height + 1, WALL, '#b8ad9d');
  for (const x of frame.beamXs) s.rect(x - t / 2, 0, t, p.height, p.color);
  s.rect(-W / 2, p.height, W, 0.22, p.color);
  if (p.sides.front !== 'none') s.rect(-W / 2 + t, 0, W - 2 * t, p.height, GLASS, INK, ' fill-opacity="0.5"');
  s.width(-W / 2, W / 2, `Largeur ${m(W)}`).height(-W / 2 - (p.mount === 'wall' ? 1 : 0), p.height, m(p.height));
  return `Vue de face schématique. Avancée ${m(p.depth)}.`;
}

function carport(p: ResolvedCarport, s: Sketch): string {
  const frame = carportFrame(p);
  const t = frame.section;
  const W = p.width;
  const top = carportHeightAt(p, p.depth);
  if (p.mount !== 'freestanding') s.rect(-W / 2 - 0.8, 0, 0.8, top + 1, WALL, '#b8ad9d');
  if (p.mount === 'between-walls') s.rect(W / 2, 0, 0.25, top + 0.4, WALL, '#b8ad9d');
  const vehicle = VEHICLES[p.vehicleKind];
  for (const x of frame.vehicleXs) {
    const w = vehicle.width;
    s.rect(x - w / 2, 0.2, w, vehicle.height * 0.55, '#c9c7c1', INK, ' rx="6"');
    s.rect(x - w / 2 + 0.15, 0.2 + vehicle.height * 0.55, w - 0.3, vehicle.height * 0.45 - 0.2, '#93a4b2', INK, ' rx="8"');
    s.rect(x - w / 2 + 0.05, 0, 0.25, 0.35, INK).rect(x + w / 2 - 0.3, 0, 0.25, 0.35, INK);
  }
  frame.rowXs.forEach((x, i) => {
    if (frame.postRows[i]) s.rect(x - t / 2, 0, t, top, p.color);
  });
  s.rect(-W / 2 - 0.15, top, W + 0.3, frame.beamHeight + 0.1, p.roof === 'solar' ? '#16233b' : p.color);
  s.width(-W / 2, W / 2, `Largeur ${m(W)}`).height(-W / 2 - (p.mount === 'freestanding' ? 0.15 : 0.8), p.height, m(p.height));
  return `Vue de face schématique. Profondeur ${m(p.depth)}.`;
}

function veranda(p: ResolvedVeranda, s: Sketch): string {
  const layout = verandaLayout(p);
  const W = p.width;
  const t = layout.section;
  s.rect(-W / 2 - 1.2, 0, W + 2.4, layout.ridgeHeight + 0.9, WALL, '#b8ad9d');
  // Roof seen from the front: a band between the eave and the facade line.
  s.polygon(
    [[-W / 2, p.eaveHeight], [W / 2, p.eaveHeight], [W / 2, layout.ridgeHeight], [-W / 2, layout.ridgeHeight]],
    p.roof === 'insulated' ? '#e4e5e3' : GLASS,
  );
  for (const x of layout.rafterXs) s.line(x, p.eaveHeight, x, layout.ridgeHeight);
  const x0 = -W / 2 + layout.cut;
  const fw = W - 2 * layout.cut;
  if (layout.cut > 0) {
    s.rect(-W / 2, 0, layout.cut, p.eaveHeight, GLASS).rect(W / 2 - layout.cut, 0, layout.cut, p.eaveHeight, GLASS);
  }
  const lw = fw / p.leaves;
  for (let i = 0; i < p.leaves; i++) s.rect(x0 + i * lw, 0, lw, p.eaveHeight, GLASS, p.color, ' stroke-width="4"');
  s.rect(-W / 2, p.eaveHeight - t, W, t, p.color);
  s.width(-W / 2, W / 2, `Largeur ${m(W)}`).height(-W / 2 - 1.2, p.eaveHeight, m(p.eaveHeight));
  const shape = p.shape === 'l-shape' ? ' Retour en L non représenté sur ce schéma.' : '';
  return `Vue de face schématique. Avancée ${m(p.depth)}.${shape}`;
}

function fence(p: ResolvedFence, s: Sketch): string {
  const layout = fenceLayout(p);
  const H = p.height;
  for (const segment of layout.segments) {
    for (const panel of segment.panels) s.rect(panel.x0, 0.05, panel.x1 - panel.x0, H - 0.05, p.color, INK, ' fill-opacity="0.35"');
    for (const x of segment.postXs) s.rect(x - 0.04, 0, 0.08, H + 0.04, p.color);
    if (segment.ghostFrom !== null) {
      const x1 = segment.ghostFrom + segment.ghostDir * layout.module * 1.5;
      s.line(segment.ghostFrom, H, x1, H, ' stroke-dasharray="8 6"').line(segment.ghostFrom, 0.05, x1, 0.05, ' stroke-dasharray="8 6"');
    }
  }
  const pw = layout.pillarWidth;
  for (const x of layout.pillarXs) s.rect(x - pw / 2, 0, pw, layout.gateHeight + 0.18, p.pillars ? '#ddd5c6' : p.color);
  if (layout.gate) {
    const { x0, x1 } = layout.gate;
    const leaves = p.gate?.kind === 'swing' ? 2 : 1;
    const lw = (x1 - x0) / leaves;
    for (let i = 0; i < leaves; i++) s.rect(x0 + i * lw, 0.07, lw, layout.gateHeight - 0.07, p.color, INK, ' fill-opacity="0.6"');
    s.note((x0 + x1) / 2, layout.gateHeight + 0.45, `Portail ${m(x1 - x0)}`);
  }
  if (layout.pedestrian) {
    const { x0, x1 } = layout.pedestrian;
    s.rect(x0, 0.07, x1 - x0, layout.gateHeight - 0.07, p.color, INK, ' fill-opacity="0.6"');
  }
  s.height(layout.xMin, H, m(H));
  if (p.length > 0) s.width(layout.xMin, layout.xMax, p.truncated ? `${m(MAX_DRAWN_FENCE_LENGTH)} représentés sur ${m(p.length)}` : `Clôture ${m(p.length)}`);
  return 'Vue de face schématique, côté rue.';
}

const PLAN_COVERING: Record<ResolvedTerrace['material'], [string, string]> = {
  pine: ['#c9a676', '#b8915d'],
  exotic: ['#946146', '#7b4a30'],
  composite: ['#837a71', '#6e655c'],
  porcelain: ['#e2ddd3', '#cfc8bc'],
  stone: ['#e6d9bf', '#d4c29f'],
  concrete: ['#cdc3b2', '#8b8375'],
};

/** Plan seen from above: the facade along the base line, the garden going up the drawing. */
function terrace(p: ResolvedTerrace, s: Sketch): string {
  const L = p.length;
  const W = p.width;
  const lawn = lawnLayout(p);
  if (lawn) s.rect(lawn.x0, lawn.z0, lawn.x1 - lawn.x0, lawn.z1 - lawn.z0, '#a9c886');
  const path = pathLayout(p);
  if (path) s.rect(path.x - path.width / 2, path.z0, path.width, path.z1 - path.z0, p.path?.material === 'gravel' ? '#d6cfc2' : '#b9ad9c');
  const doorX = p.terrace && p.shape === 'l-shape' ? -L / 4 : 0;
  const doorWidth = p.terrace ? Math.min(2.4, Math.max(0.9, (p.shape === 'l-shape' ? L / 2 : L) - 0.6)) : 1.8;
  s.rect(doorX - doorWidth / 2, 0, doorWidth, 0.12, GLASS);
  if (!p.terrace) {
    if (lawn) s.width(lawn.x0, lawn.x1, `Gazon ${m(lawn.x1 - lawn.x0)} de large`);
    else if (path) s.width(path.x - path.width / 2, path.x + path.width / 2, `Allée ${m(path.width)}`);
    return 'Plan vu de dessus, façade en bas.';
  }
  const [light, dark] = PLAN_COVERING[p.material];
  const outline: Array<[number, number]> =
    p.shape === 'l-shape'
      ? [[-L / 2, 0], [L / 2, 0], [L / 2, W / 2], [0, W / 2], [0, W], [-L / 2, W]]
      : [[-L / 2, 0], [L / 2, 0], [L / 2, W], [-L / 2, W]];
  s.polygon(outline, light);
  for (const zone of terraceZones(p)) {
    const w = zone.x1 - zone.x0;
    if (p.material === 'concrete') continue;
    // Bands across the depth show the laying direction: boards, tile rows or stone rows.
    const band = isDecking(p.material) ? 0.3 : p.material === 'porcelain' ? 0.6 : 0.36;
    for (let i = 0, z = zone.z0; z < zone.z1 - 0.02; i++, z += band) {
      if (i % 2 === 1) s.rect(zone.x0, z, w, Math.min(band, zone.z1 - z), dark, 'none', ' fill-opacity="0.45"');
    }
    if (p.material === 'porcelain') {
      for (let x = -L / 2 + 0.6; x < zone.x1 - 0.02; x += 0.6) if (x > zone.x0 + 0.02) s.line(x, zone.z0, x, zone.z1, ' stroke-opacity="0.3"');
    }
  }
  if (p.material === 'concrete') for (const j of concreteJoints(p)) s.line(j.a[0], j.a[1], j.b[0], j.b[1], ' stroke-opacity="0.45"');
  const stairs = stairsLayout(p);
  if (stairs) {
    for (let i = 0; i < stairs.count; i++) s.rect(stairs.x - stairs.width / 2, stairs.z + i * stairs.tread, stairs.width, stairs.tread, dark);
  }
  for (const run of railingLayout(p).runs) {
    const x0 = Math.min(run.a[0], run.b[0]);
    const z0 = Math.min(run.a[1], run.b[1]);
    const alongX = Math.abs(run.b[1] - run.a[1]) < 1e-9;
    s.rect(x0 - 0.04, z0 - 0.04, alongX ? Math.abs(run.b[0] - run.a[0]) + 0.08 : 0.08, alongX ? 0.08 : Math.abs(run.b[1] - run.a[1]) + 0.08, '#383e42');
  }
  for (const [x, z] of lightSpots(p)) s.rect(x - 0.06, z - 0.06, 0.12, 0.12, '#f2c94c');
  const planter = planterLayout(p);
  if (planter) s.rect(planter.x0, planter.z0, planter.x1 - planter.x0, planter.z1 - planter.z0, '#6f8f4e');
  s.width(-L / 2, L / 2, `Longueur ${m(L)}`).height(-L / 2, W, m(W));
  return `Plan vu de dessus, façade en bas. Avancée ${m(W)}.`;
}

/** Schematic 2D drawing of the configuration, as an SVG document string. */
export function renderFallbackSvg(preset: ScenePreset, params: SceneParams): string {
  assertPresetMatches(preset, params);
  const p = resolveParams(params);
  const sketch = new Sketch();
  let caption: string;
  switch (p.preset) {
    case 'pergola':
      caption = pergola(p, sketch);
      break;
    case 'carport':
      caption = carport(p, sketch);
      break;
    case 'veranda':
      caption = veranda(p, sketch);
      break;
    case 'cloture':
      caption = fence(p, sketch);
      break;
    case 'terrasse':
      caption = terrace(p, sketch);
      break;
  }
  return sketch.render(describeScene(preset, params), caption);
}
