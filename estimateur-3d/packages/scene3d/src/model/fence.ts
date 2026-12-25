import type { ResolvedFence } from '../params';
import type { GateStyle } from '../types';
import { FENCE_MODULES, GATE_POST_WIDTH, fenceLayout } from '../layout/fence';
import type { FencePanel } from '../layout/fence';
import { spread } from '../layout/frame';
import { SITE_COLORS, structureMaterial } from './common';
import type { MaterialSpec, Part, SceneModel } from './parts';
import { box, boxFrom, cylinder, placeParts, tagged, wedge } from './parts';
import { segmentBox } from './roof-parts';

/** Length of fence framed by the default view, in metres. */
const FOCUS_SPAN = 9;
/** Bottom gap under panels and leaves. */
const GAP = 0.05;
/** Concrete plate under a panel, and the top of the lowest one. */
const PLATE = 0.25;
/** Rise of sloping land from the gates to its end, and from one panel to the next at most. */
const SLOPE = { rise: 0.66, step: 0.18 } as const;

/** Infill of one fence panel between two posts. */
function panelParts(p: ResolvedFence, panel: FencePanel): Part[] {
  const CLEARANCE = p.basePlates && p.type !== 'wall-railing' ? PLATE + 0.02 : GAP;
  const parts: Part[] = [];
  const post = FENCE_MODULES[p.type].post;
  const x0 = panel.x0 + post / 2;
  const x1 = panel.x1 - post / 2;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const H = p.height;
  if (w <= 0.02) return parts;
  if (CLEARANCE > GAP) parts.push(...tagged('soubassement', [boxFrom('base-plate', [x0 - 0.01, 0, -0.02], [w + 0.02, PLATE, 0.04])]));
  switch (p.type) {
    case 'mesh-panel': {
      for (const y of spread(CLEARANCE + 0.01, H - 0.01, Math.max(2, Math.round(H / 0.2) + 1))) {
        parts.push(box('fence', [cx, y, 0], [w, 0.012, 0.012]));
      }
      for (const x of spread(x0 + 0.05, x1 - 0.05, Math.max(2, Math.round(w / 0.1)))) {
        parts.push(box('fence', [x, (H + CLEARANCE) / 2, 0.008], [0.007, H - CLEARANCE, 0.007]));
      }
      if (p.privacyStrips) {
        const strips = Math.max(1, Math.round((w - 0.1) / 0.1));
        for (let i = 0; i < strips; i++) {
          parts.push(box('fence-strip', [x0 + 0.05 + ((w - 0.1) * (i + 0.5)) / strips, (H + CLEARANCE) / 2, 0], [(w - 0.1) / strips - 0.014, H - CLEARANCE - 0.02, 0.006]));
        }
      }
      break;
    }
    case 'aluminium-slats': {
      const slat = 0.15;
      const count = Math.max(1, Math.floor((H - CLEARANCE) / (slat + 0.02)));
      for (const y of spread(CLEARANCE + slat / 2, H - slat / 2, count)) {
        parts.push(box('fence', [cx, y, 0], [w, slat, 0.02]));
      }
      break;
    }
    case 'composite': {
      const count = Math.max(1, Math.round((H - CLEARANCE) / 0.15));
      const board = (H - CLEARANCE) / count;
      for (let i = 0; i < count; i++) {
        parts.push(box('fence', [cx, CLEARANCE + board * (i + 0.5), 0], [w, board - 0.004, 0.022]));
      }
      break;
    }
    case 'wood': {
      for (const y of [H * 0.22, H * 0.8]) parts.push(box('fence', [cx, y, -0.035], [w, 0.07, 0.04]));
      const count = Math.max(1, Math.round(w / 0.14));
      const pitch = w / count;
      for (let i = 0; i < count; i++) {
        parts.push(box('fence', [x0 + pitch * (i + 0.5), (H + CLEARANCE) / 2, 0], [pitch - 0.02, H - CLEARANCE, 0.02]));
      }
      break;
    }
    case 'wall-railing': {
      const wall = wallHeight(H);
      for (const y of [wall + 0.07, H - 0.03]) parts.push(box('fence', [cx, y, 0], [w, 0.035, 0.03]));
      for (const x of spread(x0 + 0.06, x1 - 0.06, Math.max(2, Math.round(w / 0.11)))) {
        parts.push(box('fence', [x, (wall + 0.07 + H - 0.03) / 2, 0], [0.018, H - wall - 0.1, 0.018]));
      }
      break;
    }
  }
  return parts;
}

/** Height of the masonry base of a "muret + grille" fence. */
export function wallHeight(height: number): number {
  return Math.min(0.8, Math.max(0.4, height * 0.4));
}

/**
 * One gate leaf in its local frame: hinge (or leading edge) at x = 0, leaf
 * towards +X, centred on z = 0.
 */
function leafParts(width: number, height: number, style: GateStyle, mat: string): Part[] {
  const parts: Part[] = [];
  const f = 0.06; // frame section
  const y0 = GAP + 0.02;
  const h = height - y0;
  parts.push(boxFrom('fence', [0, y0, -f / 2], [f, h, f]));
  parts.push(boxFrom('fence', [width - f, y0, -f / 2], [f, h, f]));
  parts.push(boxFrom('fence', [f, y0, -f / 2], [width - 2 * f, f, f]));
  parts.push(boxFrom('fence', [f, y0 + h - f, -f / 2], [width - 2 * f, f, f]));
  const iw = width - 2 * f;
  const iy0 = y0 + f;
  const ih = h - 2 * f;
  const solidH = style === 'solid' ? ih : style === 'semi-open' ? ih * 0.55 : 0;
  if (solidH > 0) {
    const count = Math.max(1, Math.round(solidH / 0.15));
    const slat = solidH / count;
    for (let i = 0; i < count; i++) {
      parts.push(boxFrom('fence', [f, iy0 + i * slat + 0.002, -0.012], [iw, slat - 0.004, 0.024]));
    }
  }
  if (style !== 'solid') {
    const barY0 = iy0 + solidH;
    const barH = ih - solidH;
    if (style === 'semi-open') parts.push(boxFrom('fence', [f, barY0, -0.02], [iw, 0.04, 0.04]));
    for (const x of spread(f + 0.08, width - f - 0.08, Math.max(1, Math.round(iw / 0.11) - 1))) {
      parts.push(boxFrom('fence', [x - 0.0125, barY0, -0.0125], [0.025, barH, 0.025]));
    }
  }
  return parts.map((part) => ({ ...part, mat }));
}

/** Land that climbs along a stretch of fence, away from the gates: slices thin enough to look smooth. */
function bankParts(from: number, dir: -1 | 1, length: number, heightAt: (away: number) => number): Part[] {
  const parts: Part[] = [];
  const count = Math.max(1, Math.round(length / 0.1));
  const w = length / count;
  for (let i = 0; i < count; i++) {
    const away = (i + 0.5) * w;
    const h = heightAt(away);
    const x = from + dir * away;
    parts.push(boxFrom('lawn', [x - w / 2, 0, -7], [w, h, 7.1]));
    // Its foot, towards the pavement.
    parts.push(wedge('lawn', [x, h / 2, 0.19], [0.18, h, w], [0, -Math.PI / 2, 0]));
  }
  return tagged('pente', parts);
}

/** What makes a gate open by itself: a drive, the light that flashes on its pillar, two cells across the way. */
function motorParts(kind: 'swing' | 'sliding', x0: number, x1: number, open: number, pillar: number, pillarTop: number, height: number, leafZ: number): Part[] {
  const parts: Part[] = [
    cylinder('motor', [x0 - pillar / 2, pillarTop + 0.02, 0], [0.09, 0.04, 0.09]),
    cylinder('beacon', [x0 - pillar / 2, pillarTop + 0.085, 0], [0.085, 0.09, 0.085]),
    ...[x0 - pillar / 2, x1 + pillar / 2].map((x) => box('gate-cell', [x, 0.55, pillar / 2 + 0.018], [0.05, 0.11, 0.036])),
  ];
  if (kind === 'sliding') {
    parts.push(boxFrom('motor', [x0 - 0.42, 0, leafZ - 0.27], [0.24, 0.32, 0.2]));
    return parts;
  }
  const a = (open * Math.PI) / 2;
  const [reach, y, back] = [0.95, height * 0.52, 0.07];
  for (const [hinge, dir] of [[x0, 1], [x1, -1]] as const) {
    const tip = [hinge + dir * (reach * Math.cos(a) - back * Math.sin(a)), y, -reach * Math.sin(a) - back * Math.cos(a)] as const;
    parts.push(segmentBox('motor', [hinge - dir * pillar * 0.35, y, -pillar / 2 - 0.09], tip, 0.075, 0.085));
  }
  return parts;
}

export function buildFence(p: ResolvedFence): SceneModel {
  const layout = fenceLayout(p);
  const parts: Part[] = [];
  const H = p.height;
  const post = FENCE_MODULES[p.type].post;
  const railing = p.type === 'wall-railing';
  const wall = railing ? wallHeight(H) : 0;
  // Composite boards sit between dark aluminium posts; other types use one colour throughout.
  const postMat = p.type === 'composite' ? 'fence-post' : 'fence';
  // Gates are aluminium whatever the fence is made of: beside wood or composite they are dark, like the posts.
  const gateMat = p.type === 'composite' || p.type === 'wood' ? 'fence-post' : 'fence';

  /* Site: pavement on the street side, driveway through the gate. */
  const run = layout.xMax - layout.xMin + 12;
  parts.push(boxFrom('pavement', [layout.xMin - 6, 0, 0.3], [run, 0.02, 1.4]));
  parts.push(boxFrom('road', [layout.xMin - 6, 0, 1.7], [run, 0.012, 3]));
  if (layout.gate) {
    const { x0, x1 } = layout.gate;
    parts.push(boxFrom('gravel', [x0 - 0.2, 0, -5.5], [x1 - x0 + 0.4, 0.015, 5.85]));
  }

  /* Fence line. On sloping land each panel stays level, one step above the one before it. */
  for (const s of layout.segments) {
    const steps = p.slope && !railing ? s.panels.length : 0;
    const step = steps > 0 ? Math.min(SLOPE.step, SLOPE.rise / steps) : 0;
    const span = s.x1 - s.x0;
    const from = s.ghostDir < 0 ? s.x1 : s.x0;
    const level = (i: number): number => step * (i + 1);
    if (step > 0) parts.push(...bankParts(from, s.ghostDir, span + (s.ghostFrom === null ? 0 : 2 * layout.module), (away) => Math.min(1, away / span) * step * steps));
    if (railing) {
      parts.push(boxFrom('masonry', [s.x0, 0, -0.1], [s.x1 - s.x0, wall, 0.2]));
      parts.push(boxFrom('masonry-cap', [s.x0, wall, -0.13], [s.x1 - s.x0, 0.04, 0.26]));
    }
    s.postXs.forEach((x, i) => {
      // Tall enough for the higher of the two panels it holds.
      const top = H + 0.04 + (step > 0 ? level(Math.min(i, steps - 1)) : 0);
      parts.push(boxFrom(postMat, [x - post / 2, wall, -post / 2], [post, top - wall, post]));
    });
    s.panels.forEach((panel, i) => {
      const pieces = panelParts(p, panel);
      parts.push(...(step > 0 ? placeParts(pieces, [0, level(i), 0], 0) : pieces));
    });
    if (s.ghostFrom !== null) {
      // The fence continues: two fading panels hint at it.
      const up = step * steps;
      [0, 1].forEach((i) => {
        const x = (s.ghostFrom ?? 0) + s.ghostDir * layout.module * (i + 0.5);
        parts.push(box(`ghost-${i}`, [x, up + (H + GAP) / 2, 0], [layout.module - 0.04, H - GAP, 0.02]));
      });
    }
  }

  /* Pillars or gate posts. */
  const pw = layout.pillarWidth;
  const pillarH = layout.gateHeight + (p.pillars ? 0.18 : 0.06);
  layout.pillarXs.forEach((x, i) => {
    if (p.pillars && (i < 2 || !layout.gate)) {
      parts.push(boxFrom('masonry', [x - pw / 2, 0, -pw / 2], [pw, pillarH, pw]));
      parts.push(boxFrom('masonry-cap', [x - pw / 2 - 0.035, pillarH, -pw / 2 - 0.035], [pw + 0.07, 0.05, pw + 0.07]));
    } else {
      parts.push(boxFrom(gateMat, [x - GATE_POST_WIDTH / 2, 0, -GATE_POST_WIDTH / 2], [GATE_POST_WIDTH, layout.gateHeight + 0.06, GATE_POST_WIDTH]));
    }
  });

  /* Vehicle gate. */
  if (layout.gate && p.gate) {
    const { x0, x1 } = layout.gate;
    const gap = 0.02;
    if (p.gate.kind === 'swing') {
      const leaf = (x1 - x0) / 2 - gap * 1.5;
      const angle = (p.gate.open * Math.PI) / 2;
      // Leaves open inwards (−Z), never over the street.
      parts.push(...tagged('portail', placeParts(leafParts(leaf, layout.gateHeight, p.gate.style, gateMat), [x0 + gap, 0, 0], angle)));
      parts.push(...tagged('portail', placeParts(leafParts(leaf, layout.gateHeight, p.gate.style, gateMat), [x1 - gap, 0, 0], Math.PI - angle)));
    } else {
      // One leaf sliding behind the fence, towards the left.
      const leaf = x1 - x0 + 0.3;
      const travel = (x1 - x0 + 0.1) * p.gate.open;
      const z = -(pw / 2 + 0.06);
      parts.push(...tagged('portail', placeParts(leafParts(leaf, layout.gateHeight, p.gate.style, gateMat), [x0 - 0.15 - travel, 0, z], 0)));
      parts.push(...tagged('portail-rail', [boxFrom(gateMat, [x0 - 0.15 - (x1 - x0), 0.012, z - 0.03], [2 * (x1 - x0) + 0.3, 0.02, 0.06])]));
      parts.push(...tagged('portail-poteau', [boxFrom(gateMat, [x1 + 0.02, 0, z - 0.14], [0.08, layout.gateHeight + 0.05, 0.08])]));
    }
    if (p.gate.motor) {
      const { kind, open } = p.gate;
      parts.push(...tagged('portail-moteur', motorParts(kind, x0, x1, open, pw, pillarH + (p.pillars ? 0.05 : 0), layout.gateHeight, -(pw / 2 + 0.06))));
    }
  }

  /* Pedestrian gate: one leaf, drawn closed. */
  if (layout.pedestrian) {
    const { x0, x1 } = layout.pedestrian;
    const style: GateStyle = p.gate ? p.gate.style : 'semi-open';
    parts.push(...tagged('portillon', placeParts(leafParts(x1 - x0 - 0.04, layout.gateHeight, style, gateMat), [x0 + 0.02, 0, 0], 0)));
  }

  const wood = p.type === 'wood';
  const fence: MaterialSpec = { ...structureMaterial(p.color, wood ? 'wood' : 'metal'), ...(wood || p.type === 'composite' ? { surface: 'wood' as const } : {}) };
  const ghost = (opacity: number): MaterialSpec => ({ kind: 'translucent', color: p.color, opacity });
  const materials: Record<string, MaterialSpec> = {
    fence,
    'fence-strip': { kind: 'solid', color: p.color, roughness: 0.7, castShadow: true, receiveShadow: true },
    'fence-post': structureMaterial('#3b3f43', 'metal'),
    'ghost-0': ghost(0.38),
    'ghost-1': ghost(0.16),
    masonry: { kind: 'solid', color: SITE_COLORS.masonry, roughness: 0.95, castShadow: true, receiveShadow: true, grain: 'stucco' },
    'masonry-cap': { kind: 'solid', color: '#c4bcae', roughness: 0.9, castShadow: true, receiveShadow: true },
    'base-plate': { kind: 'solid', color: '#c9c6bf', roughness: 0.95, castShadow: true, receiveShadow: true },
    lawn: { kind: 'solid', color: SITE_COLORS.lawn, roughness: 1, castShadow: true, receiveShadow: true },
    motor: { kind: 'solid', color: '#dfe0df', roughness: 0.5, castShadow: true, receiveShadow: true },
    beacon: { kind: 'emissive', color: '#ff9d2b' },
    'gate-cell': { kind: 'solid', color: '#2b2f33', roughness: 0.4 },
    pavement: { kind: 'solid', color: '#cfccc6', roughness: 1, receiveShadow: true },
    road: { kind: 'solid', color: SITE_COLORS.road, roughness: 1, receiveShadow: true },
    gravel: { kind: 'solid', color: SITE_COLORS.gravel, roughness: 1, receiveShadow: true },
  };

  const top = Math.max(H + (p.slope && !railing ? Math.min(SLOPE.rise, SLOPE.step * layout.panelCount) : 0), layout.pillarXs.length ? pillarH : 0);
  const ghosts = p.truncated ? 2 * layout.module : 0;
  // The default view frames the gates and a few panels; a long fence runs out of the frame.
  const first = layout.pillarXs[0];
  const last = layout.pillarXs[layout.pillarXs.length - 1];
  const focusMin = first === undefined ? -FOCUS_SPAN / 2 : first - FOCUS_SPAN * 0.55;
  const focusMax = last === undefined ? FOCUS_SPAN / 2 : last + FOCUS_SPAN * 0.3;
  return {
    parts,
    polys: [],
    materials,
    focus: {
      min: [Math.max(layout.xMin, focusMin), 0, -1.2],
      max: [Math.min(layout.xMax, focusMax), top, 0.9],
    },
    bounds: { min: [layout.xMin - ghosts - 0.3, 0, -5.6], max: [layout.xMax + ghosts + 0.3, top + 0.1, 4.7] },
    ground: { color: SITE_COLORS.lawn, y: 0 },
    timeOfDay: p.timeOfDay,
    view: { azimuth: 32, polar: 80 },
  };
}
