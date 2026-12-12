/**
 * Reading the delivery logs: the log of one client, where its delivery stands, and the table of
 * every delivery of the folder (delays, bench, waivers, reports due). Nothing but the logs is read.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { clientFolder } from './guard';
import { lastEntry, readJournal, STEPS } from './journal';
import type { JournalEntry, Step } from './journal';
import { clientPaths, CLIENT_ID } from './paths';
import { addDays, daysBetween, frenchDate, parisDate, textTable } from './text';

const NEXT: Record<Step, string> = {
  questionnaire: 'config',
  config: 'acceptation',
  acceptation: 'build',
  build: 'controle',
  controle: 'recette --local',
  recette: 'deploiement',
  deploiement: 'recette --url https://<hôte>',
  remise: 'bilan (à J+7)',
  bilan: '',
};

function when(entry: JournalEntry): string {
  return `${frenchDate(parisDate(new Date(entry.at)))} ${new Date(entry.at).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })}`;
}

/** `pnpm deliver journal --client <id>` */
export async function runJournal(ctx: Context, clientId: string): Promise<number> {
  const paths = clientFolder(ctx, clientId);
  const entries = readJournal(paths);
  if (entries.length === 0) throw new DeliverError(`Aucun journal pour « ${clientId} » dans ${ctx.clientsDir}.`);
  ctx.io.raw(
    textTable([
      ['date', 'étape', 'résultat', 'résumé'],
      ...entries.map((entry) => [when(entry), entry.step, entry.outcome, `${entry.summary}${entry.derogation ? ` [dérogation : ${entry.derogation.by}, « ${entry.derogation.reason} »]` : ''}`]),
    ]).join('\n'),
  );
  ctx.io.say(`Journal complet (une ligne JSON par commande) : ${paths.journal}`);
  return EXIT.ok;
}

/** `pnpm deliver etat --client <id>` */
export async function runStatus(ctx: Context, clientId: string): Promise<number> {
  const paths = clientFolder(ctx, clientId);
  const entries = readJournal(paths);
  if (entries.length === 0) throw new DeliverError(`Aucune étape faite pour « ${clientId} » : pnpm deliver questionnaire --client ${clientId} --metier <métier>`);
  const rows = STEPS.map((step) => {
    const last = lastEntry(entries, step);
    return [step, last ? last.outcome : '', last ? when(last) : '', last?.derogation ? `dérogation de ${last.derogation.by}` : ''];
  });
  ctx.io.raw(textTable([['étape', 'dernier résultat', 'date', 'dérogation'], ...rows.map((row) => row.map((cell) => cell || '—'))]).join('\n'));
  const done = [...entries].reverse().find((entry) => entry.outcome === 'ok' || entry.outcome === 'derogation');
  const failed = entries[entries.length - 1];
  if (failed && (failed.outcome === 'refus' || failed.outcome === 'echec')) ctx.io.say(`Dernière commande refusée : ${failed.command} (${failed.summary})`);
  if (done && NEXT[done.step]) ctx.io.say(`Prochaine commande : pnpm deliver ${NEXT[done.step]} --client ${clientId}`);
  return EXIT.ok;
}

export interface DeliveryRow {
  clientId: string;
  lastStep: string;
  questionnaire: string | null;
  live: string | null;
  delayDays: number | null;
  maxDeviation: number | null;
  derogations: number;
  reportDue: string | null;
  reportDone: boolean;
}

export function deliveryRows(clientsDir: string): DeliveryRow[] {
  if (!existsSync(clientsDir)) return [];
  return readdirSync(clientsDir)
    .filter((name) => CLIENT_ID.test(name) && statSync(join(clientsDir, name)).isDirectory())
    .sort()
    .map((clientId) => {
      const entries = readJournal(clientPaths(clientsDir, clientId));
      const start = entries.find((entry) => entry.step === 'questionnaire' || entry.step === 'config');
      const live = lastEntry(entries, 'deploiement', ['ok']);
      const bench = lastEntry(entries, 'acceptation', ['ok', 'derogation']);
      const liveDate = live ? parisDate(new Date(live.at)) : null;
      const startDate = start ? parisDate(new Date(start.at)) : null;
      const deviation = bench?.data?.maxDeviation;
      return {
        clientId,
        lastStep: entries.length > 0 ? `${entries[entries.length - 1]?.step} (${entries[entries.length - 1]?.outcome})` : '',
        questionnaire: startDate,
        live: liveDate,
        delayDays: liveDate && startDate ? daysBetween(startDate, liveDate) : null,
        maxDeviation: typeof deviation === 'number' ? deviation : null,
        derogations: entries.filter((entry) => entry.derogation).length,
        reportDue: liveDate ? addDays(liveDate, 7) : null,
        reportDone: lastEntry(entries, 'bilan', ['ok']) !== undefined,
      };
    });
}

/** `pnpm deliver tableau` */
export async function runBoard(ctx: Context): Promise<number> {
  const rows = deliveryRows(ctx.clientsDir);
  if (rows.length === 0) {
    ctx.io.say(`Aucune livraison dans ${ctx.clientsDir}.`);
    return EXIT.ok;
  }
  ctx.io.raw(
    textTable([
      ['client', 'dernière étape', 'début', 'en ligne', 'délai', 'écart max', 'dérogations', 'bilan J+7'],
      ...rows.map((row) => [
        row.clientId,
        row.lastStep,
        row.questionnaire ? frenchDate(row.questionnaire) : '—',
        row.live ? frenchDate(row.live) : '—',
        row.delayDays === null ? '—' : `${row.delayDays} j`,
        row.maxDeviation === null ? '—' : `${(row.maxDeviation * 100).toFixed(1).replace('.', ',')} %`,
        String(row.derogations),
        row.reportDue ? `${row.reportDone ? 'fait' : 'à faire'} (${frenchDate(row.reportDue)})` : '—',
      ]),
    ]).join('\n'),
  );
  return EXIT.ok;
}
