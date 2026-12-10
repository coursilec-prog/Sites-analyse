/**
 * Address suggestions from the public geocoding service of the IGN (Géoplateforme).
 * The page calls it only while the visitor types in an `address` field, at least 3 characters,
 * and the build declares its origin in the content security policy (`connect-src`).
 * The typed text is sent to that service and nowhere else: never to a URL of the page,
 * a share link, a storage API or a log. The answer is untrusted data: only bounded strings
 * are kept, and they are rendered as text.
 */

import type { TradeTemplate } from '@e3d/core';

export const GEOCODING_ORIGIN = 'https://data.geopf.fr';
export const GEOCODING_SEARCH_URL = `${GEOCODING_ORIGIN}/geocodage/search`;

/** Below this length, no request: too vague to be useful. */
export const ADDRESS_MIN_QUERY = 3;
export const ADDRESS_MAX_QUERY = 200;
export const ADDRESS_SUGGESTIONS = 5;

export interface AddressSuggestion {
  /** Full address as displayed, for example « 12 Rue de la Paix 69003 Lyon ». */
  label: string;
  postcode: string | null;
  city: string | null;
}

/** Wait after the last keystroke before asking for suggestions. */
export const ADDRESS_DEBOUNCE_MS = 250;

/**
 * True when the page may call the geocoding service: the template has an `address` field.
 * The build then declares the origin in `connect-src` and the privacy notice names the service.
 */
export function usesAddressSuggestions(template: Pick<TradeTemplate, 'fields'>): boolean {
  return Object.values(template.fields).some((field) => field.type === 'address');
}

/** URL of the request for a typed text, or null when the text is too short or too long. */
export function addressSearchUrl(query: string): string | null {
  const text = query.trim().replace(/\s+/g, ' ');
  if (text.length < ADDRESS_MIN_QUERY || text.length > ADDRESS_MAX_QUERY) return null;
  const params = new URLSearchParams({ q: text, index: 'address', autocomplete: '1', limit: String(ADDRESS_SUGGESTIONS) });
  return `${GEOCODING_SEARCH_URL}?${params.toString()}`;
}

const CONTROL = /[\u0000-\u001f\u007f]/;

function boundedText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0 || text.length > max || CONTROL.test(text)) return null;
  return text;
}

/** Suggestions of a GeoJSON answer. Anything unexpected is dropped, never an error. */
export function parseAddressSuggestions(body: unknown): AddressSuggestion[] {
  if (typeof body !== 'object' || body === null) return [];
  const features = (body as { features?: unknown }).features;
  if (!Array.isArray(features)) return [];
  const seen = new Set<string>();
  const suggestions: AddressSuggestion[] = [];
  for (const feature of features.slice(0, ADDRESS_SUGGESTIONS * 2)) {
    if (typeof feature !== 'object' || feature === null) continue;
    const properties = (feature as { properties?: unknown }).properties;
    if (typeof properties !== 'object' || properties === null) continue;
    const record = properties as Record<string, unknown>;
    const label = boundedText(record['label'], ADDRESS_MAX_QUERY);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    const postcode = boundedText(record['postcode'], 5);
    suggestions.push({
      label,
      postcode: postcode && /^\d{5}$/.test(postcode) ? postcode : null,
      city: boundedText(record['city'], 100),
    });
    if (suggestions.length === ADDRESS_SUGGESTIONS) break;
  }
  return suggestions;
}

/** Fetches the suggestions for a typed text. Resolves to [] on any failure (network, status, format). */
export async function searchAddresses(
  query: string,
  options: { signal?: AbortSignal; fetch?: typeof fetch } = {},
): Promise<AddressSuggestion[]> {
  const url = addressSearchUrl(query);
  if (!url) return [];
  const doFetch = options.fetch ?? fetch;
  try {
    const response = await doFetch(url, {
      signal: options.signal ?? null,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return [];
    return parseAddressSuggestions(await response.json());
  } catch {
    return [];
  }
}
