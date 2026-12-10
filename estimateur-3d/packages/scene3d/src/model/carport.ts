import type { ResolvedCarport } from '../params';
import { VEHICLES, carportFrame, carportHeightAt, solarLayout, spread, SOLAR_MODULE } from '../layout/frame';
import { VEHICLE_MATERIALS, vehicleParts } from './car';
import { GROUND_DROP, HOUSE_DEPTH, SITE_COLORS, pick, sideWall, structureMaterial } from './common';
import type { MaterialSpec, Part, SceneModel, Vec3 } from './parts';
import { DEG, box, boxFrom, placeParts, wedge } from './parts';

const ROOF_MATERIALS: Record<string, MaterialSpec> = {
  gravel: { kind: 'solid', color: SITE_COLORS.gravel, roughness: 1, receiveShadow: true },
  polycarbonate: { kind: 'translucent', color: '#dfe8ec', opacity: 0.55, castShadow: true },
  'roof-steel': { kind: 'solid', color: '#5d646b', roughness: 0.55, castShadow: true, receiveShadow: true },
  'pv-back': { kind: 'solid', color: '#b9bec3', roughness: 0.6, castShadow: true, receiveShadow: true },
  pv: { kind: 'solid', color: '#16233b', roughness: 0.22, castShadow: true },
};

export function buildCarport(p: ResolvedCarport): SceneModel {
  const f = carportFrame(p);
  const W = p.width;
  const D = p.depth;
  const s = f.section;
  const bh = f.beamHeight;
  const phi = f.pitch * DEG;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const L = f.slopeLength;
  const parts: Part[] = [];
  const tilt: Vec3 = [-phi, 0, 0];

  /** Point of the roof: u across, v along the slope from the rear edge, h above the beam underside. */
  const onRoof = (u: number, v: number, h: number): Vec3 => [u, p.height + v * sin + h * cos, v * cos - h * sin];

  const houseLeft = p.mount !== 'freestanding';
  const wallRight = p.mount === 'between-walls';
  const frontTop = carportHeightAt(p, D) + bh + 0.15;

  /* Site. */
  parts.push(boxFrom('gravel', [-W / 2 - 0.4, -GROUND_DROP, -0.4], [W + 0.8, GROUND_DROP, D + 2.6]));
  if (houseLeft) parts.push(...sideWall(-W / 2, -1, -1.6, D + 1.6, frontTop + 0.7, HOUSE_DEPTH));
  if (wallRight) parts.push(...sideWall(W / 2, 1, -0.4, D + 0.4, frontTop + 0.25, 0.22));

  /* Posts, sloped beams on each row, level ties at the back and the front. */
  for (const post of f.posts) {
    parts.push(boxFrom('structure', [post.x - s / 2, 0, post.z - s / 2], [s, post.height + 0.02, s]));
  }
  for (const x of f.rowXs) parts.push(box('structure', onRoof(x, L / 2, bh / 2), [s, bh, L], tilt));
  for (const z of [s / 2, D - s / 2]) {
    parts.push(box('structure', [0, carportHeightAt(p, z) + bh / 2, z], [W - 2 * s, bh, s]));
  }

  /* Purlins and covering. */
  const ov = 0.15;
  const u0 = -W / 2 - (houseLeft ? 0 : ov);
  const u1 = W / 2 + (wallRight ? 0 : ov);
  const roofW = u1 - u0;
  const uMid = (u0 + u1) / 2;
  const roofL = L + 2 * ov;
  const purlin = 0.07;
  const purlins = Math.max(3, Math.ceil(L / 0.9) + 1);
  for (const v of spread(0.03, L - 0.03, purlins)) {
    parts.push(box('structure', onRoof(uMid, v, bh + purlin / 2), [roofW, purlin, 0.05], tilt));
  }
  const deck = bh + purlin;
  if (p.roof === 'polycarbonate') {
    const strips = Math.max(1, Math.round(roofW / 1.0));
    const sw = roofW / strips;
    for (let i = 0; i < strips; i++) {
      parts.push(box('polycarbonate', onRoof(u0 + (i + 0.5) * sw, L / 2, deck + 0.008), [sw - 0.04, 0.016, roofL], tilt));
    }
    for (let i = 0; i <= strips; i++) {
      parts.push(box('structure', onRoof(u0 + i * sw, L / 2, deck + 0.015), [0.045, 0.03, roofL], tilt));
    }
  } else if (p.roof === 'steel-deck') {
    parts.push(box('roof-steel', onRoof(uMid, L / 2, deck + 0.006), [roofW, 0.012, roofL], tilt));
    const ribs = Math.max(2, Math.round(roofW / 0.25) + 1);
    for (const u of spread(u0 + 0.03, u1 - 0.03, ribs)) {
      parts.push(box('roof-steel', onRoof(u, L / 2, deck + 0.028), [0.045, 0.035, roofL], tilt));
    }
  } else {
    parts.push(box('pv-back', onRoof(uMid, L / 2, deck + 0.006), [roofW, 0.012, roofL], tilt));
    const layout = solarLayout(roofW, roofL);
    for (const c of layout.centers) {
      parts.push(
        box(
          'pv',
          onRoof(uMid + c.u, L / 2 + c.v, deck + 0.012 + SOLAR_MODULE.thickness / 2),
          [layout.moduleU, SOLAR_MODULE.thickness, layout.moduleV],
          tilt,
        ),
      );
    }
  }

  /* Cladded sides: horizontal boards up to the low eave. */
  const board = 0.14;
  const boardYs = spread(0.1 + board / 2, p.height - board / 2 - 0.02, Math.max(2, Math.floor((p.height - 0.1) / (board + 0.012))));
  const clad = (x: number | null): void => {
    for (const y of boardYs) {
      if (x === null) parts.push(box('structure', [0, y, s / 2], [W - 2 * s, board, 0.025]));
      else parts.push(box('structure', [x, y, D / 2], [0.025, board, D - 2 * s]));
    }
  };
  // Triangle between the top board and the sloped beam.
  const rise = (D - 2 * s) * Math.tan(phi);
  const gable = (x: number): void => {
    parts.push(wedge('structure', [x, p.height + rise / 2 - 0.02, D / 2], [D - 2 * s, rise, 0.025], [0, Math.PI / 2, 0]));
  };
  if (p.sideWalls.left) gable(-W / 2 + s / 2);
  if (p.sideWalls.right) gable(W / 2 - s / 2);
  if (p.sideWalls.left) clad(-W / 2 + s / 2);
  if (p.sideWalls.right) clad(W / 2 - s / 2);
  if (p.sideWalls.back) clad(null);

  /* Scale vehicles, nose towards the entrance. */
  const vehicle = VEHICLES[p.vehicleKind];
  const zCar = vehicle.length + 0.6 <= D ? D / 2 : 0.3 + vehicle.length / 2;
  f.vehicleXs.forEach((x, i) => parts.push(...placeParts(vehicleParts(p.vehicleKind, i), [x, 0, zCar], 0)));

  const zFront = Math.max(D + 0.3, f.vehicles > 0 ? zCar + vehicle.length / 2 + 0.2 : 0);
  return {
    parts,
    polys: [],
    materials: {
      ...pick(houseLeft ? ['wall', 'plinth', 'roof-edge'] : []),
      ...ROOF_MATERIALS,
      ...VEHICLE_MATERIALS,
      structure: structureMaterial(p.color, p.material === 'wood' ? 'wood' : 'metal'),
    },
    focus: { min: [-W / 2 - 0.2, 0, -0.2], max: [W / 2 + 0.2, frontTop, zFront] },
    bounds: {
      min: [-W / 2 - (houseLeft ? HOUSE_DEPTH + 0.3 : 0.5), -GROUND_DROP, houseLeft ? -1.9 : -0.5],
      max: [W / 2 + 0.6, frontTop + (houseLeft ? 0.9 : 0.1), Math.max(zFront, D + (houseLeft ? 1.9 : 0.5))],
    },
    ground: { color: SITE_COLORS.lawn, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    ...(wallRight ? { view: { azimuth: 6, polar: 62 } } : {}),
  };
}
