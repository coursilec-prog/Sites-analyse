/**
 * `floorplan`: the rooms of an air-to-air heat pump or air conditioning project, as a model cut at
 * 1,1 m (no ceiling), seen from above at three quarters. Indoor units on the back walls (wall or
 * console units), in the ceiling (cassettes) or one hidden unit with an outlet per room (ducted);
 * outdoor units on the right, on the ground, the wall, a balcony or the roof; refrigerant lines in
 * a white trunking, or copper drawn on the wall tops when they run inside the walls.
 */
import { FLOORPLAN, floorplanLayout } from '../layout/floorplan';
import type { Point3 } from '../layout/floorplan';
import type { ResolvedFloorplan } from '../params';
import { GROUND_DROP, SITE_COLORS, pick } from './common';
import { ENERGY_MATERIALS } from './energy';
import type { MaterialSpec, Part, SceneModel } from './parts';
import { box, boxFrom, cylinder } from './parts';

export const FLOORPLAN_MATERIALS: Record<string, MaterialSpec> = {
  'floor-alt': { kind: 'solid', color: '#d8c4a6', roughness: 0.8, receiveShadow: true },
  'unit-dark': { kind: 'solid', color: '#3a3f44', roughness: 0.4, castShadow: true, receiveShadow: true },
  trunking: { kind: 'solid', color: '#f7f6f1', roughness: 0.5, castShadow: true },
  duct: { kind: 'solid', color: '#b9bec2', roughness: 0.6, castShadow: true },
  grille: { kind: 'solid', color: '#6b737a', roughness: 0.6 },
  // What carries the outdoor unit on its wall: it comes and leaves with it.
  bracket: { kind: 'solid', color: '#4a4f55', roughness: 0.5, castShadow: true },
  // Piece of roof carrying the outdoor unit, see-through so that the room below stays readable.
  roof: { kind: 'translucent', color: '#7b6f68', opacity: 0.55 },
};

/** Axis-aligned segment of square section between two points. */
function segment(mat: string, a: Point3, b: Point3, section: number): Part {
  return box(mat, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [
    Math.abs(b[0] - a[0]) + section,
    Math.abs(b[1] - a[1]) + section,
    Math.abs(b[2] - a[2]) + section,
  ]);
}

function polyline(mat: string, points: readonly Point3[], section: number): Part[] {
  const parts: Part[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point3;
    const b = points[i] as Point3;
    if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]) < 1e-3) continue;
    parts.push(segment(mat, a, b, section));
  }
  return parts;
}

export function buildFloorplan(p: ResolvedFloorplan): SceneModel {
  const L = floorplanLayout(p);
  const t = FLOORPLAN.wall;
  const H = FLOORPLAN.cutHeight;
  const parts: Part[] = [];

  /* Slab under each row, then the floor of each room in two alternating tints. */
  for (const row of L.rows) {
    parts.push(boxFrom('pad', [row.x0 - t, -GROUND_DROP, row.z0 - t], [row.x1 - row.x0 + 2 * t, GROUND_DROP + 0.02, row.z1 - row.z0 + 2 * t]));
  }
  for (const room of L.rooms) {
    parts.push(boxFrom(room.index % 2 === 0 ? 'floor' : 'floor-alt', [room.x0 + t / 2, 0.02, room.z0 + t / 2], [room.x1 - room.x0 - t, 0.03, room.z1 - room.z0 - t]));
  }

  /* Walls, each segment once: lines along X between rows, partitions along Z. */
  const wallAlongX = (z: number, x0: number, x1: number): void => {
    parts.push(boxFrom('wall', [x0 - t / 2, -GROUND_DROP, z - t / 2], [x1 - x0 + t, H + GROUND_DROP, t]));
    parts.push(boxFrom('wall-cap', [x0 - t / 2 - 0.01, H, z - t / 2 - 0.01], [x1 - x0 + t + 0.02, 0.03, t + 0.02]));
  };
  const wallAlongZ = (x: number, z0: number, z1: number): void => {
    parts.push(boxFrom('wall', [x - t / 2, -GROUND_DROP, z0], [t, H + GROUND_DROP, z1 - z0]));
    parts.push(boxFrom('wall-cap', [x - t / 2 - 0.01, H, z0], [t + 0.02, 0.03, z1 - z0]));
  };
  L.rows.forEach((row, index) => {
    const previous = L.rows[index - 1];
    wallAlongX(row.z0, row.x0, previous ? Math.max(previous.x1, row.x1) : row.x1);
    wallAlongZ(row.x0, row.z0, row.z1);
    for (const room of row.rooms) wallAlongZ(room.x1, row.z0, row.z1);
  });
  const last = L.rows[L.rows.length - 1];
  if (last) wallAlongX(last.z1, last.x0, last.x1);

  /* Indoor units. */
  const body = p.darkUnits ? 'unit-dark' : 'appliance';
  for (const u of L.indoor) {
    parts.push(box(body, [u.x, u.y, u.z], [u.width, u.height, u.depth]));
    if (p.unitKind === 'wall') parts.push(box('appliance-trim', [u.x, u.y - u.height / 2 + 0.04, u.z + u.depth / 2 + 0.005], [u.width - 0.08, 0.025, 0.01]));
    else if (p.unitKind === 'console') parts.push(box('appliance-trim', [u.x, u.y + u.height / 2 - 0.08, u.z + u.depth / 2 + 0.005], [u.width - 0.1, 0.06, 0.01]));
    else parts.push(box('grille', [u.x, u.y + u.height / 2 + 0.004, u.z], [0.4, 0.008, 0.4]));
  }
  if (L.ducted) {
    const d = L.ducted;
    parts.push(box('appliance', [d.unit.x, d.unit.y, d.unit.z], [d.unit.width, d.unit.height, d.unit.depth]));
    for (const [a, b] of d.ducts) parts.push(segment('duct', a, b, 0.22));
    for (const o of d.outlets) parts.push(box('grille', [o.x, o.y, o.z], [o.width, o.height, o.depth]));
  }

  /* Outdoor units, with their pad, brackets, balcony or roof slab. */
  for (const u of L.outdoor) {
    parts.push(box('unit', [u.x, u.y + u.height / 2, u.z], [u.depth, u.height, u.width]));
    for (let i = 0; i < u.fans; i++) {
      const y = u.y + (u.fans === 1 ? u.height / 2 : 0.31 + i * 0.58);
      parts.push(cylinder('fan', [u.x + u.depth / 2 + 0.01, y, u.z + 0.06], [0.46, 0.02, 0.46], [0, 0, Math.PI / 2]));
    }
    if (p.outdoor === 'ground') parts.push(box('pad', [u.x, 0.05, u.z], [u.depth + 0.3, 0.1, u.width + 0.3]));
    if (p.outdoor === 'wall') {
      for (const dz of [-0.3, 0.3]) parts.push(box('bracket', [u.x - 0.04, u.y - 0.03, u.z + dz], [u.depth + 0.2, 0.05, 0.04]));
    }
  }
  for (const b of L.balconies) {
    parts.push(boxFrom('pad', [b.x0, 0, b.z0], [b.x1 - b.x0, 0.12, b.z1 - b.z0]));
    parts.push(boxFrom('railing', [b.x1 - 0.05, 0.98, b.z0], [0.05, 0.05, b.z1 - b.z0]));
    for (const z of [b.z0, b.z1 - 0.05]) parts.push(boxFrom('railing', [b.x0, 0.98, z], [b.x1 - b.x0, 0.05, 0.05]));
    const posts = Math.max(2, Math.round((b.z1 - b.z0) / 0.5) + 1);
    for (let i = 0; i < posts; i++) {
      const z = b.z0 + 0.025 + (i * (b.z1 - b.z0 - 0.05)) / (posts - 1);
      parts.push(box('railing', [b.x1 - 0.025, 0.56, z], [0.03, 0.84, 0.03]));
    }
  }
  for (const s of L.roofSlabs) parts.push(box('roof', [s.x, s.y - s.height / 2, s.z], [s.depth, s.height, s.width]));

  /* Refrigerant lines. */
  const run = p.concealedLines ? 'pipe' : 'trunking';
  const section = p.concealedLines ? 0.04 : 0.08;
  for (const r of L.runs) {
    parts.push(...polyline(p.unitKind === 'ducted' ? 'pipe' : run, r.inside, p.unitKind === 'ducted' ? 0.05 : section));
    for (const [a, b] of r.stubs) parts.push(segment(run, a, b, section));
    parts.push(...polyline(run, r.outside, section));
  }

  const right = Math.max(
    L.x1 + t,
    ...L.outdoor.map((u) => u.x + u.depth / 2 + 0.05),
    ...L.balconies.map((b) => b.x1),
  );
  const top = p.outdoor === 'roof' ? FLOORPLAN.roofY + 1.3 : L.ducted ? H + 0.5 : H;
  return {
    parts,
    polys: [],
    materials: { ...pick(['wall']), ...ENERGY_MATERIALS, ...FLOORPLAN_MATERIALS },
    focus: { min: [L.x0 - t, 0, L.z0 - t], max: [right + 0.2, top, L.z1 + t] },
    bounds: { min: [L.x0 - 0.6, -GROUND_DROP, L.z0 - 0.6], max: [right + 0.6, top + 0.2, L.z1 + 0.8] },
    ground: { color: p.housing === 'apartment' ? SITE_COLORS.slab : SITE_COLORS.lawn, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    view: { azimuth: 28, polar: 50 },
    front: { polar: 44 },
  };
}
