/**
 * Conditions to send at all: no kill switch, last deliverability verdict not « stop », and sending
 * mailboxes that are neither the main domain nor the sales site's, authenticated (SPF, DKIM, DMARC
 * at least p=none) and warmed up long enough.
 */
import { parisDay } from '../clock';
import type { Mailbox } from '../config';
import type { AgentsConfig } from '../config';
import type { Database } from '../db';
import { hostMatches, normalizeDomain } from '../guards/normalize';

export const SENDING_PAUSED = 'sending_paused';

export interface MailboxVerdict {
  address: string;
  dailyCap: number;
  reasons: string[];
}

function daysBetween(from: string, to: string): number {
  return Math.floor((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function mailboxVerdict(mailbox: Mailbox, sending: AgentsConfig['sending'], today: string): MailboxVerdict {
  const reasons: string[] = [];
  const domain = normalizeDomain(mailbox.address.split('@')[1] ?? '');
  if (domain === null || domain !== normalizeDomain(mailbox.domain)) reasons.push('adresse hors de son domaine déclaré');
  if (domain !== null && sending.protectedDomains.some((protectedDomain) => hostMatches(domain, protectedDomain) || hostMatches(protectedDomain, domain))) {
    reasons.push('domaine protégé (domaine principal ou site de vente)');
  }
  if (!mailbox.spf) reasons.push('SPF absent');
  if (!mailbox.dkim) reasons.push('DKIM absent');
  if (mailbox.dmarc === 'absent') reasons.push('DMARC absent');
  if (mailbox.warmupStartedAt === null) reasons.push('chauffe non commencée');
  else if (daysBetween(mailbox.warmupStartedAt, today) < sending.minWarmupDays) {
    reasons.push(`chauffe de ${daysBetween(mailbox.warmupStartedAt, today)} jours (${sending.minWarmupDays} au moins)`);
  }
  if (mailbox.dailyCap > sending.cruiseDailyPerMailbox) reasons.push(`plafond quotidien au-dessus de ${sending.cruiseDailyPerMailbox}`);
  return { address: mailbox.address, dailyCap: mailbox.dailyCap, reasons };
}

export function mailboxVerdicts(config: AgentsConfig, now: Date): MailboxVerdict[] {
  const today = parisDay(now);
  return config.sending.mailboxes.map((mailbox) => mailboxVerdict(mailbox, config.sending, today));
}

/** Why nothing may be sent right now, or null. */
export function sendingBlock(db: Database): string | null {
  const paused = db.getMeta(SENDING_PAUSED);
  if (paused) return `envois suspendus : ${paused}`;
  const last = db.get<{ verdict: string; reasons: string }>('SELECT verdict, reasons FROM deliverability ORDER BY window_end DESC, id DESC LIMIT 1');
  if (last?.verdict === 'stop') return `délivrabilité : ${last.reasons}`;
  return null;
}
