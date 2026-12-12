/**
 * Step 2: acceptance bench. The central price computed by the engine must fall within ±15 % of the
 * total of each real quote of the client, on 3 quotes at least. Otherwise nothing goes further,
 * unless an explicit waiver (reason and name) is given and recorded in the delivery log.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ACCEPTANCE_MIN_QUOTES, ACCEPTANCE_TOLERANCE, computeEstimate, runAcceptance } from '@e3d/core';
import type { AcceptanceFile, ClientConfig } from '@e3d/core';
import { loadClient, readDerogation, record } from './client';
import type { LoadedClient } from './client';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { readJsonFile, sha256File, writeJson, writeText } from './files';
import { lastEntry } from './journal';
import { euros, frenchDate, markdownTable, signedPercent, textTable, typographyMarkdown } from './text';

export interface AcceptanceOptions {
  clientId: string;
  derogation?: string;
  by?: string;
  command: string;
}

export interface QuoteLine {
  id: string;
  label: string;
  date: string;
  totalTTC: number;
  centralTTC: number;
  deviation: number;
  pass: boolean;
  status: string;
  uncalibrated: string[];
}

export interface BenchResult {
  quotes: QuoteLine[];
  synthetic: boolean;
  /** Criteria not met, in words. Empty when the bench passes. */
  problems: string[];
  maxDeviation: number | null;
  /** Keys of the client grid read by the quotes: calibrated when the bench passes on real quotes. */
  clientKeysUsed: string[];
  /** Keys left to the template (market prices) read by the quotes. */
  templateKeysUsed: string[];
}

export function bench(client: Pick<LoadedClient, 'config' | 'template' | 'today' | 'fictitious'>, file: AcceptanceFile): BenchResult {
  const { config, template, today } = client;
  const report = runAcceptance(template, config, file, { today });
  const used = new Set<string>();
  const quotes = file.quotes.map((quote, index): QuoteLine => {
    const estimate = computeEstimate(template, config, quote.input, { today });
    for (const key of estimate.internal.usedGridKeys) used.add(key);
    const result = report.results[index];
    return {
      id: quote.id,
      label: quote.label ?? '',
      date: quote.date ?? '',
      totalTTC: quote.totalTTC,
      centralTTC: result?.centralTTC ?? estimate.range.centralTTC,
      deviation: result?.deviation ?? Number.NaN,
      pass: result?.pass ?? false,
      status: estimate.status,
      uncalibrated: [...estimate.internal.uncalibratedKeys],
    };
  });
  const problems: string[] = [];
  if (file.quotes.length < ACCEPTANCE_MIN_QUOTES) {
    problems.push(`${file.quotes.length} devis : ${ACCEPTANCE_MIN_QUOTES} devis réels au moins sont attendus.`);
  }
  const synthetic = file.synthetic === true;
  const exercise = config.clientId.startsWith('demo-') || client.fictitious.length > 0;
  if (synthetic && !exercise) problems.push('Devis fabriqués (synthetic: true) : ils ne valent pas calibrage pour un vrai client.');
  for (const quote of quotes) {
    if (quote.status === 'quote-only') problems.push(`Devis « ${quote.id} » : le poste principal est « sur devis », le moteur ne donne pas de prix à comparer.`);
    else if (!quote.pass) {
      problems.push(`Devis « ${quote.id} » : écart de ${signedPercent(quote.deviation)} (calculé ${euros(quote.centralTTC)} TTC, devis ${euros(quote.totalTTC)} TTC), au-delà de ±${Math.round(ACCEPTANCE_TOLERANCE * 100)} %.`);
    }
  }
  const deviations = quotes.map((quote) => Math.abs(quote.deviation)).filter((value) => Number.isFinite(value));
  const keys = [...used].sort();
  return {
    quotes,
    synthetic,
    problems,
    maxDeviation: deviations.length > 0 ? Math.max(...deviations) : null,
    clientKeysUsed: keys.filter((key) => config.grid[key] !== undefined),
    templateKeysUsed: keys.filter((key) => config.grid[key] === undefined),
  };
}

/** The client grid with the keys read by the real quotes marked as calibrated. */
export function calibrate(config: ClientConfig, keys: readonly string[], today: string, count: number): ClientConfig {
  const grid = { ...config.grid };
  for (const key of keys) {
    const entry = grid[key];
    if (!entry || entry.calibrated) continue;
    grid[key] = { ...entry, source: { ...entry.source, label: `${entry.source.label} ; vérifié au banc d'acceptation du ${frenchDate(today)} sur ${count} devis réels` }, calibrated: true };
  }
  return { ...config, grid };
}

function renderBench(client: LoadedClient, result: BenchResult, outcome: string, derogation: { reason: string; by: string } | null): string {
  const parts = [
    `# Banc d'acceptation de « ${client.config.brand.name} » (${client.config.clientId})`,
    '',
    `Le ${frenchDate(client.today)}, tolérance ±${Math.round(ACCEPTANCE_TOLERANCE * 100)} % entre le prix central calculé et le total TTC de chaque devis, ${ACCEPTANCE_MIN_QUOTES} devis au moins.`,
    `Résultat : ${outcome}.`,
    '',
    markdownTable(
      ['Devis', 'Date', 'Total du devis TTC', 'Prix central calculé TTC', 'Écart', 'Verdict'],
      result.quotes.map((quote) => [
        quote.label ? `${quote.id} (${quote.label})` : quote.id,
        quote.date ? frenchDate(quote.date) : '',
        euros(quote.totalTTC),
        euros(quote.centralTTC),
        Number.isFinite(quote.deviation) ? signedPercent(quote.deviation) : '',
        quote.status === 'quote-only' ? 'sur devis' : quote.pass ? 'dans la tolérance' : 'hors tolérance',
      ]),
    ),
    '',
  ];
  if (result.synthetic) parts.push('Jeu de devis fabriqué : le banc est exercé, il ne vaut pas calibrage.', '');
  if (result.problems.length > 0) parts.push('## Critères non remplis', '', ...result.problems.map((problem) => `- ${problem}`), '');
  if (derogation) parts.push('## Dérogation', '', `Décidée par ${derogation.by} : ${derogation.reason}`, '');
  parts.push(
    '## Postes lus par les devis',
    '',
    `Grille du client : ${result.clientKeysUsed.join(', ') || 'aucun'}.`,
    `Laissés au template (prix de marché, non calibrés) : ${result.templateKeysUsed.join(', ') || 'aucun'}.`,
    '',
  );
  return typographyMarkdown(parts.join('\n'));
}

/** `pnpm deliver acceptation --client <id> [--derogation <motif> --par <nom>]` */
export async function runAcceptanceStep(ctx: Context, options: AcceptanceOptions): Promise<number> {
  const derogation = readDerogation(options.derogation, options.by);
  const client = loadClient(ctx, options.clientId);
  const { paths } = client;
  const file: AcceptanceFile = existsSync(paths.quotes) ? (readJsonFile(paths.quotes, 'Devis du banc') as AcceptanceFile) : { quotes: [] };
  if (!Array.isArray(file.quotes)) throw new DeliverError(`Devis du banc illisibles (${paths.quotes}) : tableau « quotes » attendu.`);
  const result = bench(client, file);

  ctx.io.raw(
    textTable([
      ['devis', 'total TTC', 'calculé TTC', 'écart', 'verdict'],
      ...result.quotes.map((quote) => [
        quote.id,
        euros(quote.totalTTC),
        euros(quote.centralTTC),
        Number.isFinite(quote.deviation) ? signedPercent(quote.deviation) : '—',
        quote.status === 'quote-only' ? 'sur devis' : quote.pass ? 'ok' : 'HORS TOLÉRANCE',
      ]),
    ]).join('\n'),
  );
  const reportPath = join(paths.reports, 'acceptation.md');
  const data = {
    quotes: result.quotes.length,
    synthetic: result.synthetic,
    maxDeviation: result.maxDeviation === null ? null : Math.round(result.maxDeviation * 1000) / 1000,
    quotesSha256: client.quotesSha,
  };

  if (result.problems.length > 0 && !derogation) {
    writeText(reportPath, renderBench(client, result, 'refusé', null));
    record(ctx, paths, {
      step: 'acceptation',
      command: options.command,
      outcome: 'refus',
      summary: `Banc refusé : ${result.problems.length} critère(s) non rempli(s).`,
      data: { ...data, configSha256: client.configSha },
    });
    throw new DeliverError(
      `Banc d'acceptation non réussi : la livraison s'arrête ici (compte rendu : ${reportPath}).`,
      EXIT.refused,
      [...result.problems, 'Pour passer outre, une dérogation explicite est consignée : --derogation "<motif>" --par "<nom>".'],
    );
  }

  if (result.problems.length > 0 && derogation) {
    writeText(reportPath, renderBench(client, result, 'non réussi, dérogation consignée', derogation));
    record(ctx, paths, {
      step: 'acceptation',
      command: options.command,
      outcome: 'derogation',
      summary: `Banc non réussi (${result.problems.length} critère(s)), poursuite par dérogation.`,
      derogation,
      data: { ...data, configSha256: client.configSha },
    });
    ctx.io.say(`Banc non réussi : ${result.problems.length} critère(s) non rempli(s). Dérogation consignée au journal (${derogation.by}).`);
    for (const problem of result.problems) ctx.io.say(`  - ${problem}`);
    ctx.io.say(`Compte rendu : ${reportPath}`);
    return EXIT.ok;
  }

  if (derogation) ctx.io.say('Banc réussi : la dérogation demandée est inutile, elle n’est pas consignée.');
  let configSha = client.configSha;
  let calibrated: string[] = [];
  if (!result.synthetic) {
    calibrated = result.clientKeysUsed.filter((key) => client.config.grid[key]?.calibrated === false);
    if (calibrated.length > 0) {
      writeJson(paths.config, calibrate(client.config, calibrated, client.today, result.quotes.length));
      configSha = sha256File(paths.config);
    }
  }
  writeText(reportPath, renderBench(client, result, 'réussi', null));
  const previous = lastEntry(client.journal, 'acceptation', ['ok', 'derogation']);
  record(ctx, paths, {
    step: 'acceptation',
    command: options.command,
    outcome: 'ok',
    summary: result.synthetic
      ? `Banc réussi sur ${result.quotes.length} devis fabriqués (exercice, ne vaut pas calibrage).`
      : `Banc réussi sur ${result.quotes.length} devis réels ; ${calibrated.length} poste(s) de la grille marqués calibrés.`,
    data: { ...data, configSha256: configSha, calibratedKeys: calibrated, replaces: previous?.at ?? null },
  });
  ctx.io.say(
    `Banc réussi : ${result.quotes.length} devis, écart maximal ${result.maxDeviation === null ? '—' : signedPercent(result.maxDeviation).replace(/^\+/, '')} (tolérance ±${Math.round(ACCEPTANCE_TOLERANCE * 100)} %).`,
  );
  if (result.synthetic) ctx.io.say('Devis fabriqués (client de démonstration ou fictif) : le banc est exercé, aucun poste n’est marqué calibré.');
  else if (calibrated.length > 0) ctx.io.say(`Postes marqués calibrés dans la config : ${calibrated.join(', ')}.`);
  if (result.templateKeysUsed.length > 0) ctx.io.say(`Postes du template lus par les devis, toujours non calibrés : ${result.templateKeysUsed.join(', ')}.`);
  ctx.io.say(`Compte rendu : ${reportPath}`);
  return EXIT.ok;
}

/**
 * The acceptance that covers the current configuration: the last `ok` or `derogation` entry made on
 * this exact `config.json` and `quotes.json`. Null when the bench must be run again.
 */
export function currentAcceptance(client: LoadedClient): { outcome: 'ok' | 'derogation'; at: string; derogation?: { reason: string; by: string } } | null {
  const entry = lastEntry(client.journal, 'acceptation');
  if (!entry || (entry.outcome !== 'ok' && entry.outcome !== 'derogation')) return null;
  if (entry.data?.configSha256 !== client.configSha || (entry.data?.quotesSha256 ?? null) !== client.quotesSha) return null;
  return { outcome: entry.outcome, at: entry.at, ...(entry.derogation ? { derogation: entry.derogation } : {}) };
}
