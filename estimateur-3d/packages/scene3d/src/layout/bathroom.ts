/**
 * Pure layout of the `bathroom` scene: room size from the floor area and the shape, then fixed
 * templates along the walls. The bathing area takes a back corner (the left one, or the right
 * one when the door leaves no room for it), the basins go on the back wall when they fit, then on
 * the side walls, the WC on a side wall. The door is on the left wall, at the front.
 * Room: back wall at z = 0, left wall at x = 0, floor towards +X and +Z, open at the front.
 */
import type { ResolvedBathroom } from '../params';

export const BATHROOM = {
  height: 2.4,
  /** Side walls of the attic: knee wall under the sloping roof, and the slope at 45°. */
  kneeWall: 1,
  aspect: 1.4,
  /** Part of each side cut out at the front right of an L-shaped room. */
  notch: 0.4,
  door: 0.8,
  /** Clear depth kept in front of the door. */
  doorZone: 0.95,
} as const;

export interface Placed {
  /** Wall it stands against. */
  wall: 'back' | 'left' | 'right';
  /** Footprint on the floor. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface BathroomLayout {
  width: number;
  depth: number;
  /** Front-right corner cut out (L shape), or null. */
  notch: { x0: number; z0: number } | null;
  /** Bathtub, shower, or both. */
  bathtub: Placed | null;
  shower: Placed | null;
  /** The bathtub replaced by the shower (before / after), drawn as a ghost. */
  ghost: Placed | null;
  basins: Placed | null;
  wc: Placed | null;
  door: { z0: number; z1: number };
  window: { wall: 'back' | 'roof'; x: number; width: number } | null;
  /** Fittings asked for that do not fit in the room. */
  omitted: Array<'shower' | 'basins' | 'wc'>;
}

interface Segment {
  wall: 'back' | 'left' | 'right';
  from: number;
  to: number;
}

function roomSize(p: ResolvedBathroom): { width: number; depth: number; notch: BathroomLayout['notch'] } {
  const n = BATHROOM.notch;
  const gross = p.shape === 'l-shape' ? p.area / (1 - n * n) : p.area;
  const width = Math.sqrt(gross * BATHROOM.aspect);
  const depth = gross / width;
  return { width, depth, notch: p.shape === 'l-shape' ? { x0: width * (1 - n), z0: depth * (1 - n) } : null };
}

/** Size of the shower along the wall and across, from its kind and the room width. */
function showerSize(p: ResolvedBathroom, width: number): [number, number] {
  switch (p.bathing) {
    case 'walk-in':
      return [width >= 2.8 ? 1.4 : 1.2, 0.9];
    case 'safe-shower':
      return [width >= 2.6 ? 1.2 : 1, 0.9];
    default:
      return [width >= 2.6 ? 1.2 : 0.9, 0.9];
  }
}

export function bathroomLayout(p: ResolvedBathroom): BathroomLayout {
  const { width: W, depth: D, notch } = roomSize(p);
  const omitted: BathroomLayout['omitted'] = [];
  const door = { z0: D - BATHROOM.door - 0.08, z1: D - 0.08 };
  const hasTub = p.bathing === 'bathtub' || p.bathing === 'both';
  const hasShower = p.bathing !== 'bathtub';
  const tubLength = W >= 1.95 ? 1.7 : W >= 1.75 ? 1.6 : 1.5;
  const tubDepth = 0.75;
  const [showerW, showerD] = showerSize(p, W);
  const cornerDepth = hasTub ? tubDepth : showerD;
  // The bathing area goes to the right corner when the door leaves too little room on the left.
  const left = cornerDepth <= D - BATHROOM.doorZone;
  const atCorner = (length: number, depth: number): Placed =>
    left ? { wall: 'back', x0: 0, x1: length, z0: 0, z1: depth } : { wall: 'back', x0: W - length, x1: W, z0: 0, z1: depth };

  let bathtub: Placed | null = null;
  let shower: Placed | null = null;
  let ghost: Placed | null = null;
  if (hasTub) bathtub = atCorner(tubLength, tubDepth);
  if (hasShower && !hasTub) {
    shower = atCorner(Math.min(showerW, W - 0.1), showerD);
    if (p.replacedBathtub) ghost = atCorner(tubLength, tubDepth);
  }
  // The replaced bathtub keeps its place: the other fittings were already beside it.
  const corner = (bathtub ?? ghost ?? shower) as Placed;
  let backFrom = left ? corner.x1 + 0.05 : 0.05;
  let backTo = left ? W - 0.05 : corner.x0 - 0.05;
  let sideFrom = cornerDepth + 0.05;
  if (p.bathing === 'both') {
    // Shower next to the bathtub on the back wall, or in front of it on the side wall.
    if (backTo - backFrom >= showerW) {
      shower = left ? { wall: 'back', x0: backFrom, x1: backFrom + showerW, z0: 0, z1: showerD } : { wall: 'back', x0: backTo - showerW, x1: backTo, z0: 0, z1: showerD };
      if (left) backFrom += showerW + 0.05;
      else backTo -= showerW + 0.05;
    } else {
      const room = left ? D - BATHROOM.doorZone - sideFrom : (notch ? notch.z0 : D) - sideFrom - 0.05;
      if (room >= showerD) {
        const length = Math.min(showerW, room);
        shower = left
          ? { wall: 'left', x0: 0, x1: showerD, z0: sideFrom, z1: sideFrom + length }
          : { wall: 'right', x0: W - showerD, x1: W, z0: sideFrom, z1: sideFrom + length };
        sideFrom += length + 0.05;
      } else {
        omitted.push('shower');
      }
    }
  }

  const rightEnd = (notch ? notch.z0 : D) - 0.05;
  const segments: Segment[] = [{ wall: 'back', from: backFrom, to: backTo }];
  const sideSegments = (): Segment[] => [
    { wall: 'right', from: left ? 0.05 : sideFrom, to: rightEnd },
    { wall: 'left', from: left ? sideFrom : 0.05, to: D - BATHROOM.doorZone },
  ];

  const take = (order: Array<'back' | 'left' | 'right'>, length: number, depth: number, all: Segment[]): Placed | null => {
    for (const wall of order) {
      const segment = all.find((s) => s.wall === wall && s.to - s.from >= length);
      if (!segment) continue;
      const a = segment.from;
      segment.from += length + 0.05;
      if (wall === 'back') return { wall, x0: a, x1: a + length, z0: 0, z1: depth };
      if (wall === 'left') return { wall, x0: 0, x1: depth, z0: a, z1: a + length };
      return { wall, x0: W - depth, x1: W, z0: a, z1: a + length };
    }
    return null;
  };

  const basinLength = p.doubleBasin ? (p.range === 'premium' ? 1.4 : 1.2) : p.range === 'premium' ? 0.8 : 0.6;
  // Under a sloping roof, the basins and their mirror go on a side wall first.
  const basins = p.shape === 'attic' ? null : take(['back', 'right', 'left'], basinLength, 0.48, segments);
  const sides = sideSegments();
  // A fitting on the back wall near a corner pushes the side wall's fittings forward.
  for (const fitting of [basins]) {
    if (!fitting || fitting.wall !== 'back') continue;
    const r = sides[0] as Segment;
    const l = sides[1] as Segment;
    if (fitting.x1 > W - 0.6) r.from = Math.max(r.from, fitting.z1 + 0.1);
    if (fitting.x0 < 0.6) l.from = Math.max(l.from, fitting.z1 + 0.1);
  }
  const placedBasins = basins ?? take(p.shape === 'attic' ? ['right', 'left', 'back'] : ['right', 'left'], basinLength, 0.48, p.shape === 'attic' ? [...sides, ...segments] : sides);
  if (!placedBasins) omitted.push('basins');
  let wc: Placed | null = null;
  if (p.wc !== 'none') {
    // 80 cm of wall for the WC: the bowl and its clearance on both sides.
    const spot = take(['right', 'left', 'back'], 0.8, p.wc === 'wall-hung' ? 0.75 : 0.7, [...sides, ...segments]);
    if (spot) {
      wc = spot;
    } else {
      omitted.push('wc');
    }
  }

  let window: BathroomLayout['window'] = null;
  if (p.shape === 'attic') {
    window = { wall: 'roof', x: W / 2, width: 0.78 };
  } else {
    const over = bathtub ?? shower;
    const x = over && over.wall === 'back' ? (over.x0 + over.x1) / 2 : W / 2;
    window = { wall: 'back', x, width: Math.min(0.8, W / 3) };
  }

  return { width: W, depth: D, notch, bathtub, shower, ghost, basins: placedBasins, wc, door, window, omitted };
}
