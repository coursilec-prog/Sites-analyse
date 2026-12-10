/**
 * Google Places API (New): interface only, never called.
 *
 * Intended use: Text Search with an IDs-only field mask (no charge), then Place Details with a field
 * mask limited to `websiteUri`, which bills the request at the Enterprise SKU (a monthly free quota,
 * then a price per thousand). Only `place_id` may be kept durably; the website obtained this way is
 * cached 30 days at most (`cleanup`).
 */
import { AdapterNotConnectedError } from '../web/http';
import type { HttpRequest } from '../web/http';

export interface PlaceLookup {
  name: string;
  postcode: string | null;
  city: string | null;
}

export interface PlaceWebsite {
  placeId: string;
  websiteUri: string | null;
}

export interface PlacesSource {
  findWebsite(query: PlaceLookup): Promise<PlaceWebsite | null>;
}

/** The two requests a lookup would make (documentation and tests; no key, never sent). */
export function placesRequests(query: PlaceLookup, placeId = '{place_id}'): [HttpRequest, HttpRequest] {
  const textQuery = [query.name, query.postcode, query.city].filter(Boolean).join(' ');
  return [
    {
      url: 'https://places.googleapis.com/v1/places:searchText',
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-fieldmask': 'places.id', 'x-goog-api-key': '{clé}' },
      body: JSON.stringify({ textQuery, languageCode: 'fr', regionCode: 'FR' }),
    },
    {
      url: `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
      method: 'GET',
      headers: { 'x-goog-fieldmask': 'websiteUri', 'x-goog-api-key': '{clé}' },
    },
  ];
}

export class PlacesNotConnected implements PlacesSource {
  async findWebsite(): Promise<PlaceWebsite | null> {
    throw new AdapterNotConnectedError('google-places', 'clé API Google Places avec facturation et accord sur la dépense');
  }
}

/** Simulation: websites of the fictitious companies, by exact name. */
export class FixturePlaces implements PlacesSource {
  readonly lookups: PlaceLookup[] = [];

  constructor(private readonly table: Readonly<Record<string, PlaceWebsite | null>>) {}

  async findWebsite(query: PlaceLookup): Promise<PlaceWebsite | null> {
    this.lookups.push(query);
    return this.table[query.name] ?? null;
  }
}
