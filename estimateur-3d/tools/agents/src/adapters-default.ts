/**
 * Default adapters by mode. Simulation: fixtures only, no network. Live: free public reads only;
 * paid and sending services stay « non branché » until a key, an account and an approval exist.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { AdapterFactory } from './adapters';
import { FixturePageSpeed, PageSpeedNotConnected } from './audit/pagespeed';
import { BouncerNotConnected, FixtureBouncer } from './enrich/bouncer';
import { DropcontactNotConnected, FixtureDropcontact } from './enrich/dropcontact';
import { ClaudeCliLlm, LLM_KEYS } from './llm/claude-cli';
import { FixtureLlm } from './llm/fixture';
import type { LlmRequest } from './llm/types';
import type { DataStore } from './paths';
import { SimulatedSmartlead, SmartleadNotConnected } from './push/smartlead';
import { FixtureReplyFeed, ReplyFeedNotConnected } from './replies/feed';
import type { Clock } from './clock';
import type { LoadedConfig } from './config';
import type { RunMode } from './paths';
import { FIXTURES_DIR } from './paths';
import { AdemeClient } from './sources/ademe-rge';
import { FixturePlaces, PlacesNotConnected } from './sources/google-places';
import type { PlaceWebsite } from './sources/google-places';
import { RE_PER_PAGE, RechercheEntreprisesClient } from './sources/recherche-entreprises';
import { SiteFetcher } from './web/fetcher';
import type { FixtureRoute, HttpResponse, HttpTransport } from './web/http';
import { FixtureTransport, LiveTransport, fixtureText, htmlResponse, jsonResponse } from './web/http';
import { resolvePublic } from './web/ip';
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

function notFound(url: URL): HttpResponse {
  return htmlResponse(url.href, '<!doctype html><title>Introuvable</title>', 404);
}

/**
 * Fictitious prospect websites: `web/<host without www.>/<page>.html`, plus `robots.txt` and
 * `_redirects.json` (path → location, answered with a 301). A host without a folder answers like an
 * unknown host (the transport fails), so no request can leave the fixtures.
 */
export const webFixtureRoute: FixtureRoute = (url) => {
  if (!url.hostname.endsWith('.example')) return null;
  const dir = join('web', url.hostname.replace(/^www\./, ''));
  if (!existsSync(join(FIXTURES_DIR, dir))) return null;
  const path = url.pathname;
  if (path === '/robots.txt') {
    if (!existsSync(join(FIXTURES_DIR, dir, 'robots.txt'))) return notFound(url);
    return { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: fixtureText(dir, 'robots.txt'), url: url.href };
  }
  const location = (fixtureOr(join(dir, '_redirects.json'), {}) as Record<string, string>)[path];
  if (location) return { status: 301, headers: { location }, body: '', url: url.href };
  const name = path === '/' ? 'index' : path.replace(/^\/+|\/+$/g, '').replace(/\.html?$/, '');
  if (!/^[a-z0-9-]+$/.test(name)) return notFound(url);
  const file = join(dir, `${name}.html`);
  return existsSync(join(FIXTURES_DIR, file)) ? htmlResponse(url.href, fixtureText(file)) : notFound(url);
};

/**
 * Model answers in simulation: `llm/copy/<trade>.json` (else `default.json`) for a sequence,
 * `llm/replies/<reply id>.json` (else `default.json`) for a reply.
 */
export function llmFixtureAnswer(request: LlmRequest<unknown>): unknown {
  let key = 'default';
  try {
    const input = JSON.parse(request.input) as { metier_id?: unknown; id?: unknown };
    const candidate = request.job === 'copy' ? input.metier_id : input.id;
    if (typeof candidate === 'string' && /^[a-z0-9-]{1,60}$/.test(candidate)) key = candidate;
  } catch {
    // not JSON: default answer
  }
  const dir = join('llm', request.job);
  const file = existsSync(join(FIXTURES_DIR, dir, `${key}.json`)) ? `${key}.json` : 'default.json';
  return fixtureOr(join(dir, file), undefined);
}

/** robots.txt product token: the user agent up to its first `/` or space. */
export function agentToken(userAgent: string): string {
  return userAgent.split(/[/\s]/)[0] || userAgent;
}

export function liveTransport(config: LoadedConfig): HttpTransport {
  const { userAgent, timeoutMs, maxBytes } = config.agents.crawler;
  return new LiveTransport({ userAgent, timeoutMs, maxBytes });
}

export function defaultAdapters(mode: RunMode, config: LoadedConfig, _clock: Clock, store?: DataStore): AdapterFactory {
  if (mode === 'simulation') {
    return {
      ademe: () => new AdemeClient(new FixtureTransport([ademeFixtureRoute]), noWait()),
      rechercheEntreprises: () => new RechercheEntreprisesClient(new FixtureTransport([rechercheFixtureRoute]), noWait()),
      places: () => new FixturePlaces(JSON.parse(fixtureText('places.json')) as Record<string, PlaceWebsite | null>),
      web: () =>
        new SiteFetcher(new FixtureTransport([webFixtureRoute]), {
          agentToken: agentToken(config.agents.crawler.userAgent),
          minDelayMs: config.agents.crawler.minDelayMs,
          maxPages: config.agents.crawler.maxPagesPerSite,
          sleep: async () => {},
        }),
      dropcontact: () => new FixtureDropcontact(fixtureOr('dropcontact/results.json', {}) as Record<string, unknown>),
      bouncer: () => new FixtureBouncer(fixtureOr('bouncer/verifications.json', {}) as Record<string, unknown>),
      pagespeed: () => new FixturePageSpeed(),
      llm: () => new FixtureLlm(llmFixtureAnswer),
      smartlead: () => {
        if (!store) throw new Error('La simulation de Smartlead écrit dans le dossier de données.');
        return new SimulatedSmartlead(store);
      },
      replyFeed: () => new FixtureReplyFeed(),
    };
  }
  return {
    ademe: () => new AdemeClient(liveTransport(config), new RateLimiter(API_LIMITS.ademe.minIntervalMs)),
    rechercheEntreprises: () =>
      new RechercheEntreprisesClient(liveTransport(config), new RateLimiter(API_LIMITS.rechercheEntreprises.minIntervalMs)),
    places: () => new PlacesNotConnected(),
    web: () =>
      new SiteFetcher(liveTransport(config), {
        agentToken: agentToken(config.agents.crawler.userAgent),
        minDelayMs: config.agents.crawler.minDelayMs,
        maxPages: config.agents.crawler.maxPagesPerSite,
        resolveHost: resolvePublic,
      }),
    dropcontact: () => new DropcontactNotConnected(),
    bouncer: () => new BouncerNotConnected(),
    pagespeed: () => new PageSpeedNotConnected(),
    llm: () => new ClaudeCliLlm({ keyFor: (job) => process.env[LLM_KEYS[job]] }),
    smartlead: () => new SmartleadNotConnected(),
    replyFeed: () => new ReplyFeedNotConnected(),
  };
}
