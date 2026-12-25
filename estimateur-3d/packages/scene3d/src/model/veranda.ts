import type { ResolvedVeranda } from '../params';
import type { VerandaOpening } from '../types';
import { rafterEnd, verandaHeightAt, verandaLayout } from '../layout/glazed';
import { spread } from '../layout/frame';
import { FLOOR_MATERIALS, GLOW, GROUND_DROP, HOUSE_DEPTH, SITE_COLORS, castSlab, facade, glow, lighter, pick, structureMaterial, tiledFloor } from './common';
import type { Plan } from './common';
import type { MaterialSpec, Part, PolyPart, SceneModel } from './parts';
import { DEG, box, boxFrom, cylinder, placeParts, tagged, wedge } from './parts';

const HALF_PI = Math.PI / 2;
const GLASS = 0.012;

const ROOF_MATERIALS: Record<string, MaterialSpec> = {
  'roof-poly': { kind: 'translucent', color: '#e6edf0', opacity: 0.72 },
  'roof-panel': { kind: 'solid', color: '#e4e5e3', roughness: 0.6, castShadow: true, receiveShadow: true },
};

const COMFORT_MATERIALS: Record<string, MaterialSpec> = {
  blind: { kind: 'solid', color: '#d9bf92', roughness: 1, castShadow: true, receiveShadow: true },
  'blind-bar': { kind: 'solid', color: '#8d8472', roughness: 0.5 },
  radiator: { kind: 'solid', color: '#f7f6f2', roughness: 0.4, castShadow: true, receiveShadow: true },
  'radiator-line': { kind: 'solid', color: '#c9c7c0', roughness: 0.6 },
  spot: { kind: 'emissive', color: '#ffe9bd' },
  glow: GLOW,
};

/** Panes of the walls that are not clear: tinted against the sun, or three sheets thick and greener at the edge. */
const FACADE_GLASS: Record<Exclude<ResolvedVeranda['glazing'], 'double'>, MaterialSpec> = {
  solar: { kind: 'glass', color: '#6f8f9c', opacity: 0.52 },
  triple: { kind: 'glass', color: '#a9d0bd', opacity: 0.4 },
};

/*
 * The three helpers below build a vertical face in a local frame: x runs
 * along the face from 0 to `len`, y is up, the face lies in the plane z = 0.
 */

/** Fixed glazing of constant height. */
function glazedRun(len: number, h: number, t: number, bays: number): Part[] {
  const parts: Part[] = [
    boxFrom('structure', [0, 0, -t / 2], [len, t, t]),
    boxFrom('structure', [0, h - t, -t / 2], [len, t, t]),
  ];
  const xs = spread(0, len, bays + 1);
  xs.forEach((x, i) => {
    parts.push(box('structure', [x, h / 2, 0], [t, h, t]));
    const next = xs[i + 1];
    if (next !== undefined) parts.push(box('glass', [(x + next) / 2, h / 2, 0], [next - x - t, h - 2 * t, GLASS]));
  });
  return parts;
}

/** Glazing under a sloped roof: `hHigh` at x = 0, `hLow` at x = len. */
function gableRun(len: number, hHigh: number, hLow: number, t: number, bays: number): Part[] {
  const hAt = (x: number): number => hHigh + ((hLow - hHigh) * x) / len;
  const parts: Part[] = [boxFrom('structure', [0, 0, -t / 2], [len, t, t])];
  const slope = Math.atan2(hHigh - hLow, len);
  parts.push(
    box('structure', [len / 2, (hHigh + hLow) / 2 - t / 2, 0], [Math.hypot(len, hHigh - hLow) + t * 0.3, t, t], [0, 0, -slope]),
  );
  const xs = spread(0, len, bays + 1);
  xs.forEach((x, i) => {
    parts.push(boxFrom('structure', [x - t / 2, 0, -t / 2], [t, hAt(x) - t * 0.5, t]));
    const next = xs[i + 1];
    if (next === undefined) return;
    const x0 = x + t / 2;
    const x1 = next - t / 2;
    const g0 = hAt(x0) - t;
    const g1 = hAt(x1) - t;
    // Rectangle up to the low end, then a triangle following the slope.
    parts.push(boxFrom('glass', [x0, t, -GLASS / 2], [x1 - x0, g1 - t, GLASS]));
    parts.push(wedge('glass', [(x0 + x1) / 2, (g0 + g1) / 2, 0], [x1 - x0, g0 - g1, GLASS]));
  });
  return parts;
}

/** One opening leaf: frame and glass, its hinge (or leading edge) at x = 0. */
function leaf(width: number, y0: number, y1: number, f: number): Part[] {
  const h = y1 - y0;
  return [
    boxFrom('structure', [0, y0, -f / 2], [f, h, f]),
    boxFrom('structure', [width - f, y0, -f / 2], [f, h, f]),
    boxFrom('structure', [f, y0, -f / 2], [width - 2 * f, f, f]),
    boxFrom('structure', [f, y1 - f, -f / 2], [width - 2 * f, f, f]),
    boxFrom('glass', [f, y0 + f, -GLASS / 2], [width - 2 * f, h - 2 * f, GLASS]),
  ];
}

/** Front face: two corner posts and `leaves` opening leaves between them. */
function leafRun(len: number, h: number, t: number, leaves: number, opening: VerandaOpening, open: number): Part[] {
  const parts: Part[] = [
    boxFrom('structure', [0, 0, -t / 2], [t, h, t]),
    boxFrom('structure', [len - t, 0, -t / 2], [t, h, t]),
    boxFrom('structure', [0, h - t, -t / 2], [len, t, t]),
    boxFrom('structure', [t, 0, -t / 2], [len - 2 * t, t * 0.5, t]),
  ];
  const inner = len - 2 * t;
  const lw = inner / leaves;
  const f = Math.max(0.035, t * 0.6);
  const y0 = t * 0.5;
  const y1 = h - t;
  for (let i = 0; i < leaves; i++) {
    const closed = t + i * lw;
    const parts1 = leaf(lw, y0, y1, f);
    if (opening === 'hinged') {
      const a = open * 85 * DEG;
      // Leaves work in pairs and open outwards.
      parts.push(...(i % 2 === 0 ? placeParts(parts1, [closed, 0, 0], -a) : placeParts(parts1, [closed + lw, 0, 0], Math.PI + a)));
    } else if (opening === 'pocket') {
      // Leaves stack at the nearest end of the face, each on its own track.
      const leftGroup = i < leaves / 2;
      const rank = leftGroup ? i : leaves - 1 - i;
      const stacked = leftGroup ? t : len - t - lw;
      parts.push(...placeParts(parts1, [closed + (stacked - closed) * open, 0, (rank - 0.5) * f * 0.9], 0));
    } else {
      // Two tracks: each odd leaf slides in front of its left neighbour.
      const odd = i % 2 === 1;
      parts.push(...placeParts(parts1, [closed - (odd ? open * (lw - f) : 0), 0, odd ? f * 0.55 : -f * 0.55], 0));
    }
  }
  return parts;
}

/** Shutters along a face in the frame above, seen from the outside (z > 0): case, guides, slats a quarter of the way down. */
function shutterRun(len: number, eave: number): Part[] {
  const parts: Part[] = [];
  const count = Math.max(1, Math.ceil(len / 3 - 0.05));
  const w = len / count;
  const [box0, depth] = [0.17, 0.15];
  const under = eave - 0.04 - box0;
  const down = under * 0.3;
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * w;
    parts.push(box('shutter', [x, under + box0 / 2, depth / 2], [w - 0.01, box0, depth]));
    for (const side of [-1, 1]) parts.push(box('shutter', [x + side * (w / 2 - 0.03), under / 2, 0.035], [0.05, under, 0.05]));
    parts.push(box('shutter-slat', [x, under - down / 2, 0.035], [w - 0.11, down, 0.014]));
    const slats = Math.round(down / 0.09);
    for (let k = 1; k <= slats; k++) parts.push(box('shutter', [x, under - (k * down) / slats, 0.043], [w - 0.11, k === slats ? 0.03 : 0.008, 0.006]));
  }
  return tagged('volets', parts);
}

/** One radiator, its back in the plane z = 0. */
function radiator(w: number, h: number): Part[] {
  const fins = Math.round(w / 0.11);
  return [
    box('radiator', [0, 0.14 + h / 2, 0.06], [w, h, 0.09]),
    ...Array.from({ length: fins - 1 }, (_, i) => box('radiator-line', [-w / 2 + ((i + 1) * w) / fins, 0.14 + h / 2, 0.107], [0.012, h - 0.08, 0.006])),
  ];
}

/** The first radiator stands along the panes of the right side, where the cold comes in; the others against the house, on each side of its door. */
function radiatorParts(count: number, W: number, D: number, doorWidth: number, section: number, open: boolean): Part[] {
  const free = (W - doorWidth) / 2 - section - 0.12;
  // Beside a wide door there is only room for a tall and narrow one.
  const [w, h] = free > 0.68 ? [Math.min(0.95, free), 0.58] : [Math.max(0.34, Math.min(0.5, free)), 1.5];
  const aside = doorWidth / 2 + 0.08 + free / 2;
  const along = placeParts(radiator(Math.min(1.1, D * 0.4), 0.58), [W / 2 - section - 0.02, 0, D * 0.6], -HALF_PI);
  const beside = [aside, -aside].map((x) => placeParts(radiator(w, h), [x, 0, 0.012], 0));
  // A veranda that turns the corner has no pane there.
  return tagged('chauffage', (open ? [...beside, placeParts(radiator(0.95, 0.58), [-W / 2 + section + 0.02, 0, D * 0.6], HALF_PI)] : [along, ...beside]).slice(0, count).flat());
}

export function buildVeranda(p: ResolvedVeranda): SceneModel {
  const L = verandaLayout(p);
  const t = L.section;
  const W = p.width;
  const D = p.depth;
  const He = p.eaveHeight;
  const Hr = L.ridgeHeight;
  const phi = p.roofPitch * DEG;
  const tan = Math.tan(phi);
  const cos = Math.cos(phi);
  const lShape = p.shape === 'l-shape';
  const cut = L.cut;
  const Lw = L.wingLength;
  const parts: Part[] = [];
  const polys: PolyPart[] = [];

  /* House and floor. */
  const doorWidth = Math.min(2.4, W - 0.8);
  parts.push(
    ...facade({
      x0: -W / 2 - 2.4,
      x1: lShape ? W / 2 : W / 2 + 2.4,
      height: Hr + 0.9,
      opening: { x: 0, width: doorWidth, height: 2.05 },
    }),
  );
  const xRight = lShape ? W / 2 + D : W / 2;
  const cast = p.floor === 'slab';
  const plates: Plan[] = [{ x0: -W / 2 - 0.3, x1: xRight + 0.3, z0: 0, z1: D + 0.3 }];
  if (lShape) plates.push({ x0: W / 2, x1: xRight + 0.3, z0: -Lw - 0.3, z1: 0 });
  for (const plate of plates) parts.push(...(cast ? tagged('dalle', castSlab(plate)) : [boxFrom('slab', [plate.x0, -GROUND_DROP, plate.z0], [plate.x1 - plate.x0, GROUND_DROP, plate.z1 - plate.z0])]));
  if (p.tiles) {
    parts.push(...tagged('carrelage', tiledFloor({ x0: -W / 2 + t, x1: xRight - t, z0: 0.01, z1: D - t }, 0.012)));
    if (lShape) parts.push(...tagged('carrelage', tiledFloor({ x0: W / 2 + t, x1: xRight - t, z0: -Lw + t, z1: 0.01 }, 0.012)));
  }

  /* Vertical faces. */
  const sideLen = D - cut;
  const sideLow = verandaHeightAt(p, sideLen);
  const side = (): Part[] => gableRun(sideLen, Hr, sideLow, t, L.sideBays);
  parts.push(...placeParts(side(), [-W / 2 + t / 2, 0, 0], -HALF_PI));
  if (!lShape) parts.push(...placeParts(side(), [W / 2 - t / 2, 0, 0], -HALF_PI));
  if (cut > 0) {
    const diagonal = (): Part[] => gableRun(cut * Math.SQRT2, sideLow, He, t, 1);
    parts.push(...placeParts(diagonal(), [W / 2 - t / 2, 0, sideLen], -135 * DEG));
    parts.push(...placeParts(diagonal(), [-W / 2 + t / 2, 0, sideLen], -45 * DEG));
  }
  const frontX0 = -W / 2 + cut;
  parts.push(
    ...placeParts(leafRun(L.frontWidth, He, t, p.leaves, p.opening, p.openAmount), [frontX0, 0, D - t / 2], 0),
  );
  // Gutter beam along the eave.
  parts.push(box('structure', [frontX0 + L.frontWidth / 2, He + 0.02, D + 0.03], [L.frontWidth + 0.08, 0.1, 0.13]));
  parts.push(box('structure', [0, Hr - t / 2, t / 2], [W, t, t])); // wall plate

  if (lShape) {
    const outer = Lw + D;
    parts.push(
      ...placeParts(glazedRun(outer, He, t, Math.max(1, Math.round(outer / 1.1))), [W / 2 + D - t / 2, 0, D], HALF_PI),
    );
    parts.push(...placeParts(gableRun(D, Hr, He, t, Math.max(1, Math.round(D / 1.1))), [W / 2, 0, -Lw + t / 2], 0));
    parts.push(box('structure', [W / 2 + D + 0.03, He + 0.02, (D - Lw) / 2], [0.13, 0.1, outer + 0.08]));
    parts.push(box('structure', [W / 2 + t / 2, Hr - t / 2, -Lw / 2], [t, t, Lw]));
  }

  /* The panes of the walls, when they are not the clear ones of the roof. */
  const tinted = p.glazing === 'double' ? null : FACADE_GLASS[p.glazing];
  if (tinted) {
    for (const [i, part] of parts.entries()) {
      if (part.mat !== 'glass') continue;
      const s = part.s;
      const thin = Math.min(s[0], s[2]);
      const size = (at: number): number => (s[at] === thin && p.glazing === 'triple' ? 0.036 : (s[at] as number));
      parts[i] = { ...part, mat: 'facade-glass', s: [size(0), s[1], size(2)] };
    }
  }

  /* Comfort: shutters outside, radiators, blinds and lights under the rafters. */
  if (p.shutters) {
    parts.push(...placeParts(shutterRun(L.frontWidth, He), [frontX0, 0, D], 0));
    parts.push(...placeParts(shutterRun(sideLen, He), [-W / 2, 0, 0], -HALF_PI));
    if (!lShape) parts.push(...placeParts(shutterRun(sideLen, He), [W / 2, 0, sideLen], HALF_PI));
  }
  parts.push(...radiatorParts(p.radiators, W, D, doorWidth, t, lShape));

  /* Roof: rafters, then the covering between them. */
  const rw = t * 0.7;
  const lift = t * 0.45;
  const covering = (i: number): { mat: string; thickness: number } => {
    const kind = p.roof === 'mixed' ? (i % 2 === 0 ? 'insulated' : 'glass') : p.roof;
    if (kind === 'glass') return { mat: 'glass', thickness: 0.02 };
    if (kind === 'polycarbonate') return { mat: 'roof-poly', thickness: 0.025 };
    return { mat: 'roof-panel', thickness: 0.07 };
  };
  const roofTilt = HALF_PI + phi;
  for (const x of L.rafterXs) {
    const zEnd = rafterEnd(p, cut, x);
    parts.push(box('structure', [x, Hr - (zEnd / 2) * tan + lift, zEnd / 2], [rw, t, zEnd / cos + 0.06], [phi, 0, 0]));
  }
  if (lShape) {
    const { mat, thickness } = covering(1);
    const wing = covering(0);
    const s = D / cos;
    polys.push({
      key: `front:${W}:${D}:${p.roofPitch}:${thickness}`,
      mat,
      outline: [[-W / 2, 0], [W / 2, 0], [W / 2 + D, s], [-W / 2, s]],
      thickness,
      p: [0, Hr + lift + thickness / 2, 0],
      r: [roofTilt, 0, 0],
    });
    polys.push({
      key: `wing:${Lw}:${D}:${p.roofPitch}:${wing.thickness}`,
      mat: wing.mat,
      outline: [[0, 0], [Lw, 0], [Lw, s], [-D, s]],
      thickness: wing.thickness,
      p: [W / 2, Hr + lift + wing.thickness / 2, 0],
      r: [roofTilt, HALF_PI, 0],
    });
    // Hip rafter over the corner, and rafters of the wing.
    const hip = Math.atan2(L.rise, D * Math.SQRT2);
    parts.push(
      box('structure', [W / 2 + D / 2, (Hr + He) / 2 + lift, D / 2], [rw, t, Math.hypot(D * Math.SQRT2, L.rise)], [hip, Math.PI / 4, 0]),
    );
    for (const z of spread(-Lw + t / 2, -Lw / Math.max(2, Math.round(Lw / 0.8)), Math.max(1, Math.round(Lw / 0.8)))) {
      parts.push(box('structure', [W / 2 + D / 2, Hr - L.rise / 2 + lift, z], [rw, t, s + 0.06], [phi, HALF_PI, 0]));
    }
  } else {
    L.rafterXs.forEach((x0, i) => {
      const x1 = L.rafterXs[i + 1];
      if (x1 === undefined) return;
      const { mat, thickness } = covering(i);
      const z0 = rafterEnd(p, cut, x0);
      const z1 = rafterEnd(p, cut, x1);
      if (z0 === D && z1 === D) {
        parts.push(
          box(mat, [(x0 + x1) / 2, Hr - L.rise / 2 + lift, D / 2], [x1 - x0 - rw + 0.01, thickness, L.slopeLength + 0.08], [phi, 0, 0]),
        );
      } else {
        // Bay shortened by the cut corner: a trapezoid in the roof plane.
        polys.push({
          key: `bay:${x0}:${x1}:${z0}:${z1}:${p.roofPitch}:${thickness}`,
          mat,
          outline: [[x0 + rw / 2, 0], [x1 - rw / 2, 0], [x1 - rw / 2, z1 / cos + 0.04], [x0 + rw / 2, z0 / cos + 0.04]],
          thickness,
          p: [0, Hr + lift + thickness / 2, 0],
          r: [roofTilt, 0, 0],
        });
      }
    });
  }

  /** Point under the main roof, `below` metres from the underside of its rafters. */
  const underRoof = (z: number, below: number): number => Hr - z * tan + lift - t / 2 / cos - below;
  const inner = L.rafterXs.filter((x) => rafterEnd(p, cut, x) === D);
  if (p.blinds) {
    // Under the glazed bays only, drawn from the wall: what is left open lets the room show.
    const [z0, z1] = [t + 0.05, t + 0.05 + (D - 2 * t - 0.1) * 0.72];
    const zMid = (z0 + z1) / 2;
    L.rafterXs.forEach((x0, i) => {
      const x1 = L.rafterXs[i + 1];
      if (x1 === undefined || !inner.includes(x0) || !inner.includes(x1) || covering(i).mat === 'roof-panel') return;
      const x = (x0 + x1) / 2;
      parts.push(...tagged('stores', [
        box('blind', [x, underRoof(zMid, 0.03), zMid], [x1 - x0 - 0.03, 0.008, (z1 - z0) / cos], [phi, 0, 0]),
        box('blind-bar', [x, underRoof(z1, 0.03), z1], [x1 - x0 - 0.02, 0.03, 0.035], [phi, 0, 0]),
      ]));
    });
  }
  if (p.spots) {
    const lit = inner.length > 3 ? inner.filter((_, i) => i % 2 === 1 && i < inner.length - 1) : inner.slice(1, -1);
    const rows = spread(D * 0.24, D * 0.76, D > 3.4 ? 3 : 2);
    for (const x of lit.length > 0 ? lit : [0]) {
      for (const z of rows) {
        parts.push(...tagged('eclairage', [cylinder('spot', [x, underRoof(z, 0.012), z], [0.1, 0.024, 0.1], [phi, 0, 0]), glow(x, 0.016, z, 1.9)]));
      }
    }
  }

  const finish = p.structure === 'wood' ? 'wood' : p.structure === 'pvc' ? 'pvc' : 'metal';
  const shutter = structureMaterial(p.structure === 'wood' ? '#e9e5dc' : p.color, 'metal');
  const zBack = lShape ? -Lw - 0.1 : -0.1;
  return {
    parts,
    polys,
    materials: {
      ...pick(['slab', 'glass', 'wall', 'plinth', 'roof-edge', 'window-frame', 'window']),
      ...ROOF_MATERIALS,
      ...FLOOR_MATERIALS,
      ...COMFORT_MATERIALS,
      ...(tinted ? { 'facade-glass': tinted } : {}),
      shutter,
      'shutter-slat': { ...shutter, color: lighter(shutter.color) },
      structure: structureMaterial(p.color, finish),
    },
    focus: { min: [-W / 2 - 0.15, 0, zBack], max: [xRight + 0.15, Hr + 0.1, D + 0.3] },
    bounds: {
      min: [-W / 2 - 2.7, -GROUND_DROP, -HOUSE_DEPTH - 0.3],
      max: [Math.max(xRight, W / 2 + 2.4) + 0.5, Hr + 1.1, D + 0.6],
    },
    ground: { color: SITE_COLORS.lawn, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    maxAzimuth: lShape ? 115 : 100,
  };
}
