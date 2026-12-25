/**
 * The house of the property: a shell of real walls, so that its rooms show once the roof is lifted, a roof of
 * two slopes with its solar panels, its windows and doors, and what is fitted against its walls.
 * Frame of the property: +X to the right along the main front, +Z towards the street, y up, in metres.
 */
import type { PitchedRoof } from '../layout/roof-faces';
import { pitchedRoof } from '../layout/roof-faces';
import { SOLAR_MODULE } from '../layout/frame';
import { GROUND_DROP } from '../model/common';
import { buildBathroom } from '../model/bathroom';
import type { Hole } from '../model/interior';
import { wallWithHoles } from '../model/interior';
import { buildJoinery } from '../model/joinery';
import { buildKitchen } from '../model/kitchen';
import type { Part, PolyPart, Vec3 } from '../model/parts';
import { DEG, box, boxFrom, cylinder } from '../model/parts';
import { faceBox, facePoly, gableTriangle, gutterParts, segmentCylinder } from '../model/roof-parts';
import { studioModel } from '../model/studio';
import { resolveBathroom } from '../presets/bathroom';
import { resolveJoinery } from '../presets/joinery';
import { resolveKitchen } from '../presets/kitchen';
import type { JoineryItem } from '../types';
import type { Kit, Row } from './kit';
import { both, kit, lay, place, tagged, take, together } from './kit';

const HALF_PI = Math.PI / 2;

/** Level of the turf, of the slab the walls stand on, and of the finished floors. */
export const GROUND = -GROUND_DROP;
const BASE = 0.1;
export const FLOOR = 0.12;
/** Top of the boards of the terrace, just under the slab. */
export const BOARDS = 0.09;
/** Outside of the walls, their top and their thickness. */
export const HOUSE = { x0: -2.6, x1: 8.4, z0: -8.2, z1: -0.2, top: 2.85, wall: 0.25 } as const;
const INSIDE = { x0: HOUSE.x0 + HOUSE.wall, x1: HOUSE.x1 - HOUSE.wall, z0: HOUSE.z0 + HOUSE.wall, z1: HOUSE.z1 - HOUSE.wall } as const;

/** The heads of all the windows and doors are on one line. */
const HEAD = 2.27;
const opening = (x: number, w: number, h: number): Hole => ({ x0: x - w / 2, x1: x + w / 2, y0: HEAD - h, y1: HEAD });
const FRONT_WINDOWS = [opening(-1, 1.2, 1.25), opening(3.2, 0.9, 1.25)] as const;
const FRONT_DOOR = opening(1.3, 0.95, HEAD - FLOOR);
const BAY = opening(6, 2.8, HEAD - FLOOR);
/** Left side of the step in front of the door. */
export const FRONT_STEP = FRONT_DOOR.x0 - 0.3;
/** Corners of the kitchen and of the bathroom, at the back. */
const KITCHEN: Vec3 = [0.9, FLOOR, INSIDE.z0 + 0.01];
const BATHROOM: Vec3 = [INSIDE.x0 + 0.015, FLOOR, INSIDE.z0 + 0.015];
const BACK_WINDOWS = [opening(KITCHEN[0] + 0.64, 0.86, 1.1), opening(BATHROOM[0] + 0.7, 0.7, 0.7)] as const;
/** From the living room to the veranda, along z. */
export const VERANDA_DOOR: Hole = { x0: -6.9, x1: -4.3, y0: FLOOR, y1: HEAD };

/** Partitions of the rooms, cut low: the rooms are looked at from above. */
const CUT = FLOOR + 1.1;
const SPLIT = { x0: 0.72, x1: 0.82, z0: -5.76, z1: -5.66 } as const;

/* ---------------------------------------------------------------- walls */

/** A wall in one piece, seen from outside or from the right: windows are holes, doors are cut in its foot. */
function wall(key: string, from: number, to: number, windows: readonly Hole[], doors: readonly Hole[]): PolyPart {
  const { top, wall: thickness } = HOUSE;
  const notches = doors.flatMap(({ x0, x1, y1 }): Array<[number, number]> => [[x0, BASE], [x0, y1], [x1, y1], [x1, BASE]]);
  return {
    key: `estate-wall-${key}`,
    mat: 'wall',
    outline: [[from, BASE], ...notches, [to, BASE], [to, top], [from, top]],
    holes: windows.map(({ x0, x1, y0, y1 }): Array<[number, number]> => [[x0, y0 - SILL], [x1, y0 - SILL], [x1, y1], [x0, y1]]),
    thickness,
    p: [0, 0, 0],
  };
}

/** Thickness of the stone under a window. */
const SILL = 0.05;

function walls(): Kit {
  const { x0, x1, z0, z1, wall: t } = HOUSE;
  // Turned to the right: along the wall is along z.
  const side = (poly: PolyPart, x: number): PolyPart => ({ ...poly, p: [x, 0, 0], r: [0, -HALF_PI, 0] });
  const polys = [
    { ...wall('front', x0, x1, FRONT_WINDOWS, [FRONT_DOOR, BAY]), p: [0, 0, z1 - t] as Vec3 },
    { ...wall('back', x0, x1, BACK_WINDOWS, []), p: [0, 0, z0] as Vec3 },
    side(wall('left', INSIDE.z0, INSIDE.z1, [], []), x0 + t),
    side(wall('right', INSIDE.z0, INSIDE.z1, [], [VERANDA_DOOR]), x1),
  ];
  const { x0: a, x1: b, z0: c, z1: d } = SPLIT;
  const partitions = [
    [a, INSIDE.z0, b, -6.58],
    [a, d - 0.13, b, -1.85],
    [a, -1.05, b, INSIDE.z1],
    [INSIDE.x0, c, a, d],
  ] as const;
  const parts = partitions.flatMap(([px, pz, qx, qz]) => [
    boxFrom('wall', [px, FLOOR, pz], [qx - px, CUT - FLOOR, qz - pz]),
    boxFrom('decor-trim', [px, CUT, pz], [qx - px, 0.02, qz - pz]),
  ]);
  return kit(parts, polys);
}

/** Slab, floors and the step in front of the door. */
function floors(): Kit {
  const { x0, x1, z0, z1 } = HOUSE;
  const proud = 0.03;
  const parts: Part[] = [boxFrom('plinth', [x0 - proud, GROUND - 0.05, z0 - proud], [x1 - x0 + 2 * proud, BASE - GROUND + 0.05, z1 - z0 + 2 * proud])];
  // Boards along the house, end to end from a different place on each row.
  const [from, to] = [INSIDE.x0, INSIDE.x1];
  const rows = 26;
  const pitch = (INSIDE.z1 - INSIDE.z0) / rows;
  for (let i = 0; i < rows; i++) {
    const z = INSIDE.z0 + i * pitch;
    // The bathroom has its own floor.
    const start = z + pitch / 2 < SPLIT.z0 ? SPLIT.x1 - 0.05 : from;
    const cut = start + (to - start) * (0.3 + ((i * 0.381) % 0.45));
    for (const [a, b] of [[start, cut], [cut, to]] as const) parts.push(boxFrom('floor', [a, BASE - 0.02, z + 0.002], [b - a - 0.004, FLOOR - BASE + 0.02, pitch - 0.004]));
  }
  parts.push(boxFrom('bath-floor', [from, BASE - 0.02, INSIDE.z0], [SPLIT.x1 - 0.054 - from, FLOOR - BASE + 0.02, SPLIT.z1 - INSIDE.z0 - 0.1]));
  parts.push(boxFrom('coping', [FRONT_STEP, GROUND - 0.04, z1 + proud + 0.005], [FRONT_DOOR.x1 - FRONT_DOOR.x0 + 0.6, 0.12, 0.85]));
  return kit(parts);
}

/* ----------------------------------------------------------------- roof */

const PITCH = 35;
/** Thickness of the slopes under and over the plane they are drawn on. */
const UNDER = 0.18;
const OVER = 0.05;

/** The two slopes: their underside starts from the top of the walls. */
const slopes = (): PitchedRoof => {
  const { x0, x1, z0, z1, top } = HOUSE;
  return pitchedRoof('gable', { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0, wallTop: top + UNDER / Math.cos(PITCH * DEG) }, PITCH, 0.35, 'estate-');
};

function roof(): Kit {
  const { x0, x1, z0, z1, top, wall: t } = HOUSE;
  const { faces, ridges, eaves, ridgeHeight } = slopes();
  const parts: Part[] = [];
  const polys: PolyPart[] = [];
  for (const face of faces) {
    const [, corner, far] = face.outline;
    const [half, length] = [corner?.[0] ?? 0, far?.[1] ?? 0];
    polys.push(facePoly(face, 'decor-trim', -UNDER, 0.06), facePoly(face, 'roof-cover', -UNDER + 0.06, UNDER - 0.06 + OVER));
    for (const end of [-1, 1]) parts.push(faceBox(face, 'decor-trim', end * (half + 0.016), length / 2 - 0.01, (OVER - UNDER) / 2 - 0.01, [0.03, UNDER + OVER + 0.02, length - 0.02]));
  }
  // The gables and the ceiling go up with the roof: it lifts like a lid.
  const middle = (z0 + z1) / 2;
  const apex = top + ((z1 - z0) / 2) * Math.tan(PITCH * DEG) - 0.01;
  for (const x of [x0, x1]) polys.push(gableTriangle('wall', [x, top - 0.002, z1 - 0.01], [x, top - 0.002, z0 + 0.01], [x, apex, middle], [(x0 + x1) / 2, middle], t));
  parts.push(boxFrom('decor-trim', [INSIDE.x0 + 0.01, top - 0.14, INSIDE.z0 + 0.01], [INSIDE.x1 - INSIDE.x0 - 0.02, 0.12, INSIDE.z1 - INSIDE.z0 - 0.02]));
  // The attic has a window in each of them.
  const attic: readonly Row[] = [
    ['structure', 0, 0, 0.01, 0.8, 0.95, 0.04],
    ...both((side): Row[] => [['window', side * 0.185, 0.06, 0.026, 0.33, 0.83, 0.014], ['decor-trim', side * 0.45, 0, 0.012, 0.1, 0.95, 0.044]]),
    ['decor-trim', 0, 0.95, 0.012, 1, 0.1, 0.044],
    ['coping', 0, -0.05, 0.03, 1.06, 0.05, 0.12],
  ];
  for (const side of [-1, 1]) parts.push(...lay(attic, [side > 0 ? x1 : x0, top + 0.72, middle], side * HALF_PI));

  // Ridge: round tiles one after the other.
  for (const [a, b] of ridges) {
    const count = 26;
    const step = (b[0] - a[0]) / count;
    for (let i = 0; i < count; i++) parts.push(box('decor-ridge', [a[0] + (i + 0.5) * step, ridgeHeight + 0.055 + (i % 2) * 0.008, a[2]], [step + 0.03, 0.17 + (i % 2) * 0.012, 0.17 + (i % 2) * 0.012], [HALF_PI / 2, 0, 0]));
  }

  // A gutter along each eave, a little longer than the tiles.
  parts.push(...gutterParts('gutter', eaves, []).map((part): Part => ({ ...part, s: [part.s[0], part.s[1] + 0.04, part.s[2]] })));

  // Chimney, behind the ridge, and two roof windows.
  const flue: Vec3 = [-0.7, 0, middle - 0.75];
  parts.push(...lay([
    ['wall', 0, top + 1.9, 0, 0.62, 1.85, 0.62],
    ['coping', 0, top + 3.75, 0, 0.76, 0.08, 0.76],
    ...both((side): Row[] => [['decor-ridge', side * 0.15, top + 3.83, 0, 0.2, 0.24, 0.2]]),
  ], flue));
  const [front] = faces;
  if (front) {
    for (const u of [-4.55, -2.75]) {
      parts.push(faceBox(front, 'structure', u, 3.05, OVER + 0.04, [0.84, 0.08, 1.18]));
      parts.push(faceBox(front, 'window', u, 3.05, OVER + 0.085, [0.7, 0.02, 1.04]));
    }
  }
  return kit(parts, polys);
}

/** A downpipe near each corner of the house. They stay on the walls when the roof lifts. */
function downpipes(): Kit {
  const { x0, x1, z0, z1 } = HOUSE;
  return kit(
    slopes().eaves.flatMap(({ a, yaw }) => {
      const out = Math.cos(yaw);
      const z = (out > 0 ? z1 : z0) + out * 0.09;
      const [low, high] = [HEAD + 0.12, a[1] - 0.11];
      return [x0 + 0.16, x1 - 0.16].flatMap((x) => {
        const foot = out > 0 && x > 0 ? BOARDS + 0.01 : GROUND - 0.03;
        return [cylinder('gutter', [x, (foot + low) / 2, z], [0.08, low - foot, 0.08]), segmentCylinder('gutter', [x, low - 0.02, z], [x, high, a[2] + out * 0.07], 0.08)];
      });
    }),
  );
}

/** Two rows of panels on the front slope, on their rails. */
function panels(): Kit {
  const [front] = slopes().faces;
  if (!front) return kit([]);
  const { long, short, gap } = SOLAR_MODULE;
  const columns = 6;
  const [middle, foot] = [1.95, 0.95];
  const parts: Part[] = [];
  for (const row of [0, 1]) {
    const v = foot + row * (long + gap) + long / 2;
    for (let i = 0; i < columns; i++) parts.push(faceBox(front, 'pv-module', middle + (i - (columns - 1) / 2) * (short + gap), v, OVER + 0.12, [short, 0.035, long]));
    for (const side of [-1, 1]) parts.push(faceBox(front, 'gutter', middle, v + side * long * 0.28, OVER + 0.055, [columns * (short + gap) + 0.1, 0.09, 0.04]));
  }
  return kit(parts);
}

/* -------------------------------------------------------- windows, doors */

/** One unit of joinery, without the wall and the rooms it is drawn with. The foot of a door is at y = 0. */
function unit(item: Omit<JoineryItem, 'count'>, frame: string): Kit {
  const model = buildJoinery(resolveJoinery({ family: 'interior', preset: 'joinery', items: [{ ...item, count: 1 }], material: 'aluminium', color: '#383e42', openAmount: 0 }), true);
  // One pane is enough where two of them make one glazing.
  const seen = new Set<string>();
  return take(model, { 'joinery-out': frame, glass: 'glass', 'handle-steel': 'chrome' }, ({ mat, p }) => {
    const at = `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
    if (mat !== 'glass') return true;
    return !seen.has(at) && !!seen.add(at);
  });
}

/** Height of the head of a window in its own model. */
const UNIT_HEAD = 2.25;

const windowUnit = ({ x0, x1, y0, y1 }: Hole): Kit => place(unit({ kind: 'window', width: x1 - x0, height: y1 - y0 }, 'structure'), [(x0 + x1) / 2, HEAD - UNIT_HEAD, 0]);

/** Surround of an opening on the face of the wall, the stone under a window, its shutters. */
function dressing({ x0, x1, y0, y1 }: Hole, shutters: boolean, foot = false): Part[] {
  const [x, w] = [(x0 + x1) / 2, x1 - x0];
  // Its edge hides that of the wall.
  const [band, over] = [0.1, 0.004];
  const low = foot ? BASE : y0;
  const rows: Row[] = [
    ['decor-trim', 0, y1 - over, 0.012, w + 2 * band, band, 0.034],
    ...both((side): Row[] => [['decor-trim', side * (w / 2 + band / 2 - over), low, 0.012, band, y1 - over - low, 0.034]]),
  ];
  if (!foot) {
    rows.push(['coping', 0, y0 - SILL, 0.0, w + 2 * band + 0.06, SILL, 0.22]);
    rows.push(['decor-trim', 0, y0 - SILL, -HOUSE.wall + 0.04, w, SILL, 0.18]);
  }
  if (shutters) {
    const leaf = w / 2 - 0.02;
    const h = y1 - y0 + 0.1;
    rows.push(...both((side): Row[] => {
      const at = side * (w / 2 + band + leaf / 2 + 0.03);
      return [
        ['decor-shutter', at, y0, 0.032, leaf, h, 0.035],
        ...[0.12, 0.76].map((share): Row => ['decor-shutter', at, y0 + h * share, 0.058, leaf - 0.04, 0.09, 0.022]),
        // Hinges on the side of the window.
        ...[0.15, 0.79].map((share): Row => ['structure', at - side * (leaf / 2 - 0.09), y0 + h * share, 0.072, 0.18, 0.03, 0.012]),
      ];
    }));
  }
  return lay(rows, [x, 0, 0]);
}

/** Threshold of a door that goes down to the floor, `proud` of the wall outside. */
const threshold = ({ x0, x1 }: Hole, proud = 0.05): Part => boxFrom('coping', [x0 + 0.002, BASE, -HOUSE.wall + 0.005], [x1 - x0 - 0.004, FLOOR + 0.004 - BASE, HOUSE.wall - 0.005 + proud]);

function joinery(): Kit {
  const door = unit({ kind: 'entrance-door', width: FRONT_DOOR.x1 - FRONT_DOOR.x0, height: FRONT_DOOR.y1 - FLOOR - 0.008 }, 'front');
  const bay = unit({ kind: 'bay', width: BAY.x1 - BAY.x0, height: BAY.y1 - FLOOR - 0.008, opening: 'sliding' }, 'structure');
  const front = together(
    ...FRONT_WINDOWS.map((hole) => together(windowUnit(hole), kit(dressing(hole, true)))),
    place(door, [(FRONT_DOOR.x0 + FRONT_DOOR.x1) / 2, FLOOR + 0.004, 0]),
    place(bay, [(BAY.x0 + BAY.x1) / 2, FLOOR + 0.004, 0]),
    kit([FRONT_DOOR, BAY].flatMap((hole) => [threshold(hole), ...dressing(hole, false, true)])),
    // Lamp beside the door.
    kit(lay([['structure', FRONT_DOOR.x1 + 0.3, 1.8, 0.06, 0.11, 0.22, 0.12], ['led', FRONT_DOOR.x1 + 0.3, 1.775, 0.06, 0.08, 0.03, 0.09]])),
  );
  // The windows of the back look the other way.
  const mirrored = BACK_WINDOWS.map(({ x0, x1, ...hole }): Hole => ({ ...hole, x0: -x1, x1: -x0 }));
  const back = together(...mirrored.map((hole) => together(windowUnit(hole), kit(dressing(hole, false)))));
  // The living room is closed before there is a veranda.
  const passage: Hole = { x0: -VERANDA_DOOR.x1, x1: -VERANDA_DOOR.x0, y0: FLOOR, y1: VERANDA_DOOR.y1 };
  const patio = unit({ kind: 'bay', width: passage.x1 - passage.x0, height: passage.y1 - FLOOR - 0.008, opening: 'sliding' }, 'structure');
  const side = together(place(patio, [(passage.x0 + passage.x1) / 2, FLOOR + 0.004, 0]), kit([...dressing(passage, false, true), threshold(passage, 0.03)]));
  return together(place(front, [0, 0, HOUSE.z1]), place(back, [0, 0, HOUSE.z0], Math.PI), place(side, [HOUSE.x1, 0, 0], HALF_PI));
}

/* ---------------------------------------------------------------- rooms */

function kitchen(): Kit {
  const params = resolveKitchen({ family: 'interior', preset: 'kitchen', layout: 'island', wallA: 3.6, columns: 2, wallUnits: 'partial', frontColor: '#2f4f41', worktop: 'wood', appliances: 'comfort' });
  const names = {
    front: 'front',
    carcass: 'front',
    worktop: 'decor-wood',
    'bar-handle': 'chrome',
    'sink-steel': 'chrome',
    'sink-basin': 'gutter',
    'black-glass': 'car-glass',
    'hob-ring': 'gutter',
    'appliance-white': 'unit',
    'stool-metal': 'structure',
    'stool-seat': 'decor-wood',
    'plant-pot': 'coping',
    'plant-leaf': 'decor-shrub',
  };
  const units = take(buildKitchen(params), names);
  // Splashback, lower under the window.
  const back = lay([['decor-wood', 0.6, 0.9, 0.006, 1.2, 0.09, 0.012], ['decor-wood', 1.8, 0.9, 0.006, 1.2, 0.53, 0.012]]);
  return place(kit([...units.parts, ...back], units.polys), KITCHEN);
}

/** Tiles on a wall of `width` by `height`, in the plane z = 0, around a hole: their panels and joints. */
function tiling(width: number, height: number, holes: readonly Hole[]): Part[] {
  const [skin, line] = [0.012, 0.005];
  const parts = wallWithHoles('unit', 0, width, 0, height, -skin, skin, holes);
  const cut = (at: number, along: 'x' | 'y', length: number): Array<readonly [number, number]> => {
    const hole = holes.find((h) => (along === 'x' ? at > h.x0 && at < h.x1 : at > h.y0 && at < h.y1));
    if (!hole) return [[0, length]];
    return along === 'x' ? [[0, hole.y0], [hole.y1, length]] : [[0, hole.x0], [hole.x1, length]];
  };
  for (let x = 0.3; x < width - 0.05; x += 0.3) for (const [a, b] of cut(x, 'x', height)) parts.push(box('joint', [x, (a + b) / 2, 0.0005], [line, b - a, 0.003]));
  for (let y = 0.6; y < height - 0.05; y += 0.6) for (const [a, b] of cut(y, 'y', width)) parts.push(box('joint', [(a + b) / 2, y, 0.001], [b - a, line, 0.003]));
  return parts;
}

function bathroom(): Kit {
  const params = resolveBathroom({ family: 'interior', preset: 'bathroom', area: 6.6, bathing: 'walk-in', doubleBasin: true, wc: 'wall-hung', walls: 'tiles' });
  const names = {
    'floor-joint': 'joint',
    'bath-wall': 'unit',
    'shower-floor': 'pool-wall',
    'shower-glass': 'glass',
    chrome: 'chrome',
    vanity: 'decor-wood',
    'wall-cut': 'joint',
    ceramic: 'ceramic',
    'tub-inner': 'gutter',
    mirror: 'mirror',
    'bath-mat': 'decor-cushion',
  };
  // Of its walls, only the casing of the toilet; of their cuts, only the line between two drawers.
  const model = studioModel(buildBathroom(params), params);
  const fittings = take(model, names, ({ mat, p }) => (mat === 'bath-wall' ? p[0] > 2.8 && p[0] < 3 : mat !== 'wall-cut' || (p[1] < 0.6 && p[0] < 2.9)));
  const [width, depth, height] = [SPLIT.x0 - BATHROOM[0], SPLIT.z0 - BATHROOM[2], 2.3];
  const hole = BACK_WINDOWS[1];
  const local = { x0: hole.x0 - BATHROOM[0], x1: hole.x1 - BATHROOM[0], y0: hole.y0 - SILL - FLOOR, y1: hole.y1 - FLOOR };
  const back = tiling(width, height, [local]);
  const left = placeLeft(tiling(depth, height, []));
  return place(together(fittings, kit([...back, ...left])), BATHROOM);
}

/** A wall drawn from the left to the right, seen from the room, on its left side. */
const placeLeft = (parts: readonly Part[]): Part[] => place(kit(parts.map((part) => ({ ...part, p: [-part.p[0], part.p[1], part.p[2]] as Vec3 }))), [0, 0, 0], HALF_PI).parts;

const SOFA: readonly Row[] = [
  ['decor-cushion', 0, 0.05, 0, 2, 0.35, 0.9],
  ['decor-cushion', 0, 0.4, -0.35, 2, 0.35, 0.2],
  ...both((side) => [['decor-cushion', side * 1.08, 0.05, 0, 0.16, 0.52, 0.9], ['decor-cloth', side * 0.48, 0.4, 0.08, 0.92, 0.1, 0.66]]),
];
const BED: readonly Row[] = [
  ['decor-wood', 0, 0.05, 0, 1.64, 0.25, 2.05],
  ['decor-wood', 0, 0.05, -1.055, 1.7, 0.85, 0.06],
  ['decor-cloth', 0, 0.3, 0, 1.6, 0.2, 2],
  ['decor-cushion', 0, 0.36, 0.41, 1.68, 0.17, 1.2],
  ...both((side) => [['decor-trim', side * 0.4, 0.5, -0.72, 0.62, 0.1, 0.4]]),
];
const ARMCHAIR: readonly Row[] = [
  ['decor-cloth', 0, 0.1, 0, 0.72, 0.3, 0.74],
  ['decor-cloth', 0, 0.4, -0.29, 0.72, 0.38, 0.16],
  ...both((side) => [['decor-cloth', side * 0.41, 0.1, 0, 0.12, 0.46, 0.74], ['decor-wood', side * 0.3, 0, 0.28, 0.05, 0.1, 0.05], ['decor-wood', side * 0.3, 0, -0.28, 0.05, 0.1, 0.05]]),
];
/** Low cupboard with a few things on it. */
const SIDEBOARD: readonly Row[] = [
  ['decor-wood', 0, 0.12, 0, 1.9, 0.56, 0.42],
  ...[-0.625, 0, 0.625].map((x): Row => ['floor', x, 0.15, 0.215, 0.6, 0.5, 0.012]),
  ...both((side) => [['structure', side * 0.82, 0, 0.14, 0.04, 0.12, 0.04], ['structure', side * 0.82, 0, -0.14, 0.04, 0.12, 0.04]]),
  ['coping', -0.6, 0.68, 0, 0.16, 0.26, 0.16],
  ['front', 0.42, 0.68, -0.02, 0.26, 0.05, 0.19],
  ['decor-cushion', 0.43, 0.73, -0.02, 0.22, 0.04, 0.17],
];
const bedside = (x: number): Row[] => [['decor-wood', x, 0, -0.86, 0.42, 0.42, 0.36], ['led', x, 0.44, -0.86, 0.18, 0.24, 0.18]];

/** Living room and bedroom. */
function furniture(): Kit {
  const parts = [
    ...lay([...BED, ...bedside(-1.12), ...bedside(1.12)], [-0.85, FLOOR, SPLIT.z1 + 1.1]),
    ...lay([['decor-cloth', 0, 0, 0.25, 2.5, 0.015, 1.7]], [-0.85, FLOOR, SPLIT.z1 + 1.6]),
    // Sofa on its rug in front of a low table, a lamp and a plant beside it.
    ...lay([['decor-cloth', 0, 0, 0.95, 3, 0.015, 2.3], ['decor-wood', 0, 0.3, 1.25, 1.2, 0.05, 0.62], ['decor-wood', 0, 0.015, 1.25, 1, 0.285, 0.42]], [5.9, FLOOR, -4.4]),
    ...lay(SOFA, [5.9, FLOOR, -4.4]),
    ...lay([['structure', 0, 0, 0, 0.3, 0.03, 0.3], ['structure', 0, 0.03, 0, 0.03, 1.35, 0.03], ['led', 0, 1.38, 0, 0.34, 0.26, 0.34]], [7.4, FLOOR, -4.7]),
    ...lay(ARMCHAIR, [4.25, FLOOR, -2.95], HALF_PI - 0.25),
    ...lay(SIDEBOARD, [6.2, FLOOR, INSIDE.z0 + 0.24]),
    ...lay([['coping', 0, 0, 0, 0.36, 0.38, 0.36]], [7.6, FLOOR, -7.45]),
    { shape: 'sphere' as const, mat: 'decor-shrub', p: [7.6, FLOOR + 0.8, -7.45] as Vec3, s: [0.72, 1, 0.72] as Vec3 },
  ];
  return kit(parts);
}

/* ------------------------------------------------------------- equipment */

/** Outdoor unit against the right wall, its foot at y = 0, blowing to the right: box, fans, grille line. */
function outdoorUnit(width: number, height: number, depth: number, fans: readonly number[]): Part[] {
  const size = Math.min(0.56, width - 0.36, (height / fans.length) * 0.86);
  return [
    box('unit', [depth / 2, height / 2, 0], [depth, height, width]),
    ...fans.flatMap((y) => [
      cylinder('structure', [depth + 0.008, y, 0.13], [size, 0.016, size], [0, 0, HALF_PI]),
      cylinder('unit', [depth + 0.014, y, 0.13], [size * 0.28, 0.02, size * 0.28], [0, 0, HALF_PI]),
      ...[-1, 1].map((turn) => box('unit', [depth + 0.018, y, 0.13], [0.008, 0.014, size * 0.96], [(turn * Math.PI) / 4, 0, 0])),
    ]),
    // Side panel over the connections.
    box('gutter', [depth + 0.003, height / 2, -width / 2 + 0.13], [0.006, height - 0.12, 0.012]),
  ];
}

function heatPump(): Kit {
  const [x, z] = [HOUSE.x1, -2.58];
  const pad = [
    boxFrom('coping', [x + 0.1, GROUND - 0.04, z - 0.68], [0.8, 0.13, 1.36]),
    ...[-0.4, 0.4].map((side) => boxFrom('structure', [x + 0.27, GROUND + 0.09, z + side - 0.04], [0.46, 0.08, 0.08])),
  ];
  const lines = [0.32, 0.42].map((y) => segmentCylinder('gutter', [x + 0.002, y, z - 0.3], [x + 0.29, y, z - 0.3], 0.05));
  return kit([...pad, ...place(kit(outdoorUnit(1.05, 1.32, 0.4, [0.36, 0.96])), [x + 0.3, GROUND + 0.17, z]).parts, ...lines]);
}

function airConditioning(): Kit {
  const [x, y, z] = [HOUSE.x1, 1.66, -0.8];
  const outside = [
    ...place(kit(outdoorUnit(0.86, 0.62, 0.32, [0.31])), [x + 0.12, y, z]).parts,
    // Brackets, and the lines in their trunking up to the indoor unit.
    ...[-0.3, 0.3].flatMap((side) => [boxFrom('structure', [x + 0.002, y - 0.05, z + side - 0.02], [0.48, 0.045, 0.04]), boxFrom('structure', [x + 0.002, y - 0.3, z + side - 0.02], [0.04, 0.25, 0.04])]),
    boxFrom('unit', [x + 0.002, y + 0.12, z - 0.56], [0.07, 0.6, 0.08]),
    boxFrom('unit', [x + 0.074, y + 0.12, z - 0.56], [0.05, 0.08, 0.14]),
  ];
  // Indoor unit of the living room, on the back wall, and its trunking.
  const wallZ = INSIDE.z0;
  const inside = lay([
    ['unit', 6.2, 2.12, wallZ + 0.115, 0.92, 0.29, 0.22],
    ['gutter', 6.2, 2.15, wallZ + 0.229, 0.84, 0.03, 0.008],
    ['unit', (6.67 + INSIDE.x1) / 2, 2.24, wallZ + 0.035, INSIDE.x1 - 6.67, 0.07, 0.06],
  ]);
  return kit([...outside, ...inside]);
}

/** Everything that is under the roof, on it, or against the walls. */
export function house(): Kit {
  return together(
    tagged('sol', floors()),
    tagged('murs', together(walls(), downpipes())),
    tagged('toiture', roof()),
    tagged('photovoltaique', panels()),
    tagged('menuiseries', joinery()),
    tagged('cuisine', kitchen()),
    tagged('salle-de-bain', bathroom()),
    tagged('interieur', furniture()),
    tagged('pompe-a-chaleur', heatPump()),
    tagged('climatisation', airConditioning()),
  );
}
