/**
 * Text helpers: French typography on the rendered pages, escaping for the few places that are
 * not rendered by Preact (document head, JSON-LD), and number formatting.
 */
import { frenchTypography, NBSP } from '@e3d/legal';

export { NBSP };

export const fr = frenchTypography;

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text for HTML content and quoted attribute values. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** JSON for a `<script type="application/ld+json">` element: nothing in it can close the element. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** A tag with its attributes (quoted values may contain `>`), a comment, or a doctype. */
const TAG = /<!--[\s\S]*?-->|<![^>]*>|<\/?[A-Za-z][^\s/>]*(?:\s+[^\s"'=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*\s*\/?>/g;

/** « que » before a name, elided before a vowel: « qu’Estimateur 3D », « que Batifor » (h left alone). */
export function elided(word: 'que' | 'de' | 'le', name: string): string {
  return /^[aeiouyàâäéèêëîïôöûüÿæœ]/i.test(name.trim()) ? `${word.slice(0, -1)}’${name.trim()}` : `${word} ${name.trim()}`;
}

/** Typographic apostrophe inside words: labels of templates and configs use the straight one. */
function apostrophes(text: string): string {
  return text.replace(/(?<=\p{L})'(?=\p{L})/gu, '’');
}

/**
 * Applies the French typography of `@e3d/legal` to the text of a rendered page only, with the
 * typographic apostrophe: tags, attribute values, scripts and styles are left as they are.
 */
export function typographHtml(html: string): string {
  let out = '';
  let last = 0;
  let raw: string | null = null;
  for (const match of html.matchAll(TAG)) {
    const text = html.slice(last, match.index);
    out += raw ? text : apostrophes(fr(text));
    out += match[0];
    last = match.index + match[0].length;
    const name = /^<(\/?)([A-Za-z]+)/.exec(match[0]);
    if (name) {
      const tag = name[2]!.toLowerCase();
      if (!name[1] && (tag === 'script' || tag === 'style')) raw = tag;
      else if (name[1] && tag === raw) raw = null;
    }
  }
  const rest = html.slice(last);
  return out + (raw ? rest : apostrophes(fr(rest)));
}

/** Visible text of a rendered page (without head, scripts, styles and tags), entities decoded. */
export function visibleText(html: string): string {
  const body = html.replace(/<head>[\s\S]*?<\/head>/i, ' ');
  return decodeEntities(
    body
      .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|li|h[1-6]|dt|dd|div|section|tr|summary|figcaption|blockquote)>/gi, '\n')
      .replace(TAG, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .trim();
}

export function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, NBSP)
    .replace(/&amp;/g, '&');
}

/** « 945 € », « 1 134 € », « 472,50 € » (cents only when there are some). */
export function euros(value: number): string {
  const cents = Math.round(value * 100) % 100 !== 0;
  const [integer = '0', fraction] = Math.abs(value).toFixed(cents ? 2 : 0).split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${value < 0 ? '-' : ''}${grouped}${fraction ? `,${fraction}` : ''}${NBSP}€`;
}

/** « 20 % », « 5,5 % ». */
export function percent(rate: number): string {
  const value = Math.round(rate * 1000) / 10;
  return `${String(value).replace('.', ',')}${NBSP}%`;
}

/** « 10/12/2026 » from « 2026-12-10 ». */
export function frenchDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

/** « 2026-12-10 », local date of a `Date`. */
export function isoDate(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** First letter in upper case. */
export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
