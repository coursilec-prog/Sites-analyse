/**
 * Simplified sun path for the cast-shadow slider. The facade is assumed to
 * face south: +Z is south, +X is east (seen from the garden, east is on the
 * right). Good enough to show how the shadow moves during the day; it is not
 * an ephemeris.
 */

const SUNRISE = 6;
const SUNSET = 20;
const MAX_ELEVATION = 62;
const MIN_ELEVATION = 12;

export interface SunPosition {
  /** Degrees above the horizon. */
  elevation: number;
  /** Degrees from south, negative towards the east (morning). */
  azimuth: number;
  /** Unit vector pointing from the scene towards the sun. */
  direction: [number, number, number];
}

export function sunPosition(hour: number): SunPosition {
  const h = Math.min(SUNSET, Math.max(SUNRISE, hour));
  const t = (h - SUNRISE) / (SUNSET - SUNRISE); // 0 at sunrise, 1 at sunset
  // Kept above MIN_ELEVATION so that shadows stay readable at both ends of the day.
  const elevation = MIN_ELEVATION + (MAX_ELEVATION - MIN_ELEVATION) * Math.sin(Math.PI * t);
  const azimuth = -100 + 200 * t;
  const el = (elevation * Math.PI) / 180;
  const az = (azimuth * Math.PI) / 180;
  return {
    elevation,
    azimuth,
    // Morning: azimuth < 0 → sun in the east (+X).
    direction: [-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)],
  };
}
