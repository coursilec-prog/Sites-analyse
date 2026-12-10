/**
 * Runs one job: journal, budget, adapters filtered by what the job declares, and a status for every
 * way it can end. The CLI is a thin layer over `runJob`; the tests call it directly.
 */
import type { Adapters } from './adapters';
import { defaultAdapters } from './adapters-default';
import { Budget, BudgetExceededError } from './budget';
import type { Clock } from './clock';
import { systemClock } from './clock';
import type { LoadedConfig } from './config';
import { RefusalError } from './context';
import type { AdapterName, JobContext, JobOptions } from './context';
import type { Database } from './db';
import { openDatabase } from './db';
import type { JobDefinition } from './jobs/types';
import type { DataStore, RunMode } from './paths';
import { RunJournal } from './runs';
import type { RunRecord, RunStatus } from './runs';
import { assertNoSendingSecret } from './secrets';
import { syncSuppressionFromDisk } from './guards/suppression';

export interface RunJobInput {
  definition: JobDefinition;
  mode: RunMode;
  store: DataStore;
  config: LoadedConfig;
  clock?: Clock;
  db?: Database;
  options?: Partial<JobOptions>;
  /** Replaces default adapters (tests). Only the adapters the job declares are handed over. */
  adapters?: Partial<Adapters>;
  env?: Readonly<Record<string, string | undefined>>;
  log?: (message: string) => void;
}

export interface RunJobResult {
  record: RunRecord;
  summary: string;
}

/** Hands the job only the adapters it declares. */
export function adaptersFor(
  definition: JobDefinition,
  mode: RunMode,
  config: LoadedConfig,
  clock: Clock,
  overrides: Partial<Adapters> = {},
  store?: DataStore,
): Partial<Adapters> {
  const defaults = defaultAdapters(mode, config, clock, store);
  const handed: Partial<Record<AdapterName, unknown>> = {};
  for (const name of definition.adapters) {
    handed[name] = overrides[name] ?? (defaults[name] as () => unknown)();
  }
  return handed as Partial<Adapters>;
}

export async function runJob(input: RunJobInput): Promise<RunJobResult> {
  const clock = input.clock ?? systemClock;
  const log = input.log ?? ((message: string) => console.log(message));
  const db = input.db ?? openDatabase(input.store.databaseFile);
  const ownsDb = input.db === undefined;
  const { definition } = input;
  const journal = new RunJournal(db, input.store, clock, definition.name, input.mode);
  let status: Exclude<RunStatus, 'running'> = 'ok';
  let summary = '';
  try {
    if (definition.readsUntrustedWeb) assertNoSendingSecret(input.env ?? process.env, definition.name);
    syncSuppressionFromDisk(db, input.store, clock);
    const ctx: JobContext = {
      job: definition.name,
      mode: input.mode,
      db,
      store: input.store,
      clock,
      config: input.config,
      journal,
      budget: new Budget(db, clock, input.config.agents.budget.monthlyCapUsd, journal),
      options: { positionals: [], ...input.options },
      adapters: adaptersFor(definition, input.mode, input.config, clock, input.adapters, input.store),
      log,
    };
    const outcome = await definition.run(ctx);
    status = outcome.status === 'ok' && journal.errorCount > 0 ? 'partial' : outcome.status;
    summary = outcome.summary;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof BudgetExceededError) status = 'budget-stopped';
    else if (error instanceof RefusalError) status = 'refused';
    else status = 'error';
    summary = message;
    journal.error(message);
  }
  const record = journal.finish(status);
  if (ownsDb) db.close();
  return { record, summary };
}
