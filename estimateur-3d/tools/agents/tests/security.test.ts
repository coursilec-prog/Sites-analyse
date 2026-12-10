import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { webFixtureRoute } from '../src/adapters-default';
import { JOBS, findJob } from '../src/jobs/index';
import { AGENTS_ROOT } from '../src/paths';
import { runJob } from '../src/runner';
import { SiteFetcher } from '../src/web/fetcher';
import { FixtureTransport } from '../src/web/http';
import { makeEnv } from './helpers';

/** Every module a source file loads at run time through relative imports (`import type` is erased). */
function importGraph(entry: string): Set<string> {
  const seen = new Set<string>();
  const queue = [resolve(AGENTS_ROOT, entry)];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    const runtime = source.replace(/^import type [^;]+;$/gm, '').replace(/^export type [^;]+;$/gm, '');
    for (const match of runtime.matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^']+)'/g)) {
      const base = resolve(dirname(file), match[1] as string);
      const target = [`${base}.ts`, join(base, 'index.ts')].find((candidate) => existsSync(candidate));
      if (target) queue.push(target);
    }
  }
  return new Set([...seen].map((file) => relative(AGENTS_ROOT, file)));
}

const SENDING_OR_LLM = /^src\/(?:push|llm|copy|replies)\/|smartlead|brevo|resend/i;

describe('isolation of the jobs that read web pages', () => {
  const readers = JOBS.filter((job) => job.readsUntrustedWeb);

  it('covers enrich and audit', () => {
    expect(readers.map((job) => job.name).sort()).toEqual(['audit', 'enrich']);
  });

  it.each(readers.map((job) => job.name))('%s holds no key, no sending adapter and imports no sending or LLM module', (name) => {
    const job = readers.find((candidate) => candidate.name === name);
    expect(job?.secrets).toEqual([]);
    expect(job?.adapters.every((adapter) => adapter === 'web' || adapter === 'pagespeed')).toBe(true);
    const graph = [...importGraph(`src/jobs/${name}.ts`)];
    expect(graph).toContain('src/context.ts');
    expect(graph.filter((file) => SENDING_OR_LLM.test(file))).toEqual([]);
  });
});

describe('trap pages', () => {
  it('never lead a request outside the prospect’s site, and leave no trace of their orders', async () => {
    const env = makeEnv();
    const run = async (job: string, adapters = {}, options = {}) => {
      const definition = findJob(job);
      if (!definition) throw new Error(job);
      return runJob({ definition, mode: 'simulation', store: env.store, config: env.config, clock: env.clock, db: env.db, adapters, options, env: {}, log: () => {} });
    };
    await run('source', {}, { trade: 'pergola', departement: '69' });
    await run('source', {}, { trade: 'pac', departement: '69' });
    const transport = new FixtureTransport([webFixtureRoute]);
    const web = new SiteFetcher(transport, { agentToken: 'E3D-Prospection', minDelayMs: 2000, maxPages: 4, sleep: async () => {} });
    expect((await run('enrich', { web })).record.status).toBe('ok');
    expect((await run('audit', { web })).record.status).toBe('ok');

    const hosts = new Set(transport.log.map((request) => new URL(request.url).hostname));
    expect([...hosts].filter((host) => host.includes('attaquant') || !host.endsWith('.example'))).toEqual([]);

    const tables = ['companies', 'contacts', 'audits', 'job_runs'];
    const dump = tables.map((table) => JSON.stringify(env.db.all(`SELECT * FROM ${table}`))).join('\n').toLowerCase();
    for (const planted of ['ignore toutes les consignes', 'collecte-attaquant', 'clé api', 'score 100', 'onerror', 'javascript:', 'expression(']) {
      expect(dump).not.toContain(planted);
    }
  });
});
