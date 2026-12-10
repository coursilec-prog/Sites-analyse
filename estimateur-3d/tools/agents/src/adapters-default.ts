/**
 * Default adapters by mode. Simulation: fixtures only, no network. Live: free public reads only;
 * paid and sending services stay « non branché » until a key, an account and an approval exist.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { AdapterFactory } from './adapters';
import type { Clock } from './clock';
import type { LoadedConfig } from './config';
import type { RunMode } from './paths';
import { FIXTURES_DIR } from './paths';
import { AdemeClient } from './sources/ademe-rge';
import { FixturePlaces, PlacesNotConnected } from './sources/google-places';
import type { PlaceWebsite } from './sources/google-places';
import { RE_PER_PAGE, RechercheEntreprisesClient } from './sources/recherche-entreprises';
import type { FixtureRoute, HttpTransport } from './web/http';
import { FixtureTransport, LiveTransport, fixtureText, jsonResponse } from './web/http';
import { API_LIMITS, RateLimiter } from './web/rate-limit';

const noWait = (): RateLimiter => new RateLimiter(0, async () => {});

function fixtureOr(relPath: string, fallback: unknown): unknown {
  return existsSync(join(FIXTURES_DIR, relPath)) ? JSON.parse(fixtureText(relPath)) : fallback;
}

/** ADEME pages: `ademe/<postcode prefix>-p<n>.json`, the cursor `after=p<n>` selects the page. */
export const ademeFixtureRoute: FixtureRoute = (url) => {
  if (url.host !== 'data.ademe.fr') return null;
  const prefix = /code_postal:(\d+)\*/.exec(url.searchParams.get('qs') ?? '')?.[1] ?? 'x';
  const page = url.searchParams.get('after') ?? 'p1';
  return jsonResponse(url.href, fixtureOr(`ademe/${prefix}-${page}.json`, { total: 0, results: [] }));
};

/** Registry pages: `recherche-entreprises/<codes without dots>-<department>-p<n>.json`. */
export const rechercheFixtureRoute: FixtureRoute = (url) => {
  if (url.host !== 'recherche-entreprises.api.gouv.fr') return null;
  const codes = (url.searchParams.get('activite_principale') ?? '').split(',').map((code) => code.replace('.', '')).join('-');
  const page = Number(url.searchParams.get('page') ?? '1');
  const department = url.searchParams.get('departement') ?? '';
  const empty = { results: [], total_results: 0, page, per_page: RE_PER_PAGE, total_pages: 0 };
  return jsonResponse(url.href, fixtureOr(`recherche-entreprises/${codes}-${department}-p${page}.json`, empty));
};

export function liveTransport(config: LoadedConfig): HttpTransport {
  const { userAgent, timeoutMs, maxBytes } = config.agents.crawler;
  return new LiveTransport({ userAgent, timeoutMs, maxBytes });
}

export function defaultAdapters(mode: RunMode, config: LoadedConfig, _clock: Clock): AdapterFactory {
  if (mode === 'simulation') {
    return {
      ademe: () => new AdemeClient(new FixtureTransport([ademeFixtureRoute]), noWait()),
      rechercheEntreprises: () => new RechercheEntreprisesClient(new FixtureTransport([rechercheFixtureRoute]), noWait()),
      places: () => new FixturePlaces(JSON.parse(fixtureText('places.json')) as Record<string, PlaceWebsite | null>),
    };
  }
  return {
    ademe: () => new AdemeClient(liveTransport(config), new RateLimiter(API_LIMITS.ademe.minIntervalMs)),
    rechercheEntreprises: () =>
      new RechercheEntreprisesClient(liveTransport(config), new RateLimiter(API_LIMITS.rechercheEntreprises.minIntervalMs)),
    places: () => new PlacesNotConnected(),
  };
}
