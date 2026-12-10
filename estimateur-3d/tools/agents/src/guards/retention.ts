/**
 * Retention: a prospect is kept at most 3 years after the last contact (or after it was collected,
 * if it was never contacted). Clients are kept under their contract. The suppression list is not
 * concerned: it is never purged.
 */
import { addYears } from '../clock';
import type { Database } from '../db';

export const CONTACT_RETENTION_YEARS = 3;

export interface RetentionDates {
  sourced_at: string;
  last_contact_at: string | null;
}

export function retentionDeadline(row: RetentionDates): Date {
  const sourced = new Date(row.sourced_at).getTime();
  const contacted = row.last_contact_at ? new Date(row.last_contact_at).getTime() : Number.NEGATIVE_INFINITY;
  return addYears(new Date(Math.max(sourced, contacted)), CONTACT_RETENTION_YEARS);
}

/** Ids of prospects past their retention deadline. */
export function companiesPastRetention(db: Database, now: Date): number[] {
  return db
    .all<RetentionDates & { id: number }>(`SELECT id, sourced_at, last_contact_at FROM companies WHERE status <> 'client'`)
    .filter((row) => retentionDeadline(row).getTime() < now.getTime())
    .map((row) => row.id);
}

/** Deletes them, with their contacts, audits, messages and replies (cascade). */
export function purgePastRetention(db: Database, now: Date): number {
  const ids = companiesPastRetention(db, now);
  db.transaction(() => {
    for (const id of ids) db.run('DELETE FROM companies WHERE id = ?', [id]);
  });
  return ids.length;
}
