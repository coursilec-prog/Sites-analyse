import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FixedClock } from '../src/clock';
import { fixedClock } from '../src/clock';
import type { LoadedConfig } from '../src/config';
import { exampleConfig } from '../src/config';
import type { Database } from '../src/db';
import { openDatabase } from '../src/db';
import { DataStore } from '../src/paths';

export interface TestEnv {
  dir: string;
  store: DataStore;
  db: Database;
  clock: FixedClock;
  config: LoadedConfig;
}

/** A fresh data root in the system temporary folder (outside any git work tree). */
export function makeEnv(now = '2026-12-10T09:00:00.000Z'): TestEnv {
  const dir = mkdtempSync(join(tmpdir(), 'e3d-agents-'));
  const store = new DataStore(join(dir, 'data'));
  return { dir, store, db: openDatabase(store.databaseFile), clock: fixedClock(now), config: exampleConfig() };
}

import { findJob } from '../src/jobs/index';
import type { RunJobResult } from '../src/runner';
import { runJob } from '../src/runner';
import type { Adapters } from '../src/adapters';
import type { RunMode } from '../src/paths';

/** Runs one job on the test environment (simulation unless said otherwise). */
export async function runIn(
  env: TestEnv,
  job: string,
  options: Record<string, unknown> = {},
  adapters: Partial<Adapters> = {},
  mode: RunMode = 'simulation',
  log: (line: string) => void = () => {},
): Promise<RunJobResult> {
  const definition = findJob(job);
  if (!definition) throw new Error(`unknown job ${job}`);
  return runJob({ definition, mode, store: env.store, config: env.config, clock: env.clock, db: env.db, options, adapters, env: {}, log });
}

/** source (two trades) → enrich → verify → audit → demo: companies ready for `copy`. */
export async function readyForCopy(env: TestEnv): Promise<void> {
  for (const [job, options] of [
    ['source', { trade: 'pergola', departement: '69' }],
    ['source', { trade: 'pac', departement: '69' }],
    ['enrich', {}],
    ['verify', {}],
    ['audit', {}],
    ['demo', {}],
  ] as const) {
    const result = await runIn(env, job, options);
    if (result.record.status !== 'ok') throw new Error(`${job}: ${result.record.status}`);
  }
}
