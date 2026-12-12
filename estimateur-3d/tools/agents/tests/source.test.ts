import { TRADE_IDS } from '@e3d/core';
import { describe, expect, it } from 'vitest';
import { ademeFixtureRoute, defaultAdapters } from '../src/adapters-default';
import { suppress } from '../src/guards/suppression';
import { sourceJob } from '../src/jobs/source';
import { runJob } from '../src/runner';
import { AdemeClient, ademeFirstPageUrl } from '../src/sources/ademe-rge';
import { placesRequests } from '../src/sources/google-places';
import { NAF_SOURCE, TARGETING, isNafCode, matchesTrade, nafQueryCodes } from '../src/sources/naf';
import { parseRecherchePage, rechercheUrl, reResultToCompany } from '../src/sources/recherche-entreprises';
import { normalizeWebsite } from '../src/sources/types';
import { FixtureTransport, fixtureText } from '../src/web/http';
import { RateLimiter, virtualTime } from '../src/web/rate-limit';
import { makeEnv } from './helpers';
import type { TestEnv } from './helpers';

async function source(env: TestEnv, trade: string, departement = '69') {
  return runJob({ definition: sourceJob, mode: 'simulation', store: env.store, config: env.config, clock: env.clock, db: env.db, options: { trade, departement }, log: () => {} });
}

describe('NAF targeting', () => {
  it('covers every trade with codes in both nomenclatures', () => {
    for (const trade of TRADE_IDS) {
      const { naf } = TARGETING[trade];
      expect(naf.rev2.length).toBeGreaterThan(0);
      expect(naf.naf2025.length).toBe(naf.rev2.length);
      expect([...naf.rev2, ...naf.naf2025].every(isNafCode)).toBe(true);
    }
    expect(NAF_SOURCE.url).toMatch(/^https:\/\/www\.insee\.fr\//);
  });

  it('accepts a record coded in either nomenclature', () => {
    expect(nafQueryCodes('pergola', 'rev2')).toEqual(['43.32B']);
    expect(nafQueryCodes('pergola', 'naf2025')).toEqual(['43.32H']);
    expect(matchesTrade('pergola', '43.32H')).toBe(true);
    expect(matchesTrade('toiture', '43.41G')).toBe(true);
    expect(matchesTrade('pergola', '43.91A')).toBe(false);
  });
});

describe('ADEME RGE adapter', () => {
  it('builds a query on the work domains and the department, selecting only needed fields', () => {
    const url = new URL(ademeFirstPageUrl(['Pompe à chaleur : chauffage'], '69'));
    expect(url.host).toBe('data.ademe.fr');
    expect(url.searchParams.get('qs')).toBe('domaine:("Pompe à chaleur : chauffage") AND code_postal:69*');
    expect(url.searchParams.get('select')).not.toContain('telephone');
    expect(new URL(ademeFirstPageUrl(['x'], '2A')).searchParams.get('qs')).toContain('code_postal:20*');
    expect(() => ademeFirstPageUrl(['x'], '69* OR *')).toThrow();
  });

  it('merges lines by SIRET, skips expired and B2B-only lines, never follows a foreign cursor', async () => {
    const transport = new FixtureTransport([ademeFixtureRoute]);
    const client = new AdemeClient(transport, new RateLimiter(0, async () => {}));
    const result = await client.fetch({ domains: ['Pompe à chaleur : chauffage'], department: '69', today: '2026-12-10', maxPages: 5 });
    expect(result.companies.map((c) => c.name)).toEqual(['CLIMA FICTIVE', 'THERMIQUE EXEMPLE', 'POMPES FICTIVES SUD', 'CHALEUR DOUCE FICTIVE']);
    expect(result.skipped).toMatchObject({ expired: 1, notForIndividuals: 1, forbiddenWebsite: 1 });
    expect(transport.log.map((request) => new URL(request.url).host)).toEqual(['data.ademe.fr', 'data.ademe.fr']);
    const thermique = result.companies.find((c) => c.name === 'THERMIQUE EXEMPLE');
    expect(thermique?.website).toBeNull();
  });
});

describe('Recherche d’entreprises adapter', () => {
  it('filters by NAF, department and active state, 25 per page', () => {
    const url = new URL(rechercheUrl({ naf: ['43.32B', '43.32A'], department: '69' }, 2));
    expect(Object.fromEntries(url.searchParams)).toEqual({
      activite_principale: '43.32B,43.32A',
      departement: '69',
      etat_administratif: 'A',
      page: '2',
      per_page: '25',
    });
  });

  it('keeps the type of leaders, never their names', () => {
    const page = parseRecherchePage(fixtureText('recherche-entreprises/4332B-69-p2.json'));
    expect(JSON.stringify(page)).not.toContain('HOLDING FICTIVE');
    const network = reResultToCompany(page.results[2] as (typeof page.results)[number]);
    expect(network?.ownerManaged).toBe(false);
    const closed = reResultToCompany(page.results[0] as (typeof page.results)[number]);
    expect(closed?.active).toBe(false);
  });
});

describe('rate limits', () => {
  it('spaces calls by the minimum interval', async () => {
    const time = virtualTime();
    const limiter = new RateLimiter(167, time.sleep, time.now);
    for (let i = 0; i < 4; i += 1) await limiter.wait();
    expect(time.now()).toBe(3 * 167);
    limiter.atLeast(2000);
    limiter.atLeast(10);
    expect(limiter.interval).toBe(2000);
  });
});

describe('websites and Google Places', () => {
  it('drops directories, social pages and odd addresses given as websites', () => {
    expect(normalizeWebsite('www.alu-fictif.example')).toEqual({ website: 'https://www.alu-fictif.example/', domain: 'alu-fictif.example' });
    expect(normalizeWebsite('https://www.facebook.com/x').website).toBeNull();
    expect(normalizeWebsite('https://www.pagesjaunes.fr/pros/1').website).toBeNull();
    expect(normalizeWebsite('javascript:alert(1)').website).toBeNull();
    expect(normalizeWebsite('https://user:pw@site.example').website).toBeNull();
  });

  it('prepares an IDs-only text search and a details call limited to websiteUri, without a key', () => {
    const [search, details] = placesRequests({ name: 'ALU FICTIF LYONNAIS', postcode: '69003', city: 'LYON' });
    expect(search.headers?.['x-goog-fieldmask']).toBe('places.id');
    expect(details.headers?.['x-goog-fieldmask']).toBe('websiteUri');
    expect(JSON.stringify([search, details])).toContain('{clé}');
  });

  it('is not connected in live mode', async () => {
    const env = makeEnv();
    const places = defaultAdapters('live', env.config, env.clock).places();
    await expect(places.findWebsite({ name: 'x', postcode: null, city: null })).rejects.toThrow(/non branché/);
  });
});

describe('source job (simulation)', () => {
  it('stores the companies of the trade, once, and skips closed, off-trade and suppressed ones', async () => {
    const env = makeEnv();
    suppress(env.db, env.store, env.clock, 'siren', '000000016', 'opt-out');
    const first = await source(env, 'pergola');
    expect(first.record.status).toBe('ok');
    expect(first.record.volumes).toMatchObject({ registry_results: 7, other_activity: 1, closed: 1, suppressed: 1, new: 4, without_website: 1 });
    const rows = env.db.all<{ name: string; website: string | null; place_id: string | null; owner_managed: number | null }>(
      'SELECT name, website, place_id, owner_managed FROM companies ORDER BY siren',
    );
    expect(rows.map((r) => r.name)).toEqual(['ALU FICTIF LYONNAIS', "PERGOLAS DE L'EXEMPLE", 'MARTIN FICTIF', 'STORES ET PERGOLAS FICTIFS']);
    expect(rows[0]).toMatchObject({ website: 'https://www.alu-fictif.example/', place_id: 'fictif-place-011', owner_managed: 1 });
    expect(env.store.read(`raw/recherche-entreprises/2026-12-10.jsonl`)).not.toContain('Personne');
    const second = await source(env, 'pergola');
    expect(second.record.volumes).toMatchObject({ updated: 4 });
    expect(second.record.volumes.new).toBeUndefined();
    expect(env.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM companies')?.n).toBe(4);
    expect(first.record.costUsd).toBeGreaterThan(0);
  });

  it('merges the ADEME list with the registry and keeps the published addresses', async () => {
    const env = makeEnv();
    const run = await source(env, 'pac');
    expect(run.record.status).toBe('ok');
    const contacts = env.db.all<{ email: string; kind: string; origin: string }>('SELECT email, kind, origin FROM contacts ORDER BY email');
    expect(contacts).toEqual([
      { email: 'contact@clima-fictive.example', kind: 'generic', origin: 'ademe-rge' },
      { email: 'jean.fictif@pompes-fictives.example', kind: 'nominative', origin: 'ademe-rge' },
      { email: 'thermique.exemple@orange.fr', kind: 'generic', origin: 'ademe-rge' },
    ]);
    const clima = env.db.get<{ legal_form: string; rge: number; website: string; website_source: string }>(
      `SELECT legal_form, rge, website, website_source FROM companies WHERE siren = '000000021'`,
    );
    expect(clima).toEqual({ legal_form: '5499', rge: 1, website: 'https://www.clima-fictive.example/', website_source: 'ademe-rge' });
    // A Places answer pointing to a directory is not kept as a website.
    expect(env.db.get<{ website: string | null }>(`SELECT website FROM companies WHERE siren = '000000022'`)?.website).toBeNull();
  });

  it('refuses an unknown trade or department', async () => {
    const env = makeEnv();
    expect((await source(env, 'jardinage')).record.status).toBe('refused');
    expect((await source(env, 'pergola', '99')).record.status).toBe('refused');
  });
});
