import type { ResolvedVeranda } from '../params';
import type { VerandaOpening } from '../types';
import { rafterEnd, verandaHeightAt, verandaLayout } from '../layout/glazed';
import { spread } from '../layout/frame';
import { GROUND_DROP, HOUSE_DEPTH, SITE_COLORS, facade, pick, structureMaterial } from './common';
import type { MaterialSpec, Part, PolyPart, SceneModel } from './parts';
import { DEG, box, boxFrom, placeParts, wedge } from './parts';

const HALF_PI = Math.PI / 2;
const GLASS = 0.012;

const ROOF_MATERIALS: Record<string, MaterialSpec> = {
  'roof-poly': { kind: 'translucent', color: '#e6edf0', opacity: 0.72 },
  'roof-panel': { kind: 'solid', color: '#e4e5e3', roughness: 0.6, castShadow: true, receiveShadow: true },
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
  parts.push(
    ...facade({
      x0: -W / 2 - 2.4,
      x1: lShape ? W / 2 : W / 2 + 2.4,
      height: Hr + 0.9,
      opening: { x: 0, width: Math.min(2.4, W - 0.8), height: 2.05 },
    }),
  );
  const xRight = lShape ? W / 2 + D : W / 2;
  parts.push(boxFrom('slab', [-W / 2 - 0.3, -GROUND_DROP, 0], [xRight + W / 2 + 0.6, GROUND_DROP, D + 0.3]));
  if (lShape) parts.push(boxFrom('slab', [W / 2, -GROUND_DROP, -Lw - 0.3], [D + 0.3, GROUND_DROP, Lw + 0.3]));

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

  const finish = p.structure === 'wood' ? 'wood' : p.structure === 'pvc' ? 'pvc' : 'metal';
  const zBack = lShape ? -Lw - 0.1 : -0.1;
  return {
    parts,
    polys,
    materials: {
      ...pick(['slab', 'glass', 'wall', 'plinth', 'roof-edge', 'window-frame', 'window']),
      ...ROOF_MATERIALS,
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
