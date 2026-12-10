import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Budget, BudgetExceededError } from '../src/budget';
import { addYears, parisMonth } from '../src/clock';
import { ConfigError, loadConfig } from '../src/config';
import type { JobDefinition } from '../src/jobs/types';
import { DataStore, REPO_ROOT, UnsafeDataDirError, gitStatusOf, resolveLocations } from '../src/paths';
import { runJob } from '../src/runner';
import { RunJournal, redact } from '../src/runs';
import { assertNoSendingSecret, envForJob, scrubProcessEnv } from '../src/secrets';
import { makeEnv } from './helpers';

function gitRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'e3d-git-'));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  writeFileSync(join(dir, '.gitignore'), '/data/\n');
  mkdirSync(join(dir, 'src'));
  return dir;
}

describe('data root guard (git check-ignore)', () => {
  it('accepts an ignored folder, even before it exists, and refuses a tracked one', () => {
    const repo = gitRepo();
    expect(gitStatusOf(join(repo, 'data'))).toBe('ignored');
    expect(gitStatusOf(join(repo, 'data', 'simulation'))).toBe('ignored');
    expect(gitStatusOf(join(repo, 'src'))).toBe('not-ignored');
    expect(() => new DataStore(join(repo, 'src', 'donnees'))).toThrow(UnsafeDataDirError);
    expect(() => new DataStore(join(repo, 'data'))).not.toThrow();
  });

  it('accepts a folder outside any git work tree', () => {
    expect(gitStatusOf(mkdtempSync(join(tmpdir(), 'e3d-nogit-')))).toBe('outside-git');
  });

  it('places the default data root in the ignored data/ folder of the monorepo', () => {
    const live = resolveLocations('live', {});
    const sim = resolveLocations('simulation', {});
    expect(live.root).toBe(join(REPO_ROOT, 'data'));
    expect(sim.root).toBe(join(REPO_ROOT, 'data', 'simulation'));
    expect(sim.configDir).toBe(join(REPO_ROOT, 'data', 'config'));
    expect(gitStatusOf(sim.root)).toBe('ignored');
    expect(gitStatusOf(join(REPO_ROOT, 'tools', 'agents'))).toBe('not-ignored');
  });

  it('confines every write to the data root', () => {
    const { store } = makeEnv();
    expect(() => store.write('../evasion.txt', 'x')).toThrow(UnsafeDataDirError);
    expect(() => store.write('/etc/evasion.txt', 'x')).toThrow(UnsafeDataDirError);
    expect(() => store.remove('.')).toThrow(UnsafeDataDirError);
    store.write('runs/test/a.json', '{}');
    expect(store.read('runs/test/a.json')).toBe('{}');
  });
});

describe('database', () => {
  it('refuses to delete or modify the suppression list', () => {
    const { db } = makeEnv();
    db.run(`INSERT INTO suppression (hash, kind, reason, added_at) VALUES (?, 'email', 'opt-out', '2026-12-10T00:00:00Z')`, ['a'.repeat(64)]);
    expect(() => db.run('DELETE FROM suppression')).toThrow(/never deleted/);
    expect(() => db.run(`UPDATE suppression SET reason = 'manual'`)).toThrow(/never modified/);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM suppression')?.n).toBe(1);
  });

  it('cascades the deletion of a company to its contacts', () => {
    const { db } = makeEnv();
    const id = db.run(
      `INSERT INTO companies (name, trade, source, sourced_at, last_seen_at) VALUES ('Atelier Fictif', 'pergola', 'ademe-rge', '2026-01-01', '2026-01-01')`,
    ).lastInsertRowid;
    db.run(`INSERT INTO contacts (company_id, email, kind, origin, origin_label, evidence, found_at) VALUES (?, 'contact@atelier-fictif.example', 'generic', 'site', 'votre site', 'mailto', '2026-01-01')`, [id]);
    db.run('DELETE FROM companies WHERE id = ?', [id]);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM contacts')?.n).toBe(0);
  });
});

describe('run journal and spending cap', () => {
  it('records volumes, redacted errors and cost, in the table and in runs/<job>/', () => {
    const { db, store, clock } = makeEnv();
    const journal = new RunJournal(db, store, clock, 'source', 'simulation');
    journal.count('companies', 3);
    journal.error('échec pour contact@atelier-fictif.example', '12');
    journal.addCost(0.0125);
    const record = journal.finish('partial');
    const file = JSON.parse(store.read(record.runFile as string) as string);
    expect(file.volumes).toEqual({ companies: 3 });
    expect(file.errors[0].message).not.toContain('@');
    expect(file.costUsd).toBe(0.0125);
    const row = db.get<{ status: string; cost_usd: number; month: string }>('SELECT status, cost_usd, month FROM job_runs WHERE id = ?', [record.id]);
    expect(row).toEqual({ status: 'partial', cost_usd: 0.0125, month: '2026-12' });
  });

  it('refuses a reservation that would exceed the monthly cap, and counts only the current month', () => {
    const { db, store, clock } = makeEnv('2026-11-30T22:30:00.000Z');
    const november = new RunJournal(db, store, clock, 'copy', 'simulation');
    november.addCost(9);
    november.finish('ok');
    // 30 November 23:30 UTC is already 1 December in Paris.
    clock.set('2026-11-30T23:30:00.000Z');
    expect(parisMonth(clock.now())).toBe('2026-12');
    const journal = new RunJournal(db, store, clock, 'copy', 'simulation');
    const budget = new Budget(db, clock, 10, journal);
    expect(budget.spentThisMonth()).toBe(0);
    budget.reserve(9.5, 'test');
    budget.charge(9.5);
    expect(() => budget.reserve(0.6, 'test')).toThrow(BudgetExceededError);
    expect(budget.remaining()).toBe(0.5);
  });

  it('stops a job that exceeds the cap with the status budget-stopped', async () => {
    const env = makeEnv();
    const spender: JobDefinition = {
      name: 'spender',
      summary: 'test',
      adapters: [],
      secrets: [],
      readsUntrustedWeb: false,
      async run(ctx) {
        ctx.budget.reserve(1000, 'appel de test');
        return { status: 'ok', summary: 'jamais atteint' };
      },
    };
    const { record } = await runJob({ definition: spender, mode: 'simulation', store: env.store, config: env.config, clock: env.clock, db: env.db, log: () => {} });
    expect(record.status).toBe('budget-stopped');
  });
});

describe('secrets', () => {
  it('keeps only the secrets a job declares', () => {
    const env = { PATH: '/bin', E3D_SMARTLEAD_KEY: 's', E3D_BOUNCER_KEY: 'b', ANTHROPIC_API_KEY: 'a', HOME: '/root' };
    expect(envForJob(['E3D_BOUNCER_KEY'], env)).toEqual({ PATH: '/bin', E3D_BOUNCER_KEY: 'b', HOME: '/root' });
    const live: Record<string, string | undefined> = { ...env };
    scrubProcessEnv([], live);
    expect(Object.keys(live).sort()).toEqual(['HOME', 'PATH']);
  });

  it('refuses a web-reading job when a sending key is in reach', () => {
    expect(() => assertNoSendingSecret({ E3D_SMARTLEAD_KEY: 'x' }, 'enrich')).toThrow(/aucune clé d'envoi/);
    expect(() => assertNoSendingSecret({ CLOUDFLARE_API_TOKEN: 'x' }, 'audit')).toThrow();
    expect(() => assertNoSendingSecret({ PATH: '/bin' }, 'audit')).not.toThrow();
  });
});

describe('configuration', () => {
  it('falls back on the fictitious example in simulation and requires local files in live mode', () => {
    const dir = mkdtempSync(join(tmpdir(), 'e3d-config-'));
    const sim = loadConfig(dir, 'simulation');
    expect(sim.origin).toEqual({ agents: 'example', sender: 'example' });
    expect(() => loadConfig(dir, 'live')).toThrow(ConfigError);
  });

  it('rejects an unknown key (strict schema)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'e3d-config-'));
    const example = JSON.parse(readFileSync(join(REPO_ROOT, 'tools/agents/config/sender.example.json'), 'utf8'));
    writeFileSync(join(dir, 'sender.json'), JSON.stringify({ ...example, extra: 1 }));
    expect(() => loadConfig(dir, 'simulation')).toThrow(/Configuration invalide/);
  });
});

describe('helpers', () => {
  it('redacts addresses and adds calendar years', () => {
    expect(redact('a jean.dupont@exemple.example b')).toBe('a [adresse masquée] b');
    expect(addYears(new Date('2024-02-29T00:00:00Z'), 3).toISOString()).toBe('2027-02-28T00:00:00.000Z');
  });
});
