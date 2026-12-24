/**
 * A pool on the ground of the client. Its water is an opaque sheet on which the basin is painted as the
 * scene shows it from above: its depth, its steps, the light of the sun on its floor. Where the viewer
 * can hide the ground, the sheet lies at its level, between the walls. The others draw everything over
 * the picture of the camera, and walls under the lawn would show through it: there, the sheet lies on
 * the ground, and the coping gives the relief.
 */
import type { Basin, Pt } from '../layout/pool';
import { basinLayout, depthAt } from '../layout/pool';
import { poolLights } from '../layout/pool-detail';
import { rotate } from '../layout/site';
import { GROUND_DROP } from '../model/common';
import type { Part, PolyPart, SceneModel } from '../model/parts';
import type { ResolvedPool } from '../params';
import type { Drawing } from './bake';
import { behindScreen, canvas2d, linear, onScreen, toSrgb } from './paint';

/** The coping stands at least this high on the lawn: its inner edge gives the only real relief of the water. */
const COPING_TOP = 0.05;
/** The sheet of water, above the ground. */
const WATER_TOP = 0.012;

/** The basin, and what hangs on its walls or lies on its floor. */
const BASIN = /^(pool-wall|pool-floor|pool-line|water-deep|skimmer|pool-light|robot|robot-trim)$/;
/** Parts that float: they follow the water line. */
const AFLOAT = /^(cover-slat|cover-slat-2|cover-grating)$/;

const topOf = (piece: Part | PolyPart): number => ('shape' in piece ? piece.p[1] + piece.s[1] / 2 : piece.p[1]);

/** Height of the water in the scene. */
const lineOf = (basin: Basin): number => basin.levels.water - GROUND_DROP;

/** Opaque: neither the grass of the client nor the floor of the basin shows through. */
function filled({ materials, ...model }: SceneModel): SceneModel {
  const { water } = materials;
  return { ...model, materials: water ? { ...materials, water: { kind: 'solid', color: water.color, roughness: 0.06, grain: 'ripple', receiveShadow: true } } : materials };
}

export interface FlatPool {
  model: SceneModel;
  /** Height of the scene that becomes the ground. */
  floor: number;
  drawings: Record<string, Drawing>;
}

/** The pool without its basin, or null when there is nothing under the ground (a freestanding spa). */
export function flatPool(p: ResolvedPool, model: SceneModel, textureSize: number): FlatPool | null {
  const basin = basinLayout(p);
  if (!basin) return null;
  const floor = -GROUND_DROP - Math.max(0, COPING_TOP - basin.levels.coping);
  const rise = floor + WATER_TOP - lineOf(basin);
  const lifted = <T extends Part | PolyPart>(piece: T): T => ({ ...piece, p: [piece.p[0], piece.p[1] + rise, piece.p[2]] });
  const parts = model.parts
    // The roller of the cover lies in its bay, out of sight.
    .filter(({ mat, shape }) => !BASIN.test(mat) && !(AFLOAT.test(mat) && shape !== 'box'))
    .map((part) => (AFLOAT.test(part.mat) ? lifted(part) : part));
  const polys = model.polys.filter(({ mat }) => !BASIN.test(mat)).map((poly) => (poly.mat === 'water' ? lifted(poly) : poly));
  return { model: filled({ ...model, parts, polys }), floor, drawings: paintWater(p, basin, model, textureSize) };
}

export interface DugPool {
  model: SceneModel;
  /** Opening in the lawn, under the middle of the coping: the ground around it hides the basin. */
  opening: Pt[];
  drawings: Record<string, Drawing>;
}

/** The pool in the ground, for the viewers that can hide the ground. Null when nothing goes under it. */
export function dugPool(p: ResolvedPool, model: SceneModel, textureSize: number): DugPool | null {
  const basin = basinLayout(p);
  if (!basin) return null;
  const line = lineOf(basin);
  const seen = (piece: Part | PolyPart): boolean => !BASIN.test(piece.mat) || topOf(piece) > line;
  return {
    model: filled({ ...model, parts: model.parts.filter(seen), polys: model.polys.filter(seen) }),
    opening: basin.middle,
    drawings: paintWater(p, basin, model, textureSize),
  };
}

/* ------------------------------------------------------------- painting */

/** What lies in the water, from the lowest to the highest: steps, benches, robot. The floor is apart, it slopes. */
export function sunk({ parts, polys }: SceneModel, line: number): Array<{ mat: string; outline: readonly Pt[]; top: number }> {
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const;
  return [
    ...parts
      .filter(({ mat, shape }) => BASIN.test(mat) && mat !== 'pool-floor' && shape === 'box')
      .map((part) => {
        const outline = corners.map(([i, j]): Pt => {
          const [x, , z] = rotate(part.r ?? [0, 0, 0], i * part.s[0], 0, j * part.s[2]);
          return [part.p[0] + x, part.p[2] + z];
        });
        return { mat: part.mat, outline, top: topOf(part) };
      }),
    ...polys.filter(({ mat, holes }) => mat === 'pool-wall' && !holes).map((poly) => ({ mat: poly.mat, outline: poly.outline, top: topOf(poly) })),
  ]
    .filter(({ top }) => top < line)
    .sort((a, b) => a.top - b.top);
}

/**
 * Light that the waves gather on the floor, 0 to 1.2: the net of `WATER` in three/shading.ts, compared
 * with it by a test, with the clock stopped.
 */
export function lightNet(x: number, z: number): number {
  const u = x * 2.7 + 1.5 * Math.sin(z * 1.7) + 0.6 * Math.sin(z * 3.1);
  const v = z * 2.7 + 1.5 * Math.sin(x * 1.3 + 1) + 0.6 * Math.sin(x * 3.1);
  let i = u;
  let j = v;
  let net = 1;
  for (let n = 1; n < 5; n++) {
    const next = u + Math.cos(7 - i) + Math.sin(7 + j);
    j = v + Math.sin(7 - j) + Math.cos(7 + i);
    i = next;
    const a = Math.sin(i + 7);
    const b = Math.cos(j + 7);
    net += (0.8 * Math.abs(a * b)) / (Math.sqrt(a * a + b * b) + 1e-3);
  }
  return Math.abs(1.17 - (net * 0.25) ** 1.4) ** 7;
}

/** Light on the water of the scene and on what lies in it, and the gleam of the latter: measured on four liners, to one level out of 255. */
const LIGHT = 1.3;
const GLEAM = 0.06;

/** What the screen of the scene shows of a matter that lies in the water. */
export const sunkColour = (color: string): number[] => onScreen(linear(color).map((v) => LIGHT * v + GLEAM));

/**
 * What it shows of the water, `depth` metres deep: its colour by strength of the light net, and the part
 * of the picture it takes, the rest being what lies in it.
 */
export function waterColour(water: string, deep: string, depth: number): { shown: (net: number) => number[]; cover: number } {
  const clear = Math.exp(-0.5 * depth);
  const cover = 0.9 - 0.72 * clear;
  const end = linear(deep);
  const tint = linear(water).map((v, c) => v + ((end[c] ?? v) - v) * Math.min(1, 0.4 * depth));
  return {
    shown: (net) => onScreen(tint.map((v) => LIGHT * (v + (net * 0.3 * clear) / cover))),
    // Both faces of the sheet are drawn, one over the other.
    cover: 1 - (1 - cover) ** 2,
  };
}

/** The basin seen from above through its water, with the arithmetic of `WATER` in three/shading.ts. */
function paintWater(p: ResolvedPool, b: Basin, model: SceneModel, textureSize: number): Record<string, Drawing> {
  const [x0, x1, z0, z1] = [b.cx - b.hx, b.cx + b.hx, b.cz - b.hz, b.cz + b.hz];
  const scale = textureSize / Math.max(x1 - x0, z1 - z0);
  const [width, height] = [Math.round((x1 - x0) * scale), Math.round((z1 - z0) * scale)];
  const bed = canvas2d(width, height);
  const sunny = canvas2d(width, height);
  const half = canvas2d(width / 2, height / 2);
  if (!bed || !sunny || !half) return {};
  const { canvas, ctx } = bed;
  const colour = (id: string): string => model.materials[id]?.color ?? '#3a9cc0';
  const lit = (id: string): string => `rgb(${sunkColour(colour(id)).map((v) => Math.round(255 * v)).join()})`;
  const [px, pz] = [(x: number): number => (x - x0) * scale, (z: number): number => (z - z0) * scale];
  const trace = (outline: readonly Pt[]): void => {
    ctx.beginPath();
    for (const [x, z] of outline) ctx.lineTo(px(x), pz(z));
    ctx.closePath();
  };

  /* Floor, and a soft shade at the foot of the walls. Strokes over strokes: Safari has no blur for a canvas. */
  ctx.fillStyle = lit('pool-floor');
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(0,30,45,.045)';
  trace(b.water);
  for (let w = 0.62; w > 0.04; w -= 0.07) {
    ctx.lineWidth = w * scale;
    ctx.stroke();
  }

  /* What lies on it. */
  for (const { mat, outline } of sunk(model, lineOf(b))) {
    ctx.fillStyle = lit(mat);
    trace(outline);
    ctx.fill();
  }

  /* Lamps of the back wall. */
  for (const [x, z] of poolLights(p, b)) {
    const r = 1.5 * scale;
    const glow = ctx.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), r);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.12, 'rgba(233,251,255,.75)');
    glow.addColorStop(1, 'rgba(233,251,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px(x) - r, pz(z) - r, 2 * r, 2 * r);
  }

  /* Light of the sun, computed at half the size: the eye sees no difference. */
  const web = half.ctx.createImageData(half.canvas.width, half.canvas.height);
  for (let i = 0; i < web.data.length / 4; i++) {
    const light = (255 * lightNet(x0 + (((i % web.width) + 0.5) * 2) / scale, z0 + ((Math.floor(i / web.width) + 0.5) * 2) / scale)) / 1.2;
    web.data.set([light, light, light, 255], i * 4);
  }
  half.ctx.putImageData(web, 0, 0);
  sunny.ctx.drawImage(half.canvas, 0, 0, width, height);

  /* The water over it: the longer the way through it, the more it is tinted. The floor slopes along x: a few depths are enough. */
  const depths = Array.from({ length: 33 }, (_, i) => {
    const { shown, cover } = waterColour(colour('water'), colour('water-deep'), depthAt(b, x0 + ((x1 - x0) * i) / 32));
    return { shown: Array.from({ length: 256 }, (__, sun) => shown((sun / 255) * 1.2)), cover };
  });
  const pixels = ctx.getImageData(0, 0, width, height);
  const { data } = pixels;
  const { data: sun } = sunny.ctx.getImageData(0, 0, width, height);
  // The colour that shows the same thing once it is lit as the coping is.
  const painted = Uint8ClampedArray.from({ length: 4096 }, (_, v) => 255 * toSrgb(v / 4095 / LIGHT));
  const pixel = new Float32Array(3);
  for (let i = 0; i < width; i++) {
    const { shown, cover } = depths[Math.round((32 * (i + 0.5)) / width)] ?? { shown: [], cover: 1 };
    for (let at = i * 4; at < data.length; at += width * 4) {
      const above = shown[sun[at] ?? 0];
      if (!above) continue;
      for (let c = 0; c < 3; c++) pixel[c] = cover * (above[c] ?? 0) + ((1 - cover) * (data[at + c] ?? 0)) / 255;
      behindScreen(pixel);
      for (let c = 0; c < 3; c++) data[at + c] = painted[Math.min(4095, Math.round(4095 * (pixel[c] ?? 0)))] ?? 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);

  return { water: { map: canvas, normalMap: paintRipples(width, height, scale), x0, x1, z0, z1 } };
}

/** Gentle swell over the whole sheet, as a normal map: the sky moves in it when one walks around. One tile that repeats would draw stripes. */
function paintRipples(width: number, height: number, scale: number): HTMLCanvasElement | null {
  // Its shortest wave is 17 cm long: a quarter of the size is enough.
  const target = canvas2d(width / 4, height / 4);
  if (!target) return null;
  const { canvas, ctx } = target;
  const image = ctx.createImageData(canvas.width, canvas.height);
  const metre = scale / 4;
  // Directions, wavelengths (m) and slopes of a light breeze.
  const waves = [[0.9, 0.44, 1.25, 0.05], [-0.5, 0.87, 0.8, 0.045], [0.2, -0.98, 0.42, 0.03], [-0.97, -0.24, 0.27, 0.022], [0.7, -0.71, 0.17, 0.014]] as const;
  for (let j = 0; j < canvas.height; j++) {
    for (let i = 0; i < canvas.width; i++) {
      let nx = 0;
      let ny = 0;
      for (const [dx, dz, length, amount] of waves) {
        const w = amount * Math.cos(((2 * Math.PI) / length) * ((i * dx + j * dz) / metre) + length * 40);
        nx += w * dx;
        ny += w * dz;
      }
      const n = Math.hypot(nx, ny, 1);
      image.data.set([Math.round((nx / n / 2 + 0.5) * 255), Math.round((ny / n / 2 + 0.5) * 255), Math.round((1 / n / 2 + 0.5) * 255), 255], (j * canvas.width + i) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
