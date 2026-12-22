import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FrontSide,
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
import type { Material, Scene, Texture } from 'three';
import type { MaterialSpec, Part, PartShape, SceneModel } from '../model/parts';
import { PatternLibrary } from './studio';
import type { StudioGround } from './studio';
import { STUDIO_LAWN } from './studio';
import { layInMetres, surfaceOf } from './surfaces';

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

interface Slot {
  mesh: InstancedMesh;
  capacity: number;
}

interface MaterialEntry {
  material: MeshStandardMaterial;
  signature: string;
}

const tmpMatrix = new Matrix4();
const tmpPosition = new Vector3();
const tmpScale = new Vector3();
const tmpQuaternion = new Quaternion();
const tmpEuler = new Euler(0, 0, 0, 'YXZ');
const IDENTITY = new Quaternion();

/**
 * Turns a SceneModel into Three.js objects: one InstancedMesh per
 * (material, shape) pair, reused between updates.
 */
export class PartRenderer {
  private readonly geometries: Record<PartShape, BufferGeometry>;
  private readonly slots = new Map<string, Slot>();
  private readonly materials = new Map<string, MaterialEntry>();
  private readonly polys = new Map<string, { mesh: Mesh; geometry: ExtrudeGeometry; key: string }>();
  private stucco: Texture | null = null;
  private aggregate: Texture | null = null;
  private ripple: Texture | null = null;
  private readonly patterns = new PatternLibrary();
  /** Whether the current model shows water, and the ripple clock in seconds. */
  private water = false;
  private rippleTime = 0;
  private rippleLast = -1;

  constructor(
    private readonly scene: Scene,
    private readonly lowPower: boolean,
    /** Grass of the « studio » look; its presence turns that look on. */
    private readonly studio: StudioGround | null = null,
  ) {
    this.geometries = {
      box: new BoxGeometry(1, 1, 1),
      cylinder: new CylinderGeometry(0.5, 0.5, 1, lowPower ? 14 : 20),
      wedge: wedgeGeometry(),
      sphere: new SphereGeometry(0.5, lowPower ? 10 : 14, lowPower ? 7 : 10),
    };
  }

  sync(model: SceneModel): void {
    this.water = Object.values(model.materials).some((spec) => spec.grain === 'ripple');
    const groups = new Map<string, Part[]>();
    for (const part of model.parts) {
      const key = `${part.mat}|${part.shape}`;
      const list = groups.get(key);
      if (list) list.push(part);
      else groups.set(key, [part]);
    }

    for (const slot of this.slots.values()) {
      slot.mesh.count = 0;
      slot.mesh.visible = false;
    }

    for (const [key, list] of groups) {
      const first = list[0];
      if (!first) continue;
      const spec = model.materials[first.mat];
      if (!spec) throw new Error(`scene3d: unknown material "${first.mat}"`);
      const material = this.material(first.mat, spec);
      let slot = this.slots.get(key);
      if (!slot || slot.capacity < list.length) {
        if (slot) {
          this.scene.remove(slot.mesh);
          slot.mesh.dispose();
        }
        const capacity = Math.ceil(list.length * 1.3) + 2;
        const mesh = new InstancedMesh(this.geometries[first.shape], material, capacity);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        slot = { mesh, capacity };
        this.slots.set(key, slot);
      }
      const { mesh } = slot;
      mesh.material = material;
      mesh.castShadow = spec.castShadow ?? false;
      mesh.receiveShadow = spec.receiveShadow ?? false;
      mesh.renderOrder = spec.kind === 'glass' || spec.kind === 'translucent' ? 2 : 0;
      for (let i = 0; i < list.length; i++) {
        const part = list[i];
        if (!part) continue;
        tmpPosition.set(part.p[0], part.p[1], part.p[2]);
        tmpScale.set(part.s[0], part.s[1], part.s[2]);
        if (part.r) {
          tmpEuler.set(part.r[0], part.r[1], part.r[2], 'YXZ');
          tmpQuaternion.setFromEuler(tmpEuler);
        } else {
          tmpQuaternion.copy(IDENTITY);
        }
        tmpMatrix.compose(tmpPosition, tmpQuaternion, tmpScale);
        mesh.setMatrixAt(i, tmpMatrix);
      }
      mesh.count = list.length;
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = true;
    }

    this.syncPolys(model);
  }

  private syncPolys(model: SceneModel): void {
    const seen = new Set<string>();
    model.polys.forEach((poly, index) => {
      const id = `poly${index}`;
      seen.add(id);
      const spec = model.materials[poly.mat];
      if (!spec) throw new Error(`scene3d: unknown material "${poly.mat}"`);
      const material = this.material(poly.mat, spec);
      let entry = this.polys.get(id);
      if (!entry || entry.key !== poly.key) {
        if (entry) {
          this.scene.remove(entry.mesh);
          entry.geometry.dispose();
        }
        const shape = new Shape(poly.outline.map(([x, y]) => new Vector2(x, y)));
        for (const hole of poly.holes ?? []) shape.holes.push(new Path(hole.map(([x, y]) => new Vector2(x, y))));
        const geometry = new ExtrudeGeometry(shape, { depth: poly.thickness, bevelEnabled: false });
        const mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        entry = { mesh, geometry, key: poly.key };
        this.polys.set(id, entry);
      }
      const { mesh } = entry;
      mesh.material = material;
      mesh.castShadow = spec.castShadow ?? false;
      mesh.receiveShadow = spec.receiveShadow ?? false;
      mesh.renderOrder = spec.kind === 'glass' || spec.kind === 'translucent' ? 2 : 0;
      mesh.position.set(poly.p[0], poly.p[1], poly.p[2]);
      const r = poly.r ?? [0, 0, 0];
      mesh.rotation.set(r[0], r[1], r[2], 'YXZ');
    });
    for (const [id, entry] of this.polys) {
      if (seen.has(id)) continue;
      this.scene.remove(entry.mesh);
      entry.geometry.dispose();
      this.polys.delete(id);
    }
  }

  private material(id: string, spec: MaterialSpec): Material {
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
    if (this.studio) this.dress(m, id, spec);
    m.needsUpdate = true;
    return m;
  }

  /** « Studio » look: pattern, relief and reflections of the matter behind a material id. */
  private dress(m: MeshStandardMaterial, id: string, spec: MaterialSpec): void {
    const surface = surfaceOf(id, spec);
    if (surface.color) m.color.set(surface.color);
    if (surface.roughness !== undefined) m.roughness = surface.roughness;
    if (surface.metalness !== undefined) m.metalness = surface.metalness;
    m.envMapIntensity = surface.env ?? 0.85;
    if (spec.grain) return;
    if (id === 'lawn') {
      m.color.set(STUDIO_LAWN);
      this.studio?.dress(m);
      return;
    }
    const maps = surface.pattern ? this.patterns.get(surface.pattern) : null;
    m.map = maps?.map ?? null;
    m.bumpMap = maps && maps.bumpScale > 0 ? maps.bump : null;
    m.bumpScale = maps?.bumpScale ?? 1;
    // Panels keep one drawing per module; everything else is laid out in metres.
    if (maps && surface.pattern !== 'solar') layInMetres(m, surface.pattern === 'wood');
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
    return true;
  }

  dispose(): void {
    for (const slot of this.slots.values()) {
      this.scene.remove(slot.mesh);
      slot.mesh.dispose();
    }
    this.slots.clear();
    for (const entry of this.polys.values()) {
      this.scene.remove(entry.mesh);
      entry.geometry.dispose();
    }
    this.polys.clear();
    for (const entry of this.materials.values()) entry.material.dispose();
    this.materials.clear();
    this.stucco?.dispose();
    this.stucco = null;
    this.aggregate?.dispose();
    this.aggregate = null;
    this.ripple?.dispose();
    this.ripple = null;
    this.patterns.dispose();
    for (const geometry of Object.values(this.geometries)) geometry.dispose();
  }
}
