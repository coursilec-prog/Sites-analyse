/**
 * Pure layout of the `bathroom` scene: room size from the floor area and the shape, then fixed
 * templates along the walls. The bathing area takes a back corner (the left one, or the right
 * one when the door leaves no room for it), the basins go on the back wall when they fit, then on
 * the side walls, the WC on a side wall. The door is on the left wall, at the front (on the open
 * front side when the bathing area of a very small room reaches the doorway).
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
  /** Clear width kept in front of the doorway (the door opens outwards). */
  passage: 0.45,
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
  /** Towel radiator, on a free part of a full wall. */
  towel: Placed | null;
  /** Door in the left wall, at the front; null when the bathing area leaves no passage there: the
   *  door is then on the open front side, not drawn. */
  door: { z0: number; z1: number } | null;
  window: { wall: 'back' | 'roof'; x: number; width: number } | null;
  /** Fittings asked for that do not fit in the room. */
  omitted: Array<'shower' | 'basins' | 'wc' | 'towel'>;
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
  const hasTub = p.bathing === 'bathtub' || p.bathing === 'both';
  const hasShower = p.bathing !== 'bathtub';
  const tubLength = W >= 1.95 ? 1.7 : W >= 1.75 ? 1.6 : 1.5;
  const tubDepth = 0.75;
  const [showerW, showerD] = showerSize(p, W);
  const cornerDepth = hasTub ? tubDepth : showerD;
  // The bathing area goes to the right corner when the door leaves too little room on the left.
  const left = cornerDepth <= D - BATHROOM.doorZone;
  // In the right corner of an L-shaped room, the cut-out corner limits the depth.
  const atCorner = (length: number, depth: number): Placed =>
    left
      ? { wall: 'back', x0: 0, x1: length, z0: 0, z1: depth }
      : { wall: 'back', x0: W - length, x1: W, z0: 0, z1: notch ? Math.min(depth, notch.z0 - 0.02) : depth };

  // In a very small room the bathing area in the right corner can reach the doorway: the door then
  // stands on the open front side.
  const cornerLength = hasTub ? tubLength : Math.min(showerW, W - 0.1);
  const blocked = !left && W - cornerLength < BATHROOM.passage && cornerDepth > D - BATHROOM.door - 0.08;
  const door = blocked ? null : { z0: D - BATHROOM.door - 0.08, z1: D - 0.08 };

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
    { wall: 'left', from: left ? sideFrom : 0.05, to: door ? D - BATHROOM.doorZone : D - 0.05 },
  ];

  const back = segments[0] as Segment;
  const sides = sideSegments();
  const right = sides[0] as Segment;
  const leftSide = sides[1] as Segment;
  // The bathing area on the back wall keeps the side walls of its corners clear of its depth.
  for (const fitting of [bathtub, shower, ghost]) {
    if (!fitting || fitting.wall !== 'back') continue;
    if (fitting.x0 < 0.6) leftSide.from = Math.max(leftSide.from, fitting.z1 + 0.05);
    if (fitting.x1 > W - 0.6) right.from = Math.max(right.from, fitting.z1 + 0.05);
  }
  // Fittings already in place: a new one never overlaps them.
  const placed: Placed[] = [bathtub, shower, ghost].filter((item): item is Placed => item !== null);
  const overlaps = (a: Placed, b: Placed): boolean => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;
  const rectAt = (wall: Placed['wall'], a: number, length: number, depth: number): Placed => {
    if (wall === 'back') return { wall, x0: a, x1: a + length, z0: 0, z1: depth };
    if (wall === 'left') return { wall, x0: 0, x1: depth, z0: a, z1: a + length };
    return { wall, x0: W - depth, x1: W, z0: a, z1: a + length };
  };
  // A fitting placed in a back corner keeps the other wall of that corner clear of its depth.
  const take = (order: Array<'back' | 'left' | 'right'>, length: number, depth: number, all: Segment[]): Placed | null => {
    for (const wall of order) {
      for (const segment of all.filter((s) => s.wall === wall)) {
        let a = segment.from;
        // Slide along the wall past what is already there.
        for (let guard = 0; guard < 8; guard++) {
          const hit = placed.find((item) => overlaps(item, rectAt(wall, a, length, depth)));
          if (!hit) break;
          a = (wall === 'back' ? hit.x1 : hit.z1) + 0.05;
        }
        const rect = rectAt(wall, a, length, depth);
        if (segment.to - a < length - 1e-9 || placed.some((item) => overlaps(item, rect))) continue;
        segment.from = a + length + 0.05;
        if (wall === 'back') {
          if (a + length > W - 0.6) right.from = Math.max(right.from, depth + 0.1);
          if (a < 0.6) leftSide.from = Math.max(leftSide.from, depth + 0.1);
        } else if (a < 0.8) {
          if (wall === 'left') back.from = Math.max(back.from, depth + 0.05);
          else back.to = Math.min(back.to, W - depth - 0.05);
        }
        placed.push(rect);
        return rect;
      }
    }
    return null;
  };

  const basinLength = p.doubleBasin ? (p.range === 'premium' ? 1.4 : 1.2) : p.range === 'premium' ? 0.8 : 0.6;
  // Under a sloping roof, the basins and their mirror go on a side wall first.
  const basins = p.shape === 'attic' ? null : take(['back', 'right', 'left'], basinLength, 0.48, segments);
  const placedBasins = basins ?? take(p.shape === 'attic' ? ['right', 'left', 'back'] : ['right', 'left'], basinLength, 0.48, p.shape === 'attic' ? [...sides, ...segments] : sides);
  if (!placedBasins) omitted.push('basins');
  let wc: Placed | null = null;
  if (p.wc !== 'none') {
    // 80 cm of wall for the WC: the bowl and its clearance on both sides. A tight room keeps the
    // 70 cm that it needs at the least, up to the door if it has to.
    const deep = p.wc === 'wall-hung' ? 0.75 : 0.7;
    const spot = take(['right', 'left', 'back'], 0.8, deep, [...sides, ...segments])
      ?? take(['right', 'left', 'back'], 0.7, deep, [...sides, ...segments])
      ?? take(['left'], 0.7, deep, door ? [{ wall: 'left', from: leftSide.from, to: door.z0 - 0.005 }] : []);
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

  // Last: it takes what is left of the back wall, then of the side wall that the picture shows best.
  let towel: Placed | null = null;
  if (p.towelRail) {
    const fromLeft = placedBasins?.wall === 'right' || wc?.wall === 'right';
    for (const length of [0.5, 0.4]) towel ??= take(fromLeft ? ['back', 'right', 'left'] : ['back', 'left', 'right'], length, 0.12, [...segments, ...sides]);
    if (!towel) omitted.push('towel');
  }

  return { width: W, depth: D, notch, bathtub, shower, ghost, basins: placedBasins, wc, towel, door, window, omitted };
}
