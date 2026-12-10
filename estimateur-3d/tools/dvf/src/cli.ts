/**
 * Chaîne DVF de l'estimateur immobilier.
 *
 *   pnpm --filter @e3d/dvf dvf telecharger --departements 69 --annees 2024,2025
 *   pnpm --filter @e3d/dvf dvf agreger --departements 69 --annees 2024,2025 \
 *     --codes-postaux 69001,69002 --secteur "presqu-ile|Presqu'île|69001,69002" --sortie marche.json
 *
 * `agreger` écrit un objet `market` (voir `MarketData` dans @e3d/core) dans `--sortie`, ou directement
 * dans la config d'un client avec `--client configs/clients/<id>/config.json`.
 * À relancer à chaque mise à jour semestrielle des fichiers DVF.
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { MarketDataSchema, marketDataIssues } from '@e3d/core';
import type { MarketData } from '@e3d/core';
import * as v from 'valibot';
import type { SectorGroup } from './aggregate';
import { DEFAULT_MIN_SALES, DEFAULT_MONTHS, aggregate } from './aggregate';
import type { CleanReport, Sale } from './clean';
import { EXCLUSIONS, EXCLUSION_LABELS, readSales } from './clean';
import { departmentCode, download, localPath, readMeta } from './download';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const DEFAULT_RAW_DIR = join(ROOT, 'data', 'dvf', 'raw');

const USAGE = `Usage :
  dvf telecharger --departements 69[,01…] --annees 2024,2025 [--dossier <dir>] [--forcer]
  dvf agreger --departements 69 --annees 2024,2025 (--sortie <fichier.json> | --client <config.json>)
              [--dossier <dir>] [--mois 24] [--seuil 10] [--codes-postaux 69001,69002…]
              [--secteur "<id>|<libellé>|<cp>,<cp>…"]… [--date AAAA-MM-JJ] [--maj AAAA-MM-JJ]`;

export interface Io {
  log: (line: string) => void;
  /** Dossier de référence des chemins relatifs. */
  cwd: string;
  today: () => string;
  fetchImpl?: typeof fetch;
}

const defaultIo: Io = {
  log: (line) => console.log(line),
  cwd: process.env.INIT_CWD ?? process.cwd(),
  today: () => new Date().toISOString().slice(0, 10),
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function list(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function years(value: string | undefined): number[] {
  const parsed = list(value).map(Number);
  if (parsed.length === 0 || parsed.some((year) => !Number.isInteger(year) || year < 2014 || year > 2100)) {
    throw new Error('--annees : années attendues, séparées par des virgules (ex. 2024,2025).');
  }
  return parsed;
}

function integer(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`${name} : nombre entier attendu.`);
  return parsed;
}

/** « id|Libellé|cp,cp » → regroupement de codes postaux. */
export function parseGroup(spec: string): SectorGroup {
  const [id, label, postcodes] = spec.split('|').map((part) => part.trim());
  const codes = list(postcodes);
  if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !label || codes.length === 0) {
    throw new Error(`--secteur : « id|Libellé|cp,cp » attendu, id en kebab-case (reçu « ${spec} »).`);
  }
  if (codes.some((code) => !/^\d{5}$/.test(code))) throw new Error(`--secteur ${id} : codes postaux à 5 chiffres attendus.`);
  return { id, label, postcodes: codes };
}

function formatReport(report: CleanReport): string[] {
  const lines = [`${report.file} : ${report.rows} lignes, ${report.mutations} mutations, ${report.sales} ventes retenues`];
  for (const reason of EXCLUSIONS) {
    if (report.excluded[reason] > 0) lines.push(`  écartées, ${EXCLUSION_LABELS[reason]} : ${report.excluded[reason]}`);
  }
  return lines;
}

/** Valide un objet `market` : schéma de @e3d/core et contrôles croisés. Lève une erreur lisible sinon. */
export function assertMarket(market: unknown): MarketData {
  const parsed = v.safeParse(MarketDataSchema, market);
  if (!parsed.success) {
    throw new Error(`Agrégat invalide : ${parsed.issues.map((issue) => issue.message).join(' ; ')}`);
  }
  const issues = marketDataIssues(parsed.output);
  if (issues.length > 0) throw new Error(`Agrégat invalide : ${issues.map((issue) => issue.message).join(' ; ')}`);
  return parsed.output;
}

async function runDownload(values: Record<string, string | boolean | string[] | undefined>, io: Io): Promise<void> {
  const dir = typeof values.dossier === 'string' ? resolve(io.cwd, values.dossier) : DEFAULT_RAW_DIR;
  await download({
    departments: list(values.departements as string | undefined),
    years: years(values.annees as string | undefined),
    dir,
    force: values.forcer === true,
    log: io.log,
    ...(io.fetchImpl ? { fetchImpl: io.fetchImpl } : {}),
  });
}

async function runAggregate(values: Record<string, string | boolean | string[] | undefined>, io: Io): Promise<MarketData> {
  const dir = typeof values.dossier === 'string' ? resolve(io.cwd, values.dossier) : DEFAULT_RAW_DIR;
  const departments = list(values.departements as string | undefined).map(departmentCode);
  if (departments.length === 0) throw new Error('--departements : au moins un département attendu.');
  const output = values.sortie as string | undefined;
  const client = values.client as string | undefined;
  if (!output === !client) throw new Error('Indiquez --sortie ou --client (un seul des deux).');

  const sales: Sale[] = [];
  const updates: string[] = [];
  for (const department of departments) {
    for (const year of years(values.annees as string | undefined)) {
      const file = localPath(dir, year, department);
      if (!existsSync(file)) throw new Error(`Fichier absent : ${file}. Lancez d'abord « dvf telecharger ».`);
      const result = await readSales(file);
      sales.push(...result.sales);
      for (const line of formatReport(result.report)) io.log(line);
      const meta = await readMeta(file);
      if (meta?.lastModified) updates.push(meta.lastModified);
    }
  }

  const override = values.maj as string | undefined;
  const sourceUpdatedAt = override ?? updates.sort().at(-1);
  if (!sourceUpdatedAt || !ISO_DATE.test(sourceUpdatedAt)) {
    throw new Error('Date de mise à jour des fichiers inconnue : passez --maj AAAA-MM-JJ.');
  }
  const generatedAt = (values.date as string | undefined) ?? io.today();
  if (!ISO_DATE.test(generatedAt)) throw new Error('--date : AAAA-MM-JJ attendu.');
  const postcodes = list(values['codes-postaux'] as string | undefined);
  const groups = ((values.secteur as string[] | undefined) ?? []).map(parseGroup);

  const { market, report } = aggregate(sales, {
    months: integer(values.mois as string | undefined, DEFAULT_MONTHS, '--mois'),
    minSales: integer(values.seuil as string | undefined, DEFAULT_MIN_SALES, '--seuil'),
    ...(postcodes.length > 0 ? { postcodes } : {}),
    groups,
    generatedAt,
    sourceUpdatedAt,
  });
  assertMarket(market);

  io.log(`Période : du ${report.period.from} au ${report.period.to}`);
  io.log(
    `Ventes : ${report.input} exploitables, ${report.outOfWindow} hors période, ${report.outOfZone} hors zone, ` +
      `${report.outliers} atypiques écartées, ${report.retained} retenues`,
  );
  io.log(
    `Secteurs publiés : ${market.sectors.length} (${report.published} couples secteur-type) ; ` +
      `${report.withheld} couples sous le seuil de ${market.minSales} ventes (${report.withheldSales} ventes non publiées)`,
  );
  for (const [type, model] of Object.entries(market.models)) {
    io.log(
      model.sales > 0
        ? `Effets ${type} (${model.sales} ventes) : surface ${model.surface}, dépendance ${model.dependency}` +
            (model.land !== undefined ? `, terrain ${model.land}` : '')
        : `Effets ${type} : non estimés (moins de ventes que le minimum), nuls`,
    );
  }

  const json = `${JSON.stringify(market, null, 2)}\n`;
  if (output) {
    const target = isAbsolute(output) ? output : resolve(io.cwd, output);
    await writeFile(target, json, 'utf8');
    io.log(`écrit : ${target} (${Buffer.byteLength(json)} octets)`);
  } else if (client) {
    const target = isAbsolute(client) ? client : resolve(io.cwd, client);
    const config = JSON.parse(await readFile(target, 'utf8')) as Record<string, unknown>;
    config.market = market;
    await writeFile(target, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
    io.log(`market écrit dans : ${target}`);
  }
  return market;
}

export async function run(argv: readonly string[], io: Io = defaultIo): Promise<number> {
  const [command, ...rest] = argv;
  try {
    const { values } = parseArgs({
      args: [...rest],
      options: {
        departements: { type: 'string' },
        annees: { type: 'string' },
        dossier: { type: 'string' },
        forcer: { type: 'boolean' },
        mois: { type: 'string' },
        seuil: { type: 'string' },
        'codes-postaux': { type: 'string' },
        secteur: { type: 'string', multiple: true },
        date: { type: 'string' },
        maj: { type: 'string' },
        sortie: { type: 'string' },
        client: { type: 'string' },
      },
      strict: true,
    });
    if (command === 'telecharger') await runDownload(values, io);
    else if (command === 'agreger') await runAggregate(values, io);
    else {
      io.log(USAGE);
      return command === undefined || command === 'aide' ? 0 : 2;
    }
    return 0;
  } catch (error) {
    io.log(`Erreur : ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2));
}
