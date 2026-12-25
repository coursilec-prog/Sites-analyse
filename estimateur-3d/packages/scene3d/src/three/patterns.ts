/** Matters of the « studio » look, drawn at runtime from fixed seeds: nothing is downloaded. */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Texture } from 'three';
import { random } from './random';

export type Pattern = 'clay-tile' | 'flat-tile' | 'slate' | 'shingle' | 'wood' | 'solar' | 'solar-black' | 'render' | 'stone' | 'paving' | 'pavers' | 'gravel' | 'gloss';

/** When a drawing is made: at once, or while the graphics card is busy with its programs. */
export type Later = (job: () => void) => void;
export const now: Later = (job) => job();

type Pen = CanvasRenderingContext2D;
type Dice = () => number;

export function canvas2d(width: number, height = width): { canvas: HTMLCanvasElement; ctx: Pen | null } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

/** Side of a square drawing, in its own units: its real size, in pixels, depends on the device. */
const SIDE = 512;

/** A square drawing repeated every `metres`. */
export function drawn(size: number, metres: number, seed: number, later: Later, draw: (ctx: Pen, next: Dice) => void): Texture {
  const { canvas, ctx } = canvas2d(size);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(1 / metres, 1 / metres);
  texture.anisotropy = size > 256 ? 8 : 4;
  texture.colorSpace = SRGBColorSpace;
  if (ctx) {
    later(() => {
      ctx.scale(size / SIDE, size / SIDE);
      draw(ctx, random(seed));
      texture.needsUpdate = true;
    });
  }
  return texture;
}

export function fill(ctx: Pen, color: string, x = 0, y = 0, width = SIDE, height = SIDE): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

/** Small square of random greys, to be stamped or stretched. */
function speckles(next: Dice, size: number): HTMLCanvasElement {
  const { canvas, ctx } = canvas2d(size);
  if (ctx) {
    const image = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      image.data.fill(next() * 256, i * 4, i * 4 + 3);
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }
  return canvas;
}

/** Soft clouds over a tile: a few random greys stretched to its size, without a seam. */
function clouds(ctx: Pen, next: Dice, cells: number, alpha: number): void {
  const cloud = ctx.createPattern(speckles(next, cells), 'repeat');
  if (!cloud) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(SIDE / cells, SIDE / cells);
  ctx.fillStyle = cloud;
  ctx.fillRect(0, 0, cells, cells);
  ctx.restore();
}

/** Fine grain stamped over a tile. */
function grain(ctx: Pen, next: Dice, alpha: number): void {
  const stamp = ctx.createPattern(speckles(next, 128), 'repeat');
  if (!stamp) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = stamp;
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.globalAlpha = 1;
}

/** Grey tone, warmer (above 0) or colder. */
const tint = (v: number, warm = 0): string => `rgb(${[v + warm, v, v - warm].map((c) => Math.max(0, Math.min(255, Math.round(c)))).join()})`;

/* ----------------------------------------------------------------- roofs */

/** Coverings laid in courses of the spacing of the models: courses and pieces per tile of `metres`. */
const ROOFS = {
  'clay-tile': { rows: 6, cols: 9, metres: 1.98, vary: 9, lap: 0.13 },
  'flat-tile': { rows: 6, cols: 7, metres: 1.98, vary: 9, lap: 0.1 },
  slate: { rows: 9, cols: 9, metres: 1.98, vary: 13, lap: 0.09 },
  shingle: { rows: 10, cols: 6, metres: 2, vary: 11, lap: 0.1 },
} as const;

/**
 * A covering is read course by course: a thin shade under each lap, the lit edge of the piece above,
 * and for curved tiles one wave that runs on from the ridge to the eaves. Tones hardly vary.
 */
function roof(kind: keyof typeof ROOFS): (ctx: Pen, next: Dice) => void {
  const { rows, cols, vary, lap } = ROOFS[kind];
  const curved = kind === 'clay-tile';
  const h = SIDE / rows;
  const w = SIDE / cols;
  return (ctx, next) => {
    for (let r = 0; r < rows; r++) {
      const shift = curved || r % 2 === 0 ? 0 : w / 2;
      for (let c = 0; c < cols; c++) {
        const tone = tint(236 + (next() - 0.5) * 2 * vary, (next() - 0.5) * vary);
        // The piece that crosses the right edge comes back on the left.
        for (const x of [c * w + shift, c * w + shift - SIDE]) {
          fill(ctx, tone, x, r * h, w + 1, h + 1);
          if (!curved) fill(ctx, 'rgba(0,0,0,.34)', x, r * h, 1.6, h);
        }
      }
    }
    if (curved) {
      const wave = ctx.createLinearGradient(0, 0, w, 0);
      for (const [at, tone] of [[0, '.38'], [0.12, '.28'], [0.34, '.04'], [0.5, '0'], [0.7, '.09'], [0.9, '.32'], [1, '.38']] as const) wave.addColorStop(at, `rgba(20,8,2,${tone})`);
      ctx.save();
      ctx.fillStyle = wave;
      for (let c = 0; c < cols; c++) {
        ctx.fillRect(0, 0, w, SIDE);
        ctx.translate(w, 0);
      }
      ctx.restore();
    }
    for (let r = 1; r <= rows; r++) fill(ctx, 'rgba(255,255,255,.2)', 0, r * h - 2.4, SIDE, 2.4);
    // From wide and faint to thin and dark: a shade with a soft edge, deeper in the hollows.
    for (const [depth, alpha] of [[1.7, 0.18], [1, 0.28], [0.45, 0.45]] as const) {
      ctx.fillStyle = `rgba(16,8,4,${alpha})`;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        ctx.moveTo(0, r * h);
        for (let k = 0; k <= cols * 8; k++) ctx.lineTo((k * w) / 8, r * h + h * lap * depth * (curved ? 0.75 + 0.6 * Math.cos((k / 4) * Math.PI) : 1));
        ctx.lineTo(SIDE, r * h);
      }
      ctx.fill();
    }
  };
}

/* ---------------------------------------------------------------- matters */

/** Wood grain running along the texture's length: long veins, a few knots. */
function wood(ctx: Pen, next: Dice): void {
  fill(ctx, '#ececec');
  const knots = Array.from({ length: 5 }, () => ({ x: next() * SIDE, y: next() * SIDE, r: 5 + next() * 7 }));
  for (let i = 0; i < 200; i++) {
    const y = next() * SIDE;
    const wave = 2 + next() * 6;
    const phase = next() * 6;
    ctx.strokeStyle = next() < 0.62 ? `rgba(78,56,38,${0.05 + next() * 0.15})` : `rgba(255,255,255,${0.05 + next() * 0.16})`;
    ctx.lineWidth = 0.8 + next() * 2.6;
    ctx.beginPath();
    for (let x = 0; x <= SIDE; x += 16) {
      let at = y + Math.sin((x / SIDE) * Math.PI * 2 + phase) * wave;
      // The veins part around the knots.
      for (const k of knots) at += Math.sign(at - k.y || 1) * k.r * 1.5 * Math.exp(-((x - k.x) ** 2) / (k.r * k.r * 12) - Math.abs(at - k.y) / (k.r * 2.4));
      ctx.lineTo(x, at);
    }
    ctx.stroke();
  }
  for (const k of knots) {
    const g = ctx.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.r);
    g.addColorStop(0, 'rgba(66,42,26,.5)');
    g.addColorStop(1, 'rgba(66,42,26,0)');
    ctx.fillStyle = g;
    ctx.fillRect(k.x - k.r, k.y - k.r, k.r * 2, k.r * 2);
  }
}

/** Colours of a panel: frame, grid between the cells, each cell from corner to corner, its wires. */
type Cells = readonly [frame: string, grid: string, from: string, to: string, wires: string];

/** Monocrystalline panel: a frame, a thin grid, dark cells. */
const solar = ([frame, grid, from, to, wires]: Cells) => (ctx: Pen): void => {
  fill(ctx, frame);
  fill(ctx, grid, 7, 5, SIDE - 14, SIDE - 10);
  const w = (SIDE - 22) / 6;
  const h = (SIDE - 18) / 10;
  for (let k = 0; k < 60; k++) {
    const x = 11 + (k % 6) * w;
    const y = 9 + Math.floor(k / 6) * h;
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.fillStyle = g;
    ctx.fillRect(x + 2.5, y + 2, w - 5, h - 4);
    for (let i = 1; i < 4; i++) fill(ctx, wires, x + (w * i) / 4, y + 2, 1.4, h - 4);
  }
};

/** Coat of render: a fine grain, hardly a cloud. */
function render(ctx: Pen, next: Dice): void {
  fill(ctx, '#fff');
  clouds(ctx, next, 5, 0.02);
  clouds(ctx, next, 37, 0.03);
  grain(ctx, next, 0.06);
}

/** Pale stone, `slabs` across: clouds, pores, and hollow joints when there is more than one. */
function stone(slabs: number): (ctx: Pen, next: Dice) => void {
  return (ctx, next) => {
    fill(ctx, '#fbfbfb');
    clouds(ctx, next, 7, 0.05);
    clouds(ctx, next, 23, 0.05);
    const step = SIDE / slabs;
    if (slabs > 1) for (let k = 0; k < slabs * slabs; k++) fill(ctx, next() < 0.5 ? `rgba(70,60,48,${0.09 * next()})` : `rgba(255,255,255,${0.16 * next()})`, (k % slabs) * step, Math.floor(k / slabs) * step, step, step);
    for (let i = 0; i < 500; i++) fill(ctx, next() < 0.6 ? `rgba(84,72,58,${0.1 + next() * 0.14})` : 'rgba(255,255,255,.22)', next() * SIDE, next() * SIDE, 1 + next() * 3, 1 + next());
    grain(ctx, next, 0.05);
    if (slabs > 1) {
      for (let i = 0; i < slabs; i++) {
        // A dark joint, and the lit edge of the slab beside it.
        for (const [at, width, tone] of [[-1.4, 2.8, 'rgba(66,58,48,.6)'], [1.4, 1.6, 'rgba(255,255,255,.5)']] as const) {
          fill(ctx, tone, i * step + at, 0, width, SIDE);
          fill(ctx, tone, 0, i * step + at, SIDE, width);
        }
      }
    }
  };
}

/** Small concrete pavers, 20 by 10 cm, in a running bond: each on its own shade, its edges worn round. */
function pavers(ctx: Pen, next: Dice): void {
  const [cols, rows] = [6, 12];
  const [w, h] = [SIDE / cols, SIDE / rows];
  fill(ctx, '#8d857b');
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tone = tint(212 + next() * 40, (next() - 0.3) * 14);
      // The paver that crosses the right edge comes back on the left.
      for (const x of r % 2 === 0 ? [c * w] : [c * w + w / 2, c * w + w / 2 - SIDE]) {
        fill(ctx, tone, x + 1.8, r * h + 1.8, w - 3.6, h - 3.6);
        fill(ctx, 'rgba(255,255,255,.3)', x + 1.8, r * h + 1.8, w - 3.6, 2);
        fill(ctx, 'rgba(50,42,34,.22)', x + 1.8, (r + 1) * h - 4.4, w - 3.6, 2.6);
      }
    }
  }
  clouds(ctx, next, 9, 0.05);
  grain(ctx, next, 0.08);
}

/** Pebbles side by side, each on its own shade. */
function gravel(ctx: Pen, next: Dice): void {
  fill(ctx, '#aaa298');
  for (let i = 0; i < 2100; i++) {
    const r = 4 + next() * 5.5;
    const x = next() * SIDE;
    const y = next() * SIDE;
    const tone = tint(182 + next() * 62, next() * 10);
    const turn = next() * 3.14;
    for (const dx of x < 12 ? [0, SIDE] : x > SIDE - 12 ? [0, -SIDE] : [0]) {
      for (const dy of y < 12 ? [0, SIDE] : y > SIDE - 12 ? [0, -SIDE] : [0]) {
        for (const [off, color] of [[1.6, 'rgba(40,34,28,.36)'], [0, tone]] as const) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.ellipse(x + dx + off, y + dy + off, r, r * 0.74, turn, 0, 6.3);
          ctx.fill();
        }
      }
    }
  }
}

/** What a mirror or a black glass gives back: two slanted bands of light. */
function gloss(ctx: Pen): void {
  const bands = ctx.createLinearGradient(0, SIDE, SIDE, 0);
  for (const [at, v] of [[0, 150], [0.34, 176], [0.35, 238], [0.52, 255], [0.53, 190], [0.6, 186], [0.61, 226], [0.66, 230], [0.67, 172], [1, 140]] as const) bands.addColorStop(at, tint(v));
  ctx.fillStyle = bands;
  ctx.fillRect(0, 0, SIDE, SIDE);
}

/** Drawing, metres it covers, seed. */
const DRAWINGS: Record<Pattern, readonly [(ctx: Pen, next: Dice) => void, number, number]> = {
  'clay-tile': [roof('clay-tile'), ROOFS['clay-tile'].metres, 4293],
  'flat-tile': [roof('flat-tile'), ROOFS['flat-tile'].metres, 4291],
  slate: [roof('slate'), ROOFS.slate.metres, 4314],
  shingle: [roof('shingle'), ROOFS.shingle.metres, 4318],
  wood: [wood, 1, 8080],
  solar: [solar(['#c3cad2', '#51617d', '#2c4470', '#1c2f54', 'rgba(190,205,230,.28)']), 1, 1],
  'solar-black': [solar(['#6d747c', '#33383f', '#3a4048', '#23272c', 'rgba(200,210,225,.22)']), 1, 1],
  render: [render, 2.4, 1207],
  stone: [stone(1), 1.6, 3111],
  paving: [stone(3), 1.8, 3113],
  pavers: [pavers, 1.2, 7411],
  gravel: [gravel, 1.2, 6021],
  gloss: [gloss, 1, 1],
};

/** Patterns drawn on first use, shared by every material of a scene. */
export class PatternLibrary {
  private readonly maps = new Map<Pattern, Texture>();

  /** `fine`: for a large screen or a close look, twice as many pixels. */
  constructor(
    private readonly fine = true,
    private readonly later: Later = now,
  ) {}

  get(kind: Pattern): Texture {
    let map = this.maps.get(kind);
    if (!map) {
      const [draw, metres, seed] = DRAWINGS[kind];
      map = drawn((this.fine ? 512 : 256) * (kind in ROOFS ? 2 : 1), metres, seed, this.later, draw);
      this.maps.set(kind, map);
    }
    return map;
  }

  dispose(): void {
    for (const map of this.maps.values()) map.dispose();
    this.maps.clear();
  }
}
