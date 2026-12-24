/**
 * The product at home, through the camera of the phone: light entry. What the device can do is known
 * without loading anything; three, the models and the exporter come with the first touch of the button.
 */
import type { SceneParams } from '../types';

export { arMode, arRoute } from './support';
export type { ArMode, ArRoute } from './support';

/* ------------------------------------------------------- iPhone and iPad */

export interface ArFileOptions {
  /** Strip under the view, with a button that brings back to the page. Some versions of iOS leave it out for a file made in the page. */
  banner?: { action: string; title: string; subtitle: string; price: string; onAction: () => void };
}

/** File ready for the viewer of the system. It stays on the device. */
export interface ArFile {
  bytes: number;
  /** 1 at real size, 25 for a model at 1/25. */
  denominator: number;
  /** Opens the viewer. Works again and again, until `dispose`. */
  open(): void;
  dispose(): void;
}

/** Makes the USDZ file of a configuration, for the route `quick-look`. */
export async function makeArFile(params: SceneParams, options: ArFileOptions = {}): Promise<ArFile> {
  const { quickLookFile } = await import('./quick-look');
  return quickLookFile(params, options);
}

/* --------------------------------------------------------------- Android */

/**
 * - `preparing`: the camera is on, the model is on its way;
 * - `searching`: no floor found yet, the phone should look at it and move a little;
 * - `aiming`: the footprint follows the middle of the screen, a touch puts the model there;
 * - `placed`: a finger dragged sideways turns it.
 */
export type ArState = 'preparing' | 'searching' | 'aiming' | 'placed';

export interface ArSessionOptions {
  /** Element of the page shown over the camera: texts and buttons. */
  overlay: HTMLElement;
  /** Colour of the footprint on the ground. */
  accent?: string;
  onState: (state: ArState) => void;
  /** The camera is off, whoever closed it. */
  onEnd: () => void;
}

export interface ArSession {
  /** 1 at real size, 25 for a model at 1/25. */
  denominator: number;
  /** Takes the model back, to put it elsewhere. */
  lift(): void;
  end(): void;
}

/**
 * Opens the camera, for the route `webxr`. To be called in the very touch of the button: the browser
 * refuses it otherwise, which is why the model is loaded afterwards.
 * When the camera stays closed, fails with a `NotAllowedError`, whatever the browser says: for Chrome, a
 * client who refuses is a « not supported configuration ».
 */
export async function openArSession(params: SceneParams, options: ArSessionOptions): Promise<ArSession> {
  if (!navigator.xr) throw new Error('scene3d: no WebXR');
  const session = await navigator.xr
    .requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay', 'anchors'],
      domOverlay: { root: options.overlay },
    })
    .catch((cause: unknown) => {
      throw new DOMException(String(cause), 'NotAllowedError');
    });
  let ended = false;
  session.addEventListener('end', () => {
    ended = true;
    options.onEnd();
  });
  options.onState('preparing');
  try {
    const { runSession } = await import('./session');
    return await runSession(session, params, options);
  } catch (error) {
    if (!ended) await session.end().catch(() => undefined);
    throw error;
  }
}
