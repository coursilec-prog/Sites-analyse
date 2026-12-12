/**
 * 2D fallback when WebGL is missing: a schematic front elevation per family
 * (a plan for the ground family), returned as a standalone SVG string. Pure, part of the light entry.
 */
import { describeScene, floorText, formatNumber, squareMetres } from './describe';
import { HOUSE_STOREY, STYLE_LOOKS, buildingLayout, houseLayout } from './layout/building';
import { HOUSE, houseEnergyLayout } from './layout/energy';
import { FLOORPLAN, floorplanLayout } from './layout/floorplan';
import { fenceLayout } from './layout/fence';
import { VEHICLES, carportFrame, carportHeightAt, pergolaFrame } from './layout/frame';
import { verandaLayout } from './layout/glazed';
import { ROOF, roofLayout } from './layout/roof';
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
import type { ResolvedCarport, ResolvedFence, ResolvedFloorplan, ResolvedHouseEnergy, ResolvedPergola, ResolvedProperty, ResolvedRoof, ResolvedVeranda } from './params';
import type { ResolvedPool, ResolvedTerrace } from './params';
import type { Pt } from './layout/pool';
import {
  POOL,
  barCover,
  basinLayout,
  enclosureModules,
  freestandingSpa,
  halfRing,
  plantRoom,
  polygonBounds,
  poolFence,
  romanSteps,
  slattedCover,
  straightSteps,
  surround,
} from './layout/pool';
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
    // A stroke width given in `extra` replaces the default one (an attribute may appear only once).
    const strokeWidth = /\bstroke-width=/.test(extra) ? '' : ' stroke-width="1.5"';
    this.shapes.push(
      `<rect x="${n(x * S)}" y="${n(-(y + h) * S)}" width="${n(w * S)}" height="${n(h * S)}" fill="${fill}" stroke="${stroke}"${strokeWidth}${extra}/>`,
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

function houseEnergy(p: ResolvedHouseEnergy, s: Sketch): string {
  const layout = houseEnergyLayout(p);
  const W = layout.width;
  const H = HOUSE.wallHeight;
  s.rect(-W / 2, 0, W, H, WALL);
  s.polygon([[-W / 2 - 0.3, H], [0, H + Math.min(2.2, W * 0.18)], [W / 2 + 0.3, H]], '#c9b9a6');
  if (layout.tank) s.rect(layout.tank.x - 0.3, 0.05, 0.6, 1.7, '#f1f2f0');
  if (layout.indoorModule) s.rect(layout.indoorModule.x - 0.25, 0.85, 0.5, 0.8, '#f1f2f0');
  if (layout.oldBoiler) s.rect(layout.oldBoiler.x - 0.3, 0.05, 0.6, 1.2, '#c4c8cc', INK, ' stroke-dasharray="6 4"');
  if (layout.oilTank) s.rect(layout.oilTank.x - 0.75, 0.1, 1.5, 1.0, '#c4c8cc', INK, ' stroke-dasharray="6 4"');
  if (p.emitters === 'radiators') {
    for (const x of layout.radiators.filter((r) => r.yaw === 0).map((r) => r.x)) s.rect(x - 0.45, 0.25, 0.9, 0.55, '#ffffff');
  } else {
    s.line(-W / 2 + 0.3, 0.08, W / 2 - 0.3, 0.08, ' stroke="#d9734e" stroke-width="4"');
  }
  const u = layout.unit;
  const ux = layout.balcony ? u.x - u.width / 2 : W / 2 + 0.25;
  const uw = layout.balcony ? u.width : u.depth;
  s.rect(ux, u.y, uw, u.height, '#e9ebea');
  s.note(ux + uw / 2, u.y + u.height + 0.35, 'Unité extérieure');
  if (layout.propertyLine) {
    const x = layout.propertyLine.x;
    s.rect(x, 0, 0.6, 1.4, '#5b7a48');
    s.width(ux + uw, x, `${m(layout.propertyLine.distance)} jusqu'à la limite`);
  } else {
    s.width(-W / 2, W / 2, `Façade ${m(W)}`);
  }
  return 'Vue de face schématique : logement, coin technique et unité extérieure.';
}

/** Plan seen from above: the sketch's y axis runs from the front wall (y = 0) to the back. */
function floorplan(p: ResolvedFloorplan, s: Sketch): string {
  const layout = floorplanLayout(p);
  const t = FLOORPLAN.wall;
  const y = (z: number): number => layout.z1 - z;
  for (const room of layout.rooms) {
    s.rect(room.x0, y(room.z1), room.x1 - room.x0, room.z1 - room.z0, room.index % 2 === 0 ? '#efe4d2' : '#e6d6bd');
    s.note((room.x0 + room.x1) / 2, y((room.z0 + room.z1) / 2) - 0.1, `${formatNumber(room.area, 1)} m²`);
  }
  const unitFill = p.darkUnits ? '#3a3f44' : '#ffffff';
  for (const u of layout.indoor) s.rect(u.x - u.width / 2, y(u.z + u.depth / 2), u.width, u.depth, unitFill);
  if (layout.ducted) {
    const d = layout.ducted;
    for (const [a, b] of d.ducts) s.line(a[0], y(a[2]), b[0], y(b[2]), ' stroke="#9aa1a6" stroke-width="6"');
    for (const o of d.outlets) s.rect(o.x - o.width / 2, y(o.z + 0.08), o.width, 0.16, '#6b737a');
    s.rect(d.unit.x - d.unit.width / 2, y(d.unit.z + d.unit.depth / 2), d.unit.width, d.unit.depth, '#ffffff');
  }
  const stroke = p.concealedLines ? ' stroke="#b87333" stroke-width="3"' : ' stroke="#8a8f94" stroke-width="4"';
  for (const run of layout.runs) {
    for (const points of [run.inside, run.outside]) {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (a && b && Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) > 1e-3) s.line(a[0], y(a[2]), b[0], y(b[2]), stroke);
      }
    }
    for (const [a, b] of run.stubs) s.line(a[0], y(a[2]), b[0], y(b[2]), stroke);
  }
  for (const b of layout.balconies) s.rect(b.x0, y(b.z1), b.x1 - b.x0, b.z1 - b.z0, '#d6d2c9');
  for (const r of layout.roofSlabs) s.rect(r.x - r.depth / 2, y(r.z + r.width / 2), r.depth, r.width, '#b3a79f');
  layout.outdoor.forEach((u, index) => {
    s.rect(u.x - u.depth / 2, y(u.z + u.width / 2), u.depth, u.width, '#e9ebea');
    if (index === 0) s.note(u.x, y(u.z - u.width / 2) + 0.35, 'Unité extérieure');
  });
  const total = p.rooms.reduce((sum, room) => sum + room.area, 0);
  s.width(layout.x0 - t / 2, layout.x1 + t / 2, `${formatNumber(total, 1)} m² au total`);
  return 'Plan schématique vu de dessus : pièces, unités intérieures et extérieures, liaisons.';
}

/** The equipped face drawn square above the front wall (a flat roof: seen from above, south at the bottom). */
function roof(p: ResolvedRoof, s: Sketch): string {
  const layout = roofLayout(p);
  const { pan, panels } = layout;
  const W = pan.width;
  const H = ROOF.wallHeight;
  const flat = p.roofShape === 'flat';
  s.rect(-W / 2, 0, W, H, WALL);
  if (p.roofShape === 'hip') {
    s.polygon([[-W / 2, H], [W / 2, H], [pan.topWidth / 2, H + pan.length], [-pan.topWidth / 2, H + pan.length]], '#b5654a');
  } else {
    s.rect(-W / 2, H, W, pan.length, flat ? '#cfcac0' : '#b5654a');
  }
  const depth = flat ? panels.moduleV * Math.cos((ROOF.flatTilt * Math.PI) / 180) : panels.moduleV;
  for (const c of panels.centers) s.rect(c.u - panels.moduleU / 2, H + c.v - depth / 2, panels.moduleU, depth, '#16233b', '#8fa3b8');
  s.note(
    0,
    H / 2,
    panels.count > 0 ? `${panels.count} panneau${panels.count > 1 ? 'x' : ''} · ${formatNumber(layout.kWc, 2)} kWc` : 'Aucun panneau',
  );
  if (p.battery) s.rect(W / 2 + 0.15, 0, 0.6, 1, '#f1f2f0').note(W / 2 + 0.45, 1.3, 'Batterie');
  s.width(-W / 2, W / 2, `${flat ? 'Toit' : 'Pan'} ${m(W)}`);
  return flat
    ? 'Toit plat vu de dessus au-dessus de la façade, sud en bas : rangées de panneaux sur supports.'
    : `Pan de toiture déplié au-dessus de la façade, ${m(pan.length)} de rampant : panneaux et marges.`;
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

const PLAN_WATER: Record<ResolvedPool['finish'], string> = {
  white: '#9fdcea',
  'liner-blue': '#7cc0e6',
  'liner-sand': '#9fd8cf',
  'liner-grey': '#9cc3cc',
  'liner-black': '#6f8f99',
  membrane: '#86c6e8',
  tiles: '#74b6e0',
};

const PLAN_DECK: Record<ResolvedPool['deckMaterial'], string> = {
  concrete: '#d8cdb9',
  composite: '#8a8178',
  stone: '#e3d6bb',
};

/** Plan seen from above, the house at the top of the drawing like in the 3D top view. */
function pool(p: ResolvedPool, s: Sketch): string {
  const basin = basinLayout(p);
  const tub = freestandingSpa(p);
  const fenceBox = basin ? poolFence(p, basin) : null;
  const outer = basin ? polygonBounds(surround(basin)) : null;
  const front = Math.max(fenceBox?.z1 ?? 0, outer?.z1 ?? 0, tub ? tub.cz + tub.slab / 2 + 0.4 : 0);
  // Drawing y grows towards the house: y = front − z.
  const at = (points: readonly Pt[]): Array<[number, number]> => points.map(([x, z]) => [x, front - z]);
  const area = (x0: number, z0: number, x1: number, z1: number, fill: string, extra = ''): void => {
    s.rect(x0, front - z1, x1 - x0, z1 - z0, fill, INK, extra);
  };
  const half = Math.min(7.5, Math.max(4.5, outer ? Math.max(-outer.x0, outer.x1) + 0.5 : 4.5));
  area(-half, -0.8, half, 0, WALL);
  area(-1.2, -0.12, 1.2, 0, GLASS);
  area(-1.7, 0, 1.7, 1.1, '#cfc8bb');
  if (tub && p.spa) {
    area(tub.cx - tub.slab / 2, tub.cz - tub.slab / 2, tub.cx + tub.slab / 2, tub.cz + tub.slab / 2, '#d4cec4');
    const r = tub.side / 2;
    area(tub.cx - r, tub.cz - r, tub.cx + r, tub.cz + r, '#6d6157');
    area(tub.cx - r + 0.22, tub.cz - r + 0.22, tub.cx + r - 0.22, tub.cz + r - 0.22, PLAN_WATER.white);
    s.width(tub.cx - r, tub.cx + r, `Spa ${m(tub.side)}`).note(tub.cx, front - tub.cz - 0.1, `${p.spa.seats} places`);
    return 'Plan vu de dessus, maison en haut. Spa rigide posé sur une dalle.';
  }
  if (!basin) return 'Plan vu de dessus, maison en haut.';
  if (fenceBox) {
    const { x0, x1, z0, z1, gate } = fenceBox;
    const dash = ' stroke-dasharray="10 5" stroke-width="3"';
    const y0 = front - z0;
    const y1 = front - z1;
    s.line(x0, y0, gate[0], y0, dash).line(gate[1], y0, x1, y0, dash).line(x1, y0, x1, y1, dash).line(x1, y1, x0, y1, dash).line(x0, y1, x0, y0, dash);
  }
  if (basin.deck) s.polygon(at(basin.deck), p.spa ? PLAN_DECK.composite : PLAN_DECK[p.deckMaterial]);
  s.polygon(at(basin.coping), '#efe9dc');
  s.polygon(at(basin.water), PLAN_WATER[p.spa ? 'white' : p.finish]);
  for (const step of straightSteps(p, basin)) {
    area(step.x0, step.z0, Math.min(step.x1, basin.cx + basin.hx), step.z1, '#ffffff', ' fill-opacity="0.45"');
  }
  for (const step of romanSteps(p, basin)) s.polygon(at(halfRing(step)), '#ffffff', ' fill-opacity="0.45"');
  const cover = slattedCover(p, basin);
  if (cover) {
    for (const slat of cover.grating) area(slat.x - 0.02, slat.z0, slat.x + 0.02, slat.z1, '#c8b38e', ' stroke-width="0.5"');
    const last = cover.slats[cover.slats.length - 1];
    if (last) area(cover.bay.x1, basin.cz - basin.hz, last.x + 0.035, basin.cz + basin.hz, '#eef1f2', ' fill-opacity="0.85"');
  }
  const bars = barCover(p, basin);
  if (bars) {
    area(bars.x0, bars.z0, bars.x1, bars.z1, '#56715b', ' fill-opacity="0.75"');
    for (const x of bars.bars) s.line(x, front - bars.z0 + 0.12, x, front - bars.z1 - 0.12);
  }
  const modules = enclosureModules(p, basin);
  for (const module of modules) {
    area(module.x0, basin.cz - module.half, module.x1, basin.cz + module.half, GLASS, ' fill-opacity="0.45"');
  }
  if (p.safety === 'alarm') area(basin.cx - basin.hx / 2 - 0.15, basin.cz - basin.hz - 0.23, basin.cx - basin.hx / 2 + 0.15, basin.cz - basin.hz - 0.07, '#ffffff');
  const room = plantRoom(p, basin);
  if (room) {
    const [w, d] = POOL.plantRoom;
    area(room.x - w / 2, room.z - d / 2, room.x + w / 2, room.z + d / 2, '#7d756b');
    s.note(room.x, front - room.z - d / 2 - 0.35, 'Local technique');
    if (room.pump) {
      const [pw, pd] = POOL.heatPump;
      area(room.pump.x - pw / 2, room.pump.z - pd / 2, room.pump.x + pw / 2, room.pump.z + pd / 2, '#dfe2e3');
    }
  }
  if (p.spa) {
    s.width(basin.cx - basin.hx, basin.cx + basin.hx, `Spa ${m(2 * basin.hx)}`).note(basin.cx, front - basin.cz - 0.1, `${p.spa.seats} places`);
    return 'Plan vu de dessus, maison en haut. Spa encastrable dans une plage en lames composites.';
  }
  s.width(basin.cx - basin.hx, basin.cx + basin.hx, `Longueur ${m(p.length)}`).note(basin.cx, front - basin.cz - 0.1, `Largeur ${m(p.width)}`);
  const depth = p.bottom === 'slope' ? `Fond en pente de ${m(POOL.shallow)} à ${m(POOL.deep)}` : `Fond plat à ${m(POOL.depth)}`;
  return `Plan vu de dessus, maison en haut. ${depth} de profondeur.`;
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
    case 'house-energy':
      caption = houseEnergy(p, sketch);
      break;
    case 'floorplan':
      caption = floorplan(p, sketch);
      break;
    case 'roof':
      caption = roof(p, sketch);
      break;
    case 'immobilier':
      caption = property(p, sketch);
      break;
    case 'terrasse':
      caption = terrace(p, sketch);
      break;
    case 'piscine':
      caption = pool(p, sketch);
      break;
  }
  return sketch.render(describeScene(preset, params), caption);
}
