/**
 * Tools to put a whole property together out of the models of the trades: the pieces that are wanted are
 * taken from a model without the decor of its own page, under the names of materials of the property, then
 * turned and moved to their place, and told which domain they belong to. Pure.
 */
import type { Part, PolyPart, SceneModel, Vec3 } from '../model/parts';
import { box, placeParts } from '../model/parts';

export interface Kit {
  parts: Part[];
  polys: PolyPart[];
}

/** Material of a model → material of the property. What is not named stays behind. */
export type Names = Readonly<Record<string, string>>;

export const kit = (parts: Part[], polys: PolyPart[] = []): Kit => ({ parts, polys });

export const together = (...kits: readonly Kit[]): Kit => kit(kits.flatMap((k) => k.parts), kits.flatMap((k) => k.polys));

/** Pieces of `model` that have a name here; `keep` has a closer look at them. */
export function take(model: Pick<SceneModel, 'parts' | 'polys'>, names: Names, keep: (piece: Part | PolyPart) => boolean = () => true): Kit {
  const named = <T extends Part | PolyPart>(pieces: readonly T[]): T[] =>
    pieces.flatMap((piece) => {
      const mat = names[piece.mat];
      return mat !== undefined && keep(piece) ? [{ ...piece, mat }] : [];
    });
  return kit(named(model.parts), named(model.polys));
}

/** Turned by `yaw` (radians) about the origin, then moved to `at`. */
export function place({ parts, polys }: Kit, at: Vec3, yaw = 0): Kit {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return kit(
    yaw === 0 ? parts.map((part) => ({ ...part, p: [part.p[0] + at[0], part.p[1] + at[1], part.p[2] + at[2]] })) : placeParts(parts, at, yaw),
    polys.map((poly) => {
      const [x, y, z] = poly.p;
      const r = poly.r ?? [0, 0, 0];
      return { ...poly, p: [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c], r: [r[0], r[1] + yaw, r[2]] };
    }),
  );
}

export const tagged = (tag: string, { parts, polys }: Kit): Kit => kit(parts.map((part) => ({ ...part, tag })), polys.map((poly) => ({ ...poly, tag })));

/** What lies below `top` brought closer to it: a basin in a block of land that is not as deep as the ground. */
export function shallower({ parts, polys }: Kit, top: number, share: number): Kit {
  const y = (v: number): number => (v < top ? top - (top - v) * share : v);
  return kit(
    parts.map((part) => {
      const [low, high] = [part.p[1] - part.s[1] / 2, part.p[1] + part.s[1] / 2];
      if (low >= top || part.r) return { ...part, p: [part.p[0], y(part.p[1]), part.p[2]] };
      return { ...part, p: [part.p[0], (y(low) + y(high)) / 2, part.p[2]], s: [part.s[0], y(high) - y(low), part.s[2]] };
    }),
    // Outlines laid flat, their thickness going down.
    polys.map((poly) => {
      const thickness = y(poly.p[1]) - y(poly.p[1] - poly.thickness);
      return { ...poly, key: `${poly.key}/${share}`, thickness, p: [poly.p[0], y(poly.p[1]), poly.p[2]] };
    }),
  );
}

/** Horizontal slab: its outline on the plan (x, z), and `thickness` down from `top`. */
export const slab = (key: string, mat: string, outline: PolyPart['outline'], top: number, thickness: number, holes?: PolyPart['holes']): PolyPart => ({
  key: `estate-${key}`,
  mat,
  outline,
  ...(holes ? { holes } : {}),
  thickness,
  p: [0, top, 0],
  r: [Math.PI / 2, 0, 0],
});

/** Material, middle of the foot (x, y, z), size, tilt: pieces of furniture, and all that is made of a few boxes. */
export type Row = readonly [mat: string, x: number, y: number, z: number, w: number, h: number, d: number, tilt?: number];

export const lay = (rows: readonly Row[], at: Vec3 = [0, 0, 0], yaw = 0): Part[] =>
  placeParts(rows.map(([mat, x, y, z, w, h, d, tilt]) => box(mat, [x, y + h / 2, z], [w, h, d], tilt ? [tilt, 0, 0] : undefined)), at, yaw);

/** The same rows on both sides of the middle, `side` being -1 then 1. */
export const both = (rows: (side: number) => readonly Row[]): Row[] => [-1, 1].flatMap(rows);
