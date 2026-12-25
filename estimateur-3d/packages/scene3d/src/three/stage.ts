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
import { isLawn } from '../model/land';
import type { Texture } from 'three';
import type { SceneModel, Vec3 } from '../model/parts';
import type { LayerAnchor, LayerEdge, LayerStep, SceneInsets, SceneOptions, SceneStats, SceneView } from '../types';
import type { Turn } from '../staging/layers';
import type { Staging } from '../staging/staging';
import { WORKS_MS } from '../staging/staging';
import { anchorsOf, boxOf } from '../staging/works';
import { grassSpots, groundLevel } from '../layout/site';
import { StudioLand } from './land';
import { roomEnvironment, skyEnvironment } from './light';
import type { Environment } from './light';
import { Live, PartRenderer } from './part-renderer';
import { landSpots } from './foliage';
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

/** Lengths of the flights of the camera, in ms: from a view to another, and around a model that opens. */
const FLIGHT_MS = 850;
const OPENING_MS = 1300;
/** How long the camera takes to join the path of the works. */
const JOIN_MS = 700;
/** How softly the camera leans after the pointer. */
const LEAN_MS = 170;

type Angles = { azimuth: number; polar: number };
type Bands = Record<'top' | 'bottom' | 'left' | 'right', number>;

/** What a camera looks at: its angles, and the points to keep in the picture. */
export interface Look extends Angles {
  points: readonly Vec3[];
}

/** Where the camera stands: its angles in degrees around the point it looks at, and how far from it. */
interface Viewpoint extends Angles {
  distance: number;
  target: Vector3;
}

const glide = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);

type Box = SceneModel['bounds'];
const UNIT_BOX: Box = { min: [-1, 0, -1], max: [1, 1, 1] };
const boxKey = (box: Box): string => `${box.min.join(',')};${box.max.join(',')}`;

/**
 * Band of a canvas of `length` pixels left free by page overlays over its two ends, `before` (top or
 * left) and `after`: its share of the length (never under half: larger overlays count proportionally
 * less), and the shift in pixels that brings the middle of the picture to the middle of the band
 * (positive: down, or to the right). A negative overlay lets the picture run over that end, for a closer look.
 */
export function freeBand(length: number, before: number, after: number): { share: number; shift: number } {
  if (length <= 0) return { share: 1, shift: 0 };
  const covered = Math.abs(before + after);
  const k = covered > length / 2 ? length / 2 / covered : 1;
  return { share: (length - (before + after) * k) / length, shift: ((before - after) * k) / 2 };
}

/** Hour from which the « studio » look shows the evening, and the colour of its last light. */
const EVENING = 19;
const DUSK = new Color('#ff9f66');

/** Strength of the lamps of the products. Negative: they are in the water, and light nothing else. */
const LAMPS: Record<string, number> = { led: 2, spot: 2, 'deck-light': 1, 'pool-light': -1 };

/** One light for all the lamps of a product, over the middle of it: where it is, then its strength, 0 by day. */
export function lampOf({ focus: { min, max }, parts, timeOfDay }: SceneModel): [number, number, number, number] {
  // Spots hang under a roof: their light stays below it.
  const spots = parts.filter(({ mat }) => mat === 'spot');
  const y = spots.length ? spots.reduce((sum, { p }) => sum + p[1], 0) / spots.length - 0.5 : max[1] - 0.2;
  return [(min[0] + max[0]) / 2, y, (min[2] + max[2]) / 2, timeOfDay > EVENING ? parts.reduce((lit, { mat }) => LAMPS[mat] ?? lit, 0) : 0];
}

export interface ResolvedOptions {
  lowPower: boolean;
  reducedMotion: boolean;
  interactive: boolean;
  wheelZoom: boolean;
  /** A colour, or `transparent`: the model is cut out. */
  background: string;
  look: 'plain' | 'studio';
  trees: boolean;
  /** Clock of the works and of the layers, for a scene that has them. */
  staging: Staging | null;
  /** How the camera turns when the model opens. */
  turn: Turn | null;
  onDraw: (() => void) | undefined;
  onContextLost: (() => void) | undefined;
  onContextRestored: (() => void) | undefined;
}

/** Pieces of the « studio » look around the parts of the model. */
interface Studio {
  live: Live;
  ground: StudioGround;
  /** Block of land under the models that have one. */
  block: StudioLand;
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
  /** Colour of the page behind the scene. */
  private readonly page: Color;

  private frame = 0;
  private frames = 0;
  private lost = false;
  private disposed = false;
  private fitDistance = 1;
  private frameKey = '';
  private viewKey = '';
  private focus: Box = UNIT_BOX;
  private bounds: Box = UNIT_BOX;
  /** Points to keep in the picture, instead of the corners of the focus box. */
  private hull: readonly Vec3[] | null = null;
  /** Whether the model stands on a block of land: nothing else is drawn around it. */
  private onBlock = false;
  private defaultView: Angles = VIEWS.default;
  private frontView = VIEWS.front;
  /** The view last asked for. A change of size is framed for it, not for the whole. */
  private asked: SceneView = 'default';
  /** The model on screen, once it has come and as long as it is closed; which pieces are drawn, see `Staging.cast`. */
  private model: SceneModel | null = null;
  private cast = '';
  /** Camera on its way to a view. It starts with the first picture that is drawn. */
  private flight: { from: Viewpoint; view: Angles; zoom: number; start: number; ms: number } | null = null;
  /** Bands of the canvas covered by the page, in CSS pixels (see `setInsets`). */
  private insets: Bands = { top: 0, bottom: 0, left: 0, right: 0 };
  /** Bands to reach by the end of the flight: the picture slides there instead of jumping. */
  private bands: { from: Bands; to: Bands } | null = null;
  /** The page leads the works, or the opening: the camera joins their path from where it was. */
  private lead: { from: Viewpoint; start: number; path: () => Viewpoint } | null = null;
  /** Degrees the camera leans by, after the pointer or the page: now, and where it goes. */
  private leaning: Angles = { azimuth: 0, polar: 0 };
  private leans: Angles = { azimuth: 0, polar: 0 };
  /** Time of the last step of that way, -1 at rest. */
  private swayed = -1;
  /** The hand is on the model: the camera waits for it to let go (see `hold`). */
  private held = false;
  private lightKey = '';
  private lastCalls = 0;
  private lastTriangles = 0;
  private peakCalls = 0;
  private rippleUntil = 0;
  /** Called once the canvas has another size: who leads the camera puts it back in its place. */
  onResize: (() => void) | null = null;
  /** Called at the start of every frame; returns true while an animation is running. */
  onFrame: ((now: number) => boolean) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: ResolvedOptions,
  ) {
    const { lowPower } = options;
    const cut = options.background === 'transparent';
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: cut, powerPreference: 'default' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const background = this.page = new Color(cut ? '#ffffff' : options.background);
    this.scene.background = cut ? null : background;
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
    this.parts = new PartRenderer(this.scene, lowPower, this.studio?.ground ?? null, this.studio?.live ?? null, options.staging);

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
      // The hand takes the camera wherever it is.
      controls.addEventListener('start', this.land);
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
    const block = new StudioLand(this.scene, live.plan, STUDIO_LAWN);
    // The soft edge of the leaves is a share of the samples of a pixel, and that share would stay in the picture:
    // the page would show through the leaves, whatever is behind them.
    if (this.options.background === 'transparent') live.foliage.material.alphaToCoverage = false;
    const trees = new StudioTrees(this.scene, live.foliage);
    const grass = new StudioGrass(this.scene, live.foliage, 700);
    return { live, ground, block, trees, grass, sky: null, light: null, backdrop: null, jobs };
  }

  /** Ground, garden, light and plants around a model. */
  private syncStudio(studio: Studio, model: SceneModel): void {
    const lawn = isLawn(model);
    const land = model.land ?? null;
    const { min, max } = this.bounds;
    const y = land ? groundLevel(model) : model.ground.y;
    const x = (min[0] + max[0]) / 2;
    const z = (min[2] + max[2]) / 2;
    const radius = Math.hypot(max[0] - min[0], max[2] - min[2]) * (lawn ? 1.9 : 1.6) + 6;
    studio.ground.set(lawn ? STUDIO_LAWN : land ? '#f1ede5' : '#dad9d6', lawn, x, y, z, radius);
    if (studio.block.sync(land, y, lawn)) this.lightKey = '';
    if (land) studio.ground.bound(studio.block.top);
    // The lawn around a pool is a part of the model: on a block, it is the turf itself.
    studio.ground.mesh.visible = !land || !model.polys.some((poly) => poly.mat === 'lawn');
    if (studio.trees.sync(this.bounds, y, lawn && this.options.trees, model.view?.azimuth, land)) this.lightKey = '';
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
    if (lawn && !land && !studio.sky) {
      studio.sky = new StudioSky(this.options.background, studio.live.fine, studio.live.later);
      this.scene.add(studio.sky.mesh);
    }
    if (studio.sky) {
      studio.sky.draw(evening);
      studio.sky.mesh.visible = lawn && !land;
      studio.sky.set(x, y, z, radius);
    }
    if (land) this.scene.background = this.options.background === 'transparent' ? null : this.page;
    else if (!lawn) this.scene.background = studio.backdrop ??= backdrop(this.options.background);
  }

  /**
   * Lets the evening fall over a model drawn by day, 0 to 1: the sun goes down in strength and in colour,
   * the lamps and the rooms light up, and the page around takes its own `background`. `lamp`: where the
   * light of the rooms comes from, then its strength.
   */
  dusk(share: number, background: string, lamp: readonly [number, number, number, number]): void {
    const { studio } = this;
    if (this.disposed || !studio) return;
    this.scene.environmentIntensity = 1 - 0.62 * share;
    this.sun.color.set('#ffecd0').lerp(DUSK, share);
    this.sun.intensity = 3.1 - 1.7 * share;
    const { siteLamp, siteGlow } = studio.live.plan.uniforms;
    siteLamp.value.set(lamp[0], lamp[1], lamp[2], lamp[3] * share);
    siteGlow.value = 0.9 * share;
    this.page.set(background);
    this.invalidate();
  }

  /** Has the graphics card prepare its programs while this side is busy with the drawings. */
  prepare(): void {
    if (this.studio) this.renderer.compile(this.scene, this.camera);
  }

  /* --------------------------------------------------------------- model */

  /** `how`: what brought this model, a choice or a dimension that is being animated (see `Staging`). */
  setModel(model: SceneModel, how: 'changed' | 'moving' | 'moved' = 'changed'): void {
    if (this.disposed) return;
    const { staging } = this.options;
    this.model = model;
    staging?.follow(model, how);
    this.cast = staging?.cast ?? '';
    this.parts.sync(staging?.drawn() ?? model, how === 'moving');
    this.fade();

    this.frontView = { ...VIEWS.front, ...model.front };
    const viewKey = model.view ? `${model.view.azimuth},${model.view.polar}` : '';
    const frameKey = `${boxKey(model.focus)}|${boxKey(model.bounds)}|${model.maxAzimuth ?? ''}`;
    if (frameKey !== this.frameKey || viewKey !== this.viewKey) {
      // A different default view (e.g. walls on both sides) resets the camera like a first mount.
      const reset = this.frameKey === '' || viewKey !== this.viewKey;
      this.frameKey = frameKey;
      this.viewKey = viewKey;
      this.defaultView = model.view ?? VIEWS.default;
      this.focus = model.focus;
      this.hull = this.hullOf(model);
      this.bounds = model.bounds;
      this.onBlock = !!model.land;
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
    if (!this.studio || this.onBlock) return this.bounds;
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

  /**
   * Where to stand and where to look, from the given angles, so that the points to frame fill the picture:
   * around the middle of the focus box, or on a block, where their outline is centred.
   */
  private fitFor(view: Angles, hull = this.hull): { distance: number; target: Vector3 } {
    const az = view.azimuth * DEG;
    const pol = view.polar * DEG;
    // Camera basis: `back` points from the target to the camera.
    const back = new Vector3(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az));
    const right = new Vector3(Math.cos(az), 0, -Math.sin(az));
    const up = new Vector3().crossVectors(back, right);
    // Only the bands left free by the page count.
    const { across, down } = this.freeBands();
    const tanH = Math.tan((FOV * DEG) / 2) * this.camera.aspect * across.share;
    const tanV = Math.tan((FOV * DEG) / 2) * down.share;
    const { min, max } = this.focus;
    const points = hull ?? [min[0], max[0]].flatMap((x) => [min[1], max[1]].flatMap((y) => [min[2], max[2]].map((z): Vec3 => [x, y, z])));
    const corner = new Vector3();
    // How far the points reach on each side of the axis, brought to the plane of the target.
    const reach = { right: -Infinity, left: -Infinity, up: -Infinity, down: -Infinity };
    for (const [x, y, z] of points) {
      corner.set(x, y, z).sub(this.center);
      const [a, b, c] = [corner.dot(right), corner.dot(up), corner.dot(back)];
      reach.right = Math.max(reach.right, a + tanH * c);
      reach.left = Math.max(reach.left, tanH * c - a);
      reach.up = Math.max(reach.up, b + tanV * c);
      reach.down = Math.max(reach.down, tanV * c - b);
    }
    const target = this.center.clone();
    if (!hull) return { target, distance: Math.max(reach.right / tanH, reach.left / tanH, reach.up / tanV, reach.down / tanV) * 1.04 };
    target.addScaledVector(right, (reach.right - reach.left) / 2).addScaledVector(up, (reach.up - reach.down) / 2);
    return { target, distance: Math.max((reach.right + reach.left) / 2 / tanH, (reach.up + reach.down) / 2 / tanV) * 1.06 };
  }

  /** Re-fits the camera to the focus box. Keeps the user's orbit and zoom ratio unless `reset`. */
  private reframe(reset: boolean): void {
    if (this.held && !reset) return;
    if (reset) this.asked = 'default';
    const previousFit = this.fitDistance;
    const { min, max } = this.focus;
    this.center.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const { distance: d, target } = this.fitFor(this.askedView);
    this.fitDistance = d;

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

    this.camera.updateProjectionMatrix();
    if (this.controls) {
      this.controls.minDistance = d * 0.35;
      this.controls.maxDistance = farthest;
    }
    // A camera on its way finds its goal by itself.
    if (this.flight) return;
    if (this.lead) {
      this.follow(performance.now());
      return;
    }
    if (reset) {
      this.look(this.goal(this.restView));
    } else {
      const { azimuth, polar, distance } = this.viewpoint();
      this.look({ azimuth, polar, distance: (distance * d) / previousFit, target });
    }
  }

  /* -------------------------------------------------------------- camera */

  /** Where the camera is now. */
  private viewpoint(): Viewpoint {
    const offset = this.camera.position.clone().sub(this.target);
    const distance = offset.length() || 1;
    return { azimuth: Math.atan2(offset.x, offset.z) / DEG, polar: Math.acos(offset.y / distance) / DEG, distance, target: this.target.clone() };
  }

  /** Puts the camera somewhere, at once. */
  private look({ azimuth, polar, distance, target }: Viewpoint): void {
    const az = azimuth * DEG;
    const pol = polar * DEG;
    this.target.copy(target);
    this.camera.position.set(
      target.x + distance * Math.sin(pol) * Math.sin(az),
      target.y + distance * Math.cos(pol),
      target.z + distance * Math.sin(pol) * Math.cos(az),
    );
    this.camera.lookAt(target);
    if (this.controls) {
      this.controls.target.copy(target);
      this.controls.update();
    }
  }

  /** Where the camera has to be to frame what is shown, or the points it is given, from the angles of a view. */
  private goal(view: Angles, points?: readonly Vec3[]): Viewpoint {
    const { azimuth, polar } = this.leaning;
    return { azimuth: view.azimuth + azimuth, polar: Math.min(88, Math.max(4, view.polar + polar)), ...this.fitFor(view, points) };
  }

  /** Puts the camera between two looks, `k` from the first to the second, 0 to 1; `aside`: degrees added to both. */
  travel(from: Look, to: Look, k: number, aside: Angles = { azimuth: 0, polar: 0 }): void {
    if (this.disposed) return;
    this.flight = null;
    const turned = ({ azimuth, polar, points }: Look): Viewpoint => this.goal({ azimuth: azimuth + aside.azimuth, polar: Math.max(4, Math.min(88, polar + aside.polar)) }, points);
    const start = turned(from);
    const end = turned(to);
    const t = Math.min(1, Math.max(0, k));
    // Each metre counts more from close by: the camera comes nearer at an even pace.
    this.look({ ...this.between(start, end, t), distance: start.distance * (end.distance / start.distance) ** t });
    this.invalidate();
  }

  /**
   * The hand of the client pulls the model by one of its edges: the camera stays where it is, or the edge
   * would leave the finger. Once it is let go, the camera goes back to frame the model.
   */
  hold(on: boolean): void {
    if (this.disposed || this.held === on) return;
    this.held = on;
    if (on) {
      this.settle();
      return;
    }
    const { azimuth, polar, distance } = this.viewpoint();
    const ratio = distance / this.fitDistance;
    const { min, max } = this.focus;
    const from = this.viewpoint();
    this.reframe(false);
    this.look(from);
    // The client who had come closer stays as close.
    this.fly({ azimuth: azimuth - this.leaning.azimuth, polar: polar - this.leaning.polar }, FLIGHT_MS, from, Math.abs(ratio - 1) < 0.35 ? 1 : ratio);
    this.center.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
  }

  /** Where the camera comes from when the model builds itself: farther, higher, nearly in front of it. */
  private threshold(): Viewpoint {
    const { azimuth, polar, distance, target } = this.goal(this.defaultView);
    return { azimuth: azimuth * 0.12, polar: Math.max(8, polar - 14), distance: distance * 1.32, target };
  }

  /** `zoom`: how far the camera ends, from the distance that frames the model. */
  private fly(view: Angles, ms: number, from = this.viewpoint(), zoom = 1): void {
    this.lead = null;
    if (this.options.reducedMotion || ms <= 0) {
      this.settle();
      this.look(this.arrival({ view, zoom }));
    } else {
      this.slide(1);
      this.flight = { from, view, zoom, start: -1, ms };
    }
    this.invalidate();
  }

  private arrival({ view, zoom }: { view: Angles; zoom: number }): Viewpoint {
    const goal = this.goal(view);
    return { ...goal, distance: goal.distance * zoom };
  }

  /** Moves the camera on its way. Returns false once it has arrived. */
  private steer(now: number): boolean {
    const { flight } = this;
    if (!flight) return false;
    if (flight.start < 0) flight.start = now;
    const t = Math.min(1, (now - flight.start) / flight.ms);
    if (t >= 1) this.flight = null;
    this.slide(glide(t));
    this.look(this.between(flight.from, this.arrival(flight), glide(t)));
    return t < 1;
  }

  /** Brings the bands covered by the page to their new sizes, `k` of the way, 0 to 1. */
  private slide(k: number): void {
    if (!this.bands) return;
    const { from, to } = this.bands;
    const mix = (side: keyof Bands): number => from[side] + (to[side] - from[side]) * k;
    this.insets = k >= 1 ? to : { top: mix('top'), bottom: mix('bottom'), left: mix('left'), right: mix('right') };
    if (k >= 1) this.bands = null;
    this.applyInsets();
  }

  /** The end of a flight, or of the path that the page led: what was on its way arrives. */
  private settle(): void {
    this.flight = null;
    this.lead = null;
    this.slide(1);
  }

  private between(from: Viewpoint, to: Viewpoint, k: number): Viewpoint {
    const mix = (a: number, b: number): number => a + (b - a) * k;
    // The shortest way around.
    const turn = ((((to.azimuth - from.azimuth) % 360) + 540) % 360) - 180;
    return { azimuth: from.azimuth + turn * k, polar: mix(from.polar, to.polar), distance: mix(from.distance, to.distance), target: from.target.clone().lerp(to.target, k) };
  }

  private readonly land = (): void => {
    this.settle();
  };

  /* ------------------------------------------------------------- staging */

  /** Points to keep in the picture: those of the model, or of its layers once they are apart. */
  private hullOf(model: SceneModel, open = this.options.staging?.isOpen ?? false): readonly Vec3[] | null {
    const { staging, trees } = this.options;
    const { land, frame } = model;
    const points = staging && open ? staging.hull() : frame;
    if (!points || !land) return points ?? null;
    const ground = groundLevel(model);
    const tops = trees && isLawn(model) ? landSpots(land, Math.round(model.bounds.max[1]), model.view?.azimuth) : [];
    return [...points, ...tops.map(({ x, z, height }): Vec3 => [x, ground + height * 0.94, z])];
  }

  /** The view a scene starts from, or the one that shows its layers best once they are apart. */
  private get restView(): Angles {
    return this.options.staging?.isOpen ? this.openView : this.defaultView;
  }

  private get askedView(): Angles {
    return this.asked === 'default' ? this.restView : this.asked === 'front' ? this.frontView : VIEWS[this.asked];
  }

  private get openView(): Angles {
    const { azimuth, polar } = this.defaultView;
    const { turn } = this.options;
    if (!turn) return this.defaultView;
    return { azimuth: azimuth + (azimuth < 0 ? -1 : 1) * (turn.azimuth ?? 0), polar: Math.max(20, Math.min(84, polar + (turn.polar ?? 0))) };
  }

  /** The contact shades follow the pieces that cast them. */
  private fade(): void {
    if (this.studio) this.studio.live.plan.uniforms.siteFade.value = this.options.staging?.shade ?? 1;
  }

  /** Plays the works from the start: the pieces come one after the other, and the camera with them. */
  build(): void {
    const { staging } = this.options;
    if (this.disposed || !staging) return;
    this.asked = 'default';
    staging.play();
    this.restage();
    this.fly(this.defaultView, WORKS_MS + 500, this.threshold());
    if (this.flight) this.look(this.threshold());
  }

  /** Puts the works at a given point, 0 to 1, with the camera on its way when `led`. */
  setProgress(progress: number, led: boolean): void {
    const { staging } = this.options;
    if (this.disposed || !staging) return;
    if (led) this.asked = 'default';
    staging.setProgress(progress);
    this.restage();
    const share = glide(Math.min(1, Math.max(0, progress)));
    this.join(led ? () => this.between(this.threshold(), this.goal(this.defaultView), share) : null);
  }

  /** The camera takes the path that the page leads, from where it is. Null: the client has it back. */
  private join(path: (() => Viewpoint) | null): void {
    if (!path) {
      this.lead = null;
      return;
    }
    const start = this.lead ? this.lead.start : performance.now();
    const from = this.lead?.from ?? this.viewpoint();
    this.settle();
    this.lead = { from, start, path };
    this.follow(performance.now());
  }

  /** The camera on the path of the page, which it joins softly. Returns false once it is there. */
  private follow(now: number): boolean {
    const { lead } = this;
    if (!lead) return false;
    const k = this.options.reducedMotion ? 1 : Math.min(1, Math.max(0, (now - lead.start) / JOIN_MS));
    this.look(this.between(lead.from, lead.path(), glide(k)));
    return k < 1;
  }

  /** Opens the model layer by layer, or closes it. */
  explode(open: boolean): void {
    const { staging } = this.options;
    if (this.disposed || !staging || !this.model || staging.isOpen === open) return;
    this.asked = 'default';
    staging.explode(open);
    this.reopen(this.model);
    this.fly(this.restView, OPENING_MS);
  }

  /** Opens the model as far as `share`, 0 to 1, at once, for a page that leads it. `led`: the camera follows. */
  setOpening(share: number, led: boolean): void {
    const { staging } = this.options;
    const { model } = this;
    if (this.disposed || !staging || !model) return;
    const far = Math.min(1, Math.max(0, share));
    staging.setOpening(far);
    this.reopen(model);
    if (!led) {
      this.join(null);
      return;
    }
    const hulls = [this.hullOf(model, false), this.hullOf(model, true)] as const;
    // The camera goes with the layer that goes farthest: nothing leaves the picture on the way.
    const lead = Math.max(0, ...staging.moment.open);
    this.join(() => this.between(this.goal(this.defaultView, hulls[0] ?? undefined), this.goal(this.openView, hulls[1] ?? undefined), lead));
  }

  /** What there is to frame has changed: the model has opened, or closed. */
  private reopen(model: SceneModel): void {
    this.restage();
    this.hull = this.hullOf(model);
    this.fitDistance = this.goal(this.restView).distance;
    if (this.controls) this.controls.maxDistance = Math.max(this.controls.maxDistance, this.fitDistance * 1.3);
  }

  /** Leans over the model, in degrees, after the pointer or the page: the camera goes there softly, wherever the client has put it. */
  lean(azimuth: number, polar: number): void {
    if (this.disposed || this.options.reducedMotion) return;
    this.leans = { azimuth, polar };
    this.invalidate();
  }

  /** The camera on its way to where it leans. Returns false once it is there. */
  private sway(now: number): boolean {
    const { leaning, leans } = this;
    const gap = { azimuth: leans.azimuth - leaning.azimuth, polar: leans.polar - leaning.polar };
    if (!gap.azimuth && !gap.polar) return false;
    const there = Math.abs(gap.azimuth) + Math.abs(gap.polar) < 0.02;
    const dt = this.swayed < 0 ? 16 : Math.min(64, Math.max(1, now - this.swayed));
    const k = there ? 1 : 1 - Math.exp(-dt / LEAN_MS);
    this.swayed = there ? -1 : now;
    const step = { azimuth: gap.azimuth * k, polar: gap.polar * k };
    this.leaning = { azimuth: leaning.azimuth + step.azimuth, polar: leaning.polar + step.polar };
    // A camera on its way, or led by the page, finds its goal by itself.
    if (!this.flight && !this.lead) {
      const at = this.viewpoint();
      this.look({ ...at, azimuth: at.azimuth + step.azimuth, polar: Math.min(88, Math.max(4, at.polar + step.polar)) });
    }
    return !there;
  }

  highlight(ids: readonly string[] | null): void {
    const { staging } = this.options;
    if (this.disposed || !staging) return;
    staging.highlight(ids);
    this.restage();
  }

  /** Where the layers are on screen, in CSS pixels from the corner of the canvas: their right end, or their left one. */
  anchors(side: 'left' | 'right' = 'right'): LayerAnchor[] {
    const { staging } = this.options;
    if (!staging) return [];
    const { azimuth } = this.viewpoint();
    this.camera.updateMatrixWorld();
    const { x, y, z } = this.camera.position;
    return anchorsOf(staging.plan, staging.moment, azimuth, side === 'left' ? -1 : 1, [x, y, z]).map(({ at, ...rest }) => ({ ...rest, ...this.onScreen(new Vector3(...at)) }));
  }

  /** Turn of each layer of the project in the works, 0 to 1, in the order in which they come. */
  steps(): LayerStep[] {
    const { staging } = this.options;
    if (!staging) return [];
    const { layers, turns } = staging.plan;
    return layers.flatMap(({ id, site }, i) => {
      const turn = turns[i];
      return turn && !site ? [{ id, from: turn[0], to: turn[1] }] : [];
    });
  }

  /**
   * Edge of some layers along an axis of the model, for a page that lets the client pull it: where it is
   * on screen, and how far one metre goes there. `centred`: the other side moves as much, the other way.
   */
  edge(ids: readonly string[], axis: 'x' | 'z'): LayerEdge | null {
    const { staging } = this.options;
    if (!staging || this.disposed) return null;
    const box = boxOf(staging.plan, ids);
    if (!box) return null;
    const { min, max } = box;
    const middle = (i: 0 | 1 | 2): number => (min[i] + max[i]) / 2;
    const at = new Vector3(axis === 'x' ? max[0] : middle(0), middle(1), axis === 'z' ? max[2] : middle(2));
    const [low, high] = axis === 'x' ? [min[0], max[0]] : [min[2], max[2]];
    this.camera.updateMatrixWorld();
    const further = this.onScreen(at.clone().add(new Vector3(axis === 'x' ? 0.5 : 0, 0, axis === 'z' ? 0.5 : 0)));
    const here = this.onScreen(at);
    return { x: here.x, y: here.y, dx: (further.x - here.x) * 2, dy: (further.y - here.y) * 2, centred: Math.abs(low + high) < 0.1 * (high - low), size: high - low };
  }

  /** A point of the scene in CSS pixels from the corner of the canvas. */
  private onScreen(point: Vector3): { x: number; y: number } {
    point.project(this.camera);
    return { x: ((point.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - point.y) / 2) * this.canvas.clientHeight };
  }

  /** Points of the scene on screen, in CSS pixels; `front`: false behind the camera. */
  locate(points: Readonly<Record<string, Vec3>>): Array<LayerAnchor & { front: boolean }> {
    this.camera.updateMatrixWorld();
    return Object.entries(points).map(([id, [x, y, z]]) => {
      const point = new Vector3(x, y, z);
      const front = point.clone().applyMatrix4(this.camera.matrixWorldInverse).z < -this.camera.near;
      return { id, ...this.onScreen(point), front };
    });
  }

  /** Line of sight through a point of the canvas, in CSS pixels from its corner: where it starts, where it goes. */
  sight(x: number, y: number): { from: Vec3; way: Vec3 } {
    this.camera.updateMatrixWorld();
    const far = new Vector3((x / this.canvas.clientWidth) * 2 - 1, 1 - (y / this.canvas.clientHeight) * 2, 0.5).unproject(this.camera);
    const { position } = this.camera;
    const way = far.sub(position).normalize();
    return { from: [position.x, position.y, position.z], way: [way.x, way.y, way.z] };
  }

  /** Has the staging drawn as the page has just set it. */
  refresh(): void {
    if (!this.disposed) this.restage();
  }

  /** The staging has moved: the pieces follow, and those that come or go are drawn or not. */
  private restage(): void {
    const { staging } = this.options;
    const drawn = staging && staging.cast !== this.cast ? staging.drawn() : null;
    if (staging && drawn) {
      this.cast = staging.cast;
      this.parts.sync(drawn);
    } else {
      this.parts.repose();
    }
    this.fade();
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  }

  /**
   * Frames the focus box in the band of the canvas that the page leaves free (view buttons over its
   * top, figures over its bottom, labels on its sides): the camera is moved back, and the picture
   * shifted to the middle of that band. The user's orbit and zoom ratio are kept.
   */
  setInsets({ top, bottom, left = 0, right = 0 }: SceneInsets): void {
    if (this.disposed) return;
    const next = { top: Math.round(top), bottom: Math.round(bottom), left: Math.round(left), right: Math.round(right) };
    if (JSON.stringify(next) === JSON.stringify(this.bands?.to ?? this.insets)) return;
    if (this.flight) {
      this.bands = { from: this.insets, to: next };
      this.invalidate();
      return;
    }
    this.insets = next;
    this.applyInsets();
    if (this.frameKey !== '') this.reframe(false);
    this.invalidate();
  }

  private freeBands(): { across: { share: number; shift: number }; down: { share: number; shift: number } } {
    const { top, bottom, left, right } = this.insets;
    return { across: freeBand(this.canvas.clientWidth, left, right), down: freeBand(this.canvas.clientHeight, top, bottom) };
  }

  private applyInsets(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;
    const { across, down } = this.freeBands();
    // A negative offset moves the picture down, or to the right, by as much.
    if (across.shift === 0 && down.shift === 0) this.camera.clearViewOffset();
    else this.camera.setViewOffset(width, height, -across.shift, -down.shift, width, height);
  }

  setView(view: SceneView): void {
    if (this.disposed) return;
    this.asked = view;
    this.fitDistance = this.fitFor(this.askedView).distance;
    this.fly(this.askedView, this.options.staging ? FLIGHT_MS : 0);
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
    const { staging } = this.options;
    const staged = staging?.tick(now) ?? false;
    if (staged) this.restage();
    const swaying = this.sway(now);
    const flying = this.steer(now) || (this.lead !== null && this.follow(now));
    // Water ripples drift on every drawn frame, and on their own for a short while after a change.
    const rippling = !this.options.reducedMotion && this.parts.drift(now) && now < this.rippleUntil;
    // With damping, update() keeps emitting `change` (→ invalidate) until the camera settles.
    this.controls?.update();
    this.draw();
    if (animating || staged || swaying || flying || rippling) this.invalidate();
  };

  private draw(): void {
    for (const job of this.studio?.jobs.splice(0) ?? []) job();
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    this.lastCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;
    this.peakCalls = Math.max(this.peakCalls, this.lastCalls);
    this.options.onDraw?.();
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
    this.onResize?.();
    return true;
  }

  snapshot(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (this.disposed || this.lost) {
        reject(new Error('scene3d: no live WebGL context to snapshot'));
        return;
      }
      const shoot = (): void => {
        // The drawing buffer is only guaranteed until the end of the task that rendered it.
        this.renderNow();
        this.canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('scene3d: the canvas could not be encoded'));
        }, 'image/png');
      };
      const { staging } = this.options;
      if (!staging || !this.model || !(staging.posed || this.flight)) {
        shoot();
        return;
      }
      // A picture to keep shows the finished model, whatever is being played.
      const { hull, flight, model } = this;
      const kept = this.viewpoint();
      staging.finished(() => {
        this.hull = this.hullOf(model);
        this.restage();
        this.look(this.goal(this.defaultView));
        shoot();
      });
      this.hull = hull;
      this.restage();
      this.look(kept);
      this.flight = flight;
      this.renderNow();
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
      this.controls.removeEventListener('start', this.land);
      this.controls.dispose();
    }
    this.parts.dispose();
    const { studio } = this;
    if (studio) {
      for (const piece of [studio.trees, studio.grass, studio.block, studio.sky, studio.ground, studio.light?.environment, studio.backdrop, studio.live]) piece?.dispose();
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
