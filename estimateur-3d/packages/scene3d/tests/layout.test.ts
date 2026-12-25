import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_DRAWN_FENCE_LENGTH, defaultSceneParams, describeScene, renderFallbackSvg, resolveParams, sceneNotice } from '../src/index';
import type { CarportParams, FenceParams, PergolaParams, PropertyParams, ScenePreset, VerandaParams } from '../src/index';
import { MAX_DRAWN_PLOT } from '../src/index';
import { buildingLayout, houseLayout } from '../src/layout/building';
import { fenceLayout, panelWidths } from '../src/layout/fence';
import {
  SOLAR_MODULE,
  VEHICLES,
  carportFrame,
  louverLayout,
  pergolaFrame,
  solarLayout,
  spanCount,
  spread,
  vehicleCapacity,
} from '../src/layout/frame';
import { rafterEnd, verandaLayout } from '../src/layout/glazed';
import { sunPosition } from '../src/layout/sun';
import { vehicleParts } from '../src/model/car';
import { buildModel } from '../src/model/index';
import type { Part } from '../src/model/parts';
import { countParts } from '../src/model/parts';
import { resolveCarport, resolveFence, resolvePergola, resolveProperty, resolveVeranda } from '../src/params';

const PERGOLA: ScenePreset = { family: 'frame', preset: 'pergola' };
const CARPORT: ScenePreset = { family: 'frame', preset: 'carport' };
const VERANDA: ScenePreset = { family: 'glazed', preset: 'veranda' };
const FENCE: ScenePreset = { family: 'fence', preset: 'cloture' };

const pergola = (o: Partial<PergolaParams> = {}): PergolaParams => ({ family: 'frame', preset: 'pergola', width: 4, depth: 3, height: 2.5, ...o });
const carport = (o: Partial<CarportParams> = {}): CarportParams => ({ family: 'frame', preset: 'carport', width: 6, depth: 5, height: 2.3, ...o });
const veranda = (o: Partial<VerandaParams> = {}): VerandaParams => ({ family: 'glazed', preset: 'veranda', width: 5, depth: 3.5, ...o });
const fence = (o: Partial<FenceParams> = {}): FenceParams => ({ family: 'fence', preset: 'cloture', length: 20, height: 1.5, ...o });

/** World-space bounding box of parts, rotations included (yaw · pitch · roll). */
function extent(parts: Part[]): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const part of parts) {
    const [rx, ry, rz] = part.r ?? [0, 0, 0];
    for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
      let x = sx * part.s[0];
      let y = sy * part.s[1];
      let z = sz * part.s[2];
      [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
      [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
      [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
      [x + part.p[0], y + part.p[1], z + part.p[2]].forEach((v, i) => {
        min[i] = Math.min(min[i] ?? v, v);
        max[i] = Math.max(max[i] ?? v, v);
      });
    }
  }
  return { min, max };
}

describe('helpers', () => {
  it('spreads values evenly, ends included', () => {
    expect(spread(0, 4, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(spread(-1, 1, 1)).toEqual([0]);
  });
  it('counts the spans needed for a maximum span', () => {
    expect(spanCount(4, 4)).toBe(1);
    expect(spanCount(4.1, 4)).toBe(2);
    expect(spanCount(7.5, 3)).toBe(3);
  });
});

describe('pergola layout', () => {
  it('puts posts only at the front when wall-mounted, at four corners when freestanding', () => {
    expect(pergolaFrame(resolvePergola(pergola())).posts).toHaveLength(2);
    const free = pergolaFrame(resolvePergola(pergola({ mount: 'freestanding' })));
    expect(free.posts).toHaveLength(4);
    expect(free.posts.map((p) => p.z).sort()).toEqual([0.06, 0.06, 2.94, 2.94]);
  });
  it('adds a bay beyond 4 m of width and a side post beyond 5 m of depth', () => {
    const wide = pergolaFrame(resolvePergola(pergola({ width: 6, mount: 'freestanding' })));
    expect(wide.bays).toBe(2);
    expect(wide.posts).toHaveLength(6);
    const deep = pergolaFrame(resolvePergola(pergola({ width: 6, depth: 6, mount: 'freestanding' })));
    expect(deep.sideSpans).toBe(2);
    // Intermediate side posts on the two edge rows only.
    expect(deep.posts).toHaveLength(8);
  });
  it('distributes louvers evenly inside the frame', () => {
    const frame = pergolaFrame(resolvePergola(pergola()));
    const layout = louverLayout(frame.innerDepth, frame.section);
    expect(layout.count).toBe(14);
    expect(layout.zs[0]).toBeCloseTo(frame.section + layout.pitch / 2);
    expect(layout.zs[13]).toBeCloseTo(3 - frame.section - layout.pitch / 2);
    expect(layout.chord).toBeLessThan(layout.pitch);
    const model = buildModel(resolvePergola(pergola()));
    expect(countParts(model, 'louver')).toBe(14);
    expect(countParts(buildModel(resolvePergola(pergola({ width: 6 }))), 'louver')).toBe(2 * 14);
  });
});

describe('carport layout', () => {
  it('sizes the post grid from the material spans', () => {
    expect(carportFrame(resolveCarport(carport())).posts).toHaveLength(4);
    expect(carportFrame(resolveCarport(carport({ material: 'wood' }))).postZs).toHaveLength(3);
    const adjoined = carportFrame(resolveCarport(carport({ mount: 'wall' })));
    expect(adjoined.postRows).toEqual([false, true]);
    expect(carportFrame(resolveCarport(carport({ mount: 'between-walls' }))).posts).toHaveLength(0);
  });
  it('keeps inner post rows between the vehicles', () => {
    const f = carportFrame(resolveCarport(carport({ width: 8, vehicles: 3 })));
    expect(f.bays).toBe(3);
    expect(f.vehicles).toBe(3);
    for (const x of f.vehicleXs) {
      for (const row of f.rowXs) expect(Math.abs(x - row)).toBeGreaterThan(VEHICLES.car.width / 2);
    }
    expect(carportFrame(resolveCarport(carport({ width: 8, vehicles: 3, noCenterPost: true }))).bays).toBe(1);
  });
  it('caps the vehicles to what fits and makes the posts follow the slope', () => {
    expect(vehicleCapacity(2.5, 'car')).toBe(1);
    expect(vehicleCapacity(5, 'car')).toBe(2);
    const f = carportFrame(resolveCarport(carport({ width: 3, vehicles: 3 })));
    expect(f.vehicles).toBe(1);
    const heights = f.posts.map((p) => p.height);
    expect(Math.min(...heights)).toBeCloseTo(2.3 + 0.06 * Math.tan((5 * Math.PI) / 180), 3);
    expect(Math.max(...heights)).toBeGreaterThan(2.7);
  });
  it('builds a scale car of about 4.4 × 1.8 × 1.5 m standing on the ground', () => {
    const { min, max } = extent(vehicleParts('car', 0));
    expect((max[2] ?? 0) - (min[2] ?? 0)).toBeGreaterThan(4.35);
    expect((max[2] ?? 0) - (min[2] ?? 0)).toBeLessThan(4.5);
    expect((max[0] ?? 0) - (min[0] ?? 0)).toBeGreaterThan(1.78);
    expect((max[0] ?? 0) - (min[0] ?? 0)).toBeLessThan(1.9);
    expect(max[1]).toBeCloseTo(1.5, 2);
    expect(min[1]).toBeCloseTo(0, 2);
  });
});

describe('solar module layout', () => {
  it('fills the roof without overlap or overflow', () => {
    const layout = solarLayout(6.3, 5.32);
    expect(layout.count).toBe(layout.columns * layout.rows);
    expect(layout.centers).toHaveLength(layout.count);
    // Portrait fits 5 × 2, landscape 3 × 4: landscape wins.
    expect([layout.orientation, layout.columns, layout.rows, layout.count]).toEqual(['landscape', 3, 4, 12]);
    for (const c of layout.centers) {
      expect(Math.abs(c.u) + layout.moduleU / 2).toBeLessThanOrEqual(6.3 / 2);
      expect(Math.abs(c.v) + layout.moduleV / 2).toBeLessThanOrEqual(5.32 / 2);
    }
    const us = [...new Set(layout.centers.map((c) => c.u))].sort((a, b) => a - b);
    expect((us[1] ?? 0) - (us[0] ?? 0)).toBeCloseTo(layout.moduleU + SOLAR_MODULE.gap);
  });
  it('picks the orientation that fits more modules, and none on a tiny roof', () => {
    const narrow = solarLayout(1.9, 4);
    expect(narrow.orientation).toBe('landscape');
    expect(narrow.count).toBe(3);
    expect(solarLayout(1, 1).count).toBe(0);
    const model = buildModel(resolveCarport(carport({ roof: 'solar' })));
    expect(countParts(model, 'pv')).toBe(12);
  });
});

describe('fence layout', () => {
  it('cuts panels to the module and evens out slivers', () => {
    expect(panelWidths(7.5, 2.5)).toEqual([2.5, 2.5, 2.5]);
    expect(panelWidths(6, 2.5)).toEqual([2.5, 2.5, 1]);
    const evened = panelWidths(5.1, 2.5);
    expect(evened).toHaveLength(3);
    expect(evened[1]).toBeCloseTo(1.3);
    expect(evened.reduce((a, b) => a + b, 0)).toBeCloseTo(5.1);
    expect(panelWidths(0, 2.5)).toEqual([]);
  });
  it('places one post per panel boundary on each side of the gate', () => {
    const layout = fenceLayout(resolveFence(fence({ gate: { kind: 'swing', width: 3.5 } })));
    expect(layout.segments).toHaveLength(2);
    for (const s of layout.segments) expect(s.postXs).toHaveLength(s.panels.length + 1);
    expect(layout.postCount).toBe(layout.panelCount + 2);
    const drawn = layout.segments.reduce((sum, s) => sum + (s.x1 - s.x0), 0);
    expect(drawn).toBeCloseTo(20);
    // Gate between two pillars, clear of the fence segments.
    expect(layout.pillarXs).toHaveLength(2);
    expect((layout.gate?.x1 ?? 0) - (layout.gate?.x0 ?? 0)).toBeCloseTo(3.5);
    expect(layout.segments[0]?.x1).toBeLessThanOrEqual((layout.gate?.x0 ?? 0) - layout.pillarWidth + 1e-9);
    expect(layout.xMin).toBeCloseTo(-layout.xMax);
  });
  it('bounds what is drawn and says so', () => {
    const p = resolveFence(fence({ length: 80 }));
    expect(p.drawnLength).toBe(MAX_DRAWN_FENCE_LENGTH);
    expect(p.truncated).toBe(true);
    const layout = fenceLayout(p);
    expect(layout.xMax - layout.xMin).toBeCloseTo(30);
    expect(layout.segments[0]?.ghostFrom).not.toBeNull();
    expect(sceneNotice(FENCE, fence({ length: 80 }))).toContain('30 m');
    expect(sceneNotice(FENCE, fence({ length: 20 }))).toBeNull();
    expect(countParts(buildModel(p), 'ghost-0')).toBe(1);
  });
  it('handles a fence without gate and a gate without fence', () => {
    const plain = fenceLayout(resolveFence(fence({ length: 10 })));
    expect(plain.segments).toHaveLength(1);
    expect(plain.panelCount).toBe(4);
    expect(plain.pillarXs).toHaveLength(0);
    const gateOnly = fenceLayout(resolveFence(fence({ length: 0, gate: { kind: 'sliding', width: 4 }, pedestrianGate: true })));
    expect(gateOnly.segments).toHaveLength(0);
    expect(gateOnly.pillarXs).toHaveLength(3);
  });
});

describe('veranda layout', () => {
  it('derives the roof from the pitch', () => {
    const layout = verandaLayout(resolveVeranda(veranda({ roofPitch: 12 })));
    expect(layout.ridgeHeight).toBeCloseTo(2.2 + 3.5 * Math.tan((12 * Math.PI) / 180));
    expect(layout.slopeLength).toBeGreaterThan(3.5);
    expect(layout.cut).toBe(0);
    expect(layout.area).toBeCloseTo(17.5);
    expect(layout.rafterXs[0]).toBeCloseTo(-2.5 + layout.section / 2);
  });
  it('shortens the rafters over a cut corner and adds one where the cut starts', () => {
    const p = resolveVeranda(veranda({ width: 6, depth: 4, shape: 'cut-corner' }));
    const layout = verandaLayout(p);
    expect(layout.cut).toBeCloseTo(1.2);
    expect(layout.rafterXs.some((x) => Math.abs(x - (3 - 1.2)) < 1e-9)).toBe(true);
    expect(rafterEnd(p, layout.cut, 0)).toBe(4);
    expect(rafterEnd(p, layout.cut, 3)).toBeCloseTo(4 - 1.2);
    expect(layout.frontWidth).toBeCloseTo(6 - 2.4);
    expect(buildModel(p).polys.length).toBeGreaterThan(0);
  });
});

describe('sun', () => {
  it('rises in the east, culminates in the south, sets in the west', () => {
    const morning = sunPosition(8);
    const noon = sunPosition(13);
    const evening = sunPosition(19);
    expect(morning.direction[0]).toBeGreaterThan(0);
    expect(evening.direction[0]).toBeLessThan(0);
    expect(noon.elevation).toBeGreaterThan(morning.elevation);
    expect(noon.direction[2]).toBeGreaterThan(0.4);
    for (const s of [morning, noon, evening]) expect(Math.hypot(...s.direction)).toBeCloseTo(1);
  });
});

describe('params', () => {
  it('clamps values and fills defaults', () => {
    const p = resolvePergola(pergola({ width: 50, height: 1, louverAngle: 500, color: 'red' as never }));
    expect([p.width, p.height, p.louverAngle, p.color]).toEqual([8, 2.2, 135, '#383e42']);
    expect(resolvePergola(pergola({ sides: { back: 'glass' } })).sides.back).toBe('none');
    expect(resolveCarport(carport({ mount: 'wall', sideWalls: { left: true, right: true } })).sideWalls).toEqual({ left: false, right: true, back: false });
    expect(resolveVeranda(veranda({ leaves: 20 })).leaves).toBe(8);
  });
  it('rejects params of another preset', () => {
    expect(() => describeScene(PERGOLA, carport())).toThrow(/params are for frame\/carport/);
    expect(() => renderFallbackSvg(FENCE, veranda())).toThrow();
  });
});

describe('scene models', () => {
  const cases = [
    resolveParams(pergola({ width: 6, roof: 'canvas', led: true, heater: true, sides: { left: 'zip-screen', front: 'glass', right: 'slats' } })),
    resolveParams(pergola({ roof: 'wood', mount: 'freestanding' })),
    resolveParams(carport({ roof: 'solar', vehicles: 2, mount: 'wall', sideWalls: { right: true, back: true } })),
    resolveParams(carport({ roof: 'steel-deck', vehicleKind: 'van', mount: 'between-walls' })),
    resolveParams(veranda({ shape: 'l-shape', roof: 'mixed', opening: 'hinged', openAmount: 1 })),
    resolveParams(veranda({ shape: 'cut-corner', opening: 'pocket', openAmount: 0.5 })),
    resolveParams(fence({ length: 80, type: 'wall-railing', gate: { kind: 'sliding', width: 4, open: 1 }, pedestrianGate: true })),
    resolveParams(fence({ type: 'wood', gate: { kind: 'swing', width: 3, style: 'open', open: 0.5 }, pillars: false })),
  ];
  it.each(cases.map((p) => [`${p.preset}`, p] as const))('%s: every part has a material, a size and stands above the ground', (_, p) => {
    const model = buildModel(p);
    expect(model.parts.length).toBeGreaterThan(10);
    for (const part of [...model.parts, ...model.polys]) expect(model.materials[part.mat], part.mat).toBeDefined();
    for (const part of model.parts) {
      for (const v of [...part.p, ...part.s]) expect(Number.isFinite(v)).toBe(true);
      for (const s of part.s) expect(s).toBeGreaterThan(0);
    }
    expect(extent(model.parts).min[1]).toBeGreaterThanOrEqual(model.ground.y - 1e-6);
    // The framed box lies inside the scene bounds.
    model.focus.min.forEach((v, i) => expect(v).toBeGreaterThanOrEqual((model.bounds.min[i] ?? 0) - 1e-6));
    model.focus.max.forEach((v, i) => expect(v).toBeLessThanOrEqual((model.bounds.max[i] ?? 0) + 1e-6));
  });
  it('is deterministic', () => {
    for (const p of cases) expect(buildModel(p)).toEqual(buildModel(p));
  });
});

describe('describeScene', () => {
  it('describes a pergola in French', () => {
    const text = describeScene(PERGOLA, pergola({ led: true, sides: { left: 'zip-screen' } }));
    expect(text).toContain('Pergola bioclimatique adossée à la façade, 4 m de large sur 3 m d\'avancée');
    expect(text).toContain('14 lames orientables, ouvertes à 45°');
    expect(text).toContain('Côté gauche fermé par un store zip');
    expect(text).toContain('Éclairage LED');
    expect(describeScene(PERGOLA, pergola({ depth: 3.5, louverAngle: 0 }))).toContain('3,5 m');
  });
  it('describes the other presets', () => {
    expect(describeScene(CARPORT, carport({ roof: 'solar', vehicles: 2 }))).toMatch(/Carport en aluminium autoporté.*12 modules photovoltaïques.*2 voitures/);
    expect(describeScene(VERANDA, veranda())).toMatch(/Véranda rectangulaire adossée.*17,5 m².*3 vantaux coulissants/);
    const text = describeScene(FENCE, fence({ length: 80, gate: { kind: 'sliding', width: 4, open: 0.5 }, pedestrianGate: true }));
    expect(text).toMatch(/Clôture en grillage rigide de 80 m.*Portail coulissant semi-ajouré de 4 m, ouvert à 50 %.*Portillon.*seuls 30 m sont représentés/);
  });
  it('has a description for every default configuration', () => {
    for (const preset of [PERGOLA, CARPORT, VERANDA, FENCE]) {
      expect(describeScene(preset, defaultSceneParams(preset)).length).toBeGreaterThan(60);
    }
  });
});

describe('renderFallbackSvg', () => {
  it.each([[PERGOLA], [CARPORT], [VERANDA], [FENCE]])('returns an accessible, well-formed SVG for %o', (preset) => {
    const params = defaultSceneParams(preset);
    const svg = renderFallbackSvg(preset, params);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain('<title>');
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    expect((svg.match(/<rect /g) ?? []).length).toBeGreaterThan(2);
    // Every opening tag is closed: self-closing shapes, paired text / title.
    expect((svg.match(/<text /g) ?? []).length).toBe((svg.match(/<\/text>/g) ?? []).length);
    // No attribute twice in a tag: an SVG file (`<img src>`) with a duplicate does not display.
    for (const tag of svg.match(/<[a-z]+\s[^>]*>/g) ?? []) {
      const names = [...tag.matchAll(/\s([a-z-]+)="/g)].map((match) => match[1]);
      expect(new Set(names).size, tag).toBe(names.length);
    }
  });
  it('escapes text and reports a truncated fence', () => {
    expect(renderFallbackSvg(PERGOLA, pergola())).toContain('d&#39;avancée');
    expect(renderFallbackSvg(FENCE, fence({ length: 80 }))).toContain('30 m représentés sur 80 m');
  });
});

describe('light entry', () => {
  const src = join(import.meta.dirname, '../src');
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
  it('only reaches three through a dynamic import', () => {
    const index = readFileSync(join(src, 'index.ts'), 'utf8');
    expect(index).toContain("await import('./three/index')");
    for (const file of files(src)) {
      // Same for the models at home (ar/): what the entry loads of them is checked in ar.test.ts.
      if ([join(src, 'three'), join(src, 'ar')].some((dir) => file.startsWith(dir))) continue;
      const code = readFileSync(file, 'utf8');
      expect(code, file).not.toMatch(/from ['"]three/);
      expect(code, file).not.toMatch(/from ['"]\.\.?\/three\//);
    }
  });
});

/* ------------------------------------------------------------- property */

const PROPERTY: ScenePreset = { family: 'building', preset: 'immobilier' };
const house = (o: Partial<PropertyParams> = {}): PropertyParams => ({ family: 'building', preset: 'immobilier', kind: 'house', area: 110, rooms: 5, ...o });
const flat = (o: Partial<PropertyParams> = {}): PropertyParams => ({ family: 'building', preset: 'immobilier', kind: 'apartment', area: 65, rooms: 3, floor: 2, ...o });

describe('property layout', () => {
  it('spreads the living area over the storeys of a house, one street window per room', () => {
    const two = houseLayout(resolveProperty(house({ storeys: 2 })));
    // 110 m² plus 10 % of walls, on two storeys.
    expect(two.width * two.depth * 2).toBeCloseTo(121, 6);
    expect(two.windows.map((xs) => xs.length)).toEqual([3, 2]);
    const one = houseLayout(resolveProperty(house({ storeys: 1 })));
    expect(one.width * one.depth).toBeCloseTo(121, 6);
    expect(one.wallHeight).toBeLessThan(two.wallHeight);
    // The door takes a slot of the ground floor, away from the windows.
    for (const x of two.windows[0] ?? []) expect(Math.abs(x - two.doorX)).toBeGreaterThan(1);
  });
  it('draws a garage, a terrace and an upstairs balcony only when asked', () => {
    const bare = houseLayout(resolveProperty(house()));
    expect([bare.garage, bare.terrace, bare.balcony]).toEqual([null, null, null]);
    const full = houseLayout(resolveProperty(house({ parking: true, terrace: true, balcony: true })));
    expect(full.garage).not.toBeNull();
    expect(full.terrace).not.toBeNull();
    expect(full.balcony?.x).toBe(full.windows[1]?.[0]);
    // No balcony on a single-storey house.
    expect(houseLayout(resolveProperty(house({ storeys: 1, balcony: true }))).balcony).toBeNull();
  });
  it('draws the plot with its area, up to the cap, and trees only in a garden', () => {
    const area = (r: { x0: number; x1: number; z0: number; z1: number } | null): number => (r ? (r.x1 - r.x0) * (r.z1 - r.z0) : 0);
    expect(area(houseLayout(resolveProperty(house({ plot: 800 }))).plot)).toBeCloseTo(800, 6);
    const big = resolveProperty(house({ plot: 5000, garden: true }));
    expect([big.drawnPlot, big.plotTruncated]).toEqual([MAX_DRAWN_PLOT, true]);
    const layout = houseLayout(big);
    expect(area(layout.plot)).toBeCloseTo(MAX_DRAWN_PLOT, 6);
    expect(layout.trees.length).toBeGreaterThanOrEqual(3);
    for (const tree of layout.trees) {
      expect(tree.x - tree.size / 2).toBeGreaterThanOrEqual(layout.plot!.x0);
      expect(tree.z + tree.size / 2).toBeLessThanOrEqual(layout.plot!.z1);
      // Never on the house.
      expect(Math.abs(tree.x) > layout.width / 2 || tree.z < -layout.depth).toBe(true);
    }
    expect(houseLayout(resolveProperty(house({ plot: 800 }))).trees).toEqual([]);
    expect(houseLayout(resolveProperty(house({ plot: 0, garden: true }))).plot).toBeNull();
  });
  it('puts the flat on its floor, with at least one storey above it', () => {
    const low = buildingLayout(resolveProperty(flat({ floor: 0, style: 'postwar' })));
    expect(low.storeys).toBe(5);
    expect(low.flat.y0).toBe(0);
    const high = buildingLayout(resolveProperty(flat({ floor: 12 })));
    expect(high.storeys).toBe(14);
    expect(high.flat.y0).toBeCloseTo(3 + 11 * 2.9, 6);
    expect(high.flat.y1).toBeCloseTo(3 + 12 * 2.9, 6);
    // Mansard: the last storey is in the roof, the flat never is.
    const old = buildingLayout(resolveProperty(flat({ floor: 5, style: 'traditional' })));
    expect([old.storeys, old.facadeStoreys]).toEqual([7, 6]);
    expect(old.flat.y1).toBeLessThanOrEqual(old.wallTop);
    // One window per room of the flat, within its span.
    const inFlat = (l: ReturnType<typeof buildingLayout>): number => l.windowXs.filter((x) => x > l.flat.x0 && x < l.flat.x1).length;
    expect(inFlat(buildingLayout(resolveProperty(flat({ rooms: 3 }))))).toBe(3);
    expect(inFlat(buildingLayout(resolveProperty(flat({ area: 20, rooms: 9 }))))).toBe(2);
  });
  it('keeps every answer of the form unchanged, and ignores what does not apply', () => {
    const p = resolveProperty(house({ area: 500, rooms: 15, plot: 10_000, storeys: 1 }));
    expect([p.area, p.rooms, p.plot, p.storeys]).toEqual([500, 15, 10_000, 1]);
    expect(resolveProperty(flat({ floor: 40, area: 9, rooms: 1 })).floor).toBe(40);
    expect(resolveProperty(flat({ style: 'gothique' as never })).style).toBe('suburban');
  });
});

describe('property models', () => {
  const cases = [
    resolveProperty(house()),
    resolveProperty(house({ storeys: 1, style: 'traditional', parking: true, terrace: true, plot: 5000, garden: true })),
    resolveProperty(house({ storeys: 2, style: 'contemporary', balcony: true, plot: 0, rooms: 15, area: 500 })),
    resolveProperty(house({ style: 'postwar', area: 9, rooms: 1, plot: 100, parking: true })),
    resolveProperty(flat()),
    resolveProperty(flat({ floor: 0, style: 'traditional', garden: true, terrace: true, balcony: true, parking: true })),
    resolveProperty(flat({ floor: 40, style: 'contemporary', area: 500, rooms: 15, balcony: true })),
    resolveProperty(flat({ floor: 3, style: 'postwar', garden: true, parking: true })),
  ];
  it.each(cases.map((p, i) => [`${p.kind} ${i}`, p] as const))('%s: valid parts, above the ground, framed inside the bounds', (_, p) => {
    const model = buildModel(p);
    for (const part of [...model.parts, ...model.polys]) expect(model.materials[part.mat], part.mat).toBeDefined();
    for (const part of model.parts) {
      for (const v of [...part.p, ...part.s]) expect(Number.isFinite(v)).toBe(true);
      for (const s of part.s) expect(s).toBeGreaterThan(0);
    }
    expect(extent(model.parts).min[1]).toBeGreaterThanOrEqual(model.ground.y - 1e-6);
    model.focus.min.forEach((v, i) => expect(v).toBeGreaterThanOrEqual((model.bounds.min[i] ?? 0) - 1e-6));
    model.focus.max.forEach((v, i) => expect(v).toBeLessThanOrEqual((model.bounds.max[i] ?? 0) + 1e-6));
    // One instanced mesh per (material, shape): well under the draw-call budget, shadows included.
    expect(new Set(model.parts.map((part) => `${part.mat}|${part.shape}`)).size + model.polys.length).toBeLessThanOrEqual(40);
  });
  it('draws exactly the parking that goes with the property', () => {
    const at = (parking: PropertyParams['parking'], o: Partial<PropertyParams> = {}) => houseLayout(resolveProperty(house({ storeys: 1, parking, ...o })));
    expect(at(true)).toEqual(at('both'));
    // A garage alone has no car on its drive, a space alone has its car and no garage.
    expect([at('garage').garage, at('garage').space, at('garage').car].map(Boolean)).toEqual([true, false, false]);
    expect([at('space').garage, at('space').space, at('space').car].map(Boolean)).toEqual([false, true, true]);
    expect([at('both').garage, at('both').space, at('both').car].map(Boolean)).toEqual([true, false, true]);
    const below = (parking: PropertyParams['parking']) => buildingLayout(resolveProperty(flat({ parking })));
    expect(below(true)).toEqual(below('space'));
    expect([below('garage').box, below('garage').parking, below('garage').car].map(Boolean)).toEqual([true, false, false]);
    expect([below('space').box, below('space').parking, below('space').car].map(Boolean)).toEqual([false, true, true]);
    // Side by side, without touching.
    const { box, parking } = below('both');
    expect(parking?.x0).toBeGreaterThan(box?.x1 ?? Infinity);
    expect(buildModel(resolveProperty(flat({ parking: 'garage' }))).parts.filter((p) => p.mat === 'garage-door')).toHaveLength(1);
  });
  it('puts an outbuilding at the end of the garden, away from the house, or none', () => {
    const { shed, plot, depth, garage, trees } = houseLayout(resolveProperty(house({ storeys: 1, garden: true, outbuilding: true, parking: 'garage' })));
    if (!shed || !plot) throw new Error('no outbuilding');
    expect(shed.x1).toBeLessThan(plot.x1);
    expect(shed.z0).toBeGreaterThan(plot.z0);
    expect(shed.z1).toBeLessThan(-depth);
    expect(shed.z1).toBeLessThan(garage?.z0 ?? 0);
    for (const t of trees) expect(t.x > shed.x0 && t.x < shed.x1 && t.z > shed.z0 && t.z < shed.z1).toBe(false);
    // The plot is too small for one, or there is no plot at all.
    expect(houseLayout(resolveProperty(house({ storeys: 1, area: 200, plot: 260, outbuilding: true }))).shed).toBeNull();
    expect(resolveProperty(flat({ outbuilding: true })).outbuilding).toBe(false);
  });
  it('lights the windows of the flat only', () => {
    const model = buildModel(resolveProperty(flat({ rooms: 3 })));
    // Three windows on each of the two long facades.
    expect(countParts(model, 'window-lit')).toBe(6);
    expect(countParts(model, 'highlight')).toBe(8);
    expect(countParts(buildModel(resolveProperty(house())), 'window-lit')).toBe(0);
  });
  it('is deterministic', () => {
    for (const p of cases) expect(buildModel(p)).toEqual(buildModel(p));
  });
});

describe('property description and fallback', () => {
  /** French typography: no-break spaces before the colon and the units, narrow ones between thousands. */
  const plain = (text: string | null): string | null => text && text.replace(/[\u00a0\u202f]/g, ' ');
  it('describes a house and a flat in French', () => {
    expect(plain(describeScene(PROPERTY, house({ storeys: 1, parking: true, plot: 600, garden: true })))).toMatch(
      /^Maison de plain-pied de style pavillonnaire d'environ 110 m² habitables, 5 pièces, toit de tuiles à deux pentes\. Terrain d'environ 600 m², avec jardin et arbres\. Garage attenant\.$/,
    );
    expect(plain(describeScene(PROPERTY, house({ storeys: 1, parking: 'space', plot: 600, garden: true, outbuilding: true })))).toMatch(/Place de stationnement à côté de la maison(,| et) dépendance au fond du jardin\.$/);
    expect(plain(describeScene(PROPERTY, flat({ parking: 'garage' })))).toMatch(/Garage fermé à côté de l'immeuble\.$/);
    const text = plain(describeScene(PROPERTY, flat({ floor: 0, balcony: true, garden: true })));
    expect(text).toContain("Appartement d'environ 65 m², 3 pièces, au rez-de-chaussée d'un immeuble de résidence à toit de tuiles de 4 niveaux.");
    expect(text).toContain('Balcon et jardin privatif.');
    expect(plain(describeScene(PROPERTY, flat({ floor: 1 })))).toContain('au 1er étage');
    expect(plain(describeScene(PROPERTY, flat({ floor: 7 })))).toContain('au 7e étage');
    expect(describeScene(PROPERTY, defaultSceneParams(PROPERTY)).length).toBeGreaterThan(60);
  });
  it('says when the plot is larger than what is drawn', () => {
    const notice = sceneNotice(PROPERTY, house({ plot: 5000 }));
    expect(plain(notice)).toBe('Terrain de 5 000 m² : seuls 1 500 m² autour de la maison sont représentés.');
    expect(notice).toContain('5\u202f000\u00a0m²\u00a0:');
    expect(sceneNotice(PROPERTY, house({ plot: 1500 }))).toBeNull();
    expect(sceneNotice(PROPERTY, flat())).toBeNull();
  });
  it.each([
    ['maison', house({ parking: true, terrace: true, balcony: true })],
    ['maison contemporaine', house({ style: 'contemporary', plot: 0 })],
    ['appartement', flat({ balcony: true })],
    ['appartement ancien', flat({ style: 'traditional', floor: 4 })],
  ])('draws an accessible schematic of a %s', (_, params) => {
    const svg = renderFallbackSvg(PROPERTY, params);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true);
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    expect((svg.match(/<rect /g) ?? []).length).toBeGreaterThan(5);
  });
});

describe('fallback SVG markup', () => {
  // A repeated attribute makes the whole document invalid: shown as an image, it would not load.
  it.each([[PERGOLA], [CARPORT], [VERANDA], [FENCE], [PROPERTY]])('never repeats an attribute in a tag (%o)', (preset) => {
    const variants = preset === PROPERTY ? [house({ terrace: true, balcony: true, parking: true }), flat({ balcony: true })] : [defaultSceneParams(preset)];
    for (const params of variants) {
      const svg = renderFallbackSvg(preset, params);
      for (const tag of svg.match(/<[a-z]+\b[^>]*>/g) ?? []) {
        const names = [...tag.matchAll(/\s([a-zA-Z:-]+)="/g)].map((match) => match[1]);
        expect(new Set(names).size, tag).toBe(names.length);
      }
    }
  });
});
