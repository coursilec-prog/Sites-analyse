import type { ResolvedTerrace } from '../params';
import { DEFAULT_COLORS } from '../params';
import type { PathMaterial, TerraceMaterial } from '../types';
import type { Segment } from '../layout/ground';
import {
  DECK,
  concreteJoints,
  convexCorner,
  deckTop,
  freeEdges,
  gardenStart,
  isDecking,
  lawnLayout,
  lightSpots,
  pathLayout,
  planterLayout,
  railingLayout,
  stairsLayout,
  terraceZones,
} from '../layout/ground';
import { boardLayout, concreteBays, pathPieces, tileLayout } from '../layout/ground-detail';
import { FLOOR_MATERIALS, GROUND_DROP, HOUSE_DEPTH, SITE_COLORS, facade, pick, structureMaterial } from './common';
import type { MaterialSpec, Part, SceneModel, Vec3 } from './parts';
import { box, boxFrom, cylinder, tagged } from './parts';

/** Indicative shades of each covering, the colour seen in its joints and, for decking, of its frame. */
const COVERINGS: Record<TerraceMaterial, { tones: readonly [string, string, string]; joint: string; frame: string; roughness: number }> = {
  pine: { tones: ['#b8915d', '#aa8452', '#c29d6a'], joint: '#3a2c1f', frame: '#94744b', roughness: 0.85 },
  exotic: { tones: ['#7b4a30', '#6c3f28', '#87553a'], joint: '#2a1a12', frame: '#5c3b27', roughness: 0.7 },
  composite: { tones: ['#6e655c', '#645b53', '#787068'], joint: '#26221f', frame: '#4a4540', roughness: 0.75 },
  porcelain: { tones: ['#d2cbbf', '#cac3b6', '#d8d2c7'], joint: '#9f988d', frame: '#9f988d', roughness: 0.55 },
  stone: { tones: ['#d9c8a6', '#ccb893', '#e2d4b7'], joint: '#a39a8a', frame: '#a39a8a', roughness: 0.9 },
  concrete: { tones: ['#c2b7a4', '#bbb09c', '#c8bdab'], joint: '#8b8375', frame: '#8b8375', roughness: 0.95 },
};

const PATH_TONES: Record<Exclude<PathMaterial, 'gravel'>, readonly [string, string, string]> = {
  pavers: ['#9e9182', '#92867a', '#aa9e90'],
  slabs: ['#cbc4b8', '#c1baad', '#d4cec3'],
  concrete: ['#c2b7a4', '#c2b7a4', '#c2b7a4'],
};

const flat = (color: string, roughness = 1): MaterialSpec => ({ kind: 'solid', color, roughness, receiveShadow: true });
const solid = (color: string, roughness: number): MaterialSpec => ({
  kind: 'solid',
  color,
  roughness,
  castShadow: true,
  receiveShadow: true,
});

const sign = (v: number): number => (Math.abs(v) < 1e-9 ? 0 : Math.sign(v));

/** Edge boards outside each free edge, from `y0` to `y1`, wrapping the outer corners. */
function fascia(edges: readonly Segment[], y0: number, y1: number, mat: string): Part[] {
  const t = 0.022;
  const parts: Part[] = [];
  edges.forEach((e, i) => {
    const dx = sign(e.b[0] - e.a[0]);
    const dz = sign(e.b[1] - e.a[1]);
    const before = edges[i - 1];
    const after = edges[i + 1];
    const extA = before && convexCorner(before, e) ? t : 0;
    const extB = after && convexCorner(e, after) ? t : 0;
    if (dz === 0) {
      // Along x; the outside is towards +z when the edge runs towards +x.
      const lo = Math.min(e.a[0], e.b[0]) - (dx > 0 ? extA : extB);
      const hi = Math.max(e.a[0], e.b[0]) + (dx > 0 ? extB : extA);
      const z = dx > 0 ? e.a[1] : e.a[1] - t;
      parts.push(boxFrom(mat, [lo, y0, z], [hi - lo, y1 - y0, t]));
    } else {
      // Along z; the outside is towards -x when the edge runs towards +z.
      const lo = Math.min(e.a[1], e.b[1]) - (dz > 0 ? extA : extB);
      const hi = Math.max(e.a[1], e.b[1]) + (dz > 0 ? extB : extA);
      const x = dz > 0 ? e.a[0] - t : e.a[0];
      parts.push(boxFrom(mat, [x, y0, lo], [t, y1 - y0, hi - lo]));
    }
  });
  return parts;
}

/** Evenly spaced values from `a` to `b`, ends included. */
function spaced(a: number, b: number, count: number): number[] {
  if (count <= 1) return [(a + b) / 2];
  return Array.from({ length: count }, (_, i) => a + ((b - a) * i) / (count - 1));
}

export function buildTerrace(p: ResolvedTerrace): SceneModel {
  const gy = -GROUND_DROP;
  const covering = COVERINGS[p.material];
  const decking = isDecking(p.material);
  const concrete = p.material === 'concrete';
  const L = p.length;
  const W = p.width;
  const top = p.terrace ? gy + deckTop(p) : gy;
  /** Finished floor of the house, level with the deck. */
  const floor = p.terrace ? top : 0;
  const parts: Part[] = [];

  /* House behind, its French window opening onto the deck. */
  const half = Math.max(4.5, p.terrace ? L / 2 + 2.2 : 0);
  const doorX = p.terrace && p.shape === 'l-shape' ? -L / 4 : 0;
  const doorSpan = p.terrace ? (p.shape === 'l-shape' ? L / 2 : L) : 3;
  const wallTop = floor + 2.75;
  const doorWidth = Math.min(2.4, Math.max(0.9, doorSpan - 0.6));
  const house = facade({ x0: -half, x1: half, height: wallTop, opening: { x: doorX, width: doorWidth, height: 2.15 } });
  for (const part of house) {
    if (part.mat === 'plinth' && floor < 0.3) {
      // The plinth stops at the French window, which opens at deck level.
      const [, y, z] = part.p;
      const [, h, d] = part.s;
      const left = doorX - doorWidth / 2 - (-half - 0.001);
      const right = half + 0.001 - (doorX + doorWidth / 2);
      parts.push(box('plinth', [-half - 0.001 + left / 2, y, z], [left, h, d]));
      parts.push(box('plinth', [half + 0.001 - right / 2, y, z], [right, h, d]));
      continue;
    }
    const glazing = part.mat === 'window' || part.mat === 'window-frame';
    parts.push(glazing ? { ...part, p: [part.p[0], part.p[1] + floor, part.p[2]] } : part);
  }

  const railing = railingLayout(p);
  if (p.terrace) {
    const zones = terraceZones(p);
    const edges = freeEdges(p);
    const t = decking ? DECK.boardThickness : concrete ? 0 : DECK.tileThickness;
    const slab = 0.12;
    // A low deck on a slab: the concrete shows all around, and the deck stands on it.
    const onSlab = p.slab && !p.raised && !concrete;
    const foot = onSlab ? gy + 0.075 : gy;
    if (onSlab) {
      const over = 0.13;
      for (const z of zones) {
        const [x0, x1] = [z.x0 - (z.x0 > -L / 2 + 0.01 ? 0 : over), z.x1 + over];
        parts.push(...tagged('dalle', [boxFrom('new-slab', [x0, gy - 0.05, z.z0], [x1 - x0, 0.05 + foot - gy, z.z1 - z.z0 + over])]));
      }
    }

    /* Body of the terrace and its surface. */
    for (const z of zones) {
      const w = z.x1 - z.x0;
      const d = z.z1 - z.z0;
      if (decking && p.raised) {
        // Joists (dark, seen through the gaps of the boards) on a grid of posts.
        const joistBottom = top - t - DECK.joistHeight;
        parts.push(boxFrom('deck-joint', [z.x0, joistBottom, z.z0], [w, DECK.joistHeight, d]));
        const xs = spaced(z.x0 + 0.12, z.x1 - 0.12, Math.max(2, Math.ceil(w / DECK.postSpacing) + 1));
        const zs = spaced(z.z0 + 0.3, z.z1 - 0.12, Math.max(2, Math.ceil(d / DECK.postSpacing) + 1));
        for (const x of xs) for (const zz of zs) parts.push(boxFrom('deck-frame', [x - 0.045, gy, zz - 0.045], [0.09, joistBottom - gy, 0.09]));
      } else if (decking) {
        parts.push(boxFrom('deck-joint', [z.x0, foot, z.z0], [w, top - t - foot, d]));
      } else if (p.raised) {
        // Masonry platform, the slab or the tiles on top.
        const base = concrete ? top - slab : top - t;
        parts.push(boxFrom('deck-masonry', [z.x0, gy, z.z0], [w, base - gy, d]));
        if (concrete) parts.push(boxFrom('concrete', [z.x0, base, z.z0], [w, slab - 0.005, d]));
      } else if (concrete) {
        parts.push(boxFrom('concrete', [z.x0, gy, z.z0], [w, top - 0.005 - gy, d]));
      } else {
        parts.push(boxFrom('deck-joint', [z.x0, foot, z.z0], [w, top - t - foot, d]));
      }
    }
    if (decking) {
      for (const b of boardLayout(p)) parts.push(box(`deck-${b.tone}`, [(b.x0 + b.x1) / 2, top - t / 2, b.z], [b.x1 - b.x0, t, b.w]));
      const y0 = p.raised ? top - t - DECK.joistHeight - 0.03 : foot + 0.01;
      parts.push(...fascia(edges, y0, top, 'deck-1'));
    } else if (concrete) {
      // Exposed-aggregate bays between saw cuts, the cuts as dark grooves.
      const cut = 0.006;
      for (const bay of concreteBays(p)) {
        parts.push(boxFrom('concrete', [bay.x0 + cut, top - 0.006, bay.z0 + cut], [bay.x1 - bay.x0 - 2 * cut, 0.006, bay.z1 - bay.z0 - 2 * cut]));
      }
      for (const j of concreteJoints(p)) {
        const alongX = Math.abs(j.b[1] - j.a[1]) < 1e-9;
        const length = Math.abs(j.b[0] - j.a[0]) + Math.abs(j.b[1] - j.a[1]);
        const size: Vec3 = alongX ? [length, 0.003, 2 * cut] : [2 * cut, 0.003, length];
        parts.push(box('concrete-joint', [(j.a[0] + j.b[0]) / 2, top - 0.0035, (j.a[1] + j.b[1]) / 2], size));
      }
    } else {
      for (const tile of tileLayout(p)) parts.push(box(`deck-${tile.tone}`, [tile.x, top - t / 2, tile.z], [tile.sx, t, tile.sz]));
    }

    /* Steps down to the garden. */
    const stairs = stairsLayout(p);
    if (stairs) {
      const body = decking ? 'deck-1' : concrete ? 'concrete' : p.raised ? 'deck-masonry' : 'deck-joint';
      const x0 = stairs.x - stairs.width / 2;
      const steps: Part[] = [];
      for (let i = 1; i <= stairs.count; i++) {
        const y = top - i * stairs.rise;
        const z0 = stairs.z + (i - 1) * stairs.tread;
        steps.push(boxFrom(body, [x0, gy, z0], [stairs.width, y - t - gy, stairs.tread]));
        if (decking) {
          const bw = (stairs.tread - DECK.boardGap) / 2;
          steps.push(boxFrom('deck-0', [x0, y - t, z0], [stairs.width, t, bw]));
          steps.push(boxFrom('deck-2', [x0, y - t, z0 + bw + DECK.boardGap], [stairs.width, t, bw]));
        } else if (!concrete) {
          steps.push(boxFrom('deck-0', [x0 + 0.005, y - t, z0 + 0.005], [stairs.width - 0.01, t, stairs.tread - 0.01]));
        }
      }
      parts.push(...tagged('marches', steps));
    }

    /* Channel drain at the foot of the facade, in front of the French window: its frame and the bars of its grating. */
    if (p.drain) {
      const length = Math.min(5, doorSpan - 0.1);
      const x0 = Math.max(-L / 2 + 0.05, Math.min(doorX - length / 2, L / 2 - 0.05 - length));
      const [z0, wide] = [0.03, 0.15];
      const bars = Math.round(length / 0.05);
      parts.push(...tagged('caniveau', [
        boxFrom('drain-slot', [x0, top - 0.004, z0], [length, 0.008, wide]),
        ...[z0, z0 + wide - 0.016].map((z) => boxFrom('drain', [x0, top - 0.004, z], [length, 0.014, 0.016])),
        ...Array.from({ length: bars + 1 }, (_, i) => box('drain', [x0 + 0.01 + (i * (length - 0.02)) / bars, top + 0.004, z0 + wide / 2], [0.02, 0.01, wide - 0.03])),
      ]));
    }

    /* Railing: posts, handrail, bottom rail and balusters every 11 cm. */
    const H = DECK.railingHeight;
    for (const [x, z] of railing.posts) parts.push(boxFrom('railing', [x - 0.025, top, z - 0.025], [0.05, H, 0.05]));
    for (const run of railing.runs) {
      const alongX = Math.abs(run.b[1] - run.a[1]) < 1e-9;
      const length = Math.abs(run.b[0] - run.a[0]) + Math.abs(run.b[1] - run.a[1]);
      const size = (h: number, w: number): Vec3 => (alongX ? [length, h, w] : [w, h, length]);
      const cx = (run.a[0] + run.b[0]) / 2;
      const cz = (run.a[1] + run.b[1]) / 2;
      parts.push(box('railing', [cx, top + H - 0.02, cz], size(0.04, 0.07)));
      parts.push(box('railing', [cx, top + 0.1, cz], size(0.03, 0.03)));
      const count = Math.max(0, Math.floor(length / 0.11) - 1);
      for (let i = 1; i <= count; i++) {
        const f = i / (count + 1);
        const x = run.a[0] + (run.b[0] - run.a[0]) * f;
        const z = run.a[1] + (run.b[1] - run.a[1]) * f;
        parts.push(boxFrom('railing', [x - 0.01, top + 0.115, z - 0.01], [0.02, H - 0.155, 0.02]));
      }
    }

    /* Recessed lights and planter. */
    for (const [x, z] of lightSpots(p)) parts.push(cylinder('deck-light', [x, top + 0.003, z], [0.07, 0.008, 0.07]));
    const planter = planterLayout(p);
    if (planter) {
      const h = 0.45;
      const w = planter.x1 - planter.x0;
      const d = planter.z1 - planter.z0;
      parts.push(boxFrom('planter', [planter.x0, top, planter.z0], [w, h, d]));
      parts.push(boxFrom('soil', [planter.x0 + 0.04, top + h, planter.z0 + 0.04], [w - 0.08, 0.01, d - 0.08]));
      // Shrubs: a wide lower tuft and a narrower top, alternately taller and lower.
      const count = Math.max(2, Math.round(w / 0.35));
      const cz = (planter.z0 + planter.z1) / 2;
      spaced(planter.x0 + 0.18, planter.x1 - 0.18, count).forEach((x, i) => {
        const tall = i % 2 === 0;
        parts.push(cylinder('plant', [x, top + h + 0.1, cz], [0.34, 0.2, 0.34]));
        parts.push(cylinder('plant-top', [x, top + h + (tall ? 0.29 : 0.24), cz], [0.22, tall ? 0.2 : 0.1, 0.22]));
      });
    }
  }

  /* New lawn: one sown surface, or turf rolls of 2.5 × 0.4 m laid in staggered rows. */
  const lawn = lawnLayout(p);
  if (lawn) {
    const depth = lawn.z1 - lawn.z0;
    if (p.lawnKind === 'turf') {
      const rows = Math.max(1, Math.round(depth / 0.4));
      const rowDepth = depth / rows;
      for (let r = 0; r < rows; r++) {
        const z = lawn.z0 + (r + 0.5) * rowDepth;
        for (let x = lawn.x0 - (r % 2 === 1 ? 1.25 : 0); x < lawn.x1 - 1e-6; x += 2.5) {
          const a = Math.max(x, lawn.x0);
          const b = Math.min(x + 2.5, lawn.x1);
          if (b - a > 0.05) parts.push(box(`turf-${r % 2}`, [(a + b) / 2, gy + 0.008, z], [b - a - 0.008, 0.016, rowDepth - 0.008]));
        }
      }
    } else {
      parts.push(boxFrom('lawn-new', [lawn.x0, gy, lawn.z0], [lawn.x1 - lawn.x0, 0.014, depth]));
    }
  }

  /* Garden path. */
  const path = pathLayout(p);
  if (path && p.path) {
    const x0 = path.x - path.width / 2;
    const length = path.z1 - path.z0;
    if (p.path.material === 'gravel') {
      for (const piece of pathPieces(p)) parts.push(box('gravel', [piece.x, gy + 0.0175, piece.z], [piece.sx, 0.035, piece.sz]));
      parts.push(boxFrom('path-edge', [x0 - 0.02, gy, path.z0], [0.02, 0.05, length]));
      parts.push(boxFrom('path-edge', [x0 + path.width, gy, path.z0], [0.02, 0.05, length]));
    } else {
      parts.push(boxFrom('path-bed', [x0, gy, path.z0], [path.width, 0.022, length]));
      const concretePath = p.path.material === 'concrete';
      for (const piece of pathPieces(p)) {
        parts.push(box(concretePath ? 'path-concrete' : `path-${piece.tone}`, [piece.x, gy + 0.0345, piece.z], [piece.sx, 0.025, piece.sz]));
      }
    }
  }

  const pathTones = PATH_TONES[p.path && p.path.material !== 'gravel' ? p.path.material : 'pavers'];
  const materials: Record<string, MaterialSpec> = {
    ...pick(['wall', 'plinth', 'roof-edge', 'window-frame', 'window']),
    ...FLOOR_MATERIALS,
    drain: { kind: 'solid', color: '#c3c8cb', roughness: 0.4, receiveShadow: true },
    'drain-slot': flat('#2f3336'),
    'deck-0': { ...solid(covering.tones[0], covering.roughness), ...(decking ? { surface: 'wood' as const } : {}) },
    'deck-1': { ...solid(covering.tones[1], covering.roughness), ...(decking ? { surface: 'wood' as const } : {}) },
    'deck-2': { ...solid(covering.tones[2], covering.roughness), ...(decking ? { surface: 'wood' as const } : {}) },
    'deck-joint': solid(covering.joint, 0.95),
    'deck-frame': structureMaterial(covering.frame, 'wood'),
    'deck-masonry': { ...solid(SITE_COLORS.masonry, 0.95), grain: 'stucco' },
    concrete: { ...solid(covering.tones[0], 0.95), grain: 'aggregate' },
    'concrete-joint': flat(covering.joint),
    railing: structureMaterial(DEFAULT_COLORS.anthracite, 'metal'),
    'deck-light': { kind: 'emissive', color: '#fff3d6' },
    planter: solid(decking ? covering.tones[1] : SITE_COLORS.masonry, 0.85),
    soil: flat('#5b4636'),
    plant: solid('#5a8644', 1),
    'plant-top': solid('#6d9a52', 1),
    'lawn-new': flat('#9cbd70'),
    'turf-0': flat('#8cb262'),
    'turf-1': flat('#96ba6c'),
    gravel: { ...flat('#c9bfae'), grain: 'aggregate' },
    'path-edge': structureMaterial(DEFAULT_COLORS.steel, 'metal'),
    'path-bed': flat('#cbbda3'),
    'path-0': solid(pathTones[0], 0.95),
    'path-1': solid(pathTones[1], 0.95),
    'path-2': solid(pathTones[2], 0.95),
    'path-concrete': { ...solid(PATH_TONES.concrete[0], 0.95), grain: 'aggregate' },
  };

  /* Framing: the terrace and the foot of the facade, a few metres of garden in front. */
  const front = p.terrace ? gardenStart(p) - 0.4 : 0;
  const gardenEnd = Math.max(lawn ? lawn.z1 : 0, path ? path.z1 : 0);
  const pathHalf = path ? Math.abs(path.x) + path.width / 2 : 0;
  const focusX = p.terrace ? L / 2 + 0.3 : Math.max(2, lawn ? lawn.x1 : 0, pathHalf);
  const focusZ = p.terrace
    ? Math.max(front + 0.3, Math.min(gardenEnd, front + 2))
    : Math.min(Math.max(gardenEnd, 3), 12);
  const focusTop = Math.max(railing.runs.length ? top + DECK.railingHeight : top, floor + 1.8);
  const xMax = Math.max(half + 0.3, lawn ? lawn.x1 : 0, pathHalf, focusX);
  const zMax = Math.max(gardenEnd, front, focusZ) + 0.5;

  return {
    parts,
    polys: [],
    materials,
    focus: { min: [-focusX, gy, -0.2], max: [focusX, focusTop, focusZ] },
    bounds: { min: [-xMax, gy, -HOUSE_DEPTH - 0.3], max: [xMax, wallTop + 0.2, zMax] },
    ground: { color: SITE_COLORS.lawn, y: gy },
    timeOfDay: p.timeOfDay,
    maxAzimuth: 100,
    view: { azimuth: 30, polar: 58 },
    front: { polar: 62 },
  };
}
