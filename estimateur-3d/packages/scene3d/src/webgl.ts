/** Environment probes. No dependency on three: this file is part of the light entry. */

let webglSupport: boolean | null = null;

/** True when a WebGL (1 or 2) context can be created. The result is cached. */
export function canUseWebGL(): boolean {
  if (webglSupport !== null) return webglSupport;
  webglSupport = false;
  if (typeof document === 'undefined' || typeof WebGLRenderingContext === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    webglSupport = gl !== null;
    // Free the probe context right away: mobile browsers only allow a few.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

/** Heuristic used when `SceneOptions.lowPower` is not given. */
export function isLowPowerDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return true;
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) return true;
  return nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 4;
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
