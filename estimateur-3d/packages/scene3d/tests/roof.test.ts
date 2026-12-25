import { describe, expect, it } from 'vitest';
import { defaultSceneParams, describeScene, renderFallbackSvg, resolveParams, sceneNotice } from '../src/index';
import type { RoofParams, RoofShape, ScenePreset } from '../src/index';
import { SOLAR_MODULE } from '../src/layout/frame';
import { ROOF, roofLayout, roofPan } from '../src/layout/roof';
import { buildModel } from '../src/model/index';
import { countParts } from '../src/model/parts';
import { resolveRoof } from '../src/params';

const ROOF_PRESET: ScenePreset = { family: 'energy', preset: 'roof' };
const roof = (o: Partial<RoofParams> = {}): RoofParams => ({ family: 'energy', preset: 'roof', ...o });
const layout = (o: Partial<RoofParams> = {}) => roofLayout(resolveRoof(roof(o)));
/** The texts use no-break spaces before units and « ; ». */
const plain = (text: string): string => text.replace(/\u00a0/g, ' ');

const SHAPES: RoofShape[] = ['gable', 'hip', 'flat', 'shed'];

describe('roof parameters', () => {
  it('keeps a face of 10 to 80 m² sloping 0 to 45°, flat roofs level', () => {
    expect(resolveRoof(roof())).toEqual({
      family: 'energy', preset: 'roof', roofShape: 'gable', panArea: 30, pitch: 30, facing: 'south', covering: null, modules: null, blackModules: false, battery: false, scaffold: false, birdGuard: false, southArrow: true, timeOfDay: 13,
    });
    expect(resolveRoof(roof({ panArea: 4, pitch: 60 }))).toMatchObject({ panArea: 10, pitch: 45 });
    expect(resolveRoof(roof({ panArea: 120, pitch: -5 }))).toMatchObject({ panArea: 80, pitch: 0 });
    expect(resolveRoof(roof({ roofShape: 'flat', pitch: 30, facing: 'east-west' }))).toMatchObject({ pitch: 0, facing: 'east-west' });
  });

  it('says which side stands for an orientation that covers two', () => {
    expect(sceneNotice(ROOF_PRESET, roof())).toBeNull();
    expect(plain(sceneNotice(ROOF_PRESET, roof({ facing: 'south-east' })) ?? '')).toBe('Pan orienté au sud-est ou au sud-ouest : il est représenté au sud-est.');
    expect(plain(sceneNotice(ROOF_PRESET, roof({ facing: 'east-west' })) ?? '')).toBe("Pan orienté à l'est ou à l'ouest : il est représenté à l'est.");
    expect(plain(sceneNotice(ROOF_PRESET, roof({ roofShape: 'flat', facing: 'south-east' })) ?? '')).toBe('Panneaux orientés au sud-est ou au sud-ouest : ils sont représentés au sud-est.');
  });
});

describe('a set number of modules', () => {
  it('lays out exactly the wanted number, inside the face and centred', () => {
    for (const shape of ['gable', 'shed', 'flat'] as const) {
      for (let modules = 6; modules <= 18; modules++) {
        const l = layout({ roofShape: shape, panArea: shape === 'flat' ? 120 : 60, modules });
        expect(l.panels.centers).toHaveLength(modules);
        const u = l.panels.centers.map((c) => c.u);
        expect(Math.max(...u) + Math.min(...u)).toBeCloseTo(0, 6);
        expect(Math.max(...u) + l.panels.moduleU / 2).toBeLessThanOrEqual(l.pan.width / 2 - 0.29);
        const spots = new Set(l.panels.centers.map((c) => `${c.u.toFixed(3)}|${c.v.toFixed(3)}`));
        expect(spots.size).toBe(modules);
        for (const c of l.panels.centers) {
          expect(c.v - l.panels.moduleV / 2).toBeGreaterThan(0);
          expect(c.v + l.panels.moduleV / 2).toBeLessThan(l.pan.length);
        }
      }
    }
  });
  it('never exceeds what the face can carry', () => {
    const full = layout({ panArea: 30 }).panels.count;
    expect(layout({ panArea: 30, modules: 200 }).panels.count).toBe(full);
  });
  it('takes the colour of another covering', () => {
    const tiles = (o: Partial<RoofParams>) => buildModel(resolveRoof(roof(o))).materials['tiles']?.color;
    expect(tiles({ covering: 'slate' })).not.toBe(tiles({}));
  });
});

describe('roof layout', () => {
  it('gives every face the requested area', () => {
    for (const shape of SHAPES) {
      for (const area of [10, 30, 55, 80]) {
        for (const pitch of [0, 30, 45]) {
          const pan = roofPan(shape, area, pitch);
          expect(((pan.width + pan.topWidth) / 2) * pan.length).toBeCloseTo(area, 6);
        }
      }
    }
  });

  it('fills the face like the estimate (hand-checked counts)', () => {
    expect(layout().panels).toMatchObject({ orientation: 'landscape', columns: 4, rows: 2, count: 8 });
    expect(layout().kWc).toBe(3.4);
    expect(layout({ panArea: 50 }).panels).toMatchObject({ orientation: 'portrait', columns: 8, rows: 2, count: 16 });
    expect(layout({ roofShape: 'hip', panArea: 40, pitch: 35 }).panels).toMatchObject({ orientation: 'portrait', columns: 5, rows: 2, count: 10 });
    expect(layout({ roofShape: 'flat', panArea: 60 }).panels).toMatchObject({ orientation: 'landscape', columns: 4, rows: 2, count: 8 });
    expect(layout({ panArea: 80, facing: 'east-west' }).kWc).toBe(12.75);
    expect(layout({ roofShape: 'flat', panArea: 10 }).panels.count).toBe(0);
  });

  it('keeps every module inside the face, with its margins and clear of the hips', () => {
    for (const shape of SHAPES) {
      for (let area = 10; area <= 80; area += 7) {
        for (const pitch of [0, 15, 30, 45]) {
          const l = layout({ roofShape: shape, panArea: area, pitch });
          const { pan, panels } = l;
          expect(panels.centers).toHaveLength(panels.count);
          const margin = shape === 'flat' ? ROOF.flatMargin : ROOF.margin;
          const depth = shape === 'flat' ? panels.moduleV * Math.cos((ROOF.flatTilt * Math.PI) / 180) : panels.moduleV;
          const inset = (pan.width - pan.topWidth) / 2 / pan.length;
          for (const c of panels.centers) {
            const top = c.v + depth / 2;
            expect(c.v - depth / 2).toBeGreaterThanOrEqual(margin - 1e-9);
            expect(top).toBeLessThanOrEqual(pan.length - margin + 1e-9);
            expect(Math.abs(c.u) + panels.moduleU / 2).toBeLessThanOrEqual(pan.width / 2 - inset * top - margin + 1e-9);
          }
          // No two modules overlap.
          for (let i = 0; i < panels.centers.length; i++) {
            for (let j = i + 1; j < panels.centers.length; j++) {
              const a = panels.centers[i]!;
              const b = panels.centers[j]!;
              expect(Math.abs(a.u - b.u) >= panels.moduleU - 1e-9 || Math.abs(a.v - b.v) >= depth - 1e-9).toBe(true);
            }
          }
          expect(l.kWc).toBeCloseTo((panels.count * SOLAR_MODULE.wattPeak) / 1000, 9);
        }
      }
    }
  });

  it('turns the house to its facing and raises the ridge with the pitch', () => {
    expect([layout().yaw, layout({ facing: 'south-east' }).yaw, layout({ facing: 'east-west' }).yaw]).toEqual([0, 45, 90]);
    expect(layout({ pitch: 0 }).ridgeHeight).toBe(ROOF.wallHeight);
    expect(layout({ pitch: 30 }).ridgeHeight).toBeCloseTo(ROOF.wallHeight + Math.sqrt(15) / 2, 6);
    expect(layout({ roofShape: 'shed', pitch: 30 }).depth).toBeCloseTo(Math.sqrt(15) * Math.cos(Math.PI / 6), 6);
    expect(layout({ pitch: 30 }).depth).toBeCloseTo(2 * Math.sqrt(15) * Math.cos(Math.PI / 6), 6);
  });
});

describe('roof model', () => {
  const configs: RoofParams[] = [
    roof(),
    ...SHAPES.flatMap((roofShape) => [roof({ roofShape, panArea: 10, pitch: 0 }), roof({ roofShape, panArea: 80, pitch: 45, battery: true })]),
    roof({ roofShape: 'hip', panArea: 40, pitch: 35, facing: 'south-east' }),
    roof({ roofShape: 'shed', panArea: 25, pitch: 15, facing: 'east-west' }),
  ];

  it.each(configs.map((params, index) => [index, params] as const))('builds a valid, bounded model with few draw calls (%i)', (_, params) => {
    const model = buildModel(resolveParams(params));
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
    const batches = new Set([...model.parts.map((part) => `${part.mat}/${part.shape}`), ...model.polys.map((poly) => poly.key)]);
    expect(batches.size).toBeLessThan(30);
    expect(countParts(model, 'pv-module')).toBe(roofLayout(resolveRoof(params)).panels.count);
    expect(buildModel(resolveParams(params))).toEqual(model);
  });

  it('draws the roof of each shape, the battery and the arrow to the south', () => {
    const gable = buildModel(resolveParams(roof({ battery: true })));
    expect(countParts(gable, 'tiles')).toBe(2);
    expect(countParts(gable, 'battery')).toBe(1);
    expect(countParts(gable, 'arrow')).toBe(3);
    expect(countParts(buildModel(resolveParams(roof({ roofShape: 'shed' }))), 'tiles')).toBe(1);
    const hip = buildModel(resolveParams(roof({ roofShape: 'hip' })));
    expect(countParts(hip, 'tiles')).toBe(0);
    expect(hip.polys.filter((poly) => poly.mat === 'tiles')).toHaveLength(4);
    const flat = buildModel(resolveParams(roof({ roofShape: 'flat', panArea: 60 })));
    expect(countParts(flat, 'flat-roof')).toBe(1);
    expect(countParts(flat, 'pv-rail')).toBe(4);
    expect(countParts(buildModel(resolveParams(roof())), 'battery')).toBe(0);
  });

  it('puts the modules on the side the face looks to', () => {
    const centre = (facing: RoofParams['facing']): [number, number] => {
      const modules = buildModel(resolveParams(roof({ facing }))).parts.filter((part) => part.mat === 'pv-module');
      const mean = (axis: 0 | 2): number => modules.reduce((sum, part) => sum + part.p[axis], 0) / modules.length;
      return [mean(0), mean(2)];
    };
    const [sx, sz] = centre('south');
    expect(Math.abs(sx)).toBeLessThan(1e-6);
    expect(sz).toBeGreaterThan(0.5);
    const [ex, ez] = centre('east-west');
    expect(ex).toBeGreaterThan(0.5);
    expect(Math.abs(ez)).toBeLessThan(1e-6);
    const [dx, dz] = centre('south-east');
    expect(dx).toBeCloseTo(dz, 6);
    expect(dx).toBeGreaterThan(0.3);
  });
});

describe('roof text and fallback', () => {
  it('describes the scene in French', () => {
    expect(plain(describeScene(ROOF_PRESET, roof()))).toBe(
      'Maison au toit à deux pans incliné à 30°, pan équipé de 30 m² orienté au sud ; ' +
        '8 panneaux de 425 Wc (3,4 kWc) en 2 rangées, à 30 cm des bords ; flèche rouge au sol vers le sud.',
    );
    expect(plain(describeScene(ROOF_PRESET, roof({ roofShape: 'flat', panArea: 60, battery: true })))).toBe(
      'Maison au toit plat de 60 m² ; 8 panneaux de 425 Wc (3,4 kWc) sur supports inclinés à 10° vers le sud, en 2 rangées espacées, ' +
        'à 1 m des bords ; batterie de stockage contre le mur de droite ; flèche rouge au sol vers le sud.',
    );
    expect(plain(describeScene(ROOF_PRESET, roof({ roofShape: 'hip', panArea: 40, pitch: 35, facing: 'south-east' })))).toContain(
      'toit à quatre pans incliné à 35°, pan équipé de 40 m² orienté au sud-est ; 10 panneaux de 425 Wc (4,25 kWc) en 2 rangées, à 30 cm des bords, sous les arêtiers',
    );
    expect(plain(describeScene(ROOF_PRESET, roof({ roofShape: 'flat', panArea: 10 })))).toContain('aucun panneau ne tient sur le pan');
    expect(describeScene(ROOF_PRESET, defaultSceneParams(ROOF_PRESET)).length).toBeGreaterThan(60);
  });

  it.each(SHAPES.map((roofShape) => [roofShape]))('returns an accessible, well-formed SVG (%s)', (roofShape) => {
    const svg = renderFallbackSvg(ROOF_PRESET, roof({ roofShape, panArea: 40, battery: true }));
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain('Batterie');
    expect(plain(svg)).toMatch(/\d+ panneaux · [\d,]+ kWc/);
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    expect((svg.match(/<rect /g) ?? []).length).toBeGreaterThan(5);
    expect((svg.match(/<text /g) ?? []).length).toBe((svg.match(/<\/text>/g) ?? []).length);
  });
});
