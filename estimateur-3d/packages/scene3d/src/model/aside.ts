/**
 * What a model only shows while it builds itself, or once it is open: the pit of a pool, the layers under
 * a covering, the rooms of a house. Pure, and drawn by the staging alone (see `staging/`).
 */
import { outlineBounds, spanAt } from '../layout/roof-faces';
import type { Point2 } from '../layout/roof-faces';
import { cornersOf, rotate } from '../layout/site';
import { ROOFING } from '../layout/roofing';
import type { ResolvedParams, ResolvedRoofing } from '../params';
import type { Aside, MaterialSpec, Part, PolyPart, SceneModel, Vec3 } from './parts';
import { box, boxFrom, cylinder, placeParts, tagged } from './parts';
import { bedroom, living, table } from './studio';

const matter = (color: string, roughness: number, more: Partial<MaterialSpec> = {}): MaterialSpec => ({ kind: 'solid', color, roughness, castShadow: true, receiveShadow: true, ...more });

const MATERIALS: Record<string, MaterialSpec> = {
  lambourde: matter('#c79c69', 0.8, { surface: 'wood' }),
  plot: matter('#4b4f52', 0.8),
  'pv-rail': matter('#c3c8cd', 0.4, { metalness: 0.6 }),
  earth: matter('#8d6f52', 1),
  'inside-floor': matter('#c9a679', 0.75, { surface: 'wood', castShadow: false }),
  'inside-wall': matter('#f3ede2', 0.95),
};

/* -------------------------------------------------------------------- pit */

/** Turf left on the edge of a hole, and on the block of earth that is taken out of it. */
const TURF = 0.07;

/** The same outline, `d` metres inwards. */
function inset(outline: readonly Point2[], d: number): Point2[] {
  const at = (i: number): Point2 => outline[(i + outline.length) % outline.length] as Point2;
  const turn = outline.reduce((sum, [x, y], i) => sum + x * at(i + 1)[1] - at(i + 1)[0] * y, 0) < 0 ? -1 : 1;
  const inwards = (from: Point2, to: Point2): Point2 => {
    const [x, y] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(x, y) || 1;
    return [(-turn * y) / long, (turn * x) / long];
  };
  return outline.map((point, i): Point2 => {
    const [a, b] = [inwards(at(i - 1), point), inwards(point, at(i + 1))];
    const share = d / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]);
    return [point[0] + (a[0] + b[0]) * share, point[1] + (a[1] + b[1]) * share];
  });
}

/** The hole of a pool: earth on its sides and at the bottom, and the block of earth and turf that is taken out of it. */
function pits(model: SceneModel): { walls: PolyPart[]; plugs: PolyPart[] } {
  const walls: PolyPart[] = [];
  const plugs: PolyPart[] = [];
  const lawn = model.polys.find((poly) => poly.mat === 'lawn' && poly.holes?.length);
  if (!lawn) return { walls, plugs };
  const [x, top, z] = lawn.p;
  let low = top;
  for (const piece of [...model.parts, ...model.polys]) if (piece !== lawn) for (const corner of cornersOf(piece)) low = Math.min(low, corner[1]);
  low -= 0.05;
  (lawn.holes ?? []).forEach((outline, i) => {
    const { holes: _, ...sheet } = lawn;
    const cut = (name: string, mat: string, d: number, from: number, to: number): PolyPart => ({
      ...sheet,
      key: `${lawn.key}:${name}${i}:${to.toFixed(2)}`,
      mat,
      outline: inset(outline, d),
      thickness: from - to,
      p: [x, from, z],
    });
    walls.push({ ...cut('side', 'earth', 0, top - TURF, low), holes: [inset(outline, 0.03)] }, cut('bottom', 'earth', 0, low, low - 0.08));
    plugs.push(cut('turf', 'lawn', 0.01, top, top - TURF), cut('plug', 'earth', 0.04, top - TURF, low + 0.03));
  });
  return { walls: tagged('terre', walls), plugs: tagged('fouille', plugs) };
}

/* ----------------------------------------------------------------- layers */

interface Pieces {
  parts: Part[];
  polys: PolyPart[];
}

/** Something lying on the sheet of a roof: middle and size along its eave, up its slope and across it. */
function onSheet({ p, r = [0, 0, 0] }: PolyPart, mat: string, at: Vec3, size: Vec3): Part {
  const [x, y, z] = rotate(r, ...at);
  return box(mat, [p[0] + x, p[1] + y, p[2] + z], size, r);
}

/** The same sheet, `thickness` thick and `w` above its lower side. */
function sheetAt(sheet: PolyPart, mat: string, w: number, thickness: number): PolyPart {
  const [x, y, z] = rotate(sheet.r ?? [0, 0, 0], 0, 0, w);
  return { ...sheet, key: `${sheet.key}:${mat}`, mat, thickness, p: [sheet.p[0] + x, sheet.p[1] + y, sheet.p[2] + z] };
}

/** What the thick sheet of a covering is made of: rafters, insulation, underlay, battens, then the tiles alone. */
function underlayers(model: SceneModel, { insulation }: ResolvedRoofing): Pieces {
  const parts: Part[] = [];
  const polys: PolyPart[] = [];
  const { cover, battens, membrane, sarking, rafter } = ROOFING;
  const boards = insulation === 'sarking' ? sarking : 0;
  for (const sheet of model.polys) {
    if (sheet.mat !== 'roof-cover') continue;
    const outline = sheet.outline as Point2[];
    const { u0, u1, v1 } = outlineBounds(outline);
    const middles: number[] = [];
    for (let u = u0 + 0.35; u < u1 - 0.2; u += 0.6) {
      const span = spanAt(outline, 0, u);
      if (!span || span[1] - span[0] < 0.4) continue;
      parts.push(onSheet(sheet, 'rafter', [u, (span[0] + span[1]) / 2, rafter / 2], [0.08, span[1] - span[0] - 0.12, rafter]));
      middles.push(u);
    }
    if (insulation === 'under-rafters') {
      for (const u of middles.slice(1)) {
        const span = spanAt(outline, 0, u - 0.3);
        if (span) parts.push(onSheet(sheet, 'insulation', [u - 0.3, (span[0] + span[1]) / 2, rafter * 0.45], [0.5, span[1] - span[0] - 0.3, rafter * 0.8]));
      }
    }
    if (boards) polys.push(sheetAt(sheet, 'sarking-board', rafter, boards));
    polys.push(sheetAt(sheet, 'membrane', rafter + boards, membrane));
    const lath = rafter + boards + membrane;
    for (let v = 0.2; v < v1 - 0.1; v += 0.4) {
      const span = spanAt(outline, 1, v);
      if (span && span[1] - span[0] > 0.3) parts.push(onSheet(sheet, 'batten', [(span[0] + span[1]) / 2, v, lath + battens / 2], [span[1] - span[0] - 0.08, 0.06, battens]));
    }
    polys.push(sheetAt(sheet, 'roof-cover', lath + battens, cover));
  }
  return { parts, polys };
}

/** Joists on their pads under the boards of a deck, instead of the dark block seen between them. */
function joists(blocks: readonly Part[]): Part[] {
  return blocks.flatMap(({ p, s }) => {
    const out: Part[] = [];
    const top = p[1] + s[1] / 2;
    const h = Math.min(0.09, Math.max(0.03, s[1] * 0.6));
    const count = Math.max(2, Math.round(s[0] / 0.5) + 1);
    const pads = Math.max(2, Math.round(s[2] / 0.9) + 1);
    for (let i = 0; i < count; i++) {
      const x = p[0] - s[0] / 2 + 0.05 + ((s[0] - 0.1) * i) / (count - 1);
      out.push(box('lambourde', [x, top - h / 2, p[2]], [0.06, h, s[2] - 0.04]));
      const low = p[1] - s[1] / 2;
      if (i % 2 === 0) for (let k = 0; k < pads; k++) out.push(cylinder('plot', [x, (low + top - h) / 2, p[2] - s[2] / 2 + 0.12 + ((s[2] - 0.24) * k) / (pads - 1)], [0.2, Math.max(0.02, top - h - low), 0.2]));
    }
    return out;
  });
}

/** Rails under the modules that lie on a sloping roof: two for each row. */
function rails(model: SceneModel): Part[] {
  const rows = new Map<string, Part[]>();
  for (const part of model.parts) if (/^pv-(module|black)$/.test(part.mat) && Math.abs(part.r?.[0] ?? 0) > 0.2) {
    // A row has one height, on one slope.
    const key = `${part.p[1].toFixed(2)}|${(part.r?.[1] ?? 0).toFixed(2)}`;
    rows.set(key, [...(rows.get(key) ?? []), part]);
  }
  return [...rows.values()].flatMap((row) => {
    const [first] = row as [Part];
    const last = row[row.length - 1] as Part;
    const long = Math.hypot(last.p[0] - first.p[0], last.p[2] - first.p[2]) + first.s[0];
    return [-0.27, 0.27].map((share) => {
      const [x, y, z] = rotate(first.r ?? [0, 0, 0], 0, -first.s[1] / 2 - 0.02, first.s[2] * share);
      return box('pv-rail', [(first.p[0] + last.p[0]) / 2 + x, first.p[1] + y, (first.p[2] + last.p[2]) / 2 + z], [long, 0.04, 0.05], first.r);
    });
  });
}

/* ------------------------------------------------------------------ rooms */

const WALL = 0.22;

/** Rooms of a house in place of its solid volume: the same walls from outside, furnished inside. */
function hollow(solid: Part, first: number): Part[] {
  const [w, h, d] = solid.s;
  const top = solid.p[1] + h / 2;
  const bottom = solid.p[1] - h / 2;
  const along = w >= d;
  const [long, deep] = along ? [w, d] : [d, w];
  const { mat } = solid;
  const out: Part[] = [];
  /** In the axes of the longest side. */
  const put = (id: string, x: number, y: number, z: number, sx: number, sy: number, sz: number): void => void out.push(box(id, [x, y, z], [sx, sy, sz]));
  for (const side of [-1, 1]) {
    put(mat, 0, (top + bottom) / 2, side * (deep / 2 - WALL / 2), long, h, WALL);
    put(mat, side * (long / 2 - WALL / 2), (top + bottom) / 2, 0, WALL, h, deep - 2 * WALL);
  }
  const floor = Math.max(bottom + 0.1, top - 2.55);
  put('inside-floor', 0, floor - 0.03, 0, long - 2 * WALL, 0.06, deep - 2 * WALL);
  const rooms = Math.max(1, Math.min(4, Math.round(long / 3.7)));
  const room = long / rooms;
  const height = top - 0.1 - floor;
  for (let i = 1; i < rooms; i++) {
    // A doorway in each partition, one time towards the front, the next one towards the back.
    const free = deep - 2 * WALL;
    const near = i % 2 ? 0.6 : 0.4;
    const [a, b] = [free * near - 0.45, free * (1 - near) - 0.45];
    const x = -long / 2 + i * room;
    if (a > 0.1) put('inside-wall', x, floor + height / 2, -free / 2 + a / 2, 0.1, height, a);
    if (b > 0.1) put('inside-wall', x, floor + height / 2, free / 2 - b / 2, 0.1, height, b);
  }
  const small = room < 3 || deep < 3;
  for (let i = 0; i < rooms; i++) {
    const x = -long / 2 + (i + 0.5) * room;
    const kind = (i + first) % 4;
    const at: Vec3 = [x, floor, 0];
    if (small || kind === 2 || kind === 3) out.push(...bedroom(at));
    else if (kind === 0) out.push(...living(x, 0.2, null).map((part) => ({ ...part, p: [part.p[0], part.p[1] - 0.05 + floor, part.p[2]] as Vec3 })));
    else out.push(...table(1.6, 2, at, Math.PI / 2));
  }
  return placeParts(out, [solid.p[0], 0, solid.p[2]], (solid.r?.[1] ?? 0) + (along ? 0 : Math.PI / 2));
}

/** The attic under two slopes is drawn full: its two gables are enough once the roof has left. */
function gables(wedge: Part): Part[] {
  return [-1, 1].map((side) => {
    const [x, y, z] = rotate(wedge.r ?? [0, 0, 0], 0, 0, side * (wedge.s[2] / 2 - WALL / 2));
    return { ...wedge, p: [wedge.p[0] + x, wedge.p[1] + y, wedge.p[2] + z], s: [wedge.s[0], wedge.s[1], WALL] };
  });
}

/** The walls end against the back of the tiles: seen without them, they would go through the membrane. */
function sunk<P extends Part | PolyPart>(piece: P, by: number): P {
  const [x, y, z] = piece.p;
  return 's' in piece ? { ...piece, p: [x, y - by / 2, z], s: [piece.s[0], piece.s[1] - by, piece.s[2]] } : { ...piece, p: [x, y - by, z] };
}

/** Volumes that open from above, by preset. */
const OPENED: Partial<Record<ResolvedParams['preset'], RegExp>> = {
  immobilier: /^wall$/,
  toiture: /^wall$/,
  extension: /^(cladding|render)$/,
};

/** Pieces that the staging of a model adds to it. Null when it has none. */
export function asideOf(model: SceneModel, params: ResolvedParams): Aside | null {
  const { walls, plugs } = pits(model);
  const covered = params.preset === 'toiture' ? underlayers(model, params) : { parts: [], polys: [] };
  const walled = OPENED[params.preset];
  const full = walled ? model.parts.filter(({ mat }) => walled.test(mat)) : [];
  const solids = full.filter(({ shape, s, r }) => shape === 'box' && !r?.[0] && s[0] > 2.4 && s[1] > 2 && s[2] > 2.4);
  const attics = full.filter(({ shape, s }) => shape === 'wedge' && s[2] > 2.4);
  const roofed = params.preset === 'toiture' && covered.polys.length > 0;
  const under = roofed ? (ROOFING.battens + ROOFING.membrane + 0.015) / Math.cos((params.pitch * Math.PI) / 180) : 0;
  const peaks = roofed ? model.polys.filter(({ mat }) => mat === 'wall') : [];
  const blocks = params.preset === 'terrasse' ? model.parts.filter(({ mat, s }) => mat === 'deck-joint' && s[0] > 0.8 && s[2] > 0.8) : [];
  const inside = [...covered.parts, ...solids.map((solid) => sunk(solid, under)).flatMap(hollow), ...attics.flatMap(gables), ...joists(blocks), ...rails(model)];
  if (!inside.length && !walls.length) return null;
  const sheets = [...covered.polys, ...peaks.map((peak) => sunk(peak, under)), ...walls];
  return {
    works: { parts: inside, polys: [...sheets, ...plugs] },
    open: { parts: inside, polys: sheets },
    instead: new Set<Part | PolyPart>([
      ...solids,
      ...attics,
      ...peaks,
      ...blocks,
      ...(solids.length ? model.parts.filter((part) => part.mat === 'roof-void') : []),
      ...(covered.polys.length ? model.polys.filter((poly) => poly.mat === 'roof-cover') : []),
    ]),
    materials: MATERIALS,
  };
}
