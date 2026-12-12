/** Writes sourced companies: one row per SIREN, re-running a source updates without duplicating. */
import type { TradeId } from '@e3d/core';
import type { Database } from '../db';
import { judgeEmail } from '../guards/email-policy';
import { normalizeDomain } from '../guards/normalize';
import { ORIGIN_PHRASES, assertProvenance } from '../guards/provenance';
import type { SourcedCompany } from './types';

/** Merges two descriptions of the same company: registry facts from Recherche d'entreprises, contact data from ADEME. */
export function mergeCompanies(a: SourcedCompany, b: SourcedCompany): SourcedCompany {
  const registry = a.source === 'recherche-entreprises' ? a : b;
  const other = registry === a ? b : a;
  return {
    ...other,
    ...Object.fromEntries(Object.entries(registry).filter(([, value]) => value !== null)),
    website: other.website ?? registry.website,
    websiteSource: other.website ? other.websiteSource : registry.websiteSource,
    datasetEmail: other.datasetEmail ?? registry.datasetEmail,
    rge: a.rge || b.rge,
    active: a.active && b.active,
    source: other.source,
  } as SourcedCompany;
}

export function upsertCompany(db: Database, company: SourcedCompany, trade: TradeId, now: string): { id: number; created: boolean } {
  const existing = db.get<{ id: number }>('SELECT id FROM companies WHERE siren = ?', [company.siren]);
  const domain = company.website ? normalizeDomain(company.website) : null;
  db.run(
    `INSERT INTO companies (siren, siret, name, trade, naf, department, postcode, city, website, website_source, domain, source,
       legal_form, headcount_band, sole_trader, owner_managed, rge, sourced_at, last_seen_at)
     VALUES (:siren, :siret, :name, :trade, :naf, :department, :postcode, :city, :website, :websiteSource, :domain, :source,
       :legalForm, :headcountBand, :soleTrader, :ownerManaged, :rge, :now, :now)
     ON CONFLICT(siren) DO UPDATE SET
       last_seen_at = excluded.last_seen_at,
       siret = COALESCE(companies.siret, excluded.siret),
       naf = COALESCE(excluded.naf, companies.naf),
       department = COALESCE(companies.department, excluded.department),
       postcode = COALESCE(companies.postcode, excluded.postcode),
       city = COALESCE(companies.city, excluded.city),
       website_source = CASE WHEN companies.website IS NULL THEN excluded.website_source ELSE companies.website_source END,
       website = COALESCE(companies.website, excluded.website),
       domain = COALESCE(companies.domain, excluded.domain),
       legal_form = COALESCE(excluded.legal_form, companies.legal_form),
       headcount_band = COALESCE(excluded.headcount_band, companies.headcount_band),
       sole_trader = COALESCE(excluded.sole_trader, companies.sole_trader),
       owner_managed = COALESCE(excluded.owner_managed, companies.owner_managed),
       rge = MAX(companies.rge, excluded.rge)`,
    {
      siren: company.siren,
      siret: company.siret,
      name: company.name,
      trade,
      naf: company.naf,
      department: company.department,
      postcode: company.postcode,
      city: company.city,
      website: company.website,
      websiteSource: company.websiteSource,
      domain,
      source: company.source,
      legalForm: company.legalForm,
      headcountBand: company.headcountBand,
      soleTrader: company.soleTrader === null ? null : company.soleTrader,
      ownerManaged: company.ownerManaged === null ? null : company.ownerManaged,
      rge: company.rge,
      now,
    },
  );
  const id = existing?.id ?? (db.get<{ id: number }>('SELECT id FROM companies WHERE siren = ?', [company.siren])?.id as number);
  return { id, created: existing === undefined };
}

export type ContactInsert = 'added' | 'exists' | 'refused';

/** Keeps the address published in the ADEME list, with that provenance. */
export function addDatasetContact(db: Database, companyId: number, email: string, now: string): ContactInsert {
  const verdict = judgeEmail({ email, siteDomain: null });
  if (!verdict.ok) return 'refused';
  assertProvenance(verdict.email, { origin: 'ademe-rge', evidence: 'dataset' }, { domain: null, soleTrader: null, headcountBand: null });
  const changes = db.run(
    `INSERT OR IGNORE INTO contacts (company_id, email, kind, origin, origin_url, origin_label, evidence, found_at)
     VALUES (?, ?, ?, 'ademe-rge', NULL, ?, 'dataset', ?)`,
    [companyId, verdict.email, verdict.kind, ORIGIN_PHRASES['ademe-rge'], now],
  ).changes;
  return changes > 0 ? 'added' : 'exists';
}
