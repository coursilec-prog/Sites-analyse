/**
 * « Studio » look, opt-in (`SceneOptions.look`): image-based light from a drawn sky, a lawn that fades
 * into the page colour, a few trees behind the product, and procedural surface textures. Nothing is
 * downloaded: every texture is drawn at runtime, from fixed seeds.
 */
import {
  BackSide,
  BufferAttribute,
  CanvasTexture,
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  CylinderGeometry,
  PMREMGenerator,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import type { Texture, WebGLRenderer } from 'three';
import type { SceneModel } from '../model/parts';

type Box = SceneModel['bounds'];

/** Tint of the grass texture. */
export const STUDIO_LAWN = '#a3b884';

/** Small deterministic generator: the same scene is drawn the same way at every visit. */
export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas2d(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d') };
}

function repeating(canvas: HTMLCanvasElement, perMetre: number, color: boolean): Texture {
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(perMetre, perMetre);
  texture.anisotropy = 8;
  if (color) texture.colorSpace = SRGBColorSpace;
  return texture;
}

/* ----------------------------------------------------------------- light */

/** Light of a clear day, as an environment map: blue zenith, pale horizon, warm sun side, soft ground. */
export function skyEnvironment(renderer: WebGLRenderer): { texture: Texture; dispose: () => void } {
  const geometry = new SphereGeometry(50, 32, 24);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const zenith = new Color('#7fa9cf');
  const horizon = new Color('#fbf6ec');
  const earth = new Color('#a9a893');
  const c = new Color();
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i) / 50;
    if (h >= 0) c.copy(horizon).lerp(zenith, Math.pow(h, 0.55));
    else c.copy(horizon).lerp(earth, Math.min(1, -h * 5));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const dome = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: BackSide }));
  const glow = new Mesh(new SphereGeometry(7, 16, 12), new MeshBasicMaterial({ color: new Color('#fff1d6').multiplyScalar(6) }));
  glow.position.set(24, 30, 26);
  const sky = new Scene();
  sky.add(dome, glow);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(sky, 0.02);
  generator.dispose();
  geometry.dispose();
  dome.material.dispose();
  glow.geometry.dispose();
  glow.material.dispose();
  return { texture: target.texture, dispose: () => target.dispose() };
}

/** Vertical gradient behind the scene, from a hint of sky to the page colour. */
export function backdrop(bottom: string): Texture {
  const { canvas, ctx } = canvas2d(256);
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    const base = new Color(bottom);
    const top = base.clone().lerp(new Color('#cfdde3'), 0.7);
    gradient.addColorStop(0, `#${top.getHexString()}`);
    gradient.addColorStop(0.62, `#${base.getHexString()}`);
    gradient.addColorStop(1, `#${base.getHexString()}`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/* ---------------------------------------------------------------- ground */

/** Where the ground starts to melt into the page: shared by every grass surface of a scene. */
export interface Fade {
  center: { value: Vector2 };
  radius: { value: number };
}

/** Opaque under the product, gone at `radius`: no visible edge, no horizon line. */
function fadeOut(material: MeshStandardMaterial, fade: Fade): void {
  material.transparent = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fadeCenter = fade.center;
    shader.uniforms.fadeRadius = fade.radius;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;\nuniform vec2 fadeCenter;\nuniform float fadeRadius;')
      .replace('#include <alphamap_fragment>', 'diffuseColor.a *= 1.0 - smoothstep( 0.3, 1.0, distance( vGround, fadeCenter ) / fadeRadius );');
  };
  material.customProgramCacheKey = () => 'ground-fade';
}

/** Mown grass: broad lighter and darker patches, then fine blades. Nearly white, tinted by the material. */
function grassTexture(): Texture {
  const size = 512;
  const { canvas, ctx } = canvas2d(size);
  if (ctx) {
    const next = random(20261222);
    ctx.fillStyle = '#e2e2e2';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 90; i++) {
      const x = next() * size;
      const y = next() * size;
      const r = 24 + next() * 70;
      const light = next() < 0.5;
      // Drawn on the nine neighbouring tiles, so that the pattern repeats without a seam.
      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          g.addColorStop(0, light ? 'rgba(255,255,255,.17)' : 'rgba(120,120,120,.15)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
        }
      }
    }
    for (let i = 0; i < 16000; i++) {
      const v = Math.floor(150 + next() * 105);
      ctx.strokeStyle = `rgba(${v},${v},${v},.34)`;
      const x = next() * size;
      const y = next() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (next() - 0.5) * 4, y - 2 - next() * 4);
      ctx.stroke();
    }
  }
  return repeating(canvas, 1 / 7, true);
}

export class StudioGround {
  readonly mesh: Mesh<PlaneGeometry, MeshStandardMaterial>;
  readonly fade: Fade = { center: { value: new Vector2() }, radius: { value: 1 } };
  /** One tile every 7 m, on surfaces whose texture coordinates are in metres. */
  readonly grass = grassTexture();

  constructor() {
    this.mesh = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshStandardMaterial({ roughness: 1, depthWrite: false, envMapIntensity: 0.55 }),
    );
    // Plane coordinates in metres once scaled: see `set`.
    fadeOut(this.mesh.material, this.fade);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = -1;
  }

  /** `lawn`: grass, otherwise a plain floor. The radius, where the ground is gone, is in metres. */
  set(color: string, lawn: boolean, x: number, y: number, z: number, radius: number): void {
    const { material, geometry } = this.mesh;
    material.color.set(color);
    const map = lawn ? this.grass : null;
    if (material.map !== map) {
      material.map = map;
      material.needsUpdate = true;
    }
    this.mesh.position.set(x, y, z);
    this.mesh.scale.setScalar(radius * 2);
    const uv = geometry.getAttribute('uv');
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([u, v], i) => uv.setXY(i, x + (u ?? 0) * radius, -z + (v ?? 0) * radius));
    uv.needsUpdate = true;
    this.fade.center.value.set(x, z);
    this.fade.radius.value = radius;
  }

  /** Grass on a surface of the model (the lawn around a pool), continuous with the ground. */
  dress(material: MeshStandardMaterial): void {
    material.map = this.grass;
    material.envMapIntensity = 0.55;
    fadeOut(material, this.fade);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.grass.dispose();
  }
}

/* ----------------------------------------------------------------- trees */

/** Leafy ball: an icosahedron pushed in and out, so that its edge catches the light unevenly. */
function foliage(): IcosahedronGeometry {
  const geometry = new IcosahedronGeometry(0.5, 4);
  const position = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const normal = new Vector3();
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const n = Math.sin(v.x * 17 + 1.3) * Math.sin(v.y * 19 + 0.4) * Math.sin(v.z * 16 + 2.1);
    const m = Math.sin(v.x * 7.1 + 4) * Math.sin(v.y * 6.3 + 1) * Math.sin(v.z * 7.7);
    normal.copy(v).normalize();
    // The facets share no vertex: the normals come from the bumps themselves, not from the faces.
    normal.x += Math.cos(v.x * 17 + 1.3) * 0.3 + Math.cos(v.z * 31 + v.y * 9) * 0.18;
    normal.y += Math.cos(v.y * 19 + 0.4) * 0.3 + Math.cos(v.x * 29 + v.z * 11) * 0.18;
    normal.z += Math.cos(v.z * 16 + 2.1) * 0.3 + Math.cos(v.y * 33 + v.x * 7) * 0.18;
    normal.normalize();
    v.multiplyScalar(1 + n * 0.12 + m * 0.16);
    position.setXYZ(i, v.x, v.y, v.z);
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return geometry;
}

interface TreeSpot {
  x: number;
  z: number;
  height: number;
  shrub: boolean;
}

/** Trees stand behind and beside the product, never between it and the default point of view, seen
 *  from `azimuth` degrees (0: from the front). */
export function treeSpots(bounds: Box, azimuth = 30): TreeSpot[] {
  // Usual three quarter view from the front right: the trees are placed for it. A view that turns
  // with the product (a house facing east) takes them along.
  const turn = Math.abs(azimuth - 30) > 40 ? ((azimuth - 30) * Math.PI) / 180 : 0;
  if (turn !== 0) {
    const cx = (bounds.min[0] + bounds.max[0]) / 2;
    const cz = (bounds.min[2] + bounds.max[2]) / 2;
    return treeSpots(bounds).map((s) => ({
      ...s,
      x: cx + (s.x - cx) * Math.cos(turn) + (s.z - cz) * Math.sin(turn),
      z: cz - (s.x - cx) * Math.sin(turn) + (s.z - cz) * Math.cos(turn),
    }));
  }
  const [x0, , z0] = bounds.min;
  const [x1, y1, z1] = bounds.max;
  const w = x1 - x0;
  const d = z1 - z0;
  const h = Math.min(7.5, Math.max(3.4, y1 * 0.95));
  return [
    { x: x0 - 1.6 - w * 0.06, z: z0 - 1.2, height: h, shrub: false },
    { x: x0 - 3.4 - w * 0.1, z: z0 + d * 0.36, height: h * 0.72, shrub: false },
    { x: x0 + w * 0.3, z: z0 - 3.1, height: h * 1.08, shrub: false },
    { x: x1 - w * 0.12, z: z0 - 2.6, height: h * 0.82, shrub: false },
    { x: x1 + 2.6 + w * 0.05, z: z0 - 0.9, height: h * 0.94, shrub: false },
    { x: x0 - 1.1, z: z0 + d * 0.72, height: 1.05, shrub: true },
    { x: x0 - 1.5, z: z0 + d * 0.86, height: 0.75, shrub: true },
    { x: x1 + 1.3, z: z0 + d * 0.16, height: 1.1, shrub: true },
  ];
}

export class StudioTrees {
  private readonly leaves: InstancedMesh<IcosahedronGeometry, MeshStandardMaterial>;
  private readonly trunks: InstancedMesh<CylinderGeometry, MeshStandardMaterial>;
  private key = '';

  constructor(private readonly scene: Scene) {
    this.leaves = new InstancedMesh(foliage(), new MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.7 }), 80);
    this.trunks = new InstancedMesh(new CylinderGeometry(0.36, 0.5, 1, 9), new MeshStandardMaterial({ color: '#7a6450', roughness: 1 }), 12);
    for (const mesh of [this.leaves, this.trunks]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
    }
  }

  /** Returns true when the trees moved. */
  sync(bounds: Box, ground: number, shown: boolean, azimuth?: number): boolean {
    // Rounded: the trees do not shiver while a slider moves by a few centimetres.
    const round = (v: number): number => Math.round(v * 2) / 2;
    const box: Box = { min: [round(bounds.min[0]), 0, round(bounds.min[2])], max: [round(bounds.max[0]), round(bounds.max[1]), round(bounds.max[2])] };
    const key = shown ? `${box.min.join()};${box.max.join()};${ground};${azimuth ?? ''}` : 'none';
    if (key === this.key) return false;
    this.key = key;
    this.leaves.count = 0;
    this.trunks.count = 0;
    if (!shown) return true;
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const p = new Vector3();
    const s = new Vector3();
    const color = new Color();
    let n = 0;
    let t = 0;
    treeSpots(box, azimuth).forEach((spot, index) => {
      const next = random(977 + index * 131);
      const { height: h } = spot;
      if (!spot.shrub) {
        matrix.compose(p.set(spot.x, ground + h * 0.24, spot.z), quaternion.identity(), s.set(h * 0.055, h * 0.48, h * 0.055));
        this.trunks.setMatrixAt(t++, matrix);
      }
      const balls = spot.shrub ? 3 : 8;
      for (let i = 0; i < balls; i++) {
        const angle = (i / balls) * Math.PI * 2 + next() * 0.9;
        const spread = (i === 0 ? 0 : spot.shrub ? 0.42 : 0.17) * h;
        const y = spot.shrub ? h * 0.36 : h * (i === 0 ? 0.76 : 0.5 + next() * 0.32);
        const size = h * (spot.shrub ? 0.85 + next() * 0.3 : i === 0 ? 0.46 : 0.3 + next() * 0.13);
        quaternion.setFromAxisAngle(up, next() * Math.PI * 2);
        matrix.compose(p.set(spot.x + Math.cos(angle) * spread, ground + y, spot.z + Math.sin(angle) * spread), quaternion, s.set(size, size * 0.88, size));
        this.leaves.setMatrixAt(n, matrix);
        color.setHSL(0.245 + next() * 0.045, 0.24 + next() * 0.1, 0.3 + next() * 0.09);
        this.leaves.setColorAt(n, color);
        n++;
      }
    });
    this.leaves.count = n;
    this.trunks.count = t;
    this.leaves.instanceMatrix.needsUpdate = true;
    this.trunks.instanceMatrix.needsUpdate = true;
    if (this.leaves.instanceColor) this.leaves.instanceColor.needsUpdate = true;
    return true;
  }

  dispose(): void {
    for (const mesh of [this.leaves, this.trunks]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

/* -------------------------------------------------------------- surfaces */

export type Pattern = 'clay-tile' | 'flat-tile' | 'slate' | 'shingle' | 'seam' | 'wood' | 'solar';

interface PatternMaps {
  map: Texture;
  bump: Texture;
  bumpScale: number;
}

/** Roof coverings drawn in metres (polygon coordinates), rows aligned on the course spacing of the model. */
const ROOF_PATTERNS: Record<'clay-tile' | 'flat-tile' | 'slate' | 'shingle', { rows: number; cols: number; metres: number; vary: number; round: boolean; offset: boolean }> = {
  'clay-tile': { rows: 6, cols: 9, metres: 1.98, vary: 0.2, round: true, offset: false },
  'flat-tile': { rows: 6, cols: 7, metres: 1.98, vary: 0.14, round: false, offset: true },
  slate: { rows: 9, cols: 9, metres: 1.98, vary: 0.24, round: false, offset: true },
  shingle: { rows: 10, cols: 6, metres: 2, vary: 0.22, round: false, offset: true },
};

function roofPattern(kind: keyof typeof ROOF_PATTERNS): PatternMaps {
  const { rows, cols, metres, vary, round, offset } = ROOF_PATTERNS[kind];
  const size = 1024;
  const tint = canvas2d(size);
  const relief = canvas2d(size);
  if (tint.ctx && relief.ctx) {
    const next = random(4242 + rows * 7 + cols);
    const ch = size / rows;
    const cw = size / cols;
    relief.ctx.fillStyle = '#808080';
    relief.ctx.fillRect(0, 0, size, size);
    for (let r = 0; r < rows; r++) {
      const shift = offset && r % 2 === 1 ? cw / 2 : 0;
      for (let c = 0; c < cols; c++) {
        const base = 1 - vary / 2 + (next() - 0.5) * vary * 2 * 0.6 + vary * 0.3;
        const warm = (next() - 0.5) * vary * 40;
        const v = Math.max(0, Math.min(255, 232 * base));
        // The tile that crosses the right edge comes back on the left.
        for (const wrap of shift > 0 && c === cols - 1 ? [0, -size] : [0]) {
          const x = c * cw + shift + wrap;
          const y = r * ch;
          tint.ctx.fillStyle = `rgb(${v + warm},${v},${v - warm})`;
          tint.ctx.fillRect(x, y, cw + 1, ch + 1);
          if (round) {
            const g = tint.ctx.createLinearGradient(x, 0, x + cw, 0);
            g.addColorStop(0, 'rgba(0,0,0,.34)');
            g.addColorStop(0.22, 'rgba(0,0,0,0)');
            g.addColorStop(0.5, 'rgba(255,255,255,.16)');
            g.addColorStop(0.78, 'rgba(0,0,0,0)');
            g.addColorStop(1, 'rgba(0,0,0,.34)');
            tint.ctx.fillStyle = g;
            tint.ctx.fillRect(x, y, cw, ch);
            const b = relief.ctx.createLinearGradient(x, 0, x + cw, 0);
            b.addColorStop(0, '#202020');
            b.addColorStop(0.3, '#b8b8b8');
            b.addColorStop(0.5, '#ededed');
            b.addColorStop(0.7, '#b8b8b8');
            b.addColorStop(1, '#202020');
            relief.ctx.fillStyle = b;
            relief.ctx.fillRect(x, y, cw, ch);
          } else {
            tint.ctx.fillStyle = 'rgba(0,0,0,.42)';
            tint.ctx.fillRect(x, y, 3, ch);
            relief.ctx.fillStyle = '#303030';
            relief.ctx.fillRect(x, y, 4, ch);
          }
        }
      }
      // Shade under the lap of the upper row.
      const y = r * ch;
      const lap = tint.ctx.createLinearGradient(0, y, 0, y + ch * 0.35);
      lap.addColorStop(0, 'rgba(0,0,0,.38)');
      lap.addColorStop(1, 'rgba(0,0,0,0)');
      tint.ctx.fillStyle = lap;
      tint.ctx.fillRect(0, y, size, ch * 0.35);
    }
    for (let i = 0; i < 9000; i++) {
      const v = next() < 0.5 ? 0 : 255;
      tint.ctx.fillStyle = `rgba(${v},${v},${v},.06)`;
      tint.ctx.fillRect(next() * size, next() * size, 2 + next() * 3, 2 + next() * 3);
    }
  }
  return { map: repeating(tint.canvas, 1 / metres, true), bump: repeating(relief.canvas, 1 / metres, false), bumpScale: round ? 5 : 2 };
}

/** Wood grain running along the texture's length. Boxes stretch it over each board. */
function woodPattern(): PatternMaps {
  const size = 512;
  const tint = canvas2d(size);
  const relief = canvas2d(size);
  if (tint.ctx && relief.ctx) {
    const next = random(8080);
    tint.ctx.fillStyle = '#e9e9e9';
    tint.ctx.fillRect(0, 0, size, size);
    relief.ctx.fillStyle = '#909090';
    relief.ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 260; i++) {
      const y = next() * size;
      const dark = next() < 0.62;
      const wave = 2 + next() * 7;
      const phase = next() * 6;
      tint.ctx.strokeStyle = dark ? `rgba(70,60,50,${0.05 + next() * 0.14})` : `rgba(255,255,255,${0.05 + next() * 0.16})`;
      tint.ctx.lineWidth = 0.6 + next() * 2.4;
      tint.ctx.beginPath();
      for (let x = 0; x <= size; x += 16) tint.ctx.lineTo(x, y + Math.sin((x / size) * Math.PI * 2 + phase) * wave);
      tint.ctx.stroke();
    }
  }
  return { map: repeating(tint.canvas, 1, true), bump: repeating(relief.canvas, 1, false), bumpScale: 0 };
}

/** Monocrystalline panel: dark cells, thin grid, hint of blue. */
function solarPattern(): PatternMaps {
  const size = 512;
  const tint = canvas2d(size);
  const relief = canvas2d(size);
  if (tint.ctx && relief.ctx) {
    // Aluminium frame, white grid, dark blue cells with their fine silver lines.
    tint.ctx.fillStyle = '#c3cad2';
    tint.ctx.fillRect(0, 0, size, size);
    tint.ctx.fillStyle = '#51617d';
    tint.ctx.fillRect(7, 5, size - 14, size - 10);
    const cols = 6;
    const rows = 10;
    const w = (size - 22) / cols;
    const h = (size - 18) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 11 + c * w;
        const y = 9 + r * h;
        const g = tint.ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, '#2c4470');
        g.addColorStop(1, '#1c2f54');
        tint.ctx.fillStyle = g;
        tint.ctx.fillRect(x + 2.5, y + 2, w - 5, h - 4);
        tint.ctx.fillStyle = 'rgba(190,205,230,.28)';
        for (let k = 1; k < 4; k++) tint.ctx.fillRect(x + (w * k) / 4, y + 2, 1.2, h - 4);
      }
    }
    relief.ctx.fillStyle = '#808080';
    relief.ctx.fillRect(0, 0, size, size);
  }
  return { map: repeating(tint.canvas, 1, true), bump: repeating(relief.canvas, 1, false), bumpScale: 0 };
}

/** Patterns drawn on first use, shared by every material of a scene. */
export class PatternLibrary {
  private readonly maps = new Map<Pattern, PatternMaps>();

  get(kind: Pattern): PatternMaps | null {
    if (kind === 'seam') return null;
    let entry = this.maps.get(kind);
    if (!entry) {
      entry = kind === 'wood' ? woodPattern() : kind === 'solar' ? solarPattern() : roofPattern(kind);
      this.maps.set(kind, entry);
    }
    return entry;
  }

  dispose(): void {
    for (const { map, bump } of this.maps.values()) {
      map.dispose();
      bump.dispose();
    }
    this.maps.clear();
  }
}
