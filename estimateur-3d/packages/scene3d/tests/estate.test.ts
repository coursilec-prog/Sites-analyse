import { describe, expect, it } from 'vitest';
import { cornersOf, groundLevel, printOf, printOfPoly } from '../src/layout/site';
import type { Print } from '../src/layout/site';
import type { Part, Vec3 } from '../src/model/parts';
import { ZONES, buildEstate } from '../src/showcase/estate';

/** What the site prices, then what is there for the rest of the property. */
const DOMAINS = [
  'toiture', 'photovoltaique', 'pergola', 'veranda', 'carport', 'cloture-portail', 'terrasse', 'piscine-spa', 'pompe-a-chaleur',
  'climatisation', 'extension', 'menuiseries', 'cuisine', 'salle-de-bain', 'agence-immobiliere',
];
const REST = ['murs', 'sol', 'jardin', 'interieur'];
/** Domains with pieces in several places: their zone shows the best of them. */
const SPREAD = ['cloture-portail', 'menuiseries', 'climatisation'];

const model = buildEstate();
const { parts, polys, land, bounds, materials, frame = [] } = model;
const pieces = [...parts, ...polys];
const print = (piece: (typeof pieces)[number]): Print => ('outline' in piece ? printOfPoly(piece) : printOf(piece));

/** Boxes square to the property, and what they fill. */
const square = ({ shape, r }: Part): boolean => shape === 'box' && (!r || (Math.abs(r[0]) < 1e-4 && Math.abs(r[2]) < 1e-4 && Math.abs(Math.sin(2 * r[1])) < 1e-3));
const boxes = parts.filter(square).map((part) => ({ part, at: printOf(part) }));
const AXES = [['x0', 'x1'], ['y0', 'y1'], ['z0', 'z1']] as const;
/** How much two boxes share along each axis. */
const shared = (a: Print, b: Print): number[] => AXES.map(([lo, hi]) => Math.min(a[hi], b[hi]) - Math.max(a[lo], b[lo]));

describe('property of the showcase', () => {
  it('gives every piece to a domain or to the rest of the property', () => {
    expect([...new Set(pieces.map(({ tag }) => tag))].sort()).toEqual([...DOMAINS, ...REST].sort());
  });

  it('knows its materials, and needs all of them', () => {
    expect([...new Set(pieces.map(({ mat }) => mat))].sort()).toEqual(Object.keys(materials).sort());
  });

  it('stays light', () => {
    expect(parts.length).toBeLessThanOrEqual(2000);
    expect(polys.length).toBeLessThanOrEqual(60);
    expect(Object.keys(materials).length).toBeLessThanOrEqual(45);
    // One geometry for each key: two outlines never share one.
    const outlines = new Map<string, string>();
    for (const { key, outline, holes, thickness } of polys) {
      const drawn = JSON.stringify([outline, holes, thickness]);
      expect(outlines.get(key) ?? drawn, key).toBe(drawn);
      outlines.set(key, drawn);
    }
  });

  it('is made of real sizes', () => {
    for (const { mat, p, s, r } of parts) {
      expect([...p, ...s, ...(r ?? [])].every(Number.isFinite), mat).toBe(true);
      expect(Math.min(...s), `${mat} ${s.join()}`).toBeGreaterThan(0);
    }
  });

  it('stands on its block of land, whole in the picture', () => {
    if (!land) throw new Error('no block');
    const { min, max, radius, depth } = land;
    expect([max[0] - min[0], max[1] - min[1]]).toEqual([26, 20]);
    const ground = groundLevel(model);
    expect(ground).toBe(model.ground.y);
    for (const piece of pieces) {
      const at = print(piece);
      const name = `${piece.tag} ${piece.mat} ${piece.p.join()}`;
      expect([at.x0 >= min[0], at.x1 <= max[0], at.z0 >= min[1], at.z1 <= max[1], at.y0 >= ground - depth], name).toEqual([true, true, true, true, true]);
      expect([at.x0 >= bounds.min[0], at.y1 <= bounds.max[1] + 1e-9, at.y0 >= bounds.min[1]], name).toEqual([true, true, true]);
      // Its corners are round.
      for (const [x, , z] of cornersOf(piece)) {
        const out = [Math.max(min[0] + radius - x, x - max[0] + radius, 0), Math.max(min[1] + radius - z, z - max[1] + radius, 0)] as const;
        if (out[0] > 0 && out[1] > 0) expect(Math.hypot(...out), name).toBeLessThanOrEqual(radius);
      }
    }
    const reach = (points: readonly Vec3[], axis: 0 | 1 | 2, far: 1 | -1): number => Math.max(...points.map((at) => far * at[axis]));
    const corners = parts.flatMap(cornersOf);
    for (const axis of [0, 1, 2] as const) for (const far of [1, -1] as const) expect(reach(corners, axis, far)).toBeLessThanOrEqual(reach(frame, axis, far) + 0.01);
  });

  it('has a zone around each domain, close to its pieces', () => {
    expect(Object.keys(ZONES).sort()).toEqual([...DOMAINS].sort());
    for (const [domain, { min, max, azimuth, polar }] of Object.entries(ZONES)) {
      // What is under the ground is not to be seen.
      const own = pieces.filter(({ tag }) => tag === domain).map(print).filter((at) => at.y1 > model.ground.y).map((at) => ({ ...at, y0: Math.max(at.y0, model.ground.y) }));
      const inside = own.filter((at) => AXES.every(([lo, hi], i) => at[lo] >= (min[i] as number) - 0.05 && at[hi] <= (max[i] as number) + 0.05));
      expect(inside.length, domain).toBeGreaterThan(3);
      if (!SPREAD.includes(domain)) expect(inside.length / own.length, domain).toBeGreaterThan(0.9);
      AXES.forEach(([lo, hi], i) => {
        expect(Math.min(...inside.map((at) => at[lo])) - (min[i] as number), `${domain} ${lo}`).toBeLessThan(0.5);
        expect((max[i] as number) - Math.max(...inside.map((at) => at[hi])), `${domain} ${hi}`).toBeLessThan(0.5);
      });
      expect([Math.abs(azimuth) <= 75, polar >= 30, polar <= 80], domain).toEqual([true, true, true]);
    }
  });

  it('keeps the domains apart', () => {
    const through: string[] = [];
    boxes.forEach(({ part: a, at }, i) => {
      for (const { part: b, at: other } of boxes.slice(i + 1)) {
        if (a.tag !== b.tag && Math.min(...shared(at, other)) > 0.02) through.push(`${a.tag} ${a.mat} ${a.p.join()} / ${b.tag} ${b.mat} ${b.p.join()}`);
      }
    });
    expect(through).toEqual([]);
  });

  it('has no face in the plane of another one', () => {
    const flicker: string[] = [];
    AXES.forEach((sides, axis) => {
      for (const side of sides) {
        // Nobody looks from under the ground.
        if (side === 'y0') continue;
        const sorted = [...boxes].sort((a, b) => a.at[side] - b.at[side]);
        sorted.forEach(({ part: a, at }, i) => {
          for (let j = i + 1; j < sorted.length; j++) {
            const { part: b, at: other } = sorted[j] as (typeof sorted)[number];
            if (other[side] - at[side] > 0.0008) break;
            const seen = Math.min(at.y1, other.y1) > model.ground.y;
            if (a.mat !== b.mat && seen && Math.min(...shared(at, other).filter((_, k) => k !== axis)) > 0.021) flicker.push(`${side} ${a.tag} ${a.mat} ${a.p.join()} / ${b.tag} ${b.mat} ${b.p.join()}`);
          }
        });
      }
    });
    expect(flicker).toEqual([]);
  });

  it('is a house to walk into, under a roof that lifts like a lid', () => {
    // The middle of the living room, of the bedroom and of the bathroom, and the way through each opening of the front.
    const free: Vec3[] = [[3, 1.5, -3], [-0.8, 1.5, -2.6], [-0.4, 1.5, -6.6], [-1, 1.7, -0.29], [3.2, 1.7, -0.29]];
    for (const [x, y, z] of free) {
      const there = boxes.filter(({ part, at }) => materials[part.mat]?.kind === 'solid' && part.mat !== 'structure' && x > at.x0 && x < at.x1 && y > at.y0 && y < at.y1 && z > at.z0 && z < at.z1);
      expect(there.map(({ part }) => part.mat), [x, y, z].join()).toEqual([]);
    }
    expect(polys.filter(({ tag }) => tag === 'murs').map(({ holes = [], outline }) => [holes.length, (outline.length - 4) / 4]).sort()).toEqual([[0, 0], [0, 1], [2, 0], [2, 2]]);
    for (const piece of pieces.filter(({ tag }) => tag === 'toiture' || tag === 'photovoltaique')) expect(print(piece).y0, piece.mat).toBeGreaterThan(2.4);
  });

  it('leaves the pool open to the sky', () => {
    const water = polys.filter(({ mat }) => mat === 'water').map(printOfPoly).find((at) => at.y1 < 0);
    const hole = polys.find(({ mat }) => mat === 'lawn')?.holes?.[0] ?? [];
    const [xs, zs] = [hole.map(([x]) => x), hole.map(([, z]) => z)];
    if (!water) throw new Error('no water');
    expect([Math.min(...xs) < water.x0, Math.max(...xs) > water.x1, Math.min(...zs) < water.z0, Math.max(...zs) > water.z1]).toEqual([true, true, true, true]);
  });

  it('is the same every time', () => {
    const again = buildEstate();
    expect(again).toEqual(model);
    expect(again.materials).not.toBe(model.materials);
  });
});
