/**
 * Plants of the « studio » look: cards of drawn leaves around a dark heart, with the normals of the
 * whole volume, so that the light rolls over the crown and not over each card. One drawing and one
 * matter for everything that grows, trunks and grass included, and a few shapes, instanced.
 */
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import type { BufferAttribute, Scene, Texture } from 'three';
import type { GrassSpot } from '../layout/site';
import type { Land, SceneModel } from '../model/parts';
import { drawn, fill, now } from './patterns';
import type { Later } from './patterns';
import { random } from './random';
import { SitePlan, shadeStudio } from './shading';

type Box = SceneModel['bounds'];

/* --------------------------------------------------------------- leaves */

/** Quarters of the drawing: two sprigs, a finer one, and a dense wall of leaves without a hole. */
const QUARTERS: ReadonlyArray<readonly [number, number]> = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]];
const DENSE = 3;

/** Four sprigs of pale leaves; the tint comes from each plant. */
function sprigs(ctx: CanvasRenderingContext2D, next: () => number): void {
  const leaf = (x: number, y: number, angle: number, length: number, tone: number): void => {
    const [c, s] = [Math.cos(angle) * length, Math.sin(angle) * length];
    const v = Math.round(255 * tone);
    // Both halves, one of them turned a little away from the light.
    for (const side of [1, -1]) {
      ctx.fillStyle = side > 0 ? `rgb(${v},${v},${Math.round(v * 0.93)})` : 'rgba(0,0,0,.13)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + c * 0.42 + s * 0.36, y + s * 0.42 - c * 0.36, x + c, y + s);
      if (side > 0) ctx.quadraticCurveTo(x + c * 0.42 - s * 0.36, y + s * 0.42 + c * 0.36, x, y);
      ctx.fill();
    }
  };
  QUARTERS.forEach(([u, v], q) => {
    const [x0, y0] = [u * 512, v * 512];
    const dense = q === DENSE;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 2, y0 + 2, 252, 252);
    ctx.clip();
    if (dense) fill(ctx, '#6d6d64', x0, y0, 256, 256);
    const count = dense ? 180 : q === 2 ? 80 : 46;
    for (let i = 0; i < count; i++) {
      const angle = next() * Math.PI * 2;
      const far = Math.sqrt(next()) * 87;
      const x = dense ? next() * 256 : 128 + Math.cos(angle) * far;
      const y = dense ? next() * 256 : 128 + Math.sin(angle) * far * 0.92;
      const length = (dense ? 44 : q === 2 ? 36 : 54) * (0.8 + next() * 0.5);
      // The last leaves drawn are the ones in front: they get the light.
      leaf(x0 + x, y0 + y, dense ? next() * 6.3 : angle + (next() - 0.5) * 1.5, length, 0.74 + (i / count) * 0.18 + next() * 0.08);
    }
    ctx.restore();
  });
}

export const leafTexture = (size = 512, later: Later = now): Texture => drawn(size, 1, 515151, later, sprigs);

/** Matter of the plants: cut out of the drawing, smooth on its edges where the picture is antialiased. */
export class Foliage {
  readonly material: MeshStandardMaterial;
  private readonly map: Texture;

  constructor(plan: SitePlan = new SitePlan(), fine = true, later: Later = now) {
    this.map = leafTexture(fine ? 512 : 256, later);
    this.material = new MeshStandardMaterial({ map: this.map, roughness: 0.85, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: 2 });
    shadeStudio(this.material, { plan, matter: 'leaf', env: 0.5 });
  }

  dispose(): void {
    this.map.dispose();
    this.material.dispose();
  }
}

/* --------------------------------------------------------------- shapes */

/** Place in the quarter without a hole, from two numbers whose whole part does not count. */
const dense = (u: number, v: number): [number, number] => [0.56 + (u % 1) * 0.36, 0.06 + (v % 1) * 0.36];

class Shape {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];

  /** Adds a corner, returns its number. */
  corner(p: Vector3, n: Vector3, u: number, v: number, tone: number): number {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.color.push(tone, tone, tone);
    return this.position.length / 3 - 1;
  }

  /** One card of leaves, `out` telling where the volume it belongs to looks at that point. */
  card(at: Vector3, facing: Vector3, size: number, turn: number, quarter: number, tone: number, out: (p: Vector3) => Vector3): void {
    const u = new Vector3(0, 1, 0).cross(facing).normalize();
    const v = new Vector3().crossVectors(facing, u).normalize();
    const [c, s] = [Math.cos(turn) * size * 0.5, Math.sin(turn) * size * 0.5];
    const [qu, qv] = QUARTERS[quarter] ?? [0, 0];
    const [a = 0, b = 0, d = 0, e = 0] = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => {
      const p = at.clone().addScaledVector(u, x * c - y * s).addScaledVector(v, x * s + y * c);
      return this.corner(p, out(p), qu + (x + 1) * 0.25, 0.5 - qv + (y + 1) * 0.25, tone);
    });
    this.index.push(a, b, d, a, d, e);
  }

  /** Dark heart: hides what is behind the gaps between the leaves. */
  heart(geometry: BufferGeometry): void {
    const { position, normal } = geometry.attributes as Record<string, BufferAttribute>;
    const first = this.position.length / 3;
    for (let i = 0; position && normal && i < position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position, i);
      this.corner(p, new Vector3().fromBufferAttribute(normal, i), ...dense(i * 0.37, i * 0.61), 0.62 * (0.86 + 0.28 * p.y));
    }
    for (const i of geometry.index?.array ?? []) this.index.push(first + i);
  }

  /** One blade of grass, darker at its foot. */
  blade(points: readonly Vector3[], spot: number): void {
    this.index.push(...points.map((p, i) => this.corner(p, UP, ...dense(spot, spot * 7), i === 2 ? 1.75 : 1.3)));
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('color', new Float32BufferAttribute(this.color, 3));
    geometry.setIndex(this.index);
    return geometry;
  }
}

const UP = new Vector3(0, 1, 0);

/** Rounded volume of diameter 1, flatter underneath. */
export function bushGeometry(cards = 54): BufferGeometry {
  const shape = new Shape();
  const next = random(7331);
  shape.heart(new SphereGeometry(0.33, 8, 6));
  const out = (p: Vector3): Vector3 => new Vector3(p.x, p.y + 0.12, p.z).normalize();
  for (let i = 0; i < cards; i++) {
    const y = 1 - ((i + 0.5) / cards) * 1.72;
    const ring = Math.sqrt(1 - Math.min(1, y * y));
    const angle = i * 2.399963 + next() * 0.6;
    const way = new Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring);
    const at = way.clone().multiplyScalar(0.3 + next() * 0.09);
    const facing = way.add(new Vector3(next() - 0.5, next() - 0.3, next() - 0.5).multiplyScalar(1.3)).normalize();
    shape.card(at, facing, 0.38 + next() * 0.12, next() * 6.3, next() < 0.5 ? 0 : 1, Math.min(1, (0.82 + 0.3 * at.y) * (0.86 + next() * 0.24)), out);
  }
  return shape.build();
}

/** Block of clipped hedge filling the unit cube, open underneath. */
export function hedgeGeometry(): BufferGeometry {
  const shape = new Shape();
  const next = random(9009);
  shape.heart(new BoxGeometry(0.86, 0.86, 0.86));
  for (const [x, y, z] of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0]] as const) {
    const n = new Vector3(x, y, z);
    const u = x === 0 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    const v = y === 0 ? UP : new Vector3(0, 0, 1);
    const out = (q: Vector3): Vector3 => n.clone().multiplyScalar(0.8).add(q).normalize();
    for (let k = 0; k < 9; k++) {
      const at = n.clone().multiplyScalar(0.44).addScaledVector(u, ((k % 3) - 1) * 0.33 + (next() - 0.5) * 0.12).addScaledVector(v, (Math.floor(k / 3) - 1) * 0.33 + (next() - 0.5) * 0.12);
      const facing = n.clone().add(new Vector3(next() - 0.5, next() - 0.4, next() - 0.5).multiplyScalar(0.9)).normalize();
      shape.card(at, facing, 0.44 + next() * 0.1, next() * 6.3, 2, (0.9 + 0.2 * at.y) * (0.88 + next() * 0.2), out);
    }
  }
  return shape.build();
}

/** Seven blades, a unit high, leaning outwards. */
function tuftGeometry(): BufferGeometry {
  const shape = new Shape();
  const next = random(4711);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + next();
    const lean = 0.2 + next() * 0.5;
    const root = 0.1 + next() * 0.22;
    const at = (far: number, y: number, aside: number): Vector3 => new Vector3(Math.cos(angle) * far - Math.sin(angle) * aside, y, Math.sin(angle) * far + Math.cos(angle) * aside);
    shape.blade([at(root, -0.05, 0.075), at(root, -0.05, -0.075), at(root + lean, 0.6 + next() * 0.4, 0)], next());
  }
  return shape.build();
}

/** Trunks and branches, a unit high: a thin slice of the drawing, stretched upwards, makes the furrows of the bark. */
function limbGeometry(): BufferGeometry {
  const geometry = new CylinderGeometry(0.3, 0.5, 1, 7, 1, true);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...dense(uv.getX(i) * 0.6, uv.getY(i) * 0.07));
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(uv.count * 3).fill(1.3), 3));
  return geometry;
}

/** Meshes of one plant matter, filled one after the other. */
function grown(scene: Scene, geometry: BufferGeometry, { material }: Foliage, room: number, casts: boolean): InstancedMesh<BufferGeometry, MeshStandardMaterial> {
  const mesh = new InstancedMesh(geometry, material, room);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  // From the start: with or without tints, the graphics card needs two different programs.
  mesh.setColorAt(0, new Color());
  scene.add(mesh);
  return mesh;
}

function show(mesh: InstancedMesh, count: number): void {
  mesh.count = count;
  mesh.visible = count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/* ----------------------------------------------------------------- trees */

export interface TreeSpot {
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

/** Trees and shrubs of a block of land: in the far corners of the usual point of view, on what is left free. */
export function landSpots({ min, max }: Land, height: number, azimuth = 30): TreeSpot[] {
  const h = Math.min(5.4, Math.max(2.6, height * 0.8));
  const side = azimuth < -10 ? -1 : 1;
  const at = (fromLeft: number, fromBack: number, size: number, shrub: boolean): TreeSpot => ({ x: side > 0 ? min[0] + fromLeft : max[0] - fromLeft, z: min[1] + fromBack, height: size, shrub });
  const [w, d] = [max[0] - min[0], max[1] - min[1]];
  return [
    at(1.15, 1.2, h, false),
    at(1, d * 0.42, h * 0.62, false),
    at(0.85, d * 0.42 + 1.3, 0.95, true),
    at(1.1, d * 0.42 + 2.2, 0.68, true),
    at(w - 0.75, 0.8, 1.05, true),
    at(w - 1.6, 0.7, 0.75, true),
  ];
}

export class StudioTrees {
  private readonly leaves: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly limbs: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly own: Foliage | null;
  private key = '';

  constructor(
    private readonly scene: Scene,
    foliage?: Foliage,
  ) {
    this.own = foliage ? null : new Foliage();
    const matter = foliage ?? (this.own as Foliage);
    this.leaves = grown(scene, bushGeometry(), matter, 80, true);
    this.limbs = grown(scene, limbGeometry(), matter, 40, true);
  }

  /** Returns true when the trees moved. */
  sync(bounds: Box, ground: number, shown: boolean, azimuth?: number, land?: Land | null): boolean {
    // Rounded: the trees do not shiver while a slider moves by a few centimetres.
    const round = (v: number): number => Math.round(v * 2) / 2;
    const box: Box = { min: [round(bounds.min[0]), 0, round(bounds.min[2])], max: [round(bounds.max[0]), round(bounds.max[1]), round(bounds.max[2])] };
    const key = shown ? `${box.min.join()};${box.max.join()};${ground};${azimuth ?? ''};${land ? `${land.min.join()};${land.max.join()}` : ''}` : 'none';
    if (key === this.key) return false;
    this.key = key;
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const s = new Vector3();
    const color = new Color();
    const bark = new Color('#8d8071');
    let n = 0;
    let t = 0;
    const limb = (from: Vector3, to: Vector3, width: number): void => {
      const way = to.clone().sub(from);
      const length = way.length();
      quaternion.setFromUnitVectors(UP, way.normalize());
      matrix.compose(from.clone().addScaledVector(way, length / 2), quaternion, s.set(width, length, width));
      this.limbs.setMatrixAt(t, matrix);
      this.limbs.setColorAt(t++, bark);
    };
    (shown ? (land ? landSpots(land, box.max[1], azimuth) : treeSpots(box, azimuth)) : []).forEach((spot, index) => {
      const next = random(977 + index * 131);
      const { height: h } = spot;
      const root = new Vector3(spot.x, ground, spot.z);
      const fork = new Vector3(spot.x + (next() - 0.5) * 0.06 * h, ground + h * 0.36, spot.z + (next() - 0.5) * 0.06 * h);
      if (!spot.shrub) limb(root, fork, h * 0.05);
      const hue = 0.225 + next() * 0.045;
      const balls = spot.shrub ? 3 : 9;
      for (let i = 0; i < balls; i++) {
        const angle = (i / (balls - 1)) * Math.PI * 2 + next() * 0.7;
        // The crown is wider at mid height, with one bush at its heart and one on its top.
        const level = spot.shrub ? 0.4 : i === 0 ? 0.62 : i === 1 ? 0.86 : 0.46 + ((i % 3) / 2) * 0.27 + (next() - 0.5) * 0.06;
        const spread = h * (spot.shrub ? (i === 0 ? 0 : 0.42) : i < 2 ? 0.02 : 0.215 - Math.abs(level - 0.58) * 0.32);
        const size = h * (spot.shrub ? 0.95 + next() * 0.35 : i === 0 ? 0.5 : i === 1 ? 0.3 : 0.33 + next() * 0.1);
        const at = new Vector3(spot.x + Math.cos(angle) * spread, ground + h * level, spot.z + Math.sin(angle) * spread);
        if (!spot.shrub && i > 1 && i % 2 === 0) limb(fork, at, h * 0.02);
        quaternion.setFromAxisAngle(UP, next() * Math.PI * 2);
        matrix.compose(at, quaternion, s.set(size, size * 0.86, size));
        this.leaves.setMatrixAt(n, matrix);
        this.leaves.setColorAt(n++, color.setHSL(hue + (next() - 0.5) * 0.02, 0.36 + next() * 0.08, 0.4 + next() * 0.07));
      }
    });
    show(this.leaves, n);
    show(this.limbs, t);
    return true;
  }

  dispose(): void {
    for (const mesh of [this.leaves, this.limbs]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.own?.dispose();
  }
}

/* ----------------------------------------------------------------- grass */

/** Blades along the edges of what is built, and here and there on the lawn. */
export class StudioGrass {
  private readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;

  constructor(
    private readonly scene: Scene,
    foliage: Foliage,
    readonly max: number,
  ) {
    this.mesh = grown(scene, tuftGeometry(), foliage, max, false);
  }

  sync(spots: readonly GrassSpot[], color: string): void {
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const base = new Color(color);
    const tint = new Color();
    const p = new Vector3();
    const s = new Vector3();
    const count = Math.min(this.max, spots.length);
    for (let i = 0; i < count; i++) {
      const { x, y, z, size, turn } = spots[i] as GrassSpot;
      this.mesh.setMatrixAt(i, matrix.compose(p.set(x, y, z), quaternion.setFromAxisAngle(UP, turn), s.setScalar(size)));
      this.mesh.setColorAt(i, tint.copy(base).multiplyScalar(0.86 + ((turn * 7.3) % 1) * 0.22));
    }
    show(this.mesh, count);
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
