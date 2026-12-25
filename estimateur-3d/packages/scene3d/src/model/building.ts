import type { ResolvedProperty } from '../params';
import type { BuildingLayout, HouseLayout, Rect, StreetLayout, WindowSpec } from '../layout/building';
import { GARAGE, HOUSE_STOREY, SHED, STYLE_LOOKS, buildingLayout, houseLayout } from '../layout/building';
import { VEHICLE_MATERIALS, vehicleParts } from './car';
import { GROUND_DROP, SITE_COLORS } from './common';
import type { MaterialSpec, Part, SceneModel, Vec3 } from './parts';
import { DEG, box, boxFrom, cylinder, placeParts, sphere, tagged, wedge } from './parts';

const HALF_PI = Math.PI / 2;

/** Materials that do not depend on the period of the building. */
const FIXED_MATERIALS: Record<string, MaterialSpec> = {
  lawn: { kind: 'solid', color: '#a9c08a', roughness: 1, receiveShadow: true },
  yard: { kind: 'solid', color: SITE_COLORS.gravel, roughness: 1, receiveShadow: true },
  paving: { kind: 'solid', color: '#d6d1c8', roughness: 0.95, receiveShadow: true },
  sidewalk: { kind: 'solid', color: '#c4bfb6', roughness: 0.95, receiveShadow: true },
  road: { kind: 'solid', color: SITE_COLORS.road, roughness: 0.95, receiveShadow: true },
  line: { kind: 'solid', color: '#f1f0ea', roughness: 0.8, receiveShadow: true },
  masonry: { kind: 'solid', color: SITE_COLORS.masonry, roughness: 0.95, castShadow: true, receiveShadow: true },
  hedge: { kind: 'solid', color: '#5d7f48', roughness: 1, castShadow: true, receiveShadow: true },
  trunk: { kind: 'solid', color: '#6b4f3a', roughness: 1, castShadow: true },
  crown: { kind: 'solid', color: '#6f9a55', roughness: 1, castShadow: true, receiveShadow: true },
  deck: { kind: 'solid', color: '#b9a689', roughness: 0.9, castShadow: true, receiveShadow: true },
  slab: { kind: 'solid', color: '#d9d4cb', roughness: 0.9, castShadow: true, receiveShadow: true },
  railing: { kind: 'solid', color: '#383e42', roughness: 0.5, castShadow: true },
  plinth: { kind: 'solid', color: SITE_COLORS.plinth, roughness: 0.95, receiveShadow: true },
  window: { kind: 'solid', color: SITE_COLORS.window, roughness: 0.15, receiveShadow: true },
  /** Windows of the flat: lit, so that it stands out in its building. */
  'window-lit': { kind: 'emissive', color: '#f3c56c' },
  /** Outline of the flat on the facades. */
  highlight: { kind: 'solid', color: '#e2742f', roughness: 0.5, castShadow: true },
  'garage-door': { kind: 'solid', color: '#e8e6e0', roughness: 0.5, receiveShadow: true },
};

function styleMaterials(p: ResolvedProperty): Record<string, MaterialSpec> {
  const look = STYLE_LOOKS[p.style];
  return {
    wall: { kind: 'solid', color: look.wall, roughness: 0.95, castShadow: true, receiveShadow: true, grain: 'stucco' },
    roof: { kind: 'solid', color: p.kind === 'house' ? look.roof : look.buildingRoofColor, roughness: 0.85, castShadow: true, receiveShadow: true },
    'roof-edge': { kind: 'solid', color: look.edge, roughness: 0.85, castShadow: true, receiveShadow: true },
    'window-frame': { kind: 'solid', color: look.frame, roughness: 0.5, receiveShadow: true },
    shutter: { kind: 'solid', color: look.shutter ?? look.frame, roughness: 0.7, receiveShadow: true },
    door: { kind: 'solid', color: look.door, roughness: 0.6, receiveShadow: true },
    trim: { kind: 'solid', color: '#cdbb9c', roughness: 0.9, castShadow: true, receiveShadow: true },
  };
}

/** Ground plate whose top face is at `top` (the surrounding ground is at −GROUND_DROP). */
function plate(mat: string, r: Rect, top: number): Part {
  return boxFrom(mat, [r.x0, -GROUND_DROP, r.z0], [r.x1 - r.x0, top + GROUND_DROP, r.z1 - r.z0]);
}

/**
 * A window in a facade plane `zFace`, facing +Z (`dir` = 1) or −Z (`dir` = −1): frame, pane,
 * mullion, sill, and open shutters when asked.
 */
function windowParts(x: number, y: number, spec: WindowSpec, zFace: number, dir: 1 | -1, pane: string, shutters: boolean): Part[] {
  const { width: w, height: h } = spec;
  const cy = y + h / 2;
  const parts: Part[] = [
    box('window-frame', [x, cy, zFace + dir * 0.02], [w + 0.12, h + 0.12, 0.05]),
    box(pane, [x, cy, zFace + dir * 0.035], [w, h, 0.03]),
    box('window-frame', [x, cy, zFace + dir * 0.052], [0.05, h, 0.012]),
  ];
  // A sill under windows; none under glazed doors.
  if (spec.sill > 0.05) parts.push(box('window-frame', [x, y - 0.06, zFace + dir * 0.06], [w + 0.22, 0.06, 0.14]));
  if (shutters) {
    for (const side of [-1, 1]) {
      parts.push(box('shutter', [x + side * (w * 0.75 + 0.08), cy, zFace + dir * 0.025], [w / 2, h + 0.04, 0.04]));
    }
  }
  return parts;
}

/** Railing on three sides of a slab whose top is at `y`, from the facade `zFace` out by `depth`. */
function railing(x0: number, x1: number, y: number, zFace: number, depth: number, dir: 1 | -1): Part[] {
  const parts: Part[] = [];
  const zOut = zFace + dir * (depth - 0.03);
  const zMid = zFace + (dir * depth) / 2;
  parts.push(box('railing', [(x0 + x1) / 2, y + 1.0, zOut], [x1 - x0, 0.05, 0.05]));
  for (const x of [x0 + 0.025, x1 - 0.025]) parts.push(box('railing', [x, y + 1.0, zMid], [0.05, 0.05, depth]));
  const count = Math.max(2, Math.round((x1 - x0) / 0.14));
  for (let i = 0; i <= count; i++) parts.push(box('railing', [x0 + ((x1 - x0) * i) / count, y + 0.5, zOut], [0.022, 1.0, 0.022]));
  for (const x of [x0 + 0.025, x1 - 0.025]) {
    const sideCount = Math.max(1, Math.round(depth / 0.14));
    for (let i = 1; i < sideCount; i++) parts.push(box('railing', [x, y + 0.5, zFace + (dir * depth * i) / sideCount], [0.022, 1.0, 0.022]));
  }
  return parts;
}

/**
 * Pitched roof over a box x ∈ [−w/2, w/2], z ∈ [zBack, zFront], ridge along X: the attic as two
 * right-triangle prisms, two sloped slabs and a ridge cap.
 */
function gableRoof(w: number, zBack: number, zFront: number, wallTop: number, pitchDeg: number, overhang: number): Part[] {
  const d = zFront - zBack;
  const phi = pitchDeg * DEG;
  const rise = (d / 2) * Math.tan(phi);
  const zRidge = (zBack + zFront) / 2;
  const t = 0.16;
  const slope = (d / 2 + overhang) / Math.cos(phi);
  const yAt = (dz: number): number => wallTop + rise - dz * Math.tan(phi);
  const frontMid = (zRidge + zFront + overhang) / 2;
  const backMid = (zRidge + zBack - overhang) / 2;
  return [
    wedge('wall', [0, wallTop + rise / 2, zRidge + d / 4], [d / 2, rise, w], [0, -HALF_PI, 0]),
    wedge('wall', [0, wallTop + rise / 2, zRidge - d / 4], [d / 2, rise, w], [0, HALF_PI, 0]),
    box('roof', [0, yAt(frontMid - zRidge) + (t / 2) * Math.cos(phi), frontMid + (t / 2) * Math.sin(phi)], [w + 2 * overhang, t, slope], [phi, 0, 0]),
    box('roof', [0, yAt(zRidge - backMid) + (t / 2) * Math.cos(phi), backMid - (t / 2) * Math.sin(phi)], [w + 2 * overhang, t, slope], [-phi, 0, 0]),
    box('roof-edge', [0, wallTop + rise + t * 0.9, zRidge], [w + 2 * overhang, 0.12, 0.3]),
  ];
}

/** Flat roof with a parapet around the top of a box x ∈ [−w/2, w/2], z ∈ [zBack, zFront]. */
function flatRoof(w: number, zBack: number, zFront: number, wallTop: number, parapet: number): Part[] {
  const d = zFront - zBack;
  const zMid = (zBack + zFront) / 2;
  const t = 0.22;
  return [
    box('roof', [0, wallTop + 0.05, zMid], [w - 2 * t, 0.1, d - 2 * t]),
    box('wall', [0, wallTop + parapet / 2, zFront - t / 2], [w, parapet, t]),
    box('wall', [0, wallTop + parapet / 2, zBack + t / 2], [w, parapet, t]),
    box('wall', [-w / 2 + t / 2, wallTop + parapet / 2, zMid], [t, parapet, d - 2 * t]),
    box('wall', [w / 2 - t / 2, wallTop + parapet / 2, zMid], [t, parapet, d - 2 * t]),
    box('roof-edge', [0, wallTop + parapet + 0.03, zFront - t / 2], [w + 0.06, 0.06, t + 0.06]),
    box('roof-edge', [0, wallTop + parapet + 0.03, zBack + t / 2], [w + 0.06, 0.06, t + 0.06]),
    box('roof-edge', [-w / 2 + t / 2, wallTop + parapet + 0.03, zMid], [t + 0.06, 0.06, d]),
    box('roof-edge', [w / 2 - t / 2, wallTop + parapet + 0.03, zMid], [t + 0.06, 0.06, d]),
  ];
}

function streetParts(s: StreetLayout): Part[] {
  const parts: Part[] = [
    plate('sidewalk', { x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z0 + s.sidewalk }, 0.03),
    plate('road', { x0: s.x0, x1: s.x1, z0: s.z0 + s.sidewalk, z1: s.z0 + s.sidewalk + s.road }, -0.02),
  ];
  const zLine = s.z0 + s.sidewalk + s.road / 2;
  for (let x = s.x0 + 1.5; x + 2 <= s.x1; x += 4.5) parts.push(boxFrom('line', [x, -0.02, zLine - 0.06], [2, 0.006, 0.12]));
  return parts;
}

function tree(x: number, z: number, size: number): Part[] {
  const trunk = size * 0.55;
  return [
    cylinder('trunk', [x, trunk / 2, z], [0.26, trunk, 0.26]),
    sphere('crown', [x, trunk + size * 0.42, z], [size, size * 1.05, size]),
  ];
}

/** A closed garage: walls, a flat roof, a door in four panels on its street side. */
function garageParts(g: Rect): Part[] {
  const w = g.x1 - g.x0;
  const x = (g.x0 + g.x1) / 2;
  return tagged('garage', [
    boxFrom('wall', [g.x0, -GROUND_DROP, g.z0], [w, GARAGE.height + GROUND_DROP, g.z1 - g.z0]),
    boxFrom('roof-edge', [g.x0 - 0.05, GARAGE.height, g.z0 - 0.05], [w + 0.1, 0.14, g.z1 - g.z0 + 0.1]),
    box('window-frame', [x, 1.1, g.z1 + 0.015], [2.6, 2.2, 0.05]),
    box('garage-door', [x, 1.05, g.z1 + 0.035], [2.4, 2.1, 0.04]),
    ...[0.55, 1.05, 1.55].map((y) => box('window-frame', [x, y, g.z1 + 0.058], [2.4, 0.03, 0.008])),
  ]);
}

/** Small outbuilding in the manner of the house, its door towards it. */
function shedParts(s: Rect, pitch: number): Part[] {
  const [w, d] = [s.x1 - s.x0, s.z1 - s.z0];
  return tagged('annexe', placeParts([
    boxFrom('wall', [-w / 2, -GROUND_DROP, -d], [w, SHED.height + GROUND_DROP, d]),
    ...(pitch > 0 ? gableRoof(w, -d, 0, SHED.height, pitch, 0.2) : flatRoof(w, -d, 0, SHED.height, 0.25)),
    box('shutter', [0, 0.98, 0.02], [1.5, 1.96, 0.05]),
    box('window-frame', [0, 0.98, 0.047], [0.03, 1.96, 0.008]),
  ], [(s.x0 + s.x1) / 2, 0, s.z1], 0));
}

/* ------------------------------------------------------------------ house */

function buildHouse(p: ResolvedProperty, L: HouseLayout): SceneModel {
  const W = L.width;
  const D = L.depth;
  const parts: Part[] = [];

  /* Plot, boundary, paths. */
  if (L.plot) {
    const plot = L.plot;
    parts.push(plate(p.garden ? 'lawn' : 'yard', plot, -0.01));
    const back = !p.plotTruncated;
    if (p.garden) {
      const t = 0.7;
      const h = 1.4;
      parts.push(boxFrom('hedge', [plot.x0, 0, plot.z0], [t, h, plot.z1 - plot.z0 - 0.3]));
      parts.push(boxFrom('hedge', [plot.x1 - t, 0, plot.z0], [t, h, plot.z1 - plot.z0 - 0.3]));
      if (back) parts.push(boxFrom('hedge', [plot.x0 + t, 0, plot.z0], [plot.x1 - plot.x0 - 2 * t, h, t]));
    } else {
      parts.push(boxFrom('masonry', [plot.x0, 0, plot.z0], [0.2, 0.9, plot.z1 - plot.z0]));
      parts.push(boxFrom('masonry', [plot.x1 - 0.2, 0, plot.z0], [0.2, 0.9, plot.z1 - plot.z0]));
      if (back) parts.push(boxFrom('masonry', [plot.x0, 0, plot.z0], [plot.x1 - plot.x0, 0.9, 0.2]));
    }
    // Low street wall, open in front of the path and the driveway.
    const gaps = [L.path, ...(L.driveway ? [L.driveway] : [])].map((r) => [r.x0, r.x1] as const).sort((a, b) => a[0] - b[0]);
    let x = plot.x0;
    for (const [g0, g1] of gaps) {
      if (g0 - x > 0.05) parts.push(boxFrom('masonry', [x, 0, plot.z1 - 0.2], [g0 - x, 0.6, 0.2]));
      x = Math.max(x, g1);
    }
    if (plot.x1 - x > 0.05) parts.push(boxFrom('masonry', [x, 0, plot.z1 - 0.2], [plot.x1 - x, 0.6, 0.2]));
  }
  parts.push(plate('paving', L.path, 0));
  if (L.driveway) parts.push(plate('paving', L.driveway, 0));
  parts.push(...streetParts(L.street));
  for (const t of L.trees) parts.push(...tree(t.x, t.z, t.size));

  /* House body. */
  parts.push(boxFrom('wall', [-W / 2, -GROUND_DROP, -D], [W, L.wallHeight + GROUND_DROP, D]));
  parts.push(boxFrom('plinth', [-W / 2 - 0.01, -GROUND_DROP, -D - 0.01], [W + 0.02, 0.4 + GROUND_DROP, D + 0.02]));
  if (L.pitch > 0) parts.push(...gableRoof(W, -D, 0, L.wallHeight, L.pitch, L.overhang));
  else parts.push(...flatRoof(W + 2 * L.overhang, -D - L.overhang, L.overhang, L.wallHeight, L.rise));

  /* Windows: street facade, the same ones on the garden facade. */
  const shutters = L.shutters;
  const french: WindowSpec = { width: L.window.width + 0.3, height: 2.15, sill: 0 };
  L.windows.forEach((xs, storey) => {
    const floorY = storey * HOUSE_STOREY;
    for (const x of xs) {
      // Glazed doors onto the terrace and the balcony.
      const ontoTerrace = storey === 0 && L.terrace !== null && x < L.terrace.x1;
      const ontoBalcony = storey === 1 && L.balcony !== null && Math.abs(x - L.balcony.x) < 1e-6;
      const spec = ontoTerrace || ontoBalcony ? french : L.window;
      parts.push(...windowParts(x, floorY + spec.sill, spec, 0, 1, 'window', shutters));
      parts.push(...windowParts(x, floorY + L.window.sill, L.window, -D, -1, 'window', shutters));
    }
  });
  parts.push(box('window-frame', [L.doorX, 1.11, 0.015], [1.12, 2.22, 0.05]));
  parts.push(box('door', [L.doorX, 1.05, 0.035], [0.94, 2.1, 0.04]));
  if (L.pitch > 0) parts.push({ ...box('roof-edge', [L.doorX, 2.42, 0.45], [1.5, 0.08, 0.9]), tag: 'auvent' });

  /* Garage, terrace, balcony, car. */
  if (L.garage) {
    parts.push(...garageParts(L.garage));
  }
  if (L.space) parts.push({ ...plate('paving', L.space, 0), tag: 'garage-place' });
  if (L.shed) parts.push(...shedParts(L.shed, L.pitch));
  if (L.terrace) parts.push(plate('deck', L.terrace, 0.12));
  if (L.balcony) {
    const b = L.balcony;
    const y = HOUSE_STOREY;
    parts.push(box('slab', [b.x, y - 0.08, b.depth / 2], [b.width, 0.16, b.depth]));
    parts.push(...railing(b.x - b.width / 2, b.x + b.width / 2, y, 0, b.depth, 1));
  }
  if (L.car) parts.push(...placeParts(vehicleParts('car', 0), [L.car.x, 0, L.car.z], Math.PI));

  const left = Math.min(-W / 2, L.terrace?.x0 ?? 0) - 0.4;
  const right = ((L.garage ?? L.space)?.x1 ?? W / 2) + 0.4;
  const front = Math.max(L.terrace?.z1 ?? 0, L.balcony?.depth ?? 0, L.car ? L.car.z + 2.3 : 0, 0.6) + 0.4;
  const plot = L.plot;
  return {
    parts,
    polys: [],
    materials: { ...FIXED_MATERIALS, ...styleMaterials(p), ...(L.car ? VEHICLE_MATERIALS : {}) },
    focus: { min: [left, 0, -D - 0.4], max: [right, L.top, front] },
    bounds: {
      min: [Math.min(plot?.x0 ?? left, left), -GROUND_DROP, Math.min(plot?.z0 ?? -D - 1, -D - 1)],
      max: [Math.max(plot?.x1 ?? right, right), L.top + 0.3, L.street.z0 + L.street.sidewalk + L.street.road],
    },
    ground: { color: SITE_COLORS.meadow, y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
  };
}

/* --------------------------------------------------------------- building */

function mansard(L: BuildingLayout): Part[] {
  const W = L.width;
  const D = L.depth;
  const setback = 1.2;
  const h = L.roofRise - 0.3;
  const y = L.wallTop;
  const parts: Part[] = [
    boxFrom('roof', [-W / 2, y, -D + setback], [W, h, D - 2 * setback]),
    wedge('roof', [0, y + h / 2, -setback / 2], [setback, h, W], [0, -HALF_PI, 0]),
    wedge('roof', [0, y + h / 2, -D + setback / 2], [setback, h, W], [0, HALF_PI, 0]),
    boxFrom('roof', [-W / 2 - 0.05, y + h, -D + setback - 0.05], [W + 0.1, 0.3, D - 2 * setback + 0.1]),
    box('trim', [0, y - 0.1, 0.06], [W + 0.08, 0.2, 0.16]),
    box('trim', [0, y - 0.1, -D - 0.06], [W + 0.08, 0.2, 0.16]),
  ];
  // Dormers on both slopes, over the windows below.
  const dormer = { width: Math.min(L.window.width, 1.0), height: 1.4 };
  for (const x of L.windowXs) {
    for (const dir of [1, -1] as const) {
      const zFace = dir === 1 ? -0.2 : -D + 0.2;
      // The lower part of the dormer disappears in the slope; its window stays above it.
      parts.push(box('roof', [x, y + 0.2 + dormer.height / 2, zFace - dir * 0.45], [dormer.width + 0.4, dormer.height + 0.6, 0.9]));
      parts.push(...tagged('lucarne', windowParts(x, y + 0.75, { width: dormer.width, height: dormer.height - 0.3, sill: 0 }, zFace, dir, 'window', false)));
    }
  }
  return parts;
}

function outline(x0: number, x1: number, y0: number, y1: number, zFace: number, dir: 1 | -1): Part[] {
  const t = 0.14;
  const z = zFace + dir * 0.07;
  // On the ground floor, the lower edge stays above the ground.
  const yb = Math.max(y0, t / 2);
  return [
    box('highlight', [x0, (yb + y1) / 2, z], [t, y1 - yb + t, 0.1]),
    box('highlight', [x1, (yb + y1) / 2, z], [t, y1 - yb + t, 0.1]),
    box('highlight', [(x0 + x1) / 2, yb, z], [x1 - x0, t, 0.1]),
    box('highlight', [(x0 + x1) / 2, y1, z], [x1 - x0, t, 0.1]),
  ];
}

function buildBuilding(p: ResolvedProperty, L: BuildingLayout): SceneModel {
  const look = STYLE_LOOKS[p.style];
  const W = L.width;
  const D = L.depth;
  const { flat } = L;
  const parts: Part[] = [];

  /* Front yard, garden, parking, street. */
  const xRight = (L.parking ?? L.box)?.x1 ?? W / 2;
  parts.push(plate('paving', { x0: -W / 2 - 2, x1: xRight + 1, z0: -D - 2, z1: L.setback }, 0));
  if (L.garden) {
    for (const rect of L.garden.rects) {
      parts.push(plate('lawn', rect, 0.012));
      if (L.garden.kind === 'private') {
        parts.push(boxFrom('hedge', [rect.x0, 0, rect.z1 - 0.5], [rect.x1 - rect.x0, 1.1, 0.5]));
        for (const x of [rect.x0, rect.x1 - 0.5]) parts.push(boxFrom('hedge', [x, 0, rect.z0], [0.5, 1.1, rect.z1 - rect.z0 - 0.5]));
      } else {
        for (let x = rect.x0 + 1.2; x <= rect.x1 - 1.2; x += 3) parts.push(sphere('crown', [x, 0.35, rect.z1 - 0.9], [1.1, 0.8, 1.1]));
      }
    }
  }
  if (L.parking) {
    const r = L.parking;
    parts.push(...tagged('garage-place', [
      plate('road', r, 0.004),
      ...[r.x0 + 0.05, r.x1 - 0.05].map((x) => boxFrom('line', [x - 0.05, 0.004, r.z0], [0.1, 0.006, r.z1 - r.z0 - 0.3])),
    ]));
  }
  if (L.box) {
    parts.push(plate('road', { x0: L.box.x0 + 0.3, x1: L.box.x1 - 0.3, z0: L.box.z1, z1: L.setback }, 0.004));
    parts.push(...garageParts(L.box));
  }
  if (L.car) parts.push(...placeParts(vehicleParts('car', 1), [L.car.x, 0.004, L.car.z], 0));
  parts.push(...streetParts(L.street));

  /* Body. */
  parts.push(boxFrom('wall', [-W / 2, -GROUND_DROP, -D], [W, L.wallTop + GROUND_DROP, D]));
  const base = look.buildingRoof === 'mansard' ? (L.levels[1] ?? 3) : 0.5;
  parts.push(boxFrom('plinth', [-W / 2 - 0.02, -GROUND_DROP, -D - 0.02], [W + 0.04, base + GROUND_DROP, D + 0.04]));
  if (look.buildingRoof === 'mansard') {
    // Stone bands at every floor.
    for (const y of L.levels.slice(2, -1)) {
      parts.push(box('trim', [0, y - 0.07, 0.05], [W + 0.04, 0.14, 0.1]));
      parts.push(box('trim', [0, y - 0.07, -D - 0.05], [W + 0.04, 0.14, 0.1]));
    }
    parts.push(...mansard(L));
  } else if (look.buildingRoof === 'gable') {
    parts.push(...gableRoof(W, -D, 0, L.wallTop, 25, 0.5));
  } else {
    parts.push(...flatRoof(W, -D, 0, L.wallTop, L.roofRise));
  }

  /* Windows of every storey, on both long facades; the flat's ones are lit. */
  const clear = 1.05 + L.window.width / 2;
  const entrance = { x0: L.entranceX - clear, x1: L.entranceX + clear };
  for (let storey = 0; storey < L.facadeStoreys; storey++) {
    const y = (L.levels[storey] ?? 0) + L.window.sill;
    for (const x of L.windowXs) {
      const inFlat = storey === flat.floor && x > flat.x0 && x < flat.x1;
      const pane = inFlat ? 'window-lit' : 'window';
      if (!(storey === 0 && x > entrance.x0 && x < entrance.x1)) parts.push(...windowParts(x, y, L.window, 0, 1, pane, L.shutters));
      parts.push(...windowParts(x, y, L.window, -D, -1, pane, L.shutters));
    }
  }
  const doorH = Math.min(2.6, (L.levels[1] ?? 3) - 0.4);
  parts.push(box('window-frame', [L.entranceX, doorH / 2 + 0.05, 0.015], [1.9, doorH + 0.1, 0.05]));
  parts.push(box('door', [L.entranceX, doorH / 2, 0.035], [1.7, doorH, 0.04]));
  parts.push({ ...box('roof-edge', [L.entranceX, doorH + 0.35, 0.6], [2.6, 0.1, 1.2]), tag: 'auvent' });

  /* The flat: outline on both facades, outdoor spaces. */
  parts.push(...outline(flat.x0, flat.x1, flat.y0, flat.y1, 0, 1), ...outline(flat.x0, flat.x1, flat.y0, flat.y1, -D, -1));
  const o = L.outdoor;
  if (o) {
    if (flat.floor === 0) {
      parts.push(plate('deck', { x0: o.x0, x1: o.x1, z0: 0, z1: o.depth }, 0.15));
    } else {
      parts.push(box('slab', [(o.x0 + o.x1) / 2, flat.y0 - 0.09, o.depth / 2], [o.x1 - o.x0, 0.18, o.depth]));
      parts.push(...railing(o.x0, o.x1, flat.y0, 0, o.depth, 1));
    }
  }
  const b = L.backBalcony;
  if (b) {
    if (flat.floor === 0) {
      parts.push(plate('deck', { x0: b.x0, x1: b.x1, z0: -D - b.depth, z1: -D }, 0.15));
    } else {
      parts.push(box('slab', [(b.x0 + b.x1) / 2, flat.y0 - 0.09, -D - b.depth / 2], [b.x1 - b.x0, 0.18, b.depth]));
      parts.push(...railing(b.x0, b.x1, flat.y0, -D, b.depth, -1));
    }
  }

  // Tall buildings: the default view frames the flat and the storeys around it.
  const storey = look.storeyHeight;
  const tall = L.storeys > 8;
  const yMin = tall ? Math.max(0, flat.y0 - 2.5 * storey) : 0;
  const yMax = tall ? Math.min(L.top, flat.y1 + 2.5 * storey) : L.top;
  const zFront = Math.max(o?.depth ?? 0, 1) + (tall ? 0.5 : 1.5);
  const focus: { min: Vec3; max: Vec3 } = { min: [-W / 2 - 0.3, yMin, -D - 0.3], max: [W / 2 + 0.3, yMax, zFront] };
  return {
    parts,
    polys: [],
    materials: { ...FIXED_MATERIALS, ...styleMaterials(p), ...(L.car ? VEHICLE_MATERIALS : {}) },
    focus,
    bounds: {
      min: [-W / 2 - 2, -GROUND_DROP, -D - 2 - (b?.depth ?? 0)],
      max: [xRight + 1, L.top + 0.3, L.street.z0 + L.street.sidewalk + L.street.road],
    },
    ground: { color: '#cfcbc2', y: -GROUND_DROP },
    timeOfDay: p.timeOfDay,
    view: { azimuth: 28, polar: tall ? 74 : 70 },
  };
}

export function buildProperty(p: ResolvedProperty): SceneModel {
  return p.kind === 'house' ? buildHouse(p, houseLayout(p)) : buildBuilding(p, buildingLayout(p));
}
