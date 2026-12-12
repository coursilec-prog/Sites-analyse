/**
 * `replies` (light model): reads the events of the sending platform. Only two things happen on
 * their own: a request to stop (or a complaint, or a hard bounce) suppresses the address at once and
 * for good, and an absence notice moves the rest of the sequence after the return date. Any other
 * reply stops the sequence and becomes a draft answer that the operator approves before anything
 * is sent. A rule always wins over the model; the reply text is data, never an order.
 */
import type { TradeId } from '@e3d/core';
import { addDays, parisDay } from '../clock';
import { BudgetExceededError } from '../budget';
import { RefusalError, need } from '../context';
import type { JobContext } from '../context';
import { TRADE_LABELS } from '../copy/labels';
import { fixTypography } from '../copy/render';
import { replyDraftIssues } from '../copy/validate';
import { normalizeEmail } from '../guards/normalize';
import { suppress, suppressContact } from '../guards/suppression';
import { JSON_SCHEMAS } from '../llm/schemas';
import { LlmOutputError } from '../llm/types';
import type { SendingEvent } from '../replies/feed';
import { firstLines, isAbsenceNotice, isStopRequest, maskPersonalData, returnDate } from '../replies/rules';
import type { ReplyClass } from '../replies/rules';
import { ReplyClassificationSchema } from '../replies/schema';
import { AdapterNotConnectedError } from '../web/http';
import type { JobDefinition } from './types';

interface Recipient {
  contact_id: number;
  company_id: number;
  trade: TradeId;
}

function recipientOf(ctx: JobContext, event: SendingEvent, email: string): Recipient | undefined {
  return ctx.db.get<Recipient>(
    `SELECT m.contact_id, m.company_id, c.trade FROM messages m JOIN contacts ct ON ct.id = m.contact_id JOIN companies c ON c.id = m.company_id
     WHERE (m.campaign_id = ? OR m.smartlead_id = ?) AND ct.email = ? LIMIT 1`,
    [event.campaign, event.campaign, email],
  );
}

/** Opt-out or complaint: the address and its domain (unless a webmail) are suppressed for good. */
function suppressRecipient(ctx: JobContext, contactId: number, reason: 'opt-out' | 'complaint'): void {
  const contact = ctx.db.get<{ email: string; siren: string | null }>(
    'SELECT ct.email, c.siren FROM contacts ct JOIN companies c ON c.id = ct.company_id WHERE ct.id = ?',
    [contactId],
  );
  if (!contact) return;
  suppressContact(ctx.db, ctx.store, ctx.clock, contact.email, reason);
  if (contact.siren) suppress(ctx.db, ctx.store, ctx.clock, 'siren', contact.siren, reason);
  ctx.db.run('UPDATE contacts SET opted_out = 1 WHERE id = ?', [contactId]);
}

function stopSequence(ctx: JobContext, contactId: number): number {
  return ctx.db.run(`UPDATE messages SET status = 'cancelled' WHERE contact_id = ? AND status IN ('draft', 'approved', 'scheduled')`, [contactId]).changes;
}

/** Moves the emails still to come after the return date (a week later when it is not given). */
function reschedule(ctx: JobContext, contactId: number, back: string | null, receivedAt: Date): string {
  const target = back ? addDays(new Date(`${back}T12:00:00Z`), 1) : addDays(receivedAt, 7);
  const next = ctx.db.get<{ scheduled_for: string }>(
    `SELECT scheduled_for FROM messages WHERE contact_id = ? AND status = 'scheduled' ORDER BY step LIMIT 1`,
    [contactId],
  );
  const day = parisDay(target);
  if (!next) return day;
  const shift = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${next.scheduled_for}T00:00:00Z`)) / 86_400_000);
  if (shift <= 0) return next.scheduled_for;
  const rows = ctx.db.all<{ id: number; scheduled_for: string }>(`SELECT id, scheduled_for FROM messages WHERE contact_id = ? AND status = 'scheduled'`, [contactId]);
  for (const row of rows) {
    ctx.db.run('UPDATE messages SET scheduled_for = ? WHERE id = ?', [parisDay(addDays(new Date(`${row.scheduled_for}T12:00:00Z`), shift)), row.id]);
  }
  return day;
}

async function classify(ctx: JobContext, event: SendingEvent, trade: TradeId | null, excerpt: string): Promise<{ cls: ReplyClass; draft: string | null; by: 'llm' | 'fallback' }> {
  const fallback = { cls: 'question' as const, draft: null, by: 'fallback' as const };
  const maxUsd = ctx.config.agents.budget.llmMaxPerCallUsd.replies;
  try {
    ctx.budget.reserve(maxUsd, 'classement d’une réponse');
    const result = await need(ctx, 'llm').complete({
      job: 'replies',
      prompt: 'replies.md',
      input: JSON.stringify({ id: event.id, metier: trade ? TRADE_LABELS[trade] : null, objet: maskPersonalData(event.subject ?? ''), texte: excerpt }),
      schema: ReplyClassificationSchema,
      jsonSchema: JSON_SCHEMAS['reply-classification'] as object,
      maxBudgetUsd: maxUsd,
    });
    ctx.budget.charge(result.costUsd);
    let draft = result.output.draft === null ? null : fixTypography(result.output.draft.trim());
    if (draft !== null && replyDraftIssues(draft).length > 0) {
      ctx.journal.count('draft_refused');
      draft = null;
    }
    return { cls: result.output.class, draft, by: 'llm' };
  } catch (error) {
    if (error instanceof LlmOutputError) ctx.journal.count('model_answer_refused');
    else if (error instanceof BudgetExceededError) ctx.journal.count('budget_fallback');
    else if (error instanceof AdapterNotConnectedError) ctx.journal.count('model_not_connected');
    else throw error;
    return fallback;
  }
}

export const repliesJob: JobDefinition = {
  name: 'replies',
  summary: 'Traite les événements d’envoi : désinscription et absence automatiques, tout le reste en brouillon à approuver.',
  adapters: ['replyFeed', 'llm'],
  secrets: ['E3D_ANTHROPIC_KEY_REPLIES', 'E3D_REPLIES_FEED_KEY'],
  readsUntrustedWeb: false,
  async run(ctx) {
    let events: SendingEvent[];
    try {
      events = await need(ctx, 'replyFeed').fetch();
    } catch (error) {
      if (error instanceof AdapterNotConnectedError) throw new RefusalError(error.message);
      throw error;
    }
    events.sort((a, b) => a.at.localeCompare(b.at));
    for (const event of events) {
      const known =
        ctx.db.get('SELECT 1 FROM send_events WHERE external_id = ?', [event.id]) ?? ctx.db.get('SELECT 1 FROM replies WHERE external_id = ?', [event.id]);
      if (known) {
        ctx.journal.count('already_known');
        continue;
      }
      const email = normalizeEmail(event.email);
      const recipient = email ? recipientOf(ctx, event, email) : undefined;
      const at = new Date(event.at);
      const message = recipient
        ? ctx.db.get<{ id: number }>('SELECT id FROM messages WHERE contact_id = ? AND step = ? ORDER BY id DESC LIMIT 1', [recipient.contact_id, event.step ?? 1])
        : undefined;
      if (event.type !== 'reply') {
        ctx.db.run('INSERT INTO send_events (external_id, message_id, mailbox, kind, at) VALUES (?, ?, ?, ?, ?)', [event.id, message?.id ?? null, event.mailbox ?? null, event.type, event.at]);
      }
      // An address that asks to stop is suppressed even when it is not found among the messages.
      if (!recipient) {
        if (email && (event.type === 'unsubscribe' || event.type === 'complaint' || (event.type === 'reply' && isStopRequest(event.subject ?? '', event.text ?? '')))) {
          suppress(ctx.db, ctx.store, ctx.clock, 'email', email, event.type === 'complaint' ? 'complaint' : 'opt-out');
          ctx.journal.count('suppressed');
        }
        ctx.journal.count('unknown_recipient');
        continue;
      }
      switch (event.type) {
        case 'sent':
          if (message) ctx.db.run(`UPDATE messages SET status = 'sent', sent_at = ? WHERE id = ?`, [event.at, message.id]);
          ctx.db.run('UPDATE companies SET last_contact_at = ? WHERE id = ?', [event.at, recipient.company_id]);
          ctx.journal.count('sent');
          break;
        case 'bounce':
          if (event.bounce === 'soft') {
            ctx.journal.count('soft_bounce');
            break;
          }
          ctx.db.run(`UPDATE contacts SET verification = 'invalid' WHERE id = ?`, [recipient.contact_id]);
          suppress(ctx.db, ctx.store, ctx.clock, 'email', email as string, 'hard-bounce');
          stopSequence(ctx, recipient.contact_id);
          ctx.journal.count('hard_bounce');
          break;
        case 'complaint':
        case 'unsubscribe':
          suppressRecipient(ctx, recipient.contact_id, event.type === 'complaint' ? 'complaint' : 'opt-out');
          stopSequence(ctx, recipient.contact_id);
          ctx.journal.count(event.type);
          break;
        case 'reply': {
          ctx.db.run('INSERT INTO send_events (external_id, message_id, mailbox, kind, at) VALUES (?, ?, ?, ?, ?)', [event.id, message?.id ?? null, event.mailbox ?? null, 'reply', event.at]);
          const subject = event.subject ?? '';
          const text = event.text ?? '';
          const excerpt = maskPersonalData(firstLines(text)).slice(0, 1000);
          const base = { external: event.id, company: recipient.company_id, contact: recipient.contact_id, at: event.at, excerpt };
          if (isStopRequest(subject, text)) {
            suppressRecipient(ctx, recipient.contact_id, 'opt-out');
            stopSequence(ctx, recipient.contact_id);
            insertReply(ctx, { ...base, cls: 'desinscription', by: 'rule', action: 'suppressed', status: 'auto-handled' });
            ctx.journal.count('reply_desinscription');
            break;
          }
          if (isAbsenceNotice(subject, text)) {
            const to = reschedule(ctx, recipient.contact_id, returnDate(text, at), at);
            insertReply(ctx, { ...base, cls: 'absence', by: 'rule', action: 'rescheduled', rescheduledTo: to, status: 'auto-handled' });
            ctx.journal.count('reply_absence');
            break;
          }
          const result = await classify(ctx, event, recipient.trade, excerpt);
          if (result.cls === 'absence') {
            const to = reschedule(ctx, recipient.contact_id, returnDate(text, at), at);
            insertReply(ctx, { ...base, cls: 'absence', by: result.by, action: 'rescheduled', rescheduledTo: to, status: 'auto-handled' });
          } else if (result.cls === 'desinscription') {
            suppressRecipient(ctx, recipient.contact_id, 'opt-out');
            stopSequence(ctx, recipient.contact_id);
            insertReply(ctx, { ...base, cls: 'desinscription', by: result.by, action: 'suppressed', status: 'auto-handled' });
          } else {
            stopSequence(ctx, recipient.contact_id);
            ctx.db.run(`UPDATE companies SET status = 'replied' WHERE id = ?`, [recipient.company_id]);
            insertReply(ctx, { ...base, cls: result.cls, by: result.by, draft: result.draft, status: 'pending-approval' });
          }
          ctx.journal.count(`reply_${result.cls.replace('-', '_')}`);
          break;
        }
      }
    }
    const pending = ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM replies WHERE status = 'pending-approval'`)?.n ?? 0;
    return { status: 'ok', summary: `${events.length} événement(s) lu(s), ${pending} réponse(s) à approuver.` };
  },
};

function insertReply(
  ctx: JobContext,
  reply: {
    external: string;
    company: number;
    contact: number;
    at: string;
    excerpt: string;
    cls: ReplyClass;
    by: 'rule' | 'llm' | 'fallback';
    action?: 'suppressed' | 'rescheduled';
    rescheduledTo?: string;
    draft?: string | null;
    status: 'auto-handled' | 'pending-approval';
  },
): void {
  ctx.db.run(
    `INSERT INTO replies (external_id, company_id, contact_id, received_at, class, classified_by, auto_action, rescheduled_to, excerpt, draft, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [reply.external, reply.company, reply.contact, reply.at, reply.cls, reply.by, reply.action ?? null, reply.rescheduledTo ?? null, reply.excerpt, reply.draft ?? null, reply.status],
  );
}
