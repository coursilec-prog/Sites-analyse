import { describe, expect, it } from 'vitest';
import { defaultSceneParams, describeScene, renderFallbackSvg, sceneNotice } from '../src/index';
import type { PoolParams, ScenePreset } from '../src/index';
import {
  POOL,
  barCover,
  basinLayout,
  contains,
  enclosureModules,
  freestandingSpa,
  plantRoom,
  polygonArea,
  polygonBounds,
  poolFence,
  romanRadius,
  romanSteps,
  roundOffset,
  slattedCover,
  spans,
  straightSteps,
  surround,
} from '../src/layout/pool';
import { deckLayout, spaSeats } from '../src/layout/pool-detail';
import type { Basin, Pt } from '../src/layout/pool';
import { GROUND_DROP } from '../src/model/common';
import { buildModel } from '../src/model/index';
import type { SceneModel } from '../src/model/parts';
import { countParts } from '../src/model/parts';
import { resolveParams, resolvePool } from '../src/params';

const POOL_PRESET: ScenePreset = { family: 'pool', preset: 'piscine' };
const pool = (o: Partial<PoolParams> = {}): PoolParams => ({ family: 'pool', preset: 'piscine', length: 8, width: 4, ...o });
const resolved = (o: Partial<PoolParams> = {}) => resolvePool(pool(o));
const basin = (o: Partial<PoolParams> = {}): Basin => {
  const b = basinLayout(resolved(o));
  if (!b) throw new Error('no basin');
  return b;
};
const plain = (text: string | null): string => (text ?? '').replace(/\u00a0/g, ' ');
const SHAPES = ['rectangle', 'rounded', 'roman', 'freeform'] as const;

/** Distance from a point to the outline (its edges). */
function distanceToOutline(outline: readonly Pt[], x: number, z: number): number {
  let best = Infinity;
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length] ?? p;
    const dx = q[0] - p[0];
    const dz = q[1] - p[1];
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - p[0] - t * dx, z - p[1] - t * dz));
  });
  return best;
}

/** Draw calls of the main pass: one per (material, shape) group, one per polygon. */
function drawGroups(model: SceneModel): number {
  return new Set(model.parts.map((part) => `${part.mat}|${part.shape}`)).size + model.polys.length;
}

describe('pool layout', () => {
  it('fits each shape in length × width, in front of the house, with a 30 cm coping', () => {
    for (const shape of SHAPES) {
      const b = basin({ shape, length: 9, width: 4.5, deck: 0 });
      const box = polygonBounds(b.water);
      expect(box.x1 - box.x0, shape).toBeCloseTo(9, 6);
      expect(box.z1 - box.z0, shape).toBeCloseTo(4.5, 6);
      const coping = polygonBounds(b.coping);
      expect(coping.x1 - coping.x0, shape).toBeCloseTo(9.6, 1);
      expect(coping.z1 - coping.z0, shape).toBeCloseTo(5.1, 1);
      // Lawn between the facade and the coping.
      expect(coping.z0, shape).toBeCloseTo(POOL.gap, 6);
      for (const [x, z] of b.water) expect(contains(b.coping, x, z), shape).toBe(true);
      // Every point of the coping edge is 30 cm from the water (rounded offsets, square corners for the rectangle).
      for (const [x, z] of b.coping) expect(distanceToOutline(b.water, x, z), shape).toBeGreaterThan(0.28);
    }
    // Square corners around a rectangle, a bay at one end of a roman pool.
    expect(basin({ deck: 0 }).coping).toHaveLength(4);
    const roman = basin({ shape: 'roman', length: 10, width: 5, deck: 0 });
    expect(romanRadius(5)).toBeCloseTo(1.5);
    expect(spans([roman.water], 'z', roman.cz)[0]).toEqual([expect.closeTo(-5, 6), expect.closeTo(5, 6)]);
    expect(spans([roman.water], 'z', roman.cz + 2)[0]?.[1]).toBeCloseTo(5 - 1.5, 6);
  });

  it('lays the requested deck area as an even band around the coping', () => {
    for (const shape of SHAPES) {
      for (const deck of [8, 20, 50]) {
        const b = basin({ shape, deck, length: 8, width: 4 });
        if (!b.deck) throw new Error('no deck');
        const area = polygonArea(b.deck) - polygonArea(b.coping);
        expect(Math.abs(area - deck) / deck, `${shape} ${deck}`).toBeLessThan(0.04);
      }
    }
    // 8 × 4 m pool, 20 m² of deck: (8.6 + 2w)(4.6 + 2w) − 8.6 × 4.6 = 20.
    const b = basin({ deck: 20 });
    expect(b.deckWidth).toBeCloseTo(0.686, 3);
    expect(b.deck).toHaveLength(4);
    expect(basin({ deck: 0 }).deck).toBeNull();
    // The deck sits on the lawn, the coping on the deck, the water 12 cm under the coping.
    expect(b.levels).toEqual({ deck: 0.03, coping: 0.06, water: expect.closeTo(-0.06, 6) });
    expect(basin({ deck: 0 }).levels.coping).toBeCloseTo(0.03);
  });

  it('fills hollows narrower than the offset, like a real surround', () => {
    const b = basin({ shape: 'freeform', length: 6, width: 3, deck: 50 });
    const deck = b.deck;
    if (!deck) throw new Error('no deck');
    for (const [x, z] of b.coping) expect(contains(deck, x, z)).toBe(true);
    // The kidney has a hollow on the garden side, between two lobes.
    const front = Array.from({ length: 57 }, (_, i) => {
      const x = b.cx - 2.8 + i * 0.1;
      return { x, z: spans([b.water], 'x', x)[0]?.[1] ?? 0 };
    });
    const hollow = front.slice(14, 43).reduce((m, f) => (f.z < m.z ? f : m));
    const lobes = Math.min(...[front.filter((f) => f.x < hollow.x), front.filter((f) => f.x > hollow.x)].map((side) => Math.max(...side.map((f) => f.z))));
    expect(lobes - hollow.z).toBeGreaterThan(0.3);
    // The deck fills the hollow: its edge runs straighter than the water's.
    const deckFront = (x: number): number => spans([deck], 'x', x)[0]?.[1] ?? 0;
    expect(Math.max(deckFront(hollow.x - 1), deckFront(hollow.x + 1)) - deckFront(hollow.x)).toBeLessThan(lobes - hollow.z);
    // A rounded offset is at the requested distance from the outline everywhere.
    const offset = roundOffset(b.water, [b.cx, b.cz], 1);
    for (const [x, z] of offset) expect(distanceToOutline(b.water, x, z)).toBeGreaterThan(0.95);
  });

  it('gives the bottom its depth: 1.35 m flat, or a slope from 1.60 m to 1.10 m', () => {
    expect([basin().depthStart, basin().depthEnd]).toEqual([1.35, 1.35]);
    expect([basin({ bottom: 'slope' }).depthStart, basin({ bottom: 'slope' }).depthEnd]).toEqual([1.6, 1.1]);
    // Same mean depth as the price module (volume = area × 1.35).
    expect((POOL.shallow + POOL.deep) / 2).toBeCloseTo(POOL.depth);
  });

  it('builds straight steps at the shallow end, or curved steps in the roman bay', () => {
    const flat = straightSteps(resolved({ stairs: true }), basin({ stairs: true }));
    expect(flat).toHaveLength(4);
    expect(flat[0]?.top).toBeCloseTo(basin().levels.water - 1.35 / 5);
    expect(flat.map((s) => s.x1 - s.x0)).toEqual([expect.closeTo(0.6), expect.closeTo(0.9), expect.closeTo(1.2), expect.closeTo(1.5)]);
    expect(straightSteps(resolved({ stairs: true, bottom: 'slope' }), basin({ stairs: true, bottom: 'slope' }))).toHaveLength(3);
    expect(straightSteps(resolved(), basin())).toHaveLength(0);
    const p = resolved({ shape: 'roman', stairs: true, width: 5 });
    const b = basin({ shape: 'roman', stairs: true, width: 5 });
    expect(straightSteps(p, b)).toHaveLength(0);
    const steps = romanSteps(p, b);
    expect(steps).toHaveLength(3);
    expect(steps[0]?.outer).toBeCloseTo(romanRadius(5));
    expect(steps.map((s) => s.top)).toEqual([...steps.map((s) => s.top)].sort((m, n) => n - m));
  });

  it('places the safety devices', () => {
    const cover = slattedCover(resolved({ safety: 'slatted-cover' }), basin({ safety: 'slatted-cover' }));
    if (!cover) throw new Error('no cover');
    expect(cover.bay.x1 - cover.bay.x0).toBeCloseTo(POOL.coverBay);
    const reach = Math.max(...cover.slats.map((s) => s.x)) - cover.bay.x1;
    expect(reach).toBeGreaterThan(3.5);
    expect(reach).toBeLessThan(4);
    const b = basin({ safety: 'slatted-cover', shape: 'rounded' });
    for (const slat of slattedCover(resolved({ safety: 'slatted-cover', shape: 'rounded' }), b)?.slats ?? []) {
      expect(contains(b.water, slat.x, slat.z0 + 0.01) && contains(b.water, slat.x, slat.z1 - 0.01)).toBe(true);
    }
    const bars = barCover(resolved({ safety: 'bar-cover' }), basin({ safety: 'bar-cover' }));
    expect(bars?.bars.length).toBeGreaterThanOrEqual(4);
    const modules = enclosureModules(resolved({ safety: 'enclosure' }), basin({ safety: 'enclosure' }));
    expect(modules.length).toBe(4);
    for (let i = 1; i < modules.length; i++) expect(modules[i]?.half).toBeGreaterThan(modules[i - 1]?.half ?? Infinity);
    // A low enclosure, at most 1.80 m high, over the whole pool.
    expect(Math.max(...modules.map((m) => m.height))).toBeLessThanOrEqual(1.8);
    expect(modules[0]?.x0).toBeLessThan(-4);
    expect(modules[modules.length - 1]?.x1).toBeGreaterThan(4);
    const fenced = basin({ safety: 'fence', deck: 20 });
    const fence = poolFence(resolved({ safety: 'fence', deck: 20 }), fenced);
    const box = polygonBounds(surround(fenced));
    expect(fence?.x0).toBeCloseTo(box.x0 - POOL.fenceMargin);
    expect(fence?.z0).toBeCloseTo(POOL.gap);
    expect(fence?.gate).toEqual([-0.5, 0.5]);
    for (const safety of ['none', 'alarm'] as const) {
      const p = resolved({ safety });
      const pb = basin({ safety });
      expect([slattedCover(p, pb), barCover(p, pb), poolFence(p, pb), enclosureModules(p, pb).length]).toEqual([null, null, null, 0]);
    }
  });

  it('puts boards or flagstones on the deck, within the band, joints staggered', () => {
    for (const shape of SHAPES) {
      for (const deckMaterial of ['composite', 'stone'] as const) {
        const p = resolved({ shape, deckMaterial, deck: 30 });
        const b = basin({ shape, deckMaterial, deck: 30 });
        const { pieces, joints } = deckLayout(p, b);
        expect(pieces.length).toBeGreaterThan(20);
        expect(joints.length).toBeGreaterThan(10);
        if (!b.deck) throw new Error('no deck');
        let covered = 0;
        for (const piece of pieces) {
          const x = (piece.x0 + piece.x1) / 2;
          expect(contains(b.deck, x, piece.z) && !contains(b.coping, x, piece.z), `${shape} ${deckMaterial}`).toBe(true);
          if (deckMaterial === 'composite') expect(piece.x1 - piece.x0).toBeLessThanOrEqual(3.6 + 1e-9);
          covered += (piece.x1 - piece.x0) * piece.depth;
        }
        // Along curves the deck slab, of the same colour, shows between the pieces and the edges.
        expect(covered / 30, `${shape} ${deckMaterial}`).toBeGreaterThan(shape === 'rectangle' ? 0.9 : 0.7);
        expect(covered / 30, `${shape} ${deckMaterial}`).toBeLessThan(1.04);
      }
    }
    expect(deckLayout(resolved({ deckMaterial: 'concrete', deck: 30 }), basin({ deckMaterial: 'concrete', deck: 30 })).pieces).toHaveLength(0);
  });

  it('keeps the plant room beside the surround, the heat pump in front of it', () => {
    const b = basin({ deck: 20 });
    const room = plantRoom(resolved({ deck: 20 }), b);
    expect(room?.x).toBeGreaterThan(polygonBounds(surround(b)).x1 + POOL.plantRoom[0] / 2);
    expect(room?.pump).toBeNull();
    const pump = plantRoom(resolved({ heatPump: true }), basin({ heatPump: true }))?.pump;
    expect(pump?.z).toBeGreaterThan(room?.z ?? Infinity);
    const fenced = plantRoom(resolved({ safety: 'fence' }), basin({ safety: 'fence' }));
    expect(fenced?.x).toBeGreaterThan((poolFence(resolved({ safety: 'fence' }), basin({ safety: 'fence' }))?.x1 ?? 0) + 0.6);
  });

  it('sizes a spa by its seats and spreads the headrests over its sides', () => {
    const tub = freestandingSpa(resolved({ spa: { seats: 4 } }));
    expect(tub?.side).toBe(2);
    expect(freestandingSpa(resolved({ spa: { seats: 8 } }))?.side).toBe(2.3);
    expect(freestandingSpa(resolved())).toBeNull();
    expect(basinLayout(resolved({ spa: { seats: 4 } }))).toBeNull();
    const inground = basin({ spa: { seats: 6, kind: 'inground' } });
    expect(2 * inground.hx).toBeCloseTo(2.15);
    expect(inground.deckWidth).toBe(POOL.spaDeck);
    expect(inground.depthStart).toBe(POOL.spaDepth);
    for (let seats = 2; seats <= 8; seats++) {
      const placed = spaSeats(seats, 0, 3, 0.8);
      expect(placed).toHaveLength(seats);
      expect(new Set(placed.map((s) => `${s.x.toFixed(3)},${s.z.toFixed(3)}`)).size).toBe(seats);
    }
  });
});

describe('pool model', () => {
  const configs: PoolParams[] = [
    pool(),
    pool({ shape: 'roman', length: 12, width: 6, bottom: 'slope', finish: 'tiles', safety: 'fence', stairs: true, lights: true, heatPump: true, robot: true, deck: 50 }),
    pool({ shape: 'freeform', length: 3, width: 2, safety: 'slatted-cover', deck: 50, deckMaterial: 'composite' }),
    pool({ shape: 'rounded', length: 12, width: 2, safety: 'bar-cover', deck: 0, stairs: true }),
    pool({ shape: 'freeform', length: 12, width: 6, safety: 'enclosure', deck: 25, deckMaterial: 'concrete', lights: true }),
    pool({ shape: 'roman', length: 3, width: 6, safety: 'slatted-cover', deck: 5 }),
    pool({ spa: { seats: 2 } }),
    pool({ spa: { seats: 8, kind: 'inground' } }),
  ];

  it('builds valid, deterministic models within the draw-call budget', () => {
    for (const params of configs) {
      const model = buildModel(resolvePool(params));
      expect(model.parts.length).toBeGreaterThan(10);
      for (const part of model.parts) {
        expect(model.materials[part.mat], part.mat).toBeDefined();
        for (const v of [...part.p, ...part.s]) expect(Number.isFinite(v)).toBe(true);
        for (const s of part.s) expect(s, part.mat).toBeGreaterThan(0);
        if (!part.r) expect(part.p[1] - part.s[1] / 2, part.mat).toBeGreaterThanOrEqual(model.ground.y - 1e-6);
      }
      for (const poly of model.polys) {
        expect(model.materials[poly.mat], poly.mat).toBeDefined();
        expect(poly.outline.length).toBeGreaterThanOrEqual(3);
        expect(poly.thickness).toBeGreaterThan(0);
        for (const [x, z] of [...poly.outline, ...(poly.holes ?? []).flat()]) expect(Number.isFinite(x) && Number.isFinite(z)).toBe(true);
        expect(poly.p[1] - poly.thickness).toBeGreaterThanOrEqual(model.ground.y - 1e-6);
      }
      model.focus.min.forEach((v, i) => expect(v).toBeGreaterThanOrEqual((model.bounds.min[i] ?? 0) - 1e-6));
      model.focus.max.forEach((v, i) => expect(v).toBeLessThanOrEqual((model.bounds.max[i] ?? 0) + 1e-6));
      // Main pass well under 100 draw calls, leaving room for the shadow pass.
      expect(drawGroups(model), JSON.stringify(params)).toBeLessThanOrEqual(55);
      expect(buildModel(resolvePool(params))).toEqual(model);
    }
  });

  it('digs the basin: lowered ground, lawn and coping around the water, walls down to the floor', () => {
    const p = resolved({ deck: 20 });
    const b = basin({ deck: 20 });
    const model = buildModel(p);
    const water = -GROUND_DROP + b.levels.water;
    expect(model.ground.y).toBeLessThan(water - 1.35 - 0.3);
    const lawn = model.polys.find((poly) => poly.mat === 'lawn');
    expect(lawn?.holes).toEqual([b.deck]);
    expect(lawn?.p[1]).toBeCloseTo(-GROUND_DROP);
    expect(model.polys.find((poly) => poly.mat === 'coping')?.holes).toEqual([b.water]);
    const walls = model.polys.find((poly) => poly.mat === 'pool-wall');
    expect(walls?.holes).toEqual([b.water]);
    expect((walls?.p[1] ?? 0) - (walls?.thickness ?? 0)).toBeLessThan(water - 1.35);
    // Glossy rippled water over a tinted layer deeper down.
    const surfaces = model.polys.filter((poly) => poly.mat === 'water' || poly.mat === 'water-deep');
    expect(surfaces.map((poly) => poly.p[1])).toEqual([expect.closeTo(water, 6), expect.closeTo(water - 0.42 * 1.35, 6)]);
    expect(model.materials.water).toMatchObject({ kind: 'translucent', grain: 'ripple' });
    // Floor flat, or tilted along the length for a sloping bottom.
    expect(model.parts.find((part) => part.mat === 'pool-floor')?.r).toBeUndefined();
    const slope = buildModel(resolved({ bottom: 'slope' })).parts.find((part) => part.mat === 'pool-floor');
    expect(slope?.r?.[2]).toBeCloseTo(Math.atan2(0.5, 8));
    // Each finish tints the water differently.
    const finishes = ['white', 'liner-blue', 'liner-sand', 'liner-grey', 'liner-black', 'membrane', 'tiles'] as const;
    expect(new Set(finishes.map((finish) => buildModel(resolved({ finish })).materials.water?.color)).size).toBe(7);
    expect(new Set(finishes.map((finish) => buildModel(resolved({ finish })).materials['pool-wall']?.color)).size).toBe(7);
    // The deck material shows: boards, flagstones or one aggregate slab.
    expect(countParts(buildModel(resolved({ deckMaterial: 'composite', deck: 20 })), 'deck-1')).toBeGreaterThan(10);
    expect(buildModel(resolved({ deckMaterial: 'concrete', deck: 20 })).polys.find((poly) => poly.mat === 'deck-concrete')).toBeDefined();
    expect(countParts(model, 'coping-joint')).toBeGreaterThan(40);
  });

  it('shows the safety device and the equipment that were asked for', () => {
    const count = (o: Partial<PoolParams>, mat: string): number => countParts(buildModel(resolved(o)), mat);
    expect(count({ safety: 'alarm' }, 'alarm')).toBe(1);
    expect(count({}, 'alarm')).toBe(0);
    expect(count({ safety: 'fence' }, 'fence-post')).toBeGreaterThan(14);
    expect(count({ safety: 'fence' }, 'fence-glass')).toBeGreaterThan(14);
    expect(count({ safety: 'fence' }, 'fence-latch')).toBe(1);
    expect(count({ safety: 'slatted-cover' }, 'cover-slat') + count({ safety: 'slatted-cover' }, 'cover-slat-2')).toBeGreaterThan(50);
    expect(count({ safety: 'slatted-cover' }, 'cover-grating')).toBeGreaterThan(5);
    expect(count({ safety: 'bar-cover' }, 'cover-bar')).toBeGreaterThanOrEqual(4);
    expect(count({ safety: 'enclosure' }, 'enclosure-panel')).toBe(40);
    expect(buildModel(resolved({ safety: 'enclosure' })).polys.filter((poly) => poly.key.startsWith('gable'))).toHaveLength(2);
    expect(count({ lights: true }, 'pool-light')).toBe(2);
    expect(count({ lights: true, length: 5 }, 'pool-light')).toBe(1);
    expect(count({ heatPump: true }, 'heat-pump')).toBe(1);
    expect(count({}, 'heat-pump')).toBe(0);
    expect(count({ robot: true }, 'robot')).toBe(1);
    expect(count({}, 'plant-room')).toBe(1);
    expect(count({}, 'skimmer')).toBe(2);
    expect(buildModel(resolved({ shape: 'roman' })).polys.filter((poly) => poly.key.startsWith('roman'))).toHaveLength(3);
    expect(count({ stairs: true }, 'pool-line')).toBe(4);
  });

  it('draws a spa alone: a tub on a slab, or sunk in a deck, a headrest per seat', () => {
    const tub = buildModel(resolved({ spa: { seats: 5 } }));
    expect(tub.ground.y).toBeCloseTo(-GROUND_DROP);
    expect(countParts(tub, 'spa-pillow')).toBe(5);
    expect(countParts(tub, 'spa-slab')).toBe(1);
    expect(countParts(tub, 'plant-room')).toBe(0);
    expect(tub.polys.map((poly) => poly.mat)).toEqual(['water', 'water-deep']);
    const sunk = buildModel(resolved({ spa: { seats: 7, kind: 'inground' }, safety: 'fence' }));
    expect(countParts(sunk, 'spa-pillow')).toBe(7);
    expect(countParts(sunk, 'fence-post')).toBe(0);
    expect(sunk.polys.find((poly) => poly.mat === 'deck-base')).toBeDefined();
    expect(countParts(sunk, 'deck-joint')).toBeGreaterThan(10);
    expect(sunk.ground.y).toBeLessThan(-1);
  });

  it('clamps the parameters', () => {
    const p = resolveParams(pool({ length: 40, width: 0.5, deck: 500, spa: { seats: 12 } }));
    expect(p).toMatchObject({ length: 12, width: 2, deck: 50, spa: { seats: 8, kind: 'freestanding' } });
  });
});

describe('pool description and fallback', () => {
  it('describes the pool in French', () => {
    const text = plain(describeScene(POOL_PRESET, defaultSceneParams(POOL_PRESET)));
    expect(text).toContain("Piscine rectangulaire de 8 m sur 4 m (32 m²), fond plat à 1,35 m de profondeur, soit 43,2 m³ d'eau environ.");
    expect(text).toContain('Margelles de 30 cm et plage en dalles de pierre naturelle de 20 m² tout autour du bassin.');
    expect(text).toContain('Local technique de filtration à côté du bassin.');
    const full = plain(describeScene(POOL_PRESET, pool({
      shape: 'roman', bottom: 'slope', finish: 'liner-blue', safety: 'slatted-cover', lights: true, heatPump: true, robot: true, deck: 0,
    })));
    expect(full).toContain('Piscine avec escalier roman de 8 m sur 4 m (32 m²), fond en pente de 1,1 m à 1,6 m de profondeur');
    expect(full).toContain('Revêtement intérieur en liner bleu.');
    expect(full).toContain('Margelles de 30 cm, pelouse autour du bassin.');
    expect(full).toContain('Volet immergé à lames');
    expect(full).toContain('Éclairage immergé, pompe à chaleur et robot nettoyeur.');
    expect(plain(describeScene(POOL_PRESET, pool({ stairs: true, safety: 'enclosure' })))).toMatch(/Abri bas télescopique en 4 modules, 1 m de haut environ\. Escalier intérieur de 4 marches\./);
    expect(plain(describeScene(POOL_PRESET, pool({ spa: { seats: 4 } })))).toBe(
      'Spa rigide de 4 places, 2 m de côté et 0,9 m de haut, posé sur une dalle devant la maison.',
    );
    expect(plain(describeScene(POOL_PRESET, pool({ spa: { seats: 6, kind: 'inground' } })))).toContain('Spa encastrable de 6 places, 2,15 m de côté');
    expect(sceneNotice(POOL_PRESET, pool())).toBeNull();
  });

  it('returns an accessible, well-formed plan as SVG', () => {
    const variants = [
      defaultSceneParams(POOL_PRESET),
      pool({ shape: 'roman', safety: 'slatted-cover', heatPump: true, deck: 30, deckMaterial: 'composite' }),
      pool({ shape: 'freeform', safety: 'fence', bottom: 'slope' }),
      pool({ shape: 'rounded', safety: 'bar-cover', stairs: true, deck: 0 }),
      pool({ safety: 'enclosure' }),
      pool({ spa: { seats: 3 } }),
      pool({ spa: { seats: 8, kind: 'inground' } }),
    ];
    for (const params of variants) {
      const svg = renderFallbackSvg(POOL_PRESET, params);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).toContain('role="img"');
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
      expect((svg.match(/<text /g) ?? []).length).toBe((svg.match(/<\/text>/g) ?? []).length);
      expect((svg.match(/<rect |<polygon /g) ?? []).length).toBeGreaterThan(2);
    }
    const svg = plain(renderFallbackSvg(POOL_PRESET, defaultSceneParams(POOL_PRESET)));
    expect(svg).toContain('Longueur 8 m');
    expect(svg).toContain('Largeur 4 m');
    expect(svg).toContain('Local technique');
    expect(svg).toContain('Plan vu de dessus, maison en haut. Fond plat à 1,35 m de profondeur.');
    expect(plain(renderFallbackSvg(POOL_PRESET, pool({ spa: { seats: 3 } })))).toContain('3 places');
  });
});
