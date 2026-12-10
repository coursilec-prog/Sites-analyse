/**
 * The delivery folder of one client, loaded and checked once for every step after the config.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { validateClientConfig, validateTemplate } from '@e3d/core';
import type { ClientConfig, TradeTemplate } from '@e3d/core';
import { fictitiousMarks } from './config-step';
import type { DeliverySettings } from './config-step';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { readJsonFile, sha256File } from './files';
import { appendJournal, readJournal } from './journal';
import type { JournalEntry, Outcome, Step } from './journal';
import type { ClientPaths } from './paths';
import { clientPaths, CLIENT_ID } from './paths';
import { parisDate } from './text';

export interface LoadedClient {
  paths: ClientPaths;
  config: ClientConfig;
  template: TradeTemplate;
  settings: DeliverySettings;
  /** Digest of `config.json` as written on disk. */
  configSha: string;
  /** Digest of `acceptance/quotes.json`, or null when there is none. */
  quotesSha: string | null;
  journal: JournalEntry[];
  /** Why this client is made up (empty for a real client). */
  fictitious: string[];
  today: string;
}

export function clientFolder(ctx: Context, clientId: string): ClientPaths {
  if (!CLIENT_ID.test(clientId)) throw new DeliverError(`Identifiant de client invalide : « ${clientId} » (minuscules, chiffres et tirets).`);
  return clientPaths(ctx.clientsDir, clientId);
}

export function loadClient(ctx: Context, clientId: string): LoadedClient {
  const paths = clientFolder(ctx, clientId);
  if (!existsSync(paths.config)) {
    throw new DeliverError(`Pas de config pour « ${clientId} » dans ${ctx.clientsDir} : lancez d'abord pnpm deliver config --client ${clientId}.`);
  }
  const config = readJsonFile(paths.config, 'Config du client') as ClientConfig;
  const trade = typeof config === 'object' && config !== null ? config.trade : undefined;
  if (typeof trade !== 'string' || !/^[a-z][a-z-]+$/.test(trade)) throw new DeliverError(`Config du client : métier absent ou invalide (${paths.config}).`);
  const templatePath = join(paths.templatesDir, `${trade}.json`);
  const checkedTemplate = validateTemplate(readJsonFile(templatePath, `Template « ${trade} » du dossier client`));
  if (!checkedTemplate.ok) {
    throw new DeliverError(`Template « ${trade} » du dossier client invalide`, EXIT.input, checkedTemplate.issues.map((issue) => `${issue.path} : ${issue.message}`));
  }
  const template = checkedTemplate.value;
  const today = parisDate(ctx.now());
  const checked = validateClientConfig(config, { template, today });
  if (!checked.ok) {
    throw new DeliverError(
      `Config de « ${clientId} » invalide : relancez pnpm deliver config --client ${clientId}.`,
      EXIT.input,
      checked.issues.filter((issue) => issue.severity === 'error').map((issue) => `${issue.path} : ${issue.message}`),
    );
  }
  const settings = readJsonFile(paths.settings, 'Réglages de livraison (livraison.json)') as DeliverySettings;
  if (settings.format !== 'e3d-livraison/1' || settings.clientId !== clientId || typeof settings.leadFrom !== 'string') {
    throw new DeliverError(`Réglages de livraison invalides (${paths.settings}) : relancez pnpm deliver config --client ${clientId}.`);
  }
  return {
    paths,
    config: checked.value,
    template,
    settings,
    configSha: sha256File(paths.config),
    quotesSha: existsSync(paths.quotes) ? sha256File(paths.quotes) : null,
    journal: readJournal(paths),
    fictitious: fictitiousMarks(checked.value, settings),
    today,
  };
}

/** Writes one line of the delivery log, with the time and the operator. */
export function record(
  ctx: Context,
  paths: ClientPaths,
  entry: { step: Step; command: string; outcome: Outcome; summary: string; derogation?: { reason: string; by: string }; data?: JournalEntry['data'] },
): void {
  const operator = ctx.env.E3D_OPERATEUR?.trim();
  appendJournal(paths, { at: ctx.now().toISOString(), ...entry, ...(operator ? { operator } : {}) });
}

/** A waiver given on the command line: a reason and a name, both required, recorded as given. */
export function readDerogation(reason: string | undefined, by: string | undefined): { reason: string; by: string } | null {
  if (reason === undefined && by === undefined) return null;
  if (!reason || reason.trim().length < 10) {
    throw new DeliverError('Dérogation : --derogation "<motif>" exige un motif explicite (10 caractères au moins), il est consigné au journal.');
  }
  if (!by || by.trim() === '') throw new DeliverError('Dérogation : --par "<nom de la personne qui décide>" est obligatoire, il est consigné au journal.');
  return { reason: reason.trim(), by: by.trim() };
}
