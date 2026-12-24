/**
 * Android: the product over the picture of the camera, in a session opened by the page (WebXR). It has
 * its own renderer: the one of the page keeps its picture and its settings for the return.
 */
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  ShadowMaterial,
  ShapeUtils,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GROUND_DROP } from '../model/common';
import type { ResolvedPool } from '../params';
import { skyEnvironment } from '../three/studio';
import type { SceneParams } from '../types';
import type { Baked } from './bake';
import { bake } from './bake';
import { Swipe, facing, isFloor, settle } from './gestures';
import type { ArSession, ArSessionOptions, ArState } from './index';
import { dugPool } from './pool-top';
import { productOf } from './product';

type Pt = readonly [number, number];

/** The ray that looks for the ground leans down: the phone is held straight, not towards the feet. The aim stays above the texts of the page. */
const LEAN = (12 * Math.PI) / 180;
/** The footprint waits this long (ms) before it says that the ground is lost. */
const PATIENCE = 700;
/** The model grows out of the ground in this time (ms). */
const RISE = 650;

/* -------------------------------------------------------------- pieces */

/** Horizontal sheet facing up, with a hole or not. */
function sheet(contour: readonly Pt[], hole: readonly Pt[] = []): BufferGeometry {
  const toVector = ([x, z]: Pt): Vector2 => new Vector2(x, z);
  const points = [...contour, ...hole];
  const faces = ShapeUtils.triangulateShape(contour.map(toVector), hole.length ? [hole.map(toVector)] : []);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points.flatMap(([x, z]) => [x, 0, z])), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(points.flatMap(() => [0, 1, 0])), 3));
  const area = (a: Pt, b: Pt, c: Pt): number => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  geometry.setIndex(
    faces.flatMap(([a = 0, b = 0, c = 0]) => {
      const [p, q, r] = [points[a], points[b], points[c]];
      // Seen from above, X to the right and Z towards the viewer: this order faces up.
      return p && q && r && area(p, q, r) > 0 ? [a, c, b] : [a, b, c];
    }),
  );
  return geometry;
}

const rectangle = (x: number, z: number): Pt[] => [[-x, -z], [x, -z], [x, z], [-x, z]];
const circle = (r: number): Pt[] => Array.from({ length: 40 }, (_, i) => [r * Math.cos((i * Math.PI) / 20), r * Math.sin((i * Math.PI) / 20)] as const);

/** Where the model will stand: its real footprint on the ground, and the point that is aimed at. */
interface Mark {
  group: Group;
  plan: Group;
  /** Half sizes of the footprint. */
  x: number;
  z: number;
}

function mark(x: number, z: number, accent: string): Mark {
  const line = Math.max(0.004, Math.min(0.045, Math.min(x, z) * 0.03));
  const paint = (color: string, opacity: number): MeshBasicMaterial => new MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
  const white = paint('#ffffff', 0.95);
  const edge = new Mesh(sheet(rectangle(x, z), rectangle(x - line, z - line)), white);
  const plan = new Group();
  plan.add(new Mesh(sheet(rectangle(x, z)), paint(accent, 0.3)), edge);
  const ring = new Mesh(sheet(circle(line * 2.6), circle(line * 1.8)), white);
  edge.renderOrder = ring.renderOrder = 1;
  const group = new Group();
  group.add(plan, ring);
  group.visible = false;
  return { group, plan, x, z };
}

/** The product, with the ground it hides and the shade it casts. */
function build(params: SceneParams): { baked: Baked; model: Group; reach: number } {
  const product = productOf(params);
  const textureSize = product.mode === 'table' ? 512 : 1024;
  const dug = product.params.preset === 'piscine' ? dugPool(product.params as ResolvedPool, product.model, textureSize) : null;
  const baked = dug
    ? bake({ ...product, model: dug.model }, { textureSize, underground: true, floor: -GROUND_DROP, drawings: dug.drawings })
    : bake(product, { textureSize });
  const box = new Box3().setFromObject(baked.group);
  const reach = Math.hypot(Math.max(box.max.x, -box.min.x), box.max.y, Math.max(box.max.z, -box.min.z));

  const model = new Group();
  model.add(baked.group);
  const cut = dug?.opening.map(([x, z]) => [x - baked.origin.x, z - baked.origin.z] as const);
  const shade = new Mesh(sheet(rectangle(reach * 3, reach * 3), cut), new ShadowMaterial({ opacity: 0.34, depthWrite: false }));
  shade.position.y = reach * 0.0004;
  shade.receiveShadow = true;
  shade.renderOrder = 1;
  model.add(shade);
  if (cut) {
    // The ground of the client, unseen: it hides what the basin has around its opening.
    const ground = new Mesh(sheet(rectangle(40, 40), cut), new MeshBasicMaterial({ colorWrite: false }));
    ground.renderOrder = -1;
    model.add(ground);
  }
  model.visible = false;
  return { baked, model, reach };
}

function release(group: Group): void {
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    (object.material as MeshBasicMaterial).dispose();
  });
}

/* ------------------------------------------------------------- session */

export async function runSession(session: XRSession, params: SceneParams, options: ArSessionOptions): Promise<ArSession> {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.05, 100);
  const sky = skyEnvironment(renderer);
  scene.environment = sky.texture;
  scene.environmentIntensity = 0.62;
  const sun = new DirectionalLight('#ffeed3', 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 2.5;
  // More light from below than in the scene of the page: there is no ground here to send it back.
  scene.add(sun, sun.target, new HemisphereLight('#ffffff', '#d8d4cb', 0.8));

  let state: ArState = 'preparing';
  const become = (next: ArState): void => {
    if (next === state) return;
    state = next;
    options.onState(next);
  };

  let over = false;
  let source: XRHitTestSource | undefined;
  let anchor: XRAnchor | null = null;
  let built: ReturnType<typeof build> | null = null;
  let aim: Mark | null = null;
  const onOverlay = (event: Event): void => {
    // A button of the page is not a touch of the ground.
    if ((event.target as Element | null)?.closest?.('button, a')) event.preventDefault();
  };
  options.overlay.addEventListener('beforexrselect', onOverlay);

  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  const cleared = (): void => {
    over = true;
    options.overlay.removeEventListener('beforexrselect', onOverlay);
    source?.cancel();
    renderer.setAnimationLoop(null);
    built?.baked.dispose();
    if (built) release(built.model);
    if (aim) release(aim.group);
    sky.dispose();
    sun.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
  // Whatever fails or whoever leaves, the session always ends: everything is released there.
  try {
    await renderer.xr.setSession(session);
  } finally {
    // After the listener of three, which still needs its context.
    session.addEventListener('end', cleared);
  }

  const viewer = await session.requestReferenceSpace('viewer');
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const eye = new Vector3();
  const spot = new Vector3();
  const matrix = new Matrix4();
  /** Last place of the anchor. */
  let held: Vector3 | null = null;
  /** Heading of the model: towards the client, until a finger turns it. Once along a wall, it stays along it. */
  let yaw = 0;
  let turned = false;
  let seen = -Infinity;
  let born = -Infinity;
  let wanted = false;
  let swipe: { finger: XRInputSource; path: Swipe } | null = null;

  /** The nearest floor in the way of the leaning ray, brought to `spot`. */
  const lookForFloor = (frame: XRFrame, space: XRReferenceSpace): XRHitTestResult | null => {
    for (const hit of source ? frame.getHitTestResults(source) : []) {
      const pose = hit.getPose(space);
      if (!pose) continue;
      const m = pose.transform.matrix;
      if (!isFloor({ x: m[4] ?? 0, y: m[5] ?? 0, z: m[6] ?? 0 })) continue;
      spot.set(m[12] ?? 0, m[13] ?? 0, m[14] ?? 0);
      return hit;
    }
    return null;
  };

  /** Light from above the shoulder of the client, whatever way the model turns afterwards. */
  const light = (heading: number, reach: number): void => {
    sun.position.set(-0.55, 1.2, 0.8).normalize().multiplyScalar(reach * 3).applyAxisAngle(new Vector3(0, 1, 0), heading).add(spot);
    sun.target.position.copy(spot);
    const { camera: box } = sun.shadow;
    Object.assign(box, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 1.5, far: reach * 4.5 });
    box.updateProjectionMatrix();
    sun.shadow.normalBias = reach * 0.005;
    renderer.shadowMap.needsUpdate = true;
  };

  const put = (hit: XRHitTestResult, now: number): void => {
    if (!built || !aim) return;
    const heading = facing(spot, eye);
    aim.group.updateMatrixWorld(true);
    spot.setFromMatrixPosition(aim.plan.matrixWorld);
    built.model.position.copy(spot);
    built.model.rotation.y = yaw;
    built.model.visible = true;
    aim.group.visible = false;
    light(heading, built.reach);
    born = quiet ? -Infinity : now;
    become('placed');
    // The phone corrects its idea of the room as it walks: the anchor follows.
    hit.createAnchor?.().then(
      (made) => {
        if (over || state !== 'placed') made.delete();
        else anchor = made;
      },
      () => undefined,
    );
  };

  const search = (now: number, frame: XRFrame, space: XRReferenceSpace): void => {
    if (!aim || !built) return;
    const hit = lookForFloor(frame, space);
    if (!hit) {
      if (now - seen > PATIENCE) {
        aim.group.visible = false;
        wanted = false;
        become('searching');
      }
      return;
    }
    seen = now;
    const { group, plan } = aim;
    if (group.visible) group.position.lerp(spot, 0.35);
    else group.position.copy(spot);
    spot.copy(group.position);
    const front = facing(spot, eye);
    if (!turned) yaw = front;
    plan.rotation.y = yaw;
    if (built.baked.denominator === 1) {
      // At real size, one aims at the near edge: the product stands beyond it, not around the client.
      const away = Math.abs(aim.x * Math.sin(yaw - front)) + Math.abs(aim.z * Math.cos(yaw - front));
      plan.position.set(-Math.sin(front) * away, 0, -Math.cos(front) * away);
    }
    group.visible = true;
    become('aiming');
    if (wanted) {
      wanted = false;
      put(hit, now);
    }
  };

  const turn = (frame: XRFrame): void => {
    if (!swipe || !built) return;
    const ray = frame.getPose(swipe.finger.targetRaySpace, viewer);
    if (!ray) return;
    const m = ray.transform.matrix;
    const angle = swipe.path.move({ x: -(m[8] ?? 0), y: -(m[9] ?? 0), z: -(m[10] ?? 0) });
    if (!angle) return;
    yaw += angle;
    turned = true;
    built.model.rotation.y = yaw;
    renderer.shadowMap.needsUpdate = true;
  };

  renderer.setAnimationLoop((now: number, frame?: XRFrame) => {
    const space = renderer.xr.getReferenceSpace();
    if (!frame || !space) return;
    const pose = frame.getViewerPose(space);
    if (pose) eye.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
    if (built && source && pose) {
      if (state === 'placed') turn(frame);
      else search(now, frame, space);
    }
    if (built && state === 'placed') {
      const pose = anchor && frame.trackedAnchors?.has(anchor) ? frame.getPose(anchor.anchorSpace, space) : undefined;
      if (pose) {
        const place = new Vector3().setFromMatrixPosition(matrix.fromArray(pose.transform.matrix));
        // The sun moves along, so that the shade needs no new drawing.
        if (held) for (const object of [built.model, sun, sun.target]) object.position.add(place).sub(held);
        held = place;
      }
      const height = settle((now - born) / RISE);
      if (built.model.scale.y !== height) {
        built.model.scale.y = Math.max(0.001, height);
        renderer.shadowMap.needsUpdate = true;
      }
    }
    renderer.render(scene, camera);
  });

  session.addEventListener('selectstart', (event) => {
    if (state !== 'placed' || swipe) return;
    const ray = event.frame.getPose(event.inputSource.targetRaySpace, viewer);
    if (!ray) return;
    const m = ray.transform.matrix;
    swipe = { finger: event.inputSource, path: new Swipe({ x: -(m[8] ?? 0), y: -(m[9] ?? 0), z: -(m[10] ?? 0) }) };
  });
  session.addEventListener('selectend', (event) => {
    if (swipe?.finger === event.inputSource) swipe = null;
  });
  // The answer of a hit test only lives for one frame: the next one puts the model.
  session.addEventListener('select', () => {
    if (state === 'aiming') wanted = true;
  });

  // The camera shows its picture before the model is made.
  await new Promise((resolve) => setTimeout(resolve, 60));
  if (!over) {
    built = build(params);
    const box = new Box3().setFromObject(built.baked.group);
    aim = mark(box.max.x, box.max.z, options.accent ?? '#2d5a3f');
    scene.add(built.model, aim.group);
    light(0, built.reach);
    await renderer.compileAsync(scene, camera);
  }
  if (!over) {
    const offsetRay = new XRRay({ x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: -Math.sin(LEAN), z: -Math.cos(LEAN), w: 0 });
    source = await session.requestHitTestSource?.({ space: viewer, offsetRay });
    if (!source) throw new Error('scene3d: no hit test');
    become('searching');
  }

  return {
    denominator: built?.baked.denominator ?? 1,
    lift() {
      if (state !== 'placed' || !built) return;
      anchor?.delete();
      anchor = held = null;
      swipe = null;
      seen = -Infinity;
      built.model.visible = false;
      become('searching');
    },
    end() {
      if (!over) session.end().catch(() => undefined);
    },
  };
}
