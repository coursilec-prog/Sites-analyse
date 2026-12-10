import { describe, expect, it } from 'vitest';
import { defaultSceneParams, describeScene, renderFallbackSvg, resolveParams } from '../src/index';
import type { HouseEnergyParams, ScenePreset } from '../src/index';
import { HOUSE, ONE_FAN_MAX_KW, houseEnergyLayout, houseFootprint, radiatorCount } from '../src/layout/energy';
import { buildModel } from '../src/model/index';
import { countParts } from '../src/model/parts';
import { resolveHouseEnergy } from '../src/params';

const HOUSE_ENERGY: ScenePreset = { family: 'energy', preset: 'house-energy' };
const house = (o: Partial<HouseEnergyParams> = {}): HouseEnergyParams => ({ family: 'energy', preset: 'house-energy', floorArea: 100, ...o });
const layout = (o: Partial<HouseEnergyParams> = {}) => houseEnergyLayout(resolveHouseEnergy(house(o)));
/** The texts use no-break spaces before units and « ; ». */
const plain = (text: string): string => text.replace(/\u00a0/g, ' ');

describe('house-energy layout', () => {
  it('derives the footprint from the floor area, two storeys beyond 130 m²', () => {
    expect(houseFootprint(100)).toEqual({ storeys: 1, width: 12, depth: 8.3 });
    expect(houseFootprint(130).storeys).toBe(1);
    // 150 m² on two storeys: 75 m² on the ground floor, √(75 × 1,45) = 10,4 m by 7,2 m.
    expect(houseFootprint(150)).toEqual({ storeys: 2, width: 10.4, depth: 7.2 });
  });

  it('counts about one radiator per 14 m² of ground floor, 3 to 10', () => {
    expect([radiatorCount(30), radiatorCount(99), radiatorCount(150), radiatorCount(400)]).toEqual([3, 7, 10, 10]);
    expect(layout().radiators).toHaveLength(7);
    expect(layout({ emitters: 'underfloor' }).radiators).toHaveLength(0);
  });

  it('keeps every radiator inside the walls, clear of the technical corner and of each other', () => {
    for (const floorArea of [40, 70, 100, 130, 131, 200, 300]) {
      for (const oldHeating of ['none', 'boiler', 'boiler-and-tank'] as const) {
        const l = layout({ floorArea, oldHeating });
        const inner = { x0: -l.width / 2 + HOUSE.wall, x1: l.width / 2 - HOUSE.wall, z0: -l.depth / 2 + HOUSE.wall, z1: l.depth / 2 - HOUSE.wall };
        const back = l.radiators.filter((r) => r.yaw === 0).map((r) => r.x);
        const left = l.radiators.filter((r) => r.yaw !== 0).map((r) => r.z);
        const cornerEnd = l.oilTank ? l.oilTank.x + 0.75 : l.oldBoiler ? l.oldBoiler.x + 0.3 : (l.indoorModule?.x ?? l.tank?.x ?? inner.x0) + 0.3;
        for (const x of back) {
          expect(x - 0.45).toBeGreaterThan(cornerEnd);
          expect(x + 0.45).toBeLessThan(inner.x1);
        }
        for (const z of left) {
          expect(z - 0.45).toBeGreaterThan(inner.z0 + 0.75);
          expect(z + 0.45).toBeLessThan(inner.z1);
        }
        for (const list of [back, left]) for (let i = 1; i < list.length; i++) expect((list[i] ?? 0) - (list[i - 1] ?? 0)).toBeGreaterThanOrEqual(1.3 - 1e-9);
        expect(l.radiators.length).toBeGreaterThanOrEqual(2);
        expect(l.radiators.length).toBeLessThanOrEqual(radiatorCount((l.width * l.depth) | 0));
      }
    }
  });

  it('fills the technical corner from the options, in a row along the back wall', () => {
    const full = layout({ hotWaterTank: true, unitType: 'split', oldHeating: 'boiler-and-tank' });
    const xs = [full.tank?.x, full.indoorModule?.x, full.oldBoiler?.x, full.oilTank?.x];
    expect(xs.every((x) => x !== undefined)).toBe(true);
    expect([...xs].sort((a = 0, b = 0) => a - b)).toEqual(xs);
    const bare = layout({ hotWaterTank: false, unitType: 'monobloc', oldHeating: 'none' });
    expect([bare.tank, bare.indoorModule, bare.oldBoiler, bare.oilTank]).toEqual([null, null, null, null]);
    expect(layout({ oldHeating: 'boiler' }).oilTank).toBeNull();
  });

  it('gives the outdoor unit one fan up to 11 kW, two beyond', () => {
    expect(layout({ powerKw: ONE_FAN_MAX_KW }).unit).toMatchObject({ fans: 1, height: 0.75 });
    expect(layout({ powerKw: 11.5 }).unit).toMatchObject({ fans: 2, height: 1.35 });
    expect(countParts(buildModel(resolveParams(house({ powerKw: 14 }))), 'fan')).toBe(2);
    expect(countParts(buildModel(resolveParams(house({ powerKw: 6 }))), 'fan')).toBe(1);
  });

  it('measures the property line from the unit for a house, and puts the unit on a balcony for an apartment', () => {
    const h = layout({ neighbourDistance: 3 });
    expect(h.balcony).toBeNull();
    expect(h.propertyLine?.distance).toBe(3);
    expect((h.propertyLine?.x ?? 0) - (h.unit.x + h.unit.depth / 2)).toBeCloseTo(3, 9);
    expect(h.unit.x - h.unit.depth / 2).toBeGreaterThan(h.width / 2);
    const a = layout({ housing: 'apartment' });
    expect(a.propertyLine).toBeNull();
    expect(a.balcony).not.toBeNull();
    expect(a.unit.z).toBeGreaterThan(a.depth / 2);
    expect(a.unit.x - a.unit.width / 2).toBeGreaterThanOrEqual(a.balcony?.x0 ?? Infinity);
    expect(a.unit.x + a.unit.width / 2).toBeLessThanOrEqual(a.balcony?.x1 ?? -Infinity);
  });

  it('clamps the params and fills the defaults', () => {
    const p = resolveHouseEnergy(house({ floorArea: 1000, powerKw: 0, neighbourDistance: 40 }));
    expect([p.floorArea, p.powerKw, p.neighbourDistance]).toEqual([300, 2, 15]);
    expect(resolveHouseEnergy(house())).toMatchObject({ housing: 'house', emitters: 'radiators', hotWaterTank: true, unitType: 'split', oldHeating: 'none' });
    expect(() => describeScene(HOUSE_ENERGY, { family: 'fence', preset: 'cloture', length: 10, height: 1.5 })).toThrow();
  });
});

describe('house-energy model', () => {
  const cases = [
    house(),
    house({ floorArea: 300, oldHeating: 'boiler-and-tank', powerKw: 16 }),
    house({ floorArea: 40, housing: 'apartment', emitters: 'underfloor', unitType: 'monobloc', hotWaterTank: false }),
    house({ floorArea: 65, housing: 'apartment', oldHeating: 'boiler', neighbourDistance: 1 }),
  ];
  it.each(cases.map((p) => [`${p.floorArea} m² ${p.housing ?? 'house'} ${p.emitters ?? 'radiators'}`, p] as const))(
    '%s: every part has a material and a positive size, inside the scene bounds',
    (_, params) => {
      const model = buildModel(resolveParams(params));
      expect(model.parts.length).toBeGreaterThan(10);
      for (const part of [...model.parts, ...model.polys]) expect(model.materials[part.mat], part.mat).toBeDefined();
      for (const part of model.parts) {
        for (const v of [...part.p, ...part.s]) expect(Number.isFinite(v)).toBe(true);
        for (const s of part.s) expect(s).toBeGreaterThan(0);
        for (const axis of [0, 2]) {
          const half = Math.max(...part.s) / 2;
          expect(part.p[axis] ?? 0).toBeGreaterThanOrEqual((model.bounds.min[axis] ?? 0) - half - 1e-6);
          expect(part.p[axis] ?? 0).toBeLessThanOrEqual((model.bounds.max[axis] ?? 0) + half + 1e-6);
        }
      }
      model.focus.min.forEach((v, i) => expect(v).toBeGreaterThanOrEqual((model.bounds.min[i] ?? 0) - 1e-6));
      model.focus.max.forEach((v, i) => expect(v).toBeLessThanOrEqual((model.bounds.max[i] ?? 0) + 1e-6));
      // Few distinct (material, shape) pairs: one instanced draw call each.
      const batches = new Set(model.parts.map((part) => `${part.mat}/${part.shape}`));
      expect(batches.size).toBeLessThan(30);
      expect(buildModel(resolveParams(params))).toEqual(model);
    },
  );

  it('draws the emitters, the corner and the greyed-out old heating from the options', () => {
    const full = buildModel(resolveParams(house({ oldHeating: 'boiler-and-tank' })));
    expect(countParts(full, 'radiator')).toBe(7);
    expect(countParts(full, 'old')).toBe(2);
    expect(countParts(full, 'hedge')).toBe(1);
    const floor = buildModel(resolveParams(house({ emitters: 'underfloor', housing: 'apartment' })));
    expect(countParts(floor, 'radiator')).toBe(0);
    expect(countParts(floor, 'loop')).toBeGreaterThan(10);
    expect(countParts(floor, 'hedge')).toBe(0);
    expect(countParts(floor, 'old')).toBe(0);
  });
});

describe('house-energy text and fallback', () => {
  it('describes the scene in French', () => {
    expect(plain(describeScene(HOUSE_ENERGY, house({ oldHeating: 'boiler-and-tank', powerKw: 14, neighbourDistance: 3 })))).toBe(
      'Maison de 100 m² vue en coupe, chauffée par une pompe à chaleur air/eau bi-bloc ; ' +
        'unité extérieure à 2 ventilateurs contre le mur de droite, à 3 m de la haie en limite de propriété ; ' +
        "ballon d'eau chaude et module intérieur dans le coin technique ; 7 radiateurs ; " +
        'ancienne chaudière et cuve à fioul en gris, à déposer.',
    );
    expect(plain(describeScene(HOUSE_ENERGY, house({ floorArea: 160, housing: 'apartment', emitters: 'underfloor', unitType: 'monobloc', hotWaterTank: false })))).toBe(
      'Appartement de 160 m² vu en coupe (rez-de-chaussée représenté), chauffé par une pompe à chaleur air/eau monobloc ; ' +
        'unité extérieure à 1 ventilateur sur le balcon ; plancher chauffant.',
    );
    expect(describeScene(HOUSE_ENERGY, defaultSceneParams(HOUSE_ENERGY)).length).toBeGreaterThan(60);
  });

  it.each([[house()], [house({ housing: 'apartment', emitters: 'underfloor', oldHeating: 'boiler-and-tank' })]])(
    'returns an accessible, well-formed SVG (%#)',
    (params) => {
      const svg = renderFallbackSvg(HOUSE_ENERGY, params);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).toContain('role="img"');
      expect(svg).toContain('Unité extérieure');
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
      expect((svg.match(/<rect /g) ?? []).length).toBeGreaterThan(2);
      expect((svg.match(/<text /g) ?? []).length).toBe((svg.match(/<\/text>/g) ?? []).length);
    },
  );

  it('dimensions the distance to the property line in the fallback', () => {
    expect(plain(renderFallbackSvg(HOUSE_ENERGY, house({ neighbourDistance: 2.5 })))).toContain('2,5 m jusqu&#39;à la limite');
  });
});
