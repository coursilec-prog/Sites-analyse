import type { ResolvedCarport } from '../params';
import { SOLAR_MODULE, VEHICLES, carportFrame, carportHeightAt, carportRoof, solarLayout, spread } from '../layout/frame';
import { VEHICLE_MATERIALS, vehicleParts } from './car';
import type { Plan } from './common';
import { FLOOR_MATERIALS, GLOW, GROUND_DROP, HOUSE_DEPTH, SITE_COLORS, castSlab, glow, lighter, pavedYard, pick, sideWall, structureMaterial } from './common';
import type { MaterialSpec, Part, SceneModel, Vec3 } from './parts';
import { DEG, box, boxFrom, placeParts, wedge, tagged } from './parts';
import { gutterParts } from './roof-parts';

const ROOF_MATERIALS: Record<string, MaterialSpec> = {
  gravel: { kind: 'solid', color: SITE_COLORS.gravel, roughness: 1, receiveShadow: true },
  polycarbonate: { kind: 'translucent', color: '#dfe8ec', opacity: 0.55, castShadow: true },
  'roof-steel': { kind: 'solid', color: '#5d646b', roughness: 0.55, castShadow: true, receiveShadow: true },
  'roof-core': { kind: 'solid', color: '#ecdfb4', roughness: 0.95, castShadow: true, receiveShadow: true },
  'roof-lining': { kind: 'solid', color: '#f1f1ee', roughness: 0.5, receiveShadow: true },
  led: { kind: 'emissive', color: '#fff3dc' },
  'led-case': { kind: 'solid', color: '#e9eaea', roughness: 0.5, receiveShadow: true },
  glow: GLOW,
  'pv-back': { kind: 'solid', color: '#b9bec3', roughness: 0.6, castShadow: true, receiveShadow: true },
  pv: { kind: 'solid', color: '#16233b', roughness: 0.22, castShadow: true },
};

/** Thickness of a sandwich panel. */
const SANDWICH = 0.06;

function carportFloor(floor: ResolvedCarport['floor'], plan: Plan): Part[] {
  if (floor === 'concrete') return castSlab(plan);
  if (floor === 'pavers') return pavedYard(plan);
  return [boxFrom(floor === 'yard' ? 'old-yard' : 'gravel', [plan.x0, -GROUND_DROP, plan.z0], [plan.x1 - plan.x0, GROUND_DROP, plan.z1 - plan.z0])];
}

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
  parts.push(...tagged('sol', carportFloor(p.floor, { x0: -W / 2 - 0.4, x1: W / 2 + 0.4, z0: -0.4, z1: D + 2.2 })));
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
  const { u0, u1, width: roofW, length: roofL } = carportRoof(p);
  const uMid = (u0 + u1) / 2;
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
  } else if (p.roof === 'insulated') {
    // White steel underneath, foam between, painted steel on top with ribs wider apart than a deck.
    parts.push(box('roof-lining', onRoof(uMid, L / 2, deck + 0.004), [roofW, 0.008, roofL], tilt));
    parts.push(box('roof-core', onRoof(uMid, L / 2, deck + 0.008 + SANDWICH / 2), [roofW, SANDWICH, roofL], tilt));
    const top = deck + 0.008 + SANDWICH;
    parts.push(box('roof-steel', onRoof(uMid, L / 2, top + 0.006), [roofW, 0.012, roofL], tilt));
    const ribs = Math.max(2, Math.round(roofW / 0.5) + 1);
    for (const u of spread(u0 + 0.05, u1 - 0.05, ribs)) {
      parts.push(box('roof-steel', onRoof(u, L / 2, top + 0.03), [0.09, 0.04, roofL], tilt));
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

  /* Two battens under the front beam, seen from the entrance, and the detector that lights them. */
  if (p.led) {
    const zLed = D - s - 0.1;
    const yLed = carportHeightAt(p, zLed) - 0.03;
    const length = Math.min(1.5, (W - 2 * s) * 0.32);
    for (const x of [-W / 4, W / 4]) {
      parts.push(...tagged('eclairage', [box('led-case', [x, yLed + 0.02, zLed], [length + 0.04, 0.03, 0.09]), box('led', [x, yLed - 0.005, zLed], [length, 0.03, 0.06])]));
      // The batten hangs from the slope behind the beam.
      parts.push(...tagged('eclairage', [-1, 1].map((side) => box('led-case', [x + side * length * 0.4, yLed + 0.02 + bh / 2, zLed], [0.012, bh, 0.012]))));
    }
    // What they light on the ground, between the cars and the entrance.
    for (const x of [-W / 4, W / 4]) parts.push(...tagged('eclairage', [glow(x, 0.014, D + 0.15, length + 2.2, 3.4)]));
    const [post] = f.posts.filter((q) => q.z > D / 2).sort((a, b) => b.x - a.x);
    if (post) parts.push(...tagged('eclairage', [box('led-case', [post.x, Math.min(2.05, p.height - 0.1), post.z + s / 2 + 0.03], [0.07, 0.1, 0.06])]));
  }

  /* Gutter along the rear edge, the low one, and its pipe down the right corner. */
  if (p.gutter) {
    const [, y, z] = onRoof(0, (L - roofL) / 2, deck);
    const zGutter = z - 0.06;
    // Beside the post, where it can be seen, or against it when a wall closes that side.
    const xPipe = Math.min(u1 - 0.05, W / 2 + 0.07);
    parts.push(...tagged('gouttiere', gutterParts('roof-gutter', [{ a: [u0, y, zGutter], b: [u1, y, zGutter], yaw: Math.PI }], [{ x: xPipe, z: s / 2, top: [xPipe, y, zGutter] }])));
  }

  /* Cladded sides: horizontal boards up to the low eave. */
  const board = 0.14;
  const boardYs = spread(0.1 + board / 2, p.height - board / 2 - 0.02, Math.max(2, Math.floor((p.height - 0.1) / (board + 0.012))));
  const clad = (x: number | null): void => {
    for (const y of boardYs) {
      if (x === null) parts.push(...tagged('rangement', [box('structure', [0, y, s / 2], [W - 2 * s, board, 0.025])]));
      else parts.push(...tagged('paroi', [box('structure', [x, y, D / 2], [0.025, board, D - 2 * s])]));
    }
  };
  // Triangle between the top board and the sloped beam.
  const rise = (D - 2 * s) * Math.tan(phi);
  const gable = (x: number): void => {
    parts.push(...tagged('paroi', [wedge('structure', [x, p.height + rise / 2 - 0.02, D / 2], [D - 2 * s, rise, 0.025], [0, Math.PI / 2, 0])]));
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
      ...FLOOR_MATERIALS,
      ...VEHICLE_MATERIALS,
      structure: structureMaterial(p.color, p.material === 'wood' ? 'wood' : 'metal'),
      // In the colour of the structure, like its brackets.
      'roof-gutter': { kind: 'solid', color: lighter(p.color), roughness: 0.4, castShadow: true, receiveShadow: true },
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
