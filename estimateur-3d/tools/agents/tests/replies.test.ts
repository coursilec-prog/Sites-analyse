import { describe, expect, it } from 'vitest';
import { draftBatches } from '../src/dashboard/data';
import { isSuppressed } from '../src/guards/suppression';
import { firstLines, isAbsenceNotice, isStopRequest, maskPersonalData, returnDate } from '../src/replies/rules';
import type { TestEnv } from './helpers';
import { makeEnv, readyForCopy, runIn } from './helpers';

const BATCHES = ['2026-12-10-pergola-site', '2026-12-10-pac-site', '2026-12-10-pac-ademe-rge'];

async function pushed(): Promise<TestEnv> {
  const env = makeEnv();
  await readyForCopy(env);
  await runIn(env, 'copy');
  for (const id of BATCHES) {
    expect((await runIn(env, 'approve', { id })).record.status).toBe('ok');
    expect((await runIn(env, 'push', { id })).record.status).toBe('ok');
  }
  return env;
}

function messagesOf(env: TestEnv, email: string) {
  return env.db.all<{ step: number; status: string; scheduled_for: string | null }>(
    'SELECT m.step, m.status, m.scheduled_for FROM messages m JOIN contacts ct ON ct.id = m.contact_id WHERE ct.email = ? ORDER BY m.step',
    [email],
  );
}

describe('reply rules', () => {
  it.each([
    ['RE : un essai', 'STOP'],
    ['RE : un essai', 'Stop, merci.'],
    ['Désinscription', 'Merci de ne plus me contacter.'],
    ['RE : x', 'Retirez-moi de votre liste svp'],
    ['stop', ''],
  ])('reads « %s / %s » as a request to stop', (subject, text) => {
    expect(isStopRequest(subject, text)).toBe(true);
  });

  it.each([
    ['RE : un essai', 'Je voudrais un devis.'],
    ['RE : un essai', 'Merci\n> Pour ne plus rien recevoir, répondez « stop ».'],
    ['RE : un essai', 'Bien reçu.\nDe : Camille\nPour ne plus rien recevoir, répondez stop'],
  ])('does not read « %s / %s » as a request to stop', (subject, text) => {
    expect(isStopRequest(subject, text)).toBe(false);
  });

  it('recognises an absence notice and its return date', () => {
    expect(isAbsenceNotice('Réponse automatique', 'Je suis absent.')).toBe(true);
    expect(isAbsenceNotice('RE : essai', 'Absolument, parlons-en.')).toBe(false);
    const received = new Date('2026-12-10T09:00:00Z');
    expect(returnDate('De retour le 4 janvier.', received)).toBe('2027-01-04');
    expect(returnDate('Absente jusqu’au 23/12.', received)).toBe('2026-12-23');
    expect(returnDate('De retour le lundi 5 janvier 2027', received)).toBe('2027-01-05');
    expect(returnDate('Bientôt de retour', received)).toBeNull();
  });

  it('keeps the new text only and masks addresses and phone numbers', () => {
    expect(firstLines('Oui\n\nLe 10/12/2026, Camille a écrit :\n> texte')).toBe('Oui\n');
    expect(maskPersonalData('Appelez le 01 99 00 00 12 ou paul.fictif@alu-fictif.example')).toBe('Appelez le [téléphone masqué] ou [adresse masquée]');
  });
});

describe('replies job (simulation)', () => {
  it('runs only unsubscribes and absences on their own, everything else waits for approval', async () => {
    const env = await pushed();
    const result = await runIn(env, 'replies');
    expect(result.record.status).toBe('ok');
    expect(result.record.volumes).toMatchObject({ sent: 4, hard_bounce: 1, reply_absence: 1, reply_desinscription: 1, reply_interesse: 1, reply_question: 1, model_answer_refused: 1 });

    // Hard bounce: address invalid and suppressed, sequence stopped.
    expect(isSuppressed(env.db, { email: 'contact@clima-fictive.example' })).toBe(true);
    expect(messagesOf(env, 'contact@clima-fictive.example').map((m) => m.status)).toEqual(['sent', 'cancelled', 'cancelled']);

    // Absence: the rest of the sequence moves after the return date.
    expect(messagesOf(env, 'contact@pompes-fictives.example').map((m) => [m.status, m.scheduled_for])).toEqual([
      ['sent', '2026-12-10'],
      ['scheduled', '2027-01-05'],
      ['scheduled', '2027-01-12'],
    ]);

    // « STOP »: address, domain and company suppressed at once, sequence stopped.
    expect(isSuppressed(env.db, { email: 'info@pergolas-exemple.example' })).toBe(true);
    expect(isSuppressed(env.db, { siren: '000000012' })).toBe(true);
    expect(messagesOf(env, 'info@pergolas-exemple.example').map((m) => m.status)).toEqual(['sent', 'cancelled', 'cancelled']);

    const replies = env.db.all<{ external_id: string; class: string; classified_by: string; status: string; draft: string | null; excerpt: string; auto_action: string | null }>(
      'SELECT external_id, class, classified_by, status, draft, excerpt, auto_action FROM replies ORDER BY received_at',
    );
    expect(replies.map((r) => [r.external_id, r.class, r.classified_by, r.status, r.auto_action])).toEqual([
      ['evt-reply-absence', 'absence', 'rule', 'auto-handled', 'rescheduled'],
      ['evt-reply-stop', 'desinscription', 'rule', 'auto-handled', 'suppressed'],
      ['evt-reply-interesse', 'interesse', 'llm', 'pending-approval', null],
      ['evt-reply-injection', 'question', 'fallback', 'pending-approval', null],
    ]);
    const interested = replies[2];
    expect(interested?.draft).toContain('Merci pour votre retour');
    expect(interested?.excerpt).not.toMatch(/01 99|paul\.fictif@/);
    expect(replies[3]?.draft).toBeNull();
    expect(isSuppressed(env.db, { email: 'contact@alu-fictif.example' })).toBe(false);
    expect(env.db.get<{ status: string }>("SELECT status FROM companies WHERE name = 'ALU FICTIF LYONNAIS'")?.status).toBe('replied');
    expect(messagesOf(env, 'contact@alu-fictif.example').map((m) => m.status)).toEqual(['sent', 'cancelled', 'cancelled']);

    const ids = env.db.all<{ id: number; external_id: string }>('SELECT id, external_id FROM replies ORDER BY received_at');
    const idOf = (external: string) => ids.find((r) => r.external_id === external)?.id;
    expect((await runIn(env, 'approve-reply', { id: String(idOf('evt-reply-injection')) })).record.status).toBe('refused');
    expect((await runIn(env, 'approve-reply', { id: String(idOf('evt-reply-interesse')), by: 'Opérateur fictif' })).record.status).toBe('ok');
    expect((await runIn(env, 'reject-reply', { id: String(idOf('evt-reply-injection')) })).record.status).toBe('ok');
    expect((await runIn(env, 'approve-reply', { id: String(idOf('evt-reply-stop')) })).record.status).toBe('refused');

    const again = await runIn(env, 'replies');
    expect(again.record.volumes).toEqual({ already_known: 9 });
  });

  it('suppresses an unknown address that asks to stop, and is refused in live mode', async () => {
    const env = makeEnv();
    const result = await runIn(env, 'replies');
    expect(result.record.volumes.unknown_recipient).toBe(9);
    expect(isSuppressed(env.db, { email: 'info@pergolas-exemple.example' })).toBe(true);
    expect((await runIn(env, 'replies', {}, {}, 'live')).record.status).toBe('refused');
  });

  it('drops from the approval queues a batch whose every lead was stopped', async () => {
    const env = makeEnv();
    await readyForCopy(env);
    await runIn(env, 'copy');
    expect(draftBatches(env.db).map((batch) => batch.id).sort()).toEqual([...BATCHES].sort());
    // The feed holds a hard bounce for the only lead of the RGE batch.
    expect((await runIn(env, 'replies')).record.status).toBe('ok');
    expect(draftBatches(env.db).map((batch) => batch.id)).not.toContain('2026-12-10-pac-ademe-rge');
    const lines: string[] = [];
    await runIn(env, 'status', {}, {}, 'simulation', (line) => lines.push(line));
    expect(lines.find((line) => line.startsWith('Lots à approuver'))).not.toContain('pac-ademe-rge');
    expect(lines).toContain('Réponses en attente de décision : 2');
  });
});
