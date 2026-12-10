import { draftBatches, pendingReplies } from '../dashboard/data';
import { suppressionCount } from '../guards/suppression';
import { SENDING_PAUSED } from '../push/gates';
import type { JobDefinition } from './types';

/** Prints the state of the pipeline: prospects by status, queues, spending of the month. */
export const statusJob: JobDefinition = {
  name: 'status',
  summary: 'Affiche l’état du pipeline : prospects par statut, files d’approbation, dépense du mois.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const byStatus = ctx.db.all<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM companies GROUP BY status ORDER BY status');
    const contacts = ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM contacts')?.n ?? 0;
    ctx.log(`Mode : ${ctx.mode} · données : ${ctx.store.root}`);
    ctx.log(`Prospects : ${byStatus.map((row) => `${row.status} ${row.n}`).join(', ') || 'aucun'}`);
    ctx.log(`Adresses : ${contacts} · liste de suppression : ${suppressionCount(ctx.db)} entrée(s)`);
    const batches = draftBatches(ctx.db);
    ctx.log(`Lots à approuver : ${batches.map((batch) => `${batch.id} (${batch.leads.length})`).join(', ') || 'aucun'}`);
    ctx.log(`Réponses en attente de décision : ${pendingReplies(ctx.db).length}`);
    const spent = ctx.budget.spentThisMonth();
    ctx.log(`Dépense du mois : ${spent.toFixed(4)} USD sur un plafond de ${ctx.budget.monthlyCapUsd.toFixed(2)} USD`);
    const paused = ctx.db.getMeta(SENDING_PAUSED);
    if (paused) ctx.log(`Envois arrêtés : ${paused}`);
    return { status: 'ok', summary: 'État affiché.' };
  },
};
