/**
 * 2D fallback when WebGL is missing: a schematic front elevation per family,
 * returned as a standalone SVG string. Pure, part of the light entry.
 */
import { describeScene, floorText, formatNumber, squareMetres } from './describe';
import { HOUSE_STOREY, STYLE_LOOKS, buildingLayout, houseLayout } from './layout/building';
import { fenceLayout } from './layout/fence';
import { VEHICLES, carportFrame, carportHeightAt, pergolaFrame } from './layout/frame';
import { verandaLayout } from './layout/glazed';
import type { ResolvedCarport, ResolvedFence, ResolvedPergola, ResolvedProperty, ResolvedVeranda } from './params';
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
    // An attribute given twice makes the whole SVG invalid (an image that does not load): `extra` may override the width.
    const width = extra.includes('stroke-width=') ? '' : ' stroke-width="1.5"';
    this.shapes.push(
      `<rect x="${n(x * S)}" y="${n(-(y + h) * S)}" width="${n(w * S)}" height="${n(h * S)}" fill="${fill}" stroke="${stroke}"${width}${extra}/>`,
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

  /** Text starting at `x`, kept inside the drawing (about 0.14 m per character). */
  label(x: number, y: number, text: string): this {
    this.grow(x, x + text.length * 0.14, y + 0.3);
    this.labels.push(`<text x="${n(x * S)}" y="${n(-y * S)}" dominant-baseline="middle">${escapeXml(text)}</text>`);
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

const PANE = '#93a4b2';
const LIT = '#f3c56c';
const ACCENT = '#e2742f';

function property(p: ResolvedProperty, s: Sketch): string {
  const look = STYLE_LOOKS[p.style];
  if (p.kind === 'house') {
    const L = houseLayout(p);
    const W = L.width;
    if (L.garage) {
      const g = L.garage;
      s.rect(g.x0, 0, g.x1 - g.x0, 2.6, look.wall);
      s.rect((g.x0 + g.x1) / 2 - 1.2, 0, 2.4, 2.1, '#e8e6e0');
    }
    s.rect(-W / 2, 0, W, L.wallHeight, look.wall);
    if (L.pitch > 0) {
      const o = L.overhang;
      const drop = o * Math.tan((L.pitch * Math.PI) / 180);
      s.polygon([[-W / 2 - o, L.wallHeight - drop], [W / 2 + o, L.wallHeight - drop], [W / 2 + o, L.wallHeight + L.rise], [-W / 2 - o, L.wallHeight + L.rise]], look.roof);
    } else {
      s.rect(-W / 2 - L.overhang, L.wallHeight, W + 2 * L.overhang, L.rise, look.wall);
    }
    const french = { ...L.window, width: L.window.width + 0.3, height: 2.15, sill: 0 };
    L.windows.forEach((xs, storey) => {
      for (const x of xs) {
        const glazedDoor = (storey === 0 && L.terrace !== null && x < L.terrace.x1) || (storey === 1 && L.balcony !== null && Math.abs(x - L.balcony.x) < 1e-6);
        const w = glazedDoor ? french : L.window;
        s.rect(x - w.width / 2, storey * HOUSE_STOREY + w.sill, w.width, w.height, PANE);
      }
    });
    s.rect(L.doorX - 0.47, 0, 0.94, 2.1, look.door);
    if (L.balcony) {
      const b = L.balcony;
      s.rect(b.x - b.width / 2, HOUSE_STOREY - 0.16, b.width, 0.16, '#d9d4cb');
      s.line(b.x - b.width / 2, HOUSE_STOREY + 1, b.x + b.width / 2, HOUSE_STOREY + 1);
    }
    if (L.terrace) s.rect(L.terrace.x0, 0, L.terrace.x1 - L.terrace.x0, 0.12, '#b9a689');
    s.note(0, L.top + 0.35, `Maison d'environ ${squareMetres(p.area)}`);
    return p.plot > 0 ? `Vue de face schématique, côté rue. Terrain d'environ ${squareMetres(p.plot)}.` : 'Vue de face schématique, côté rue.';
  }
  const L = buildingLayout(p);
  const W = L.width;
  const { flat } = L;
  s.rect(-W / 2, 0, W, L.wallTop, look.wall);
  if (L.roof === 'flat') s.rect(-W / 2, L.wallTop, W, L.roofRise, look.wall);
  else s.rect(-W / 2 - (L.roof === 'gable' ? 0.5 : 0), L.wallTop, W + (L.roof === 'gable' ? 1 : 0), L.roofRise, look.buildingRoofColor);
  for (let storey = 0; storey < L.facadeStoreys; storey++) {
    for (const x of L.windowXs) {
      if (storey === 0 && Math.abs(x - L.entranceX) < 1.05 + L.window.width / 2) continue;
      const lit = storey === flat.floor && x > flat.x0 && x < flat.x1;
      s.rect(x - L.window.width / 2, (L.levels[storey] ?? 0) + L.window.sill, L.window.width, L.window.height, lit ? LIT : PANE);
    }
  }
  const doorH = Math.min(2.6, (L.levels[1] ?? 3) - 0.4);
  s.rect(L.entranceX - 0.85, 0, 1.7, doorH, look.door);
  s.rect(flat.x0, flat.y0, flat.x1 - flat.x0, flat.y1 - flat.y0, 'none', ACCENT, ' stroke-width="4"');
  if (L.outdoor && flat.floor > 0) {
    s.rect(L.outdoor.x0, flat.y0 - 0.18, L.outdoor.x1 - L.outdoor.x0, 0.18, '#d9d4cb');
    s.line(L.outdoor.x0, flat.y0 + 1, L.outdoor.x1, flat.y0 + 1);
  }
  const middle = (flat.y0 + flat.y1) / 2;
  s.line(flat.x1, middle, W / 2 + 0.8, middle);
  s.label(W / 2 + 1, middle, `Votre appartement, ${floorText(p.floor)}`);
  return `Vue de face schématique, côté rue. Immeuble de ${formatNumber(L.storeys, 0)} niveaux.`;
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
    case 'immobilier':
      caption = property(p, sketch);
      break;
  }
  return sketch.render(describeScene(preset, params), caption);
}
