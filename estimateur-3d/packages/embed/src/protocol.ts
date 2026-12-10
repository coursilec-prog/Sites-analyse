/**
 * Messages exchanged between the host page (`embed.js`) and the estimator in its iframe.
 * Everything here is pure: both sides, and the tests, share the same checks.
 */

export const RESIZE_MESSAGE = 'e3d:resize';
/** Sent by `embed.js` to its iframe: proves that a listener is there and gives the child its parent origin. */
export const HELLO_MESSAGE = 'e3d:hello';
export const EMBED_EVENTS = ['e3d:step', 'e3d:lead-sent'] as const;

export type EmbedEventName = (typeof EMBED_EVENTS)[number];
/** Flat, primitive values only. Never personal data. */
export type EmbedEventDetail = Record<string, string | number | boolean>;

export interface ResizeMessage {
  type: typeof RESIZE_MESSAGE;
  height: number;
}

export interface EmbedEventMessage {
  type: EmbedEventName;
  detail: EmbedEventDetail;
}

export const DEFAULT_MIN_HEIGHT = 600;
/** No estimator page is taller; a larger value is a bug or an attack on the host layout. */
export const MAX_HEIGHT = 20000;

const MAX_DETAIL_KEYS = 12;
const MAX_DETAIL_STRING = 80;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `data-min-height`: a whole number of pixels within sane bounds, else the default. */
export function parseMinHeight(value: string | null | undefined, fallback: number = DEFAULT_MIN_HEIGHT): number {
  const parsed = Number(value);
  return value != null && value.trim() !== '' && Number.isFinite(parsed) && parsed >= 100 && parsed <= MAX_HEIGHT
    ? Math.round(parsed)
    : fallback;
}

/**
 * Height carried by an untrusted message, or null when the message is not a valid resize.
 * Only a finite, positive number is accepted; it is rounded up and clamped to `[minHeight, maxHeight]`.
 */
export function readResizeHeight(data: unknown, minHeight: number, maxHeight: number = MAX_HEIGHT): number | null {
  if (!isRecord(data) || data.type !== RESIZE_MESSAGE) return null;
  const height = data.height;
  if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) return null;
  return Math.min(Math.max(Math.ceil(height), minHeight), maxHeight);
}

/** Keeps flat primitive values and short strings; anything else is dropped. */
export function sanitizeDetail(detail: unknown): EmbedEventDetail {
  const clean: EmbedEventDetail = {};
  if (!isRecord(detail)) return clean;
  let count = 0;
  for (const key of Object.keys(detail)) {
    if (count >= MAX_DETAIL_KEYS) break;
    const value = detail[key];
    if (typeof value === 'string' ? value.length <= MAX_DETAIL_STRING : typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      clean[key] = value as string | number | boolean;
      count += 1;
    }
  }
  return clean;
}

/** An optional analytics event (`e3d:step`, `e3d:lead-sent`), or null for anything else. */
export function readEmbedEvent(data: unknown): EmbedEventMessage | null {
  if (!isRecord(data)) return null;
  const type = EMBED_EVENTS.find((name) => name === data.type);
  return type ? { type, detail: sanitizeDetail(data.detail) } : null;
}

/** A value that looks like an email address or a phone number has no place in an analytics event. */
export function looksPersonal(value: string): boolean {
  return /@/.test(value) || /\d[\d\s().+-]{7,}\d/.test(value);
}

/** Child side: `sanitizeDetail`, minus every string that looks like personal data. */
export function scrubDetail(detail: unknown): EmbedEventDetail {
  const clean = sanitizeDetail(detail);
  for (const key of Object.keys(clean)) {
    const value = clean[key];
    if (looksPersonal(key) || (typeof value === 'string' && looksPersonal(value))) delete clean[key];
  }
  return clean;
}

/**
 * Suffixes a host wildcard may use: only frames that cannot be listed one by one. `filesusr.com`
 * serves the HTML element of Wix sites, one subdomain per site (not a public suffix). Any other
 * wildcard (`https://*.com`, `https://*.co.uk`, `https://*.pages.dev`…) matches nothing: list the
 * exact origins instead. Same list as `frame-ancestors` in `@e3d/lead`.
 */
export const WILDCARD_EMBED_SUFFIXES: readonly string[] = ['.filesusr.com'];

/**
 * True when `origin` is one of the allowed origins. An entry is an exact origin
 * (`https://www.client.fr`) or a host wildcard on an allowed suffix (`https://*.filesusr.com`),
 * as in `frame-ancestors`. A bare `*` never matches.
 */
export function matchOrigin(origin: string, allowed: readonly string[]): boolean {
  if (!origin || origin === 'null') return false;
  for (const entry of allowed) {
    const pattern = entry.trim().toLowerCase().replace(/\/$/, '');
    if (pattern === origin) return true;
    const star = pattern.indexOf('://*.');
    if (star > 0) {
      const scheme = pattern.slice(0, star + 3);
      const suffix = pattern.slice(star + 4);
      const host = origin.slice(scheme.length, origin.length - suffix.length);
      if (
        WILDCARD_EMBED_SUFFIXES.includes(suffix) &&
        origin.startsWith(scheme) &&
        origin.endsWith(suffix) &&
        /^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(host)
      ) {
        return true;
      }
    }
  }
  return false;
}

/** First candidate that is an allowed origin, or null. */
export function pickParentOrigin(candidates: readonly (string | null | undefined)[], allowed: readonly string[]): string | null {
  for (const candidate of candidates) {
    if (candidate && matchOrigin(candidate, allowed)) return candidate;
  }
  return null;
}

/** Origin of a URL, or null (empty referrer, opaque origin, malformed value). */
export function originOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const origin = new URL(url).origin;
    return origin === 'null' ? null : origin;
  } catch {
    return null;
  }
}
