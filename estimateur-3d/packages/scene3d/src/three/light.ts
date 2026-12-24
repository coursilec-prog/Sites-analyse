/**
 * Light around a scene, as an environment map whose levels are computed here. The generator of three
 * draws them on the graphics card with four programs of its own: on a phone, that is most of the wait
 * for the first image, and the result is lost with the context. A sky is only a few formulas.
 */
import { CompressedCubeTexture, HalfFloatType, LinearMipmapLinearFilter, LinearSRGBColorSpace, RGBAFormat } from 'three';
import type { CompressedTexture, Texture } from 'three';

/**
 * Light that comes from a direction (y up, z south, x east), in linear values, seen through a blur of so
 * many radians. Writes red, green and blue in `out`, from `at`.
 */
type Radiance = (x: number, y: number, z: number, blur: number, out: Float32Array, at: number) => void;

/** Sides of the faces, from the mirror to the matt surface. */
const SIZES = [64, 32, 16, 8] as const;
const LAST = SIZES.length - 1;

const real = new Float32Array(1);
const bits = new Uint32Array(real.buffer);
/** Half precision of a positive number. */
function half(v: number): number {
  real[0] = v;
  return Math.max(0, ((bits[0] as number) >> 13) - 0x1c000);
}

/** Calls `visit` for each texel of a cube of `n` texels a side: its direction, and its share of the sphere. */
function around(n: number, visit: (x: number, y: number, z: number, k: number, share: number) => void): void {
  for (let k = 0; k < 6 * n * n; k++) {
    const face = Math.floor(k / (n * n));
    const s = (2 * ((k % n) + 0.5)) / n - 1;
    const t = (2 * ((Math.floor(k / n) % n) + 0.5)) / n - 1;
    const c = 1 / Math.sqrt(1 + s * s + t * t);
    const x = face === 0 ? 1 : face === 1 ? -1 : face === 5 ? -s : s;
    const y = face === 2 ? 1 : face === 3 ? -1 : -t;
    const z = face === 0 ? -s : face === 1 ? s : face === 2 ? t : face === 3 ? -t : face === 4 ? 1 : -1;
    // Cube maps are seen from outside: x is mirrored.
    visit(-x * c, y * c, z * c, k, (4 / (n * n)) * c * c * c);
  }
}

/** First nine spherical harmonics, enough for the light that a matt surface receives. */
const harmonics = (x: number, y: number, z: number): number[] => [0.282095, 0.488603 * x, 0.488603 * y, 0.488603 * z, 1.092548 * x * y, 1.092548 * y * z, 1.092548 * x * z, 0.315392 * (3 * z * z - 1), 0.546274 * (x * x - y * y)];

function lightMap(radiance: Radiance): Texture {
  const sums = new Float32Array(27);
  const levels = SIZES.map((n, i) => {
    const values = new Float32Array(6 * n * n * 3);
    if (i < LAST) {
      // Width of the reflections of a matter whose roughness is the one of this level.
      const blur = 2 * (1 - Math.sqrt(1 - i / LAST)) ** 2;
      around(n, (x, y, z, k, share) => {
        radiance(x, y, z, blur, values, k * 3);
        if (i === LAST - 1) harmonics(x, y, z).forEach((h, j) => { for (let c = 0; c < 3; c++) sums[j * 3 + c]! += (values[k * 3 + c] as number) * h * share; });
      });
    } else {
      around(n, (x, y, z, k) => harmonics(x, y, z).forEach((h, j) => { for (let c = 0; c < 3; c++) values[k * 3 + c]! += (sums[j * 3 + c] as number) * h * (j === 0 ? 1 : j < 4 ? 2 / 3 : 0.25); }));
    }
    return values;
  });
  const faces = Array.from({ length: 6 }, (_, face) => ({
    width: SIZES[0],
    height: SIZES[0],
    mipmaps: levels.map((values, i) => {
      const n = SIZES[i] as number;
      const data = new Uint16Array(n * n * 4).fill(0x3c00);
      for (let k = 0; k < n * n; k++) for (let c = 0; c < 3; c++) data[k * 4 + c] = half(values[(face * n * n + k) * 3 + c] as number);
      return { width: n, height: n, data };
    }),
  }));
  const texture = new CompressedCubeTexture(faces as unknown as CompressedTexture[], RGBAFormat as never, HalfFloatType);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.colorSpace = LinearSRGBColorSpace;
  // « Prefiltered »: three reads the levels as they are.
  (texture as { isPMREMTexture?: boolean }).isPMREMTexture = true;
  texture.needsUpdate = true;
  return texture;
}

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** 0 to 1 while `v` goes from `low` to `high`. */
const ramp = (low: number, high: number, v: number): number => {
  const k = Math.max(0, Math.min(1, (v - low) / (high - low)));
  return k * k * (3 - 2 * k);
};

/**
 * A clear day: blue zenith, pale horizon brighter in front of the facades, a line of trees for the
 * reflections, a wide warm sun, light sent back by the lawn.
 */
const sky: Radiance = (x, y, z, blur, out, at) => {
  const edge = 0.03 + blur * 0.8;
  const turn = Math.atan2(z, x);
  const waves = blur > 0.2 ? 0 : 0.035 * Math.sin(turn * 7) + 0.025 * Math.sin(turn * 17 + 2);
  const under = ramp(edge, -edge, y + 0.01);
  const trees = Math.max(under, 0.7 * ramp(edge, -edge, y - 0.1 - waves));
  const high = Math.max(0, y) ** 0.6;
  const front = 1 + 0.45 * Math.max(0, z) * Math.max(0, 1 - Math.max(0, y) * 1.5);
  const earth = Math.max(0, Math.min(1, -y * 7));
  const width = 0.012 + blur * blur * 0.5;
  const sun = ((6 * 0.012) / width) * Math.exp((x * 0.517 + y * 0.647 + z * 0.56 - 1) / width);
  out[at] = mix(mix(0.982, 0.153, high) * front, mix(0.258, 0.584, earth), trees) + sun;
  out[at + 1] = mix(mix(0.93, 0.347, high) * front, mix(0.333, 0.578, earth), trees) + sun * 0.88;
  out[at + 2] = mix(mix(0.823, 0.651, high) * front, mix(0.202, 0.445, earth), trees) + sun * 0.67;
};

/**
 * A white room open towards the camera: a wide soft lamp above, daylight from a window on the left and
 * its patch on the floor in front. Polished worktops, taps and appliances get a clear shape to reflect.
 */
const room: Radiance = (x, y, z, blur, out, at) => {
  const edge = 0.06 + blur;
  const within = (v: number, size: number): number => ramp(size + edge, size - edge, Math.abs(v)) * Math.min(1, size / (size + blur * 0.6));
  const lamp = y > 0.05 ? 2.8 * within(x / y, 0.46) * within(z / y - 0.35, 0.46) : 0;
  const pane = x < -0.05 ? 2.6 * within(z / x + 0.1, 0.5) * within(y / x + 0.25, 0.4) : 0;
  const patch = y < -0.05 ? 0.9 * within(x / y - 0.5 * (z / y), 0.5) * within(z / y + 1.5, 0.6) : 0;
  const base = mix(0.36, 0.66, ramp(-0.5, 0.6, y)) * (0.75 + 0.35 * ramp(-0.2, 0.9, z)) + patch;
  out[at] = base * 1.02 + lamp + pane * 0.94;
  out[at + 1] = base + lamp * 0.98 + pane * 0.98;
  out[at + 2] = base * 0.96 + lamp * 0.93 + pane * 1.03;
};

export interface Environment {
  texture: Texture;
  dispose: () => void;
}

const environment = (radiance: Radiance): Environment => {
  const texture = lightMap(radiance);
  return { texture, dispose: () => texture.dispose() };
};

/** `_renderer`: no longer used, the argument stays for the callers of the former version. */
export const skyEnvironment = (_renderer?: unknown): Environment => environment(sky);
export const roomEnvironment = (): Environment => environment(room);
