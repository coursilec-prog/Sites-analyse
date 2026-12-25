import { describe, expect, it } from 'vitest';
import { defaultSceneParams, resolveParams } from '../src/index';
import type { SceneParams, ScenePreset } from '../src/index';
import { cornersOf, printOf } from '../src/layout/site';
import { buildModel } from '../src/model/index';
import type { Part, PolyPart, SceneModel, Vec3 } from '../src/model/parts';
import { LAYERS, layerOf, strangers } from '../src/staging/layers';
import type { Piece } from '../src/staging/layers';
import { hiddenFrom } from '../src/staging/sight';
import { Staging, WORKS_MS } from '../src/staging/staging';
import { stripsOf } from '../src/staging/strips';
import { anchorsOf, standOf } from '../src/staging/works';
import type { Stand } from '../src/staging/works';
import { SCENES } from './scenes';

const params = (preset: ScenePreset, more: object = {}): ReturnType<typeof resolveParams> => resolveParams({ ...defaultSceneParams(preset), ...more } as SceneParams);
const onBlock = (preset: ScenePreset, more: object = {}): SceneModel => buildModel(params(preset, more), 'studio', true);
const stagingOf = (preset: ScenePreset, still = false): Staging => new Staging(LAYERS[preset.preset], still);
const pieces = ({ parts, polys }: SceneModel): Piece[] => [...parts, ...polys];
const PERGOLA: ScenePreset = { family: 'frame', preset: 'pergola' };
const ROOF: ScenePreset = { family: 'roof', preset: 'toiture' };
const POOL: ScenePreset = { family: 'pool', preset: 'piscine' };

/** Where every piece is at this moment. */
function stands(staging: Staging): Map<Piece, Stand> {
  const out = new Map<Piece, Stand>();
  for (const [piece, move] of staging.plan.moves) out.set(piece, standOf(move, staging.moment, { d: [0, 0, 0], s: [1, 1, 1] }));
  return out;
}
/** Runs the clock until nothing moves. */
function run(staging: Staging, ms = 6000): number {
  let now = 1000;
  const end = now + ms;
  while (now < end && staging.tick(now)) now += 40;
  return now - 1000;
}

describe('block of land', () => {
  it.each(SCENES)('carries all that stands on it, whole in the picture: %s', (_, p) => {
    const model = buildModel(p, 'studio', true);
    const { land, frame = [] } = model;
    if (!land) throw new Error('no block');
    expect(land.max[0] - land.min[0]).toBeGreaterThan(2);
    // A long fence and a street are cut at its edges, a car or a tree is not.
    for (const part of model.parts) {
      const print = printOf(part);
      if (/^(crown|trunk|hedge|shrub|decor-shrub)$/.test(part.mat)) continue;
      expect([part.mat, print.x0 >= land.min[0] - 0.02, print.x1 <= land.max[0] + 0.02, print.z0 >= land.min[1] - 0.02, print.z1 <= land.max[1] + 0.02]).toEqual([part.mat, true, true, true, true]);
    }
    const reach = (axis: 0 | 1 | 2, far: 1 | -1): number => Math.max(...frame.map((at: Vec3) => far * at[axis]));
    for (const part of model.parts.filter(({ mat }) => /^(roof-cover|wall|structure|chimney)$/.test(mat))) {
      for (const corner of cornersOf(part)) for (const axis of [0, 1, 2] as const) for (const far of [1, -1] as const) expect(far * corner[axis]).toBeLessThanOrEqual(reach(axis, far) + 0.01);
    }
  });

  it('holds the whole pit of a pool, whatever its shape', () => {
    for (const shape of ['rectangle', 'roman', 'kidney'] as const) {
      for (const deck of [0, 50]) {
        const params = { ...defaultSceneParams(POOL), shape, deck, length: 10, width: 5, safety: 'slatted-cover', robot: true } as SceneParams;
        const model = buildModel(resolveParams(params), 'studio', true);
        const { works } = model.aside?.() ?? { works: { parts: [], polys: [] } };
        const earth = works.polys.filter(({ tag }) => tag === 'terre' || tag === 'fouille');
        expect(earth).toHaveLength(4);
        const [x, y, z] = [0, 1, 2].map((axis) => earth.flatMap(cornersOf).map((corner) => corner[axis] as number)) as [number[], number[], number[]];
        const { min, max } = model.bounds;
        expect(Math.min(...y)).toBeGreaterThan(min[1]);
        expect([Math.min(...x) > min[0], Math.max(...x) < max[0], Math.min(...z) > min[2], Math.max(...z) < max[2]]).toEqual([true, true, true, true]);
      }
    }
  });

  it('gets longer with a fence, without losing sight of its gate', () => {
    const FENCE: ScenePreset = { family: 'fence', preset: 'cloture' };
    const blocks = [10, 40, 70, 100, 200].map((length) => onBlock(FENCE, { length, gate: { kind: 'sliding', width: 3.5 } }));
    const spans = blocks.map(({ land }) => (land ? land.max[0] - land.min[0] : 0));
    for (let i = 1; i < 4; i++) expect(spans[i]).toBeGreaterThan((spans[i - 1] as number) + 1);
    expect(spans[4]).toBe(spans[3]);
    expect(spans[4]).toBeLessThan(22);
    for (const { parts, land } of blocks) {
      const gate = parts.filter((part) => part.tag === 'portail').map(printOf);
      expect(gate.length).toBeGreaterThan(0);
      expect(Math.min(...gate.map((print) => print.x0))).toBeGreaterThan(land!.min[0]);
      expect(Math.max(...gate.map((print) => print.x1))).toBeLessThan(land!.max[0]);
    }
  });

  it('is only there when it is asked for', () => {
    const p = params(PERGOLA);
    expect(buildModel(p, 'studio').land).toBeUndefined();
    expect(buildModel(p, 'plain', true).land).toBeUndefined();
  });
});

describe('layers', () => {
  it.each(SCENES)('claim every piece, with what the works and the opening add: %s', (_, p) => {
    const model = buildModel(p, 'studio', true);
    const layers = LAYERS[p.preset];
    expect(strangers(model, layers)).toEqual([]);
    const aside = model.aside?.();
    if (!aside) return;
    expect(strangers(aside.works, layers)).toEqual([]);
    expect(strangers(aside.open, layers)).toEqual([]);
    // Their matters are known, and what they replace is a piece of the model.
    const known = { ...aside.materials, ...model.materials };
    for (const piece of [...aside.works.parts, ...aside.works.polys, ...aside.open.parts, ...aside.open.polys]) expect(known).toHaveProperty([piece.mat]);
    for (const piece of aside.instead) expect(pieces(model)).toContain(piece);
  });

  it('keep the outside of a house when its rooms take the place of its volume', () => {
    for (const preset of [ROOF, { family: 'building', preset: 'immobilier' }, { family: 'volume', preset: 'extension' }] as ScenePreset[]) {
      const model = onBlock(preset);
      const aside = model.aside?.();
      if (!aside) throw new Error('nothing aside');
      const box = (parts: readonly Part[]): number[] => {
        const corners = parts.flatMap((part) => cornersOf(part));
        return [0, 1, 2].flatMap((axis) => [Math.min(...corners.map((c) => c[axis] as number)), Math.max(...corners.map((c) => c[axis] as number))]);
      };
      const solid = [...aside.instead].filter((piece): piece is Part => 's' in piece && piece.shape === 'box' && piece.mat !== 'roof-void');
      expect(solid.length).toBeGreaterThan(0);
      const mats = new Set(solid.map((part) => part.mat));
      const walls = aside.open.parts.filter((part) => mats.has(part.mat) && part.shape === 'box');
      // Under a roof laid layer after layer, the walls stop a little below its tiles.
      const sunk = preset === ROOF ? 0.1 : 0;
      box(walls).forEach((v, i) => {
        const lack = (box(solid)[i] as number) - v;
        if (i === 3 && sunk) expect([lack > 0.03, lack < sunk]).toEqual([true, true]);
        else expect(lack).toBeCloseTo(0, 6);
      });
      expect(aside.open.parts.some((part) => part.tag === 'meuble')).toBe(true);
    }
  });
});

describe('works', () => {
  it.each(SCENES)('start from the bare land and end on the model itself: %s', (_, p) => {
    const model = buildModel(p, 'studio', true);
    const staging = new Staging(LAYERS[p.preset]);
    staging.follow(model);
    expect(staging.posed).toBe(false);
    expect(staging.drawn()).toBe(model);

    staging.setProgress(0);
    for (const [piece, { s }] of stands(staging)) if (!/^(lawn|earth)$/.test(piece.mat)) expect([piece.mat, Math.min(...s) < 0.01]).toEqual([piece.mat, true]);
    // Halfway, some pieces have come and others have not.
    staging.setProgress(0.5);
    const sizes = [...stands(staging).values()].map(({ s }) => Math.min(...s));
    expect(sizes.some((s) => s > 0.99)).toBe(true);
    expect(sizes.every(Number.isFinite)).toBe(true);

    staging.setProgress(1);
    expect(staging.posed).toBe(false);
    expect(staging.drawn()).toBe(model);
    for (const { d, s } of stands(staging).values()) expect([...d.map((v) => Math.abs(v)), ...s]).toEqual([0, 0, 0, 1, 1, 1]);
  });

  it('take the same time whatever is built, and stop by themselves', () => {
    for (const [, p] of SCENES) {
      const staging = new Staging(LAYERS[p.preset]);
      staging.follow(buildModel(p, 'studio', true));
      staging.play();
      expect(staging.posed).toBe(true);
      expect(Math.abs(run(staging) - WORKS_MS)).toBeLessThan(120);
      expect(staging.posed).toBe(false);
    }
  });

  it('dig the hole of a pool before its basin comes, and lay a roof from its rafters to its tiles', () => {
    const pool = stagingOf(POOL);
    pool.follow(onBlock(POOL));
    pool.setProgress(0.3);
    const order = (staging: Staging, ...ids: string[]): number[] => ids.map((id) => staging.plan.turns[LAYERS[id === 'terrassement' || id === 'bassin' || id === 'eau' ? 'piscine' : 'toiture'].findIndex((layer) => layer.id === id)]?.[0] ?? NaN);
    const dug = order(pool, 'terrassement', 'bassin', 'eau');
    expect([...dug].sort((a, b) => a - b)).toEqual(dug);

    const roof = stagingOf(ROOF);
    roof.follow(onBlock(ROOF, { insulation: 'sarking', cutaway: 0 }));
    roof.setProgress(0.5);
    const laid = order(roof, 'charpente', 'isolation', 'ecran', 'liteaux', 'couverture');
    expect(laid.every(Number.isFinite)).toBe(true);
    expect([...laid].sort((a, b) => a - b)).toEqual(laid);
  });

  it('follow the order of a real site', () => {
    const before = (preset: keyof typeof LAYERS, ...ids: string[]): void => {
      const at = ids.map((id) => LAYERS[preset].findIndex((layer) => layer.id === id));
      expect([preset, at.every((i) => i >= 0)]).toEqual([preset, true]);
      expect([preset, [...at].sort((a, b) => a - b)]).toEqual([preset, at]);
    };
    before('piscine', 'terrassement', 'bassin', 'margelles', 'filtration', 'eau', 'securite');
    before('toiture', 'charpente', 'cheminee', 'ecran', 'liteaux', 'gouttieres', 'fenetres', 'couverture', 'faitage');
    before('extension', 'dalle', 'murs', 'toit', 'baies');
    before('house-energy', 'ancienne', 'emetteurs', 'liaisons', 'unite');
    before('joinery', 'appuis', 'cadres', 'vitrage', 'volets');
    before('kitchen', 'meubles', 'plan', 'evier', 'credence', 'electromenager', 'facades');
    before('bathroom', 'ancienne', 'receveur', 'robinetterie', 'paroi', 'sanitaires');
  });

  it('hide the top of the walls under the membrane, before the tiles are there', () => {
    for (const more of [{}, { shape: 'hip' }, { shape: 'complex' }, { shape: 'shed' }, { insulation: 'sarking' }, { pitch: 25 }]) {
      const model = onBlock(ROOF, { cutaway: 0, ...more });
      const aside = model.aside?.();
      const membrane = aside?.works.polys.find(({ mat }) => mat === 'membrane');
      if (!aside || !membrane) throw new Error('no membrane');
      // Over the front slope, seen from the side: how high the membrane is above each corner of a wall.
      const [x, y, z] = membrane.p;
      const pitch = (membrane.r?.[0] ?? 0) + Math.PI / 2;
      const walls = [...aside.works.parts, ...aside.works.polys].filter((piece) => piece.mat === 'wall');
      expect([more, membrane.r?.[1], walls.length > 2]).toEqual([more, 0, true]);
      const over = walls.flatMap((wall) => cornersOf(wall)).filter((c) => c[2] > 0.5 && c[2] < z && Math.abs(c[0] - x) < 9).map((c) => y + (z - c[2]) * Math.tan(pitch) - c[1]);
      expect([more, Math.min(...over) > 0]).toEqual([more, true]);
    }
  });

  it('lay the tiles of a slope from the eave up, strip after strip, and end on one sheet', () => {
    const roof = stagingOf(ROOF);
    const model = onBlock(ROOF, { cutaway: 0 });
    roof.follow(model);
    roof.setProgress(0.99);
    const sheets = ({ polys }: SceneModel): PolyPart[] => polys.filter(({ mat }) => mat === 'roof-cover');
    const strips = sheets(roof.drawn() as SceneModel);
    expect(strips.length).toBeGreaterThan(2 * sheets(model).length);
    // The pieces that are drawn are those that move.
    expect(strips.every((strip) => roof.plan.moves.has(strip))).toBe(true);
    const slope = strips.filter(({ r }) => r?.[1] === strips[0]?.r?.[1]);
    const starts = slope.map((strip) => roof.plan.moves.get(strip)?.from ?? NaN);
    expect(starts.length).toBeGreaterThan(2);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(new Set(starts).size).toBe(starts.length);
    roof.setProgress(1);
    expect(roof.drawn()).toBe(model);
  });
});

describe('strips of a sheet', () => {
  const sheet = (outline: PolyPart['outline'], more: Partial<PolyPart> = {}): PolyPart => ({ key: 'sheet', mat: 'roof-cover', outline, thickness: 0.1, p: [0, 0, 0], ...more });
  const area = (outline: PolyPart['outline']): number => outline.reduce((sum, [x, y], i) => sum + x * (outline[(i + 1) % outline.length]?.[1] ?? 0) - (outline[(i + 1) % outline.length]?.[0] ?? 0) * y, 0) / 2;
  const SHAPES: Record<string, PolyPart['outline']> = {
    'a slope': [[0, 0], [10, 0], [10, 4], [0, 4]],
    'a hip': [[0, 0], [8, 0], [4, 5]],
    'a slope cut by the valley of a wing': [[0, 0], [3, 0], [5, 2.4], [7, 0], [12, 0], [12, 4], [0, 4]],
  };

  it.each(Object.entries(SHAPES))('cover it all, once: %s', (_, outline) => {
    const strips = stripsOf(sheet(outline), 0.8);
    expect(strips.length).toBeGreaterThan(3);
    expect(strips.reduce((sum, strip) => sum + area(strip.outline), 0)).toBeCloseTo(area(outline), 6);
    expect(strips.every((strip) => area(strip.outline) > 0)).toBe(true);
    expect(new Set(strips.map(({ key }) => key)).size).toBe(strips.length);
  });

  it('are the same from one picture to the next, and none for a small sheet or a sheet with a hole', () => {
    const slope = sheet(SHAPES['a slope'] as PolyPart['outline']);
    expect(stripsOf(slope, 0.8)).toBe(stripsOf(slope, 0.8));
    const small = sheet([[0, 0], [2, 0], [2, 0.6], [0, 0.6]]);
    expect(stripsOf(small, 0.8)).toEqual([small]);
    const pierced = sheet(SHAPES['a slope'] as PolyPart['outline'], { holes: [[[1, 1], [2, 1], [2, 2]]] });
    expect(stripsOf(pierced, 0.8)).toEqual([pierced]);
  });
});

describe('opening', () => {
  it.each(SCENES)('takes the layers apart, one above the other, then puts them back: %s', (_, p) => {
    const model = buildModel(p, 'studio', true);
    const staging = new Staging(LAYERS[p.preset]);
    staging.follow(model);
    const closed = model.frame ?? [];
    staging.explode(true);
    expect(run(staging)).toBeLessThan(2000);
    expect(staging.posed).toBe(true);
    const moved = [...staging.plan.moves].filter(([, { open }]) => open.some(Boolean));
    if (staging.plan.layers.some((layer, i) => layer.open && staging.plan.turns[i])) expect(moved.length).toBeGreaterThan(0);
    for (const [piece, move] of moved) expect(stands(staging).get(piece)?.d.map((v) => +v.toFixed(6) + 0)).toEqual(move.open.map((v) => +v.toFixed(6) + 0));
    // The picture makes room for them.
    const high = (points: readonly Vec3[]): number => Math.max(...points.map((at) => at[1]));
    expect(high(staging.hull())).toBeGreaterThanOrEqual(high(closed) - 1e-6);

    staging.explode(false);
    run(staging);
    expect(staging.posed).toBe(false);
    expect(staging.drawn()).toBe(model);
  });

  it('keeps the layers of a roof in their order', () => {
    const staging = stagingOf(ROOF, true);
    staging.follow(onBlock(ROOF, { insulation: 'sarking', cutaway: 0 }));
    staging.explode(true);
    const height = (id: string): number => {
      const at = LAYERS.toiture.findIndex((layer) => layer.id === id);
      return Math.min(...[...staging.plan.moves.values()].filter((move) => move.layer === at).map((move) => move.at[1] - move.half[1] + move.open[1]));
    };
    const heights = ['charpente', 'isolation', 'ecran', 'liteaux', 'couverture'].map(height);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
  });

  it('names a point for each layer of the project that is there, and for none of the house', () => {
    for (const [, p] of SCENES) {
      const model = buildModel(p, 'studio', true);
      const layers = LAYERS[p.preset];
      const staging = new Staging(layers, true);
      staging.follow(model);
      staging.explode(true);
      const anchors = anchorsOf(staging.plan, staging.moment, 30);
      const there = new Set(pieces(staging.drawn() as SceneModel).map((piece) => layers[layerOf(layers, piece)]).filter((layer) => layer && (!layer.site || layer.known)));
      expect(anchors.map(({ id }) => id).sort()).toEqual([...new Set([...there].map((layer) => layer?.id))].sort());
      for (const { at } of anchors) expect(at.every(Number.isFinite)).toBe(true);
    }
  });
});

describe('ends of the layers that the eye reaches', () => {
  /** Where the default view looks from, far enough to see all of the model. */
  const eyeOf = (model: SceneModel): Vec3 => {
    const { azimuth = 30, polar = 60 } = model.view ?? {};
    const { min, max } = model.focus;
    const [a, b] = [(azimuth * Math.PI) / 180, (polar * Math.PI) / 180];
    const far = 2.2 * Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) + 4;
    const middle = min.map((v, i) => (v + (max[i] as number)) / 2) as unknown as Vec3;
    return [middle[0] + far * Math.sin(b) * Math.sin(a), middle[1] + far * Math.cos(b), middle[2] + far * Math.sin(b) * Math.cos(a)];
  };
  it('keep a label off what another piece hides, whenever there is a choice', () => {
    let moved = 0;
    for (const [, p] of SCENES) {
      const model = buildModel(p, 'studio', true);
      const staging = new Staging(LAYERS[p.preset], true);
      staging.follow(model);
      staging.explode(true);
      const eye = eyeOf(model);
      const azimuth = model.view?.azimuth ?? 30;
      for (const side of [1, -1] as const) {
        const blind = anchorsOf(staging.plan, staging.moment, azimuth, side);
        const seen = anchorsOf(staging.plan, staging.moment, azimuth, side, eye);
        expect(seen.map(({ id }) => id)).toEqual(blind.map(({ id }) => id));
        seen.forEach(({ at, hidden, id }, i) => {
          const layer = staging.plan.layers.findIndex((l) => l.id === id);
          if (!hidden) expect(hiddenFrom(staging.plan, staging.moment, eye, at, layer), `${p.preset} ${id}`).toBe(false);
          else expect(at).toEqual(blind[i]?.at);
          if (at !== blind[i]?.at && !hidden && at.some((v, k) => v !== blind[i]?.at[k])) moved++;
        });
      }
    }
    expect(moved).toBeGreaterThan(5);
  });
  it('see through glass, not through walls', () => {
    const wall = { shape: 'box', mat: 'wall', p: [0, 1, 0], s: [2, 2, 0.2] } as const;
    const pane = { shape: 'box', mat: 'glass', p: [5, 1, 0], s: [2, 2, 0.02] } as const;
    const plan = {
      layers: [{ id: 'a', of: /a/, come: 'stay' }, { id: 'b', of: /b/, come: 'stay' }],
      moves: new Map([wall, pane].map((piece) => [piece, { layer: 0, open: [0, 0, 0] }])),
      turns: [null, null],
      clear: new Set(['glass']),
    } as unknown as Parameters<typeof hiddenFrom>[0];
    const moment = { open: [1, 1] } as unknown as Parameters<typeof hiddenFrom>[1];
    expect(hiddenFrom(plan, moment, [0, 1, 5], [0, 1, -3], 1)).toBe(true);
    expect(hiddenFrom(plan, moment, [0, 1, 5], [0, 1, -3], 0)).toBe(false);
    expect(hiddenFrom(plan, moment, [5, 1, 5], [5, 1, -3], 1)).toBe(false);
    expect(hiddenFrom(plan, moment, [0, 1, 5], [0, 1, 3], 1)).toBe(false);
  });
});

describe('changes of a model on screen', () => {
  const layer = (id: string): number => LAYERS.pergola.findIndex((l) => l.id === id);

  it('bring in what an option adds, and take out what it removes', () => {
    const staging = stagingOf(PERGOLA);
    const bare = onBlock(PERGOLA);
    staging.follow(bare);
    const full = onBlock(PERGOLA, { sides: { left: 'zip-screen' }, led: true });
    staging.follow(full);
    expect(staging.posed).toBe(true);
    expect(staging.moment.fresh[layer('store')]).toBe(0);
    expect(staging.moment.fresh[layer('eclairage')]).toBe(0);
    expect(staging.moment.fresh[layer('lames')]).toBe(1);
    run(staging);
    expect(staging.posed).toBe(false);

    staging.follow(onBlock(PERGOLA));
    // The screen is still drawn while it goes away.
    expect(staging.drawn()?.parts.some((part) => part.mat === 'zip')).toBe(true);
    run(staging);
    expect(staging.drawn()?.parts.some((part) => part.mat === 'zip')).toBe(false);
  });

  it('run a new colour over the pieces it changes, and nothing over a new size', () => {
    const staging = stagingOf(PERGOLA);
    staging.follow(onBlock(PERGOLA));
    staging.follow(onBlock(PERGOLA, { color: '#f2f0ea' }));
    expect(staging.moment.wave[layer('poteaux')]).toBe(0);
    expect(staging.tints.has('structure')).toBe(true);
    run(staging);
    staging.follow(onBlock(PERGOLA, { color: '#f2f0ea', width: 5 }), 'moving');
    staging.follow(onBlock(PERGOLA, { color: '#f2f0ea', width: 6 }), 'moved');
    expect(staging.posed).toBe(false);
  });

  it('dim the other layers, and give them back their colours', () => {
    const staging = stagingOf(PERGOLA);
    staging.follow(onBlock(PERGOLA));
    staging.highlight(['lames']);
    run(staging);
    expect(staging.moment.pale[layer('lames')]).toBe(0);
    expect(staging.moment.pale[layer('cadre')]).toBe(1);
    staging.highlight(null);
    run(staging);
    expect(staging.posed).toBe(false);
  });

  it('are made at once for who asks for less movement', () => {
    const staging = stagingOf(PERGOLA, true);
    staging.follow(onBlock(PERGOLA));
    staging.play();
    expect(staging.posed).toBe(false);
    staging.follow(onBlock(PERGOLA, { led: true, color: '#ffffff' }));
    expect(staging.posed).toBe(false);
    staging.explode(true);
    expect(staging.moment.open[layer('lames')]).toBe(1);
    expect(staging.tick(0)).toBe(false);
  });
});

describe('picture to keep', () => {
  it('is that of the finished and closed model, and nothing is lost after it', () => {
    const staging = stagingOf(ROOF);
    const model = onBlock(ROOF);
    staging.follow(model);
    staging.explode(true);
    staging.tick(0);
    staging.tick(300);
    staging.highlight(['couverture']);
    const before = JSON.stringify(staging.moment);
    const cast = staging.cast;
    staging.finished(() => {
      expect(staging.posed).toBe(false);
      expect(staging.drawn()).toBe(model);
    });
    expect(staging.isOpen).toBe(true);
    expect(staging.cast).toBe(cast);
    expect(JSON.stringify(staging.moment)).toBe(before);
  });
});
