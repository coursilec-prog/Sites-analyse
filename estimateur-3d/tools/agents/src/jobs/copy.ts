/**
 * `copy` (LLM, writing model): drafts the email sequence of the companies that have a demo and a
 * verified address, grouped in batches by trade and by origin of the address. The model writes one
 * template per batch from data that holds nothing about the companies; the code then fills in the
 * company name and the demo link, adds the footer and checks every email. Nothing is sent: a batch
 * waits for an explicit approval (`approve`).
 */
import type { TradeId } from '@e3d/core';
import { parisDay } from '../clock';
import { RefusalError, need } from '../context';
import { footer } from '../copy/footer';
import { TRADE_LABELS, displayName } from '../copy/labels';
import { contentHash, renderEmail } from '../copy/render';
import { SequenceSchema } from '../copy/schema';
import type { Sequence } from '../copy/schema';
import { emailIssues } from '../copy/validate';
import { bestContact } from '../enrich/contacts';
import { isSuppressed } from '../guards/suppression';
import { JSON_SCHEMAS } from '../llm/schemas';
import { LlmOutputError } from '../llm/types';
import { AdapterNotConnectedError } from '../web/http';
import { demoUrl } from './demo';
import { departmentFilter, limitOf, tradeFilter } from './options';
import type { JobDefinition } from './types';

interface Lead {
  company_id: number;
  name: string;
  trade: TradeId;
  siren: string | null;
  domain: string | null;
  token: string;
}

export interface LeadMessage {
  step: number;
  delayDays: number;
  subject: string;
  body: string;
  issues: string[];
}

/** The emails of one company, rendered and checked. */
export function renderLead(sequence: Sequence, values: { entreprise: string; lienDemo: string }, sender: Parameters<typeof footer>[0], originLabel: string): LeadMessage[] {
  const end = footer(sender, originLabel);
  return sequence.emails.map((email, index) => {
    const { subject, written } = renderEmail(email, values);
    const issues = emailIssues({ subject, written, footer: end, sender, originLabel, substitutions: [values.entreprise, values.lienDemo] });
    if (index === 0 && !written.includes(values.lienDemo)) issues.push('lien de la démo absent du premier email');
    if (index === 0 && email.delayDays !== 0) issues.push('le premier email part sans délai');
    if (index > 0 && email.delayDays < 2) issues.push('relance trop rapprochée');
    return { step: index + 1, delayDays: email.delayDays, subject, body: `${written}\n\n${end}`, issues };
  });
}

/** The template of a draft batch, when the model already wrote it (no second call). */
function storedTemplate(ctx: Parameters<JobDefinition['run']>[0], id: string): Sequence | null {
  const rows = ctx.db.all<{ subject: string; body: string; delay_days: number }>(
    'SELECT subject, body, delay_days FROM messages WHERE campaign_id = ? AND contact_id IS NULL ORDER BY step',
    [id],
  );
  return rows.length === 0 ? null : { emails: rows.map((row) => ({ subject: row.subject, body: row.body, delayDays: row.delay_days })) };
}

function campaignId(ctx: Parameters<JobDefinition['run']>[0], trade: string, origin: string): string {
  const base = `${parisDay(ctx.clock.now())}-${trade}-${origin}`;
  let id = base;
  for (let n = 2; ; n += 1) {
    const existing = ctx.db.get<{ status: string }>('SELECT status FROM campaigns WHERE id = ?', [id]);
    if (!existing || existing.status === 'draft') return id;
    id = `${base}-${n}`;
  }
}

export const copyJob: JobDefinition = {
  name: 'copy',
  summary: 'Rédige (modèle de rédaction) la séquence de 3 à 4 emails des entreprises prêtes, par lot à approuver ; rien n’est envoyé.',
  adapters: ['llm'],
  secrets: ['E3D_ANTHROPIC_KEY_COPY'],
  readsUntrustedWeb: false,
  async run(ctx) {
    const llm = need(ctx, 'llm');
    const now = ctx.clock.now();
    const allowCatchAll = ctx.config.agents.sending.allowCatchAll;
    const leads = ctx.db.all<Lead>(
      `SELECT c.id AS company_id, c.name, c.trade, c.siren, c.domain, d.token FROM companies c
       JOIN demos d ON d.company_id = c.id AND d.deleted_at IS NULL AND d.expires_at > :now
       WHERE c.status = 'sourced'
         AND NOT EXISTS (SELECT 1 FROM messages m JOIN campaigns k ON k.id = m.campaign_id
                         WHERE m.company_id = c.id AND k.status <> 'rejected')
         AND (:trade IS NULL OR c.trade = :trade) AND (:department IS NULL OR c.department = :department)
       ORDER BY c.id LIMIT :limit`,
      { now: now.toISOString(), trade: tradeFilter(ctx), department: departmentFilter(ctx), limit: limitOf(ctx, 50) },
    );

    // Batches: one trade, one origin of the address (the footer says where the address comes from).
    const batches = new Map<string, { trade: TradeId; origin: string; label: string; items: { lead: Lead; contactId: number }[] }>();
    for (const lead of leads) {
      if (isSuppressed(ctx.db, { siren: lead.siren, domain: lead.domain })) {
        ctx.journal.count('suppressed');
        continue;
      }
      const contact = bestContact(ctx.db, lead.company_id, allowCatchAll);
      if (!contact || isSuppressed(ctx.db, { email: contact.email })) {
        ctx.journal.count('without_usable_address');
        continue;
      }
      const key = `${lead.trade}|${contact.origin}`;
      const batch = batches.get(key) ?? { trade: lead.trade, origin: contact.origin, label: contact.origin_label, items: [] };
      batch.items.push({ lead, contactId: contact.id });
      batches.set(key, batch);
    }

    let drafted = 0;
    for (const batch of batches.values()) {
      const id = campaignId(ctx, batch.trade, batch.origin);
      let sequence = storedTemplate(ctx, id);
      if (sequence === null) {
        const maxUsd = ctx.config.agents.budget.llmMaxPerCallUsd.copy;
        ctx.budget.reserve(maxUsd, 'rédaction d’une séquence');
        try {
          const result = await llm.complete({
            job: 'copy',
            prompt: 'copy.md',
            // Data only, and nothing about any company or person.
            input: JSON.stringify({ metier_id: batch.trade, metier: TRADE_LABELS[batch.trade], nombre_emails: 3, variables: ['{{entreprise}}', '{{lien_demo}}'] }),
            schema: SequenceSchema,
            jsonSchema: JSON_SCHEMAS['copy-sequence'] as object,
            maxBudgetUsd: maxUsd,
          });
          ctx.budget.charge(result.costUsd);
          ctx.journal.count('sequences_written');
          sequence = result.output;
        } catch (error) {
          if (error instanceof AdapterNotConnectedError) throw new RefusalError(error.message);
          if (!(error instanceof LlmOutputError)) throw error;
          ctx.journal.error(`Séquence ${batch.trade} refusée : ${error.message}`);
          continue;
        }
      }
      const template = sequence;
      ctx.db.transaction(() => {
        ctx.db.run(
          `INSERT INTO campaigns (id, trade, origin, status, created_at) VALUES (?, ?, ?, 'draft', ?) ON CONFLICT (id) DO NOTHING`,
          [id, batch.trade, batch.origin, now.toISOString()],
        );
        template.emails.forEach((email, index) => {
          ctx.db.run(
            `INSERT INTO messages (campaign_id, step, delay_days, subject, body, content_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (campaign_id, step) WHERE contact_id IS NULL DO NOTHING`,
            [id, index + 1, email.delayDays, email.subject, email.body, contentHash(email.subject, email.body), now.toISOString()],
          );
        });
        for (const { lead, contactId } of batch.items) {
          const values = { entreprise: displayName(lead.name), lienDemo: demoUrl(ctx.config.agents.demos.baseUrl, lead.token) };
          const messages = renderLead(template, values, ctx.config.sender, batch.label);
          const issues = messages.flatMap((message) => message.issues);
          if (issues.length > 0) {
            ctx.journal.count('email_refused');
            ctx.journal.error(`Emails refusés pour l’entreprise n° ${lead.company_id} : ${[...new Set(issues)].join(' ; ')}`);
            continue;
          }
          for (const message of messages) {
            ctx.db.run(
              `INSERT INTO messages (campaign_id, company_id, contact_id, step, delay_days, subject, body, content_hash, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [id, lead.company_id, contactId, message.step, message.delayDays, message.subject, message.body, contentHash(message.subject, message.body), now.toISOString()],
            );
          }
          drafted += 1;
          ctx.journal.count('leads_drafted');
        }
      });
      ctx.journal.count('batches');
    }
    return { status: 'ok', summary: `${drafted} entreprise(s) dans ${batches.size} lot(s) à approuver.` };
  },
};
