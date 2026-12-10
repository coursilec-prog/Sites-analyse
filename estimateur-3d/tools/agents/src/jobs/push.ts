/**
 * `push` (Smartlead): hands an approved batch to the sending platform. Simulation only in this
 * version: the requests are written under `data/campaigns/<id>/`, nothing is sent. Refused without
 * an explicit approval, when the batch changed since, when sending is paused or deliverability says
 * stop, or when no sending mailbox is ready. The recipients are checked one last time.
 */
import { addDays, parisDay } from '../clock';
import { RefusalError, need } from '../context';
import { contentProblems, leadMessages, recipientProblem } from '../copy/approval';
import type { LeadMessageRow } from '../copy/approval';
import { footer } from '../copy/footer';
import { displayName } from '../copy/labels';
import { renderEmail } from '../copy/render';
import { mailboxVerdicts, sendingBlock } from '../push/gates';
import type { PushLead, SequenceStep } from '../push/smartlead';
import { AdapterNotConnectedError } from '../web/http';
import { templateHash } from './approve';
import { demoUrl } from './demo';
import type { JobDefinition } from './types';

/** Smartlead variables in place of the template's own. */
const SMARTLEAD_VALUES = { entreprise: '{{company_name}}', lienDemo: '{{demo_url}}' };

function fillSmartlead(text: string, lead: PushLead): string {
  return text.split('{{company_name}}').join(lead.companyName).split('{{demo_url}}').join(lead.demoUrl);
}

export const pushJob: JobDefinition = {
  name: 'push',
  summary: 'Confie un lot approuvé (--id) à Smartlead : simulation seulement, les requêtes sont écrites dans data/campaigns/.',
  adapters: ['smartlead'],
  secrets: ['E3D_SMARTLEAD_KEY'],
  readsUntrustedWeb: false,
  async run(ctx) {
    const id = ctx.options.id?.trim();
    if (!id) throw new RefusalError('--id attendu : identifiant d’un lot approuvé.');
    const campaign = ctx.db.get<{ status: string; approved_by: string | null; approved_at: string | null; content_hash: string | null }>(
      'SELECT status, approved_by, approved_at, content_hash FROM campaigns WHERE id = ?',
      [id],
    );
    if (!campaign) throw new RefusalError(`Lot inconnu : ${id}.`);
    if (campaign.status !== 'approved' || !campaign.approved_by || !campaign.approved_at) {
      throw new RefusalError(`Le lot ${id} n’a pas d’approbation explicite (statut ${campaign.status}).`);
    }
    if (templateHash(ctx, id) !== campaign.content_hash) throw new RefusalError(`Le lot ${id} a changé depuis son approbation.`);
    const block = sendingBlock(ctx.db);
    if (block) throw new RefusalError(`Envoi refusé, ${block}.`);
    const verdicts = mailboxVerdicts(ctx.config.agents, ctx.clock.now());
    const mailboxes = verdicts.filter((verdict) => verdict.reasons.length === 0);
    if (mailboxes.length === 0) {
      const why = verdicts.map((verdict) => `${verdict.address} : ${verdict.reasons.join(', ')}`).join(' ; ') || 'aucune boîte configurée';
      throw new RefusalError(`Aucune boîte d’envoi prête (${why}).`);
    }
    for (const verdict of verdicts) if (verdict.reasons.length > 0) ctx.journal.count('mailboxes_not_ready');

    const rows = leadMessages(ctx.db, id, ['approved']);
    const problems = rows.flatMap((row) => contentProblems(ctx.config, row).map((problem) => `email ${row.id} : ${problem}`));
    if (problems.length > 0) throw new RefusalError(`Lot ${id} refusé : ${problems.slice(0, 5).join(' ; ')}.`);

    const byContact = new Map<number, LeadMessageRow[]>();
    for (const row of rows) byContact.set(row.contact_id, [...(byContact.get(row.contact_id) ?? []), row]);
    const kept: { lead: PushLead; rows: LeadMessageRow[] }[] = [];
    for (const contactRows of byContact.values()) {
      const first = contactRows[0] as LeadMessageRow;
      const problem = recipientProblem(ctx.db, ctx.config, first);
      if (problem) {
        ctx.db.run(`UPDATE messages SET status = 'cancelled' WHERE campaign_id = ? AND contact_id = ? AND status = 'approved'`, [id, first.contact_id]);
        ctx.journal.count('leads_cancelled');
        continue;
      }
      kept.push({ lead: { email: first.email, companyName: displayName(first.name), demoUrl: demoUrl(ctx.config.agents.demos.baseUrl, first.token as string) }, rows: contactRows });
    }
    if (kept.length === 0) throw new RefusalError(`Le lot ${id} n’a plus aucun destinataire.`);

    // One sequence for the batch, with Smartlead variables; it must give back every approved email.
    const template = ctx.db.all<{ step: number; delay_days: number; subject: string; body: string }>(
      'SELECT step, delay_days, subject, body FROM messages WHERE campaign_id = ? AND contact_id IS NULL ORDER BY step',
      [id],
    );
    const end = footer(ctx.config.sender, (kept[0] as { rows: LeadMessageRow[] }).rows[0]?.origin_label ?? '');
    const steps: SequenceStep[] = template.map((row) => {
      const { subject, written } = renderEmail(row, SMARTLEAD_VALUES);
      return { step: row.step, delayDays: row.delay_days, subject, body: `${written}\n\n${end}` };
    });
    for (const { lead, rows: leadRows } of kept) {
      for (const row of leadRows) {
        const step = steps.find((candidate) => candidate.step === row.step);
        if (!step || fillSmartlead(step.subject, lead) !== row.subject || fillSmartlead(step.body, lead) !== row.body) {
          throw new RefusalError(`Lot ${id} refusé : la séquence envoyée ne redonnerait pas l’email approuvé n° ${row.id}.`);
        }
      }
    }

    let receipt;
    try {
      receipt = await need(ctx, 'smartlead').push({
        campaignId: id,
        name: id,
        steps,
        leads: kept.map((item) => item.lead),
        mailboxes: mailboxes.map((mailbox) => ({ address: mailbox.address, dailyCap: mailbox.dailyCap })),
      });
    } catch (error) {
      if (error instanceof AdapterNotConnectedError) throw new RefusalError(error.message);
      throw error;
    }

    const now = ctx.clock.now();
    ctx.db.transaction(() => {
      for (const { rows: leadRows } of kept) {
        let day = now;
        for (const row of leadRows) {
          day = addDays(day, row.step === 1 ? 0 : row.delay_days);
          ctx.db.run(`UPDATE messages SET status = 'scheduled', scheduled_for = ?, smartlead_id = ? WHERE id = ?`, [parisDay(day), receipt.externalCampaignId, row.id]);
        }
        ctx.db.run(`UPDATE companies SET status = 'contacted', last_contact_at = ? WHERE id = ?`, [now.toISOString(), (leadRows[0] as LeadMessageRow).company_id]);
      }
      ctx.db.run(`UPDATE campaigns SET status = 'pushed' WHERE id = ?`, [id]);
    });
    ctx.journal.count('leads_pushed', kept.length);
    ctx.journal.count('requests_simulated', receipt.requests);
    return { status: 'ok', summary: `Lot ${id} : ${kept.length} entreprise(s) confiée(s) à Smartlead (${ctx.mode === 'simulation' ? 'simulation, rien n’est envoyé' : 'réel'}).` };
  },
};
