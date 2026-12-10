/**
 * Client theme: brand colours and fonts turned into CSS custom properties.
 *
 * Every pair that carries text is checked by computation (WCAG 2.1 relative luminance):
 * a brand colour is never used as is when it would be unreadable, it is adjusted towards
 * black or white until the required ratio is reached.
 */
import type { ClientConfig } from '@e3d/core';

export type Rgb = readonly [number, number, number];

const HEX = /^#([0-9a-f]{6})$/i;
const BLACK = '#000000';
const WHITE = '#ffffff';

/** Ratio required for body text (WCAG 2.1 AA). */
export const AA_TEXT = 4.5;
/** Ratio required for large text and for the boundary of a control (WCAG 2.1 AA). */
export const AA_LARGE = 3;

const DEFAULTS = { primary: '#1f3a5f', accent: '#c2571a', bg: '#ffffff', ink: '#1a1f29' } as const;

export function parseHex(color: string): Rgb | null {
  const match = HEX.exec(color.trim());
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

export function toHex([r, g, b]: Rgb): string {
  const part = (channel: number): string => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

function normalize(color: string | undefined, fallback: string): string {
  return color !== undefined && parseHex(color) ? color.trim().toLowerCase() : fallback;
}

/** WCAG relative luminance of an sRGB colour, 0 (black) to 1 (white). */
export function relativeLuminance(color: string): number {
  const rgb = parseHex(color) ?? [0, 0, 0];
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** `a` mixed with `b`: `t = 0` gives `a`, `t = 1` gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const ca = parseHex(a) ?? [0, 0, 0];
  const cb = parseHex(b) ?? [0, 0, 0];
  const k = Math.max(0, Math.min(1, t));
  return toHex([ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k]);
}

/** Black or white, whichever reads best on `background`. One of the two always reaches 4.5:1. */
export function readableOn(background: string): string {
  return contrastRatio(BLACK, background) >= contrastRatio(WHITE, background) ? BLACK : WHITE;
}

/**
 * `color` if it already reaches `ratio` against `against`, else the closest shade of it that does:
 * darkened on a light background, lightened on a dark one.
 */
export function ensureContrast(color: string, against: string, ratio: number = AA_TEXT): string {
  if (contrastRatio(color, against) >= ratio) return color;
  const target = readableOn(against);
  let low = 0;
  let high = 1;
  for (let step = 0; step < 18; step += 1) {
    const middle = (low + high) / 2;
    if (contrastRatio(mix(color, target, middle), against) >= ratio) high = middle;
    else low = middle;
  }
  return mix(color, target, high);
}

/** A font family name from the config, quoted for CSS, or null when it is not a plain name. */
function fontName(name: string | undefined): string | null {
  const value = name?.trim() ?? '';
  return /^[A-Za-z0-9][A-Za-z0-9 _-]{0,60}$/.test(value) ? `"${value}"` : null;
}

const SYSTEM_UI = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif';

export interface Theme {
  /** CSS custom properties, ready for `style.setProperty`. */
  vars: Record<string, string>;
  /** Brand colours that had to be adjusted to stay readable (shown at build time, never to the visitor). */
  adjusted: { token: string; from: string; to: string }[];
}

/**
 * Builds the theme of a client. Tokens:
 * - `--e3d-surface` (cards) and `--e3d-page` (page background, a hint of ink in the surface) ;
 * - `--e3d-ink`, `--e3d-ink-2`, `--e3d-ink-3`: text colours, all at 4.5:1 or more on both backgrounds ;
 * - `--e3d-primary` + `--e3d-on-primary`: buttons ; `--e3d-primary-text`: the brand colour as text ;
 * - `--e3d-accent` + `--e3d-on-accent`, `--e3d-accent-text` ;
 * - `--e3d-line`, `--e3d-line-strong` (3:1, boundary of controls), `--e3d-focus` (3:1 focus ring) ;
 * - `--e3d-danger`, `--e3d-success`, `--e3d-warning` (text) and their `-soft` backgrounds.
 */
export function buildTheme(brand: Pick<ClientConfig['brand'], 'colors' | 'fonts'>): Theme {
  const surface = normalize(brand.colors.bg, DEFAULTS.bg);
  const rawInk = normalize(brand.colors.ink, DEFAULTS.ink);
  const rawPrimary = normalize(brand.colors.primary, DEFAULTS.primary);
  const rawAccent = normalize(brand.colors.accent, DEFAULTS.accent);
  const adjusted: Theme['adjusted'] = [];
  const track = (token: string, from: string, to: string): string => {
    if (from !== to) adjusted.push({ token, from, to });
    return to;
  };

  // The page is the surface with a hint of ink: text colours are checked against the darker of the two.
  const page = mix(surface, readableOn(surface) === BLACK ? rawInk : WHITE, 0.045);
  const hardest = contrastRatio(rawInk, page) < contrastRatio(rawInk, surface) ? page : surface;
  const ink = track('ink', rawInk, ensureContrast(rawInk, hardest, 7));
  const ink2 = ensureContrast(mix(ink, surface, 0.22), hardest, 7);
  const ink3 = ensureContrast(mix(ink, surface, 0.4), hardest, AA_TEXT);

  const primary = rawPrimary;
  const primaryText = track('primary (texte)', rawPrimary, ensureContrast(rawPrimary, hardest, AA_TEXT));
  const accent = rawAccent;
  const accentText = track('accent (texte)', rawAccent, ensureContrast(rawAccent, hardest, AA_TEXT));
  const primarySoft = mix(surface, primary, 0.07);
  const status = (base: string): { text: string; soft: string } => {
    const soft = mix(surface, base, 0.09);
    return { text: ensureContrast(ensureContrast(base, hardest, AA_TEXT), soft, AA_TEXT), soft };
  };
  const danger = status('#b3261e');
  const success = status('#17693a');
  const warning = status('#8a5a00');
  const ui = fontName(brand.fonts?.ui);
  const display = fontName(brand.fonts?.display) ?? ui;

  return {
    vars: {
      '--e3d-surface': surface,
      '--e3d-page': page,
      '--e3d-ink': ink,
      '--e3d-ink-2': ink2,
      '--e3d-ink-3': ink3,
      '--e3d-line': mix(surface, ink, 0.13),
      '--e3d-line-strong': ensureContrast(mix(surface, ink, 0.45), hardest, AA_LARGE),
      '--e3d-primary': primary,
      '--e3d-on-primary': readableOn(primary),
      '--e3d-primary-hover': mix(primary, readableOn(primary) === WHITE ? BLACK : WHITE, 0.14),
      '--e3d-primary-text': primaryText,
      '--e3d-primary-soft': primarySoft,
      '--e3d-primary-soft-ink': ensureContrast(primaryText, primarySoft, AA_TEXT),
      '--e3d-accent': accent,
      '--e3d-on-accent': readableOn(accent),
      '--e3d-accent-text': accentText,
      '--e3d-accent-soft': mix(surface, accent, 0.1),
      '--e3d-focus': ensureContrast(primary, hardest, AA_LARGE),
      '--e3d-danger': danger.text,
      '--e3d-danger-soft': danger.soft,
      '--e3d-success': success.text,
      '--e3d-success-soft': success.soft,
      '--e3d-warning': warning.text,
      '--e3d-warning-soft': warning.soft,
      '--e3d-font-ui': ui ? `${ui}, ${SYSTEM_UI}` : SYSTEM_UI,
      '--e3d-font-display': display ? `${display}, ${SYSTEM_UI}` : SYSTEM_UI,
    },
    adjusted,
  };
}

/** Applies the theme to an element (the document root in the app). */
export function applyTheme(element: HTMLElement, theme: Theme): void {
  for (const [name, value] of Object.entries(theme.vars)) element.style.setProperty(name, value);
}
