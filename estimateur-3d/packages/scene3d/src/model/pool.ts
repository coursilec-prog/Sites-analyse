import type { ResolvedPool } from '../params';
import { DEFAULT_COLORS } from '../params';
import type { PoolDeckMaterial, PoolFinish } from '../types';
import type { Basin, Pt } from '../layout/pool';
import {
  POOL,
  barCover,
  basinLayout,
  depthAt,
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
} from '../layout/pool';
import { archPoints, backWallZ, copingJoints, deckLayout, poolLights, postsAlong, skimmers, spaSeats } from '../layout/pool-detail';
import { GROUND_DROP, HOUSE_DEPTH, SITE_COLORS, facade, pick, structureMaterial } from './common';
import type { MaterialSpec, Part, PolyPart, SceneModel, Vec3 } from './parts';
import { box, boxFrom, cylinder } from './parts';

/** Indicative colours of the inner finish (walls, floor) and of the water seen over it. */
const FINISHES: Record<PoolFinish, { wall: string; floor: string; water: string; deep: string }> = {
  white: { wall: '#e8eff1', floor: '#dde8ec', water: '#45bcd4', deep: '#1f8fb0' },
  'liner-blue': { wall: '#62b0da', floor: '#56a4d0', water: '#2e93cc', deep: '#1a6aa6' },
  'liner-sand': { wall: '#ddd3b3', floor: '#d2c7a4', water: '#3fb6ad', deep: '#1f8a86' },
  'liner-grey': { wall: '#a5aeb2', floor: '#98a2a7', water: '#3f8c9e', deep: '#25647a' },
  'liner-black': { wall: '#353c40', floor: '#2c3236', water: '#2a5866', deep: '#163640' },
  membrane: { wall: '#74b6dc', floor: '#68aad2', water: '#3298cc', deep: '#1b6ea6' },
  tiles: { wall: '#3f8fc6', floor: '#3a86bd', water: '#2a88c4', deep: '#16609a' },
};

const DECKS: Record<PoolDeckMaterial, { tones: readonly [string, string, string]; joint: string; roughness: number }> = {
  concrete: { tones: ['#cdc1ab', '#cdc1ab', '#cdc1ab'], joint: '#9c907c', roughness: 0.95 },
  composite: { tones: ['#6e655c', '#645b53', '#787068'], joint: '#26221f', roughness: 0.75 },
  stone: { tones: ['#dccfb3', '#d1c2a3', '#e5dac3'], joint: '#a59a87', roughness: 0.9 },
};

/** The lawn is one slab with an opening for the pool; its far edges disappear in the fog. */
const LAWN_HALF = 400;
const HALF_PI = Math.PI / 2;

const flat = (color: string, roughness = 1): MaterialSpec => ({ kind: 'solid', color, roughness, receiveShadow: true });
const solid = (color: string, roughness: number): MaterialSpec => ({
  kind: 'solid',
  color,
  roughness,
  castShadow: true,
  receiveShadow: true,
});

/** Horizontal slab whose outline (plan x, z) is extruded downwards from `top`. */
function slab(key: string, mat: string, outline: readonly Pt[], top: number, thickness: number, holes?: Pt[][]): PolyPart {
  const poly: PolyPart = { key: `${key}:${thickness.toFixed(3)}`, mat, outline, thickness, p: [0, top, 0], r: [HALF_PI, 0, 0] };
  return holes ? { ...poly, holes } : poly;
}

/** Facade with a French window at x = 0 opening at floor level, and a doorstep in front of it. */
function house(half: number, gy: number): Part[] {
  const parts: Part[] = [];
  const doorWidth = 2.4;
  for (const part of facade({ x0: -half, x1: half, height: 2.75, opening: { x: 0, width: doorWidth, height: 2.15 } })) {
    if (part.mat !== 'plinth') {
      parts.push(part);
      continue;
    }
    // The plinth stops at the French window.
    const [, y, z] = part.p;
    const [, h, d] = part.s;
    const side = half + 0.001 - doorWidth / 2;
    parts.push(box('plinth', [-half - 0.001 + side / 2, y, z], [side, h, d]));
    parts.push(box('plinth', [half + 0.001 - side / 2, y, z], [side, h, d]));
  }
  parts.push(boxFrom('doorstep', [-1.7, gy, 0.012], [3.4, -gy, 1.1]));
  return parts;
}

/** Thin boxes along each straight segment of a polyline in the (z, y) plane, at x from x0 to x1. */
function archSegments(mat: string, points: readonly Pt[], x0: number, x1: number, thickness: number): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    const dz = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dz, dy);
    parts.push(
      box(mat, [(x0 + x1) / 2, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2], [x1 - x0, thickness, length + 0.01], [Math.atan2(-dy, dz), 0, 0]),
    );
  }
  return parts;
}

function basinParts(p: ResolvedPool, b: Basin, gy: number, parts: Part[], polys: PolyPart[]): { low: number; top: number } {
  const sig = p.spa ? `spa:${p.spa.seats}` : `${p.shape}:${p.length}:${p.width}:${p.deck}:${p.safety === 'fence'}`;
  const outer = surround(b);
  const deckTop = gy + b.levels.deck;
  const copingTop = gy + b.levels.coping;
  const water = gy + b.levels.water;
  const floorAt = (x: number): number => water - depthAt(b, x);
  const deepest = water - Math.max(b.depthStart, b.depthEnd);
  const low = deepest - 0.5;
  let top = copingTop;

  /* Lawn around, deck and coping, walls of the basin. */
  const lawnSquare: Pt[] = [[-LAWN_HALF, -LAWN_HALF], [LAWN_HALF, -LAWN_HALF], [LAWN_HALF, LAWN_HALF], [-LAWN_HALF, LAWN_HALF]];
  polys.push(slab(`lawn:${sig}`, 'lawn', lawnSquare, gy, gy - low, [outer]));
  const { pieces, joints } = deckLayout(p, b);
  if (b.deck) {
    const material = p.spa ? 'composite' : p.deckMaterial;
    polys.push(slab(`deck:${sig}`, material === 'concrete' ? 'deck-concrete' : 'deck-base', b.deck, pieces.length ? deckTop - 0.004 : deckTop, 0.1, [b.coping]));
    for (const piece of pieces) {
      parts.push(box(`deck-${piece.tone}`, [(piece.x0 + piece.x1) / 2, deckTop - 0.005, piece.z], [piece.x1 - piece.x0, 0.01, piece.depth]));
    }
    const w = material === 'composite' ? 0.006 : 0.012;
    for (const j of joints) {
      const alongX = j.z0 === j.z1;
      const size: Vec3 = alongX ? [j.x1 - j.x0, 0.002, w] : [w, 0.002, j.z1 - j.z0];
      if (size[0] > 0.01 || size[2] > 0.01) parts.push(box('deck-joint', [(j.x0 + j.x1) / 2, deckTop + 0.0005, (j.z0 + j.z1) / 2], size));
    }
  }
  polys.push(slab(`coping:${sig}`, 'coping', b.coping, copingTop, 0.06, [b.water]));
  for (const joint of copingJoints(b)) {
    parts.push(box('coping-joint', [joint.x, copingTop + 0.0005, joint.z], [0.006, 0.002, POOL.coping], [0, Math.atan2(joint.nx, joint.nz), 0]));
  }
  const wallTop = copingTop - 0.06;
  polys.push(slab(`walls:${sig}:${p.bottom}`, 'pool-wall', b.coping, wallTop, wallTop - (deepest - 0.15), [b.water]));

  /* Floor, flat or sloping along x, wider than the basin: the walls hide the rest. */
  const width = 2 * b.hx + 0.6;
  const tilt = Math.atan2(b.depthStart - b.depthEnd, 2 * b.hx);
  const mid = water - (b.depthStart + b.depthEnd) / 2;
  parts.push(box('pool-floor', [b.cx, mid - 0.05, b.cz], [width / Math.cos(tilt), 0.1, 2 * b.hz + 0.6], tilt ? [0, 0, tilt] : undefined));

  /* Water: a glossy surface with ripples, and a tinted layer deeper down. */
  polys.push(slab(`water:${sig}`, 'water', b.water, water, 0.002));
  polys.push(slab(`water-deep:${sig}`, 'water-deep', b.water, water - 0.42 * Math.min(b.depthStart, b.depthEnd), 0.002));

  /* Steps. */
  for (const step of straightSteps(p, b)) {
    const bottom = deepest - 0.1;
    parts.push(boxFrom('pool-wall', [step.x0, bottom, step.z0], [step.x1 - step.x0, step.top - bottom, step.z1 - step.z0]));
    parts.push(boxFrom('pool-line', [step.x0, step.top, step.z0], [0.05, 0.004, step.z1 - step.z0]));
  }
  romanSteps(p, b).forEach((step, k) => {
    const bottom = deepest - 0.1;
    polys.push(slab(`roman${k}:${sig}:${p.bottom}`, 'pool-wall', halfRing(step), step.top, step.top - bottom));
  });

  /* Filtration and lights on the back wall, robot on the floor. */
  for (const [x, z] of skimmers(p, b)) parts.push(box('skimmer', [x, water - 0.01, z + 0.006], [0.24, 0.14, 0.012]));
  for (const [x, z] of poolLights(p, b)) parts.push(cylinder('pool-light', [x, water - 0.42, z + 0.012], [0.2, 0.02, 0.2], [HALF_PI, 0, 0]));
  if (p.robot && !p.spa) {
    const x = b.cx - 0.24 * b.hx;
    const z = b.cz + 0.25 * b.hz;
    parts.push(box('robot', [x, floorAt(x) + 0.11, z], [0.42, 0.2, 0.38], [0, 0.5, 0]));
    parts.push(box('robot-trim', [x, floorAt(x) + 0.215, z], [0.3, 0.03, 0.08], [0, 0.5, 0]));
  }

  /* Spa sunk in its deck: a bench all around, headrests on the rim. */
  if (p.spa) {
    const bench = water - 0.45;
    const reach = 0.42;
    const { hx, hz, cx, cz } = b;
    const bottom = deepest - 0.1;
    parts.push(boxFrom('pool-wall', [cx - hx, bottom, cz - hz], [2 * hx, bench - bottom, reach]));
    parts.push(boxFrom('pool-wall', [cx - hx, bottom, cz + hz - reach], [2 * hx, bench - bottom, reach]));
    parts.push(boxFrom('pool-wall', [cx - hx, bottom, cz - hz], [reach, bench - bottom, 2 * hz]));
    parts.push(boxFrom('pool-wall', [cx + hx - reach, bottom, cz - hz], [reach, bench - bottom, 2 * hz]));
    for (const seat of spaSeats(p.spa.seats, cx, cz, hx)) {
      const size: Vec3 = seat.alongX ? [0.34, 0.08, 0.12] : [0.12, 0.08, 0.34];
      parts.push(box('spa-pillow', [seat.x - seat.inward[0] * 0.04, copingTop + 0.04, seat.z - seat.inward[1] * 0.04], size));
    }
  }

  /* Safety device. */
  if (p.safety === 'alarm' && !p.spa) {
    const x = b.cx - b.hx / 2;
    const zWall = backWallZ(b, x);
    parts.push(box('alarm', [x, copingTop + 0.06, zWall - POOL.coping / 2], [0.3, 0.12, 0.16]));
    parts.push(box('alarm-led', [x + 0.08, copingTop + 0.123, zWall - POOL.coping / 2], [0.03, 0.008, 0.03]));
    top = Math.max(top, copingTop + 0.12);
  }
  const cover = slattedCover(p, b);
  if (cover) {
    const { bay } = cover;
    for (const slat of cover.grating) parts.push(boxFrom('cover-grating', [slat.x - 0.022, water + 0.015, slat.z0], [0.044, 0.025, slat.z1 - slat.z0]));
    // Roller of slats in its bay, under the grating, behind a partition wall.
    const span = cover.grating[0];
    if (span) {
      parts.push(cylinder('cover-slat', [(bay.x0 + bay.x1) / 2, water - 0.3, (span.z0 + span.z1) / 2], [0.36, span.z1 - span.z0 - 0.05, 0.36], [HALF_PI, 0, 0]));
      parts.push(boxFrom('pool-wall', [bay.x1 - 0.06, deepest - 0.1, span.z0], [0.06, water - 0.02 - (deepest - 0.1), span.z1 - span.z0]));
    }
    // Slats side by side, in two shades so that they read without thin gaps (which shimmer at a distance).
    cover.slats.forEach((slat, i) => {
      parts.push(boxFrom(i % 2 ? 'cover-slat-2' : 'cover-slat', [slat.x - 0.035, water - 0.004, slat.z0], [0.07, 0.016, slat.z1 - slat.z0]));
    });
  }
  const bars = barCover(p, b);
  if (bars) {
    const y = copingTop + 0.012;
    parts.push(boxFrom('cover-tarp', [bars.x0, y, bars.z0], [bars.x1 - bars.x0, 0.006, bars.z1 - bars.z0]));
    for (const x of bars.bars) {
      parts.push(cylinder('cover-bar', [x, y + 0.03, (bars.z0 + bars.z1) / 2], [0.05, bars.z1 - bars.z0 + 0.24, 0.05], [HALF_PI, 0, 0]));
    }
    parts.push(cylinder('cover-tarp', [bars.x1, y + 0.1, (bars.z0 + bars.z1) / 2], [0.2, bars.z1 - bars.z0, 0.2], [HALF_PI, 0, 0]));
    top = Math.max(top, y + 0.2);
  }
  const modules = enclosureModules(p, b);
  if (modules.length) {
    const base = (b.deck ? deckTop : gy) + 0.05;
    const widest = Math.max(...modules.map((m) => m.half));
    const x0 = Math.min(...modules.map((m) => m.x0));
    const x1 = Math.max(...modules.map((m) => m.x1));
    for (const module of modules) {
      const points = archPoints(module, b.cz, base);
      parts.push(...archSegments('enclosure-panel', points, module.x0 + 0.02, module.x1 - 0.02, 0.012));
      parts.push(...archSegments('enclosure-frame', points, module.x0, module.x0 + 0.05, 0.05));
      parts.push(...archSegments('enclosure-frame', points, module.x1 - 0.05, module.x1, 0.05));
      top = Math.max(top, base + module.height);
    }
    for (const side of [-1, 1]) parts.push(boxFrom('enclosure-frame', [x0, base - 0.05, b.cz + side * widest - 0.04], [x1 - x0, 0.05, 0.08]));
    // Closed gable ends: half-ellipse panels across the first and the last module.
    for (const [module, x] of [[modules[0], x0], [modules[modules.length - 1], x1 - 0.01]] as const) {
      if (!module) continue;
      const outline = archPoints(module, 0, 0).map(([z, y]): Pt => [-z, y]);
      polys.push({
        key: `gable:${module.half.toFixed(3)}:${module.height.toFixed(3)}`,
        mat: 'enclosure-panel',
        outline,
        thickness: 0.01,
        p: [x, base, b.cz],
        r: [0, HALF_PI, 0],
      });
    }
  }
  const fence = poolFence(p, b);
  if (fence) {
    const H = POOL.fenceHeight;
    const runs: Array<[Pt, Pt]> = [
      [[fence.x0, fence.z0], [fence.gate[0], fence.z0]],
      [[fence.gate[1], fence.z0], [fence.x1, fence.z0]],
      [[fence.x1, fence.z0], [fence.x1, fence.z1]],
      [[fence.x0, fence.z1], [fence.x1, fence.z1]],
      [[fence.x0, fence.z0], [fence.x0, fence.z1]],
    ];
    const planted = new Set<string>();
    for (const [a, c] of runs) {
      const alongX = a[1] === c[1];
      const posts = postsAlong(alongX ? a[0] : a[1], alongX ? c[0] : c[1], 1.5);
      posts.forEach((t, i) => {
        const [x, z] = alongX ? [t, a[1]] : [a[0], t];
        const key = `${x.toFixed(3)},${z.toFixed(3)}`;
        if (!planted.has(key)) parts.push(boxFrom('fence-post', [x - 0.03, gy, z - 0.03], [0.06, H, 0.06]));
        planted.add(key);
        const next = posts[i + 1];
        if (next === undefined) return;
        const m = (t + next) / 2;
        const l = Math.abs(next - t) - 0.08;
        parts.push(box('fence-glass', alongX ? [m, gy + 0.62, z] : [x, gy + 0.62, m], alongX ? [l, 1.04, 0.012] : [0.012, 1.04, l]));
      });
    }
    // Gate: a framed glass leaf with its latch, on the house side.
    const [g0, g1] = fence.gate;
    const z = fence.z0;
    parts.push(boxFrom('fence-post', [g0 + 0.04, gy + 0.08, z - 0.02], [g1 - g0 - 0.08, 0.04, 0.04]));
    parts.push(boxFrom('fence-post', [g0 + 0.04, gy + H - 0.06, z - 0.02], [g1 - g0 - 0.08, 0.04, 0.04]));
    parts.push(boxFrom('fence-post', [g0 + 0.04, gy + 0.08, z - 0.02], [0.04, H - 0.1, 0.04]));
    parts.push(boxFrom('fence-post', [g1 - 0.08, gy + 0.08, z - 0.02], [0.04, H - 0.1, 0.04]));
    parts.push(box('fence-glass', [(g0 + g1) / 2, gy + H / 2 + 0.03, z], [g1 - g0 - 0.16, H - 0.2, 0.012]));
    parts.push(box('fence-latch', [g1 - 0.13, gy + H - 0.12, z + 0.03], [0.05, 0.1, 0.03]));
    top = Math.max(top, gy + H);
  }

  /* Plant room beside the pool, heat pump in front of it. */
  const room = plantRoom(p, b);
  if (room) {
    const [w, d, h] = POOL.plantRoom;
    parts.push(boxFrom('plant-room', [room.x - w / 2, gy, room.z - d / 2], [w, h, d]));
    parts.push(boxFrom('plant-lid', [room.x - w / 2 - 0.03, gy + h, room.z - d / 2 - 0.03], [w + 0.06, 0.05, d + 0.06]));
    for (const y of [0.22, 0.44, 0.66]) parts.push(boxFrom('plant-groove', [room.x - w / 2, gy + y, room.z + d / 2], [w, 0.012, 0.004]));
    parts.push(boxFrom('plant-vent', [room.x + w / 2 - 0.34, gy + 0.5, room.z + d / 2], [0.24, 0.14, 0.006]));
    if (room.pump) {
      const [pw, pd, ph] = POOL.heatPump;
      parts.push(boxFrom('heat-pump', [room.pump.x - pw / 2, gy + 0.08, room.pump.z - pd / 2], [pw, ph, pd]));
      parts.push(boxFrom('plant-groove', [room.pump.x - pw / 2 + 0.05, gy, room.pump.z - pd / 2 + 0.05], [pw - 0.1, 0.08, pd - 0.1]));
      parts.push(cylinder('heat-pump-fan', [room.pump.x - 0.1, gy + 0.08 + ph / 2, room.pump.z + pd / 2 + 0.004], [0.5, 0.008, 0.5], [HALF_PI, 0, 0]));
    }
    top = Math.max(top, gy + h + 0.05);
  }
  return { low, top };
}

/** Freestanding spa: a tub on a concrete slab, its shell open at the top. */
function spaParts(seats: number, spa: NonNullable<ReturnType<typeof freestandingSpa>>, gy: number, parts: Part[], polys: PolyPart[]): number {
  const { cx, cz, side } = spa;
  const y0 = gy + 0.12;
  const y1 = y0 + POOL.spaHeight;
  const s = side / 2;
  const skin = 0.05;
  const rim = 0.22;
  parts.push(boxFrom('spa-slab', [cx - spa.slab / 2, gy, cz - spa.slab / 2], [spa.slab, 0.12, spa.slab]));
  // Cabinet panels outside, acrylic shell inside and on the rim.
  for (const [x, z, w, d] of [
    [cx - s, cz - s, side, skin],
    [cx - s, cz + s - skin, side, skin],
    [cx - s, cz - s + skin, skin, side - 2 * skin],
    [cx + s - skin, cz - s + skin, skin, side - 2 * skin],
  ] as const) {
    parts.push(boxFrom('spa-skirt', [x, y0, z], [w, POOL.spaHeight - 0.04, d]));
  }
  const inner = s - rim;
  for (const [x, z, w, d] of [
    [cx - s + skin, cz - s + skin, side - 2 * skin, rim - skin],
    [cx - s + skin, cz + inner, side - 2 * skin, rim - skin],
    [cx - s + skin, cz - inner, rim - skin, 2 * inner],
    [cx + inner, cz - inner, rim - skin, 2 * inner],
  ] as const) {
    parts.push(boxFrom('spa-shell', [x, y0, z], [w, POOL.spaHeight - 0.04, d]));
  }
  parts.push(boxFrom('spa-shell', [cx - s, y1 - 0.04, cz - s], [side, 0.04, rim]));
  parts.push(boxFrom('spa-shell', [cx - s, y1 - 0.04, cz + inner], [side, 0.04, rim]));
  parts.push(boxFrom('spa-shell', [cx - s, y1 - 0.04, cz - inner], [rim, 0.04, 2 * inner]));
  parts.push(boxFrom('spa-shell', [cx + inner, y1 - 0.04, cz - inner], [rim, 0.04, 2 * inner]));
  // Floor of the shell and seats around it.
  const floor = y1 - 0.85;
  parts.push(boxFrom('spa-shell', [cx - inner, y0, cz - inner], [2 * inner, floor - y0, 2 * inner]));
  const seat = y1 - 0.5;
  const reach = 0.4;
  parts.push(boxFrom('spa-shell', [cx - inner, floor, cz - inner], [2 * inner, seat - floor, reach]));
  parts.push(boxFrom('spa-shell', [cx - inner, floor, cz + inner - reach], [2 * inner, seat - floor, reach]));
  parts.push(boxFrom('spa-shell', [cx - inner, floor, cz - inner + reach], [reach, seat - floor, 2 * inner - 2 * reach]));
  parts.push(boxFrom('spa-shell', [cx + inner - reach, floor, cz - inner + reach], [reach, seat - floor, 2 * inner - 2 * reach]));
  for (const place of spaSeats(seats, cx, cz, inner)) {
    const size: Vec3 = place.alongX ? [0.34, 0.08, 0.12] : [0.12, 0.08, 0.34];
    parts.push(box('spa-pillow', [place.x - place.inward[0] * 0.03, y1 + 0.02, place.z - place.inward[1] * 0.03], size));
  }
  // Water, and a step to climb in.
  const outline: Pt[] = [[cx - inner, cz - inner], [cx + inner, cz - inner], [cx + inner, cz + inner], [cx - inner, cz + inner]];
  polys.push(slab(`spa-water:${seats}`, 'water', outline, y1 - 0.14, 0.002));
  polys.push(slab(`spa-water-deep:${seats}`, 'water-deep', outline, y1 - 0.5 + 0.03, 0.002));
  parts.push(boxFrom('spa-skirt', [cx - 0.45, y0, cz + s + 0.04], [0.9, 0.22, 0.34]));
  return y1 + 0.06;
}

export function buildPool(p: ResolvedPool): SceneModel {
  const gy = -GROUND_DROP;
  const parts: Part[] = [];
  const polys: PolyPart[] = [];
  const finish = FINISHES[p.spa ? 'white' : p.finish];
  const deckMaterial = DECKS[p.spa ? 'composite' : p.deckMaterial];

  const basin = basinLayout(p);
  const tub = freestandingSpa(p);
  let low = gy;
  let top = gy + 0.9;
  let area: { x0: number; x1: number; z0: number; z1: number } = { x0: -2, x1: 2, z0: POOL.gap, z1: POOL.gap + 3 };
  let houseHalf = 4.5;
  if (basin) {
    const result = basinParts(p, basin, gy, parts, polys);
    low = result.low;
    top = Math.max(top, result.top);
    area = polygonBounds(surround(basin));
    houseHalf = Math.max(-area.x0, area.x1) + 0.5;
    const fence = poolFence(p, basin);
    if (fence) area = { x0: fence.x0, x1: fence.x1, z0: fence.z0, z1: fence.z1 };
    const room = plantRoom(p, basin);
    if (room) area = { ...area, x1: Math.max(area.x1, room.x + POOL.plantRoom[0] / 2) };
  } else if (tub && p.spa) {
    top = spaParts(p.spa.seats, tub, gy, parts, polys);
    area = { x0: tub.cx - tub.slab / 2, x1: tub.cx + tub.slab / 2, z0: tub.cz - tub.slab / 2, z1: tub.cz + tub.slab / 2 + 0.4 };
  }

  const half = Math.min(7.5, Math.max(4.5, houseHalf));
  parts.push(...house(half, gy));

  const materials: Record<string, MaterialSpec> = {
    ...pick(['wall', 'plinth', 'roof-edge', 'window-frame', 'window']),
    doorstep: solid('#cfc8bb', 0.9),
    lawn: flat(SITE_COLORS.lawn),
    'deck-0': { ...solid(deckMaterial.tones[0], deckMaterial.roughness), ...(p.deckMaterial === 'composite' ? { surface: 'wood' as const } : {}) },
    'deck-1': { ...solid(deckMaterial.tones[1], deckMaterial.roughness), ...(p.deckMaterial === 'composite' ? { surface: 'wood' as const } : {}) },
    'deck-2': { ...solid(deckMaterial.tones[2], deckMaterial.roughness), ...(p.deckMaterial === 'composite' ? { surface: 'wood' as const } : {}) },
    'deck-base': flat(deckMaterial.tones[0], deckMaterial.roughness),
    'deck-joint': flat(deckMaterial.joint, 0.95),
    'deck-concrete': { ...flat(deckMaterial.tones[0], 0.95), grain: 'aggregate' },
    coping: solid('#ebe5d8', 0.8),
    'coping-joint': flat('#bdb4a3'),
    'pool-wall': { kind: 'solid', color: finish.wall, roughness: 0.55, castShadow: true, receiveShadow: true },
    'pool-floor': flat(finish.floor, 0.6),
    'pool-line': flat('#1d4e78'),
    water: { kind: 'translucent', color: finish.water, opacity: 0.5, roughness: 0.06, grain: 'ripple' },
    'water-deep': { kind: 'translucent', color: finish.deep, opacity: 0.4, roughness: 0.3 },
    skimmer: flat('#3b4246', 0.6),
    'pool-light': { kind: 'emissive', color: '#e9fbff' },
    robot: solid('#2f3a45', 0.5),
    'robot-trim': solid('#5bc0d8', 0.5),
    alarm: solid('#f4f5f1', 0.4),
    'alarm-led': { kind: 'emissive', color: '#46d36f' },
    'cover-grating': solid('#c8b38e', 0.8),
    'cover-slat': solid('#eef1f2', 0.35),
    'cover-slat-2': solid('#dde3e6', 0.35),
    'cover-tarp': solid('#56715b', 0.85),
    'cover-bar': structureMaterial('#c7ccd0', 'metal'),
    'enclosure-panel': { kind: 'translucent', color: '#dfe9ee', opacity: 0.32 },
    'enclosure-frame': structureMaterial(DEFAULT_COLORS.white, 'metal'),
    'fence-post': structureMaterial(DEFAULT_COLORS.anthracite, 'metal'),
    'fence-glass': { kind: 'translucent', color: '#d7ece9', opacity: 0.25 },
    'fence-latch': structureMaterial('#1c1f22', 'metal'),
    'plant-room': solid('#7d756b', 0.85),
    'plant-lid': solid('#5f5850', 0.85),
    'plant-groove': flat('#4a443e'),
    'plant-vent': flat('#2e3236'),
    'heat-pump': solid('#dfe2e3', 0.5),
    'heat-pump-fan': flat('#3a3f43', 0.6),
    'spa-slab': { ...solid('#c9c2b6', 0.95), grain: 'aggregate' },
    'spa-skirt': solid('#5b5047', 0.8),
    'spa-shell': solid('#eef2f3', 0.35),
    'spa-pillow': solid('#3a3f44', 0.7),
  };

  /* Framing: the pool and its surround, the foot of the facade behind. */
  const focus = {
    min: [area.x0 - 0.2, gy, area.z0 - 0.8] as Vec3,
    max: [area.x1 + 0.2, Math.max(top, gy + 0.9), area.z1 + 0.2] as Vec3,
  };
  const xMax = Math.max(half + 0.3, -area.x0 + 0.3, area.x1 + 0.3);
  return {
    parts,
    polys,
    materials,
    focus,
    bounds: { min: [-xMax, low, -HOUSE_DEPTH - 0.3], max: [xMax, 2.75 + 0.2, area.z1 + 0.5] },
    ground: { color: SITE_COLORS.lawn, y: basin ? low : gy },
    timeOfDay: p.timeOfDay,
    maxAzimuth: 100,
    view: { azimuth: 30, polar: 56 },
    front: { polar: 60 },
  };
}
