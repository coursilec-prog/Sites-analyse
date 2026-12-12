/**
 * Global suppression list: addresses, domains and SIREN that must never be contacted again.
 *
 * - Only hashes are stored (SHA-256 of a versioned, normalised form): the list keeps working without
 *   keeping the addresses themselves. No secret salt: losing a salt would silently break matching.
 * - Never purged: database triggers refuse DELETE and UPDATE, `cleanup` never touches it, and every
 *   entry is also appended to `suppression/suppression.jsonl`, re-imported at each run (the list
 *   survives the loss of the database).
 * - A webmail domain (gmail.com, orange.fr…) is never suppressed as a whole.
 */
import { createHash } from 'node:crypto';
import * as v from 'valibot';
import type { Clock } from '../clock';
import type { Database } from '../db';
import type { DataStore } from '../paths';
import { isWebmailDomain } from './email-policy';
import { normalizeDomain, normalizeEmail, normalizeSiren } from './normalize';

export type SuppressionKind = 'email' | 'domain' | 'siren';
export type SuppressionReason = 'opt-out' | 'complaint' | 'hard-bounce' | 'manual' | 'legal-request';

export const SUPPRESSION_FILE = 'suppression/suppression.jsonl';

const LineSchema = v.strictObject({
  hash: v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/)),
  kind: v.picklist(['email', 'domain', 'siren']),
  reason: v.picklist(['opt-out', 'complaint', 'hard-bounce', 'manual', 'legal-request']),
  addedAt: v.pipe(v.string(), v.isoTimestamp()),
});

function canonical(kind: SuppressionKind, value: string): string | null {
  if (kind === 'email') return normalizeEmail(value);
  if (kind === 'domain') return normalizeDomain(value);
  return normalizeSiren(value);
}

export function suppressionHash(kind: SuppressionKind, value: string): string | null {
  const normal = canonical(kind, value);
  if (normal === null) return null;
  return createHash('sha256').update(`e3d-suppression-v1|${kind}|${normal}`).digest('hex');
}

export class SuppressionInputError extends Error {
  override name = 'SuppressionInputError';
}

/** Adds one entry. Returns false when it was already there. */
export function suppress(
  db: Database,
  store: DataStore,
  clock: Clock,
  kind: SuppressionKind,
  value: string,
  reason: SuppressionReason,
): boolean {
  if (kind === 'domain' && isWebmailDomain(value)) {
    throw new SuppressionInputError('Un domaine de messagerie grand public ne se supprime pas en entier : supprimez l’adresse.');
  }
  const hash = suppressionHash(kind, value);
  if (hash === null) throw new SuppressionInputError(`Valeur invalide pour la liste de suppression (${kind}).`);
  const addedAt = clock.now().toISOString();
  const inserted = db.run('INSERT OR IGNORE INTO suppression (hash, kind, reason, added_at) VALUES (?, ?, ?, ?)', [hash, kind, reason, addedAt]).changes;
  if (inserted === 0) return false;
  store.appendJsonl(SUPPRESSION_FILE, [{ hash, kind, reason, addedAt }]);
  return true;
}

/**
 * Suppresses an address and, unless it is a webmail address, its whole domain: a company that asked
 * to stop is not contacted again through another of its addresses.
 */
export function suppressContact(db: Database, store: DataStore, clock: Clock, email: string, reason: SuppressionReason): void {
  const normal = normalizeEmail(email);
  if (normal === null) throw new SuppressionInputError('Adresse invalide.');
  db.transaction(() => {
    suppress(db, store, clock, 'email', normal, reason);
    const domain = normal.slice(normal.indexOf('@') + 1);
    if (!isWebmailDomain(domain)) suppress(db, store, clock, 'domain', domain, reason);
  });
}

export interface SuppressionQuery {
  email?: string | null;
  domain?: string | null;
  siren?: string | null;
}

/** Which of the given identifiers is suppressed, if any. An address is also checked through its domain. */
export function suppressedBy(db: Database, query: SuppressionQuery): SuppressionKind | null {
  const checks: [SuppressionKind, string][] = [];
  if (query.email) {
    checks.push(['email', query.email]);
    const normal = normalizeEmail(query.email);
    if (normal) checks.push(['domain', normal.slice(normal.indexOf('@') + 1)]);
  }
  if (query.domain) checks.push(['domain', query.domain]);
  if (query.siren) checks.push(['siren', query.siren]);
  for (const [kind, value] of checks) {
    const hash = suppressionHash(kind, value);
    if (hash && db.get('SELECT 1 AS hit FROM suppression WHERE hash = ?', [hash])) return kind;
  }
  return null;
}

export function isSuppressed(db: Database, query: SuppressionQuery): boolean {
  return suppressedBy(db, query) !== null;
}

/** Re-imports into the database every entry of the JSONL file it lacks. Returns the number imported. */
export function syncSuppressionFromDisk(db: Database, store: DataStore, _clock: Clock): number {
  const text = store.read(SUPPRESSION_FILE);
  if (!text) return 0;
  let imported = 0;
  db.transaction(() => {
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      const result = v.safeParse(LineSchema, parsed);
      if (!result.success) continue;
      const { hash, kind, reason, addedAt } = result.output;
      imported += db.run('INSERT OR IGNORE INTO suppression (hash, kind, reason, added_at) VALUES (?, ?, ?, ?)', [hash, kind, reason, addedAt]).changes;
    }
  });
  return imported;
}

export function suppressionCount(db: Database): number {
  return db.get<{ n: number }>('SELECT COUNT(*) AS n FROM suppression')?.n ?? 0;
}
