/**
 * ADEME « Liste des entreprises RGE » (open data, Licence Ouverte 2.0, refreshed daily), through the
 * data-fair API of data.ademe.fr. Documented limit: 10 calls per second and per IP.
 *
 * Only the fields the pipeline needs are requested (`select`): no phone, no coordinates. One company
 * appears once per qualification: lines are merged by SIRET. Only qualifications still valid and
 * companies that work for private customers (`particulier`) are kept.
 */
import * as v from 'valibot';
import { departmentFromPostcode } from '@e3d/core';
import { normalizeSiren } from '../guards/normalize';
import type { HttpTransport } from '../web/http';
import { HttpError } from '../web/http';
import { RateLimiter } from '../web/rate-limit';
import type { SourcedCompany } from './types';
import { normalizeWebsite } from './types';

export const ADEME_LINES_URL = 'https://data.ademe.fr/data-fair/api/v1/datasets/liste-des-entreprises-rge-2/lines';
export const ADEME_HOST = 'data.ademe.fr';
const SELECT = ['siret', 'nom_entreprise', 'code_postal', 'commune', 'email', 'site_internet', 'domaine', 'particulier', 'lien_date_fin'];

const LineSchema = v.object({
  siret: v.string(),
  nom_entreprise: v.string(),
  code_postal: v.optional(v.string(), ''),
  commune: v.optional(v.string(), ''),
  email: v.optional(v.string(), ''),
  site_internet: v.optional(v.string(), ''),
  domaine: v.string(),
  particulier: v.optional(v.boolean()),
  lien_date_fin: v.optional(v.string(), ''),
});

const PageSchema = v.object({
  total: v.number(),
  next: v.optional(v.string()),
  results: v.array(LineSchema),
});

export type AdemeLine = v.InferOutput<typeof LineSchema>;

/** Elasticsearch query string: values are quoted, quotes and backslashes escaped. */
function quote(value: string): string {
  return `"${value.replace(/["\\]/g, (c) => `\\${c}`)}"`;
}

export function ademeFirstPageUrl(domains: readonly string[], department: string, size = 200): string {
  if (domains.length === 0) throw new Error('Aucun domaine RGE pour ce métier.');
  const prefix = department === '2A' || department === '2B' ? '20' : department;
  if (!/^\d{2,3}$/.test(prefix)) throw new Error(`Département invalide : ${department}`);
  const url = new URL(ADEME_LINES_URL);
  url.searchParams.set('qs', `domaine:(${domains.map(quote).join(' OR ')}) AND code_postal:${prefix}*`);
  url.searchParams.set('size', String(size));
  url.searchParams.set('select', SELECT.join(','));
  return url.href;
}

export function parseAdemePage(body: string): v.InferOutput<typeof PageSchema> {
  const result = v.safeParse(PageSchema, JSON.parse(body));
  if (!result.success) throw new HttpError(`Réponse ADEME inattendue : ${result.issues[0]?.message ?? 'format'}`);
  return result.output;
}

export function ademeLineToCompany(line: AdemeLine): SourcedCompany | null {
  const siret = line.siret.replace(/\s/g, '');
  const siren = normalizeSiren(siret);
  if (siren === null) return null;
  const site = normalizeWebsite(line.site_internet);
  const postcode = line.code_postal.trim() || null;
  const department = postcode ? departmentFromPostcode(postcode) : null;
  return {
    siren,
    siret: /^\d{14}$/.test(siret) ? siret : null,
    name: line.nom_entreprise.trim(),
    naf: null,
    department,
    postcode,
    city: line.commune.trim() || null,
    website: site.website,
    websiteSource: site.website ? 'ademe-rge' : null,
    legalForm: null,
    headcountBand: null,
    soleTrader: null,
    ownerManaged: null,
    rge: true,
    datasetEmail: line.email.trim() || null,
    active: true,
    source: 'ademe-rge',
  };
}

export interface AdemeQuery {
  domains: readonly string[];
  department: string;
  /** `YYYY-MM-DD`: qualifications ending before this day are ignored. */
  today: string;
  maxPages: number;
}

export interface AdemeResult {
  companies: SourcedCompany[];
  lines: number;
  skipped: { expired: number; notForIndividuals: number; invalid: number; forbiddenWebsite: number };
}

export class AdemeClient {
  constructor(
    private readonly transport: HttpTransport,
    private readonly limiter: RateLimiter = new RateLimiter(125),
  ) {}

  async fetch(query: AdemeQuery): Promise<AdemeResult> {
    const bySiret = new Map<string, SourcedCompany>();
    const skipped = { expired: 0, notForIndividuals: 0, invalid: 0, forbiddenWebsite: 0 };
    let lines = 0;
    let url: string | undefined = ademeFirstPageUrl(query.domains, query.department);
    for (let page = 0; url && page < query.maxPages; page += 1) {
      await this.limiter.wait();
      const response = await this.transport.request({ url });
      if (response.status !== 200) throw new HttpError(`ADEME : statut ${response.status}`);
      const parsed = parseAdemePage(response.body);
      for (const line of parsed.results) {
        lines += 1;
        if (line.lien_date_fin && line.lien_date_fin < query.today) {
          skipped.expired += 1;
          continue;
        }
        if (line.particulier === false) {
          skipped.notForIndividuals += 1;
          continue;
        }
        const company = ademeLineToCompany(line);
        if (company === null) {
          skipped.invalid += 1;
          continue;
        }
        if (line.site_internet && company.website === null) skipped.forbiddenWebsite += 1;
        const key = company.siret ?? company.siren;
        if (!bySiret.has(key)) bySiret.set(key, company);
      }
      // The cursor link is followed only on the API host itself.
      url = parsed.next && new URL(parsed.next).host === ADEME_HOST ? parsed.next : undefined;
    }
    return { companies: [...bySiret.values()], lines, skipped };
  }
}
