/**
 * `joinery`: a two-storey house front seen nearly head-on (2.5D), with the chosen windows,
 * French windows, bays, entrance door and roller shutters. Frames are set back in the reveal,
 * leaves open inward (casement, tilt, door), slide along their rail or into the wall (pocket);
 * the inside colour shows on the inner half of every profile. Through the openings, the rooms.
 */
import { JOINERY, JOINERY_PROFILES, joineryLayout, leafMotion, unitAmount } from '../layout/joinery';
import type { JoineryUnit } from '../layout/joinery';
import type { ResolvedJoinery } from '../params';
import { GROUND_DROP, SITE_COLORS, pick, structureMaterial } from './common';
import { pierced, shade, wallWithHoles } from './interior';
import type { MaterialSpec, Part, SceneModel, Vec3 } from './parts';
import { boxFrom, box, placeParts, sphere, tagged, wedge } from './parts';

const ROOF_PITCH = 35 * (Math.PI / 180);
const EAVE = 0.45;

const JOINERY_MATERIALS: Record<string, MaterialSpec> = {
  'roof-tiles': { kind: 'solid', color: '#a65a40', roughness: 0.85, castShadow: true, receiveShadow: true },
  'interior-wall': { kind: 'solid', color: '#d9d1c4', roughness: 0.95, receiveShadow: true },
  'interior-floor': { kind: 'solid', color: '#b89a78', roughness: 0.8, receiveShadow: true },
  'stone-sill': { kind: 'solid', color: '#dcd6cb', roughness: 0.8, castShadow: true, receiveShadow: true },
  'handle-steel': { kind: 'solid', color: '#9aa0a6', roughness: 0.35, metalness: 0, castShadow: true },
  'shutter-slat': { kind: 'solid', color: '#8d9096', roughness: 0.6 },
  'solar-cell': { kind: 'solid', color: '#1d2b45', roughness: 0.25 },
  shrub: { kind: 'solid', color: '#6f8f58', roughness: 0.95, castShadow: true, receiveShadow: true },
};

function finishOf(material: ResolvedJoinery['material']): 'metal' | 'wood' | 'pvc' {
  return material === 'aluminium' || material === 'mixed' ? 'metal' : material === 'wood' ? 'wood' : 'pvc';
}

/** Profile bar split in an outside half and an inside half (two-tone joinery). */
function bar(x0: number, y0: number, w: number, h: number, zFront: number, depth: number): Part[] {
  return [boxFrom('joinery-out', [x0, y0, zFront - depth / 2], [w, h, depth / 2]), boxFrom('joinery-in', [x0, y0, zFront - depth], [w, h, depth / 2])];
}

function ring(x0: number, y0: number, x1: number, y1: number, t: number, zFront: number, depth: number, bottom = t): Part[] {
  return [
    ...bar(x0, y1 - t, x1 - x0, t, zFront, depth),
    ...bar(x0, y0, x1 - x0, bottom, zFront, depth),
    ...bar(x0, y0 + bottom, t, y1 - y0 - t - bottom, zFront, depth),
    ...bar(x1 - t, y0 + bottom, t, y1 - y0 - t - bottom, zFront, depth),
  ];
}

function panes(p: ResolvedJoinery, x0: number, y0: number, x1: number, y1: number, zFront: number): Part[] {
  const count = p.glazing === 'triple' ? 3 : 2;
  const laminated = p.glazing === 'acoustic' || p.glazing === 'security';
  const parts: Part[] = [];
  for (let i = 0; i < count; i++) {
    const t = laminated && i === 0 ? 0.012 : 0.006;
    parts.push(boxFrom('glass', [x0, y0, zFront - 0.012 - i * 0.016 - t], [x1 - x0, y1 - y0, t]));
  }
  return parts;
}

/** Rotation of local parts about a horizontal axis along X through the local origin. */
function tiltParts(parts: readonly Part[], origin: Vec3, angle: number): Part[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return parts.map((part) => {
    const [x, y, z] = part.p;
    const r = part.r ?? [0, 0, 0];
    return { ...part, p: [origin[0] + x, origin[1] + y * c - z * s, origin[2] + y * s + z * c], r: [r[0] + angle, r[1], r[2]] };
  });
}

const toLocal = (parts: readonly Part[], o: Vec3): Part[] => parts.map((part) => ({ ...part, p: [part.p[0] - o[0], part.p[1] - o[1], part.p[2] - o[2]] }));

function unitParts(p: ResolvedJoinery, u: JoineryUnit): Part[] {
  const parts: Part[] = [];
  const profile = JOINERY_PROFILES[p.material];
  const f = profile.frame;
  const s = profile.sash;
  const frameFront = -JOINERY.setback;
  const frameDepth = 0.07;
  const floorStanding = u.kind !== 'window' && u.kind !== 'shutter';
  // Fixed frame (a thin threshold under floor-standing units).
  parts.push(...ring(u.x0, u.y0, u.x1, u.y1, f, frameFront, frameDepth, floorStanding ? 0.03 : f));
  const ix0 = u.x0 + f;
  const ix1 = u.x1 - f;
  const iy0 = u.y0 + (floorStanding ? 0.03 : f);
  const iy1 = u.y1 - f;
  const hingeZ = frameFront - frameDepth;
  const amount = unitAmount(u, p.motion);
  const w = u.x1 - u.x0;

  if (u.kind === 'entrance-door') {
    // Door panel around a narrow glazed strip.
    const z = hingeZ + 0.005;
    const gx0 = ix0 + (ix1 - ix0) * 0.6;
    const gx1 = gx0 + Math.min(0.18, (ix1 - ix0) * 0.22);
    const gy0 = iy0 + 0.35;
    const gy1 = iy1 - 0.35;
    const leaf: Part[] = [
      boxFrom('joinery-out', [ix0, iy0, z], [gx0 - ix0, iy1 - iy0, 0.06]),
      boxFrom('joinery-out', [gx1, iy0, z], [ix1 - gx1, iy1 - iy0, 0.06]),
      boxFrom('joinery-out', [gx0, iy0, z], [gx1 - gx0, gy0 - iy0, 0.06]),
      boxFrom('joinery-out', [gx0, gy1, z], [gx1 - gx0, iy1 - gy1, 0.06]),
      ...panes(p, gx0, gy0, gx1, gy1, z + 0.045),
    ];
    leaf.push(boxFrom('handle-steel', [ix0 + (ix1 - ix0) * 0.86, iy0 + 0.6, hingeZ + 0.065], [0.03, 1, 0.04]));
    const yaw = leafMotion(u, 0, amount).yaw;
    parts.push(...placeParts(toLocal(leaf, [ix0, 0, hingeZ]), [ix0, 0, hingeZ], yaw));
    return parts;
  }

  if (u.leaves.length === 0) {
    parts.push(...panes(p, ix0, iy0, ix1, iy1, frameFront - 0.01));
  } else {
    const count = u.leaves.length;
    u.leaves.forEach((leaf, index) => {
      let lx0 = ix0 + ((leaf.x0 - u.x0) / w) * (ix1 - ix0);
      let lx1 = ix0 + ((leaf.x1 - u.x0) / w) * (ix1 - ix0);
      const sliding = u.opening === 'sliding';
      // Sliding leaves overlap at the meeting stile, on two rails.
      if (sliding) {
        if (index > 0) lx0 -= 0.02;
        if (index < count - 1) lx1 += 0.02;
      }
      const rail = sliding && index % 2 === 0 ? -0.03 : 0;
      const front = frameFront - 0.005 + rail;
      const local: Part[] = [...ring(lx0, iy0, lx1, iy1, s, front, 0.06), ...panes(p, lx0 + s, iy0 + s, lx1 - s, iy1 - s, front)];
      const motion = leafMotion(u, index, amount);
      if (motion.yaw !== 0) {
        const hx = leaf.side === 'left' ? lx0 : lx1;
        parts.push(...placeParts(toLocal(local, [hx, 0, hingeZ]), [hx, 0, hingeZ], motion.yaw));
      } else if (motion.tilt !== 0) {
        parts.push(...tiltParts(toLocal(local, [0, iy0, hingeZ]), [0, iy0, hingeZ], motion.tilt));
      } else if (motion.slide !== 0) {
        parts.push(...local.map((part) => ({ ...part, p: [part.p[0] + motion.slide, part.p[1], part.p[2]] as Vec3 })));
      } else {
        parts.push(...local);
      }
    });
  }

  if (u.kind === 'window' || u.kind === 'shutter') {
    parts.push(boxFrom('stone-sill', [u.x0 - 0.06, u.y0 - 0.05, -0.12], [w + 0.12, 0.05, 0.2]));
  }

  if (u.shutter) {
    const h = u.y1 - u.y0;
    // The box and its guides take the colour of the frames; they come and go with the shutter.
    parts.push(...tagged('shutter', [
      boxFrom('joinery-out', [u.x0 - 0.04, u.y1, 0], [w + 0.08, 0.2, 0.2]),
      ...[u.x0 - 0.035, u.x1 - 0.005].map((x) => boxFrom('joinery-out', [x, u.y0, 0], [0.04, h, 0.07])),
    ]));
    const apron = h * p.motion.shutter;
    if (apron > 0.01) {
      parts.push(boxFrom('shutter', [u.x0 + 0.005, u.y1 - apron, 0.02], [w - 0.01, apron, 0.02]));
      for (let y = u.y1 - 0.055; y > u.y1 - apron + 0.01; y -= 0.055) parts.push(boxFrom('shutter-slat', [u.x0 + 0.005, y, 0.04], [w - 0.01, 0.006, 0.004]));
    }
    if (u.shutter === 'solar') parts.push(boxFrom('solar-cell', [u.x1 - 0.38, u.y1 + 0.03, 0.2], [0.34, 0.14, 0.012]));
    if (u.shutter === 'manual') parts.push(boxFrom('handle-steel', [u.x1 + 0.08, u.y0 + 0.9, 0.02], [0.018, u.y1 - u.y0 - 0.9 + 0.1, 0.018]));
  }
  return parts;
}

export function buildJoinery(p: ResolvedJoinery, whole = false): SceneModel {
  const L = joineryLayout(p);
  const T = JOINERY.wall;
  const D = JOINERY.houseDepth;
  const top = L.top;
  const parts: Part[] = [];
  const holes = L.units.map((u) => ({ x0: u.x0, x1: u.x1, y0: u.y0, y1: u.y1 }));

  /* Facade with its holes, plinth band, side walls with their gables, back wall. */
  if (!whole) {
    parts.push(...wallWithHoles('facade', L.x0, L.x1, 0, top, -T, T, holes));
    parts.push(boxFrom('facade', [L.x0, -GROUND_DROP, -T], [L.x1 - L.x0, GROUND_DROP, T]));
  }
  for (const unit of L.units.filter((u) => u.row === 0 && u.y0 === 0)) {
    parts.push(boxFrom('stone-sill', [unit.x0 - 0.05, -GROUND_DROP, -T], [unit.x1 - unit.x0 + 0.1, GROUND_DROP + 0.005, T + 0.06]));
  }
  parts.push(...wallWithHoles('plinth', L.x0 - 0.01, L.x1 + 0.01, -GROUND_DROP, 0.3, 0, 0.02, holes.filter((h) => h.y0 < 0.3)));
  for (const x of [L.x0, L.x1 - T]) parts.push(boxFrom('facade', [x, -GROUND_DROP, -D], [T, top + GROUND_DROP, D - T]));
  const rise = (D / 2) * Math.tan(ROOF_PITCH);
  for (const x of [L.x0, L.x1 - T]) {
    // Gable triangles: two wedges back to back, their right angle under the ridge.
    parts.push(wedge('facade', [x + T / 2, top + rise / 2, -D / 4], [D / 2, rise, T], [0, -Math.PI / 2, 0]));
    parts.push(wedge('facade', [x + T / 2, top + rise / 2, (-3 * D) / 4], [D / 2, rise, T], [0, Math.PI / 2, 0]));
  }
  parts.push(boxFrom('interior-wall', [L.x0 + T, -GROUND_DROP, -D], [L.x1 - L.x0 - 2 * T, top + GROUND_DROP, T]));

  /* Rooms behind the openings: floors, the intermediate slab, a ceiling under the roof. */
  parts.push(boxFrom('interior-floor', [L.x0 + T, -GROUND_DROP, -D + T], [L.x1 - L.x0 - 2 * T, GROUND_DROP + 0.01, D - 2 * T]));
  parts.push(boxFrom('interior-wall', [L.x0 + T, JOINERY.storey - 0.25, -D + T], [L.x1 - L.x0 - 2 * T, 0.24, D - 2 * T]));
  parts.push(boxFrom('interior-floor', [L.x0 + T, JOINERY.storey - 0.01, -D + T], [L.x1 - L.x0 - 2 * T, 0.02, D - 2 * T]));
  parts.push(boxFrom('interior-wall', [L.x0 + T, top - 0.02, -D + T], [L.x1 - L.x0 - 2 * T, 0.02, D - 2 * T]));
  // Partitions between the rooms, behind the piers.
  for (const level of [0, 1] as const) {
    const row = L.units.filter((u) => u.row === level);
    for (let i = 1; i < row.length; i++) {
      const x = ((row[i - 1] as JoineryUnit).x1 + (row[i] as JoineryUnit).x0) / 2;
      parts.push(boxFrom('interior-wall', [x - 0.05, level * JOINERY.storey, -D + T], [0.1, JOINERY.storey - 0.25, D - 2 * T - 1.6]));
    }
  }

  /* Roof: two slopes from the eaves to the ridge, overhanging the gables. */
  const run = D / 2 + EAVE;
  const slope = run / Math.cos(ROOF_PITCH);
  const roofW = L.x1 - L.x0 + 0.6;
  const yMid = top + (run / 2) * Math.tan(ROOF_PITCH) - EAVE * Math.tan(ROOF_PITCH) + 0.08;
  parts.push(box('roof-tiles', [0, yMid, EAVE - run / 2], [roofW, 0.16, slope], [ROOF_PITCH, 0, 0]));
  parts.push(box('roof-tiles', [0, yMid, -D - EAVE + run / 2], [roofW, 0.16, slope], [-ROOF_PITCH, 0, 0]));
  parts.push(box('roof-tiles', [0, top + rise + 0.12, -D / 2], [roofW, 0.14, 0.3]));

  /* Joinery. */
  for (const unit of L.units) parts.push(...unitParts(p, unit));

  /* Two shrubs at the foot of the facade. */
  parts.push(sphere('shrub', [L.x0 + 0.55, 0.35, 0.55], [0.9, 0.75, 0.9]));
  parts.push(sphere('shrub', [L.x1 - 0.55, 0.3, 0.5], [0.75, 0.6, 0.75]));

  const out = structureMaterial(p.color, finishOf(p.material));
  const inner = structureMaterial(p.innerColor, p.material === 'mixed' ? 'wood' : finishOf(p.material));
  const materials: Record<string, MaterialSpec> = {
    ...pick(['plinth', 'glass']),
    ...JOINERY_MATERIALS,
    // Plain render: the stucco grain shows seams between the strips cut around the openings.
    facade: { kind: 'solid', color: SITE_COLORS.wall, roughness: 0.95, castShadow: true, receiveShadow: true },
    'joinery-out': out,
    'joinery-in': inner,
    shutter: { kind: 'solid', color: shade(p.color, 0.9), roughness: 0.5, castShadow: true, receiveShadow: true },
  };
  const roofTop = top + rise + 0.3;
  return {
    parts,
    polys: whole ? [pierced('facade', L.x0, L.x1, -GROUND_DROP, top, -T, T, holes)] : [],
    materials,
    // The ridge stays in frame: a roof cut by the top edge reads as a cropped picture.
    focus: { min: [L.x0 - 0.3, 0, -0.3], max: [L.x1 + 0.3, top + rise + 0.2, 0.4] },
    bounds: { min: [L.x0 - 1.5, -GROUND_DROP, -D - 1], max: [L.x1 + 1.5, roofTop, 2] },
    ground: { color: SITE_COLORS.lawn, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    maxAzimuth: 55,
    view: { azimuth: 14, polar: 80 },
  };
}
