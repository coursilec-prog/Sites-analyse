/**
 * Checks done when a batch is approved, and again before it is pushed: each email is still the one
 * the code rendered (hash), still passes every rule, still goes to an address that may receive it.
 */
import type { LoadedConfig } from '../config';
import type { Database } from '../db';
import { sendableVerifications } from '../enrich/contacts';
import { isSuppressed } from '../guards/suppression';
import { demoUrl } from '../jobs/demo';
import { footer } from './footer';
import { displayName } from './labels';
import { contentHash } from './render';
import { emailIssues } from './validate';

export interface LeadMessageRow {
  id: number;
  campaign_id: string;
  company_id: number;
  contact_id: number;
  step: number;
  delay_days: number;
  subject: string;
  body: string;
  content_hash: string;
  status: string;
  email: string;
  verification: string;
  opted_out: number;
  origin_label: string;
  name: string;
  siren: string | null;
  domain: string | null;
  token: string | null;
}

export function leadMessages(db: Database, campaignId: string, statuses: readonly string[]): LeadMessageRow[] {
  return db.all<LeadMessageRow>(
    `SELECT m.id, m.campaign_id, m.company_id, m.contact_id, m.step, m.delay_days, m.subject, m.body, m.content_hash, m.status,
            ct.email, ct.verification, ct.opted_out, ct.origin_label, c.name, c.siren, c.domain,
            (SELECT d.token FROM demos d WHERE d.company_id = c.id AND d.deleted_at IS NULL ORDER BY d.created_at DESC LIMIT 1) AS token
     FROM messages m JOIN contacts ct ON ct.id = m.contact_id JOIN companies c ON c.id = m.company_id
     WHERE m.campaign_id = ? AND m.contact_id IS NOT NULL AND m.status IN (SELECT value FROM json_each(?))
     ORDER BY m.company_id, m.step`,
    [campaignId, JSON.stringify(statuses)],
  );
}

/** Why a message may not go out because of its recipient (opt-out, suppression, unverified address). */
export function recipientProblem(db: Database, config: LoadedConfig, row: LeadMessageRow): string | null {
  if (row.opted_out === 1) return 'désinscrit';
  if (isSuppressed(db, { email: row.email, siren: row.siren, domain: row.domain })) return 'liste de suppression';
  if (!sendableVerifications(config.agents.sending.allowCatchAll).includes(row.verification)) return 'adresse non vérifiée';
  return null;
}

/** Problems of the content itself: altered since rendering, or breaking a rule. */
export function contentProblems(config: LoadedConfig, row: LeadMessageRow): string[] {
  const problems: string[] = [];
  if (contentHash(row.subject, row.body) !== row.content_hash) problems.push('contenu modifié depuis sa rédaction');
  const end = footer(config.sender, row.origin_label);
  if (!row.body.endsWith(`\n\n${end}`)) {
    problems.push('pied de message différent de celui de la configuration');
    return problems;
  }
  if (row.token === null) problems.push('démo supprimée');
  const written = row.body.slice(0, row.body.length - end.length - 2);
  const substitutions = [displayName(row.name), row.token ? demoUrl(config.agents.demos.baseUrl, row.token) : ''];
  problems.push(...emailIssues({ subject: row.subject, written, footer: end, sender: config.sender, originLabel: row.origin_label, substitutions }));
  return problems;
}
