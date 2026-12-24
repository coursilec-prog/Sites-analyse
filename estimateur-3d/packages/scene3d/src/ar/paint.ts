/** Canvas work for the exported model: textures the viewers of the phones understand as they are. */
import type { Color } from 'three';

export interface Canvas2d {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** Null without a 2D canvas (tests, exhausted memory): the model is then exported in plain colours. */
export function canvas2d(width: number, height: number): Canvas2d | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return ctx ? { canvas, ctx } : null;
}

export const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
export const toSrgb = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/**
 * Copy of a texture image, at most `size` pixels wide, multiplied by `tint` the way the renderer does it
 * (in linear light). RealityKit only follows part of the « scale » of a texture reader: a texture that
 * already has its colour leaves nothing to interpret.
 */
export function tinted(image: CanvasImageSource & { width: number; height: number }, tint: Color, size: number): HTMLCanvasElement | null {
  const k = Math.min(1, size / Math.max(image.width, image.height));
  const copy = canvas2d(image.width * k, image.height * k);
  if (!copy) return null;
  const { canvas, ctx } = copy;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const tables = [tint.r, tint.g, tint.b].map((c) => Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 * Math.min(1, toSrgb(toLinear(v / 255) * c)))));
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) data[i + channel] = tables[channel]?.[data[i + channel] ?? 0] ?? 0;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

/** Red, green and blue of a `#rrggbb` material colour, in linear light. */
export function linear(color: string): number[] {
  const n = Number.parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255));
}

/** What the scene shows on the screen for a light: its exposure, the « neutral » tone mapping of three, then sRGB. */
export function onScreen(light: readonly number[]): number[] {
  const exposed = light.map((v) => 1.08 * v);
  const low = Math.min(...exposed);
  const base = exposed.map((v) => v - (low < 0.08 ? low - 6.25 * low * low : 0.04));
  const peak = Math.max(...base);
  if (peak < 0.76) return base.map(toSrgb);
  const top = 1 - 0.24 ** 2 / (peak - 0.52);
  const pale = 1 - 1 / (0.15 * (peak - top) + 1);
  return base.map((v) => toSrgb(((v * top) / peak) * (1 - pale) + top * pale));
}

const LINEAR = Float32Array.from({ length: 1025 }, (_, v) => toLinear(v / 1024));

/** The light behind a colour of the screen, written in its place: the way back from `onScreen`. For half a million pixels. */
export function behindScreen(rgb: Float32Array): void {
  let top = 0;
  for (let c = 0; c < 3; c++) top = Math.max(top, (rgb[c] = LINEAR[Math.round(1024 * (rgb[c] ?? 0))] ?? 1));
  if (top > 0.76) {
    const end = Math.min(0.99, top);
    const peak = 0.52 + 0.24 ** 2 / (1 - end);
    const pale = 1 - 1 / (0.15 * (peak - end) + 1);
    for (let c = 0; c < 3; c++) rgb[c] = ((((rgb[c] ?? 0) - end * pale) / (1 - pale)) * peak) / end;
  }
  const low = Math.max(0, Math.min(rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0));
  const base = low < 0.04 ? Math.sqrt(low / 6.25) - low : 0.04;
  for (let c = 0; c < 3; c++) rgb[c] = ((rgb[c] ?? 0) + base) / 1.08;
}
