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
