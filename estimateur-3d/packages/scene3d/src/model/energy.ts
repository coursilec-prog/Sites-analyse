/**
 * Energy scenes. `house-energy`: cutaway house (front and right walls cut at sill height, no roof)
 * with the heat pump: outdoor unit on its pad, refrigerant or water lines, indoor module and
 * hot-water tank, radiators or underfloor loops, the old boiler greyed out, and the hedge of the
 * property line at the chosen distance from the outdoor unit.
 */
import { HOUSE, houseEnergyLayout } from '../layout/energy';
import { spread } from '../layout/frame';
import type { ResolvedHouseEnergy } from '../params';
import { GROUND_DROP, SITE_COLORS, pick } from './common';
import type { MaterialSpec, Part, SceneModel, Vec3 } from './parts';
import { box, boxFrom, cylinder, tagged } from './parts';

export const ENERGY_MATERIALS: Record<string, MaterialSpec> = {
  floor: { kind: 'solid', color: '#cdb594', roughness: 0.8, receiveShadow: true },
  'wall-cap': { kind: 'solid', color: '#d9cfbf', roughness: 0.9, receiveShadow: true },
  radiator: { kind: 'solid', color: '#f5f5f2', roughness: 0.45, castShadow: true, receiveShadow: true },
  loop: { kind: 'solid', color: '#d9734e', roughness: 0.6, receiveShadow: true },
  appliance: { kind: 'solid', color: '#f1f2f0', roughness: 0.4, castShadow: true, receiveShadow: true },
  'appliance-trim': { kind: 'solid', color: '#5c6670', roughness: 0.5, castShadow: true },
  'buffer-tank': { kind: 'solid', color: '#c3cfd8', roughness: 0.4, castShadow: true, receiveShadow: true },
  unit: { kind: 'solid', color: '#e9ebea', roughness: 0.45, castShadow: true, receiveShadow: true },
  fan: { kind: 'solid', color: '#2f353b', roughness: 0.6 },
  pipe: { kind: 'solid', color: '#b87333', roughness: 0.4, castShadow: true },
  pad: { kind: 'solid', color: SITE_COLORS.slab, roughness: 0.95, receiveShadow: true },
  old: { kind: 'translucent', color: '#8f969c', opacity: 0.42 },
  hedge: { kind: 'solid', color: '#5b7a48', roughness: 1, castShadow: true, receiveShadow: true },
  measure: { kind: 'emissive', color: '#fff4c2' },
  railing: { kind: 'solid', color: '#4a4f55', roughness: 0.5, castShadow: true },
};

/** Wall segment from (x0, z0) to (x1, z1), axis-aligned, of height `h`. */
function wall(x0: number, z0: number, x1: number, z1: number, h: number): Part[] {
  const t = HOUSE.wall;
  const alongX = Math.abs(z1 - z0) < 1e-6;
  const min: Vec3 = alongX ? [Math.min(x0, x1), -GROUND_DROP, z0 - t / 2] : [x0 - t / 2, -GROUND_DROP, Math.min(z0, z1)];
  const size: Vec3 = alongX ? [Math.abs(x1 - x0), h + GROUND_DROP, t] : [t, h + GROUND_DROP, Math.abs(z1 - z0)];
  const capMin: Vec3 = [min[0] - 0.01, h, min[2] - 0.01];
  const capSize: Vec3 = [size[0] + 0.02, 0.03, size[2] + 0.02];
  return [boxFrom('wall', min, size), boxFrom('wall-cap', capMin, capSize)];
}

export function buildHouseEnergy(p: ResolvedHouseEnergy): SceneModel {
  const L = houseEnergyLayout(p);
  const W = L.width;
  const D = L.depth;
  const t = HOUSE.wall;
  const H = HOUSE.wallHeight;
  const parts: Part[] = [];

  /* Slab, floor, walls: back and left full height with windows, front and right cut open. */
  parts.push(boxFrom('pad', [-W / 2 - 0.3, -GROUND_DROP, -D / 2 - 0.3], [W + 0.6, GROUND_DROP + 0.02, D + 0.6]));
  parts.push(boxFrom('floor', [-W / 2 + t / 2, 0.02, -D / 2 + t / 2], [W - t, 0.03, D - t]));
  parts.push(...wall(-W / 2, -D / 2, W / 2, -D / 2, H));
  parts.push(...wall(-W / 2, -D / 2, -W / 2, D / 2, H));
  parts.push(...wall(-W / 2, D / 2, W / 2, D / 2, HOUSE.cutHeight));
  parts.push(...wall(W / 2, -D / 2, W / 2, D / 2, HOUSE.cutHeight));
  const windowY = 1.55;
  for (const r of L.windows) {
    const onBack = r.yaw === 0;
    const pos: Vec3 = onBack ? [r.x, windowY, -D / 2 + t / 2 + 0.005] : [-W / 2 + t / 2 + 0.005, windowY, r.z];
    parts.push(box('window', pos, onBack ? [1.0, 1.1, t + 0.02] : [t + 0.02, 1.1, 1.0]));
  }
  if (L.windows.length === 0) {
    for (const x of spread(-W / 4, W / 2 - 1.5, 2)) parts.push(box('window', [x, windowY, -D / 2 + t / 2 + 0.005], [1.0, 1.1, t + 0.02]));
    for (const z of spread(-D / 4, D / 2 - 1.2, 2)) parts.push(box('window', [-W / 2 + t / 2 + 0.005, windowY, z], [t + 0.02, 1.1, 1.0]));
  }

  /* Rooms: low partitions between the windows of the back wall, with their doorways; none too narrow for a bed. */
  if (p.housing === 'house') {
    const xs = L.windows.filter((r) => r.yaw === 0).map((r) => r.x).sort((a, b) => a - b);
    const windows = xs.length > 1 ? xs : [-W / 4, W / 2 - 1.5];
    const between = windows.slice(1).map((x, i) => (x + (windows[i] as number)) / 2);
    const least = 2.35 + t;
    const free = between.filter((x) => x > Math.max(-W / 2 + 2, L.corner + 0.2) && x < W / 2 - least);
    const nearest = (target: number, of: number[]): number[] => [...of].sort((a, b) => Math.abs(a - target) - Math.abs(b - target)).slice(0, 1);
    const zMid = -D / 2 + D * 0.5;
    const door = 0.9;
    const splits = nearest(-W * 0.14, free);
    splits.push(...nearest(W * 0.2, free.filter((x) => splits.every((first) => x - first >= least))));
    splits.forEach((x, i) => {
      parts.push(...wall(x, -D / 2 + t / 2, x, zMid, HOUSE.cutHeight));
      const end = splits[i + 1] ?? W / 2 - t / 2;
      if (end - x > door + 0.6) parts.push(...wall(x + door + 0.2, zMid, end, zMid, HOUSE.cutHeight));
    });
  }

  /* Emitters. */
  for (const r of L.radiators) {
    const onBack = r.yaw === 0;
    const centre: Vec3 = onBack ? [r.x, 0.5, r.z + 0.05] : [r.x + 0.05, 0.5, r.z];
    parts.push(box('radiator', centre, onBack ? [0.9, 0.55, 0.1] : [0.1, 0.55, 0.9]));
  }
  if (p.emitters === 'underfloor') {
    const x0 = -W / 2 + t + 0.35;
    const x1 = W / 2 - t - 0.35;
    const zs = spread(-D / 2 + t + 0.5, D / 2 - t - 0.5, Math.max(4, Math.floor((D - 2 * t - 1) / 0.3) + 1));
    zs.forEach((z, i) => {
      parts.push(box('loop', [(x0 + x1) / 2, 0.055, z], [x1 - x0, 0.012, 0.045]));
      const next = zs[i + 1];
      if (next !== undefined) {
        const x = i % 2 === 0 ? x1 : x0;
        parts.push(box('loop', [x, 0.055, (z + next) / 2], [0.045, 0.012, next - z]));
      }
    });
  }

  /* Technical corner. */
  if (L.tank) {
    parts.push(cylinder('appliance', [L.tank.x, 0.9, L.tank.z], [0.6, 1.7, 0.6]));
    parts.push(cylinder('appliance-trim', [L.tank.x, 1.76, L.tank.z], [0.5, 0.04, 0.5]));
  }
  if (L.bufferTank) {
    // Smaller than the hot-water tank, on feet, with its gauge and the two lines that come out of its top.
    const { x, z } = L.bufferTank;
    parts.push(...tagged('tampon', [
      cylinder('buffer-tank', [x, 0.62, z], [0.5, 1, 0.5]),
      cylinder('appliance-trim', [x, 1.14, z], [0.4, 0.04, 0.4]),
      box('appliance-trim', [x, 0.86, z + 0.252], [0.1, 0.1, 0.012]),
      ...[-0.1, 0.1].map((at) => cylinder('pipe', [x + at, 1.29, z], [0.04, 0.28, 0.04])),
      ...[[-0.15, -0.12], [0.15, -0.12], [0, 0.17]].map(([dx = 0, dz = 0]) => cylinder('appliance-trim', [x + dx, 0.06, z + dz], [0.05, 0.12, 0.05])),
    ]));
  }
  if (L.indoorModule) {
    parts.push(box('appliance', [L.indoorModule.x, 1.25, L.indoorModule.z], [0.5, 0.8, 0.36]));
    parts.push(box('appliance-trim', [L.indoorModule.x, 1.5, L.indoorModule.z + 0.185], [0.3, 0.08, 0.01]));
  }
  if (L.oldBoiler) parts.push(box('old', [L.oldBoiler.x, 0.6, L.oldBoiler.z], [0.6, 1.2, 0.55]));
  if (L.oilTank) parts.push(cylinder('old', [L.oilTank.x, 0.6, L.oilTank.z], [1.0, 1.5, 1.0], [0, 0, Math.PI / 2]));

  /* Outdoor unit on its pad (or balcony), with the fans facing out. */
  const u = L.unit;
  const facingX = u.yaw !== 0;
  const pad: Vec3 = facingX ? [0.9, 0.12, u.width + 0.3] : [u.width + 0.3, 0.12, 0.9];
  if (!L.balcony) parts.push(box('pad', [u.x, 0.06, u.z], pad));
  const body: Vec3 = facingX ? [u.depth, u.height, u.width] : [u.width, u.height, u.depth];
  parts.push(box('unit', [u.x, u.y + u.height / 2, u.z], body));
  for (let i = 0; i < u.fans; i++) {
    const y = u.y + (u.fans === 1 ? u.height / 2 : 0.34 + i * 0.66);
    const face: Vec3 = facingX ? [u.x + u.depth / 2 + 0.01, y, u.z + 0.08] : [u.x - 0.08, y, u.z + u.depth / 2 + 0.01];
    parts.push(cylinder('fan', face, [0.5, 0.02, 0.5], facingX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]));
  }

  /*
   * Two lines (flow and return) from the back of the outdoor unit to the technical corner, along the
   * walls at skirting height: outside along the right wall for a house, along the inner walls for
   * an apartment.
   */
  const target = L.indoorModule ?? L.tank ?? { x: -W / 2 + t + 0.6, z: -D / 2 + t + 0.3 };
  const lineZ = -D / 2 + t + 0.14;
  const inner = W / 2 - t - 0.14;
  const route: Array<[number, number]> = facingX
    ? [[u.x - u.depth / 2, u.z], [W / 2 + 0.2, u.z], [W / 2 + 0.2, lineZ], [target.x, lineZ]]
    : [[u.x, u.z - u.depth / 2], [u.x, D / 2 - t - 0.14], [inner, D / 2 - t - 0.14], [inner, lineZ], [target.x, lineZ]];
  const d = 0.035;
  for (const y of [0.12, 0.19]) {
    for (let i = 1; i < route.length; i++) {
      const [x0, z0] = route[i - 1] as [number, number];
      const [x1, z1] = route[i] as [number, number];
      if (Math.abs(x1 - x0) + Math.abs(z1 - z0) < 1e-3) continue;
      parts.push(box('pipe', [(x0 + x1) / 2, y, (z0 + z1) / 2], [Math.abs(x1 - x0) + d, d, Math.abs(z1 - z0) + d]));
    }
  }

  /* Balcony, or property line with the measured distance on the ground. */
  if (L.balcony) {
    const b = L.balcony;
    parts.push(boxFrom('pad', [b.x0, 0, b.z0], [b.x1 - b.x0, 0.12, b.z1 - b.z0]));
    parts.push(boxFrom('railing', [b.x0, 0.12, b.z1 - 0.05], [b.x1 - b.x0, 0.05, 0.05]));
    parts.push(boxFrom('railing', [b.x0, 1.0, b.z1 - 0.05], [b.x1 - b.x0, 0.05, 0.05]));
    for (const x of spread(b.x0 + 0.03, b.x1 - 0.03, Math.max(2, Math.round((b.x1 - b.x0) / 0.12)))) {
      parts.push(box('railing', [x, 0.58, b.z1 - 0.025], [0.025, 0.86, 0.025]));
    }
  }
  if (L.propertyLine) {
    const x = L.propertyLine.x;
    parts.push(box('hedge', [x + 0.3, 0.7, 0], [0.6, 1.4, D + 1]));
    const x0 = u.x + u.depth / 2;
    parts.push(box('measure', [(x0 + x) / 2, 0.015, u.z], [x - x0, 0.01, 0.05]));
    for (const end of [x0, x]) parts.push(box('measure', [end, 0.015, u.z], [0.05, 0.01, 0.35]));
  }

  const right = L.propertyLine ? L.propertyLine.x + 0.7 : W / 2 + 0.4;
  const front = D / 2 + (L.balcony ? 1.6 : 0.4);
  return {
    parts,
    polys: [],
    materials: { ...pick(['wall', 'window']), ...ENERGY_MATERIALS },
    focus: { min: [-W / 2 - 0.3, 0, -D / 2 - 0.3], max: [right, H, front] },
    bounds: { min: [-W / 2 - 0.4, -GROUND_DROP, -D / 2 - 1.6], max: [right + 0.2, H + 0.1, front + 1.4] },
    ground: { color: SITE_COLORS.lawn, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    view: { azimuth: 28, polar: 58 },
    front: { polar: 50 },
  };
}
