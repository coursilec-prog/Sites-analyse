/**
 * `roof`: a house with a parametric roof (two faces, hip, flat or single face) and photovoltaic
 * modules laid out on its best face with margins; on a flat roof, rows of modules on 10° frames.
 * The house turns to the facing of the equipped face; an arrow on the ground points south, the
 * camera looks at the modules.
 */
import { ROOF, roofLayout } from '../layout/roof';
import { SOLAR_MODULE } from '../layout/frame';
import type { ResolvedRoof } from '../params';
import { GROUND_DROP, SITE_COLORS, pick } from './common';
import { COVERINGS } from './roofing';
import type { MaterialSpec, Part, PolyPart, SceneModel, Vec3 } from './parts';
import { box, DEG, placeParts, wedge } from './parts';

export const ROOF_MATERIALS: Record<string, MaterialSpec> = {
  tiles: { kind: 'solid', color: '#a65b40', roughness: 0.85, castShadow: true, receiveShadow: true },
  'flat-roof': { kind: 'solid', color: '#8e9297', roughness: 0.95, receiveShadow: true },
  'pv-module': { kind: 'solid', color: '#16233b', roughness: 0.6, castShadow: true, receiveShadow: true },
  'pv-rail': { kind: 'solid', color: '#c3c8cd', roughness: 0.4, metalness: 0.6, castShadow: true },
  opening: { kind: 'solid', color: '#56616b', roughness: 0.5, receiveShadow: true },
  battery: { kind: 'solid', color: '#eceeef', roughness: 0.4, castShadow: true, receiveShadow: true },
  arrow: { kind: 'solid', color: '#c8452f', roughness: 0.7, receiveShadow: true },
};

/** Turns polygons of the house frame by `yaw` (radians) about the origin. */
function placePolys(polys: readonly PolyPart[], yaw: number): PolyPart[] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return polys.map((poly) => {
    const [x, y, z] = poly.p;
    const r = poly.r ?? [0, 0, 0];
    return { ...poly, p: [x * c + z * s, y, -x * s + z * c], r: [r[0], r[1] + yaw, r[2]] };
  });
}

export function buildRoof(p: ResolvedRoof): SceneModel {
  const L = roofLayout(p);
  const { width: W, depth: D, wallHeight: H, pan, panels } = L;
  const pitch = L.pitch * DEG;
  const t = ROOF.roofThickness;
  const house: Part[] = [];
  const polys: PolyPart[] = [];
  const key = (name: string): string => `roof-${name}-${W.toFixed(3)}-${pan.topWidth.toFixed(3)}-${pan.length.toFixed(3)}-${L.pitch}`;

  /* Walls, a door and two windows on the equipped side. */
  house.push(box('wall', [0, H / 2, 0], [W, H, D]));
  const front = D / 2 + 0.01;
  house.push(box('opening', [-W * 0.18, 1.05, front], [0.95, 2.1, 0.04]));
  for (const x of W < 7 ? [W * 0.2] : [W * 0.1, W * 0.32]) house.push(box('opening', [x, 1.45, front], [1, 1.15, 0.04]));

  /* Roof. */
  const rise = pan.length * Math.sin(pitch);
  const run = pan.length * Math.cos(pitch);
  const along = (v: number, off: number): Vec3 => [0, H + v * Math.sin(pitch) + off * Math.cos(pitch), D / 2 - v * Math.cos(pitch) + off * Math.sin(pitch)];
  if (L.shape === 'gable' || L.shape === 'shed') {
    // Equipped face: a slab whose top is the face plane, from the eave (front) up the slope.
    house.push(box('tiles', along(pan.length / 2, -t / 2), [W, t, pan.length], [pitch, 0, 0]));
    if (L.shape === 'gable') {
      const back = along(pan.length / 2, -t / 2);
      house.push(box('tiles', [0, back[1], -back[2]], [W, t, pan.length], [-pitch, 0, 0]));
      // Gable ends: two right triangles back to back on each side, sunk by the slab thickness so
      // that their slope stays inside the slabs (no flicker between coplanar faces).
      if (rise > 0.01) {
        for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) {
          house.push(wedge('wall', [x, H - t + rise / 2, run / 2], [run, rise, 0.2], [0, -90 * DEG, 0]));
          house.push(wedge('wall', [x, H - t + rise / 2, -run / 2], [run, rise, 0.2], [0, 90 * DEG, 0]));
        }
      }
    } else if (rise > 0.01) {
      // Single face rising towards the back: side fillers and a taller back wall, kept under the slab.
      for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) house.push(wedge('wall', [x, H - t + rise / 2, 0], [run, rise, 0.2], [0, -90 * DEG, 0]));
      const back = Math.max(0.01, rise - 0.2 * Math.tan(pitch) - 0.02);
      house.push(box('wall', [0, H + back / 2, -D / 2 + 0.1], [W - 0.4, back, 0.2]));
    }
  } else if (L.shape === 'hip') {
    const hipKey = key('hip');
    const trapezoid: Array<readonly [number, number]> = [
      [-W / 2, 0],
      [W / 2, 0],
      [pan.topWidth / 2, pan.length],
      [-pan.topWidth / 2, pan.length],
    ];
    const triangle: Array<readonly [number, number]> = [
      [-D / 2, 0],
      [D / 2, 0],
      [0, pan.length],
    ];
    const tilt = pitch - 90 * DEG;
    polys.push({ key: `${hipKey}-long`, mat: 'tiles', outline: trapezoid, thickness: t, p: [0, H, D / 2], r: [tilt, 0, 0] });
    polys.push({ key: `${hipKey}-long`, mat: 'tiles', outline: trapezoid, thickness: t, p: [0, H, -D / 2], r: [tilt, Math.PI, 0] });
    polys.push({ key: `${hipKey}-end`, mat: 'tiles', outline: triangle, thickness: t, p: [W / 2, H, 0], r: [tilt, Math.PI / 2, 0] });
    polys.push({ key: `${hipKey}-end`, mat: 'tiles', outline: triangle, thickness: t, p: [-W / 2, H, 0], r: [tilt, -Math.PI / 2, 0] });
  } else {
    // Flat roof: slab and parapet.
    // Inset by a centimetre: its edges stay inside the parapet instead of flickering on the facade.
    house.push(box('flat-roof', [0, H + 0.05, 0], [W - 0.02, 0.1, D - 0.02]));
    const q = ROOF.parapet;
    house.push(box('wall', [0, H + q / 2, D / 2 - 0.08], [W, q, 0.16]));
    house.push(box('wall', [0, H + q / 2, -D / 2 + 0.08], [W, q, 0.16]));
    house.push(box('wall', [W / 2 - 0.08, H + q / 2, 0], [0.16, q, D - 0.32]));
    house.push(box('wall', [-W / 2 + 0.08, H + q / 2, 0], [0.16, q, D - 0.32]));
  }

  /* Modules. */
  const thick = SOLAR_MODULE.thickness;
  if (L.shape === 'flat') {
    const tilt = ROOF.flatTilt * DEG;
    const rowWidth = panels.columns * panels.moduleU + (panels.columns - 1) * SOLAR_MODULE.gap;
    const rows = new Set<number>();
    for (const c of panels.centers) {
      const z = D / 2 - c.v;
      house.push(box('pv-module', [c.u, H + 0.1 + 0.18 + (panels.moduleV / 2) * Math.sin(tilt), z], [panels.moduleU, thick, panels.moduleV], [tilt, 0, 0]));
      rows.add(c.v);
    }
    for (const v of rows) {
      house.push(box('pv-rail', [0, H + 0.1 + 0.09, D / 2 - v - 0.35], [rowWidth, 0.18, 0.06]));
      house.push(box('pv-rail', [0, H + 0.1 + 0.03, D / 2 - v + 0.35], [rowWidth, 0.06, 0.06]));
    }
  } else {
    const lift = ROOF.rail + thick / 2;
    // On a hip face the modules sit above the extruded roof; elsewhere the slab top is the face plane.
    const base = L.shape === 'hip' ? t : 0;
    for (const c of panels.centers) {
      const [, y, z] = along(c.v, base + lift);
      house.push(box('pv-module', [c.u, y, z], [panels.moduleU, thick, panels.moduleV], [pitch, 0, 0]));
    }
  }

  /* Battery against the right side wall, near the front. */
  if (p.battery) house.push(box('battery', [W / 2 + 0.14, 0.6, D / 2 - 0.9], [0.24, 1.2, 0.7]));

  /* House turned to its facing. The arrow sits at the front right of the house, as the camera
     sees it whatever the facing, but always points south (+Z). */
  const yaw = L.yaw * DEG;
  const parts = placeParts(house, [0, 0, 0], yaw);
  const reach = Math.hypot(W, D) / 2;
  const [hx, hz] = [reach + 1.2, reach * 0.4];
  const arrowX = hx * Math.cos(yaw) + hz * Math.sin(yaw);
  const arrowZ = -hx * Math.sin(yaw) + hz * Math.cos(yaw);
  // Shaft, then the head as two right triangles laid flat, apex towards the south.
  if (p.southArrow) {
    parts.push(box('arrow', [arrowX, 0.02, arrowZ], [0.16, 0.04, 1.3]));
    parts.push(wedge('arrow', [arrowX + 0.175, 0.02, arrowZ + 0.9], [0.35, 0.5, 0.04], [90 * DEG, 0, 0]));
    parts.push(wedge('arrow', [arrowX - 0.175, 0.02, arrowZ + 0.9], [0.35, 0.5, 0.04], [-90 * DEG, 0, 180 * DEG]));
  }

  const top = L.ridgeHeight + (L.shape === 'flat' ? ROOF.parapet + 0.6 : 0.3);
  return {
    parts,
    polys: placePolys(polys, yaw),
    materials: {
      ...pick(['wall']),
      ...ROOF_MATERIALS,
      ...(p.covering ? { tiles: { ...(ROOF_MATERIALS['tiles'] as MaterialSpec), color: COVERINGS[p.covering].color, roughness: COVERINGS[p.covering].roughness } } : {}),
    },
    focus: { min: [-reach, 0, -reach], max: [reach, top, reach] },
    bounds: {
      min: [Math.min(-reach, arrowX - 0.6) - 0.8, -GROUND_DROP, Math.min(-reach, arrowZ - 0.8) - 0.8],
      max: [Math.max(reach, arrowX + 0.6) + 0.8, top + 0.2, Math.max(reach, arrowZ + 1.4) + 0.8],
    },
    ground: { color: SITE_COLORS.lawn, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    view: { azimuth: L.yaw + 28, polar: 58 },
  };
}
