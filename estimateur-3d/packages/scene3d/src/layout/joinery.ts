/**
 * Pure layout of the `joinery` scene: the units of each item spread over the two storeys of a
 * facade (floor-standing units on the ground floor, windows shared between both), their frames
 * and leaves. Facade in the plane z = 0, house behind it (z < 0), X to the right, origin at the
 * centre of the facade, ground floor at y = 0.
 */
import type { ResolvedJoinery } from '../params';
import type { JoineryKind, JoineryMaterial, JoineryOpening } from '../types';

export const JOINERY = {
  /** Floor to floor height; the facade has two storeys. */
  storey: 2.7,
  wall: 0.3,
  houseDepth: 6,
  /** Space between two openings, and between an opening and the end of the facade. */
  pier: 0.8,
  margin: 1.1,
  minFacade: 6.5,
  /** Head of every opening above its floor. */
  head: 2.25,
  /** Lowest sill of a window above its floor. */
  minSill: 0.3,
  /** Two storeys of six windows: the facade gets wider with what is asked. */
  perRow: 6,
  perItem: 12,
  drawn: 12,
  /** Frame set back from the facade face (renovation on the existing frame). */
  setback: 0.1,
} as const;

/** Default size per kind, in metres. */
export const JOINERY_DEFAULT_SIZE: Record<JoineryKind, { width: number; height: number }> = {
  window: { width: 1.2, height: 1.35 },
  'french-window': { width: 1.2, height: 2.15 },
  bay: { width: 2.4, height: 2.15 },
  'entrance-door': { width: 0.9, height: 2.15 },
  shutter: { width: 1.35, height: 1.2 },
};

/** Frame and leaf profile widths per material: PVC is the widest, aluminium the slimmest. */
export const JOINERY_PROFILES: Record<JoineryMaterial, { frame: number; sash: number }> = {
  pvc: { frame: 0.07, sash: 0.075 },
  aluminium: { frame: 0.05, sash: 0.045 },
  wood: { frame: 0.075, sash: 0.08 },
  mixed: { frame: 0.06, sash: 0.06 },
};

export interface JoineryLeaf {
  /** Leaf rectangle in facade coordinates, closed. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Hinge side for a casement or a door, slide direction for the others. */
  side: 'left' | 'right';
}

export interface JoineryUnit {
  kind: JoineryKind;
  /** Index of the item in `p.items`. */
  item: number;
  row: 0 | 1;
  /** Opening in the facade. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  opening: JoineryOpening;
  /** Opening leaves; empty for a fixed pane. */
  leaves: JoineryLeaf[];
  /** Roller shutter on this unit, with its drive. */
  shutter: 'manual' | 'electric' | 'solar' | null;
  /** Height actually drawn is lower than the one asked (head of the storey). */
  clipped: boolean;
}

export interface JoineryLayout {
  x0: number;
  x1: number;
  /** Top of the facade wall (eaves). */
  top: number;
  units: JoineryUnit[];
  requested: number;
  drawn: number;
}

const FLOOR_KINDS: readonly JoineryKind[] = ['entrance-door', 'bay', 'french-window'];

function leavesOf(kind: JoineryKind, opening: JoineryOpening, x0: number, x1: number, y0: number, y1: number): JoineryLeaf[] {
  const w = x1 - x0;
  if (kind === 'entrance-door') return [{ x0, x1, y0, y1, side: 'left' }];
  if (opening === 'fixed') return [];
  const count = opening === 'sliding' ? (w > 3.2 ? 3 : 2) : opening === 'pocket' ? (w > 1.4 ? 2 : 1) : w <= 0.8 ? 1 : w > 2.6 ? 3 : 2;
  const leaves: JoineryLeaf[] = [];
  for (let i = 0; i < count; i++) {
    const a = x0 + (i * w) / count;
    const b = x0 + ((i + 1) * w) / count;
    // The left half opens to the left, the right half to the right (a single leaf: left).
    leaves.push({ x0: a, x1: b, y0, y1, side: count === 1 || i < count / 2 ? 'left' : 'right' });
  }
  return leaves;
}

/** Opening of each kind of leaf, 0–1: the animated values of the scene. */
export interface JoineryMotion {
  casement: number;
  tiltTurn: number;
  sliding: number;
  pocket: number;
  door: number;
  /** Lowered part of the shutter aprons. */
  shutter: number;
}

export const NO_MOTION: JoineryMotion = { casement: 0, tiltTurn: 0, sliding: 0, pocket: 0, door: 0, shutter: 0 };

/**
 * Each kind of leaf has its own animated value, zero when no unit uses it: changing the opening
 * of an item (or adding shutters) rebuilds the scene with the new leaves closed, then opens them.
 */
export function joineryMotion(
  items: ReadonlyArray<{ kind: JoineryKind; opening: JoineryOpening }>,
  shutter: 'none' | 'manual' | 'electric' | 'solar',
  openAmount: number,
  shutterClosure: number,
): JoineryMotion {
  const glazed = items.filter((item) => item.kind === 'window' || item.kind === 'french-window' || item.kind === 'bay');
  const uses = (opening: JoineryOpening): number => (glazed.some((item) => item.opening === opening) ? openAmount : 0);
  const shutters = items.some((item) => item.kind === 'shutter') || (glazed.length > 0 && shutter !== 'none');
  return {
    casement: uses('casement'),
    tiltTurn: uses('tilt-turn'),
    sliding: uses('sliding'),
    pocket: uses('pocket'),
    door: items.some((item) => item.kind === 'entrance-door') ? openAmount : 0,
    shutter: shutters ? shutterClosure : 0,
  };
}

/** Opening amount of a unit's leaves, read from the motion. */
export function unitAmount(unit: JoineryUnit, motion: JoineryMotion): number {
  if (unit.kind === 'shutter') return 0;
  if (unit.kind === 'entrance-door') return motion.door;
  switch (unit.opening) {
    case 'casement':
      return motion.casement;
    case 'tilt-turn':
      return motion.tiltTurn;
    case 'sliding':
      return motion.sliding;
    case 'pocket':
      return motion.pocket;
    default:
      return 0;
  }
}

export function joineryLayout(p: ResolvedJoinery): JoineryLayout {
  const S = JOINERY.storey;
  type Pending = { kind: JoineryKind; item: number; width: number; height: number; opening: JoineryOpening };
  const floor: Pending[] = [];
  const windows: Pending[] = [];
  let requested = 0;
  p.items.forEach((item, index) => {
    requested += item.count;
    const target = FLOOR_KINDS.includes(item.kind) ? floor : windows;
    for (let i = 0; i < Math.min(item.count, JOINERY.perItem); i++) {
      target.push({ kind: item.kind, item: index, width: item.width, height: item.height, opening: item.opening });
    }
  });
  const ground: Pending[] = floor.slice(0, JOINERY.perRow);
  const F = ground.length;
  const W = windows.length;
  // Windows shared between the storeys, the ground floor first when the count is odd.
  const upperCount = Math.min(JOINERY.perRow, W, Math.max(Math.floor((W + F) / 2), W - (JOINERY.perRow - F)));
  const groundWindows = Math.min(W - upperCount, JOINERY.perRow - F);
  // Item order of the form, windows first on the ground floor.
  const groundRow = [...windows.slice(upperCount, upperCount + groundWindows), ...ground];
  const upperRow = windows.slice(0, upperCount);

  const rowWidth = (row: Pending[]): number => row.reduce((sum, unit) => sum + unit.width, 0) + JOINERY.pier * Math.max(0, row.length - 1);
  const width = Math.max(JOINERY.minFacade, rowWidth(groundRow) + 2 * JOINERY.margin, rowWidth(upperRow) + 2 * JOINERY.margin);
  const units: JoineryUnit[] = [];
  const place = (row: Pending[], level: 0 | 1): void => {
    let x = -rowWidth(row) / 2;
    const base = level * S;
    for (const unit of row) {
      const floorStanding = FLOOR_KINDS.includes(unit.kind);
      const maxHeight = floorStanding ? JOINERY.head : JOINERY.head - JOINERY.minSill;
      const height = Math.min(unit.height, maxHeight);
      const y0 = base + (floorStanding ? 0 : Math.max(JOINERY.minSill, JOINERY.head - height));
      const y1 = y0 + height;
      const x0 = x;
      const x1 = x + unit.width;
      const opening: JoineryOpening = unit.kind === 'entrance-door' ? 'casement' : unit.kind === 'shutter' ? 'casement' : unit.opening;
      const shutter = unit.kind === 'shutter' ? p.shutterOnlyDrive : unit.kind === 'entrance-door' || p.shutter === 'none' ? null : p.shutter;
      units.push({ kind: unit.kind, item: unit.item, row: level, x0, x1, y0, y1, opening, leaves: leavesOf(unit.kind, opening, x0, x1, y0, y1), shutter, clipped: height < unit.height - 1e-6 });
      x = x1 + JOINERY.pier;
    }
  };
  place(groundRow, 0);
  place(upperRow, 1);
  return { x0: -width / 2, x1: width / 2, top: 2 * S, units, requested, drawn: units.length };
}

/** Leaf `leaf` of `unit` once opened by `amount` (0–1): hinge angle (rad), tilt angle (rad), slide (m). */
export function leafMotion(unit: JoineryUnit, leafIndex: number, amount: number): { yaw: number; tilt: number; slide: number } {
  const leaf = unit.leaves[leafIndex];
  if (!leaf) return { yaw: 0, tilt: 0, slide: 0 };
  const w = leaf.x1 - leaf.x0;
  const sign = leaf.side === 'left' ? 1 : -1;
  switch (unit.opening) {
    case 'casement':
      return { yaw: sign * amount * (unit.kind === 'entrance-door' ? 1.05 : 1.2), tilt: 0, slide: 0 };
    case 'tilt-turn':
      // One leaf tilted inward at the top, the way the leaf is aired.
      return leafIndex === 0 ? { yaw: 0, tilt: -amount * 0.24, slide: 0 } : { yaw: 0, tilt: 0, slide: 0 };
    case 'sliding':
      // The first leaf slides behind its neighbour.
      return leafIndex === 0 ? { yaw: 0, tilt: 0, slide: amount * (w - 0.08) } : { yaw: 0, tilt: 0, slide: 0 };
    case 'pocket':
      // Leaves slide into the wall on their side.
      return { yaw: 0, tilt: 0, slide: -sign * amount * w };
    default:
      return { yaw: 0, tilt: 0, slide: 0 };
  }
}
