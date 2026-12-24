/**
 * Hand and eye geometry of the session, without WebXR nor three: directions in, angles out.
 */
export interface Direction {
  x: number;
  y: number;
  z: number;
}

/** A tilted ground is a wall, a chair or a mistake of the sensors: the normal must point up. */
const UPRIGHT = 0.75;

export function isFloor(normal: Direction): boolean {
  return normal.y >= UPRIGHT * Math.hypot(normal.x, normal.y, normal.z);
}

/** Yaw that turns the front of the model (+Z) from `place` towards the camera. */
export function facing(place: Direction, camera: Direction): number {
  return Math.atan2(camera.x - place.x, camera.z - place.z);
}

/** Turn per angle swept by the finger: from one side of the screen to the other, about half a turn. */
const GAIN = 4.5;
/** Under this angle (radians), a finger that wavers is still a touch. */
const STILL = 0.03;

/**
 * A finger on the screen, followed by the direction of its ray in front of the phone. Tells how much to
 * turn the model at each move, and whether the finger ever left its place.
 */
export class Swipe {
  private readonly start: number;
  private last: number;
  dragged = false;

  constructor(ray: Direction) {
    this.start = this.last = Swipe.angle(ray);
  }

  private static angle(ray: Direction): number {
    return Math.atan2(ray.x, -ray.z);
  }

  /** Rotation to add to the yaw of the model, in radians. */
  move(ray: Direction): number {
    const angle = Swipe.angle(ray);
    if (!this.dragged && Math.abs(angle - this.start) < STILL) return 0;
    this.dragged = true;
    const turn = (angle - this.last) * GAIN;
    this.last = angle;
    return turn;
  }
}

/** Share of the way at time `t` (0 to 1), fast then gentle. */
export const settle = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
