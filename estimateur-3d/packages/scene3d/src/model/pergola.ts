import type { ResolvedPergola } from '../params';
import type { PergolaSide, SideClosure } from '../types';
import { PERGOLA, louverLayout, pergolaFrame, rafterPositions, spread } from '../layout/frame';
import { FLOOR_MATERIALS, GROUND_DROP, HOUSE_DEPTH, SITE_COLORS, castSlab, facade, pick, structureMaterial } from './common';
import type { MaterialSpec, Part, SceneModel } from './parts';
import { DEG, box, boxFrom, cylinder, sphere, tagged } from './parts';

const CLOSURE_MATERIALS: Record<string, MaterialSpec> = {
  zip: { kind: 'translucent', color: '#6d7377', opacity: 0.62, castShadow: true },
  'roof-panel': { kind: 'solid', color: '#e9eaea', roughness: 0.6, castShadow: true, receiveShadow: true },
  canvas: { kind: 'solid', color: '#ebe3cf', roughness: 0.95, castShadow: true, receiveShadow: true },
  led: { kind: 'emissive', color: '#fff1c9' },
  'heater-body': { kind: 'solid', color: '#2a2a2c', roughness: 0.5, castShadow: true },
  'heater-glow': { kind: 'emissive', color: '#ff7a3c' },
  sensor: { kind: 'solid', color: '#f4f3f0', roughness: 0.45, castShadow: true, receiveShadow: true },
  'sensor-cup': { kind: 'solid', color: '#34383c', roughness: 0.5, castShadow: true },
};

/** Wind gauge on its mast, and a rain sensor beside it; they stand on a beam. */
function sensorParts(x: number, y: number, z: number): Part[] {
  const cups = [0.4, 0.4 + (2 * Math.PI) / 3, 0.4 + (4 * Math.PI) / 3];
  return tagged('capteurs', [
    cylinder('sensor', [x, y + 0.15, z], [0.028, 0.3, 0.028]),
    cylinder('sensor', [x, y + 0.32, z], [0.06, 0.05, 0.06]),
    ...cups.map((a) => box('sensor-cup', [x + Math.cos(a) * 0.06, y + 0.33, z - Math.sin(a) * 0.06], [0.12, 0.012, 0.012], [0, a, 0])),
    ...cups.map((a) => sphere('sensor-cup', [x + Math.cos(a) * 0.13, y + 0.33, z - Math.sin(a) * 0.13], [0.062, 0.062, 0.062])),
    box('sensor', [x - 0.24, y + 0.03, z], [0.13, 0.06, 0.1]),
    sphere('sensor-cup', [x - 0.24, y + 0.062, z], [0.075, 0.04, 0.075]),
  ]);
}

/** Parts closing one rectangular opening, in a local frame: x along the opening, z = 0 its plane. */
function closure(kind: SideClosure, length: number, height: number): Part[] {
  const parts: Part[] = [];
  if (kind === 'none' || length <= 0.05) return parts;
  if (kind === 'zip-screen') {
    parts.push(boxFrom('structure', [-length / 2, height - 0.11, -0.055], [length, 0.11, 0.11]));
    parts.push(boxFrom('zip', [-length / 2 + 0.01, 0.05, -0.004], [length - 0.02, height - 0.16, 0.008]));
    parts.push(boxFrom('structure', [-length / 2 + 0.01, 0.01, -0.02], [length - 0.02, 0.04, 0.04]));
  } else if (kind === 'glass') {
    const panels = Math.max(2, Math.round(length / 0.95));
    const w = length / panels;
    parts.push(boxFrom('structure', [-length / 2, 0, -0.04], [length, 0.04, 0.08]));
    parts.push(boxFrom('structure', [-length / 2, height - 0.05, -0.04], [length, 0.05, 0.08]));
    for (let i = 0; i < panels; i++) {
      // Panels alternate between two sliding tracks.
      const track = i % 2 === 0 ? -0.018 : 0.018;
      const x0 = -length / 2 + i * w;
      parts.push(boxFrom('glass', [x0 + 0.02, 0.04, track - 0.005], [w - 0.04, height - 0.09, 0.01]));
      parts.push(boxFrom('structure', [x0, 0.04, track - 0.012], [0.025, height - 0.09, 0.024]));
      parts.push(boxFrom('structure', [x0 + w - 0.025, 0.04, track - 0.012], [0.025, height - 0.09, 0.024]));
    }
  } else {
    // Horizontal slat screen ("claustra").
    const slat = 0.08;
    const count = Math.max(1, Math.floor((height - 0.1) / 0.15));
    const ys = spread(0.1 + slat / 2, height - 0.06 - slat / 2, count);
    for (const y of ys) parts.push(box('structure', [0, y, 0], [length, slat, 0.025]));
    const stiles = Math.max(2, Math.ceil(length / 1.5) + 1);
    for (const x of spread(-length / 2 + 0.02, length / 2 - 0.02, stiles)) {
      parts.push(boxFrom('structure', [x - 0.02, 0, -0.03], [0.04, height, 0.03]));
    }
  }
  return parts;
}

function placeClosure(parts: Part[], side: PergolaSide, at: { x: number; z: number }): Part[] {
  if (side === 'front' || side === 'back') {
    return parts.map((part) => ({ ...part, p: [part.p[0] + at.x, part.p[1], part.p[2] + at.z] }));
  }
  // Left / right: the opening runs along Z.
  return parts.map((part) => ({
    ...part,
    p: [at.x + part.p[2], part.p[1], at.z + part.p[0]],
    s: [part.s[2], part.s[1], part.s[0]],
  }));
}

export function buildPergola(p: ResolvedPergola): SceneModel {
  const frame = pergolaFrame(p);
  const { section: ps } = frame;
  const bh = PERGOLA.beamHeight;
  const W = p.width;
  const D = p.depth;
  const H = p.height;
  const wood = p.roof === 'wood';
  const parts: Part[] = [];

  /* Site: slab and facade. */
  const walled = p.mount === 'wall';
  const zBack = walled ? 0 : -0.4;
  // On pads there is no floor: the lawn comes up to the level of the posts.
  const pads = p.base === 'pads';
  if (p.base === 'terrace') parts.push(boxFrom('slab', [-W / 2 - 0.4, -GROUND_DROP, zBack], [W + 0.8, GROUND_DROP, D + 0.4 - zBack]));
  else if (p.base === 'slab') parts.push(...tagged('sol', castSlab({ x0: -W / 2 - 0.4, x1: W / 2 + 0.4, z0: zBack, z1: D + 0.4 })));
  else for (const post of frame.posts) parts.push(...tagged('sol', [boxFrom('new-slab', [post.x - 0.24, -0.2, post.z - 0.24], [0.48, 0.235, 0.48])]));
  if (walled) {
    parts.push(
      ...facade({
        x0: -W / 2 - 2.2,
        x1: W / 2 + 2.2,
        height: H + bh + 0.85,
        opening: { x: 0, width: Math.min(2.4, W - 0.9), height: 2.12 },
      }),
    );
  }

  /* Posts and perimeter beams. */
  for (const post of frame.posts) parts.push(boxFrom('structure', [post.x - ps / 2, 0, post.z - ps / 2], [ps, H, ps]));
  const yBeam = H + bh / 2;
  parts.push(box('structure', [0, yBeam, D - ps / 2], [W, bh, ps]));
  parts.push(box('structure', [0, yBeam, ps / 2], [W, bh, ps]));
  for (const x of frame.beamXs) parts.push(box('structure', [x, yBeam, D / 2], [ps, bh, D - 2 * ps]));

  /* Roof. */
  const bayCentres = frame.beamXs.slice(0, -1).map((x, i) => (x + (frame.beamXs[i + 1] ?? x)) / 2);
  const inner = frame.bayInnerWidth;
  if (p.roof === 'louvers') {
    const layout = louverLayout(frame.innerDepth, ps);
    // Negative pitch: the front edge of each louver rises, so the gaps face the garden.
    const a = -p.louverAngle * DEG;
    const t = PERGOLA.louverThickness;
    for (const cx of bayCentres) {
      layout.zs.forEach((z, i) => {
        parts.push(box('louver', [cx, yBeam, z], [inner - 0.01, t, layout.chord], [a, 0, 0]));
        if (p.led && i % 3 === 1) {
          // Strip under the louver: it follows the rotation.
          const d = t / 2 + 0.004;
          parts.push(
            box('led', [cx, yBeam - d * Math.cos(a), z - d * Math.sin(a)], [inner - 0.2, 0.008, 0.03], [a, 0, 0]),
          );
        }
      });
    }
  } else if (p.roof === 'fixed') {
    for (const cx of bayCentres) {
      const strips = Math.max(1, Math.round(inner / 0.9));
      const sw = inner / strips;
      for (let i = 0; i < strips; i++) {
        const x0 = cx - inner / 2 + i * sw;
        parts.push(boxFrom('roof-panel', [x0 + 0.004, H + bh - 0.09, ps], [sw - 0.008, 0.06, frame.innerDepth]));
      }
    }
  } else if (p.roof === 'canvas') {
    const segments = Math.max(2, Math.round(frame.innerDepth / 0.55));
    const seg = frame.innerDepth / segments;
    const f = p.canvasDeployed;
    // Each segment hangs as a shallow V between two cross bars; retracting folds it deeper.
    const tilt = Math.acos(Math.max(0.05, f) * 0.985);
    const half = seg / 2;
    const run = half * Math.cos(tilt);
    const drop = half * Math.sin(tilt);
    const yTop = H + bh - 0.05;
    for (const cx of bayCentres) {
      for (let i = 0; i <= segments; i++) {
        const z = ps + i * 2 * run;
        parts.push(box('structure', [cx, yTop + 0.015, z], [inner, 0.03, 0.03]));
        if (i === segments) break;
        parts.push(box('canvas', [cx, yTop - drop / 2, z + run / 2], [inner - 0.04, 0.008, half], [tilt, 0, 0]));
        parts.push(box('canvas', [cx, yTop - drop / 2, z + run * 1.5], [inner - 0.04, 0.008, half], [-tilt, 0, 0]));
      }
    }
  } else {
    // Wood pergola: rafters laid on the beams, overhanging at the front.
    const overhang = 0.25;
    const back = walled ? 0 : -overhang;
    for (const x of rafterPositions(W)) {
      parts.push(boxFrom('structure', [x - 0.03, H + bh, back], [0.06, 0.14, D + overhang - back]));
    }
  }

  /* LED along the beams when there is no louver to carry it. */
  if (p.led && p.roof !== 'louvers') {
    parts.push(box('led', [0, H - 0.004, D - ps - 0.02], [W - 2 * ps - 0.2, 0.008, 0.03]));
    parts.push(box('led', [0, H - 0.004, ps + 0.02], [W - 2 * ps - 0.2, 0.008, 0.03]));
  }

  if (p.heater) {
    parts.push(box('heater-body', [0, H - 0.05, ps + 0.1], [Math.min(1.1, W / 3), 0.07, 0.15]));
    parts.push(box('heater-glow', [0, H - 0.09, ps + 0.1], [Math.min(1.0, W / 3 - 0.1), 0.012, 0.09]));
  }

  if (p.sensors) parts.push(...sensorParts(W / 2 - ps / 2, H + bh, D - ps / 2));

  /* Closed sides. */
  const sideLen = D - ps - (walled ? 0 : ps);
  const sideZ = (walled ? 0 : ps) + sideLen / 2;
  parts.push(...placeClosure(closure(p.sides.left, sideLen, H), 'left', { x: -W / 2 + ps / 2, z: sideZ }));
  parts.push(...placeClosure(closure(p.sides.right, sideLen, H), 'right', { x: W / 2 - ps / 2, z: sideZ }));
  parts.push(...placeClosure(closure(p.sides.front, W - 2 * ps, H), 'front', { x: 0, z: D - ps / 2 }));
  parts.push(...placeClosure(closure(p.sides.back, W - 2 * ps, H), 'back', { x: 0, z: ps / 2 }));

  const materials: Record<string, MaterialSpec> = {
    ...pick(['slab', 'glass', ...(walled ? ['wall', 'plinth', 'roof-edge', 'window-frame', 'window'] : [])]),
    ...CLOSURE_MATERIALS,
    ...FLOOR_MATERIALS,
    structure: structureMaterial(p.color, wood ? 'wood' : 'metal'),
    louver: structureMaterial(p.color, 'metal'),
  };

  const top = H + bh + (wood ? 0.2 : 0.05);
  return {
    parts,
    polys: [],
    materials,
    focus: { min: [-W / 2 - 0.15, 0, walled ? -0.1 : -0.15], max: [W / 2 + 0.15, top, D + 0.3] },
    bounds: walled
      ? { min: [-W / 2 - 2.5, -GROUND_DROP, -HOUSE_DEPTH - 0.3], max: [W / 2 + 2.5, H + bh + 1.0, D + 0.5] }
      : { min: [-W / 2 - 0.5, -GROUND_DROP, -0.5], max: [W / 2 + 0.5, top, D + 0.5] },
    ground: { color: SITE_COLORS.lawn, y: pads ? 0 : -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    ...(walled ? { maxAzimuth: 100 } : {}),
  };
}
