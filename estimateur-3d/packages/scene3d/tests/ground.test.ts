import { describe, expect, it } from 'vitest';
import { MAX_DRAWN_LAWN_AREA, MAX_DRAWN_PATH_LENGTH, defaultSceneParams, describeScene, renderFallbackSvg, sceneNotice } from '../src/index';
import type { ScenePreset, TerraceParams } from '../src/index';
import {
  DECK,
  deckTop,
  freeEdges,
  lawnLayout,
  lightSpots,
  pathLayout,
  perimeterLength,
  planterLayout,
  railingLayout,
  stairsLayout,
  terraceArea,
  terraceZones,
} from '../src/layout/ground';
import { boardLayout, concreteBays, pathPieces, tileLayout } from '../src/layout/ground-detail';
import { GROUND_DROP } from '../src/model/common';
import { buildModel } from '../src/model/index';
import type { Part } from '../src/model/parts';
import { countParts } from '../src/model/parts';
import { resolveParams, resolveTerrace } from '../src/params';

const TERRACE: ScenePreset = { family: 'ground', preset: 'terrasse' };
const terrace = (o: Partial<TerraceParams> = {}): TerraceParams => ({ family: 'ground', preset: 'terrasse', length: 5, width: 4, ...o });
const resolved = (o: Partial<TerraceParams> = {}) => resolveTerrace(terrace(o));
/** Descriptions use non-breaking spaces before units and colons. */
const plain = (text: string | null): string => (text ?? '').replace(/ /g, ' ');

/** True when the point lies on the terrace footprint (edges included). */
function onFootprint(p: TerraceParams, x: number, z: number): boolean {
  return terraceZones(resolveTerrace(p)).some((zone) => x >= zone.x0 - 1e-6 && x <= zone.x1 + 1e-6 && z >= zone.z0 - 1e-6 && z <= zone.z1 + 1e-6);
}

function lowest(parts: Part[]): number {
  return Math.min(...parts.map((part) => part.p[1] - part.s[1] / 2));
}

describe('terrace layout', () => {
  it('raises the deck with its steps, more for a raised terrace', () => {
    expect(deckTop(resolved())).toBeCloseTo(0.15);
    expect(deckTop(resolved({ steps: 2 }))).toBeCloseTo(0.45);
    expect(deckTop(resolved({ steps: 6 }))).toBeCloseTo(0.6);
    expect(deckTop(resolved({ raised: true }))).toBeCloseTo(0.75);
    expect(deckTop(resolved({ raised: true, steps: 5 }))).toBeCloseTo(1.02);
    expect(deckTop(resolved({ raised: true, steps: 10 }))).toBeCloseTo(1.87);
  });

  it('leaves out the front right quarter of an L, like the price module', () => {
    expect(terraceArea(resolved())).toBeCloseTo(20);
    expect(terraceArea(resolved({ shape: 'l-shape', length: 6 }))).toBeCloseTo(18);
    expect(perimeterLength(freeEdges(resolved()))).toBeCloseTo(13);
    expect(perimeterLength(freeEdges(resolved({ shape: 'l-shape' })))).toBeCloseTo(13);
  });

  it('lays the boards parallel to the facade, staggered, without leaving the footprint', () => {
    for (const shape of ['rectangle', 'l-shape'] as const) {
      const p = terrace({ length: 9.3, width: 4.1, shape });
      const boards = boardLayout(resolveTerrace(p));
      const rows = new Map<number, typeof boards>();
      for (const board of boards) {
        expect(board.x1 - board.x0).toBeLessThanOrEqual(DECK.boardLength + 1e-9);
        expect(onFootprint(p, board.x0, board.z) && onFootprint(p, board.x1, board.z)).toBe(true);
        rows.set(board.z, [...(rows.get(board.z) ?? []), board]);
      }
      // Each row covers its whole length but for the butt joints.
      let covered = 0;
      for (const [z, row] of rows) {
        const span = z < 4.1 / 2 || shape === 'rectangle' ? 9.3 : 9.3 / 2;
        const length = row.reduce((sum, b) => sum + b.x1 - b.x0, 0);
        expect(length).toBeGreaterThan(span - 0.02);
        expect(length).toBeLessThanOrEqual(span + 1e-9);
        covered += length * (4.1 / rows.size);
      }
      expect(covered).toBeCloseTo(terraceArea(resolveTerrace(p)), 0);
      // Joints of neighbouring rows do not line up.
      const cuts = [...rows.values()].map((row) => row.map((b) => b.x1).sort((a, b) => a - b)[0]);
      expect(new Set(cuts.slice(0, 3).map((x) => x?.toFixed(2))).size).toBe(3);
    }
  });

  it('cuts 60 cm tiles at the edges and never tiles the notch of an L', () => {
    const tiles = tileLayout(resolved({ material: 'porcelain' }));
    expect(tiles).toHaveLength(9 * 7);
    const area = tiles.reduce((sum, t) => sum + (t.sx + DECK.joint) * (t.sz + DECK.joint), 0);
    expect(area).toBeCloseTo(20);
    const p = terrace({ material: 'stone', shape: 'l-shape', length: 8, width: 5 });
    const stones = tileLayout(resolveTerrace(p));
    expect(stones.length).toBeGreaterThan(80);
    for (const t of stones) expect(onFootprint(p, t.x, t.z)).toBe(true);
    expect(stones.some((t) => t.x > 0 && t.z > 2.5)).toBe(false);
  });

  it('runs the railing along the free edges, open at the stairs, and caps it', () => {
    const full = railingLayout(resolved({ railing: 60 }));
    expect(full.drawn).toBeCloseTo(13);
    for (let i = 1; i < full.posts.length; i++) {
      const [a, b] = [full.posts[i - 1], full.posts[i]];
      if (a && b) expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThanOrEqual(DECK.railingPostSpacing + 0.08);
    }
    const stairs = stairsLayout(resolved({ railing: 60, steps: 3 }));
    expect(stairs?.width).toBeCloseTo(1.2);
    expect(railingLayout(resolved({ railing: 60, steps: 3 })).drawn).toBeCloseTo(13 - 1.2);
    const partial = railingLayout(resolved({ railing: 6 }));
    expect(partial.drawn).toBeCloseTo(6);
    expect(partial.runs).toHaveLength(2);
    expect(railingLayout(resolved({ railing: 6, terrace: false })).runs).toHaveLength(0);
  });

  it('spreads the lights along the edges and keeps them clear of the planter', () => {
    const p = resolved({ lights: 8 });
    expect(lightSpots(p)).toHaveLength(8);
    for (const [x, z] of lightSpots(p)) expect(onFootprint(terrace(), x, z)).toBe(true);
    const planter = planterLayout(resolved({ planter: true, lights: 20 }));
    expect(planter).not.toBeNull();
    for (const [x, z] of lightSpots(resolved({ planter: true, lights: 20 }))) {
      if (planter) expect(x > planter.x0 - 0.1 && x < planter.x1 + 0.1 && z < planter.z1 + 0.1).toBe(false);
    }
    expect(planterLayout(resolved({ planter: true, length: 1, width: 1, shape: 'l-shape' }))).toBeNull();
  });

  it('draws the lawn in front of the terrace, up to the drawing limit', () => {
    const lawn = lawnLayout(resolved({ lawn: 120 }));
    expect(lawn && (lawn.x1 - lawn.x0) * (lawn.z1 - lawn.z0)).toBeCloseTo(120);
    expect(lawn?.z0).toBeGreaterThan(4);
    const big = lawnLayout(resolved({ lawn: 2000 }));
    expect(big?.drawnArea).toBe(MAX_DRAWN_LAWN_AREA);
    expect(big?.truncated).toBe(true);
    expect(lawnLayout(resolved({ lawn: 0 }))).toBeNull();
  });

  it('starts the path at the foot of the stairs and paves it in running bond', () => {
    const p = resolved({ steps: 2, path: { length: 6, width: 1.2, material: 'pavers' } });
    const path = pathLayout(p);
    expect(path?.z0).toBeCloseTo(4 + 2 * DECK.tread);
    const pieces = pathPieces(p);
    const area = pieces.reduce((sum, t) => sum + (t.sx + 0.008) * (t.sz + 0.008), 0);
    expect(area).toBeCloseTo(6 * 1.2, 1);
    for (const t of pieces) expect(Math.abs(t.x) + t.sx / 2).toBeLessThanOrEqual(0.6 + 1e-9);
    const gravel = pathPieces(resolved({ path: { length: 6, width: 1.2, material: 'gravel' } }));
    expect(gravel.map((piece) => piece.sz)).toEqual([1.5, 1.5, 1.5, 1.5]);
    const bays = pathPieces(resolved({ path: { length: 6, width: 1.5, material: 'concrete' } }));
    expect(bays).toHaveLength(4);
    for (const bay of bays) expect(bay.sx).toBeCloseTo(1.5 - 0.012);
    const long = resolved({ terrace: false, path: { length: 50, width: 1, material: 'slabs' } });
    expect(long.path?.drawnLength).toBe(MAX_DRAWN_PATH_LENGTH);
    expect(pathLayout(long)?.z0).toBeCloseTo(0.3);
  });
});

describe('terrace params', () => {
  it('clamps to the documented ranges and keeps values inside them', () => {
    const p = resolved({ length: 30, width: 0.2, railing: 33.5, steps: 2.6, lights: 40, lawn: 1999, path: { length: 80, width: 0.1 } });
    expect([p.length, p.width, p.railing, p.steps, p.lights, p.lawn]).toEqual([15, 1, 33.5, 3, 20, 1999]);
    expect(p.path).toEqual({ length: 50, width: 0.6, material: 'pavers', drawnLength: MAX_DRAWN_PATH_LENGTH, truncated: true });
    expect([p.terrace, p.shape, p.material, p.raised, p.lawnKind, p.timeOfDay]).toEqual([true, 'rectangle', 'composite', false, 'seeded', 15]);
    expect(resolveParams(defaultSceneParams(TERRACE))).toMatchObject({ length: 5, width: 4, path: null });
  });
});

describe('terrace scene model', () => {
  const cases: TerraceParams[] = [
    terrace(),
    terrace({ material: 'pine', raised: true, steps: 5, railing: 40, lights: 12, planter: true }),
    terrace({ material: 'exotic', shape: 'l-shape', length: 8, width: 5, steps: 2, railing: 10, planter: true, lights: 6 }),
    terrace({ material: 'porcelain', length: 15, width: 10, steps: 1, lawn: 2000, lawnKind: 'turf' }),
    terrace({ material: 'stone', shape: 'l-shape', raised: true, steps: 4, railing: 20, path: { length: 50, width: 3, material: 'pavers' } }),
    terrace({ material: 'concrete', shape: 'l-shape', lawn: 80, path: { length: 10, width: 1, material: 'gravel' } }),
    terrace({ material: 'concrete', raised: true, steps: 10, path: { length: 5, width: 2, material: 'concrete' } }),
    terrace({ terrace: false, lawn: 300, lawnKind: 'turf', path: { length: 12, width: 1.2, material: 'slabs' } }),
    terrace({ terrace: false }),
  ];

  it.each(cases.map((p, i) => [i, p] as const))('case %i: every part has a material, a size and stands above the ground', (_, params) => {
    const model = buildModel(resolveTerrace(params));
    expect(model.parts.length).toBeGreaterThan(5);
    for (const part of model.parts) {
      expect(model.materials[part.mat], part.mat).toBeDefined();
      for (const v of [...part.p, ...part.s]) expect(Number.isFinite(v)).toBe(true);
      for (const s of part.s) expect(s).toBeGreaterThan(0);
    }
    expect(lowest(model.parts)).toBeGreaterThanOrEqual(model.ground.y - 1e-6);
    model.focus.min.forEach((v, i) => expect(v).toBeGreaterThanOrEqual((model.bounds.min[i] ?? 0) - 1e-6));
    model.focus.max.forEach((v, i) => expect(v).toBeLessThanOrEqual((model.bounds.max[i] ?? 0) + 1e-6));
    expect(buildModel(resolveTerrace(params))).toEqual(model);
  });

  it('shows the covering: boards, tiles or a slab, in the colours of the material', () => {
    const boards = buildModel(resolved());
    const count = (model: ReturnType<typeof buildModel>) => countParts(model, 'deck-0') + countParts(model, 'deck-1') + countParts(model, 'deck-2');
    // Boards plus one fascia board per free edge.
    expect(count(boards)).toBe(boardLayout(resolved()).length + 3);
    const tiles = buildModel(resolved({ material: 'porcelain' }));
    expect(count(tiles)).toBe(tileLayout(resolved({ material: 'porcelain' })).length);
    const slab = buildModel(resolved({ material: 'concrete' }));
    expect(count(slab)).toBe(0);
    // The slab and its bays between the saw cuts.
    expect(countParts(slab, 'concrete')).toBe(1 + concreteBays(resolved({ material: 'concrete' })).length);
    expect(concreteBays(resolved({ material: 'concrete' }))).toHaveLength(4);
    expect(countParts(slab, 'concrete-joint')).toBeGreaterThan(0);
    const colours = new Set(['pine', 'exotic', 'composite', 'porcelain', 'stone'].map((m) => buildModel(resolved({ material: m as never })).materials['deck-0']?.color));
    expect(colours.size).toBe(5);
  });

  it('puts a raised deck on posts and lifts the French window to the deck', () => {
    const p = resolved({ raised: true, steps: 5, material: 'pine' });
    const model = buildModel(p);
    const top = -GROUND_DROP + deckTop(p);
    expect(countParts(model, 'deck-frame')).toBeGreaterThanOrEqual(6);
    const posts = model.parts.filter((part) => part.mat === 'deck-frame');
    expect(lowest(posts)).toBeCloseTo(-GROUND_DROP);
    const window = model.parts.filter((part) => part.mat === 'window');
    expect(lowest(window)).toBeGreaterThan(top);
    // Five steps going down to the garden in front of the deck.
    const steps = model.parts.filter((part) => part.mat === 'deck-1' && part.p[2] > p.width + 0.05);
    expect(steps).toHaveLength(5);
    const ground = buildModel(resolved({ material: 'stone', raised: true }));
    expect(countParts(ground, 'deck-masonry')).toBe(1);
  });

  it('draws the options and the garden', () => {
    const model = buildModel(resolved({ railing: 13, lights: 6, planter: true, lawn: 60, lawnKind: 'turf', path: { length: 6, width: 1, material: 'slabs' } }));
    expect(countParts(model, 'railing')).toBeGreaterThan(100);
    expect(countParts(model, 'deck-light', 'cylinder')).toBe(6);
    expect(countParts(model, 'planter')).toBe(1);
    expect(countParts(model, 'plant', 'cylinder')).toBeGreaterThanOrEqual(2);
    expect(countParts(model, 'turf-0') + countParts(model, 'turf-1')).toBeGreaterThan(10);
    expect(countParts(model, 'path-0') + countParts(model, 'path-1') + countParts(model, 'path-2')).toBeGreaterThan(20);
    expect(countParts(buildModel(resolved({ lawn: 60 })), 'lawn-new')).toBe(1);
  });
});

describe('terrace description and fallback', () => {
  it('describes the terrace in French', () => {
    expect(plain(describeScene(TERRACE, terrace()))).toContain(
      "Terrasse rectangulaire en lames composites, 5 m le long de la façade sur 4 m d'avancée (20 m²), de plain-pied.",
    );
    expect(plain(describeScene(TERRACE, terrace()))).toContain('parallèlement à la façade');
    const full = plain(describeScene(TERRACE, terrace({
      material: 'porcelain', shape: 'l-shape', length: 6, raised: true, steps: 5, railing: 8, lights: 4, planter: true,
      lawn: 2000, lawnKind: 'turf', path: { length: 50, width: 1.2, material: 'gravel' },
    })));
    expect(full).toMatch(/Terrasse en L en carrelage grès cérame, 6 m .* \(18 m²\), surélevée à 1,02 m du jardin\./);
    expect(full).toContain('60 × 60 cm');
    expect(full).toContain('Escalier de 5 marches, garde-corps sur 8 m, 4 spots encastrés et jardinière.');
    expect(full).toContain('Gazon en rouleaux de 2 000 m² devant la terrasse.');
    expect(full).toContain('Allée en gravier de 50 m sur 1,2 m de large.');
    expect(full).toContain('Gazon de 2 000 m² : seuls 200 m² sont représentés.');
    expect(full).toContain('seuls 15 m sont représentés');
    expect(describeScene(TERRACE, defaultSceneParams(TERRACE)).length).toBeGreaterThan(60);
    expect(plain(describeScene(TERRACE, terrace({ terrace: false })))).toContain('sans aménagement');
  });

  it('says when the drawing departs from the request', () => {
    expect(sceneNotice(TERRACE, terrace())).toBeNull();
    expect(plain(sceneNotice(TERRACE, terrace({ railing: 60 })))).toBe(
      'Garde-corps de 60 m : 13 m seulement tiennent sur les bords libres de la terrasse.',
    );
    expect(plain(sceneNotice(TERRACE, terrace({ planter: true, length: 1, width: 1, shape: 'l-shape' })))).toContain('Jardinière non représentée');
  });

  it('returns an accessible, well-formed plan as SVG', () => {
    for (const params of [defaultSceneParams(TERRACE), terrace({ material: 'concrete', shape: 'l-shape', steps: 2, railing: 9, lawn: 40, path: { length: 4, width: 1 } }), terrace({ terrace: false, lawn: 50, path: { length: 5, width: 1 } })]) {
      const svg = renderFallbackSvg(TERRACE, params);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).toContain('role="img"');
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
      expect((svg.match(/<text /g) ?? []).length).toBe((svg.match(/<\/text>/g) ?? []).length);
      expect((svg.match(/<rect |<polygon /g) ?? []).length).toBeGreaterThan(2);
    }
    const svg = renderFallbackSvg(TERRACE, defaultSceneParams(TERRACE));
    expect(plain(svg)).toContain('Longueur 5 m');
    expect(plain(svg)).toContain('Avancée 4 m');
    expect(svg).toContain('Plan vu de dessus');
  });
});
