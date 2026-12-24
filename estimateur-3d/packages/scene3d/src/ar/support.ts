/**
 * What the device can do to show the product at home, and in which form. Part of the light entry:
 * no dependency on three, nothing is loaded here.
 */
import type { PresetName, ScenePreset } from '../types';

/**
 * - `quick-look`: the viewer of the iPhone and the iPad, opened by a link to a USDZ file made on the device.
 * - `webxr`: a session opened by the page itself (Chrome on Android).
 */
export type ArRoute = 'quick-look' | 'webxr';

/** `real`: the product at its real size, on the ground of the client. `table`: a scale model on a table. */
export type ArMode = 'real' | 'table';

/** Products that stand in a garden, a yard or a kitchen. The others are whole houses or rooms. */
const REAL_SIZE: ReadonlySet<PresetName> = new Set(['pergola', 'carport', 'veranda', 'cloture', 'terrasse', 'piscine', 'kitchen']);

export function arMode(preset: ScenePreset): ArMode {
  return REAL_SIZE.has(preset.preset) ? 'real' : 'table';
}

/**
 * Safari says it itself. Chrome for iPhone does not, but opens the same links (chromium,
 * ar_quick_look_tab_helper.mm, `blob:` addresses included). The browsers built into other
 * applications neither say it nor do it.
 */
function opensQuickLook(): boolean {
  if (typeof document === 'undefined') return false;
  const { relList } = document.createElement('a');
  if (relList?.supports?.('ar')) return true;
  return /\b(iPhone|iPad|iPod)\b.*\bCriOS\//.test(navigator.userAgent);
}

/** How this device can place the model in the real world, or null when it cannot. */
export async function arRoute(): Promise<ArRoute | null> {
  if (opensQuickLook()) return 'quick-look';
  if (typeof navigator === 'undefined' || typeof XRSession === 'undefined') return null;
  // Without hit tests, the model could not be put on the floor.
  if (!navigator.xr?.isSessionSupported || !('requestHitTestSource' in XRSession.prototype)) return null;
  try {
    return (await navigator.xr.isSessionSupported('immersive-ar')) ? 'webxr' : null;
  } catch {
    // Blocked by a permissions policy.
    return null;
  }
}
