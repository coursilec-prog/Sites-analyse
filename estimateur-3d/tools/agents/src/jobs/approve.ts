/**
 * `approve` and `reject`: the operator's decision on a batch drafted by `copy` (`--id`, `--by`).
 * Approval checks every email again; the emails of a company that opted out meanwhile are cancelled.
 * Nothing is sent here: `push` takes only approved batches.
 */
import { createHash } from 'node:crypto';
import { RefusalError } from '../context';
import type { JobContext } from '../context';
import { contentProblems, leadMessages, recipientProblem } from '../copy/approval';
import { operatorOf } from './options';
import type { JobDefinition } from './types';

function draftCampaign(ctx: JobContext): string {
  const id = ctx.options.id?.trim();
  if (!id) throw new RefusalError('--id attendu : identifiant du lot (voir le tableau de bord ou `status`).');
  const campaign = ctx.db.get<{ status: string }>('SELECT status FROM campaigns WHERE id = ?', [id]);
  if (!campaign) throw new RefusalError(`Lot inconnu : ${id}.`);
  if (campaign.status !== 'draft') throw new RefusalError(`Le lot ${id} n’est plus un brouillon (${campaign.status}).`);
  return id;
}

export function templateHash(ctx: JobContext, id: string): string {
  const rows = ctx.db.all<{ content_hash: string }>('SELECT content_hash FROM messages WHERE campaign_id = ? AND contact_id IS NULL ORDER BY step', [id]);
  return createHash('sha256').update(rows.map((row) => row.content_hash).join('\n')).digest('hex');
}

export const approveJob: JobDefinition = {
  name: 'approve',
  summary: 'Approuve un lot d’emails (--id, --by) après une dernière vérification ; rien n’est envoyé.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const id = draftCampaign(ctx);
    const by = operatorOf(ctx);
    const rows = leadMessages(ctx.db, id, ['draft']);
    if (rows.length === 0) throw new RefusalError(`Le lot ${id} ne contient aucun email à approuver.`);
    const problems = rows.flatMap((row) => contentProblems(ctx.config, row).map((problem) => `email ${row.id} : ${problem}`));
    if (problems.length > 0) throw new RefusalError(`Lot ${id} refusé à l’approbation : ${problems.slice(0, 5).join(' ; ')}.`);
    const now = ctx.clock.now().toISOString();
    ctx.db.transaction(() => {
      for (const row of rows) {
        const problem = recipientProblem(ctx.db, ctx.config, row);
        const status = problem === null ? 'approved' : 'cancelled';
        ctx.db.run('UPDATE messages SET status = ?, approved_by = ?, approved_at = ? WHERE id = ?', [status, problem === null ? by : null, problem === null ? now : null, row.id]);
        ctx.journal.count(problem === null ? 'emails_approved' : 'emails_cancelled');
      }
      ctx.db.run(`UPDATE campaigns SET status = 'approved', approved_by = ?, approved_at = ?, content_hash = ? WHERE id = ?`, [by, now, templateHash(ctx, id), id]);
      ctx.db.run(`UPDATE messages SET status = 'approved', approved_by = ?, approved_at = ? WHERE campaign_id = ? AND contact_id IS NULL`, [by, now, id]);
    });
    return { status: 'ok', summary: `Lot ${id} approuvé par ${by}.` };
  },
};

export const rejectJob: JobDefinition = {
  name: 'reject',
  summary: 'Rejette un lot d’emails (--id) ; ses entreprises pourront figurer dans un prochain lot.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const id = draftCampaign(ctx);
    const by = operatorOf(ctx);
    const now = ctx.clock.now().toISOString();
    ctx.db.transaction(() => {
      const changes = ctx.db.run(`UPDATE messages SET status = 'rejected' WHERE campaign_id = ? AND status = 'draft' AND contact_id IS NOT NULL`, [id]).changes;
      ctx.db.run(`UPDATE messages SET status = 'rejected' WHERE campaign_id = ? AND contact_id IS NULL`, [id]);
      ctx.journal.count('emails_rejected', changes);
      ctx.db.run(`UPDATE campaigns SET status = 'rejected', approved_by = ?, approved_at = ? WHERE id = ?`, [by, now, id]);
    });
    return { status: 'ok', summary: `Lot ${id} rejeté par ${by}.` };
  },
};
