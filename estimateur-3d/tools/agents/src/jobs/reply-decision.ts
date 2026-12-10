import { RefusalError } from '../context';
import type { JobContext } from '../context';
import { ReplyDecisionError, decideReply } from '../replies/decision';
import { operatorOf } from './options';
import type { JobDefinition } from './types';

function decide(ctx: JobContext, decision: 'approve' | 'reject'): string {
  const id = Number(ctx.options.id);
  if (!Number.isInteger(id) || id < 1) throw new RefusalError('--id attendu : numéro de la réponse.');
  const by = operatorOf(ctx);
  try {
    decideReply(ctx.db, ctx.clock, id, decision, by);
  } catch (error) {
    if (error instanceof ReplyDecisionError) throw new RefusalError(error.message);
    throw error;
  }
  ctx.journal.count(decision === 'approve' ? 'approved' : 'rejected');
  return `Réponse ${id} ${decision === 'approve' ? 'approuvée' : 'rejetée'} par ${by}.`;
}

export const approveReplyJob: JobDefinition = {
  name: 'approve-reply',
  summary: 'Approuve le brouillon de réponse n° --id (envoi depuis la boîte d’envoi, non automatisé).',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    return { status: 'ok', summary: decide(ctx, 'approve') };
  },
};

export const rejectReplyJob: JobDefinition = {
  name: 'reject-reply',
  summary: 'Rejette le brouillon de réponse n° --id.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    return { status: 'ok', summary: decide(ctx, 'reject') };
  },
};
