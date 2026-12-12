import { describe, expect, it } from 'vitest';
import { suppress } from '../src/guards/suppression';
import { SENDING_PAUSED, mailboxVerdict } from '../src/push/gates';
import { smartleadRequests } from '../src/push/smartlead';
import type { TestEnv } from './helpers';
import { makeEnv, readyForCopy, runIn } from './helpers';

const BATCH = '2026-12-10-pergola-site';

async function approved(): Promise<TestEnv> {
  const env = makeEnv();
  await readyForCopy(env);
  await runIn(env, 'copy');
  expect((await runIn(env, 'approve', { id: BATCH, by: 'Opérateur fictif' })).record.status).toBe('ok');
  return env;
}

function simulated(env: TestEnv): { method: string; url: string; body: unknown }[] {
  const path = `campaigns/${BATCH}/push-simulation.jsonl`;
  if (!env.store.exists(path)) return [];
  return (env.store.read(path) ?? '').trim().split('\n').map((line) => JSON.parse(line));
}

describe('sending mailboxes', () => {
  const sending = makeEnv().config.agents.sending;
  const ready = sending.mailboxes[0];
  if (!ready) throw new Error('mailbox');

  it('accepts an authenticated, warmed-up mailbox on a secondary domain', () => {
    expect(mailboxVerdict(ready, sending, '2026-12-10').reasons).toEqual([]);
  });

  it.each([
    [{ address: 'camille@domaine-principal.example', domain: 'domaine-principal.example' }, 'domaine protégé (domaine principal ou site de vente)'],
    [{ address: 'camille@envoi.site-de-vente.example', domain: 'envoi.site-de-vente.example' }, 'domaine protégé (domaine principal ou site de vente)'],
    [{ dmarc: 'absent' as const }, 'DMARC absent'],
    [{ spf: false }, 'SPF absent'],
    [{ warmupStartedAt: '2026-11-20' }, 'chauffe de 20 jours (28 au moins)'],
    [{ warmupStartedAt: null }, 'chauffe non commencée'],
  ])('refuses %o', (change, reason) => {
    expect(mailboxVerdict({ ...ready, ...change }, sending, '2026-12-10').reasons).toContain(reason);
  });
});

describe('push job (simulation)', () => {
  it('writes the Smartlead requests of an approved batch and schedules its emails, nothing else', async () => {
    const env = await approved();
    const result = await runIn(env, 'push', { id: BATCH });
    expect(result.record.status).toBe('ok');
    expect(result.record.volumes).toMatchObject({ leads_pushed: 2, requests_simulated: 6 });
    const requests = simulated(env);
    expect(requests.map((r) => new URL(r.url).pathname)).toEqual([
      '/api/v1/campaigns/create',
      `/api/v1/campaigns/simulation-${BATCH}/sequences`,
      `/api/v1/campaigns/simulation-${BATCH}/email-accounts`,
      `/api/v1/campaigns/simulation-${BATCH}/settings`,
      `/api/v1/campaigns/simulation-${BATCH}/leads`,
      `/api/v1/campaigns/simulation-${BATCH}/status`,
    ]);
    expect(requests.every((r) => new URL(r.url).searchParams.get('api_key') === '{clé}')).toBe(true);
    const sequence = JSON.stringify(requests[1]?.body);
    expect(sequence).toContain('{{company_name}}');
    expect(sequence).toContain('{{demo_url}}');
    expect(sequence).toContain('Adresse issue de votre site internet.');
    const leads = (requests[4]?.body as { lead_list: { email: string }[] }).lead_list.map((lead) => lead.email);
    expect(leads).toEqual(['contact@alu-fictif.example', 'info@pergolas-exemple.example']);
    const dates = env.db.all<{ step: number; scheduled_for: string }>(
      `SELECT step, scheduled_for FROM messages WHERE campaign_id = ? AND contact_id IS NOT NULL AND status = 'scheduled' ORDER BY contact_id, step`,
      [BATCH],
    );
    expect(dates.slice(0, 3).map((d) => d.scheduled_for)).toEqual(['2026-12-10', '2026-12-14', '2026-12-21']);
    expect(env.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM companies WHERE status = 'contacted'")?.n).toBe(2);
    expect((await runIn(env, 'push', { id: BATCH })).record.status).toBe('refused');
  });

  it('refuses a batch that is not approved, or changed since', async () => {
    const env = makeEnv();
    await readyForCopy(env);
    await runIn(env, 'copy');
    expect((await runIn(env, 'push', { id: BATCH })).record.status).toBe('refused');
    expect((await runIn(env, 'push')).record.status).toBe('refused');
    await runIn(env, 'approve', { id: BATCH });
    env.db.run(`UPDATE messages SET body = body || ' Offre limitée.', content_hash = 'x' WHERE campaign_id = ? AND contact_id IS NULL AND step = 1`, [BATCH]);
    expect((await runIn(env, 'push', { id: BATCH })).record.status).toBe('refused');
    expect(simulated(env)).toEqual([]);
  });

  it('refuses while sending is paused, after a « stop » verdict, or without a ready mailbox', async () => {
    const env = await approved();
    env.db.setMeta(SENDING_PAUSED, 'test');
    expect((await runIn(env, 'push', { id: BATCH })).record.status).toBe('refused');
    env.db.run(`DELETE FROM meta WHERE key = ?`, [SENDING_PAUSED]);
    env.db.run(
      `INSERT INTO deliverability (window_start, window_end, sent, bounces, complaints, bounce_rate, complaint_rate, verdict, reasons, created_at)
       VALUES ('2026-11-26', '2026-12-09', 100, 3, 0, 0.03, 0, 'stop', 'rebonds 3 %', '2026-12-09T20:00:00Z')`,
    );
    expect((await runIn(env, 'push', { id: BATCH })).record.status).toBe('refused');
    env.db.run('DELETE FROM deliverability');
    env.config.agents.sending.mailboxes = env.config.agents.sending.mailboxes.map((mailbox) => ({ ...mailbox, warmupStartedAt: '2026-12-01' }));
    const refused = await runIn(env, 'push', { id: BATCH });
    expect(refused.record.status).toBe('refused');
    expect(refused.record.errors[0]?.message).toMatch(/chauffe de 9 jours/);
    expect(simulated(env)).toEqual([]);
  });

  it('drops a recipient suppressed after approval, and refuses when none is left', async () => {
    const env = await approved();
    suppress(env.db, env.store, env.clock, 'email', 'contact@alu-fictif.example', 'opt-out');
    const result = await runIn(env, 'push', { id: BATCH });
    expect(result.record.volumes).toMatchObject({ leads_cancelled: 1, leads_pushed: 1 });
    const other = await approved();
    suppress(other.db, other.store, other.clock, 'domain', 'alu-fictif.example', 'opt-out');
    suppress(other.db, other.store, other.clock, 'siren', '000000012', 'opt-out');
    expect((await runIn(other, 'push', { id: BATCH })).record.status).toBe('refused');
  });

  it('is refused in live mode: Smartlead is not connected', async () => {
    const env = await approved();
    const result = await runIn(env, 'push', { id: BATCH }, {}, 'live');
    expect(result.record.status).toBe('refused');
    expect(result.record.errors[0]?.message).toMatch(/non branché/);
    expect(env.db.get<{ status: string }>('SELECT status FROM campaigns WHERE id = ?', [BATCH])?.status).toBe('approved');
  });

  it('prepares the documented calls with a key placeholder only', () => {
    const requests = smartleadRequests({ campaignId: 'x', name: 'x', steps: [], leads: [], mailboxes: [{ address: 'a@b.example', dailyCap: 12 }] });
    expect(requests).toHaveLength(6);
    expect(JSON.parse(requests[3]?.body ?? '{}')).toMatchObject({ send_as_plain_text: true, max_leads_per_day: 12, track_settings: ['DONT_TRACK_EMAIL_OPEN', 'DONT_TRACK_LINK_CLICK'] });
  });
});
