import { describe, expect, it } from 'vitest';
import { buildModel } from '../src/model/index';
import type { Vec3 } from '../src/model/parts';
import { resolveParams } from '../src/params';
import { ZONES, buildEstate } from '../src/showcase/estate';
import { firstOn, reach } from '../src/showcase/pick';
import type { Stop } from '../src/showcase/story';
import { builtAt, layersOf, pointAt, sightOf, storyAside } from '../src/showcase/story';
import { LAYERS } from '../src/staging/layers';
import { Staging } from '../src/staging/staging';
import { boxOf, planOf, standOf } from '../src/staging/works';

const STORY: Stop[] = [
  {},
  { builds: ['murs', 'toiture', 'menuiseries'], look: ['toiture'] },
  { builds: ['photovoltaique', 'climatisation', 'pompe-a-chaleur'], look: ['photovoltaique', 'climatisation'], azimuth: 40 },
  { builds: ['extension', 'veranda', 'piscine-spa', 'terrasse', 'pergola', 'carport', 'cloture-portail', 'jardin'] },
  { builds: ['cuisine', 'salle-de-bain', 'interieur'], look: ['cuisine', 'salle-de-bain'], roofless: true },
  { builds: ['agence-immobiliere'], dusk: 1 },
];

const model = buildEstate();
model.aside = () => storyAside(model);
const layers = layersOf(STORY);
const staging = new Staging(layers, false, true);
staging.follow(model);
const drawn = staging.drawn() ?? model;
const pieces = [...drawn.parts, ...drawn.polys];

/** Biggest side of a piece at a moment of the works, as a share of its own. */
const sizeOf = (piece: (typeof pieces)[number]): number => {
  const move = staging.plan.moves.get(piece);
  if (!move) throw new Error(`no move for ${piece.tag} ${piece.mat}`);
  return Math.max(...standOf(move, staging.moment, { d: [0, 0, 0], s: [1, 1, 1] }).s);
};

describe('story of the property', () => {
  it('gives every piece a layer of its own domain', () => {
    const lost = pieces.filter((piece) => !layers.some(({ of }) => (typeof of === 'function' ? of(piece.tag ?? piece.mat, piece) : of.test(piece.mat))));
    expect([...new Set(lost.map(({ tag, mat }) => `${tag} ${mat}`))]).toEqual([]);
    const tags = new Set(layers.map(({ id }) => id));
    expect(Object.keys(ZONES).filter((id) => !tags.has(id))).toEqual([]);
  });

  it('starts from the bare land and ends with everything', () => {
    staging.setProgress(0);
    expect([...new Set(pieces.filter((piece) => sizeOf(piece) > 0.01).map(({ tag }) => tag))].sort()).toEqual(['fouille', 'sol']);
    staging.setProgress(1);
    expect(pieces.filter((piece) => Math.abs(sizeOf(piece) - 1) > 1e-6 && piece.tag !== 'fouille')).toEqual([]);
    // What was taken out of the hole has left.
    expect(Math.max(...pieces.filter(({ tag }) => tag === 'fouille').map(sizeOf))).toBeLessThan(0.01);
  });

  it('builds each domain on the way to its stop', () => {
    const last = STORY.length - 1;
    STORY.forEach(({ builds = [] }, stop) => {
      for (const id of builds) {
        const at = (t: number): number => builtAt(layers, t / last).get(id) ?? -1;
        expect([at(stop - 1), at(stop)], id).toEqual([0, 1]);
      }
    });
  });

  it('goes from a stop to the next one', () => {
    expect(pointAt(STORY, -1)).toMatchObject({ from: 0, way: 0, works: 0, lid: 0, dusk: 0 });
    expect(pointAt(STORY, 9)).toMatchObject({ to: 5, way: 1, works: 1, lid: 0, dusk: 1 });
    expect(pointAt(STORY, 4)).toMatchObject({ from: 4, way: 0, lid: 1 });
    const ways = Array.from({ length: 51 }, (_, i) => pointAt(STORY, i / 10));
    for (const { way, lid, dusk } of ways) expect([way, lid, dusk].every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(pointAt([{}], 3)).toMatchObject({ from: 0, to: 0, works: 1 });
  });

  it('may start from the finished property', () => {
    const whole: Stop[] = [{ built: true }, ...STORY];
    expect([0, 1, 6].map((at) => pointAt(whole, at).works)).toEqual([1, 0, 1]);
    const known = layersOf(whole).map(({ id, turn }) => [id, turn]);
    expect(known).toEqual(layers.map(({ id, turn }) => [id, turn]));
  });

  it('looks at the domains of a stop', () => {
    const { azimuth, polar } = ZONES.photovoltaique as (typeof ZONES)[string];
    expect(sightOf({ look: ['photovoltaique'] }, model)).toMatchObject({ azimuth, polar });
    expect(sightOf({ look: ['photovoltaique', 'climatisation'], azimuth: 40 }, model).points).toHaveLength(16);
    expect(sightOf({}, model).points).toBe(model.frame);
  });

  it('draws the same roof row by row', () => {
    const { works, instead } = storyAside(model);
    for (const sheet of [...instead]) {
      if (!('outline' in sheet)) throw new Error('not a sheet');
      const rows = works.polys.filter(({ key, p }) => key.startsWith(`${sheet.key}:`) && p.join() === sheet.p.join());
      const area = (outline: ReadonlyArray<readonly [number, number]>): number => Math.abs(outline.reduce((sum, [x, y], i) => { const [u, v] = outline[(i + 1) % outline.length] as readonly [number, number]; return sum + x * v - u * y; }, 0)) / 2;
      expect(rows.reduce((sum, { outline }) => sum + area(outline), 0)).toBeCloseTo(area(sheet.outline), 6);
      for (const { p, r, thickness } of rows) expect([p, r, thickness]).toEqual([sheet.p, sheet.r, sheet.thickness]);
    }
  });
});

describe('line of sight', () => {
  const down: Vec3 = [0, -1, 0];
  it('meets the piece that is in front', () => {
    const over = (id: string): Vec3 => { const { min, max } = ZONES[id] as (typeof ZONES)[string]; return [(min[0] + max[0]) / 2 + 0.4, 30, (min[2] + max[2]) / 2 + 0.3]; };
    for (const id of ['pergola', 'carport', 'veranda', 'extension', 'photovoltaique']) expect(firstOn(model, over(id), down)?.tag, id).toBe(id);
    expect(firstOn(model, over('cuisine'), down)?.tag).toBe('toiture');
    expect(firstOn(model, over('cuisine'), down, ({ tag }) => tag !== 'toiture')?.tag).toMatch(/cuisine|sol/);
    expect(firstOn(model, [40, 30, 0], down)).toBeNull();
  });

  it('knows where a turned piece is', () => {
    const tile = { shape: 'box', mat: 'a', p: [0, 0, 0], s: [2, 0.1, 2], r: [Math.PI / 4, 0, 0] } as const;
    const straight = reach(tile, [0, 5, 0], down);
    expect(straight).toBeCloseTo(5 - 0.05 * Math.SQRT2, 6);
    expect(reach(tile, [1.2, 5, 0], down)).toBeNull();
  });
});

describe('edge of a layer', () => {
  const boxAt = (width: number): { min: Vec3; max: Vec3 } => {
    const params = resolveParams({ family: 'frame', preset: 'pergola', width, depth: 3.5, height: 2.4, mount: 'freestanding' });
    const box = boxOf(planOf(buildModel(params, 'studio', true), LAYERS.pergola), ['cadre', 'poteaux']);
    if (!box) throw new Error('no box');
    return box;
  };
  it('moves with the size of the model', () => {
    const [a, b] = [boxAt(4), boxAt(5)];
    expect(b.max[0] - b.min[0] - (a.max[0] - a.min[0])).toBeCloseTo(1, 2);
    expect(boxOf(planOf(model, layers), ['rien'])).toBeNull();
  });
});
