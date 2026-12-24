/**
 * Block of land under a « studio » scene, cut out of its garden like the base of an architect's model:
 * turf on top, the layers of the earth on its sides, its shade on the table. Under a room, a plinth.
 */
import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, ShapeGeometry, Vector2 } from 'three';
import type { Object3D } from 'three';
import type { Land } from '../model/parts';
import { canvas2d } from './patterns';
import type { SitePlan } from './shading';
import { shadeStudio } from './shading';

type Point = readonly [number, number];

/** Outline of the block, corners rounded, moved outwards by `out`; seen from above, x then z, clockwise. */
export function landOutline({ min, max, radius }: Land, out = 0, steps = 9): Point[] {
  const r = Math.max(0.01, Math.min(radius, (max[0] - min[0]) / 2, (max[1] - min[1]) / 2));
  const corners: ReadonlyArray<readonly [number, number, number]> = [
    [max[0] - r, max[1] - r, 0],
    [min[0] + r, max[1] - r, 1],
    [min[0] + r, min[1] + r, 2],
    [max[0] - r, min[1] + r, 3],
  ];
  return corners.flatMap(([x, z, quarter]) =>
    Array.from({ length: steps + 1 }, (_, i): Point => {
      const a = ((quarter + i / steps) * Math.PI) / 2;
      return [x + Math.cos(a) * (r + out), z + Math.sin(a) * (r + out)];
    }),
  );
}

/** Edge of the block, from the turf down: how far out, how far down. The normals are smoothed along it. */
const EDGE: ReadonlyArray<Point> = [[-0.05, 0], [-0.018, -0.006], [-0.004, -0.022], [0, -0.05], [0, -1], [-0.03, -1.03]];

/** Sides of the block: its edge carried around the outline. */
function sidesOf(land: Land): BufferGeometry {
  const rows = EDGE.map(([out, down]) => [out, down <= -1 ? -land.depth + (1 + down) : down] as const);
  const rings = rows.map(([out]) => landOutline(land, out));
  const n = rings[0]?.length ?? 0;
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const around = landOutline(land, 1).map(([x, z], i): Point => [x - (landOutline(land)[i]?.[0] ?? 0), z - (landOutline(land)[i]?.[1] ?? 0)]);
  rows.forEach(([, y], j) => {
    const [before, after] = [rows[Math.max(0, j - 1)] as Point, rows[Math.min(rows.length - 1, j + 1)] as Point];
    const [run, fall] = [after[0] - before[0], before[1] - after[1]];
    const long = Math.hypot(run, fall) || 1;
    for (let i = 0; i <= n; i++) {
      const [x, z] = rings[j]?.[i % n] ?? [0, 0];
      const [nx, nz] = around[i % n] ?? [0, 0];
      position.push(x, y, z);
      normal.push((nx * fall) / long, j === 0 ? 1 : run / long, (nz * fall) / long);
      if (j > 0 && i > 0) {
        const at = j * (n + 1) + i;
        index.push(at, at - 1, at - n - 2, at, at - n - 2, at - n - 1);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  geometry.setIndex(index);
  return geometry;
}

/** Turf hanging over the top soil, then the earth, paler as it goes down, with its stones. */
const STRATA = /* glsl */ `
{
vec2 g = vec2( vSite.x + vSite.z, vSite.y );
float down = landLevel - vSite.y;
float wander = lawnNoise( vec2( g.x * 1.3, 3.0 ) ) - 0.5;
float grain = lawnNoise( g * vec2( 26.0, 60.0 ) ) - 0.5;
float beds = lawnNoise( vec2( g.x * 0.9 + 11.0, g.y * 17.0 ) ) - 0.5;
vec3 earth = mix( landSoil, landClay, smoothstep( 0.24, 0.62, down + wander * 0.22 + beds * 0.1 ) );
earth = mix( earth, landDeep, smoothstep( 0.7, 1.15, down + wander * 0.2 + beds * 0.12 ) );
earth *= 1.0 + 0.2 * grain + 0.16 * beds;
vec2 cell = g * vec2( 3.1, 4.6 );
vec2 at = floor( cell );
float luck = lawnHash( at + 4.0 );
vec2 spot = fract( cell ) - 0.5 - ( vec2( lawnHash( at ), lawnHash( at + 9.0 ) ) - 0.5 ) * 0.4;
float stone = ( 1.0 - smoothstep( 0.2, 0.3, length( spot * vec2( 1.0, 1.3 ) ) / ( 0.35 + luck * 0.6 ) ) ) * step( 0.72, luck ) * step( 0.26, down );
earth = mix( earth, landStone * ( 0.86 + 0.3 * luck - 0.5 * spot.y ), stone );
float blades = 0.075 + 0.05 * lawnNoise( vec2( g.x * 9.0, 1.0 ) ) + 0.055 * lawnNoise( vec2( g.x * 42.0, 5.0 ) );
diffuseColor.rgb = mix( earth * ( 1.0 - 0.35 * exp( - 7.0 * max( 0.0, down - blades ) ) ), landTurf * ( 0.74 + 0.3 * grain - 2.0 * down ), 1.0 - smoothstep( blades - 0.012, blades + 0.012, down ) );
}`;

const NOISE = /* glsl */ `
#include <common>
uniform float landLevel;
uniform vec3 landTurf;
uniform vec3 landSoil;
uniform vec3 landClay;
uniform vec3 landDeep;
uniform vec3 landStone;
float lawnHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float lawnNoise( vec2 p ) {
vec2 i = floor( p );
vec2 f = fract( p );
f *= f * ( 3.0 - 2.0 * f );
return mix( mix( lawnHash( i ), lawnHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( lawnHash( i + vec2( 0.0, 1.0 ) ), lawnHash( i + 1.0 ), f.x ), f.y );
}`;

/** The shade spreads further than the block, in shares of its size. */
const SPREAD = 1.36;

/** Soft shade of the block on what carries it: darker where they touch. */
function shadeOf({ min, max, radius }: Land): CanvasTexture {
  const { canvas, ctx } = canvas2d(256, 256);
  if (ctx) {
    const [w, d] = [(max[0] - min[0]) * SPREAD, (max[1] - min[1]) * SPREAD];
    const [x, z] = [(256 * (1 - 1 / SPREAD)) / 2, 256 / SPREAD];
    for (const [blur, alpha, grow] of [[34, 0.34, 0.97], [16, 0.3, 0.985], [5, 0.34, 0.99]] as const) {
      ctx.save();
      // Drawn out of sight: only its shadow falls on the canvas.
      ctx.shadowColor = `rgba(0,0,0,${alpha})`;
      ctx.shadowBlur = blur;
      ctx.shadowOffsetX = 600;
      ctx.beginPath();
      const side = z * grow;
      const at = x + (z - side) / 2;
      ctx.ellipse(at + side / 2 - 600, at + side / 2, 0, 0, 0, 0, 6.3);
      const [rx, rz] = [(radius / w) * 256, (radius / d) * 256];
      const [l, t, r, b] = [at - 600, at, at + side - 600, at + side];
      ctx.moveTo(l + rx, t);
      ctx.lineTo(r - rx, t);
      ctx.quadraticCurveTo(r, t, r, t + rz);
      ctx.lineTo(r, b - rz);
      ctx.quadraticCurveTo(r, b, r - rx, b);
      ctx.lineTo(l + rx, b);
      ctx.quadraticCurveTo(l, b, l, b - rz);
      ctx.lineTo(l, t + rz);
      ctx.quadraticCurveTo(l, t, l + rx, t);
      ctx.fill();
      ctx.restore();
    }
  }
  return new CanvasTexture(canvas);
}

export class StudioLand {
  private readonly earth: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly plinth: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly shade: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly level = { value: 0 };
  /** Shape of the turf, in the space of the ground mesh: flat, facing +Z. */
  top = new BufferGeometry();
  private key = '';

  constructor(
    private readonly scene: Object3D,
    plan: SitePlan,
    turf: string,
  ) {
    const colors = { landTurf: turf, landSoil: '#5a4738', landClay: '#86705b', landDeep: '#a5947f', landStone: '#c9bfae' };
    const earth = new MeshStandardMaterial({ roughness: 1 });
    earth.onBeforeCompile = (shader) => {
      shader.uniforms.landLevel = this.level;
      for (const [name, color] of Object.entries(colors)) shader.uniforms[name] = { value: new Color(color) };
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', NOISE).replace('#include <map_fragment>', STRATA);
    };
    earth.customProgramCacheKey = () => 'land';
    shadeStudio(earth, { plan, env: 0.2 });
    const plinth = new MeshStandardMaterial({ color: '#f1ede5', roughness: 0.75 });
    shadeStudio(plinth, { plan, env: 0.5 });
    const mesh = (material: MeshStandardMaterial): Mesh<BufferGeometry, MeshStandardMaterial> => {
      const out = new Mesh(new BufferGeometry(), material);
      out.receiveShadow = true;
      out.frustumCulled = false;
      return out;
    };
    this.earth = mesh(earth);
    this.plinth = mesh(plinth);
    this.shade = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: '#3b2f22', transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false, fog: false }));
    this.shade.rotation.x = -Math.PI / 2;
    this.shade.renderOrder = -3;
    this.shade.frustumCulled = false;
  }

  /** Returns true when the outline changed. `lawn`: a piece of garden, otherwise a plinth. */
  sync(land: Land | null, y: number, lawn: boolean): boolean {
    this.level.value = y;
    const key = land ? `${land.min.join()};${land.max.join()};${land.radius};${land.depth};${lawn}` : '';
    const changed = key !== this.key;
    this.key = key;
    if (!land) {
      this.scene.remove(this.earth, this.plinth, this.shade);
      return changed;
    }
    const [shown, other] = lawn ? [this.earth, this.plinth] : [this.plinth, this.earth];
    if (changed) {
      this.clear();
      this.top = new ShapeGeometry(new Shape(landOutline(land, EDGE[0]?.[0]).map(([x, z]) => new Vector2(x, -z)).reverse()));
      shown.geometry = sidesOf(land);
      this.shade.material.alphaMap = null;
      this.shade.material.map = shadeOf(land);
      this.shade.material.needsUpdate = true;
      this.scene.remove(other);
      this.scene.add(shown, this.shade);
    }
    shown.position.y = y;
    const [w, d] = [land.max[0] - land.min[0], land.max[1] - land.min[1]];
    // Away from the sun, which comes from the front right.
    this.shade.position.set((land.min[0] + land.max[0]) / 2 - w * 0.02, y - land.depth - 0.03, (land.min[1] + land.max[1]) / 2 - d * 0.02);
    this.shade.scale.set(w * SPREAD, d * SPREAD, 1);
    return changed;
  }

  private clear(): void {
    for (const { geometry } of [this.earth, this.plinth]) geometry.dispose();
    this.top.dispose();
    this.shade.material.map?.dispose();
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.earth, this.plinth, this.shade);
    this.shade.geometry.dispose();
    for (const { material } of [this.earth, this.plinth, this.shade]) material.dispose();
  }
}
