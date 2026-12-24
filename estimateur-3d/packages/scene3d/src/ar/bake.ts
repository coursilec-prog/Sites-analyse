/**
 * From a scene description to a few plain meshes, one per matter: what the viewers of the phones can
 * read. Instances are unrolled, the texture coordinates that the graphics card computes are computed
 * here, and the origin comes to the middle of the product, on the ground.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedMesh, Matrix3, Matrix4, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Scene, Vector2, Vector3 } from 'three';
import type { Object3D, Texture } from 'three';
import type { MaterialSpec, SceneModel } from '../model/parts';
import { boxFrom } from '../model/parts';
import { leafTexture } from '../three/foliage';
import { PartRenderer } from '../three/part-renderer';
import type { Way } from '../three/shading';
import type { StudioGround } from '../three/studio';
import { PLANTED, surfaceOf } from '../three/surfaces';
import { canvas2d, tinted } from './paint';
import type { Product } from './product';
import { tableScale } from './product';

/** The « studio » finishes need a lawn to lay; the one of the client is already there. */
const NO_LAWN = { dress: () => undefined } as unknown as StudioGround;

/** A drawing laid over the plan of a horizontal polygon (the water of a pool). */
export interface Drawing {
  map: HTMLCanvasElement | null;
  normalMap: HTMLCanvasElement | null;
  /** Rectangle of the plan covered by the drawing, in scene coordinates. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface BakeOptions {
  /** Largest side of the textures, in pixels. */
  textureSize: number;
  /** Height of the scene that becomes the ground. Default: the lowest point. */
  floor?: number;
  /** Keeps what lies under the ground (the basin of a pool); it is flattened otherwise. */
  underground?: boolean;
  drawings?: Record<string, Drawing>;
}

export interface Baked {
  /** Centred on the origin, standing on y = 0, in metres of the real world. */
  group: Group;
  /** 1 at real size, 25 for a model at 1/25. */
  denominator: number;
  /** Real size of the product, in metres, without the plate of a scale model. */
  size: { x: number; y: number; z: number };
  /** Point of the scene brought to the origin. */
  origin: { x: number; y: number; z: number };
  triangles: number;
  dispose(): void;
}

/* ------------------------------------------------------------- geometry */

/** Triangles of one matter. Equal vertices are shared: a USDZ file writes them out as text. */
class Sheet {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly index: number[] = [];
  private readonly seen = new Map<string, number>();

  vertex(p: Vector3, n: Vector3, u: number, v: number): void {
    const key = [p.x, p.y, p.z, n.x, n.y, n.z, u, v].map((value) => Math.round(value * 1e4)).join();
    let at = this.seen.get(key);
    if (at === undefined) {
      at = this.position.length / 3;
      this.seen.set(key, at);
      this.position.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      this.uv.push(u, v);
    }
    this.index.push(at);
  }

  /** Texture coordinates of a drawing seen from above. */
  lay({ x0, x1, z0, z1 }: Drawing): void {
    for (let i = 0; i < this.uv.length / 2; i++) {
      this.uv[i * 2] = ((this.position[i * 3] ?? 0) - x0) / (x1 - x0);
      this.uv[i * 2 + 1] = (z1 - (this.position[i * 3 + 2] ?? 0)) / (z1 - z0);
    }
  }

  geometry(textured: boolean): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    if (textured) geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    geometry.setIndex(this.index);
    return geometry;
  }
}

const fract = (v: number): number => v - Math.floor(v);

/**
 * How the scene lays the drawing of a matter on the parts it is made of: the names of `Way` in
 * three/shading.ts. `round`: leaves over a ball.
 */
export type Layout = keyof typeof Way | 'round';

export function layoutOf(id: string, spec: MaterialSpec): Layout {
  if (PLANTED.test(id)) return 'corner';
  const { pattern, across } = surfaceOf(id, spec);
  return pattern === 'wood' ? 'board' : pattern === 'solar' || pattern === 'gloss' ? 'face' : pattern && !across ? 'corner' : 'across';
}

/** Two pseudo-random numbers of a place, 0 to 1: `partSeed` in three/shading.ts. */
function seedOf({ x, y, z }: Vector3): Vector2 {
  const at = (v: number): number => Math.floor(v * 50 + 0.5);
  const seed = Math.sin(at(x) * 26.651 + at(y) * 8.233 + at(z) * 47.719);
  return new Vector2(fract(seed * 397.585), fract(seed * 114.731));
}

/** Tone of a board among its neighbours, 0 to 1. */
export const toneOf = (place: Vector3): number => seedOf(place).x;

/** A part of the scene: its size, its place and its rotation. */
export interface Placed {
  size: Vector3;
  place: Vector3;
  turn: Matrix4;
}

/**
 * Coordinates of the drawing on a stretched unit shape: the JavaScript twin of `VERTEX_UV` in
 * three/shading.ts, compared with it by a test. `point`: the vertex, once the part is in its place.
 */
export function layUv(uv: Vector2, normal: Vector3, { size, place, turn }: Placed, point: Vector3, layout: Layout): void {
  const facing = Math.abs(normal.x) > 0.5 ? 'x' : Math.abs(normal.y) > 0.5 ? 'y' : 'z';
  if (layout === 'face') return;
  if (layout === 'round') {
    uv.multiply(new Vector2(Math.PI * size.x, (Math.PI / 2) * size.y));
    return;
  }
  if (layout === 'across') {
    const q = point.clone().applyMatrix4(turn.clone().transpose());
    uv.set(facing === 'x' ? q.z : q.x, facing === 'y' ? q.z : q.y);
    return;
  }
  const side = new Vector2(facing === 'x' ? size.z : size.x, facing === 'y' ? size.z : size.y);
  uv.multiply(side);
  if (layout === 'corner') return;
  if (side.y > side.x) uv.set(uv.y, uv.x);
  uv.x *= 0.45;
  uv.addScaledVector(seedOf(place), 7);
}

interface Extent {
  min: [number, number, number];
  max: [number, number, number];
}

type Axis = 0 | 1 | 2;

/** Nearer than this (m), what stands in front of a face leaves it in the dark: joints between two boards, two doors. */
const JOINT = 0.012;
/** Light that is left there. The scene finds it by shading its edges; the phones would show pale joints, or none. */
const JOINT_LIGHT = 0.3;

const extentAt = (p: ArrayLike<number>, s: ArrayLike<number>): Extent => {
  const side = (way: number): [number, number, number] => [0, 1, 2].map((i) => (p[i] ?? 0) + (way * (s[i] ?? 0)) / 2) as [number, number, number];
  return { min: side(-1), max: side(1) };
};

/** Whether the face of a straight box that looks one `way` (1 or -1) along an axis has others against it, almost all over. */
export function inJoint({ min, max }: Extent, axis: Axis, way: number, others: readonly Extent[]): boolean {
  const [u, v] = [((axis + 1) % 3) as Axis, ((axis + 2) % 3) as Axis];
  let hidden = 0;
  for (const other of others) {
    const [near, far] = way > 0 ? [other.min[axis] - max[axis], other.max[axis] - max[axis]] : [min[axis] - other.max[axis], min[axis] - other.min[axis]];
    if (near > JOINT || far < 1e-4) continue;
    const shared = (i: Axis): number => Math.max(0, Math.min(max[i], other.max[i]) - Math.max(min[i], other.min[i]));
    hidden += shared(u) * shared(v);
  }
  return hidden > 0.75 * (max[u] - min[u]) * (max[v] - min[v]);
}

/** Where the faces of the joints go, and the straight boxes they are looked for between. */
interface Joints {
  sheet: Sheet;
  boxes: readonly Extent[];
}

/** Adds a part to the triangles of its matter. `part`: its own matrix, `frame`: the one of what holds it. */
function unroll(sheet: Sheet, geometry: BufferGeometry, part: Matrix4, frame: Matrix4, texture: Texture | null, layout: Layout, joints: Joints | null): void {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const normal = geometry.getAttribute('normal') as BufferAttribute;
  const uv = geometry.getAttribute('uv') as BufferAttribute | undefined;
  const size = new Vector3().setFromMatrixScale(part);
  if (Math.min(size.x, size.y, size.z) < 1e-5) return;
  const placed: Placed = { size, place: new Vector3().setFromMatrixPosition(part), turn: new Matrix4().extractRotation(part) };
  const normalMatrix = new Matrix3().getNormalMatrix(new Matrix4().multiplyMatrices(frame, part));
  const straight = geometry.type === 'BoxGeometry' && part.elements.every((v, i) => i % 5 === 0 || i > 11 || v === 0);
  const box = extentAt(placed.place.toArray(), size.toArray());
  const dark = joints && straight ? ([0, 1, 2] as const).map((axis) => [-1, 1].map((way) => inJoint(box, axis, way, joints.boxes))) : [];
  const points: Vector3[] = [];
  const normals: Vector3[] = [];
  const uvs: Vector2[] = [];
  const sheets: Sheet[] = [];
  for (let i = 0; i < position.count; i++) {
    const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(part);
    const n = new Vector3().fromBufferAttribute(normal, i);
    const t = uv && texture ? new Vector2().fromBufferAttribute(uv, i) : new Vector2();
    sheets.push(joints && n.toArray().some((v, axis) => v && dark[axis]?.[v > 0 ? 1 : 0]) ? joints.sheet : sheet);
    if (texture) {
      layUv(t, n, placed, p, layout);
      t.applyMatrix3(texture.matrix);
    }
    points.push(p.applyMatrix4(frame));
    normals.push(n.applyMatrix3(normalMatrix).normalize());
    uvs.push(t);
  }
  // The pattern repeats: whole turns are dropped, for the sake of the precision of the phones.
  const u0 = Math.floor(Math.min(...uvs.map((t) => t.x)));
  const v0 = Math.floor(Math.min(...uvs.map((t) => t.y)));
  const index = geometry.getIndex();
  const count = index ? index.count : position.count;
  for (let i = 0; i < count; i++) {
    const at = index ? index.getX(i) : i;
    const [p, n, t] = [points[at], normals[at], uvs[at]];
    if (p && n && t) sheets[at]?.vertex(p, n, t.x - u0, t.y - v0);
  }
}

/* -------------------------------------------------------------- matters */

function repeating(canvas: HTMLCanvasElement, colour: boolean): Texture {
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  if (colour) texture.colorSpace = SRGBColorSpace;
  texture.userData.mimeType = 'image/jpeg';
  return texture;
}

/** Normal map with the strength of the material drawn in: the phones only read it at full strength. */
function calmed(image: CanvasImageSource & { width: number; height: number }, strength: number): HTMLCanvasElement | null {
  const copy = canvas2d(image.width, image.height);
  if (!copy) return null;
  copy.ctx.fillStyle = 'rgb(128,128,255)';
  copy.ctx.fillRect(0, 0, image.width, image.height);
  copy.ctx.globalAlpha = Math.min(1, strength);
  copy.ctx.drawImage(image, 0, 0);
  return copy.canvas;
}

/** Wall of leaves over the hedges and the crowns, which are plain volumes here: one tile every 0.7 m. */
function foliage(): Texture {
  const sprigs = leafTexture();
  const drawing = sprigs.image as HTMLCanvasElement;
  const half = drawing.width / 2;
  const tile = canvas2d(half, half);
  // Bottom right quarter of the drawing, the one without a hole.
  tile?.ctx.drawImage(drawing, half + 2, half + 2, half - 4, half - 4, 0, 0, half, half);
  sprigs.dispose();
  const texture = new CanvasTexture(tile?.canvas ?? drawing);
  texture.repeat.setScalar(1 / 0.7);
  return texture;
}

/** Same finish as in the scene, with nothing left for a viewer to compute: no transmission, no tinted texture. */
function finish(id: string, spec: MaterialSpec, source: MeshStandardMaterial, pattern: Texture | null, tone: number, options: BakeOptions): MeshStandardMaterial {
  const color = source.color.clone().multiplyScalar(tone);
  // The scene shows a dim room behind the panes: a darker mirror stands for it.
  if (surfaceOf(id, spec).matter === 'pane') color.multiplyScalar(0.5);
  const material = new MeshStandardMaterial({ color, roughness: source.roughness, metalness: source.metalness });
  material.name = id;
  if (spec.kind === 'emissive') material.emissive.copy(color);
  if (spec.kind === 'glass' || spec.kind === 'translucent') {
    // Sheets are thin boxes: the scene draws both faces, the phones only the one that looks at them.
    const opacity = source.transparent ? source.opacity : spec.opacity ?? 0.28;
    material.opacity = spec.kind === 'glass' ? opacity : 1 - (1 - opacity) ** 2;
    material.transparent = true;
    material.depthWrite = false;
  }
  const drawing = options.drawings?.[id];
  const image = pattern?.image as HTMLCanvasElement | undefined;
  const map = drawing ? drawing.map : image && tinted(image, color, options.textureSize);
  if (map) {
    material.map = repeating(map, true);
    material.color = new Color(1, 1, 1);
  }
  const waves = source.normalMap?.image as HTMLCanvasElement | undefined;
  const normalMap = drawing ? drawing.normalMap : waves && calmed(waves, source.normalScale.x);
  if (normalMap) material.normalMap = repeating(normalMap, false);
  return material;
}

/* ----------------------------------------------------------------- bake */

interface Matter {
  spec: MaterialSpec;
  material: MeshStandardMaterial;
  sheet: Sheet;
}

/** Boards of one matter are sorted into this many tones. */
const TONES = 3;

function collect(model: SceneModel, options: BakeOptions, realSize = false): Matter[] {
  // Too thin to be seen on a scale model.
  const boxes = realSize ? model.parts.filter(({ shape, r }) => shape === 'box' && !r).map(({ p, s }) => extentAt(p, s)) : [];
  const scene = new Scene();
  const renderer = new PartRenderer(scene, true, NO_LAWN);
  const out: Matter[] = [];
  const matrix = new Matrix4();
  for (const [id, spec] of Object.entries(model.materials)) {
    const parts = model.parts.filter((part) => part.mat === id);
    const polys = model.polys.filter((poly) => poly.mat === id);
    if (!parts.length && !polys.length) continue;
    // One matter at a time: whatever is visible then is made of it.
    renderer.sync({ ...model, parts, polys });
    const meshes: Mesh[] = [];
    scene.traverse((object: Object3D) => {
      if (object instanceof Mesh && object.visible) meshes.push(object);
    });
    const [first] = meshes;
    if (!first) continue;
    const material = first.material as MeshStandardMaterial;
    const pattern = PLANTED.test(id) ? foliage() : material.map;
    const texture = pattern ?? material.normalMap;
    texture?.updateMatrix();
    const layout = layoutOf(id, spec);
    const spread = surfaceOf(id, spec).tone ?? 0;
    const sheets = Array.from({ length: spread ? TONES : 1 }, () => new Sheet());
    // What the model calls a joint already has the colour of one.
    const joints = boxes.length && !id.includes('joint') ? { sheet: new Sheet(), boxes } : null;
    for (const mesh of meshes) {
      mesh.updateMatrix();
      const ball = PLANTED.test(id) && mesh.geometry.type === 'SphereGeometry';
      for (let i = 0; i < (mesh instanceof InstancedMesh ? mesh.count : 1); i++) {
        if (mesh instanceof InstancedMesh) mesh.getMatrixAt(i, matrix);
        else matrix.identity();
        const tone = Math.min(sheets.length - 1, Math.floor(toneOf(new Vector3().setFromMatrixPosition(matrix)) * sheets.length));
        const sheet = sheets[tone];
        if (sheet) unroll(sheet, mesh.geometry, matrix, mesh.matrix, texture, ball ? 'round' : layout, joints);
      }
    }
    const drawing = options.drawings?.[id];
    sheets.forEach((sheet, i) => {
      if (!sheet.index.length) return;
      if (drawing) sheet.lay(drawing);
      const tone = 1 + spread * ((i + 0.5) / sheets.length - 0.5);
      out.push({ spec, material: finish(id, spec, material, pattern, tone, options), sheet });
    });
    if (joints?.sheet.index.length) {
      const shade = new MeshStandardMaterial({ color: material.color.clone().multiplyScalar(JOINT_LIGHT), roughness: 1 });
      shade.name = `${id}-shade`;
      out.push({ spec, material: shade, sheet: joints.sheet });
    }
    if (pattern !== material.map) pattern?.dispose();
  }
  renderer.dispose();
  return out;
}

function extentOf(matters: readonly Matter[]): Extent {
  const out: Extent = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const { sheet } of matters) {
    sheet.position.forEach((v, i) => {
      const axis = (i % 3) as 0 | 1 | 2;
      out.min[axis] = Math.min(out.min[axis], v);
      out.max[axis] = Math.max(out.max[axis], v);
    });
  }
  return out;
}

/** Board under a scale model, with a sheet of grass when it is a house. */
function plate(model: SceneModel, extent: Extent, denominator: number, garden: boolean): SceneModel {
  const { min, max } = extent;
  const board = 0.014 * denominator;
  const grass = 0.002 * denominator;
  const slab = (mat: string, margin: number, top: number, thickness: number) =>
    boxFrom(mat, [min[0] - margin, top - thickness, min[2] - margin], [max[0] - min[0] + 2 * margin, thickness, max[2] - min[2] + 2 * margin]);
  const top = min[1] - 0.0002 * denominator;
  return {
    ...model,
    parts: garden ? [slab('ar-grass', 0.012 * denominator, top, grass), slab('ar-board', 0.02 * denominator, top - grass, board)] : [slab('ar-board', 0.012 * denominator, top, board)],
    polys: [],
    materials: {
      'ar-grass': { kind: 'solid', color: '#a3b884', roughness: 1, receiveShadow: true },
      'ar-board': { kind: 'solid', color: '#d9c7a8', roughness: 0.8, castShadow: true, receiveShadow: true, surface: 'wood' },
    },
  };
}

export function bake(product: Product, options: BakeOptions): Baked {
  const { model, mode } = product;
  const matters = collect(model, options, mode === 'real');
  if (!matters.length) throw new Error('scene3d: nothing to place');
  const extent = extentOf(matters);
  const size = { x: extent.max[0] - extent.min[0], y: extent.max[1] - Math.max(extent.min[1], options.floor ?? -Infinity), z: extent.max[2] - extent.min[2] };
  const denominator = mode === 'table' ? tableScale(Math.max(size.x, size.z)) : 1;
  if (mode === 'table') matters.push(...collect(plate(model, extent, denominator, product.params.preset !== 'bathroom'), options));

  const origin = {
    x: (extent.min[0] + extent.max[0]) / 2,
    y: options.floor ?? extentOf(matters).min[1],
    z: (extent.min[2] + extent.max[2]) / 2,
  };
  // A house drawn from another side (solar panels facing west) comes with that side to the front.
  const turn = -Math.round(((model.view?.azimuth ?? 30) - 30) / 90) * (Math.PI / 2);
  const [c, s] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
  const group = new Group();
  let triangles = 0;
  for (const { spec, material, sheet } of matters) {
    const { position, normal } = sheet;
    for (let i = 0; i < position.length; i += 3) {
      const x = ((position[i] ?? 0) - origin.x) / denominator;
      const height = ((position[i + 1] ?? 0) - origin.y) / denominator;
      const y = options.underground ? height : Math.max(0, height);
      const z = ((position[i + 2] ?? 0) - origin.z) / denominator;
      [position[i], position[i + 1], position[i + 2]] = [x * c + z * s, y, -x * s + z * c];
      const [nx, nz] = [normal[i] ?? 0, normal[i + 2] ?? 0];
      [normal[i], normal[i + 2]] = [nx * c + nz * s, -nx * s + nz * c];
    }
    const mesh = new Mesh(sheet.geometry(Boolean(material.map ?? material.normalMap)), material);
    mesh.name = material.name;
    mesh.castShadow = spec.castShadow ?? false;
    mesh.receiveShadow = spec.receiveShadow ?? false;
    // Sheets last, in the order of the scene.
    mesh.renderOrder = material.transparent ? 2 : 0;
    triangles += sheet.index.length / 3;
    group.add(mesh);
  }
  return {
    group,
    denominator,
    size,
    origin,
    triangles,
    dispose() {
      group.traverse((object: Object3D) => {
        if (!(object instanceof Mesh)) return;
        const material = object.material as MeshStandardMaterial;
        object.geometry.dispose();
        for (const texture of [material.map, material.normalMap]) texture?.dispose();
        material.dispose();
      });
    },
  };
}
