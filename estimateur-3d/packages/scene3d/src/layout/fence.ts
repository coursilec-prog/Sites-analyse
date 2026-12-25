/**
 * Pure layout of the `fence` family: one straight line along X, the street on
 * the +Z side, the property on the −Z side.
 */
import type { FenceType } from '../types';
import type { ResolvedFence } from '../params';

export const FENCE_MODULES: Record<FenceType, { panel: number; post: number }> = {
  'mesh-panel': { panel: 2.5, post: 0.06 },
  'aluminium-slats': { panel: 1.8, post: 0.08 },
  wood: { panel: 2, post: 0.09 },
  composite: { panel: 1.8, post: 0.08 },
  'wall-railing': { panel: 2, post: 0.05 },
};

export const PEDESTRIAN_GATE_WIDTH = 1;
/** Metal post of a gate, when no pillar holds it. */
export const GATE_POST_WIDTH = 0.14;
/** Share of the fence drawn on the left of the gates (the rest is on the right). */
const LEFT_SHARE = 0.62;

export interface FencePanel {
  x0: number;
  x1: number;
}

export interface FenceSegment {
  x0: number;
  x1: number;
  panels: FencePanel[];
  /** Post centres: one at every panel boundary, ends included. */
  postXs: number[];
  /** Outer end of the segment when the fence continues beyond what is drawn. */
  ghostFrom: number | null;
  ghostDir: -1 | 1;
}

export interface FenceLayout {
  /** Nominal panel width for this fence type. */
  module: number;
  segments: FenceSegment[];
  /** Clear opening of the vehicle gate. */
  gate: { x0: number; x1: number } | null;
  pedestrian: { x0: number; x1: number } | null;
  /** Pillar (or gate post) centres. */
  pillarXs: number[];
  pillarWidth: number;
  gateHeight: number;
  panelCount: number;
  postCount: number;
  /** Extent of everything drawn at full opacity. */
  xMin: number;
  xMax: number;
}

/**
 * Splits `length` into panels of `module` metres laid from `from` towards
 * `dir`; the last panel is cut to fit, and a sliver shorter than 0.3 m is
 * avoided by evening out the last two panels.
 */
export function panelWidths(length: number, module: number): number[] {
  if (length <= 1e-6) return [];
  const count = Math.max(1, Math.ceil(length / module - 1e-6));
  const widths: number[] = [];
  for (let i = 0; i < count - 1; i++) widths.push(module);
  const rest = length - (count - 1) * module;
  if (count > 1 && rest < 0.3) {
    const even = (module + rest) / 2;
    widths[count - 2] = even;
    widths.push(even);
  } else {
    widths.push(rest);
  }
  return widths;
}

function segment(from: number, dir: -1 | 1, length: number, module: number, truncated: boolean): FenceSegment | null {
  const widths = panelWidths(length, module);
  if (widths.length === 0) return null;
  const panels: FencePanel[] = [];
  const postXs = [from];
  let x = from;
  for (const w of widths) {
    const next = x + dir * w;
    panels.push({ x0: Math.min(x, next), x1: Math.max(x, next) });
    postXs.push(next);
    x = next;
  }
  return {
    x0: Math.min(from, x),
    x1: Math.max(from, x),
    panels,
    postXs,
    ghostFrom: truncated ? x : null,
    ghostDir: dir,
  };
}

export function fenceLayout(p: ResolvedFence): FenceLayout {
  const { panel: module } = FENCE_MODULES[p.type];
  const pillarWidth = p.pillars ? 0.4 : GATE_POST_WIDTH;
  const gateHeight = Math.min(2.1, Math.max(1.2, p.height + 0.1));
  const hasOpening = p.gate !== null || p.pedestrianGate;

  // Gate group, laid out from x = 0 to the right: pillar, gate, pillar, pedestrian gate, pillar.
  const pillarXs: number[] = [];
  let gate: FenceLayout['gate'] = null;
  let pedestrian: FenceLayout['pedestrian'] = null;
  let cursor = 0;
  if (hasOpening) {
    pillarXs.push(cursor + pillarWidth / 2);
    cursor += pillarWidth;
    if (p.gate) {
      gate = { x0: cursor, x1: cursor + p.gate.width };
      cursor += p.gate.width;
      pillarXs.push(cursor + pillarWidth / 2);
      cursor += pillarWidth;
    }
    if (p.pedestrianGate) {
      pedestrian = { x0: cursor, x1: cursor + PEDESTRIAN_GATE_WIDTH };
      cursor += PEDESTRIAN_GATE_WIDTH;
      // Two pillars hold the vehicle gate; the small one beside it closes on a metal post.
      const post = p.gate ? GATE_POST_WIDTH : pillarWidth;
      pillarXs.push(cursor + post / 2);
      cursor += post;
    }
  }
  const groupWidth = cursor;

  const drawn = p.drawnLength;
  const leftLength = hasOpening ? drawn * LEFT_SHARE : drawn;
  const rightLength = drawn - leftLength;
  const segments: FenceSegment[] = [];
  const left = segment(0, -1, leftLength, module, p.truncated);
  const right = hasOpening ? segment(groupWidth, 1, rightLength, module, p.truncated) : null;
  if (left) segments.push(left);
  if (right) segments.push(right);

  // Centre the whole drawing on x = 0.
  const xMin = -leftLength;
  const xMax = groupWidth + rightLength;
  const shift = -(xMin + xMax) / 2;
  const move = (x: number): number => x + shift;
  for (const s of segments) {
    s.x0 = move(s.x0);
    s.x1 = move(s.x1);
    s.postXs = s.postXs.map(move);
    s.panels = s.panels.map((panel) => ({ x0: move(panel.x0), x1: move(panel.x1) }));
    if (s.ghostFrom !== null) s.ghostFrom = move(s.ghostFrom);
  }
  return {
    module,
    segments,
    gate: gate ? { x0: move(gate.x0), x1: move(gate.x1) } : null,
    pedestrian: pedestrian ? { x0: move(pedestrian.x0), x1: move(pedestrian.x1) } : null,
    pillarXs: pillarXs.map(move),
    pillarWidth,
    gateHeight,
    panelCount: segments.reduce((n, s) => n + s.panels.length, 0),
    postCount: segments.reduce((n, s) => n + s.postXs.length, 0),
    xMin: move(xMin),
    xMax: move(xMax),
  };
}
