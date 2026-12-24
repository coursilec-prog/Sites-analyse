import { describe, expect, it } from 'vitest';
import { describeScene, renderFallbackSvg, sceneNotice } from '../src/index';
import type { BathroomParams, InteriorSceneParams, JoineryParams, KitchenParams, ScenePreset } from '../src/index';
import { BATHROOM, bathroomLayout } from '../src/layout/bathroom';
import type { Placed } from '../src/layout/bathroom';
import { JOINERY, joineryLayout, joineryMotion } from '../src/layout/joinery';
import { KITCHEN, kitchenLayout, runRect } from '../src/layout/kitchen';
import { buildModel } from '../src/model/index';
import { countParts } from '../src/model/parts';
import { resolveParams } from '../src/params';
import type { ResolvedBathroom, ResolvedJoinery, ResolvedKitchen } from '../src/params';

type Rect = { x0: number; x1: number; z0: number; z1: number };
const EPS = 1e-6;
const overlaps = (a: Rect, b: Rect): boolean => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS;
const inside = (r: Rect, w: number, d: number): boolean => r.x0 >= -EPS && r.z0 >= -EPS && r.x1 <= w + EPS && r.z1 <= d + EPS;
const plain = (text: string | null): string => (text ?? '').replace(/[  ]/g, ' ');

const joinery = (o: Partial<JoineryParams> = {}) => resolveParams({ family: 'interior', preset: 'joinery', items: [{ kind: 'window', count: 4 }], ...o }) as ResolvedJoinery;
const kitchen = (o: Partial<KitchenParams> = {}) => resolveParams({ family: 'interior', preset: 'kitchen', ...o }) as ResolvedKitchen;
const bathroom = (o: Partial<BathroomParams> = {}) => resolveParams({ family: 'interior', preset: 'bathroom', ...o }) as ResolvedBathroom;

/** No tag of the SVG repeats an attribute: the fallback is shown as an image and must be valid XML. */
function expectValidSvg(svg: string): void {
  expect(svg.startsWith('<svg')).toBe(true);
  expect(svg).not.toMatch(/NaN|Infinity|undefined/);
  for (const tag of svg.match(/<[a-z][^>]*>/g) ?? []) {
    const names = [...tag.matchAll(/\s([a-z-]+)="/g)].map((match) => match[1]);
    expect(new Set(names).size, tag).toBe(names.length);
  }
}

/** Every part has a material and finite numbers; the description and the drawing are complete. */
function expectSoundScene(params: InteriorSceneParams): void {
  const preset: ScenePreset = { family: 'interior', preset: params.preset };
  const model = buildModel(resolveParams(params));
  for (const part of model.parts) {
    expect(model.materials[part.mat], part.mat).toBeDefined();
    for (const value of [...part.p, ...part.s, ...(part.r ?? [])]) expect(Number.isFinite(value), part.mat).toBe(true);
  }
  expect(describeScene(preset, params).length).toBeGreaterThan(40);
  expectValidSvg(renderFallbackSvg(preset, params));
  // Materials share their geometry: a scene stays well under the draw-call budget.
  expect(new Set(model.parts.map((part) => `${part.mat}|${part.shape}`)).size).toBeLessThan(60);
}

describe('joinery', () => {
  it('places the units side by side on the facade, on two storeys', () => {
    const layout = joineryLayout(
      joinery({ items: [{ kind: 'window', count: 5 }, { kind: 'french-window', count: 2 }, { kind: 'entrance-door', count: 1 }] }),
    );
    expect(layout.units).toHaveLength(8);
    expect(layout.requested).toBe(8);
    for (const row of [0, 1]) {
      const units = layout.units.filter((unit) => unit.row === row).sort((a, b) => a.x0 - b.x0);
      expect(units.length).toBeLessThanOrEqual(JOINERY.perRow);
      for (let i = 1; i < units.length; i++) expect(units[i]!.x0).toBeGreaterThanOrEqual(units[i - 1]!.x1 + JOINERY.pier - EPS);
      for (const unit of units) {
        expect(unit.x0).toBeGreaterThanOrEqual(layout.x0 + JOINERY.margin - EPS);
        expect(unit.x1).toBeLessThanOrEqual(layout.x1 - JOINERY.margin + EPS);
        expect(unit.y0).toBeGreaterThanOrEqual(row * JOINERY.storey - EPS);
        expect(unit.y1).toBeLessThanOrEqual(row * JOINERY.storey + JOINERY.head + EPS);
      }
    }
    // Doors and French windows stand on the ground floor.
    expect(layout.units.filter((unit) => unit.kind !== 'window').every((unit) => unit.row === 0 && unit.y0 === 0)).toBe(true);
  });

  it('draws at most two storeys of six units and says so', () => {
    const p = joinery({ items: [{ kind: 'window', count: 12 }, { kind: 'bay', count: 4 }] });
    const layout = joineryLayout(p);
    expect(layout.requested).toBe(16);
    expect(layout.drawn).toBeLessThanOrEqual(JOINERY.drawn);
    expect(joineryLayout(joinery({ items: [{ kind: 'window', count: 14 }] })).drawn).toBe(12);
    expect(plain(sceneNotice({ family: 'interior', preset: 'joinery' }, p))).toContain(`${layout.drawn} menuiseries dessinées sur 16`);
  });

  it('gets wider with the windows, in even rows', () => {
    const facades = [1, 3, 6, 9, 12].map((count) => joineryLayout(joinery({ items: [{ kind: 'window', count }] })));
    const widths = facades.map((layout) => layout.x1 - layout.x0);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(widths[4]).toBeGreaterThan(2 * JOINERY.minFacade);
    expect([0, 1].map((row) => facades[2]!.units.filter((unit) => unit.row === row).length)).toEqual([3, 3]);
  });

  it('counts the leaves by width and opening', () => {
    const leaves = (o: Partial<JoineryParams>) => joineryLayout(joinery(o)).units[0]!.leaves.length;
    expect(leaves({ items: [{ kind: 'window', count: 1, width: 0.6, height: 1 }] })).toBe(1);
    expect(leaves({ items: [{ kind: 'window', count: 1, width: 1.2, height: 1.35 }] })).toBe(2);
    expect(leaves({ items: [{ kind: 'bay', count: 1, width: 3.6, height: 2.15, opening: 'sliding' }] })).toBe(3);
  });

  it('animates only the openings that are drawn', () => {
    const motion = joineryMotion([{ kind: 'window', opening: 'tilt-turn' }], 'none', 0.5, 0.3);
    expect(motion).toMatchObject({ tiltTurn: 0.5, casement: 0, sliding: 0, pocket: 0, door: 0, shutter: 0 });
    expect(joineryMotion([{ kind: 'shutter', opening: 'casement' }], 'none', 0.5, 0.3).shutter).toBe(0.3);
  });

  it('draws the bare facade before any product is chosen', () => {
    const p = joinery({ items: [] });
    expect(joineryLayout(p).units).toEqual([]);
    expect(describeScene({ family: 'interior', preset: 'joinery' }, p)).toContain('sans menuiserie choisie');
  });

  it('builds sound scenes for every kind, material and shutter', () => {
    const kinds = ['window', 'french-window', 'bay', 'entrance-door', 'shutter'] as const;
    const openings = ['casement', 'tilt-turn', 'sliding', 'fixed', 'pocket'] as const;
    for (const material of ['pvc', 'aluminium', 'wood', 'mixed'] as const) {
      for (const shutter of ['none', 'manual', 'electric', 'solar'] as const) {
        expectSoundScene({
          family: 'interior',
          preset: 'joinery',
          items: kinds.map((kind, index) => ({ kind, count: 1 + (index % 2), opening: openings[index] })),
          material,
          shutter,
          color: '#383e42',
          innerColor: '#f1f0ea',
        });
      }
    }
    const model = buildModel(joinery({ shutter: 'solar' }));
    expect(countParts(model, 'solar-cell')).toBe(4);
    expect(countParts(model, 'shutter-slat')).toBeGreaterThan(0);
  });
});

describe('kitchen', () => {
  const LAYOUTS = ['straight', 'l-shape', 'u-shape', 'galley', 'island', 'peninsula'] as const;
  const WALLS = [1.8, 2.4, 3.65, 6, 10];

  it('keeps the runs, columns and island inside the room, without overlaps', () => {
    for (const layout of LAYOUTS) {
      for (const wallA of WALLS) {
        for (const wallB of WALLS) {
          for (const columns of [0, 2, 4]) {
            const L = kitchenLayout(kitchen({ layout, wallA, wallB, wallC: 7.8 - Math.min(6, wallB), columns }));
            const rects: Rect[] = L.runs.map((run) => runRect(run, 0, run.length + run.columns * KITCHEN.column, 0, KITCHEN.depth));
            if (L.island) rects.push({ x0: L.island.x - L.island.length / 2, x1: L.island.x + L.island.length / 2, z0: L.island.z - KITCHEN.islandDepth / 2, z1: L.island.z + KITCHEN.islandDepth / 2 });
            const context = `${layout} ${wallA}/${wallB} ${columns}`;
            for (const rect of rects) expect(inside(rect, L.width, L.depth), context).toBe(true);
            for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i]!, rects[j]!), context).toBe(false);
            for (const run of L.runs) {
              expect(run.wallStart + run.wallCabinets.reduce((sum, w) => sum + w, 0) / 100).toBeLessThanOrEqual(run.length + 0.01);
              expect(run.cabinets.reduce((sum, w) => sum + w, 0) / 100).toBeLessThanOrEqual(run.length + 0.01);
            }
            expect(L.columns + L.columnsDropped).toBe(columns);
          }
        }
      }
    }
  });

  it('adds an island to a straight, L or U kitchen without touching the runs', () => {
    for (const layout of ['straight', 'l-shape', 'u-shape'] as const) {
      for (const wallA of WALLS) {
        for (const wallB of WALLS) {
          const L = kitchenLayout(kitchen({ layout, wallA, wallB, wallC: wallB, withIsland: true }));
          const context = `${layout} ${wallA}/${wallB}`;
          expect(L.island, context).not.toBeNull();
          const i = L.island!;
          const rect: Rect = { x0: i.x - i.length / 2, x1: i.x + i.length / 2, z0: i.z - KITCHEN.islandDepth / 2, z1: i.z + KITCHEN.islandDepth / 2 };
          expect(inside(rect, L.width, L.depth), context).toBe(true);
          for (const run of L.runs) expect(overlaps(rect, runRect(run, 0, run.length + run.columns * KITCHEN.column, 0, KITCHEN.depth)), context).toBe(false);
        }
      }
    }
    expect(kitchenLayout(kitchen({ layout: 'galley', withIsland: true })).island).toBeNull();
    expect(kitchenLayout(kitchen({ layout: 'l-shape' })).island).toBeNull();
  });

  it('puts the sink under the window when no wall unit hides it', () => {
    const L = kitchenLayout(kitchen({ layout: 'l-shape', wallUnits: 'partial' }));
    expect(L.sink.run).toBe('A');
    expect(L.window).not.toBeNull();
    expect(L.window!.x).toBeCloseTo(L.sink.at, 5);
    expect(kitchenLayout(kitchen({ layout: 'island', island: 'sink' })).sink.run).toBe('island');
  });

  it('builds sound scenes for every layout and finish', () => {
    const fronts = ['melamine', 'laminate', 'lacquer', 'solid-wood'] as const;
    const worktops = ['laminate', 'wood', 'quartz', 'granite', 'ceramic'] as const;
    const appliances = ['none', 'essential', 'comfort', 'premium'] as const;
    LAYOUTS.forEach((layout, index) => {
      for (const wallUnits of ['none', 'partial', 'full'] as const) {
        expectSoundScene({
          family: 'interior',
          preset: 'kitchen',
          layout,
          wallUnits,
          columns: index % 3,
          fronts: fronts[index % fronts.length],
          worktop: worktops[index % worktops.length],
          appliances: appliances[index % appliances.length],
          island: (['plain', 'sink', 'hob'] as const)[index % 3],
          splashback: index % 2 === 0,
          newFloor: index % 2 === 1,
          frontColor: '#2a3756',
        });
      }
    });
    // Colours and materials reach the scene: the fronts take the chosen colour.
    expect(buildModel(kitchen({ frontColor: '#27352a' })).materials.front?.color).toBe('#27352a');
    expect(countParts(buildModel(kitchen({ layout: 'island' })), 'stool-seat')).toBeGreaterThan(0);
  });
});

describe('bathroom', () => {
  const SHAPES = ['rectangle', 'l-shape', 'attic'] as const;
  const BATHING = ['walk-in', 'low-tray', 'safe-shower', 'bathtub', 'both'] as const;

  it('keeps the fittings inside the room, out of the door zone and the notch, without overlaps', () => {
    for (const shape of SHAPES) {
      for (const bathing of BATHING) {
        for (const area of [2, 3.5, 6, 10, 15]) {
          for (const doubleBasin of [false, true]) {
            const p = bathroom({ shape, bathing, area, doubleBasin, replacedBathtub: true, wc: 'wall-hung' });
            const L = bathroomLayout(p);
            const context = `${shape} ${bathing} ${area} m² ${doubleBasin ? 'double' : 'simple'}`;
            const fittings = [L.bathtub, L.shower, L.basins, L.wc].filter((item): item is Placed => item !== null);
            for (const fitting of [...fittings, ...(L.ghost ? [L.ghost] : [])]) {
              expect(inside(fitting, L.width, L.depth), context).toBe(true);
              if (L.notch) expect(overlaps(fitting, { x0: L.notch.x0, x1: L.width, z0: L.notch.z0, z1: L.depth }), context).toBe(false);
            }
            // The door opens outwards, on the left wall at the front: its passage stays clear (the
            // removed bathtub may have stood there).
            const door = L.door;
            if (door) for (const fitting of fittings) expect(overlaps(fitting, { x0: 0, x1: BATHROOM.passage, z0: door.z0, z1: L.depth }), `${context}: door`).toBe(false);
            else expect(area, context).toBeLessThan(4);
            for (let i = 0; i < fittings.length; i++) for (let j = i + 1; j < fittings.length; j++) expect(overlaps(fittings[i]!, fittings[j]!), context).toBe(false);
            // The fittings that were already there stay beside the replaced bathtub.
            if (L.ghost) for (const other of [L.basins, L.wc]) if (other) expect(overlaps(L.ghost, other), `${context}: ghost`).toBe(false);
            // What is asked and not drawn is listed.
            if (!L.basins) expect(L.omitted).toContain('basins');
            if (!L.wc) expect(L.omitted).toContain('wc');
          }
        }
      }
    }
  });

  it('keeps the ghost of the bathtub only when a shower replaces it', () => {
    expect(bathroomLayout(bathroom({ bathing: 'walk-in', replacedBathtub: true })).ghost).not.toBeNull();
    expect(bathroomLayout(bathroom({ bathing: 'walk-in', replacedBathtub: false })).ghost).toBeNull();
    expect(bathroom({ bathing: 'bathtub', replacedBathtub: true }).replacedBathtub).toBe(false);
  });

  it('says what does not fit in a small room, and puts the door on the open side when needed', () => {
    const p = bathroom({ area: 2, bathing: 'bathtub' });
    expect(plain(sceneNotice({ family: 'interior', preset: 'bathroom' }, p))).toContain('ne tiennent pas');
    expect(bathroomLayout(p).door).toBeNull();
    expect(plain(describeScene({ family: 'interior', preset: 'bathroom' }, p))).toContain('ouverte à l’avant (côté de la porte), avec fenêtre');
    expect(bathroomLayout(bathroom({ area: 6, bathing: 'bathtub' })).door).not.toBeNull();
  });

  it('builds sound scenes for every shape, bathing, finish and safety item', () => {
    for (const shape of SHAPES) {
      BATHING.forEach((bathing, index) => {
        expectSoundScene({
          family: 'interior',
          preset: 'bathroom',
          shape,
          bathing,
          area: 4 + index * 2,
          replacedBathtub: index % 2 === 0,
          doubleBasin: index % 2 === 1,
          wc: (['wall-hung', 'floor', 'none'] as const)[index % 3],
          walls: (['tiles', 'panels', 'paint'] as const)[index % 3],
          floor: index % 2 === 0 ? 'tiles' : 'vinyl',
          range: (['essential', 'comfort', 'premium'] as const)[index % 3],
          safety: ['seat', 'grab-bars', 'pivot-door', 'thermostatic', 'non-slip'],
        });
      });
    }
    expect(countParts(buildModel(bathroom({ bathing: 'walk-in', replacedBathtub: true })), 'ghost')).toBe(1);
    expect(BATHROOM.height).toBeGreaterThan(2);
  });
});
