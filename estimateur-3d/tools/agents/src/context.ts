/**
 * What a job receives. Adapters are handed out per job: a job only gets the ones it declares, so a
 * job that reads web pages never holds a sending adapter.
 */
import type { Adapters } from './adapters';
import type { Budget } from './budget';
import type { Clock } from './clock';
import type { LoadedConfig } from './config';
import type { Database } from './db';
import type { DataStore, RunMode } from './paths';
import type { RunJournal } from './runs';

export interface JobOptions {
  positionals: string[];
  trade?: string;
  departement?: string;
  limit?: number;
  by?: string;
  id?: string;
  all?: boolean;
  refresh?: boolean;
  reason?: string;
}

export interface JobContext {
  readonly job: string;
  readonly mode: RunMode;
  readonly db: Database;
  readonly store: DataStore;
  readonly clock: Clock;
  readonly config: LoadedConfig;
  readonly journal: RunJournal;
  readonly budget: Budget;
  readonly options: JobOptions;
  readonly adapters: Partial<Adapters>;
  log(message: string): void;
}

/** A job declines to act (missing approval, threshold crossed, not connected): nothing was done. */
export class RefusalError extends Error {
  override name = 'RefusalError';
}

export type AdapterName = keyof Adapters;

export function need<K extends AdapterName>(ctx: JobContext, name: K): Adapters[K] {
  const adapter = ctx.adapters[name];
  if (adapter === undefined) throw new RefusalError(`Le job ${ctx.job} n'a pas accès à l'adaptateur « ${name} ».`);
  return adapter as Adapters[K];
}
