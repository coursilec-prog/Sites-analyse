import { describe, expect, it } from 'vitest';
import { defaultSceneParams, describeScene, renderFallbackSvg, resolveParams, sceneNotice } from '../src/index';
import type { RoofingParams, RoofingShape, ScenePreset } from '../src/index';
import { outlineBounds, pitchedRoof, polygonArea, spanAt } from '../src/layout/roof-faces';
import { ROOFING, roofingLayout } from '../src/layout/roofing';
import { buildModel } from '../src/model/index';
import { model as toitureModel } from '../src/model/presets/toiture';
import type { SceneModel } from '../src/model/parts';
import { countParts } from '../src/model/parts';
import { resolveRoofing } from '../src/presets/toiture';

const PRESET: ScenePreset = { family: 'roof', preset: 'toiture' };
const roof = (o: Partial<RoofingParams> = {}): RoofingParams => ({ family: 'roof', preset: 'toiture', ...o });
const resolved = (o: Partial<RoofingParams> = {}) => resolveRoofing(roof(o));
const plain = (text: string | null): string => (text ?? '').replace(/ /g, ' ');
const SHAPES: RoofingShape[] = ['gable', 'hip', 'shed', 'flat', 'complex'];

function drawGroups(model: SceneModel): number {
  return new Set(model.parts.map((part) => `${part.mat}|${part.shape}`)).size + model.polys.length;
}

describe('toiture : teinte', () => {
  it('teinte la couverture, et ses joints plus sombres', () => {
    const tinted = buildModel(resolved({ coverColor: '#808080' })).materials;
    expect(tinted['roof-cover']?.color).toBe('#808080');
    expect(tinted['tile-course']?.color).toBe('#575757');
  });
});

describe('toiture : paramètres', () => {
  it('borne chaque valeur et remplit les défauts', () => {
    expect(resolved()).toEqual({
      family: 'roof', preset: 'toiture', shape: 'gable', groundArea: 100, pitch: 35, covering: 'clay-tile', coverColor: null, storeys: 2,
      roofWindows: 0, dormers: 0, chimneys: 0, gutters: true, insulation: 'none', cutaway: 0, timeOfDay: 14,
    });
    expect(resolved({ groundArea: 5, pitch: 80, storeys: 9, roofWindows: 40, dormers: -2, chimneys: 2.6 })).toMatchObject({
      groundArea: 10, pitch: 50, storeys: 3, roofWindows: 10, dormers: 0, chimneys: 3,
    });
    expect(resolved({ shape: 'flat', pitch: 30, dormers: 3, cutaway: 1 })).toMatchObject({ pitch: 0, dormers: 0, cutaway: 0 });
    expect(resolved({ cutaway: 1 }).cutaway).toBe(1);
    expect(resolved({ cutaway: 3 }).cutaway).toBe(1);
    expect(resolved({ groundArea: 900 }).groundArea).toBe(600);
    expect(resolved({ shape: 'dome' as never, covering: 'thatch' as never, groundArea: Number.NaN })).toMatchObject({
      shape: 'gable', covering: 'clay-tile', groundArea: 100,
    });
    expect(resolveParams(defaultSceneParams(PRESET))).toMatchObject({ shape: 'gable', groundArea: 100, pitch: 35 });
  });
});

describe('toiture : géométrie', () => {
  it('donne à la maison la surface au sol demandée, deux fois plus longue que profonde', () => {
    for (const shape of SHAPES) {
      for (const area of [10, 40, 100, 300, 600]) {
        const L = roofingLayout(resolved({ shape, groundArea: area }));
        const wing = L.wing ? (L.wing.x1 - L.wing.x0) * (L.wing.z1 - L.wing.z0) : 0;
        expect(L.width * L.depth + wing).toBeCloseTo(area, 6);
        expect(L.width / L.depth).toBeCloseTo(ROOFING.ratio, 9);
      }
    }
  });

  it('compte la surface de toiture comme l’estimation : surface au sol × 1,05 ÷ cos(pente)', () => {
    // 100 × 1,05 ÷ cos 35° = 128,18 → 128,2 m² (même valeur que le contrôle du module de prix).
    expect(roofingLayout(resolved()).roofArea).toBe(128.2);
    expect(roofingLayout(resolved({ groundArea: 120, pitch: 20 })).roofArea).toBe(134.1);
  });

  it('couvre exactement l’emprise débordante : faces × cos(pente) = (L + 2 d) × (P + 2 d)', () => {
    const o = 0.35;
    for (const shape of ['gable', 'hip', 'shed'] as const) {
      for (const pitch of [15, 35, 50]) {
        const r = pitchedRoof(shape, { cx: 0, cz: 0, width: 12, depth: 6, wallTop: 3 }, pitch, o);
        const plan = r.faces.reduce((sum, face) => sum + polygonArea(face.outline), 0) * Math.cos((pitch * Math.PI) / 180);
        expect(plan).toBeCloseTo((12 + 2 * o) * (6 + 2 * o), 6);
        // The faces meet at the ridge: its height is the same seen from every face.
        for (const face of r.faces) {
          const top = face.eave[1] + outlineBounds(face.outline).v1 * Math.sin((pitch * Math.PI) / 180);
          expect(top).toBeCloseTo(r.ridgeHeight, 6);
        }
      }
    }
  });

  it('pose lucarnes et fenêtres de toit dans le pan avant, sans chevauchement ni empiéter sur l’écorché', () => {
    for (const shape of ['gable', 'hip', 'shed', 'complex'] as const) {
      for (const pitch of [30, 45]) {
        const L = roofingLayout(resolved({ shape, pitch, groundArea: 160, dormers: 3, roofWindows: 4, cutaway: 1 }));
        const front = L.items.filter((item) => item.face.id === 'main-front');
        const extent = (kind: string): number => (kind === 'dormer' ? ROOFING.dormer.width : ROOFING.window.width);
        const sorted = [...front].sort((a, b) => a.u - b.u);
        for (let i = 1; i < sorted.length; i++) {
          const a = sorted[i - 1]!;
          const b = sorted[i]!;
          expect(b.u - a.u).toBeGreaterThanOrEqual((extent(a.kind) + extent(b.kind)) / 2 - 1e-9);
        }
        for (const item of L.items) {
          const span = spanAt(item.face.outline, 1, item.v);
          expect(span).not.toBeNull();
          expect(item.u - extent(item.kind) / 2).toBeGreaterThanOrEqual(span![0]);
          expect(item.u + extent(item.kind) / 2).toBeLessThanOrEqual(span![1]);
          if (L.cut && item.face.id === 'main-front') expect(item.u + extent(item.kind) / 2).toBeLessThanOrEqual(L.cut.u0);
        }
        expect(L.drawn.dormers).toBeLessThanOrEqual(3);
        expect(L.drawn.roofWindows).toBeLessThanOrEqual(4);
      }
    }
  });

  it('garde l’écorché à l’intérieur du pan avant, au-dessus du mur', () => {
    for (const shape of ['gable', 'hip', 'shed', 'complex'] as const) {
      const L = roofingLayout(resolved({ shape, groundArea: 100, cutaway: 1 }));
      expect(L.cut).not.toBeNull();
      const cut = L.cut!;
      for (const v of [cut.v0, cut.v1]) {
        const span = spanAt(L.front!.outline, 1, v)!;
        expect(cut.u0).toBeGreaterThan(span[0]);
        expect(cut.u1).toBeLessThan(span[1]);
      }
      // Distance from the eave to the wall line, along the slope.
      expect(cut.v0).toBeGreaterThan(ROOFING.overhang / Math.cos((35 * Math.PI) / 180));
    }
  });

  it('ne dessine pas de lucarne quand la pente ne laisse pas sa hauteur, et le dit', () => {
    const p = resolved({ shape: 'gable', pitch: 15, groundArea: 40, dormers: 2 });
    expect(roofingLayout(p).drawn.dormers).toBe(0);
    expect(plain(sceneNotice(PRESET, roof({ shape: 'gable', pitch: 15, groundArea: 40, dormers: 2 })))).toContain('ne laisse pas la place');
    expect(plain(sceneNotice(PRESET, roof({ shape: 'flat', dormers: 2 })))).toBe('Un toit plat ne reçoit pas de lucarne : elles ne sont pas représentées.');
    expect(sceneNotice(PRESET, roof({ dormers: 2, roofWindows: 2 }))).toBeNull();
  });
});

describe('toiture : modèle 3D', () => {
  it('reste sous 100 appels de dessin, même dans la configuration la plus chargée', () => {
    for (const shape of SHAPES) {
      const model = buildModel(resolved({ shape, groundArea: 300, pitch: 50, storeys: 3, roofWindows: 10, dormers: 6, chimneys: 4, insulation: 'sarking', cutaway: 1, covering: 'slate' }));
      for (const part of [...model.parts, ...model.polys]) expect(model.materials[part.mat], part.mat).toBeDefined();
      expect(drawGroups(model)).toBeLessThan(100);
    }
  });

  it('ouvre l’écorché sur les couches propres à l’isolation choisie', () => {
    const closed = buildModel(resolved({ insulation: 'sarking' }));
    expect(countParts(closed, 'rafter')).toBe(0);
    const sarking = buildModel(resolved({ insulation: 'sarking', cutaway: 1 }));
    expect(countParts(sarking, 'rafter')).toBeGreaterThan(2);
    expect(countParts(sarking, 'sarking-board')).toBe(1);
    expect(countParts(sarking, 'insulation')).toBe(0);
    expect(countParts(sarking, 'membrane')).toBe(1);
    expect(countParts(sarking, 'batten')).toBeGreaterThan(0);
    const under = buildModel(resolved({ insulation: 'under-rafters', cutaway: 1 }));
    expect(countParts(under, 'insulation')).toBe(1);
    expect(countParts(under, 'sarking-board')).toBe(0);
    const none = buildModel(resolved({ cutaway: 1 }));
    expect(countParts(none, 'roof-void')).toBe(1);
    // The hole of the front face follows the animated value.
    const half = buildModel({ ...resolved({ cutaway: 1 }), cutaway: 0.5 });
    const hole = (m: SceneModel): number => {
      const h = m.polys.find((poly) => poly.holes)?.holes?.[0];
      return h ? Math.abs(h[1]![1] - h[0]![1]) : 0;
    };
    expect(hole(half)).toBeCloseTo(hole(none) / 2, 6);
  });

  it('anime l’écorché seul', () => {
    const p = resolved({ cutaway: 1, insulation: 'sarking' });
    expect(toitureModel.animated?.(p)).toEqual([1]);
    expect(toitureModel.withAnimated?.(p, [0.25])).toEqual({ ...p, cutaway: 0.25 });
  });

  it('dessine la couverture choisie : rangs de tuiles, d’ardoises, ou joints debout', () => {
    const rows = (covering: RoofingParams['covering']): number => countParts(buildModel(resolved({ covering })), 'tile-course');
    expect(rows('slate')).toBeGreaterThan(rows('clay-tile'));
    const metal = buildModel(resolved({ covering: 'metal' }));
    const seam = metal.parts.find((part) => part.mat === 'tile-course')!;
    // Standing seams run down the slope: longest along their local Z.
    expect(seam.s[2]).toBeGreaterThan(seam.s[0]);
    const colours = new Set((['clay-tile', 'concrete-tile', 'slate', 'metal', 'shingle'] as const).map((c) => buildModel(resolved({ covering: c })).materials['roof-cover']?.color));
    expect(colours.size).toBe(5);
  });

  it('pose gouttières et descentes seulement quand elles sont demandées', () => {
    expect(countParts(buildModel(resolved()), 'gutter')).toBeGreaterThan(4);
    expect(countParts(buildModel(resolved({ gutters: false })), 'gutter')).toBe(0);
  });
});

describe('toiture : texte et repli', () => {
  it('décrit la maison, la toiture et ce qui est posé dessus', () => {
    expect(plain(describeScene(PRESET, roof()))).toBe(
      'Maison de 100 m² au sol à un étage, toit à deux pans. Pans inclinés à 35°, couverts de tuiles en terre cuite. Gouttières et descentes.',
    );
    const text = plain(describeScene(PRESET, roof({ shape: 'hip', covering: 'slate', dormers: 2, roofWindows: 1, chimneys: 1, insulation: 'sarking', cutaway: 1, groundArea: 150 })));
    expect(text).toContain('toit à quatre pans');
    expect(text).toContain('2 lucarnes sur le pan avant, 1 fenêtre de toit, 1 cheminée');
    expect(text).toContain("panneaux d'isolation posés sur les chevrons (sarking)");
    expect(plain(describeScene(PRESET, roof({ shape: 'flat', roofWindows: 2 })))).toContain('toit plat étanché derrière un acrotère');
    for (const shape of SHAPES) expect(describeScene(PRESET, roof({ shape }))).not.toMatch(/undefined|NaN/);
  });

  it('se replie sur un schéma SVG de la façade', () => {
    for (const shape of SHAPES) {
      const svg = renderFallbackSvg(PRESET, roof({ shape, dormers: 2, roofWindows: 2, chimneys: 1 }));
      expect(svg).toMatch(/^<svg /);
      expect(svg).toContain('Façade avant schématique');
      expect(svg).not.toMatch(/undefined|NaN/);
    }
  });
});
