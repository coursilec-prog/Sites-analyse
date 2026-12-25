/**
 * `extension`: the existing house in muted tones (rendered walls, tiled two-face roof) and the new
 * volume in its cladding — vertical timber boards or white render — with its roof (flat behind a
 * parapet, single metal face, or tiled two faces), its bays in dark frames, a sectional door for a
 * garage, glass walls for a glazed room. A timber-frame house stands on its own.
 */
import type { Box3, ExtensionLayout } from '../layout/volume';
import { VOLUME, extensionLayout } from '../layout/volume';
import type { RoofFace } from '../layout/roof-faces';
import type { ResolvedExtension } from '../params';
import { GROUND_DROP, SITE_COLORS, pick } from './common';
import type { MaterialSpec, Part, PolyPart, SceneModel, Vec3 } from './parts';
import { box, boxFrom } from './parts';
import { courses, facePoly, gableTriangle, segmentBox } from './roof-parts';

const solid = (color: string, roughness = 0.85, shadow = true): MaterialSpec => ({
  kind: 'solid',
  color,
  roughness,
  castShadow: shadow,
  receiveShadow: true,
});

const MATERIALS: Record<string, MaterialSpec> = {
  'house-roof': solid('#a65b40', 0.85),
  'house-ridge': solid('#7d412d', 0.85),
  'new-roof': solid('#7c848a', 0.5),
  /* tiled two-face roof of the new volume: its own names, so that it lifts and lands with it, not with the house */
  'new-roof-tiles': solid('#a65b40', 0.85),
  'new-roof-ridge': solid('#7d412d', 0.85),
  'new-roof-seam': solid('#9da5ab', 0.45, false),
  cladding: solid('#b78d5f', 0.85),
  'cladding-board': solid('#9b7048', 0.85),
  render: { kind: 'solid', color: '#f5f3ee', roughness: 0.95, castShadow: true, receiveShadow: true, grain: 'stucco' },
  coping: solid('#5d6268', 0.5),
  'bay-frame': solid('#3a3f44', 0.45),
  'sectional-door': solid('#d9dbdc', 0.5),
  'flat-membrane': solid('#6d7176', 0.95, false),
  'entrance-door': solid('#5b4636', 0.7),
  floor: solid('#cfcbc2', 0.95, false),
};

const BOARD = { spacing: 0.24, width: 0.07, depth: 0.025 };

type Facade = 'front' | 'right' | 'back' | 'left';

/** Openings of a facade, along it (a0..a1) and in height (y0..y1). */
interface Opening {
  side: Facade;
  /** Entrance door (solid leaf) instead of glazing. */
  door?: boolean;
  a0: number;
  a1: number;
  y0: number;
  y1: number;
}

/** Vertical boards over a facade of the box, around its openings. */
function boards(parts: Part[], v: Box3, side: Facade, openings: Opening[]): void {
  const along = side === 'front' || side === 'back' ? [v.x0, v.x1] : [v.z0, v.z1];
  const [a0, a1] = along as [number, number];
  const own = openings.filter((o) => o.side === side);
  for (let a = a0 + BOARD.spacing / 2; a < a1 - 0.03; a += BOARD.spacing) {
    let pieces: Array<[number, number]> = [[v.y0 === 0 ? 0.3 : v.y0, v.y1 - 0.02]];
    for (const o of own) {
      if (a < o.a0 - BOARD.width / 2 || a > o.a1 + BOARD.width / 2) continue;
      pieces = pieces.flatMap(([y0, y1]): Array<[number, number]> => {
        const out: Array<[number, number]> = [];
        if (o.y0 - y0 > 0.05) out.push([y0, Math.min(y1, o.y0)]);
        if (y1 - o.y1 > 0.05) out.push([Math.max(y0, o.y1), y1]);
        return o.y1 <= y0 || o.y0 >= y1 ? [[y0, y1]] : out;
      });
    }
    for (const [y0, y1] of pieces) {
      const h = y1 - y0;
      const y = (y0 + y1) / 2;
      const d = BOARD.depth / 2;
      if (side === 'front') parts.push(box('cladding-board', [a, y, v.z1 + d], [BOARD.width, h, BOARD.depth]));
      else if (side === 'back') parts.push(box('cladding-board', [a, y, v.z0 - d], [BOARD.width, h, BOARD.depth]));
      else if (side === 'right') parts.push(box('cladding-board', [v.x1 + d, y, a], [BOARD.depth, h, BOARD.width]));
      else parts.push(box('cladding-board', [v.x0 - d, y, a], [BOARD.depth, h, BOARD.width]));
    }
  }
}

/** Frame and glazing materials: white frames on the existing house, dark ones on the new work. */
interface Joinery {
  frame: string;
  pane: string;
}
const OLD: Joinery = { frame: 'window-frame', pane: 'window' };
const NEW: Joinery = { frame: 'bay-frame', pane: 'glass' };

/** Opening with a frame proud of the facade and glass in it (and a mullion for a sliding bay). */
function opening(parts: Part[], v: Box3, o: Opening, joinery: Joinery, mullion: boolean): void {
  const w = o.a1 - o.a0;
  const h = o.y1 - o.y0;
  const a = (o.a0 + o.a1) / 2;
  const y = (o.y0 + o.y1) / 2;
  const f = 0.07;
  const out = (depth: number): Vec3 =>
    o.side === 'front' ? [a, y, v.z1 + depth] : o.side === 'back' ? [a, y, v.z0 - depth] : o.side === 'right' ? [v.x1 + depth, y, a] : [v.x0 - depth, y, a];
  const across = o.side === 'front' || o.side === 'back';
  const size = (sa: number, sy: number, sd: number): Vec3 => (across ? [sa, sy, sd] : [sd, sy, sa]);
  if (o.door) {
    parts.push(box('entrance-door', out(0.03), size(w, h, 0.06)));
    return;
  }
  parts.push(box(joinery.frame, out(0.04), size(w, h, 0.08)));
  parts.push(box(joinery.pane, out(0.085), size(w - 2 * f, h - 2 * f, 0.02)));
  if (mullion) parts.push(box(joinery.frame, out(0.1), size(f, h - 2 * f, 0.02)));
}

/** Facade windows and the entrance of a plain building (the existing house, the timber house). */
function plainOpenings(v: Box3, storeys: number, door: boolean, skipRight: boolean): Opening[] {
  const out: Opening[] = [];
  const width = v.x1 - v.x0;
  const count = Math.max(1, Math.floor(width / 3));
  for (let s = 0; s < storeys; s++) {
    const y = v.y0 + s * VOLUME.storey;
    for (let i = 0; i < count; i++) {
      const x = v.x0 + (width * (i + 0.5)) / count;
      if (door && s === 0 && i === 0) out.push({ side: 'front', door: true, a0: x - 0.47, a1: x + 0.47, y0: y, y1: y + 2.1 });
      else out.push({ side: 'front', a0: x - 0.55, a1: x + 0.55, y0: y + 0.9, y1: y + 2.2 });
    }
    if (!skipRight) out.push({ side: 'right', a0: -0.55, a1: 0.55, y0: y + 0.9, y1: y + 2.2 });
  }
  return out;
}

/** Roof faces of a new or existing volume, with the covering material and its lines. */
function roofParts(parts: Part[], polys: PolyPart[], faces: RoofFace[], mat: string, seams: boolean): void {
  for (const face of faces) {
    polys.push(facePoly(face, mat, -VOLUME.structure, VOLUME.structure + VOLUME.cover));
    if (seams) parts.push(...courses(face, 'new-roof-seam', { kind: 'seams', spacing: 0.5, top: VOLUME.cover }));
  }
}

/** Flat roof behind a parapet; `open` leaves out the side against the house (x0). */
function flatRoof(parts: Part[], v: Box3, wall: string, attached: boolean): void {
  const q = VOLUME.parapet;
  const t = 0.18;
  const w = v.x1 - v.x0;
  const d = v.z1 - v.z0;
  const cx = (v.x0 + v.x1) / 2;
  const cz = (v.z0 + v.z1) / 2;
  parts.push(box('flat-membrane', [cx, v.y1 + 0.04, cz], [w - 0.02, 0.08, d - 0.02]));
  const runs: Array<[number, number, number, number]> = [
    [cx, v.z1 - t / 2, w, t],
    [cx, v.z0 + t / 2, w, t],
    [v.x1 - t / 2, cz, t, d - 2 * t],
  ];
  if (!attached) runs.push([v.x0 + t / 2, cz, t, d - 2 * t]);
  for (const [x, z, sx, sz] of runs) {
    parts.push(box(wall, [x, v.y1 + q / 2, z], [sx, q, sz]));
    parts.push(box('coping', [x, v.y1 + q + 0.025, z], [sx + (sx > sz ? 0.04 : 0.06), 0.05, sz + (sz > sx ? 0.04 : 0.06)]));
  }
}

function walls(parts: Part[], v: Box3, mat: string): void {
  const y0 = v.y0 === 0 ? -GROUND_DROP : v.y0;
  parts.push(boxFrom(mat, [v.x0, y0, v.z0], [v.x1 - v.x0, v.y1 - y0, v.z1 - v.z0]));
  if (v.y0 === 0) parts.push(boxFrom('plinth', [v.x0 - 0.01, -GROUND_DROP, v.z0 - 0.01], [v.x1 - v.x0 + 0.02, 0.3 + GROUND_DROP, v.z1 - v.z0 + 0.02]));
}

function glazedRoom(parts: Part[], v: Box3): void {
  const w = v.x1 - v.x0;
  const d = v.z1 - v.z0;
  const h = v.y1 - v.y0;
  parts.push(boxFrom('floor', [v.x0, -GROUND_DROP, v.z0], [w, 0.12 + GROUND_DROP, d]));
  const post = 0.1;
  const sides: Array<{ side: Facade; a0: number; a1: number }> = [
    { side: 'front', a0: v.x0, a1: v.x1 },
    { side: 'right', a0: v.z0, a1: v.z1 },
    { side: 'back', a0: v.x0, a1: v.x1 },
  ];
  for (const s of sides) {
    const length = s.a1 - s.a0;
    const panels = Math.max(1, Math.round(length / 1.2));
    for (let i = 0; i <= panels; i++) {
      const a = s.a0 + (length * i) / panels;
      const at: Vec3 = s.side === 'front' ? [a, h / 2, v.z1 - post / 2] : s.side === 'back' ? [a, h / 2, v.z0 + post / 2] : [v.x1 - post / 2, h / 2, a];
      if (s.side === 'right' && (i === 0 || i === panels)) continue;
      parts.push(box('bay-frame', at, [post, h, post]));
    }
    const mid = (s.a0 + s.a1) / 2;
    if (s.side === 'right') {
      parts.push(box('glass', [v.x1 - post / 2, h / 2 + 0.06, mid], [0.02, h - 0.12, length]));
      parts.push(box('bay-frame', [v.x1 - post / 2, h - 0.08, mid], [post, 0.16, length]));
    } else {
      const z = s.side === 'front' ? v.z1 - post / 2 : v.z0 + post / 2;
      parts.push(box('glass', [mid, h / 2 + 0.06, z], [length, h - 0.12, 0.02]));
      parts.push(box('bay-frame', [mid, h - 0.08, z], [length, 0.16, post]));
    }
  }
}

export function buildExtension(p: ResolvedExtension): SceneModel {
  const L: ExtensionLayout = extensionLayout(p);
  const parts: Part[] = [];
  const polys: PolyPart[] = [];
  const v = L.volume;
  const clad = p.kind === 'timber-house' || p.cladding === 'timber' ? 'cladding' : 'render';
  const glazed = p.kind === 'glazed-room';

  /* Existing house. */
  if (L.house) {
    const h = L.house.box;
    walls(parts, h, 'wall');
    const raised = p.kind === 'raised-storey';
    for (const o of plainOpenings(h, L.house.storeys, true, !raised)) opening(parts, h, o, OLD, false);
    if (L.house.roof) {
      roofParts(parts, polys, L.house.roof.faces, 'house-roof', false);
      for (const [a, b] of L.house.roof.ridges) parts.push(segmentBox('house-ridge', [a[0], a[1] + 0.09, a[2]], [b[0], b[1] + 0.09, b[2]], 0.26, 0.1));
    }
  }

  /* New volume. */
  const attached = p.kind === 'ground-floor' || p.kind === 'garage' || glazed;
  const openings: Opening[] = L.bays.map((b) => ({ side: b.side, a0: b.at - b.width / 2, a1: b.at + b.width / 2, y0: b.y, y1: b.y + b.height }));
  if (p.kind === 'timber-house') openings.push(...plainOpenings(v, L.storeys, true, false));
  const door = L.door ? { side: 'front' as const, a0: L.door.at - L.door.width / 2, a1: L.door.at + L.door.width / 2, y0: 0, y1: L.door.height } : null;

  if (glazed) {
    glazedRoom(parts, v);
  } else {
    walls(parts, v, clad);
    if (clad === 'cladding') {
      const sides: Facade[] = attached ? ['front', 'right', 'back'] : ['front', 'right', 'back', 'left'];
      for (const side of sides) boards(parts, v, side, door ? [...openings, door] : openings);
    }
    L.bays.forEach((bay, i) => opening(parts, v, openings[i]!, NEW, bay.wide));
    for (const o of openings.slice(L.bays.length)) opening(parts, v, o, NEW, false);
    if (L.door) {
      const d = L.door;
      parts.push(box('sectional-door', [d.at, d.height / 2, v.z1 + 0.03], [d.width, d.height, 0.05]));
      for (let i = 1; i < 4; i++) parts.push(box('coping', [d.at, (d.height * i) / 4, v.z1 + 0.06], [d.width - 0.04, 0.025, 0.01]));
    }
  }

  /* Its roof. */
  const edge = glazed ? 'bay-frame' : clad;
  if (!L.roof) {
    flatRoof(parts, v, edge, attached);
  } else {
    const tiles = p.roof === 'gable';
    roofParts(parts, polys, L.roof.faces, tiles ? 'new-roof-tiles' : 'new-roof', !tiles);
    if (tiles) for (const [a, b] of L.roof.ridges) parts.push(segmentBox('new-roof-ridge', [a[0], a[1] + 0.09, a[2]], [b[0], b[1] + 0.09, b[2]], 0.26, 0.1));
    if (p.roof === 'shed' && !attached) {
      const rise = (v.z1 - v.z0) * Math.tan((L.roofPitch * Math.PI) / 180) - VOLUME.structure / Math.cos((L.roofPitch * Math.PI) / 180);
      if (rise > 0.05) parts.push(box(edge, [(v.x0 + v.x1) / 2, v.y1 + rise / 2, v.z0 + 0.1], [v.x1 - v.x0 - 0.4, rise, 0.2]));
    }
  }
  for (const g of L.houseGables) if (g.apex[1] - g.a[1] > 0.05) polys.push(gableTriangle('wall', g.a, g.b, g.apex, g.inside));
  for (const g of L.gables) if (g.apex[1] - g.a[1] > 0.05) polys.push(gableTriangle(glazed ? 'glass' : clad, g.a, g.b, g.apex, g.inside));

  const roofs = [L.house?.roof, L.roof].filter((r) => r != null);
  const top = Math.max(v.y1 + (L.roof ? 0 : VOLUME.parapet + 0.05), L.house ? L.house.box.y1 : 0, ...roofs.map((r) => r.ridgeHeight + 0.2));
  const xs = [v.x0, v.x1, ...(L.house ? [L.house.box.x0, L.house.box.x1] : [])];
  const zs = [v.z0, v.z1, ...(L.house ? [L.house.box.z0, L.house.box.z1] : [])];
  const o = 0.4;
  const min: Vec3 = [Math.min(...xs) - o, 0, Math.min(...zs) - o];
  const max: Vec3 = [Math.max(...xs) + o, top, Math.max(...zs) + o];
  const materials: Record<string, MaterialSpec> = { ...pick(['wall', 'plinth', 'glass', 'window-frame', 'window']), ...MATERIALS };
  if (p.greenRoof) materials['flat-membrane'] = solid('#8fa862', 1, false);
  return {
    parts,
    polys,
    materials,
    focus: { min, max },
    bounds: { min: [min[0] - 1, -GROUND_DROP, min[2] - 1], max: [max[0] + 1, top + 0.3, max[2] + 1.5] },
    ground: { color: SITE_COLORS.lawn, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    view: { azimuth: 32, polar: 62 },
  };
}
