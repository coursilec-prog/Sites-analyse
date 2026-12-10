/**
 * Journal of each job run: one row in `job_runs` and one file `runs/<job>/<timestamp>.json`
 * (volumes, errors, cost). Errors are redacted: an email address never reaches a log.
 */
import type { Clock } from './clock';
import { parisMonth, stamp } from './clock';
import type { Database } from './db';
import type { DataStore, RunMode } from './paths';

export type RunStatus = 'running' | 'ok' | 'partial' | 'error' | 'refused' | 'budget-stopped';

export interface RunError {
  /** Identifier of the item concerned (company id, campaign id), never an address. */
  item?: string;
  message: string;
}

export interface RunRecord {
  id: number;
  job: string;
  mode: RunMode;
  startedAt: string;
  finishedAt: string | null;
  status: RunStatus;
  volumes: Record<string, number>;
  errors: RunError[];
  costUsd: number;
  runFile: string | null;
}

const EMAIL_IN_TEXT = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;

/** Removes email addresses from a message meant for logs. */
export function redact(text: string): string {
  return text.replace(EMAIL_IN_TEXT, '[adresse masquée]').slice(0, 500);
}

export class RunJournal {
  readonly id: number;
  readonly job: string;
  readonly mode: RunMode;
  readonly startedAt: Date;
  private readonly volumes: Record<string, number> = {};
  private readonly errors: RunError[] = [];
  private cost = 0;
  private finished: RunRecord | null = null;

  constructor(
    private readonly db: Database,
    private readonly store: DataStore,
    private readonly clock: Clock,
    job: string,
    mode: RunMode,
  ) {
    this.job = job;
    this.mode = mode;
    this.startedAt = clock.now();
    this.id = db.run(
      `INSERT INTO job_runs (job, mode, started_at, month, status) VALUES (?, ?, ?, ?, 'running')`,
      [job, mode, this.startedAt.toISOString(), parisMonth(this.startedAt)],
    ).lastInsertRowid;
  }

  count(key: string, n = 1): void {
    this.volumes[key] = (this.volumes[key] ?? 0) + n;
  }

  error(message: string, item?: string): void {
    this.errors.push(item === undefined ? { message: redact(message) } : { item, message: redact(message) });
  }

  get errorCount(): number {
    return this.errors.length;
  }

  /** Adds a metered cost (USD) to this run; the row is updated at once so the monthly total stays exact. */
  addCost(usd: number): void {
    if (!Number.isFinite(usd) || usd < 0) throw new Error(`Invalid cost: ${usd}`);
    this.cost = Math.round((this.cost + usd) * 1e6) / 1e6;
    this.db.run('UPDATE job_runs SET cost_usd = ? WHERE id = ?', [this.cost, this.id]);
  }

  get costUsd(): number {
    return this.cost;
  }

  snapshotVolumes(): Record<string, number> {
    return { ...this.volumes };
  }

  finish(status: Exclude<RunStatus, 'running'>, note?: string): RunRecord {
    if (this.finished) return this.finished;
    if (note) this.error(note);
    const finishedAt = this.clock.now();
    const relFile = `runs/${this.job}/${stamp(this.startedAt)}-${this.id}.json`;
    const record: RunRecord = {
      id: this.id,
      job: this.job,
      mode: this.mode,
      startedAt: this.startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      status,
      volumes: { ...this.volumes },
      errors: [...this.errors],
      costUsd: this.cost,
      runFile: relFile,
    };
    this.store.write(relFile, `${JSON.stringify(record, null, 2)}\n`);
    this.db.run(
      `UPDATE job_runs SET finished_at = ?, status = ?, volumes = ?, errors = ?, cost_usd = ?, run_file = ? WHERE id = ?`,
      [record.finishedAt, status, JSON.stringify(record.volumes), JSON.stringify(record.errors), this.cost, relFile, this.id],
    );
    this.finished = record;
    return record;
  }
}

export function listRuns(db: Database, limit = 50): RunRecord[] {
  return db
    .all<{
      id: number;
      job: string;
      mode: RunMode;
      started_at: string;
      finished_at: string | null;
      status: RunStatus;
      volumes: string;
      errors: string;
      cost_usd: number;
      run_file: string | null;
    }>('SELECT * FROM job_runs ORDER BY id DESC LIMIT ?', [limit])
    .map((row) => ({
      id: row.id,
      job: row.job,
      mode: row.mode,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      status: row.status,
      volumes: JSON.parse(row.volumes) as Record<string, number>,
      errors: JSON.parse(row.errors) as RunError[],
      costUsd: row.cost_usd,
      runFile: row.run_file,
    }));
}
