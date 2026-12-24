/**
 * « Studio » look, opt-in (`SceneOptions.look`): light from a drawn sky, a lawn that runs into a hazy
 * meadow, trees behind the product, contact shades and procedural matters. Nothing is downloaded:
 * every texture is drawn at runtime, from fixed seeds.
 */
import {
  BackSide,
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  SphereGeometry,
  Vector2,
} from 'three';
import type { BufferGeometry, Texture } from 'three';
import { canvas2d, drawn, fill, now } from './patterns';
import type { Later } from './patterns';
import { random } from './random';
import { SitePlan, shadeStudio } from './shading';

export { Foliage, StudioGrass, StudioTrees, treeSpots } from './foliage';
export { roomEnvironment, skyEnvironment } from './light';
export { random } from './random';

/** Tint of the grass texture. */
export const STUDIO_LAWN = '#afc48b';
/** The lawn in the sun, as it looks once in the picture: the meadow around it starts from there. */
const MEADOW = '#a9ba7f';

/** Vertical gradient behind a room, from a hint of light to the page colour. */
export function backdrop(bottom: string): Texture {
  const { canvas, ctx } = canvas2d(4, 256);
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    const base = `#${new Color(bottom).getHexString()}`;
    gradient.addColorStop(0, `#${new Color(bottom).lerp(new Color('#d8dfdf'), 0.6).getHexString()}`);
    gradient.addColorStop(0.55, base);
    gradient.addColorStop(1, base);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 256);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/* ------------------------------------------------------------------- sky */

/** Heights of the rings of the dome, as shares of its radius, and the row of the drawing they show. */
const RINGS: ReadonlyArray<readonly [number, number]> = [[-1, 1], [-0.02, 1], [0, 0.985], [0.05, 0.83], [0.1, 0.68], [0.17, 0.48], [0.28, 0.32], [0.45, 0.18], [0.7, 0.07], [1, 0]];
/** The drawing goes round the scene this many times. */
const AROUND = 4;
/** Size of the drawing, in its own units. */
const WIDE = 1024;
const HIGH = 512;

/**
 * Sky and three rows of distant trees. Each row is one flat tone with a cut out edge, never a pile of
 * transparent shapes; the air between two rows is laid over the whole row.
 */
function garden(ctx: CanvasRenderingContext2D, haze: Color, evening: boolean): void {
  const next = random(20261223);
  const light = new Color(evening ? '#b3a398' : '#ffffff');
  const tone = (color: string, air = 0): string => `#${new Color(color).lerp(haze, air).multiply(light).getHexString()}`;
  const down = (from: number, to: number, stops: ReadonlyArray<readonly [number, string]>): void => {
    const g = ctx.createLinearGradient(0, from, 0, to);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, from, WIDE, HIGH);
  };
  const hours = evening ? ['#6d86b5', '#b3a5bd', '#eebb98', '#f8d3a2'] : ['#97c0e1', '#b9d6e8', '#d9e7ea', '#eaeeea'];
  down(0, HIGH * 0.8, hours.map((color, i) => [[0, 0.45, 0.8, 1][i] as number, color]));
  // Across, a unit of the drawing covers as much of the garden as two units and a half upwards.
  const flat = 0.4;
  const rows = [
    { trees: 40, foot: 0.93, rise: 0.36, size: 58, color: '#a9c2b9' },
    { trees: 32, foot: 0.96, rise: 0.32, size: 62, color: '#93b18f' },
    { trees: 24, foot: 0.985, rise: 0.28, size: 60, color: '#82a26c' },
  ];
  for (const { trees, foot, rise, size, color } of rows) {
    ctx.fillStyle = tone(color);
    for (let k = 0; k < trees; k++) {
      const x = ((k + next() * 0.7) / trees) * WIDE;
      const r = size * (0.65 + next() * 0.6);
      const y = HIGH * (foot - rise * (0.5 + 0.5 * next())) + r;
      const clumps = Array.from({ length: 17 }, (_, i) => {
        const angle = i * 0.37 + next() * 0.3;
        return [Math.cos(angle) * r * 0.8, Math.sin(angle) * r * 0.78, r * (0.16 + 0.2 * next())] as const;
      });
      // One flat outline, ragged like a crown: opaque, so that nothing shows where two shapes meet.
      for (const dx of x < 60 ? [0, WIDE] : x > WIDE - 60 ? [0, -WIDE] : [0]) {
        ctx.beginPath();
        for (const [cx, cy, cr] of [[0, 0, r * 0.84] as const, ...clumps]) {
          ctx.moveTo(x + dx + (cx + cr) * flat, y + cy);
          ctx.ellipse(x + dx + cx * flat, y + cy, cr * flat, cr, 0, 0, 6.3);
        }
        ctx.rect(x + dx - r * flat, y, 2 * r * flat, HIGH);
        ctx.fill();
      }
    }
    // Undergrowth, then the air between this row and the next one.
    ctx.fillRect(0, HIGH * (foot - rise * 0.34), WIDE, HIGH);
    const air = tone(color, 0.4);
    down(HIGH * (foot - rise), HIGH * foot, [[0, `${air}00`], [1, `${air}88`]]);
  }
  const meadow = tone(MEADOW);
  down(HIGH * 0.962, HIGH, [[0, `${meadow}00`], [0.55, meadow], [1, meadow]]);
}

/** Garden around the scene: one mesh, at a finite distance, so that it turns with the point of view. */
export class StudioSky {
  readonly mesh: Mesh<SphereGeometry, MeshBasicMaterial>;
  /** Draws the garden, by day or in the evening. */
  readonly draw: (evening: boolean) => void;

  constructor(haze: string, fine = true, later: Later = now) {
    const geometry = new SphereGeometry(1, 48, RINGS.length - 1);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      // Rings of the sphere are given from the top: see RINGS for their new heights.
      const [height, row] = RINGS[RINGS.length - 1 - Math.floor(i / 49)] ?? [0, 1];
      const turn = ((i % 49) / 48) * Math.PI * 2;
      const wide = Math.sqrt(1 - height * height);
      position.setXYZ(i, -Math.cos(turn) * wide, height, Math.sin(turn) * wide);
      uv.setXY(i, (i % 49) / 48, 1 - row);
    }
    const { canvas, ctx } = canvas2d(WIDE, fine ? HIGH : HIGH / 2);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.wrapS = RepeatWrapping;
    map.repeat.x = AROUND;
    ctx?.scale(1, canvas.height / HIGH);
    let shown: boolean | null = null;
    this.draw = (evening) => {
      if (!ctx || shown === evening) return;
      shown = evening;
      later(() => {
        garden(ctx, new Color(haze), evening);
        map.needsUpdate = true;
      });
    };
    this.mesh = new Mesh(geometry, new MeshBasicMaterial({ map, side: BackSide, depthWrite: false, depthTest: false, toneMapped: false, fog: false }));
    this.mesh.renderOrder = -2;
    this.mesh.frustumCulled = false;
  }

  set(x: number, y: number, z: number, radius: number): void {
    this.mesh.position.set(x, y, z);
    this.mesh.scale.setScalar(radius);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }
}

/* ---------------------------------------------------------------- ground */

/** Where the ground starts to melt into the page: shared by every grass surface of a scene. */
export interface Fade {
  center: { value: Vector2 };
  radius: { value: number };
}

/** Size of the drawing of the lawn, in metres. */
const LAWN_TILE = 2.6;

const LAWN = /* glsl */ `
#ifdef USE_MAP
{
vec2 g = vSite.xz;
float px = max( length( dFdx( g ) ), length( dFdy( g ) ) );
vec3 blades = texture2D( map, g / ${LAWN_TILE.toFixed(1)} ).rgb;
float patches = lawnNoise( g * 0.31 ) * 0.6 + lawnNoise( g * 1.1 + 7.0 ) * 0.4 - 0.5;
// Mown in rows around the house, not as far as the trees.
float rows = ( smoothstep( -0.3, 0.3, sin( ( g.x * 0.96 + g.y * 0.28 ) * 3.6 ) ) * 2.0 - 1.0 ) * ( 1.0 - smoothstep( 0.2, 0.5, distance( vGround, fadeCenter ) / fadeRadius + patches * 0.15 ) );
diffuseColor.rgb *= blades * ( 1.0 + 0.045 * rows * ( 1.0 - smoothstep( 0.1, 0.4, px ) ) + 0.16 * patches );
diffuseColor.rb *= vec2( 1.0 + 0.2 * patches, 1.0 - 0.12 * patches );
}
#endif`;

/** Opaque under the product, gone at `radius`: no visible edge, no horizon line. */
function fadeOut(material: MeshStandardMaterial, fade: Fade): void {
  material.transparent = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fadeCenter = fade.center;
    shader.uniforms.fadeRadius = fade.radius;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGround = worldPosition.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vGround;
uniform vec2 fadeCenter;
uniform float fadeRadius;
float lawnHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float lawnNoise( vec2 p ) {
vec2 i = floor( p );
vec2 f = fract( p );
f *= f * ( 3.0 - 2.0 * f );
return mix( mix( lawnHash( i ), lawnHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( lawnHash( i + vec2( 0.0, 1.0 ) ), lawnHash( i + 1.0 ), f.x ), f.y );
}`,
      )
      .replace('#include <map_fragment>', LAWN)
      .replace('#include <alphamap_fragment>', 'diffuseColor.a *= 1.0 - smoothstep( 0.45, 1.0, distance( vGround, fadeCenter ) / fadeRadius );');
  };
  material.customProgramCacheKey = () => 'ground-fade';
}

/** Blades of a mown lawn, nearly white: the tint comes from the material. The last ones get the light. */
function blades(ctx: CanvasRenderingContext2D, next: () => number): void {
  fill(ctx, '#b9b9b0');
  ctx.lineWidth = 1.7;
  const tones = 36;
  for (let k = 0; k < tones; k++) {
    const v = Math.floor(182 + (k / tones) * 58 + next() * 10);
    ctx.strokeStyle = `rgb(${v},${v},${Math.floor(v * (0.9 + next() * 0.08))})`;
    ctx.beginPath();
    for (let i = 0; i < 230; i++) {
      const [x, y, angle, length] = [next() * 512, next() * 512, next() * 6.283, 5 + next() * 8];
      // A blade that crosses an edge is drawn again on the other side.
      for (const ox of x < 13 ? [0, 512] : x > 499 ? [0, -512] : [0]) {
        for (const oy of y < 13 ? [0, 512] : y > 499 ? [0, -512] : [0]) {
          ctx.moveTo(x + ox, y + oy);
          ctx.lineTo(x + ox + Math.cos(angle) * length, y + oy + Math.sin(angle) * length);
        }
      }
    }
    ctx.stroke();
  }
}

export class StudioGround {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly plane = new PlaneGeometry(1, 1);
  readonly fade: Fade = { center: { value: new Vector2() }, radius: { value: 1 } };
  readonly grass: Texture;

  /** `plan`: contact shade of the scene that stands on this ground. `fine`: for a large screen. */
  constructor(
    readonly plan: SitePlan = new SitePlan(),
    fine = true,
    later: Later = now,
  ) {
    this.grass = drawn(fine ? 1024 : 512, LAWN_TILE, 20261222, later, blades);
    this.mesh = new Mesh<BufferGeometry, MeshStandardMaterial>(this.plane, new MeshStandardMaterial({ roughness: 1, depthWrite: false }));
    fadeOut(this.mesh.material, this.fade);
    shadeStudio(this.mesh.material, { plan, env: 0.25 });
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = -1;
  }

  /** `lawn`: grass, otherwise a plain floor. The radius, where the ground is gone, is in metres. */
  set(color: string, lawn: boolean, x: number, y: number, z: number, radius: number): void {
    const { material } = this.mesh;
    material.color.set(color);
    const map = lawn ? this.grass : null;
    if (material.map !== map) {
      material.map = map;
      material.needsUpdate = true;
    }
    this.mesh.geometry = this.plane;
    this.mesh.position.set(x, y, z);
    this.mesh.scale.setScalar(radius * 2);
    this.fade.center.value.set(x, z);
    this.fade.radius.value = radius;
  }

  /** The ground stops at an outline, `top`: that of a block of land. */
  bound(top: BufferGeometry): void {
    this.mesh.geometry = top;
    this.mesh.position.setX(0).setZ(0);
    this.mesh.scale.setScalar(1);
    this.fade.radius.value = 1e5;
  }

  /** Grass on a surface of the model (the lawn around a pool), continuous with the ground. */
  dress(material: MeshStandardMaterial): void {
    material.map = this.grass;
    fadeOut(material, this.fade);
  }

  dispose(): void {
    this.plane.dispose();
    this.mesh.material.dispose();
    this.grass.dispose();
    this.plan.dispose();
  }
}
