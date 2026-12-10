/**
 * Local SQLite database, through Node's built-in `node:sqlite` (Node 22.13 and later, no flag;
 * it prints an ExperimentalWarning, silenced by the scripts). No native dependency to build.
 *
 * Tables follow the data model of the pipeline. The suppression list cannot be deleted from or
 * modified: two triggers abort any DELETE or UPDATE on it.
 */
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';

const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE companies (
    id INTEGER PRIMARY KEY,
    siren TEXT UNIQUE CHECK (siren IS NULL OR siren GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
    siret TEXT,
    name TEXT NOT NULL,
    trade TEXT NOT NULL,
    naf TEXT,
    department TEXT,
    postcode TEXT,
    city TEXT,
    website TEXT,
    website_source TEXT CHECK (website_source IS NULL OR website_source IN ('ademe-rge', 'google-places', 'import')),
    domain TEXT,
    place_id TEXT,
    place_fetched_at TEXT,
    source TEXT NOT NULL,
    legal_form TEXT,
    headcount_band TEXT,
    sole_trader INTEGER,
    owner_managed INTEGER,
    rge INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'sourced'
      CHECK (status IN ('sourced', 'approved', 'rejected', 'excluded', 'contacted', 'replied', 'client')),
    exclusion_reason TEXT,
    sourced_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    last_contact_at TEXT,
    reviewed_at TEXT,
    reviewed_by TEXT,
    -- Last reading of the website (enrich) and last Dropcontact query: neither is repeated without --refresh.
    enriched_at TEXT,
    provider_checked_at TEXT
  );
  CREATE INDEX companies_status ON companies(status);
  CREATE INDEX companies_domain ON companies(domain);

  CREATE TABLE contacts (
    id INTEGER PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('generic', 'nominative', 'unknown')),
    origin TEXT NOT NULL CHECK (origin IN ('site', 'ademe-rge', 'dropcontact', 'import')),
    origin_url TEXT,
    origin_label TEXT NOT NULL,
    evidence TEXT NOT NULL,
    verification TEXT NOT NULL DEFAULT 'unverified'
      CHECK (verification IN ('unverified', 'valid', 'invalid', 'catch-all', 'unknown')),
    verified_at TEXT,
    opted_out INTEGER NOT NULL DEFAULT 0,
    found_at TEXT NOT NULL,
    UNIQUE (company_id, email)
  );

  CREATE TABLE audits (
    id INTEGER PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    audit_date TEXT NOT NULL,
    url TEXT,
    reachable INTEGER NOT NULL,
    cms TEXT,
    simulator TEXT NOT NULL DEFAULT 'none' CHECK (simulator IN ('none', 'price', 'aid')),
    france_renov INTEGER NOT NULL DEFAULT 0,
    network TEXT,
    mobile_score INTEGER,
    lcp_ms INTEGER,
    pagespeed_at TEXT,
    llm_assessment TEXT,
    -- Up to three colours read from the site's own CSS (#rrggbb), for a demo.
    palette TEXT,
    fit_score INTEGER NOT NULL,
    fit_reasons TEXT NOT NULL,
    excluded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE (company_id, audit_date)
  );

  CREATE TABLE demos (
    slug TEXT PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    visits INTEGER NOT NULL DEFAULT 0,
    deleted_at TEXT
  );

  CREATE TABLE campaigns (
    id TEXT PRIMARY KEY,
    trade TEXT NOT NULL,
    origin TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'rejected', 'pushed', 'paused')),
    content_hash TEXT,
    approved_by TEXT,
    approved_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE messages (
    id INTEGER PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id) ON DELETE CASCADE,
    step INTEGER NOT NULL CHECK (step BETWEEN 1 AND 4),
    delay_days INTEGER NOT NULL DEFAULT 0,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'approved', 'rejected', 'scheduled', 'sent', 'cancelled')),
    approved_by TEXT,
    approved_at TEXT,
    scheduled_for TEXT,
    sent_at TEXT,
    smartlead_id TEXT,
    created_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX messages_template_step ON messages(campaign_id, step) WHERE contact_id IS NULL;
  CREATE UNIQUE INDEX messages_lead_step ON messages(campaign_id, contact_id, step) WHERE contact_id IS NOT NULL;

  CREATE TABLE replies (
    id INTEGER PRIMARY KEY,
    external_id TEXT NOT NULL UNIQUE,
    company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
    received_at TEXT NOT NULL,
    class TEXT NOT NULL
      CHECK (class IN ('interesse', 'question', 'plus-tard', 'desinscription', 'mecontent', 'absence', 'juridique')),
    classified_by TEXT NOT NULL CHECK (classified_by IN ('rule', 'llm', 'fallback')),
    auto_action TEXT CHECK (auto_action IS NULL OR auto_action IN ('suppressed', 'rescheduled')),
    rescheduled_to TEXT,
    -- Start of the reply, addresses and phone numbers masked, for the operator; deleted with the company.
    excerpt TEXT,
    draft TEXT,
    status TEXT NOT NULL CHECK (status IN ('auto-handled', 'pending-approval', 'approved', 'rejected', 'sent')),
    approved_by TEXT,
    approved_at TEXT,
    sent_at TEXT
  );

  CREATE TABLE send_events (
    id INTEGER PRIMARY KEY,
    external_id TEXT NOT NULL UNIQUE,
    message_id INTEGER REFERENCES messages(id) ON DELETE SET NULL,
    mailbox TEXT,
    kind TEXT NOT NULL CHECK (kind IN ('sent', 'bounce', 'complaint', 'unsubscribe', 'reply')),
    at TEXT NOT NULL
  );
  CREATE INDEX send_events_at ON send_events(at);

  CREATE TABLE deliverability (
    id INTEGER PRIMARY KEY,
    window_start TEXT NOT NULL,
    window_end TEXT NOT NULL,
    sent INTEGER NOT NULL,
    bounces INTEGER NOT NULL,
    complaints INTEGER NOT NULL,
    bounce_rate REAL,
    complaint_rate REAL,
    verdict TEXT NOT NULL CHECK (verdict IN ('ok', 'warning', 'stop')),
    reasons TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (window_start, window_end)
  );

  -- Sales and delivery: filled by the sales follow-up and by tools/deliver, not by this package.
  CREATE TABLE bookings (
    id INTEGER PRIMARY KEY,
    company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
    starts_at TEXT,
    status TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE deals (
    id INTEGER PRIMARY KEY,
    company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
    status TEXT,
    amount_eur_ht REAL,
    created_at TEXT NOT NULL,
    closed_at TEXT
  );
  CREATE TABLE clients (
    id INTEGER PRIMARY KEY,
    company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
    slug TEXT UNIQUE,
    domain TEXT,
    delivered_at TEXT,
    access_removed_at TEXT,
    j7_at TEXT
  );
  CREATE TABLE refontes (
    id INTEGER PRIMARY KEY,
    client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
    pitched_at TEXT,
    signed_at TEXT,
    amount_eur_ht REAL,
    credit_applied_eur REAL
  );

  CREATE TABLE job_runs (
    id INTEGER PRIMARY KEY,
    job TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('simulation', 'live')),
    started_at TEXT NOT NULL,
    finished_at TEXT,
    month TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('running', 'ok', 'partial', 'error', 'refused', 'budget-stopped')),
    volumes TEXT NOT NULL DEFAULT '{}',
    errors TEXT NOT NULL DEFAULT '[]',
    cost_usd REAL NOT NULL DEFAULT 0,
    run_file TEXT
  );
  CREATE INDEX job_runs_month ON job_runs(month);

  CREATE TABLE suppression (
    hash TEXT PRIMARY KEY CHECK (length(hash) = 64),
    kind TEXT NOT NULL CHECK (kind IN ('email', 'domain', 'siren')),
    reason TEXT NOT NULL,
    added_at TEXT NOT NULL
  );
  CREATE TRIGGER suppression_never_deleted BEFORE DELETE ON suppression
    BEGIN SELECT RAISE(ABORT, 'suppression list entries are never deleted'); END;
  CREATE TRIGGER suppression_never_updated BEFORE UPDATE ON suppression
    BEGIN SELECT RAISE(ABORT, 'suppression list entries are never modified'); END;
  `,
];

export type Row = Record<string, unknown>;
export type Params = Record<string, SQLInputValue | undefined | boolean> | readonly (SQLInputValue | undefined | boolean)[];

function convert(value: SQLInputValue | undefined | boolean): SQLInputValue {
  return value === undefined ? null : typeof value === 'boolean' ? (value ? 1 : 0) : value;
}

/** Calls `method` with positional or named parameters (undefined becomes NULL, booleans 0/1). */
function call<R>(
  statement: { [K in 'run' | 'get' | 'all']: (...args: never[]) => unknown },
  method: 'run' | 'get' | 'all',
  params: Params | undefined,
): R {
  const fn = statement[method] as unknown as (...args: unknown[]) => R;
  if (params === undefined) return fn.call(statement);
  if (Array.isArray(params)) return fn.call(statement, ...(params as readonly (SQLInputValue | undefined | boolean)[]).map(convert));
  const named: Record<string, SQLInputValue> = {};
  for (const [key, value] of Object.entries(params as Record<string, SQLInputValue | undefined | boolean>)) named[key] = convert(value);
  return fn.call(statement, named);
}

export class Database {
  readonly sqlite: DatabaseSync;
  private depth = 0;

  constructor(file: string) {
    this.sqlite = new DatabaseSync(file);
    this.sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    if (file !== ':memory:') this.sqlite.exec('PRAGMA journal_mode = WAL;');
    this.migrate();
  }

  private migrate(): void {
    this.sqlite.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)');
    const row = this.sqlite.prepare('SELECT version FROM schema_version').get() as { version: number } | undefined;
    let version = row?.version ?? 0;
    if (!row) this.sqlite.prepare('INSERT INTO schema_version (version) VALUES (0)').run();
    while (version < MIGRATIONS.length) {
      const sql = MIGRATIONS[version] as string;
      this.transaction(() => {
        this.sqlite.exec(sql);
        this.sqlite.prepare('UPDATE schema_version SET version = ?').run(version + 1);
      });
      version += 1;
    }
  }

  run(sql: string, params?: Params): { changes: number; lastInsertRowid: number } {
    const result = call<{ changes: number | bigint; lastInsertRowid: number | bigint }>(this.sqlite.prepare(sql), 'run', params);
    return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
  }

  get<T = Row>(sql: string, params?: Params): T | undefined {
    return call<T | undefined>(this.sqlite.prepare(sql), 'get', params);
  }

  all<T = Row>(sql: string, params?: Params): T[] {
    return call<T[]>(this.sqlite.prepare(sql), 'all', params);
  }

  /** Runs `fn` in a transaction (nested calls join the outer one). */
  transaction<T>(fn: () => T): T {
    if (this.depth > 0) return fn();
    this.sqlite.exec('BEGIN IMMEDIATE');
    this.depth += 1;
    try {
      const result = fn();
      this.sqlite.exec('COMMIT');
      return result;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    } finally {
      this.depth -= 1;
    }
  }

  getMeta(key: string): string | null {
    return this.get<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])?.value ?? null;
  }

  setMeta(key: string, value: string | null): void {
    if (value === null) this.run('DELETE FROM meta WHERE key = ?', [key]);
    else this.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
  }

  close(): void {
    this.sqlite.close();
  }
}

export function openDatabase(file: string): Database {
  return new Database(file);
}
