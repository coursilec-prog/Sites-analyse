import { describe, expect, it } from 'vitest';
import { defaultSceneParams, describeScene, renderFallbackSvg, resolveParams, sceneNotice } from '../src/index';
import type { ExtensionKind, ExtensionParams, ScenePreset } from '../src/index';
import { VOLUME, extensionLayout } from '../src/layout/volume';
import { buildModel } from '../src/model/index';
import type { SceneModel } from '../src/model/parts';
import { countParts } from '../src/model/parts';
import { resolveExtension } from '../src/presets/extension';

const PRESET: ScenePreset = { family: 'volume', preset: 'extension' };
const ext = (o: Partial<ExtensionParams> = {}): ExtensionParams => ({ family: 'volume', preset: 'extension', ...o });
const resolved = (o: Partial<ExtensionParams> = {}) => resolveExtension(ext(o));
const plain = (text: string | null): string => (text ?? '').replace(/ /g, ' ');
const KINDS: ExtensionKind[] = ['ground-floor', 'raised-storey', 'garage', 'glazed-room', 'timber-house'];

function drawGroups(model: SceneModel): number {
  return new Set(model.parts.map((part) => `${part.mat}|${part.shape}`)).size + model.polys.length;
}

describe('extension : toit végétalisé', () => {
  it('change la seule couverture du toit plat', () => {
    const plain = buildModel(resolved());
    const planted = buildModel(resolved({ greenRoof: true }));
    expect(planted.parts).toEqual(plain.parts);
    expect(planted.materials['flat-membrane']?.color).not.toBe(plain.materials['flat-membrane']?.color);
  });
});

describe('extension : paramètres', () => {
  it('borne chaque valeur et remplit les défauts', () => {
    expect(resolved()).toEqual({
      family: 'volume', preset: 'extension', kind: 'ground-floor', area: 25, houseArea: 100, roof: 'flat', cladding: 'timber',
      greenRoof: false, bays: 1, wideBays: true, timeOfDay: 15,
    });
    expect(resolved({ area: 1, houseArea: 900, bays: 9 })).toMatchObject({ area: 5, houseArea: 400, bays: 4 });
    expect(resolved({ kind: 'timber-house', cladding: 'render', bays: 3 })).toMatchObject({ cladding: 'timber', bays: 0 });
    expect(resolved({ kind: 'glazed-room', bays: 3 }).bays).toBe(3);
    expect(extensionLayout(resolved({ kind: 'glazed-room', bays: 3 })).bays).toEqual([]);
    expect(sceneNotice(PRESET, ext({ kind: 'glazed-room', bays: 3 }))).toBeNull();
    expect(resolved({ kind: 'castle' as never, roof: 'dome' as never })).toMatchObject({ kind: 'ground-floor', roof: 'flat' });
    expect(resolveParams(defaultSceneParams(PRESET))).toMatchObject({ kind: 'ground-floor', area: 25 });
  });
});

describe('extension : géométrie', () => {
  it('donne au volume neuf la surface demandée, accolé au pignon sans entrer dans la maison', () => {
    for (const kind of ['ground-floor', 'garage', 'glazed-room'] as const) {
      for (const area of [5, 25, 80, 200]) {
        for (const houseArea of [30, 100, 400]) {
          const L = extensionLayout(resolved({ kind, area, houseArea }));
          const v = L.volume;
          expect((v.x1 - v.x0) * (v.z1 - v.z0)).toBeCloseTo(area, 6);
          expect(v.x0).toBeCloseTo(L.house!.box.x1, 9);
          expect(v.z1).toBeLessThanOrEqual(L.house!.box.z1);
        }
      }
    }
  });

  it('pose une surélévation sur l’emprise de la maison, et dit ce qui dépasse', () => {
    const L = extensionLayout(resolved({ kind: 'raised-storey', area: 60, houseArea: 110 }));
    expect(L.volume.y0).toBe(VOLUME.storey);
    expect((L.volume.x1 - L.volume.x0) * (L.volume.z1 - L.volume.z0)).toBeCloseTo(60, 6);
    expect(L.drawnArea).toBe(60);
    expect(sceneNotice(PRESET, ext({ kind: 'raised-storey', area: 60, houseArea: 110 }))).toBeNull();
    const big = extensionLayout(resolved({ kind: 'raised-storey', area: 150, houseArea: 100 }));
    expect(big.drawnArea).toBe(100);
    expect(plain(sceneNotice(PRESET, ext({ kind: 'raised-storey', area: 150, houseArea: 100 })))).toBe(
      "Surélévation de 150 m² : seuls 100 m² tiennent sur l'emprise de la maison et sont représentés.",
    );
  });

  it('construit la maison à ossature bois seule, sur deux niveaux au-delà de 140 m²', () => {
    const one = extensionLayout(resolved({ kind: 'timber-house', area: 120 }));
    expect(one.house).toBeNull();
    expect(one.storeys).toBe(1);
    const two = extensionLayout(resolved({ kind: 'timber-house', area: 180 }));
    expect(two.storeys).toBe(2);
    expect((two.volume.x1 - two.volume.x0) * (two.volume.z1 - two.volume.z0) * 2).toBeCloseTo(180, 6);
  });

  it('place les baies sur les façades du volume sans les chevaucher, et dit quand elles ne tiennent pas', () => {
    for (const kind of ['ground-floor', 'raised-storey', 'garage'] as const) {
      for (const area of [6, 25, 60]) {
        for (const wideBays of [true, false]) {
          const L = extensionLayout(resolved({ kind, area, bays: 4, wideBays }));
          const v = L.volume;
          for (const side of ['front', 'right'] as const) {
            const row = L.bays.filter((b) => b.side === side).sort((a, b) => a.at - b.at);
            const [a0, a1] = side === 'front' ? [v.x0, v.x1] : [v.z0, v.z1];
            for (const bay of row) {
              expect(bay.at - bay.width / 2).toBeGreaterThanOrEqual(a0);
              expect(bay.at + bay.width / 2).toBeLessThanOrEqual(a1);
              expect(bay.y + bay.height).toBeLessThanOrEqual(v.y1);
            }
            for (let i = 1; i < row.length; i++) expect(row[i]!.at - row[i - 1]!.at).toBeGreaterThanOrEqual(row[i]!.width - 1e-9);
          }
          if (kind === 'garage') expect(L.bays.every((b) => b.side === 'right')).toBe(true);
        }
      }
    }
    expect(plain(sceneNotice(PRESET, ext({ area: 6, bays: 4 })))).toMatch(/^4 baies demandées : \d seulement/);
  });
});

describe('extension : modèle 3D', () => {
  it('reste sous 100 appels de dessin et ne cite que des matériaux connus', () => {
    for (const kind of KINDS) {
      for (const roof of ['flat', 'shed', 'gable'] as const) {
        const model = buildModel(resolved({ kind, roof, area: 200, houseArea: 400, bays: 4 }));
        for (const part of [...model.parts, ...model.polys]) expect(model.materials[part.mat], part.mat).toBeDefined();
        expect(drawGroups(model)).toBeLessThan(100);
      }
    }
  });

  it('habille le volume neuf de son parement : lames de bois ou enduit', () => {
    expect(countParts(buildModel(resolved({ cladding: 'timber' })), 'cladding-board')).toBeGreaterThan(20);
    const render = buildModel(resolved({ cladding: 'render' }));
    expect(countParts(render, 'cladding-board')).toBe(0);
    expect(countParts(render, 'render')).toBeGreaterThan(0);
    expect(countParts(buildModel(resolved({ kind: 'garage' })), 'sectional-door')).toBe(1);
    expect(countParts(buildModel(resolved({ kind: 'glazed-room' })), 'glass')).toBeGreaterThanOrEqual(3);
  });
});

describe('extension : texte et repli', () => {
  it('décrit la maison existante et le volume neuf', () => {
    expect(plain(describeScene(PRESET, ext()))).toBe(
      'Maison existante de 100 m² sur un niveau, enduite, sous un toit de tuiles à deux pans. ' +
        'Extension de plain-pied de 25 m² accolée au pignon droit, en bardage bois à lames verticales, toit plat derrière un acrotère, 1 baie coulissante en menuiseries sombres.',
    );
    expect(plain(describeScene(PRESET, ext({ kind: 'garage', area: 20, roof: 'shed', cladding: 'render', bays: 0 })))).toContain(
      'Garage de 20 m² accolé au pignon droit, en enduit blanc, toit à un pan en bac acier, porte sectionnelle en façade.',
    );
    expect(plain(describeScene(PRESET, ext({ kind: 'timber-house', area: 180, roof: 'gable' })))).toBe(
      'Maison à ossature bois de 180 m² sur deux niveaux, bardage bois à lames verticales, toit à deux pans en tuiles.',
    );
    for (const kind of KINDS) expect(describeScene(PRESET, ext({ kind }))).not.toMatch(/undefined|NaN/);
  });

  it('se replie sur un schéma SVG de la façade', () => {
    for (const kind of KINDS) {
      for (const roof of ['flat', 'shed', 'gable'] as const) {
        const svg = renderFallbackSvg(PRESET, ext({ kind, roof, bays: 2 }));
        expect(svg).toMatch(/^<svg /);
        expect(svg).toContain('Façade avant schématique');
        expect(svg).not.toMatch(/undefined|NaN/);
      }
    }
  });
});
