import {
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sunPosition } from '../layout/sun';
import { SITE_COLORS } from '../model/common';
import type { Texture } from 'three';
import type { SceneModel } from '../model/parts';
import type { SceneOptions, SceneStats, SceneView } from '../types';
import { grassSpots } from '../layout/site';
import { roomEnvironment, skyEnvironment } from './light';
import type { Environment } from './light';
import { Live, PartRenderer } from './part-renderer';
import { STUDIO_LAWN, StudioGrass, StudioGround, StudioSky, StudioTrees, backdrop } from './studio';

const DEG = Math.PI / 180;
const FOV = 35;
/** After a change, water ripples keep drifting this long (ms), then the scene is idle again. */
const RIPPLE_MS = 3000;
const VIEWS: Record<SceneView, { azimuth: number; polar: number }> = {
  default: { azimuth: 32, polar: 68 },
  top: { azimuth: 0, polar: 3 },
  front: { azimuth: 0, polar: 86 },
};

type Box = SceneModel['bounds'];
const UNIT_BOX: Box = { min: [-1, 0, -1], max: [1, 1, 1] };
const boxKey = (box: Box): string => `${box.min.join(',')};${box.max.join(',')}`;

/**
 * Band of a canvas of `height` pixels left free by page overlays over its `top` and `bottom`: its share
 * of the height (never under half: larger overlays count proportionally less), and the shift in pixels
 * that brings the middle of the picture to the middle of the band (positive: down).
 */
export function freeBand(height: number, top: number, bottom: number): { share: number; shift: number } {
  if (height <= 0 || top + bottom <= 0) return { share: 1, shift: 0 };
  const k = Math.min(1, height / 2 / (top + bottom));
  return { share: (height - (top + bottom) * k) / height, shift: ((top - bottom) * k) / 2 };
}

/** Hour from which the « studio » look shows the evening. */
const EVENING = 19;

/** Strength of the lamps of the products. Negative: they are in the water, and light nothing else. */
const LAMPS: Record<string, number> = { led: 2, 'deck-light': 1, 'pool-light': -1 };

/** One light for all the lamps of a product, over the middle of it: where it is, then its strength, 0 by day. */
export function lampOf({ focus: { min, max }, parts, timeOfDay }: SceneModel): [number, number, number, number] {
  return [(min[0] + max[0]) / 2, max[1] - 0.2, (min[2] + max[2]) / 2, timeOfDay > EVENING ? parts.reduce((lit, { mat }) => LAMPS[mat] ?? lit, 0) : 0];
}

export interface ResolvedOptions {
  lowPower: boolean;
  reducedMotion: boolean;
  interactive: boolean;
  wheelZoom: boolean;
  background: string;
  look: 'plain' | 'studio';
  trees: boolean;
  onContextLost: (() => void) | undefined;
  onContextRestored: (() => void) | undefined;
}

/** Pieces of the « studio » look around the parts of the model. */
interface Studio {
  live: Live;
  ground: StudioGround;
  trees: StudioTrees;
  grass: StudioGrass;
  /** Garden around the scene, for those that stand on a lawn. */
  sky: StudioSky | null;
  /** Light of the sky or of a room, the first time a scene needs it. */
  light: { open: boolean; environment: Environment } | null;
  backdrop: Texture | null;
  /** Drawings to be made before the next picture. */
  jobs: Array<() => void>;
}

/**
 * Renderer, camera, lights, ground, controls and the render-on-demand loop.
 * It knows nothing about pergolas or fences: it only displays a SceneModel.
 */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 600);
  private readonly sun = new DirectionalLight('#fff7ea', 3.2);
  private readonly hemisphere = new HemisphereLight('#ffffff', '#d8d4cb', 1.8);
  private readonly ground: Mesh<CircleGeometry, MeshStandardMaterial>;
  private readonly fog: Fog;
  private readonly parts: PartRenderer;
  /** Pieces of the « studio » look, or null. */
  private readonly studio: Studio | null;
  private readonly controls: OrbitControls | null;
  private readonly observer: ResizeObserver;
  private readonly target = new Vector3();
  private readonly center = new Vector3();

  private frame = 0;
  private frames = 0;
  private lost = false;
  private disposed = false;
  private fitDistance = 1;
  private frameKey = '';
  private viewKey = '';
  private focus: Box = UNIT_BOX;
  private bounds: Box = UNIT_BOX;
  private defaultView = VIEWS.default;
  /** Bands of the canvas covered by the page, in CSS pixels (see `setInsets`). */
  private insets = { top: 0, bottom: 0 };
  private lightKey = '';
  private lastCalls = 0;
  private lastTriangles = 0;
  private peakCalls = 0;
  private rippleUntil = 0;
  /** Called at the start of every frame; returns true while an animation is running. */
  onFrame: ((now: number) => boolean) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: ResolvedOptions,
  ) {
    const { lowPower } = options;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const background = new Color(options.background);
    this.scene.background = background;
    this.fog = new Fog(background, 50, 200);
    this.scene.fog = this.fog;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(lowPower ? 512 : 1024, lowPower ? 512 : 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun, this.sun.target, this.hemisphere);

    this.ground = new Mesh(
      new CircleGeometry(1, 40),
      new MeshStandardMaterial({ color: '#b9c9a3', roughness: 1 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.studio = options.look === 'studio' ? this.dressStudio(lowPower) : null;
    this.parts = new PartRenderer(this.scene, lowPower, this.studio?.ground ?? null, this.studio?.live ?? null);

    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    if (options.interactive) {
      // Registered before the controls so that it can swallow wheel events first.
      if (!options.wheelZoom) canvas.addEventListener('wheel', this.onWheel, { capture: true, passive: true });
      // The controls take every touch for themselves. The style sheet of the page keeps the last word: with
      // `touch-action: pan-y`, the finger still scrolls the page, and turns the scene sideways.
      const { touchAction } = getComputedStyle(canvas);
      const controls = new OrbitControls(this.camera, canvas);
      if (touchAction !== 'auto') canvas.style.touchAction = touchAction;
      controls.enablePan = false;
      controls.enableDamping = !options.reducedMotion;
      controls.dampingFactor = 0.12;
      controls.rotateSpeed = 0.7;
      controls.zoomSpeed = 0.8;
      controls.minPolarAngle = 2 * DEG;
      controls.maxPolarAngle = 88 * DEG; // never under the ground
      controls.addEventListener('change', this.invalidate);
      this.controls = controls;
    } else {
      this.controls = null;
    }

    this.observer = new ResizeObserver(() => {
      if (this.resize()) this.renderNow();
    });
    this.observer.observe(canvas);
    this.resize();
  }

  /** Tone mapping, softer shadows, fading ground, trees and grass. */
  private dressStudio(lowPower: boolean): Studio {
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.scene.fog = null;
    this.hemisphere.intensity = 0.25;
    this.sun.shadow.mapSize.setScalar(lowPower ? 1024 : 2048);
    this.sun.shadow.intensity = 0.9;
    // Out of the scene, or its program would be prepared for nothing.
    this.scene.remove(this.ground);
    const jobs: Array<() => void> = [];
    const later = (job: () => void): void => void jobs.push(job);
    const live = new Live(undefined, !lowPower, later);
    const ground = new StudioGround(live.plan, !lowPower, later);
    this.scene.add(ground.mesh);
    const trees = new StudioTrees(this.scene, live.foliage);
    const grass = new StudioGrass(this.scene, live.foliage, 700);
    return { live, ground, trees, grass, sky: null, light: null, backdrop: null, jobs };
  }

  /** Ground, garden, light and plants around a model. */
  private syncStudio(studio: Studio, model: SceneModel): void {
    const lawn = model.ground.color === SITE_COLORS.lawn || model.ground.color === SITE_COLORS.meadow;
    const { min, max } = this.bounds;
    const { y } = model.ground;
    const x = (min[0] + max[0]) / 2;
    const z = (min[2] + max[2]) / 2;
    const radius = Math.hypot(max[0] - min[0], max[2] - min[2]) * (lawn ? 1.9 : 1.6) + 6;
    studio.ground.set(lawn ? STUDIO_LAWN : '#dad9d6', lawn, x, y, z, radius);
    if (studio.trees.sync(this.bounds, y, lawn && this.options.trees, model.view?.azimuth)) this.lightKey = '';
    studio.jobs.push(() => studio.grass.sync(lawn ? grassSpots(model, studio.grass.max) : [], STUDIO_LAWN));
    if (studio.light?.open !== lawn) {
      studio.light?.environment.dispose();
      studio.light = { open: lawn, environment: lawn ? skyEnvironment() : roomEnvironment() };
      this.scene.environment = studio.light.environment.texture;
    }
    // Lit lamps show in the evening: a low sun, half the sky, and their own light on what is around them.
    const evening = lawn && model.timeOfDay > EVENING;
    this.scene.environmentIntensity = evening ? 0.5 : 1;
    // Warm and strong outside; in a room, white and softer: colours are chosen there.
    this.sun.color.set(evening ? '#ffa869' : lawn ? '#ffecd0' : '#fff6ec');
    this.sun.intensity = lawn ? 3.1 : 1.9;
    studio.live.plan.uniforms.siteLamp.value.set(...lampOf(model));
    if (lawn && !studio.sky) {
      studio.sky = new StudioSky(this.options.background, studio.live.fine, studio.live.later);
      this.scene.add(studio.sky.mesh);
    }
    if (studio.sky) {
      studio.sky.draw(evening);
      studio.sky.mesh.visible = lawn;
      studio.sky.set(x, y, z, radius);
    }
    if (!lawn) this.scene.background = studio.backdrop ??= backdrop(this.options.background);
  }

  /** Has the graphics card prepare its programs while this side is busy with the drawings. */
  prepare(): void {
    if (this.studio) this.renderer.compile(this.scene, this.camera);
  }

  /* --------------------------------------------------------------- model */

  /** `moving`: a dimension is being animated, other models follow at once. */
  setModel(model: SceneModel, moving = false): void {
    if (this.disposed) return;
    this.parts.sync(model, moving);

    const viewKey = model.view ? `${model.view.azimuth},${model.view.polar}` : '';
    const frameKey = `${boxKey(model.focus)}|${boxKey(model.bounds)}|${model.maxAzimuth ?? ''}`;
    if (frameKey !== this.frameKey || viewKey !== this.viewKey) {
      // A different default view (e.g. walls on both sides) resets the camera like a first mount.
      const reset = this.frameKey === '' || viewKey !== this.viewKey;
      this.frameKey = frameKey;
      this.viewKey = viewKey;
      this.defaultView = model.view ?? VIEWS.default;
      this.focus = model.focus;
      this.bounds = model.bounds;
      this.reframe(reset);
      this.lightKey = '';
      if (this.controls) {
        const limit = model.maxAzimuth === undefined ? Infinity : model.maxAzimuth * DEG;
        this.controls.minAzimuthAngle = -limit;
        this.controls.maxAzimuthAngle = limit;
      }
    }

    this.ground.material.color.set(model.ground.color);
    this.ground.position.y = model.ground.y;
    if (this.studio) this.syncStudio(this.studio, model);

    const lightKey = `${model.timeOfDay}`;
    if (lightKey !== this.lightKey) {
      this.lightKey = lightKey;
      this.aimSun(model.timeOfDay);
    }
    this.renderer.shadowMap.needsUpdate = true;
    if (!this.options.reducedMotion) this.rippleUntil = performance.now() + RIPPLE_MS;
    this.invalidate();
  }

  /** What the shadows cover: the scene, and in the « studio » look the trees around it. */
  private shadowBox(): Box {
    const { min, max } = this.bounds;
    if (!this.studio) return this.bounds;
    return { min: [min[0] - 6, min[1], min[2] - 5.5], max: [max[0] + 5, Math.max(max[1], 5), max[2] + 1] };
  }

  /** Points the sun and fits its shadow camera to the scene bounds, in light space. */
  private aimSun(hour: number): void {
    const [lx, ly, lz] = sunPosition(hour).direction;
    const { min, max } = this.shadowBox();
    const cx = (min[0] + max[0]) / 2;
    const cy = (min[1] + max[1]) / 2;
    const cz = (min[2] + max[2]) / 2;
    const reach = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) * 2;
    this.sun.target.position.set(cx, cy, cz);
    this.sun.target.updateMatrixWorld();
    this.sun.position.set(cx + lx * reach, cy + ly * reach, cz + lz * reach);

    const cam = this.sun.shadow.camera;
    cam.position.copy(this.sun.position);
    cam.lookAt(this.sun.target.position);
    cam.updateMatrixWorld();
    const toLight = cam.matrixWorld.clone().invert();
    const lo = new Vector3(Infinity, Infinity, Infinity);
    const hi = new Vector3(-Infinity, -Infinity, -Infinity);
    const point = new Vector3();
    const include = (x: number, y: number, z: number): void => {
      point.set(x, y, z).applyMatrix4(toLight);
      lo.min(point);
      hi.max(point);
    };
    for (const x of [min[0], max[0]]) {
      for (const z of [min[2], max[2]]) {
        include(x, min[1], z);
        include(x, max[1], z);
        // Where the shadow of this top corner lands on the ground.
        const t = (max[1] - min[1]) / ly;
        include(x - lx * t, min[1], z - lz * t);
      }
    }
    const margin = 0.3;
    cam.left = lo.x - margin;
    cam.right = hi.x + margin;
    cam.bottom = lo.y - margin;
    cam.top = hi.y + margin;
    cam.near = Math.max(0.1, -hi.z - margin);
    cam.far = -lo.z + margin;
    cam.updateProjectionMatrix();
  }

  /** Distance from which the focus box fills the frame when seen from the given angles. */
  private fitFor(view: { azimuth: number; polar: number }): number {
    const az = view.azimuth * DEG;
    const pol = view.polar * DEG;
    // Camera basis: `back` points from the target to the camera.
    const back = new Vector3(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az));
    const right = new Vector3(Math.cos(az), 0, -Math.sin(az));
    const up = new Vector3().crossVectors(back, right);
    const tanH = Math.tan((FOV * DEG) / 2) * this.camera.aspect;
    // Vertically, only the band left free by the page counts.
    const tanV = Math.tan((FOV * DEG) / 2) * this.freeBand().share;
    const { min, max } = this.focus;
    const corner = new Vector3();
    let distance = 0;
    for (const x of [min[0], max[0]]) {
      for (const y of [min[1], max[1]]) {
        for (const z of [min[2], max[2]]) {
          corner.set(x, y, z).sub(this.center);
          const needed = corner.dot(back) + Math.max(Math.abs(corner.dot(right)) / tanH, Math.abs(corner.dot(up)) / tanV);
          distance = Math.max(distance, needed);
        }
      }
    }
    return distance * 1.04;
  }

  /** Re-fits the camera to the focus box. Keeps the user's orbit and zoom ratio unless `reset`. */
  private reframe(reset: boolean): void {
    const previousFit = this.fitDistance;
    const { min, max } = this.focus;
    this.center.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    this.fitDistance = this.fitFor(this.defaultView);
    const d = this.fitDistance;

    // Zooming out may reveal the whole scene, even when the default view frames only a part of it.
    const b = this.bounds;
    const radius = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) / 2;
    const vFov = FOV * DEG;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect);
    const farthest = Math.max(d * 1.6, radius / Math.sin(Math.min(vFov, hFov) / 2));
    this.ground.scale.setScalar(farthest * 5);
    this.fog.near = farthest * 1.5;
    this.fog.far = farthest * 3.8;
    this.camera.far = farthest * 8;
    this.camera.near = Math.max(0.05, d * 0.02);

    if (reset) {
      this.target.copy(this.center);
      this.place(this.defaultView.azimuth, this.defaultView.polar, d);
    } else {
      const offset = this.camera.position.clone().sub(this.target);
      offset.multiplyScalar(d / previousFit);
      this.target.copy(this.center);
      this.camera.position.copy(this.target).add(offset);
      this.camera.lookAt(this.target);
    }
    this.camera.updateProjectionMatrix();
    if (this.controls) {
      this.controls.target.copy(this.target);
      this.controls.minDistance = d * 0.35;
      this.controls.maxDistance = farthest;
      this.controls.update();
    }
  }

  private place(azimuthDeg: number, polarDeg: number, distance: number): void {
    const az = azimuthDeg * DEG;
    const pol = polarDeg * DEG;
    this.camera.position.set(
      this.target.x + distance * Math.sin(pol) * Math.sin(az),
      this.target.y + distance * Math.cos(pol),
      this.target.z + distance * Math.sin(pol) * Math.cos(az),
    );
    this.camera.lookAt(this.target);
  }

  /**
   * Frames the focus box in the band of the canvas that the page leaves free (view buttons over its
   * top, figures over its bottom): the camera is moved back, and the picture shifted to the middle of
   * that band. The user's orbit and zoom ratio are kept.
   */
  setInsets(top: number, bottom: number): void {
    if (this.disposed) return;
    const next = { top: Math.max(0, Math.round(top)), bottom: Math.max(0, Math.round(bottom)) };
    if (next.top === this.insets.top && next.bottom === this.insets.bottom) return;
    this.insets = next;
    this.applyInsets();
    if (this.frameKey !== '') this.reframe(false);
    this.invalidate();
  }

  private freeBand(): { share: number; shift: number } {
    return freeBand(this.canvas.clientHeight, this.insets.top, this.insets.bottom);
  }

  private applyInsets(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;
    const { shift } = this.freeBand();
    // A negative vertical offset moves the picture down by as much.
    if (shift === 0) this.camera.clearViewOffset();
    else this.camera.setViewOffset(width, height, 0, -shift, width, height);
  }

  setView(view: SceneView): void {
    if (this.disposed) return;
    const v = view === 'default' ? this.defaultView : VIEWS[view];
    this.place(v.azimuth, v.polar, this.fitFor(v));
    this.controls?.update();
    this.invalidate();
  }

  /* -------------------------------------------------------------- render */

  readonly invalidate = (): void => {
    if (this.frame !== 0 || this.lost || this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
  };

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (this.lost || this.disposed) return;
    const animating = this.onFrame ? this.onFrame(now) : false;
    // Water ripples drift on every drawn frame, and on their own for a short while after a change.
    const rippling = !this.options.reducedMotion && this.parts.drift(now) && now < this.rippleUntil;
    // With damping, update() keeps emitting `change` (→ invalidate) until the camera settles.
    this.controls?.update();
    this.draw();
    if (animating || rippling) this.invalidate();
  };

  private draw(): void {
    for (const job of this.studio?.jobs.splice(0) ?? []) job();
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    this.lastCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;
    this.peakCalls = Math.max(this.peakCalls, this.lastCalls);
  }

  /** Synchronous render, outside the animation frame (first frame, resize, snapshot). */
  renderNow(): void {
    if (this.lost || this.disposed) return;
    this.controls?.update();
    this.draw();
  }

  private resize(): boolean {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return false;
    const cap = this.options.lowPower ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.applyInsets();
    if (this.frameKey !== '') this.reframe(false);
    return true;
  }

  snapshot(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (this.disposed || this.lost) {
        reject(new Error('scene3d: no live WebGL context to snapshot'));
        return;
      }
      // The drawing buffer is only guaranteed until the end of the task that rendered it.
      this.renderNow();
      this.canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('scene3d: the canvas could not be encoded'));
      }, 'image/png');
    });
  }

  stats(): SceneStats {
    return {
      drawCalls: this.lastCalls,
      peakDrawCalls: this.peakCalls,
      triangles: this.lastTriangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      pixelRatio: this.renderer.getPixelRatio(),
      frames: this.frames,
    };
  }

  /* ------------------------------------------------------------- context */

  private readonly onWheel = (event: Event): void => {
    event.stopImmediatePropagation();
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault(); // allows the browser to restore the context
    this.lost = true;
    if (this.frame !== 0) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.options.onContextLost?.();
  };

  private readonly onContextRestored = (): void => {
    this.lost = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
    this.options.onContextRestored?.();
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.frame !== 0) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.onFrame = null;
    this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.canvas.removeEventListener('wheel', this.onWheel, { capture: true });
    if (this.controls) {
      this.controls.removeEventListener('change', this.invalidate);
      this.controls.dispose();
    }
    this.parts.dispose();
    const { studio } = this;
    if (studio) {
      for (const piece of [studio.trees, studio.grass, studio.sky, studio.ground, studio.light?.environment, studio.backdrop, studio.live]) piece?.dispose();
    }
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.sun.shadow.dispose();
    this.sun.dispose();
    this.hemisphere.dispose();
    this.scene.clear();
    this.renderer.renderLists.dispose();
    // No forceContextLoss(): the same canvas (and context) can host a new scene.
    this.renderer.dispose();
  }
}
