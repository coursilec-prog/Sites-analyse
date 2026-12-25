import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FrontSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Path,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferAttribute, Object3D, Texture } from 'three';
import type { MaterialSpec, Part, PartShape, PolyPart, SceneModel, Vec3 } from '../model/parts';
import { siteShade } from '../layout/site';
import type { Piece } from '../staging/layers';
import type { Staging } from '../staging/staging';
import { passed, standOf } from '../staging/works';
import type { Move, Stand } from '../staging/works';
import { Foliage, bushGeometry, hedgeGeometry } from './foliage';
import { PatternLibrary, now } from './patterns';
import type { Later } from './patterns';
import { SitePlan, Way, shadeStudio } from './shading';
import type { StudioGround } from './studio';
import { STUDIO_LAWN } from './studio';
import { BOARDS, LAWNS, PLANTED, layInMetres, surfaceOf } from './surfaces';

/** Right-triangle prism, see `PartShape` in model/parts.ts. */
function wedgeGeometry(): BufferGeometry {
  const a = [-0.5, -0.5];
  const b = [0.5, -0.5];
  const c = [-0.5, 0.5];
  const v = (p: number[], z: number): number[] => [p[0] ?? 0, p[1] ?? 0, z];
  const tris: number[][] = [
    // front (+Z) and back (−Z) caps
    v(a, 0.5), v(b, 0.5), v(c, 0.5),
    v(a, -0.5), v(c, -0.5), v(b, -0.5),
    // bottom (−Y)
    v(a, -0.5), v(b, -0.5), v(b, 0.5),
    v(a, -0.5), v(b, 0.5), v(a, 0.5),
    // vertical side (−X)
    v(a, -0.5), v(a, 0.5), v(c, 0.5),
    v(a, -0.5), v(c, 0.5), v(c, -0.5),
    // hypotenuse
    v(b, -0.5), v(c, -0.5), v(c, 0.5),
    v(b, -0.5), v(c, 0.5), v(b, 0.5),
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(tris.flat(), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(tris.flatMap((p) => [(p[0] ?? 0) + 0.5, (p[1] ?? 0) + 0.5]), 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** Fine luminance noise, used as a colour map on stucco walls. Deterministic. */
function stuccoTexture(): Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(size, size);
    let seed = 1234567;
    for (let i = 0; i < size * size; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = 238 + ((seed >>> 24) % 18);
      image.data[i * 4] = v;
      image.data[i * 4 + 1] = v;
      image.data[i * 4 + 2] = v;
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(10, 5);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Sand with scattered pebbles, used as a colour map on gravel and exposed-aggregate concrete. Deterministic. */
function aggregateTexture(): Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(size, size);
    let seed = 7654321;
    const next = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const paint = (i: number, v: number): void => {
      image.data[i * 4] = v;
      image.data[i * 4 + 1] = v;
      image.data[i * 4 + 2] = v;
      image.data[i * 4 + 3] = 255;
    };
    for (let i = 0; i < size * size; i++) paint(i, 214 + Math.floor(next() * 41));
    for (let k = 0; k < 1400; k++) {
      const x = Math.floor(next() * size);
      const y = Math.floor(next() * size);
      const v = next() < 0.65 ? 150 + Math.floor(next() * 45) : 255;
      const r = next() < 0.6 ? 1 : 2;
      for (let dy = 0; dy < r; dy++) for (let dx = 0; dx < r; dx++) paint(((y + dy) % size) * size + ((x + dx) % size), v);
    }
    ctx.putImageData(image, 0, 0);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Gentle swell as a tileable normal map, for water surfaces. Deterministic. */
function rippleTexture(): Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(size, size);
    const tau = 2 * Math.PI;
    // Sum of waves with whole periods over the tile, so that it repeats seamlessly.
    const waves: Array<[number, number, number]> = [[2, 1, 0.5], [-1, 3, 0.35], [5, 4, 0.12], [-4, 7, 0.08], [9, -2, 0.05]];
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        let dx = 0;
        let dy = 0;
        for (const [fx, fy, amplitude] of waves) {
          const slope = tau * amplitude * Math.cos(tau * ((fx * i) / size + (fy * j) / size));
          dx += slope * fx;
          dy += slope * fy;
        }
        const nx = -dx * 0.035;
        const ny = -dy * 0.035;
        const length = Math.hypot(nx, ny, 1);
        const k = (j * size + i) * 4;
        image.data[k] = Math.round((nx / length / 2 + 0.5) * 255);
        image.data[k + 1] = Math.round((ny / length / 2 + 0.5) * 255);
        image.data[k + 2] = Math.round((1 / length / 2 + 0.5) * 255);
        image.data[k + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  // Polygon texture coordinates are in metres: one tile every 2.5 m.
  texture.repeat.set(0.4, 0.4);
  return texture;
}

/** Shapes drawn from cards of leaves in the « studio » look, on top of those of the models. */
type Shape3d = PartShape | 'bush' | 'hedge';

/**
 * A scene that is only looked at: contact shades filled at every `sync`, plants with their leaves, and
 * parts of the same matter drawn together whatever their material. Nearly all of them share one
 * program, which is what a first image waits for on a phone.
 */
export class Live {
  readonly foliage: Foliage;

  /** `fine`: drawings for a large screen. `later`: when they are made. */
  constructor(
    readonly plan: SitePlan = new SitePlan(),
    readonly fine = true,
    readonly later: Later = now,
  ) {
    this.foliage = new Foliage(plan, fine, later);
  }

  dispose(): void {
    this.foliage.dispose();
    this.plan.dispose();
  }
}

/** What one instance draws: a part, an outline, or a block of a hedge. */
type Drawn = Pick<Part, 'mat' | 'p' | 's' | 'r'>;

interface Slot {
  mesh: InstancedMesh;
  capacity: number;
  /** Its geometry is an outline of the model. */
  own: boolean;
  /** What it draws, and the pieces of the model behind. */
  parts: readonly Drawn[];
  of: readonly Piece[];
}

interface MaterialEntry {
  material: MeshStandardMaterial;
  signature: string;
}

/** Colour and finish of a material id in a live scene. */
interface Look {
  /** Name shared by the materials that are drawn together. */
  batch: string;
  casts: boolean;
  color: Color;
  finish: readonly [number, number, number, number];
}

/** Parts drawn together: one material and one shape. */
interface Batch {
  material: MeshStandardMaterial;
  spec: MaterialSpec;
  look: Look | null;
  shape: Shape3d | PolyPart;
  parts: Drawn[];
  of: Piece[];
}

const tmpMatrix = new Matrix4();
const tmpPosition = new Vector3();
const tmpScale = new Vector3();
const tmpQuaternion = new Quaternion();
const tmpEuler = new Euler(0, 0, 0, 'YXZ');
const tmpFoot = new Vector3();
const tmpColor = new Color();
const tmpStand: Stand = { d: [0, 0, 0], s: [1, 1, 1] };
const IDENTITY = new Quaternion();
/** What the pieces that are not looked at turn to: the clay of a model without colours. */
const tmpTint = new Color();
const CLAY = new Color('#e4ded3');
/** Edges of a part softened by default, in metres. */
const EDGE = 0.006;
/** Batch of everything that grows. */
const LEAVES = 'leaves';

/** Long hedges are planted block by block: a stretched leaf no longer looks like one. */
function planted(part: Part): Part[] {
  const [x, y, z] = part.s;
  const along = x >= z ? x : z;
  const n = Math.max(1, Math.min(24, Math.round(along / Math.max(0.45, Math.min(y, Math.min(x, z) * 1.6)))));
  if (n === 1) return [part];
  const yaw = part.r?.[1] ?? 0;
  const way: [number, number] = x >= z ? [Math.cos(yaw), -Math.sin(yaw)] : [Math.sin(yaw), Math.cos(yaw)];
  return Array.from({ length: n }, (_, i) => {
    const at = ((i + 0.5) / n - 0.5) * along;
    return { ...part, p: [part.p[0] + way[0] * at, part.p[1], part.p[2] + way[1] * at], s: x >= z ? [x / n, y, z] : [x, y, z / n] };
  });
}

/** Room for the finish of each instance. */
function withFinish(geometry: BufferGeometry, room: number): BufferGeometry {
  geometry.setAttribute('finish', new InstancedBufferAttribute(new Float32Array(room * 4), 4));
  return geometry;
}

/** Outline cut out of a sheet, with rounded edges when the part asks for them. */
function extruded({ outline, holes = [], thickness, bevel = 0 }: PolyPart): BufferGeometry {
  const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
  for (const hole of holes) shape.holes.push(new Path(hole.map(([x, y]) => new Vector2(x, y))));
  if (!bevel) return new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  const geometry = new ExtrudeGeometry(shape, { depth: thickness - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 }).translate(0, 0, bevel);
  // Facets that meet at less than 45 degrees share their normals: a body, not a cut stone.
  const { position, normal } = geometry.attributes as Record<string, BufferAttribute>;
  const at = (of: BufferAttribute | undefined, i: number): Vector3 => new Vector3().fromBufferAttribute(of as BufferAttribute, i);
  const corners = new Map<string, Vector3[]>();
  const facets = Array.from({ length: position?.count ?? 0 }, (_, i) => {
    const key = at(position, i).multiplyScalar(1000).round().toArray().join();
    const facet = at(normal, i);
    if (!corners.has(key)) corners.set(key, []);
    corners.get(key)?.push(facet);
    return [key, facet] as const;
  });
  facets.forEach(([key, facet], i) => {
    const sum = new Vector3();
    for (const other of corners.get(key) ?? []) if (facet.dot(other) > 0.7) sum.add(other);
    normal?.setXYZ(i, ...sum.normalize().toArray());
  });
  return geometry;
}

/** White, for the parts without a drawing: with or without one, the graphics card needs two programs. */
function plainMap(): Texture {
  const texture = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Turns a SceneModel into Three.js objects: one InstancedMesh per
 * (material, shape) pair, reused between updates.
 */
export class PartRenderer {
  private readonly geometries: Record<PartShape, BufferGeometry>;
  private bush: BufferGeometry | null = null;
  private hedge: BufferGeometry | null = null;
  private readonly slots = new Map<string, Slot>();
  private readonly looks = new Map<string, Look | null>();
  private readonly materials = new Map<string, MaterialEntry>();
  private readonly polys = new Map<string, { mesh: Mesh; geometry: BufferGeometry; key: string; of: PolyPart }>();
  private stucco: Texture | null = null;
  private aggregate: Texture | null = null;
  private ripple: Texture | null = null;
  private plain: Texture | null = null;
  private readonly patterns: PatternLibrary;
  private readonly plan: SitePlan;
  /** Whether the current model shows water, and the ripple clock in seconds. */
  private water = false;
  private rippleTime = 0;
  private rippleLast = -1;
  /** Bottom of the pool under x = 0, its slope along x, the clock of the ripples; colour of the depths. */
  private readonly basin = { waterFloor: { value: new Vector3() }, waterDeep: { value: new Color() } };

  constructor(
    private readonly scene: Object3D,
    private readonly lowPower: boolean,
    /** Grass of the « studio » look; its presence turns that look on. */
    private readonly studio: Pick<StudioGround, 'dress'> | null = null,
    private readonly live: Live | null = null,
    /** Tells where each piece is while the model builds itself or opens. */
    private readonly staging: Staging | null = null,
  ) {
    this.plan = live?.plan ?? new SitePlan();
    this.patterns = new PatternLibrary(live?.fine, live?.later);
    this.geometries = {
      box: new BoxGeometry(1, 1, 1),
      cylinder: new CylinderGeometry(0.5, 0.5, 1, lowPower ? 14 : 20),
      wedge: wedgeGeometry(),
      sphere: new SphereGeometry(0.5, lowPower ? 10 : 14, lowPower ? 7 : 10),
    };
    // Only boxes have edges to soften: elsewhere the attribute is missing, and reads as zero.
    if (studio) this.geometries.box.setAttribute('facet', new Float32BufferAttribute(new Float32Array(24).fill(1), 1));
  }

  /** `quick`: while a dimension is moving, the contact shades are only sketched. */
  sync(model: SceneModel, quick = false): void {
    this.water = Object.values(model.materials).some((spec) => spec.grain === 'ripple');
    this.looks.clear();
    const batches = new Map<string, Batch>();
    const batchOf = (id: string, shapeOf: (look: Look | null) => Batch['shape']): Batch => {
      const spec = this.specOf(model, id);
      const look = this.lookOf(id, spec);
      const shape = shapeOf(look);
      const key = `${look?.batch ?? id}|${typeof shape === 'string' ? shape : shape.key}`;
      let batch = batches.get(key);
      if (!batch) {
        batch = { material: this.materialOf(id, spec, look), spec, look, shape, parts: [], of: [] };
        batches.set(key, batch);
      }
      return batch;
    };
    for (const part of model.parts) {
      const batch = batchOf(part.mat, (look) => (look?.batch !== LEAVES ? part.shape : /hedge/.test(part.mat) ? 'hedge' : 'bush'));
      const drawn = batch.shape === 'hedge' ? planted(part) : [part];
      for (const one of drawn) {
        batch.parts.push(one);
        batch.of.push(part);
      }
    }
    // Instances too in a live scene: the program of the other parts serves them, and two cars are one.
    for (const poly of model.polys) {
      // The water tells its own depth: the tinted sheet halfway down is only for the plain drawing.
      if (poly.mat === 'water-deep' || !this.lookOf(poly.mat, this.specOf(model, poly.mat))) continue;
      const batch = batchOf(poly.mat, () => poly);
      batch.parts.push({ ...poly, s: [1, 1, 1] });
      batch.of.push(poly);
    }
    if (this.water) this.fathom(model);

    for (const slot of this.slots.values()) {
      slot.mesh.count = 0;
      slot.mesh.visible = false;
    }
    for (const [key, batch] of batches) this.syncBatch(key, batch);
    // The outlines change with every dimension: those of before would pile up.
    for (const [key, slot] of this.slots) {
      if (slot.own && !batches.has(key)) {
        this.drop(slot);
        this.slots.delete(key);
      }
    }
    this.syncPolys(model);
    const { live } = this;
    if (live) live.later(() => live.plan.set(siteShade(model, quick || !live.fine ? 96 : undefined)));
  }

  /** Tells the water how deep it is. */
  private fathom({ parts, polys, materials }: SceneModel): void {
    const floor = parts.find((part) => part.mat === 'pool-floor');
    const deep = polys.find((poly) => poly.mat === 'water-deep');
    const slope = Math.tan(floor?.r?.[2] ?? 0);
    const { waterFloor, waterDeep } = this.basin;
    waterFloor.value.setX(floor ? floor.p[1] + floor.s[1] / 2 - floor.p[0] * slope : (deep?.p[1] ?? 0) - 0.3).setY(slope);
    waterDeep.value.set(materials['water-deep']?.color ?? '#1f8fb0');
  }

  private specOf(model: SceneModel, id: string): MaterialSpec {
    const spec = model.materials[id];
    if (!spec) throw new Error(`scene3d: unknown material "${id}"`);
    return spec;
  }

  /** Null in a scene that is not live, and for the matters with a shader of their own: water, lawn, light on a floor. */
  private lookOf(id: string, spec: MaterialSpec): Look | null {
    const known = this.looks.get(id);
    if (known !== undefined) return known;
    let look: Look | null = null;
    if (this.live && spec.grain !== 'ripple' && id !== 'glow' && !LAWNS.test(id)) {
      const surface = surfaceOf(id, spec);
      const { pattern, matter = '' } = surface;
      const way = pattern === 'wood' ? Way.board : pattern === 'solar' || pattern === 'solar-black' || pattern === 'gloss' ? Way.face : pattern && !surface.across ? Way.corner : Way.across;
      const solid = spec.kind === 'solid';
      const clear = spec.kind === 'glass' || spec.kind === 'translucent';
      // Plain parts all cast a shadow: one batch instead of two.
      const casts = solid && !matter && (!pattern || !!spec.castShadow);
      look = {
        // A lamp has its own light; colours, finishes and transparency belong to the parts.
        batch: PLANTED.test(id) ? LEAVES : clear ? '*clear' : `*${solid ? '' : spec.color},${pattern ?? ''},${matter},${casts}`,
        casts,
        color: new Color(surface.color ?? spec.color),
        finish: [
          surface.roughness ?? spec.roughness ?? (matter === 'glass' ? 0.08 : 0.7),
          clear ? (spec.opacity ?? (matter ? 0.1 : 0.5)) : (surface.metalness ?? spec.metalness ?? 0),
          (surface.env ?? (solid || matter ? 1 : 0)) + 2 * way,
          surface.edge ?? (solid ? EDGE : 0),
        ],
      };
    }
    this.looks.set(id, look);
    return look;
  }

  private materialOf(id: string, spec: MaterialSpec, look: Look | null): MeshStandardMaterial {
    const { live } = this;
    if (!look || !live) return this.material(id, spec);
    if (look.batch === LEAVES) return live.foliage.material;
    let entry = this.materials.get(look.batch);
    if (!entry) {
      const { pattern, matter } = surfaceOf(id, spec);
      const material = new MeshStandardMaterial({ map: pattern ? this.patterns.get(pattern) : (this.plain ??= plainMap()) });
      const clear = look.batch === '*clear';
      if (spec.kind === 'emissive') material.emissive.set(spec.color);
      // Both faces of a pane at once: two passes would cost two calls for the same picture.
      else if (clear) Object.assign(material, { transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
      shadeStudio(material, { plan: this.plan, batch: true, tone: BOARDS, matter: clear ? 'glass' : matter });
      entry = { material, signature: '' };
      this.materials.set(look.batch, entry);
    }
    return entry.material;
  }

  private geometryOf(shape: Batch['shape']): BufferGeometry {
    if (typeof shape !== 'string') return extruded(shape);
    if (shape === 'bush') return (this.bush ??= bushGeometry());
    if (shape === 'hedge') return (this.hedge ??= hedgeGeometry());
    return this.geometries[shape];
  }

  private place(mesh: Mesh | InstancedMesh, material: MeshStandardMaterial, spec: MaterialSpec, look: Look | null): void {
    mesh.material = material;
    mesh.castShadow = look?.casts ?? spec.castShadow ?? false;
    mesh.receiveShadow = look ? spec.kind === 'solid' : (spec.receiveShadow ?? false);
    mesh.renderOrder = spec.kind === 'glass' || spec.kind === 'translucent' ? 2 : 0;
  }

  private syncBatch(key: string, { material, spec, look, shape, parts, of }: Batch): void {
    let slot = this.slots.get(key);
    if (!slot || slot.capacity < parts.length) {
      if (slot) this.drop(slot);
      const own = typeof shape !== 'string';
      const capacity = own ? parts.length : Math.ceil(parts.length * 1.3) + 2;
      const geometry = this.geometryOf(shape);
      // Its buffers are its own, or the first slot to go would take those of the others with it.
      const mesh = new InstancedMesh(key.startsWith('*') ? withFinish(own ? geometry : geometry.clone(), capacity) : geometry, material, capacity);
      mesh.frustumCulled = false;
      if (this.studio) mesh.onBeforeRender = this.follow;
      this.scene.add(mesh);
      slot = { mesh, capacity, own, parts, of };
      this.slots.set(key, slot);
    }
    const { mesh } = slot;
    slot.parts = parts;
    slot.of = of;
    this.place(mesh, material, spec, look);
    mesh.count = parts.length;
    mesh.visible = true;
    this.lay(slot);
  }

  /** The pieces have moved: writes again where they are, and their colours. */
  repose(): void {
    for (const slot of this.slots.values()) if (slot.mesh.visible) this.lay(slot);
    for (const { mesh, of } of this.polys.values()) this.standPoly(mesh, of);
  }

  /** Writes the place and the colour of the parts of a slot, as the staging has them at this moment. */
  private lay({ mesh, parts, of }: Slot): void {
    parts.forEach((part, i) => {
      tmpPosition.set(part.p[0], part.p[1], part.p[2]);
      tmpScale.set(part.s[0], part.s[1], part.s[2]);
      if (part.r) {
        tmpEuler.set(part.r[0], part.r[1], part.r[2], 'YXZ');
        tmpQuaternion.setFromEuler(tmpEuler);
      } else {
        tmpQuaternion.copy(IDENTITY);
      }
      const piece = of[i] as Piece;
      const move = this.moveOf(piece);
      if (move) this.stand(move, tmpPosition, tmpQuaternion, tmpScale, part === piece || 'outline' in piece ? move.foot : [0, -part.s[1] / 2, 0]);
      tmpMatrix.compose(tmpPosition, tmpQuaternion, tmpScale);
      mesh.setMatrixAt(i, tmpMatrix);
      this.finish(mesh, i, part.mat, move);
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.finished(mesh);
  }

  /** Null when everything is in its place, with its own colours. */
  private moveOf(piece: Piece): Move | null {
    return this.staging?.posed ? (this.staging.plan.moves.get(piece) ?? null) : null;
  }

  /** Moves and resizes something from its place to where it is at this moment. */
  private stand(move: Move, position: Vector3, turn: Quaternion, scale: Vector3, foot: Vec3): void {
    const { staging } = this;
    if (!staging) return;
    const { d, s } = standOf(move, staging.moment, tmpStand);
    if (s[0] !== 1 || s[1] !== 1 || s[2] !== 1) {
      position.add(tmpFoot.set(foot[0] * (1 - s[0]), foot[1] * (1 - s[1]), foot[2] * (1 - s[2])).applyQuaternion(turn));
      scale.set(scale.x * s[0], scale.y * s[1], scale.z * s[2]);
    }
    position.set(position.x + d[0], position.y + d[1], position.z + d[2]);
  }

  /** Writes the colour and the finish of a part of a live scene. */
  private finish(mesh: InstancedMesh, i: number, id: string, move: Move | null): void {
    const look = this.looks.get(id);
    if (!look) return;
    if (move && this.staging) {
      const { moment, tints, plan } = this.staging;
      const wave = moment.wave[move.layer] ?? 1;
      const old = wave < 1 ? tints.get(id) : undefined;
      const tint = plan.layers[move.layer]?.tint;
      tmpColor.copy(look.color);
      if (old) tmpColor.set(old).lerp(look.color, passed(move, wave));
      if (tint) tmpColor.lerp(tmpTint.set(tint), 0.9 * (moment.open[move.layer] ?? 0));
      mesh.setColorAt(i, tmpColor.lerp(CLAY, 0.86 * (moment.pale[move.layer] ?? 0)));
    } else {
      mesh.setColorAt(i, look.color);
    }
    (mesh.geometry.getAttribute('finish') as InstancedBufferAttribute | undefined)?.setXYZW(i, ...look.finish);
  }

  private finished(mesh: InstancedMesh): void {
    const finish = mesh.geometry.getAttribute('finish') as InstancedBufferAttribute | undefined;
    if (finish) finish.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private drop({ mesh }: Slot): void {
    this.scene.remove(mesh);
    if (mesh.geometry.hasAttribute('finish')) mesh.geometry.dispose();
    mesh.dispose();
  }

  /** The contact shades are laid out in the space of the model, wherever its group is moved. */
  private readonly follow = (): void => {
    this.plan.uniforms.siteFrame.value.copy(this.scene.matrixWorld).invert();
  };

  /** Polygons with a mesh of their own: all of them when the scene is not live, else the water and the lawn. */
  private syncPolys(model: SceneModel): void {
    const seen = new Set<string>();
    model.polys.forEach((poly, index) => {
      const spec = this.specOf(model, poly.mat);
      if (this.lookOf(poly.mat, spec)) return;
      const id = `poly${index}`;
      seen.add(id);
      const material = this.material(poly.mat, spec);
      let entry = this.polys.get(id);
      if (!entry || entry.key !== poly.key) {
        if (entry) this.dropPoly(id, entry);
        const geometry = extruded(poly);
        const mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        if (this.studio) mesh.onBeforeRender = this.follow;
        this.scene.add(mesh);
        entry = { mesh, geometry, key: poly.key, of: poly };
        this.polys.set(id, entry);
      }
      const { mesh } = entry;
      entry.of = poly;
      this.place(mesh, material, spec, null);
      this.standPoly(mesh, poly);
    });
    for (const [id, entry] of this.polys) if (!seen.has(id)) this.dropPoly(id, entry);
  }

  private standPoly(mesh: Mesh, poly: PolyPart): void {
    mesh.position.set(poly.p[0], poly.p[1], poly.p[2]);
    const r = poly.r ?? [0, 0, 0];
    mesh.rotation.set(r[0], r[1], r[2], 'YXZ');
    mesh.scale.set(1, 1, 1);
    const move = this.moveOf(poly);
    if (move) this.stand(move, mesh.position, mesh.quaternion, mesh.scale, move.foot);
  }

  private dropPoly(id: string, { mesh, geometry }: { mesh: Mesh; geometry: BufferGeometry }): void {
    this.scene.remove(mesh);
    geometry.dispose();
    this.polys.delete(id);
  }

  private material(id: string, spec: MaterialSpec): MeshStandardMaterial {
    const signature = JSON.stringify(spec);
    let entry = this.materials.get(id);
    if (entry && entry.signature === signature) return entry.material;
    const kind = this.lowPower && spec.kind === 'glass' ? 'glass-lite' : spec.kind;
    if (!entry || entry.material.userData.kind !== kind) {
      entry?.material.dispose();
      const material = kind === 'glass' ? new MeshPhysicalMaterial() : new MeshStandardMaterial();
      material.userData.kind = kind;
      entry = { material, signature };
      this.materials.set(id, entry);
    }
    entry.signature = signature;
    const m = entry.material;
    m.color.set(spec.color);
    m.roughness = spec.roughness ?? 0.7;
    m.metalness = spec.metalness ?? 0;
    m.side = FrontSide;
    if (kind === 'glass' && m instanceof MeshPhysicalMaterial) {
      m.transmission = 0.92;
      m.roughness = 0.04;
      m.ior = 1.45;
      m.thickness = 0;
      m.specularIntensity = 1;
      m.side = DoubleSide;
    } else if (kind === 'glass-lite') {
      m.transparent = true;
      m.opacity = spec.opacity ?? 0.28;
      m.roughness = 0.08;
      m.depthWrite = false;
      m.side = DoubleSide;
    } else if (kind === 'translucent') {
      m.transparent = true;
      m.opacity = spec.opacity ?? 0.5;
      m.depthWrite = false;
      m.side = DoubleSide;
    } else if (kind === 'emissive') {
      m.emissive.set(spec.color);
      m.emissiveIntensity = 1;
    }
    if (this.studio) {
      this.dress(m, id, spec);
      m.needsUpdate = true;
      return m;
    }
    if (spec.grain === 'stucco') {
      this.stucco ??= stuccoTexture();
      m.map = this.stucco;
    } else if (spec.grain === 'aggregate') {
      this.aggregate ??= aggregateTexture();
      m.map = this.aggregate;
    } else if (spec.grain === 'ripple') {
      this.ripple ??= rippleTexture();
      m.normalMap = this.ripple;
      m.normalScale.set(0.6, 0.6);
    }
    m.needsUpdate = true;
    return m;
  }

  /** « Studio » look, one material per id: pattern, relief and reflections of the matter behind it. */
  private dress(m: MeshStandardMaterial, id: string, spec: MaterialSpec): void {
    const surface = surfaceOf(id, spec);
    if (surface.color) m.color.set(surface.color);
    if (surface.roughness !== undefined) m.roughness = surface.roughness;
    if (surface.metalness !== undefined) m.metalness = surface.metalness;
    // Starts again from the shader of three: a material may be dressed several times.
    m.onBeforeCompile = () => undefined;
    m.customProgramCacheKey = () => '';
    if (spec.grain === 'ripple') {
      this.ripple ??= rippleTexture();
      m.normalMap = this.ripple;
      m.normalScale.set(0.6, 0.6);
      if (this.live) {
        shadeStudio(m, { plan: this.plan, matter: 'water', basin: this.basin });
        return;
      }
    }
    if (LAWNS.test(id)) {
      if (id === 'lawn') m.color.set(STUDIO_LAWN);
      this.studio?.dress(m);
      shadeStudio(m, { plan: this.plan, env: 0.25 });
      return;
    }
    const { pattern, across, tone } = surface;
    m.map = pattern ? this.patterns.get(pattern) : null;
    // Panels keep one drawing per module; everything else is laid out in metres.
    if (pattern && pattern !== 'solar' && pattern !== 'solar-black' && pattern !== 'gloss' && !across) layInMetres(m, pattern === 'wood');
    shadeStudio(m, { plan: this.plan, env: surface.env, edge: surface.edge ?? EDGE, across, tone, matter: m instanceof MeshPhysicalMaterial ? undefined : surface.matter });
  }

  /**
   * Moves the water ripples to the frame time `now` (ms). The clock only advances while frames are
   * drawn, by small steps, so the pattern never jumps. Returns false when no water is shown.
   */
  drift(now: number): boolean {
    if (!this.water || !this.ripple) return false;
    const dt = this.rippleLast < 0 ? 0 : Math.min(50, Math.max(0, now - this.rippleLast));
    this.rippleLast = now;
    this.rippleTime += dt / 1000;
    this.ripple.offset.set(this.rippleTime * 0.03, this.rippleTime * 0.018);
    this.basin.waterFloor.value.z = this.rippleTime;
    return true;
  }

  dispose(): void {
    for (const slot of this.slots.values()) this.drop(slot);
    this.slots.clear();
    for (const [id, entry] of this.polys) this.dropPoly(id, entry);
    for (const entry of this.materials.values()) entry.material.dispose();
    this.materials.clear();
    for (const texture of [this.stucco, this.aggregate, this.ripple, this.plain]) texture?.dispose();
    this.stucco = this.aggregate = this.ripple = this.plain = null;
    this.patterns.dispose();
    if (!this.live) this.plan.dispose();
    for (const geometry of [...Object.values(this.geometries), this.bush, this.hedge]) geometry?.dispose();
  }
}
