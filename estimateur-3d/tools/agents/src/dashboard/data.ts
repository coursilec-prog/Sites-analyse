/**
 * What the local dashboard shows: indicators, batches waiting for approval, replies waiting for a
 * decision, last runs. Plain data; the page renders every string as text.
 */
import type { Clock } from '../clock';
import { parisMonth } from '../clock';
import type { LoadedConfig } from '../config';
import type { Database } from '../db';
import { SENDING_PAUSED } from '../push/gates';

export interface Overview {
  companies: Record<string, number>;
  contacts: { total: number; verified: number };
  campaigns: Record<string, number>;
  repliesPending: number;
  suppression: number;
  deliverability: { verdict: string; reasons: string; window: string } | null;
  sendingPaused: string | null;
  spend: { month: string; spentUsd: number; capUsd: number };
  runs: { job: string; mode: string; status: string; startedAt: string; costUsd: number }[];
}

function counts(db: Database, sql: string): Record<string, number> {
  return Object.fromEntries(db.all<{ key: string; n: number }>(sql).map((row) => [row.key, row.n]));
}

export function overview(db: Database, config: LoadedConfig, clock: Clock): Overview {
  const month = parisMonth(clock.now());
  const last = db.get<{ verdict: string; reasons: string; window_start: string; window_end: string }>(
    'SELECT verdict, reasons, window_start, window_end FROM deliverability ORDER BY window_end DESC, id DESC LIMIT 1',
  );
  return {
    companies: counts(db, 'SELECT status AS key, COUNT(*) AS n FROM companies GROUP BY status'),
    contacts: {
      total: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM contacts')?.n ?? 0,
      verified: db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM contacts WHERE verification IN ('valid', 'catch-all')`)?.n ?? 0,
    },
    campaigns: counts(db, 'SELECT status AS key, COUNT(*) AS n FROM campaigns GROUP BY status'),
    repliesPending: db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM replies WHERE status = 'pending-approval'`)?.n ?? 0,
    suppression: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM suppression')?.n ?? 0,
    deliverability: last ? { verdict: last.verdict, reasons: last.reasons, window: `${last.window_start} → ${last.window_end}` } : null,
    sendingPaused: db.getMeta(SENDING_PAUSED),
    spend: {
      month,
      spentUsd: db.get<{ total: number | null }>('SELECT SUM(cost_usd) AS total FROM job_runs WHERE month = ?', [month])?.total ?? 0,
      capUsd: config.agents.budget.monthlyCapUsd,
    },
    runs: db
      .all<{ job: string; mode: string; status: string; started_at: string; cost_usd: number }>(
        'SELECT job, mode, status, started_at, cost_usd FROM job_runs ORDER BY id DESC LIMIT 10',
      )
      .map((row) => ({ job: row.job, mode: row.mode, status: row.status, startedAt: row.started_at, costUsd: row.cost_usd })),
  };
}

export interface DraftBatch {
  id: string;
  trade: string;
  origin: string;
  createdAt: string;
  template: { step: number; delayDays: number; subject: string; body: string }[];
  leads: { company: string; email: string; verification: string; firstSubject: string; firstBody: string }[];
}

/** Draft batches that still hold at least one email to approve. */
export function draftBatches(db: Database): DraftBatch[] {
  const campaigns = db.all<{ id: string; trade: string; origin: string; created_at: string }>(
    `SELECT id, trade, origin, created_at FROM campaigns WHERE status = 'draft' ORDER BY created_at, id`,
  );
  return campaigns.map((campaign) => ({
    id: campaign.id,
    trade: campaign.trade,
    origin: campaign.origin,
    createdAt: campaign.created_at,
    template: db
      .all<{ step: number; delay_days: number; subject: string; body: string }>(
        'SELECT step, delay_days, subject, body FROM messages WHERE campaign_id = ? AND contact_id IS NULL ORDER BY step',
        [campaign.id],
      )
      .map((row) => ({ step: row.step, delayDays: row.delay_days, subject: row.subject, body: row.body })),
    leads: db
      .all<{ name: string; email: string; verification: string; subject: string; body: string }>(
        `SELECT c.name, ct.email, ct.verification, m.subject, m.body FROM messages m
         JOIN contacts ct ON ct.id = m.contact_id JOIN companies c ON c.id = m.company_id
         WHERE m.campaign_id = ? AND m.step = 1 AND m.status = 'draft' ORDER BY c.id`,
        [campaign.id],
      )
      .map((row) => ({ company: row.name, email: row.email, verification: row.verification, firstSubject: row.subject, firstBody: row.body })),
  })).filter((batch) => batch.leads.length > 0);
}

export interface PendingReply {
  id: number;
  company: string;
  receivedAt: string;
  class: string;
  classifiedBy: string;
  excerpt: string;
  draft: string | null;
}

export function pendingReplies(db: Database): PendingReply[] {
  return db
    .all<{ id: number; name: string | null; received_at: string; class: string; classified_by: string; excerpt: string | null; draft: string | null }>(
      `SELECT r.id, c.name, r.received_at, r.class, r.classified_by, r.excerpt, r.draft FROM replies r
       LEFT JOIN companies c ON c.id = r.company_id WHERE r.status = 'pending-approval' ORDER BY r.received_at`,
    )
    .map((row) => ({
      id: row.id,
      company: row.name ?? '',
      receivedAt: row.received_at,
      class: row.class,
      classifiedBy: row.classified_by,
      excerpt: row.excerpt ?? '',
      draft: row.draft,
    }));
}
