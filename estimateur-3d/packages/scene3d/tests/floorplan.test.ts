import { describe, expect, it } from 'vitest';
import { defaultSceneParams, describeScene, renderFallbackSvg, resolveParams, sceneNotice } from '../src/index';
import type { FloorplanParams, ScenePreset } from '../src/index';
import { FLOORPLAN, floorplanLayout, floorplanRows, outdoorGroups } from '../src/layout/floorplan';
import type { Point3 } from '../src/layout/floorplan';
import { buildModel } from '../src/model/index';
import { countParts } from '../src/model/parts';
import { resolveFloorplan } from '../src/params';

const FLOORPLAN_PRESET: ScenePreset = { family: 'energy', preset: 'floorplan' };
const plan = (o: Partial<FloorplanParams> = {}): FloorplanParams => ({
  family: 'energy',
  preset: 'floorplan',
  rooms: [{ area: 30, kw: 3.5 }, { area: 12, kw: 2 }, { area: 11, kw: 2 }],
  ...o,
});
const layout = (o: Partial<FloorplanParams> = {}) => floorplanLayout(resolveFloorplan(plan(o)));
const areas = (...values: number[]) => values.map((area) => ({ area }));
/** The texts use no-break spaces before units and « ; ». */
const plain = (text: string): string => text.replace(/ /g, ' ');

const UNIT_KINDS = ['wall', 'console', 'cassette', 'ducted'] as const;
const PLACES = ['ground', 'wall', 'balcony', 'roof'] as const;

describe('floorplan parameters', () => {
  it('keeps 1 to 8 rooms of 5 to 60 m², with a unit power from the area by default', () => {
    const p = resolveFloorplan(plan({ rooms: [{ area: 2 }, { area: 80, kw: 12 }, { area: 25 }] }));
    expect(p.rooms).toEqual([
      { area: 5, kw: 2 },
      { area: 60, kw: 7 },
      { area: 25, kw: 3 },
    ]);
    expect(resolveFloorplan(plan({ rooms: [] })).rooms).toEqual([{ area: 20, kw: 2.5 }]);
    expect(resolveFloorplan(plan({ rooms: areas(9, 9, 9, 9, 9, 9, 9, 9, 9, 9) })).rooms).toHaveLength(8);
    expect(resolveFloorplan(plan({ lineLength: 50 })).lineLength).toBe(30);
    expect(resolveFloorplan(plan())).toMatchObject({ unitKind: 'wall', outdoor: 'ground', concealedLines: false, lineLength: 5, darkUnits: false, housing: 'house' });
  });

  it('warns when more rooms are asked than drawn', () => {
    expect(plain(sceneNotice(FLOORPLAN_PRESET, plan({ rooms: areas(9, 9, 9, 9, 9, 9, 9, 9, 9) })) ?? '')).toBe(
      '9 pièces demandées : seules les 8 premières sont représentées.',
    );
    expect(sceneNotice(FLOORPLAN_PRESET, plan())).toBeNull();
  });
});

describe('floorplan layout', () => {
  it('uses one row up to 2 rooms, then two rows as even as possible', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(floorplanRows)).toEqual([[], [1], [2], [2, 1], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4]]);
  });

  it('serves up to 4 rooms (or a ducted system) with one outdoor unit, otherwise one per row', () => {
    expect(outdoorGroups(1, 2, false)).toEqual([[0]]);
    expect(outdoorGroups(2, 4, false)).toEqual([[0, 1]]);
    expect(outdoorGroups(2, 5, false)).toEqual([[0], [1]]);
    expect(outdoorGroups(2, 8, true)).toEqual([[0, 1]]);
  });

  it('draws every room with its exact area, rows side by side without overlap', () => {
    for (const rooms of [areas(30), areas(30, 12, 11), areas(60, 5, 5, 60), areas(30, 12, 11, 14, 9), areas(10, 20, 30, 40, 50, 60, 5, 15)]) {
      const l = layout({ rooms });
      l.rooms.forEach((room, index) => {
        expect((room.x1 - room.x0) * (room.z1 - room.z0)).toBeCloseTo(rooms[index]!.area, 1);
        const row = l.rows[room.row]!;
        expect([room.z0, room.z1]).toEqual([row.z0, row.z1]);
      });
      for (const row of l.rows) {
        expect(row.rooms[0]!.x0).toBe(l.x0);
        row.rooms.slice(1).forEach((room, i) => expect(room.x0).toBeCloseTo(row.rooms[i]!.x1, 2));
        expect(row.z1 - row.z0).toBeGreaterThanOrEqual(FLOORPLAN.minRowDepth - 1e-9);
        expect(row.z1 - row.z0).toBeLessThanOrEqual(FLOORPLAN.maxRowDepth + 1e-9);
      }
      l.rows.slice(1).forEach((row, i) => expect(row.z0).toBe(l.rows[i]!.z1));
      expect(l.z0 + l.z1).toBeCloseTo(0, 2);
    }
  });

  it('places one indoor unit per room, on its back wall and inside it (cassettes in the middle)', () => {
    for (const unitKind of ['wall', 'console', 'cassette'] as const) {
      const l = layout({ unitKind, rooms: areas(30, 12, 5, 14, 9) });
      expect(l.indoor).toHaveLength(5);
      for (const u of l.indoor) {
        const room = l.rooms[u.room]!;
        expect(u.x - u.width / 2).toBeGreaterThan(room.x0 + FLOORPLAN.wall / 2);
        expect(u.x + u.width / 2).toBeLessThan(room.x1 - FLOORPLAN.wall / 2);
        if (unitKind === 'cassette') expect(u.z).toBeCloseTo((room.z0 + room.z1) / 2, 6);
        else expect(u.z - u.depth / 2).toBeCloseTo(room.z0 + FLOORPLAN.wall / 2, 6);
      }
    }
    // A wall unit tops the cut walls; its width follows its power (2 kW: 0,7 m, 7 kW: 1 m).
    const wall = layout({ rooms: [{ area: 8, kw: 2 }, { area: 60, kw: 7 }] }).indoor;
    expect(wall.map((u) => u.width)).toEqual([0.7, 1]);
    expect(wall[0]!.y + wall[0]!.height / 2).toBeCloseTo(FLOORPLAN.cutHeight, 6);
  });

  it('draws a ducted system as one hidden unit with an outlet per room and a single outdoor unit', () => {
    const l = layout({ unitKind: 'ducted', rooms: areas(30, 12, 11, 14, 9) });
    expect(l.indoor).toHaveLength(0);
    expect(l.ducted!.outlets).toHaveLength(5);
    expect(l.outdoor).toHaveLength(1);
    // A single indoor unit, whatever the number of rooms.
    expect(l.outdoor[0]!.units).toBe(1);
    expect(l.ducted!.unit.y).toBeGreaterThan(FLOORPLAN.cutHeight);
  });

  it('puts the outdoor units on the right, one per row beyond 4 rooms, two fans beyond 10 kW', () => {
    const one = layout();
    expect(one.rows).toHaveLength(2);
    expect(one.outdoor).toHaveLength(1);
    expect(one.outdoor[0]).toMatchObject({ units: 3, kw: 7.5, fans: 1 });
    expect(one.runs.map((run) => run.unit)).toEqual([0, 0]);
    const two = layout({ rooms: [{ area: 40, kw: 5 }, { area: 40, kw: 5 }, { area: 12, kw: 2 }, { area: 12, kw: 2 }, { area: 12, kw: 2 }] });
    expect(two.outdoor.map((u) => [u.row, u.units, u.kw, u.fans])).toEqual([
      [0, 3, 12, 2],
      [1, 2, 4, 1],
    ]);
    for (const u of two.outdoor) {
      const row = two.rows[u.row]!;
      expect(u.x - u.depth / 2).toBeGreaterThan(row.x1 + FLOORPLAN.wall / 2);
      expect(u.z).toBeGreaterThan(row.z0);
      expect(u.z).toBeLessThan(row.z1);
    }
  });

  it('moves a unit on the ground away with the line length (a third of it, 0,4 to 4 m drawn)', () => {
    expect([1, 5, 9, 30].map((lineLength) => layout({ lineLength }).groundGap)).toEqual([0.4, 1.667, 3, 4]);
    const near = layout({ lineLength: 2 }).outdoor[0]!;
    const far = layout({ lineLength: 12 }).outdoor[0]!;
    expect(far.x - near.x).toBeCloseTo(4 - 0.667, 3);
  });

  it('adds a balcony or a roof slab under the outdoor units when asked', () => {
    expect(layout({ outdoor: 'balcony', rooms: areas(20, 20, 20, 20, 20) }).balconies).toHaveLength(2);
    const roof = layout({ outdoor: 'roof' });
    expect(roof.roofSlabs).toHaveLength(1);
    expect(roof.outdoor[0]!.y).toBeGreaterThan(FLOORPLAN.roofY);
    expect(layout({ outdoor: 'wall' }).outdoor[0]!.y).toBeGreaterThan(0);
  });

  it('routes every refrigerant run with axis-aligned segments, from the rooms to the outdoor unit', () => {
    const aligned = (a: Point3, b: Point3): boolean => [0, 1, 2].filter((i) => Math.abs(a[i]! - b[i]!) > 1e-9).length <= 1;
    for (const unitKind of UNIT_KINDS) {
      for (const outdoor of PLACES) {
        for (const concealedLines of [false, true]) {
          const l = layout({ unitKind, outdoor, concealedLines, rooms: areas(30, 12, 11, 14, 9) });
          expect(l.runs).toHaveLength(unitKind === 'ducted' ? 1 : l.rows.length);
          l.runs.forEach((run) => {
            const path = [...run.inside, ...run.outside];
            for (let i = 1; i < path.length; i++) expect(aligned(path[i - 1]!, path[i]!), `${unitKind}/${outdoor}`).toBe(true);
            for (const [a, b] of run.stubs) expect(aligned(a, b)).toBe(true);
            // The run leaves the rooms through the right wall of its row and ends at the unit.
            const unit = l.outdoor[run.unit]!;
            const end = run.outside[run.outside.length - 1]!;
            expect(Math.abs(end[0] - unit.x) <= unit.depth / 2 + 1e-6 || Math.abs(end[2] - unit.z) <= unit.width / 2 + 1e-6).toBe(true);
          });
        }
      }
    }
  });
});

describe('floorplan model', () => {
  const configs: FloorplanParams[] = [
    plan(),
    plan({ rooms: areas(30) }),
    plan({ rooms: areas(60, 50, 40, 30, 20, 10, 5, 60), outdoor: 'balcony', concealedLines: true, darkUnits: true }),
    ...UNIT_KINDS.flatMap((unitKind) => PLACES.map((outdoor) => plan({ unitKind, outdoor, rooms: areas(30, 12, 11, 14, 9) }))),
    plan({ housing: 'apartment', unitKind: 'cassette', outdoor: 'roof', concealedLines: true }),
  ];

  it.each(configs.map((params, index) => [index, params] as const))('builds a valid, bounded model with few draw calls (%i)', (_, params) => {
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
    const batches = new Set(model.parts.map((part) => `${part.mat}/${part.shape}`));
    expect(batches.size).toBeLessThan(30);
    expect(buildModel(resolveParams(params))).toEqual(model);
  });

  it('draws the units, lines and supports from the options', () => {
    const base = buildModel(resolveParams(plan()));
    expect(countParts(base, 'appliance')).toBe(3);
    expect(countParts(base, 'unit')).toBe(1);
    expect(countParts(base, 'trunking')).toBeGreaterThan(2);
    expect(countParts(base, 'pipe')).toBe(0);
    const dark = buildModel(resolveParams(plan({ darkUnits: true, concealedLines: true, outdoor: 'roof' })));
    expect(countParts(dark, 'unit-dark')).toBe(3);
    expect(countParts(dark, 'trunking')).toBe(0);
    expect(countParts(dark, 'pipe')).toBeGreaterThan(2);
    expect(countParts(dark, 'roof')).toBe(1);
    const ducted = buildModel(resolveParams(plan({ unitKind: 'ducted' })));
    expect(countParts(ducted, 'grille')).toBe(3);
    expect(countParts(ducted, 'duct')).toBeGreaterThan(0);
  });
});

describe('floorplan text and fallback', () => {
  it('describes the scene in French', () => {
    expect(plain(describeScene(FLOORPLAN_PRESET, plan()))).toBe(
      "Plan de 3 pièces (30, 12 et 11 m², 53 m² au total) sur deux rangées, en maquette coupée à hauteur d'appui ; " +
        '3 unités murales en haut du mur du fond de chaque pièce ; unité extérieure au sol, à droite du logement ; ' +
        "liaisons frigorifiques d'environ 5 m en goulotte le long des murs.",
    );
    expect(plain(describeScene(FLOORPLAN_PRESET, plan({ rooms: areas(30, 12, 11, 14, 9), unitKind: 'ducted', outdoor: 'balcony', concealedLines: true, lineLength: 12 })))).toBe(
      "Plan de 5 pièces (30, 12, 11, 14 et 9 m², 76 m² au total) sur deux rangées, en maquette coupée à hauteur d'appui ; " +
        'une unité gainable dans les combles, 5 bouches de soufflage (une par pièce) ; unité extérieure sur un balcon, à droite ; ' +
        "liaisons frigorifiques d'environ 12 m encastrées dans les murs.",
    );
    expect(plain(describeScene(FLOORPLAN_PRESET, plan({ rooms: areas(20, 20, 20, 20, 20), unitKind: 'console', darkUnits: true })))).toContain(
      '5 consoles anthracite au pied du mur du fond de chaque pièce ; 2 unités extérieures, une par rangée, au sol, à droite du logement',
    );
    expect(describeScene(FLOORPLAN_PRESET, defaultSceneParams(FLOORPLAN_PRESET)).length).toBeGreaterThan(60);
  });

  it.each([[plan()], [plan({ unitKind: 'ducted', rooms: areas(30, 12, 11, 14, 9), outdoor: 'roof', darkUnits: true })]])(
    'returns an accessible, well-formed SVG plan (%#)',
    (params) => {
      const svg = renderFallbackSvg(FLOORPLAN_PRESET, params);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).toContain('role="img"');
      expect(svg).toContain('Unité extérieure');
      expect(plain(svg)).toContain('30 m²');
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
      expect((svg.match(/<rect /g) ?? []).length).toBeGreaterThan(5);
      expect((svg.match(/<text /g) ?? []).length).toBe((svg.match(/<\/text>/g) ?? []).length);
    },
  );
});
