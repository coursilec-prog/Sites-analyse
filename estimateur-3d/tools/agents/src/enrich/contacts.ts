/**
 * Contacts kept for a company, with their provenance. Generic addresses come first; a nominative
 * address is kept only when the company publishes no generic one.
 */
import type { Database } from '../db';
import type { EmailKind } from '../guards/email-policy';
import { judgeEmail } from '../guards/email-policy';
import type { CompanyFacts, Evidence } from '../guards/provenance';
import { ORIGIN_PHRASES, assertProvenance } from '../guards/provenance';
import type { ContactInsert } from '../sources/store';

export interface CompanyForContact extends CompanyFacts {
  id: number;
}

/** Order in which addresses are used: generic first, then the source closest to the company. */
export const CONTACT_ORDER = `CASE ct.kind WHEN 'generic' THEN 0 WHEN 'unknown' THEN 1 ELSE 2 END,
  CASE ct.origin WHEN 'site' THEN 0 WHEN 'ademe-rge' THEN 1 WHEN 'import' THEN 2 ELSE 3 END, ct.id`;

/** Keeps an address read on the company's own website (provenance checked again here). */
export function addSiteContact(
  db: Database,
  company: CompanyForContact,
  found: { email: string; evidence: Evidence; url: string },
  now: string,
): ContactInsert {
  const verdict = judgeEmail({ email: found.email, siteDomain: company.domain });
  if (!verdict.ok) return 'refused';
  assertProvenance(verdict.email, { origin: 'site', evidence: found.evidence, url: found.url }, company);
  const changes = db.run(
    `INSERT OR IGNORE INTO contacts (company_id, email, kind, origin, origin_url, origin_label, evidence, found_at)
     VALUES (?, ?, ?, 'site', ?, ?, ?, ?)`,
    [company.id, verdict.email, verdict.kind, found.url, ORIGIN_PHRASES.site, found.evidence, now],
  ).changes;
  return changes > 0 ? 'added' : 'exists';
}

/** Keeps a nominative address returned by Dropcontact, on the company's own domain only. */
export function addProviderContact(db: Database, company: CompanyForContact, email: string, now: string): ContactInsert {
  const verdict = judgeEmail({ email, siteDomain: company.domain });
  if (!verdict.ok || verdict.webmail || company.domain === null) return 'refused';
  assertProvenance(verdict.email, { origin: 'dropcontact', evidence: 'provider' }, company);
  const changes = db.run(
    `INSERT OR IGNORE INTO contacts (company_id, email, kind, origin, origin_url, origin_label, evidence, found_at)
     VALUES (?, ?, ?, 'dropcontact', NULL, ?, 'provider', ?)`,
    [company.id, verdict.email, verdict.kind, ORIGIN_PHRASES.dropcontact, now],
  ).changes;
  return changes > 0 ? 'added' : 'exists';
}

export interface ContactRow {
  id: number;
  company_id: number;
  email: string;
  kind: EmailKind;
  origin: string;
  origin_label: string;
  verification: string;
}

/** Statuses of an address that may receive an email. */
export function sendableVerifications(allowCatchAll: boolean): string[] {
  return allowCatchAll ? ['valid', 'catch-all'] : ['valid'];
}

/** The address an email would go to: verified, not opted out, generic first. */
export function bestContact(db: Database, companyId: number, allowCatchAll: boolean): ContactRow | undefined {
  const allowed = sendableVerifications(allowCatchAll);
  return db.get<ContactRow>(
    `SELECT ct.id, ct.company_id, ct.email, ct.kind, ct.origin, ct.origin_label, ct.verification FROM contacts ct
     WHERE ct.company_id = ? AND ct.opted_out = 0 AND ct.verification IN (${allowed.map(() => '?').join(', ')})
     ORDER BY ${CONTACT_ORDER} LIMIT 1`,
    [companyId, ...allowed],
  );
}
