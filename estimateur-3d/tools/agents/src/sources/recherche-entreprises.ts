/**
 * API Recherche d'entreprises (recherche-entreprises.api.gouv.fr): no key, 7 requests per second,
 * 25 results per page. Filtered by main activity (NAF), department and administrative state.
 *
 * Leaders are reduced to their type (natural or legal person) while parsing: no name is kept.
 * The response format follows the public documentation; it could not be checked by a call from the
 * build machine (connection refused), see the report.
 */
import * as v from 'valibot';
import { normalizeSiren } from '../guards/normalize';
import type { HttpTransport } from '../web/http';
import { HttpError } from '../web/http';
import { RateLimiter } from '../web/rate-limit';
import type { SourcedCompany } from './types';

export const RE_SEARCH_URL = 'https://recherche-entreprises.api.gouv.fr/search';
export const RE_PER_PAGE = 25;

const text = v.nullish(v.string());

const ResultSchema = v.object({
  siren: v.string(),
  nom_complet: v.string(),
  activite_principale: text,
  nature_juridique: text,
  tranche_effectif_salarie: text,
  etat_administratif: text,
  siege: v.nullish(
    v.object({
      siret: text,
      code_postal: text,
      libelle_commune: text,
      departement: text,
      activite_principale: text,
      etat_administratif: text,
    }),
  ),
  complements: v.nullish(v.object({ est_entrepreneur_individuel: v.nullish(v.boolean()), est_rge: v.nullish(v.boolean()) })),
  dirigeants: v.nullish(v.array(v.object({ type_dirigeant: text }))),
});

const PageSchema = v.object({
  results: v.array(ResultSchema),
  total_results: v.number(),
  page: v.number(),
  per_page: v.number(),
  total_pages: v.number(),
});

export type ReResult = v.InferOutput<typeof ResultSchema>;

export interface ReQuery {
  naf: readonly string[];
  department: string;
  keyword?: string;
  maxPages: number;
}

export function rechercheUrl(query: Omit<ReQuery, 'maxPages'>, page: number): string {
  if (query.naf.length === 0) throw new Error('Aucun code NAF.');
  const url = new URL(RE_SEARCH_URL);
  if (query.keyword) url.searchParams.set('q', query.keyword);
  url.searchParams.set('activite_principale', query.naf.join(','));
  url.searchParams.set('departement', query.department);
  url.searchParams.set('etat_administratif', 'A');
  url.searchParams.set('page', String(page));
  url.searchParams.set('per_page', String(RE_PER_PAGE));
  return url.href;
}

export function parseRecherchePage(body: string): v.InferOutput<typeof PageSchema> {
  const result = v.safeParse(PageSchema, JSON.parse(body));
  if (!result.success) throw new HttpError(`Réponse Recherche d'entreprises inattendue : ${result.issues[0]?.message ?? 'format'}`);
  return result.output;
}

export function reResultToCompany(result: ReResult): SourcedCompany | null {
  const siren = normalizeSiren(result.siren);
  if (siren === null) return null;
  const siege = result.siege ?? null;
  const legalForm = result.nature_juridique ?? null;
  const leaders = result.dirigeants ?? [];
  const ownerManaged =
    leaders.length === 0 ? null : leaders.every((leader) => (leader.type_dirigeant ?? '').toLowerCase().includes('physique'));
  const soleTrader = result.complements?.est_entrepreneur_individuel ?? (legalForm === null ? null : legalForm === '1000');
  const state = siege?.etat_administratif ?? result.etat_administratif ?? 'A';
  return {
    siren,
    siret: siege?.siret ?? null,
    name: result.nom_complet.trim(),
    naf: result.activite_principale ?? siege?.activite_principale ?? null,
    department: siege?.departement ?? null,
    postcode: siege?.code_postal ?? null,
    city: siege?.libelle_commune ?? null,
    website: null,
    websiteSource: null,
    legalForm,
    headcountBand: result.tranche_effectif_salarie ?? null,
    soleTrader,
    ownerManaged: soleTrader === true ? true : ownerManaged,
    rge: result.complements?.est_rge ?? false,
    datasetEmail: null,
    active: state === 'A' && (result.etat_administratif ?? 'A') === 'A',
    source: 'recherche-entreprises',
  };
}

export interface ReFetchResult {
  companies: SourcedCompany[];
  results: number;
  invalid: number;
}

export class RechercheEntreprisesClient {
  constructor(
    private readonly transport: HttpTransport,
    private readonly limiter: RateLimiter = new RateLimiter(167),
  ) {}

  async fetch(query: ReQuery): Promise<ReFetchResult> {
    const companies: SourcedCompany[] = [];
    let results = 0;
    let invalid = 0;
    let totalPages = 1;
    for (let page = 1; page <= totalPages && page <= query.maxPages; page += 1) {
      await this.limiter.wait();
      const response = await this.transport.request({ url: rechercheUrl(query, page) });
      if (response.status === 429) throw new HttpError('Recherche d’entreprises : limite de débit atteinte (429).');
      if (response.status !== 200) throw new HttpError(`Recherche d’entreprises : statut ${response.status}`);
      const parsed = parseRecherchePage(response.body);
      totalPages = parsed.total_pages;
      for (const result of parsed.results) {
        results += 1;
        const company = reResultToCompany(result);
        if (company === null) invalid += 1;
        else companies.push(company);
      }
    }
    return { companies, results, invalid };
  }
}
