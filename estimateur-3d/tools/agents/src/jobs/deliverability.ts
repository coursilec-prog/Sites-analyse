/**
 * `deliverability` (daily): bounce and complaint rates over the last 14 days of sending. At 2 % of
 * bounces or 0.3 % of complaints, sending stops (kill switch read by `push`) until the operator
 * resumes it; from 1 % and 0.1 % it warns. Inbox placement is not measured in this version.
 */
import { addDays, parisDay } from '../clock';
import { RefusalError } from '../context';
import { SENDING_PAUSED } from '../push/gates';
import { operatorOf } from './options';
import type { JobDefinition } from './types';

export const DELIVERABILITY = {
  windowDays: 14,
  stop: { bounceRate: 0.02, complaintRate: 0.003 },
  warning: { bounceRate: 0.01, complaintRate: 0.001 },
} as const;

const percent = (rate: number): string => `${(rate * 100).toFixed(1).replace('.', ',')} %`;

export function deliverabilityVerdict(sent: number, bounces: number, complaints: number): { verdict: 'ok' | 'warning' | 'stop'; reasons: string[] } {
  if (sent === 0) return { verdict: 'ok', reasons: ['aucun envoi sur la période'] };
  const bounceRate = bounces / sent;
  const complaintRate = complaints / sent;
  const reasons = [`rebonds ${percent(bounceRate)}`, `plaintes ${percent(complaintRate)}`];
  if (bounceRate >= DELIVERABILITY.stop.bounceRate || complaintRate >= DELIVERABILITY.stop.complaintRate) return { verdict: 'stop', reasons };
  if (bounceRate >= DELIVERABILITY.warning.bounceRate || complaintRate >= DELIVERABILITY.warning.complaintRate) return { verdict: 'warning', reasons };
  return { verdict: 'ok', reasons };
}

export const deliverabilityJob: JobDefinition = {
  name: 'deliverability',
  summary: 'Calcule rebonds et plaintes sur 14 jours ; à 2 % de rebonds ou 0,3 % de plaintes, suspend tout envoi.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const now = ctx.clock.now();
    const start = addDays(now, -DELIVERABILITY.windowDays);
    const count = (kind: string): number =>
      ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM send_events WHERE kind = ? AND at > ? AND at <= ?', [kind, start.toISOString(), now.toISOString()])?.n ?? 0;
    const sent = count('sent');
    const bounces = count('bounce');
    const complaints = count('complaint');
    const { verdict, reasons } = deliverabilityVerdict(sent, bounces, complaints);
    const windowStart = parisDay(start);
    const windowEnd = parisDay(now);
    ctx.db.run(
      `INSERT INTO deliverability (window_start, window_end, sent, bounces, complaints, bounce_rate, complaint_rate, verdict, reasons, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (window_start, window_end) DO UPDATE SET sent = excluded.sent, bounces = excluded.bounces, complaints = excluded.complaints,
         bounce_rate = excluded.bounce_rate, complaint_rate = excluded.complaint_rate, verdict = excluded.verdict, reasons = excluded.reasons,
         created_at = excluded.created_at`,
      [windowStart, windowEnd, sent, bounces, complaints, sent ? bounces / sent : null, sent ? complaints / sent : null, verdict, reasons.join(', '), now.toISOString()],
    );
    if (verdict === 'stop' && !ctx.db.getMeta(SENDING_PAUSED)) {
      ctx.db.setMeta(SENDING_PAUSED, `${reasons.join(', ')} du ${windowStart} au ${windowEnd}`);
      ctx.journal.count('sending_paused');
    }
    ctx.journal.count(`verdict_${verdict}`);
    return { status: 'ok', summary: `Délivrabilité ${verdict} : ${sent} envoi(s), ${reasons.join(', ')}.` };
  },
};

export const resumeSendingJob: JobDefinition = {
  name: 'resume-sending',
  summary: 'Lève la suspension des envois (--by), si le dernier verdict de délivrabilité n’est plus « stop ».',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const by = operatorOf(ctx);
    const last = ctx.db.get<{ verdict: string }>('SELECT verdict FROM deliverability ORDER BY window_end DESC, id DESC LIMIT 1');
    if (last?.verdict === 'stop') throw new RefusalError('Le dernier verdict de délivrabilité est « stop » : corrigez la cause, puis relancez `deliverability`.');
    ctx.db.run('DELETE FROM meta WHERE key = ?', [SENDING_PAUSED]);
    return { status: 'ok', summary: `Envois de nouveau autorisés par ${by}.` };
  },
};
