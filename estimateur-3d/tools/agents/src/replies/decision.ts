/**
 * The operator's decision on a draft answer (CLI and dashboard). Approving does not send: the
 * Smartlead reply call is not connected in this version, the operator sends from the mailbox.
 */
import type { Clock } from '../clock';
import type { Database } from '../db';
import { replyDraftIssues } from '../copy/validate';

export class ReplyDecisionError extends Error {
  override name = 'ReplyDecisionError';
}

export function decideReply(db: Database, clock: Clock, id: number, decision: 'approve' | 'reject', by: string): void {
  const reply = db.get<{ status: string; draft: string | null }>('SELECT status, draft FROM replies WHERE id = ?', [id]);
  if (!reply) throw new ReplyDecisionError(`Réponse inconnue : ${id}.`);
  if (reply.status !== 'pending-approval') throw new ReplyDecisionError(`La réponse ${id} n’attend pas de décision (${reply.status}).`);
  if (decision === 'approve') {
    if (reply.draft === null) throw new ReplyDecisionError(`La réponse ${id} n’a pas de brouillon : répondez vous-même depuis la boîte d’envoi.`);
    const issues = replyDraftIssues(reply.draft);
    if (issues.length > 0) throw new ReplyDecisionError(`Brouillon refusé : ${issues.join(' ; ')}.`);
  }
  db.run('UPDATE replies SET status = ?, approved_by = ?, approved_at = ? WHERE id = ?', [decision === 'approve' ? 'approved' : 'rejected', by, clock.now().toISOString(), id]);
}
