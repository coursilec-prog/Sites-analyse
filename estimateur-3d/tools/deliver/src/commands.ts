/**
 * Command names of the command line and the step that runs each one.
 */
import { runAcceptanceStep } from './acceptance-step';
import { runBuild } from './build-step';
import { runConfig, runQuestionnaire } from './config-step';
import { runControl } from './control-step';
import { realGateway, runDeploy } from './deploy-step';
import { runHandover } from './handover-step';
import { wranglerBin } from './local';
import { runRecette } from './recette-step';
import { runReport } from './report-step';
import { runBoard, runJournal, runStatus } from './status-step';
import { DeliverError } from './context';
import type { CliValues, Command } from './options';
import { commandLine } from './options';

/** Value of a required option, or a stop that names it. */
export function required(values: CliValues, name: 'client' | 'metier' | 'url', hint: string): string {
  const value = values[name];
  if (typeof value !== 'string' || value.trim() === '') throw new DeliverError(`Option manquante : --${name} ${hint}`);
  return value.trim();
}

const client = (values: CliValues): string => required(values, 'client', '<identifiant du client>');

export const COMMANDS: Record<string, Command> = {
  questionnaire: (ctx, values) =>
    runQuestionnaire(ctx, {
      clientId: client(values),
      trade: required(values, 'metier', '<métier> (nom d’un fichier de configs/templates/, par exemple pergola)'),
      force: values.force === true,
      command: commandLine('questionnaire', values),
    }),
  config: (ctx, values) => runConfig(ctx, { clientId: client(values), ...(values.questionnaire ? { questionnaire: values.questionnaire } : {}) }),
  acceptation: (ctx, values) =>
    runAcceptanceStep(ctx, {
      clientId: client(values),
      ...(values.derogation !== undefined ? { derogation: values.derogation } : {}),
      ...(values.par !== undefined ? { by: values.par } : {}),
      command: commandLine('acceptation', values),
    }),
  build: (ctx, values) => runBuild(ctx, { clientId: client(values), command: commandLine('build', values) }),
  controle: (ctx, values) => runControl(ctx, { clientId: client(values), command: commandLine('controle', values) }),
  deploiement: (ctx, values) =>
    runDeploy(
      ctx,
      {
        clientId: client(values),
        ...(values.projet !== undefined ? { project: values.projet } : {}),
        real: values.reel === true,
        command: commandLine('deploiement', values),
      },
      { createGateway: (env) => realGateway(env, wranglerBin()) },
    ),
  remise: (ctx, values) =>
    runHandover(ctx, {
      clientId: client(values),
      ...(values.date !== undefined ? { date: values.date } : {}),
      ...(values['retrait-acces'] !== undefined ? { accessRemoval: values['retrait-acces'] } : {}),
      ...(values['contact-editeur'] !== undefined ? { editorContact: values['contact-editeur'] } : {}),
      ...(values.projet !== undefined ? { project: values.projet } : {}),
      command: commandLine('remise', values),
    }),
  recette: (ctx, values) =>
    runRecette(ctx, {
      clientId: client(values),
      local: values.local === true,
      ...(values.url !== undefined ? { url: values.url } : {}),
      sendTest: values['envoi-test'] === true,
      command: commandLine('recette', values),
    }),
  bilan: (ctx, values) =>
    runReport(ctx, {
      clientId: client(values),
      ...(values.statistiques !== undefined ? { statistics: values.statistiques } : {}),
      ...(values.demandes !== undefined ? { leads: values.demandes } : {}),
      ...(values.performance !== undefined ? { performance: values.performance } : {}),
      ...(values.date !== undefined ? { date: values.date } : {}),
      command: commandLine('bilan', values),
    }),
  journal: (ctx, values) => runJournal(ctx, client(values)),
  etat: (ctx, values) => runStatus(ctx, client(values)),
  tableau: (ctx) => runBoard(ctx),
};
