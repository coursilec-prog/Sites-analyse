/**
 * `bathroom`: the room cut open at the front like a doll's house (back and left walls full
 * height, right wall cut at 1,1 m), with a door, a window and the fittings of the template:
 * bathtub or shower with its glass, basins and mirror, WC, safety equipment. Tiles and panels
 * are drawn by their joints. A bathtub replaced by a shower stays as a ghost (before / after).
 */
import { BATHROOM, bathroomLayout } from '../layout/bathroom';
import type { Placed } from '../layout/bathroom';
import type { ResolvedBathroom } from '../params';
import { SITE_COLORS, pick } from './common';
import type { Hole } from './interior';
import { wallWithHoles } from './interior';
import type { MaterialSpec, Part, SceneModel } from './parts';
import { box, boxFrom, cylinder, tagged, wedge } from './parts';

const T = 0.1;
const CUT = 1.1;
const DOOR_HEIGHT = 2.05;
const WINDOW_Y: [number, number] = [1.25, 2.0];

const BATH_MATERIALS: Record<string, MaterialSpec> = {
  ceramic: { kind: 'solid', color: '#f7f6f2', roughness: 0.2, castShadow: true, receiveShadow: true },
  'tub-inner': { kind: 'solid', color: '#d3e0e6', roughness: 0.15, receiveShadow: true },
  chrome: { kind: 'solid', color: '#c3c8cd', roughness: 0.22, castShadow: true },
  'grab-bar': { kind: 'solid', color: '#9ea6ae', roughness: 0.35, castShadow: true },
  mirror: { kind: 'solid', color: '#cdd9e0', roughness: 0.05, receiveShadow: true },
  led: { kind: 'emissive', color: '#fff2d6' },
  'shower-glass': { kind: 'glass', color: '#d9ecf2', opacity: 0.22 },
  frosted: { kind: 'translucent', color: '#eef3f5', opacity: 0.75 },
  ghost: { kind: 'translucent', color: '#8fb3cf', opacity: 0.3 },
  'non-slip': { kind: 'solid', color: '#b9b3a8', roughness: 1, receiveShadow: true },
  'wall-cut': { kind: 'solid', color: '#6f6a64', roughness: 0.9 },
  'door-leaf': { kind: 'solid', color: '#f3f1ec', roughness: 0.5, castShadow: true, receiveShadow: true },
  'roof-slope': { kind: 'translucent', color: '#b5a99d', opacity: 0.45 },
  'bath-mat': { kind: 'solid', color: '#9fb4c0', roughness: 1, receiveShadow: true },
  seat: { kind: 'solid', color: '#e4e2dc', roughness: 0.5, castShadow: true },
};

const WALL_FINISH: Record<ResolvedBathroom['walls'], { color: string; roughness: number }> = {
  tiles: { color: '#ebe8e2', roughness: 0.3 },
  panels: { color: '#d8d0c4', roughness: 0.35 },
  paint: { color: '#e9dfd0', roughness: 0.9 },
};
const VANITY: Record<ResolvedBathroom['range'], string> = { essential: '#f1f1f0', comfort: '#c9a57b', premium: '#5d4433' };

/** Local frame of a fitting against its wall: `u` along the wall, `v` into the room. */
interface Frame {
  rect(u0: number, u1: number, v0: number, v1: number): { x0: number; x1: number; z0: number; z1: number };
  point(u: number, v: number): [number, number];
  /** Rotation about Y that turns local +X (along the wall) into world. */
  yaw: number;
}

function frameOf(placed: Placed, width: number): Frame {
  const ox = placed.wall === 'right' ? width : placed.x0;
  const oz = placed.wall === 'back' ? 0 : placed.z0;
  const point = (u: number, v: number): [number, number] => {
    if (placed.wall === 'back') return [ox + u, oz + v];
    if (placed.wall === 'left') return [v, oz + u];
    return [ox - v, oz + u];
  };
  return {
    point,
    rect(u0, u1, v0, v1) {
      const [ax, az] = point(u0, v0);
      const [bx, bz] = point(u1, v1);
      return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
    },
    yaw: placed.wall === 'back' ? 0 : placed.wall === 'left' ? -Math.PI / 2 : Math.PI / 2,
  };
}

const lengthOf = (placed: Placed): number => (placed.wall === 'back' ? placed.x1 - placed.x0 : placed.z1 - placed.z0);
const slab = (mat: string, r: { x0: number; x1: number; z0: number; z1: number }, y0: number, y1: number): Part =>
  boxFrom(mat, [r.x0, y0, r.z0], [r.x1 - r.x0, y1 - y0, r.z1 - r.z0]);

/** A wall in the plane x = `x`, along Z, built as a wall along X then turned. */
function sideWall(mat: string, x: number, z0: number, z1: number, y0: number, y1: number, holes: readonly Hole[]): Part[] {
  return wallWithHoles(mat, z0, z1, y0, y1, 0, T, holes).map((part) => ({ ...part, p: [x - T / 2 + (part.p[2] - T / 2), part.p[1], part.p[0]], s: [part.s[2], part.s[1], part.s[0]] }));
}

/** Joint lines over a wall face, broken around its holes. `along`: lines in local u (x or z). */
function joints(mat: string, u0: number, u1: number, v0: number, v1: number, du: number, dv: number, holes: readonly Hole[], place: (u: number, v: number, su: number, sv: number) => Part): Part[] {
  const parts: Part[] = [];
  const w = 0.004;
  for (let u = u0 + du; u < u1 - 0.05; u += du) {
    let v = v0;
    for (const h of [...holes].filter((h) => u > h.x0 && u < h.x1).sort((a, b) => a.y0 - b.y0)) {
      if (h.y0 > v) parts.push(place(u, (v + Math.min(h.y0, v1)) / 2, w, Math.min(h.y0, v1) - v));
      v = Math.max(v, h.y1);
    }
    if (v1 > v + 0.01) parts.push(place(u, (v + v1) / 2, w, v1 - v));
  }
  if (dv > 0) {
    for (let v = v0 + dv; v < v1 - 0.05; v += dv) {
      let u = u0;
      for (const h of [...holes].filter((h) => v > h.y0 && v < h.y1).sort((a, b) => a.x0 - b.x0)) {
        if (h.x0 > u) parts.push(place((u + Math.min(h.x0, u1)) / 2, v, Math.min(h.x0, u1) - u, w));
        u = Math.max(u, h.x1);
      }
      if (u1 > u + 0.01) parts.push(place((u + u1) / 2, v, u1 - u, w));
    }
  }
  return parts;
}

function showerParts(p: ResolvedBathroom, s: Placed, W: number, ceil: (z: number) => number, out: Part[]): void {
  const f = frameOf(s, W);
  const len = lengthOf(s);
  const depth = s.wall === 'back' ? s.z1 - s.z0 : s.x1 - s.x0;
  const nonSlip = p.safety.includes('non-slip');
  if (p.bathing === 'walk-in') {
    out.push(...tagged('receveur', [
      slab(nonSlip ? 'non-slip' : 'shower-floor', f.rect(0.02, len - 0.02, 0.02, depth - 0.02), 0, 0.006),
      slab('chrome', f.rect(0.08, len - 0.08, 0.05, 0.1), 0.006, 0.01),
    ]));
  } else {
    const h = p.bathing === 'safe-shower' ? 0.03 : 0.045;
    const [dx, dz] = f.point(len / 2, depth / 2);
    const tray = [slab('ceramic', f.rect(0, len, 0, depth), 0, h), cylinder('chrome', [dx, h + 0.004, dz], [0.11, 0.004, 0.11])];
    if (nonSlip) tray.push(slab('non-slip', f.rect(0.05, len - 0.05, 0.05, depth - 0.05), h, h + 0.003));
    out.push(...tagged('receveur', tray));
  }
  // Glass on the room side: a fixed panel, a pivoting door, or a walk-in screen.
  const pivot = p.bathing === 'safe-shower' || p.safety.includes('pivot-door');
  const g = 0.008;
  // Glass below a sloping ceiling (attic).
  const top = Math.min(1.95, ceil(f.point(0, depth)[1]) - 0.05);
  if (p.bathing === 'walk-in' && !pivot) {
    out.push(slab('shower-glass', f.rect(0, len * 0.65, depth - g, depth), 0.01, top));
    // Stabiliser bar to the wall, except under a slope that comes lower than the glass.
    const [bx, bz] = f.point(len * 0.65 - 0.02, depth / 2);
    if (ceil(f.point(0, 0)[1]) > top + 0.05) out.push(box('chrome', [bx, top - 0.02, bz], s.wall === 'back' ? [0.02, 0.02, depth] : [depth, 0.02, 0.02]));
  } else if (pivot) {
    out.push(slab('shower-glass', f.rect(0, len * 0.4, depth - g, depth), 0.05, top));
    // Pivoting leaf, ajar towards the room.
    const leaf = len * 0.6 - 0.03;
    const [hx, hz] = f.point(len * 0.4 + 0.02, depth);
    const a = 0.5;
    const along = f.yaw;
    const yaw = along - a;
    const cx = hx + Math.cos(yaw) * (leaf / 2);
    const cz = hz - Math.sin(yaw) * (leaf / 2);
    out.push(box('shower-glass', [cx, (top + 0.05) / 2, cz], [leaf, top - 0.05, g], [0, yaw, 0]));
    out.push(box('chrome', [cx, top + 0.01, cz], [leaf, 0.02, 0.025], [0, yaw, 0]));
  } else {
    out.push(slab('shower-glass', f.rect(0, len - 0.02, depth - g, depth), 0.05, top));
  }
  // Side panel when the far end of the shower is open to the room.
  const [ex, ez] = f.point(len, 0);
  const againstWall = Math.abs(ex) < 1e-3 || Math.abs(ex - W) < 1e-3 || Math.abs(ez) < 1e-3;
  if (!againstWall) out.push(slab('shower-glass', f.rect(len - g, len, 0.02, depth), 0.05, top));
  // Shower column and mixer on the side wall of a corner shower (the highest part under a slope),
  // else on the wall behind it.
  const corner = s.wall === 'back' && (s.x0 < 0.01 || s.x1 > W - 0.01);
  const side = s.x0 < 0.01 ? 1 : -1;
  const [cx, cz] = corner ? [s.x0 < 0.01 ? 0.03 : W - 0.03, depth - 0.3] : f.point(0.18, 0.04);
  const columnTop = Math.min(2.05, ceil(cz) - 0.08);
  out.push(cylinder('chrome', [cx, (0.9 + columnTop) / 2, cz], [0.025, columnTop - 0.9, 0.025]));
  const [hx2, hz2] = corner ? [cx + side * 0.2, cz] : f.point(0.18, 0.22);
  out.push(cylinder('chrome', [hx2, columnTop - 0.04, hz2], [0.22, 0.02, 0.22]));
  const [mx, mz] = corner ? [cx + side * 0.02, cz - 0.3] : f.point(0.45, 0.05);
  const mixerYaw = corner ? Math.PI / 2 : f.yaw;
  if (p.safety.includes('thermostatic')) out.push(box('chrome', [mx, 1.05, mz], [0.34, 0.06, 0.06], [0, mixerYaw, 0]));
  else out.push(box('chrome', [mx, 1.05, mz], [0.07, 0.12, 0.06], [0, mixerYaw, 0]));
  if (p.safety.includes('seat')) {
    out.push(slab('seat', f.rect(len - 0.5, len - 0.08, 0.02, 0.4), 0.46, 0.5));
  }
  if (p.safety.includes('grab-bars') || p.bathing === 'safe-shower') {
    const [gx, gz] = f.point(len * 0.55, 0.06);
    out.push(box('grab-bar', [gx, 0.95, gz], [Math.min(0.6, len * 0.5), 0.035, 0.035], [0, f.yaw, 0]));
  }
}

/** One piece of the project: basins, taps, furniture and mirror come and go together. */
function basinParts(p: ResolvedBathroom, b: Placed, W: number, mirror: boolean): Part[] {
  const out: Part[] = [];
  const f = frameOf(b, W);
  const len = lengthOf(b);
  const count = p.doubleBasin ? 2 : 1;
  if (p.range === 'essential') {
    // A plain unit on its plinth, two doors under each basin.
    out.push(slab('wall-cut', f.rect(0.02, len - 0.02, 0, 0.4), 0, 0.08));
    out.push(slab('vanity', f.rect(0, len, 0, 0.44), 0.08, 0.82));
    out.push(slab('ceramic', f.rect(-0.01, len + 0.01, 0, 0.46), 0.82, 0.85));
    for (let i = 1; i < 2 * count; i++) out.push(slab('wall-cut', f.rect((len * i) / (2 * count) - 0.003, (len * i) / (2 * count) + 0.003, 0.44, 0.442), 0.1, 0.8));
    for (let i = 0; i < count; i++) {
      const u = (len * (i + 0.5)) / count;
      out.push(slab('tub-inner', f.rect(u - 0.18, u + 0.18, 0.12, 0.38), 0.85, 0.852));
    }
  } else {
    out.push(slab('vanity', f.rect(0, len, 0, 0.46), 0.32, 0.82));
    out.push(slab('ceramic', f.rect(-0.01, len + 0.01, 0, 0.48), 0.82, 0.85));
    // Drawer joints of the vanity.
    for (const y of [0.57]) out.push(slab('wall-cut', f.rect(0.02, len - 0.02, 0.46, 0.462), y - 0.003, y + 0.003));
    for (let i = 0; i < count; i++) {
      const u = (len * (i + 0.5)) / count;
      if (p.range === 'premium') {
        const [cx, cz] = f.point(u, 0.27);
        out.push(cylinder('ceramic', [cx, 0.92, cz], [0.42, 0.14, 0.42]));
        out.push(cylinder('tub-inner', [cx, 0.991, cz], [0.34, 0.002, 0.34]));
      } else {
        out.push(slab('tub-inner', f.rect(u - 0.2, u + 0.2, 0.12, 0.4), 0.85, 0.852));
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const u = (len * (i + 0.5)) / count;
    const [tx, tz] = f.point(u, 0.05);
    out.push(cylinder('chrome', [tx, 0.95, tz], [0.04, 0.2, 0.04]));
    const [sx, sz] = f.point(u, 0.1);
    out.push(box('chrome', [sx, 1.04, sz], [0.025, 0.025, 0.12], [0, f.yaw, 0]));
  }
  // Mirror, lit for the premium range.
  if (mirror) out.push(slab('mirror', f.rect(0.05, len - 0.05, 0, 0.015), 1.1, 1.85));
  if (mirror && p.range === 'premium') out.push(slab('led', f.rect(0.08, len - 0.08, 0.015, 0.025), 1.08, 1.1));
  return tagged('vasque', out);
}

function wcParts(p: ResolvedBathroom, w: Placed, W: number): Part[] {
  const out: Part[] = [];
  const f = frameOf(w, W);
  const u = lengthOf(w) / 2;
  if (p.wc === 'wall-hung') {
    out.push(slab('bath-wall', f.rect(u - 0.32, u + 0.32, 0, 0.2), 0, 1.1));
    out.push(slab('ceramic', f.rect(u - 0.18, u + 0.18, 0.2, 0.72), 0.3, 0.42));
    out.push(slab('ceramic', f.rect(u - 0.18, u + 0.18, 0.22, 0.7), 0.42, 0.44));
    out.push(slab('chrome', f.rect(u - 0.1, u + 0.1, 0.2, 0.21), 0.95, 1.08));
  } else {
    const seat = p.wc === 'raised' ? 0.5 : 0.4;
    out.push(slab('ceramic', f.rect(u - 0.19, u + 0.19, 0, 0.18), seat, seat + 0.4));
    out.push(slab('ceramic', f.rect(u - 0.15, u + 0.15, 0.1, 0.62), 0, seat));
    out.push(slab('ceramic', f.rect(u - 0.19, u + 0.19, 0.16, 0.68), seat, seat + 0.03));
    out.push(slab('chrome', f.rect(u - 0.04, u + 0.04, 0.06, 0.12), seat + 0.4, seat + 0.41));
  }
  const pieces = tagged('wc', out);
  if (p.safety.includes('grab-bars') || p.safety.includes('wc-bar')) {
    const [gx, gz] = f.point(u + 0.38, 0.06);
    pieces.push(...tagged('barre', [box('grab-bar', [gx, 0.75, gz], [0.035, 0.6, 0.035])]));
  }
  return pieces;
}

/** Two uprights, bars in groups, and the towel that tells what it is. */
function towelParts(t: Placed, W: number, top: number, out: Part[]): void {
  const f = frameOf(t, W);
  const len = lengthOf(t);
  const bottom = Math.max(0.3, top - 1.15);
  const rail: Part[] = [];
  for (const u of [0.02, len - 0.02]) {
    const [x, z] = f.point(u, 0.07);
    rail.push(cylinder('chrome', [x, (bottom + top) / 2, z], [0.034, top - bottom, 0.034]));
  }
  const rows = Math.floor((top - bottom - 0.08) / 0.055);
  for (let i = 0; i <= rows; i++) {
    // A gap every five bars, where a towel slips in.
    if (i % 6 === 5) continue;
    out.push(...tagged('seche-serviettes', [slab('chrome', f.rect(0.02, len - 0.02, 0.06, 0.082), bottom + 0.04 + i * 0.055 - 0.011, bottom + 0.04 + i * 0.055 + 0.011)]));
  }
  rail.push(slab('bath-mat', f.rect(0.07, len - 0.07, 0.084, 0.1), top - 0.72, top - 0.3));
  out.push(...tagged('seche-serviettes', rail));
}

function bathtubParts(p: ResolvedBathroom, t: Placed, W: number, out: Part[], mat: string): void {
  const f = frameOf(t, W);
  const len = lengthOf(t);
  const depth = t.z1 - t.z0;
  if (mat === 'ghost') {
    out.push(slab(mat, f.rect(0, len, 0, depth), 0, 0.55));
    return;
  }
  const [mx, mz] = f.point(len / 2, 0.03);
  out.push(...tagged('baignoire', [
    slab(mat, f.rect(0, len, 0, depth), 0, 0.55),
    slab('tub-inner', f.rect(0.08, len - 0.08, 0.08, depth - 0.08), 0.55, 0.552),
    box('chrome', [mx, 0.72, mz], [0.22, 0.05, 0.05], [0, f.yaw, 0]),
  ]));
  if (p.safety.includes('grab-bars')) {
    const [gx, gz] = f.point(len / 2, 0.05);
    out.push(box('grab-bar', [gx, 0.85, gz], [0.6, 0.035, 0.035], [0, f.yaw, 0]));
  }
  if (p.safety.includes('seat') && p.bathing === 'bathtub') out.push(slab('seat', f.rect(len * 0.6, len * 0.6 + 0.3, 0, depth), 0.56, 0.59));
}

export function buildBathroom(p: ResolvedBathroom): SceneModel {
  const L = bathroomLayout(p);
  const W = L.width;
  const D = L.depth;
  const H = BATHROOM.height;
  const attic = p.shape === 'attic';
  const parts: Part[] = [];
  const notch = L.notch;

  /* Floor, over the room without the cut-out corner. */
  const floorRects = notch
    ? [{ x0: 0, x1: W, z0: 0, z1: notch.z0 }, { x0: 0, x1: notch.x0, z0: notch.z0, z1: D }]
    : [{ x0: 0, x1: W, z0: 0, z1: D }];
  // A vinyl sheet is laid on the floor that is there, over the whole room.
  const sheet = p.floor === 'vinyl' ? 0.003 : 0;
  const cover: Part[] = [];
  for (const r of floorRects) {
    parts.push(slab('bath-floor', r, -0.05, -sheet));
    if (!sheet) {
      for (let x = 0.45; x < r.x1 - 0.05; x += 0.45) if (x > r.x0 + 0.05) parts.push(slab('floor-joint', { x0: x - 0.002, x1: x + 0.002, z0: r.z0, z1: r.z1 }, 0, 0.001));
      for (let z = 0.45; z < r.z1 - 0.05; z += 0.45) if (z > r.z0 + 0.05) parts.push(slab('floor-joint', { x0: r.x0, x1: r.x1, z0: z - 0.002, z1: z + 0.002 }, 0, 0.001));
    } else {
      cover.push(slab('vinyl-floor', r, -sheet, 0));
      for (let z = 0.18; z < r.z1 - 0.05; z += 0.18) if (z > r.z0 + 0.05) cover.push(slab('vinyl-joint', { x0: r.x0, x1: r.x1, z0: z - 0.0015, z1: z + 0.0015 }, 0, 0.001));
    }
  }
  parts.push(...tagged('sol', cover));

  /* Walls. Attic: a knee wall at the back and a slope at 45° up to the full height. */
  const run = attic ? Math.min(H - BATHROOM.kneeWall, Math.max(0.5, (L.door?.z0 ?? D) - 0.1)) : 0;
  const backHeight = attic ? BATHROOM.kneeWall : H;
  const windowHole: Hole | null = L.window && L.window.wall === 'back' ? { x0: L.window.x - L.window.width / 2, x1: L.window.x + L.window.width / 2, y0: WINDOW_Y[0], y1: WINDOW_Y[1] } : null;
  parts.push(...wallWithHoles('bath-wall', -T, W + T, 0, backHeight, -T, T, windowHole ? [windowHole] : []));
  parts.push(boxFrom('wall-cut', [-T, backHeight, -T], [W + 2 * T, 0.01, T]));
  const doorHoles: Hole[] = L.door ? [{ x0: L.door.z0, x1: L.door.z1, y0: 0, y1: DOOR_HEIGHT }] : [];
  if (attic) {
    const rise = H - BATHROOM.kneeWall;
    parts.push(boxFrom('bath-wall', [-T, 0, 0], [T, BATHROOM.kneeWall, run]));
    parts.push(...sideWall('bath-wall', 0, run, D, 0, H, doorHoles));
    // Triangle above the knee wall, its right angle at the foot of the slope's top.
    parts.push(wedge('bath-wall', [-T / 2, BATHROOM.kneeWall + rise / 2, run / 2], [run, rise, T], [0, Math.PI / 2, 0]));
    parts.push(box('roof-slope', [W / 2, BATHROOM.kneeWall + rise / 2 + 0.03, run / 2], [W + 2 * T, 0.05, Math.hypot(run, rise)], [-Math.atan2(rise, run), 0, 0]));
  } else {
    parts.push(...sideWall('bath-wall', 0, 0, D, 0, H, doorHoles));
  }
  parts.push(boxFrom('wall-cut', [-T, H, attic ? run : 0], [T, 0.01, attic ? D - run : D]));
  const rightEnd = notch ? notch.z0 : D;
  parts.push(boxFrom('bath-wall', [W, 0, 0], [T, CUT, rightEnd + (notch ? T : 0)]));
  parts.push(boxFrom('wall-cut', [W, CUT, 0], [T, 0.01, rightEnd + (notch ? T : 0)]));
  if (notch) {
    parts.push(boxFrom('bath-wall', [notch.x0, 0, notch.z0], [W - notch.x0, CUT, T]));
    parts.push(boxFrom('bath-wall', [notch.x0 - T, 0, notch.z0], [T, CUT, D - notch.z0]));
    parts.push(boxFrom('wall-cut', [notch.x0 - T, CUT, notch.z0], [W - notch.x0 + T, 0.01, T]), boxFrom('wall-cut', [notch.x0 - T, CUT, notch.z0], [T, 0.01, D - notch.z0]));
  }

  /* Joints of tiles or panels; painted walls get tiles around the bath or shower only. */
  const wet = [L.bathtub, L.shower].filter((x): x is Placed => x !== null);
  const holesBack = windowHole ? [windowHole] : [];
  const onBack = (u: number, v: number, su: number, sv: number): Part => boxFrom('wall-joint', [u - su / 2, v - sv / 2, 0], [su, sv, 0.002]);
  const onLeft = (u: number, v: number, su: number, sv: number): Part => boxFrom('wall-joint', [0, v - sv / 2, u - su / 2], [0.002, sv, su]);
  const onRight = (u: number, v: number, su: number, sv: number): Part => boxFrom('wall-joint', [W - 0.002, v - sv / 2, u - su / 2], [0.002, sv, su]);
  const leftTop = attic ? BATHROOM.kneeWall : H;
  if (p.walls === 'tiles') {
    parts.push(...joints('wall-joint', 0, W, 0, backHeight, 0.3, 0.6, holesBack, onBack));
    parts.push(...joints('wall-joint', attic ? run : 0, D, 0, H, 0.3, 0.6, doorHoles, onLeft));
    if (attic) parts.push(...joints('wall-joint', 0, run, 0, leftTop, 0.3, 0.6, [], onLeft));
    parts.push(...joints('wall-joint', 0, rightEnd, 0, CUT, 0.3, 0.6, [], onRight));
  } else if (p.walls === 'panels') {
    parts.push(...joints('wall-joint', 0, W, 0, backHeight, 1.2, 0, holesBack, onBack));
    parts.push(...joints('wall-joint', 0, D, 0, H, 1.2, 0, doorHoles, onLeft));
    parts.push(...joints('wall-joint', 0, rightEnd, 0, CUT, 1.2, 0, [], onRight));
  } else {
    for (const zone of wet) {
      const top = attic ? Math.min(BATHROOM.kneeWall, 2) : 2;
      const xa = Math.max(0, zone.x0 - 0.1);
      const xb = Math.min(W, zone.x1 + 0.1);
      if (zone.z0 < 0.01) {
        parts.push(boxFrom('wet-tile', [xa, 0, 0], [xb - xa, top, 0.006]));
        parts.push(...joints('wall-joint', xa, xb, 0, top, 0.3, 0.3, holesBack, (u, v, su, sv) => boxFrom('wall-joint', [u - su / 2, v - sv / 2, 0.006], [su, sv, 0.002])));
      }
      if (zone.x0 < 0.01) {
        const za = Math.max(0, zone.z0 - 0.1);
        const zb = Math.min(D, zone.z1 + 0.1);
        parts.push(boxFrom('wet-tile', [0, 0, za], [0.006, 2, zb - za]));
        parts.push(...joints('wall-joint', za, zb, 0, 2, 0.3, 0.3, [], (u, v, su, sv) => boxFrom('wall-joint', [0.006, v - sv / 2, u - su / 2], [0.002, sv, su])));
      }
      if (zone.x1 > W - 0.01) {
        const za = Math.max(0, zone.z0 - 0.1);
        const zb = Math.min(rightEnd, zone.z1 + 0.1);
        parts.push(boxFrom('wet-tile', [W - 0.006, 0, za], [0.006, CUT, zb - za]));
      }
    }
  }

  /* Door, ajar outwards (advised when the bathroom is used by an elderly person: someone who
     falls behind it does not block it), hinged on its back jamb; then the window. */
  if (L.door) {
    const leafW = L.door.z1 - L.door.z0;
    const a = 0.55;
    const yaw = -Math.PI / 2 - a;
    parts.push(box('door-leaf', [-T - Math.sin(a) * (leafW / 2) - 0.02, DOOR_HEIGHT / 2, L.door.z0 + Math.cos(a) * (leafW / 2)], [leafW - 0.02, DOOR_HEIGHT - 0.02, 0.04], [0, yaw, 0]));
    parts.push(boxFrom('door-leaf', [0, DOOR_HEIGHT, L.door.z0 - 0.06], [0.015, 0.07, leafW + 0.12]));
    for (const z of [L.door.z0 - 0.06, L.door.z1]) parts.push(boxFrom('door-leaf', [0, 0, z], [0.015, DOOR_HEIGHT, 0.06]));
  }
  if (L.window && windowHole) {
    const f = 0.05;
    const { x0, x1, y0, y1 } = windowHole;
    parts.push(boxFrom('window-frame', [x0, y0, -0.07], [x1 - x0, f, 0.05]), boxFrom('window-frame', [x0, y1 - f, -0.07], [x1 - x0, f, 0.05]));
    parts.push(boxFrom('window-frame', [x0, y0, -0.07], [f, y1 - y0, 0.05]), boxFrom('window-frame', [x1 - f, y0, -0.07], [f, y1 - y0, 0.05]));
    parts.push(boxFrom('frosted', [x0 + f, y0 + f, -0.05], [x1 - x0 - 2 * f, y1 - y0 - 2 * f, 0.01]));
  } else if (L.window && attic) {
    const rise = H - BATHROOM.kneeWall;
    const angle = -Math.atan2(rise, run);
    const y = BATHROOM.kneeWall + rise / 2 + 0.07;
    parts.push(box('window-frame', [L.window.x, y, run / 2], [L.window.width + 0.08, 0.04, Math.min(1, Math.hypot(run, rise) * 0.7) + 0.08], [angle, 0, 0]));
    parts.push(box('frosted', [L.window.x, y + 0.025, run / 2], [L.window.width, 0.02, Math.min(1, Math.hypot(run, rise) * 0.7)], [angle, 0, 0]));
  }

  /* Fittings. */
  if (L.ghost) bathtubParts(p, L.ghost, W, parts, 'ghost');
  if (L.bathtub) bathtubParts(p, L.bathtub, W, parts, 'ceramic');
  const ceil = (z: number): number => (attic && z < run ? BATHROOM.kneeWall + (z * (H - BATHROOM.kneeWall)) / run : H);
  if (L.shower) showerParts(p, L.shower, W, ceil, parts);
  // No mirror on the right wall, cut low for the view, nor on the knee wall under a slope.
  if (L.basins) parts.push(...basinParts(p, L.basins, W, L.basins.wall === 'left' || (L.basins.wall === 'back' && !attic)));
  if (L.wc) parts.push(...wcParts(p, L.wc, W));
  if (L.towel) {
    const { wall, x0, x1 } = L.towel;
    // Under the window, or under the edge of the wall that is cut for the view.
    const under = windowHole && wall === 'back' && x1 > windowHole.x0 - 0.05 && x0 < windowHole.x1 + 0.05;
    towelParts(L.towel, W, wall === 'right' ? CUT - 0.06 : under ? WINDOW_Y[0] - 0.06 : attic && wall === 'back' ? BATHROOM.kneeWall - 0.05 : 1.7, parts);
  }
  // Bath mat in front of the bath or shower.
  const front = L.shower ?? L.bathtub;
  if (front && front.wall === 'back') {
    const cx = (front.x0 + front.x1) / 2;
    if (front.z1 + 0.5 < D) parts.push(slab('bath-mat', { x0: cx - 0.3, x1: cx + 0.3, z0: front.z1 + 0.1, z1: front.z1 + 0.5 }, 0, 0.012));
  }

  const finish = WALL_FINISH[p.walls];
  const materials: Record<string, MaterialSpec> = {
    ...pick(['window-frame']),
    ...BATH_MATERIALS,
    'bath-wall': { kind: 'solid', color: finish.color, roughness: finish.roughness, castShadow: true, receiveShadow: true },
    'wall-joint': { kind: 'solid', color: p.walls === 'panels' ? '#a59b8e' : '#c9c4bb', roughness: 0.9 },
    'wet-tile': { kind: 'solid', color: '#e6eef0', roughness: 0.3, receiveShadow: true },
    'bath-floor': { kind: 'solid', color: '#cfc8bd', roughness: 0.45, receiveShadow: true },
    'floor-joint': { kind: 'solid', color: '#a9a296', roughness: 0.9, receiveShadow: true },
    'vinyl-floor': { kind: 'solid', color: '#b99c7a', roughness: 0.7, receiveShadow: true },
    'vinyl-joint': { kind: 'solid', color: '#9a7f60', roughness: 0.9, receiveShadow: true },
    'shower-floor': { kind: 'solid', color: p.floor === 'tiles' ? '#c4bdb2' : '#c9c3ba', roughness: 0.6, receiveShadow: true },
    vanity: { kind: 'solid', color: VANITY[p.range], roughness: 0.55, castShadow: true, receiveShadow: true },
  };
  return {
    parts,
    polys: [],
    materials,
    focus: { min: [-T, 0, 0], max: [W + T, H * 0.85, D] },
    bounds: { min: [-T - 0.5, -0.05, -T - 0.5], max: [W + T + 0.5, H + 0.1, D + 1] },
    ground: { color: SITE_COLORS.slab, y: -0.06 },
    timeOfDay: p.timeOfDay,
    // Fittings against the right wall would be hidden behind it: seen from the front, and higher.
    view: [L.basins, L.wc, L.towel].some((fitting) => fitting?.wall === 'right') ? { azimuth: -14, polar: 46 } : { azimuth: 30, polar: 52 },
  };
}
