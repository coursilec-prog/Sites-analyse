import { describe, expect, it } from 'vitest';
import { addDays } from '../src/clock';
import { suppress, suppressionCount } from '../src/guards/suppression';
import { SENDING_PAUSED } from '../src/push/gates';
import { deliverabilityVerdict } from '../src/jobs/deliverability';
import type { TestEnv } from './helpers';
import { makeEnv, readyForCopy, runIn } from './helpers';

function sendEvents(env: TestEnv, sent: number, bounces: number, complaints: number): void {
  const at = env.clock.now().toISOString();
  let n = 0;
  for (const [kind, count] of [['sent', sent], ['bounce', bounces], ['complaint', complaints]] as const) {
    for (let i = 0; i < count; i += 1) env.db.run('INSERT INTO send_events (external_id, kind, at) VALUES (?, ?, ?)', [`e${(n += 1)}`, kind, at]);
  }
}

describe('deliverability', () => {
  it.each([
    [0, 0, 0, 'ok'],
    [1000, 9, 0, 'ok'],
    [1000, 10, 0, 'warning'],
    [1000, 0, 1, 'warning'],
    [1000, 20, 0, 'stop'],
    [1000, 0, 3, 'stop'],
  ])('%i sent, %i bounces, %i complaints → %s', (sent, bounces, complaints, verdict) => {
    expect(deliverabilityVerdict(sent, bounces, complaints).verdict).toBe(verdict);
  });

  it('pauses every push at « stop », until the operator resumes after a better verdict', async () => {
    const env = makeEnv();
    sendEvents(env, 100, 2, 0);
    expect((await runIn(env, 'deliverability')).record.volumes).toMatchObject({ verdict_stop: 1, sending_paused: 1 });
    expect(env.db.getMeta(SENDING_PAUSED)).toMatch(/rebonds 2,0/);
    expect((await runIn(env, 'resume-sending', { by: 'Opérateur fictif' })).record.status).toBe('refused');
    env.clock.set(addDays(env.clock.now(), 15).toISOString());
    expect((await runIn(env, 'deliverability')).record.volumes).toMatchObject({ verdict_ok: 1 });
    expect(env.db.getMeta(SENDING_PAUSED)).toBeTruthy();
    expect((await runIn(env, 'resume-sending', { by: 'Opérateur fictif' })).record.status).toBe('ok');
    expect(env.db.getMeta(SENDING_PAUSED)).toBeNull();
  });
});

describe('cleanup', () => {
  it('deletes expired demos and the demos of companies that asked to stop', async () => {
    const env = makeEnv();
    await readyForCopy(env);
    const demos = env.db.all<{ slug: string; siren: string }>('SELECT d.slug, c.siren FROM demos d JOIN companies c ON c.id = d.company_id ORDER BY d.slug');
    expect(demos.length).toBe(4);
    const first = demos[0] as { slug: string; siren: string };
    suppress(env.db, env.store, env.clock, 'siren', first.siren, 'opt-out');
    const now = await runIn(env, 'cleanup');
    expect(now.record.volumes).toMatchObject({ demos_deleted_on_request: 1 });
    expect(env.store.exists(`demos/${first.slug}`)).toBe(false);
    env.clock.set(addDays(env.clock.now(), env.config.agents.demos.ttlDays + 1).toISOString());
    expect((await runIn(env, 'cleanup')).record.volumes).toMatchObject({ demos_expired: 3 });
    expect(env.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM demos WHERE deleted_at IS NULL')?.n).toBe(0);
  });

  it('purges companies after 3 years, raw files after 90 days and Places websites after 30, never the suppression list', async () => {
    const env = makeEnv();
    await runIn(env, 'source', { trade: 'pergola', departement: '69' });
    suppress(env.db, env.store, env.clock, 'email', 'contact@ancien-fictif.example', 'opt-out');
    const before = suppressionCount(env.db);
    env.clock.set(addDays(env.clock.now(), 31).toISOString());
    const month = await runIn(env, 'cleanup');
    expect(month.record.volumes.places_websites_cleared).toBe(4);
    expect(env.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM companies WHERE website_source = 'google-places'")?.n).toBe(0);
    expect(env.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM companies WHERE place_id IS NOT NULL')?.n).toBe(4);
    env.clock.set(addDays(env.clock.now(), 60).toISOString());
    expect((await runIn(env, 'cleanup')).record.volumes.raw_files_deleted).toBe(1);
    env.clock.set(addDays(env.clock.now(), 3 * 366).toISOString());
    expect((await runIn(env, 'cleanup')).record.volumes.companies_purged).toBe(5);
    expect(suppressionCount(env.db)).toBe(before);
  });
});
