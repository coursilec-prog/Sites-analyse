/**
 * `pnpm agents:run <job> [options]`
 *
 * Simulation by default: every adapter answers from fictitious fixtures, nothing leaves the machine,
 * data goes to `data/simulation/`. `--live` only enables free public reads (ADEME, Recherche
 * d'entreprises, the prospect's own site); paid and sending services stay « non branché ».
 */
import { parseArgs } from 'node:util';
import { loadConfig } from './config';
import { JOBS, findJob } from './jobs/index';
import { DataStore, resolveLocations } from './paths';
import { runJob } from './runner';
import { scrubProcessEnv } from './secrets';

const OPTIONS = {
  live: { type: 'boolean' },
  trade: { type: 'string' },
  departement: { type: 'string' },
  limit: { type: 'string' },
  by: { type: 'string' },
  id: { type: 'string' },
  all: { type: 'boolean' },
  refresh: { type: 'boolean' },
  reason: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} as const;

function usage(): string {
  const width = Math.max(...JOBS.map((job) => job.name.length));
  return [
    'Usage : pnpm agents:run <job> [options]',
    '',
    'Jobs :',
    ...JOBS.map((job) => `  ${job.name.padEnd(width)}  ${job.summary}`),
    '',
    'Options :',
    '  --live                mode réel : lectures publiques gratuites seulement (envois et services payants non branchés)',
    '  --trade <métier>      métier ciblé (identifiant du produit : pergola, veranda, pac…)',
    '  --departement <code>  département ciblé (69, 2A…)',
    '  --limit <n>           nombre maximal d’éléments traités',
    '  --by <nom>            auteur d’une approbation',
    '  --id <id>             élément visé (campagne, réponse, entreprise)',
    '  --all                 tout le lot',
    '  --refresh             refait le travail déjà fait',
    '  --reason <texte>      motif (refus, suppression)',
    '',
    'Par défaut : simulation (fixtures fictives, aucun appel réseau), données dans data/simulation/.',
  ].join('\n');
}

const EXIT: Record<string, number> = { ok: 0, partial: 0, refused: 2, 'budget-stopped': 3, error: 1 };

export async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(usage());
    return 64;
  }
  const { values, positionals } = parsed;
  const [jobName, ...rest] = positionals;
  if (values.help || jobName === undefined) {
    console.log(usage());
    return 0;
  }
  const definition = findJob(jobName);
  if (!definition) {
    console.error(`Job inconnu : ${jobName}\n\n${usage()}`);
    return 64;
  }
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
    console.error('--limit attend un entier positif.');
    return 64;
  }
  const mode = values.live ? 'live' : 'simulation';
  scrubProcessEnv(definition.secrets);
  const locations = resolveLocations(mode);
  const store = new DataStore(locations.root);
  const config = loadConfig(locations.configDir, mode);
  if (config.origin.sender === 'example' || config.origin.agents === 'example') {
    console.log('Configuration fictive (tools/agents/config/*.example.json) : simulation seulement.');
  }
  console.log(`[${mode}] ${definition.name}`);
  const { record, summary } = await runJob({
    definition,
    mode,
    store,
    config,
    options: {
      positionals: rest,
      trade: values.trade,
      departement: values.departement,
      limit,
      by: values.by,
      id: values.id,
      all: values.all,
      refresh: values.refresh,
      reason: values.reason,
    },
  });
  const volumes = Object.entries(record.volumes).map(([key, n]) => `${key} ${n}`).join(', ');
  console.log(`${record.status} · ${summary}`);
  if (volumes) console.log(`Volumes : ${volumes}`);
  for (const error of record.errors.slice(0, 20)) console.log(`  ! ${error.item ? `[${error.item}] ` : ''}${error.message}`);
  if (record.errors.length > 20) console.log(`  … ${record.errors.length - 20} autre(s) erreur(s), voir ${record.runFile}`);
  console.log(`Coût : ${record.costUsd.toFixed(4)} USD${mode === 'simulation' ? ' (simulé)' : ''} · journal : ${record.runFile}`);
  return EXIT[record.status] ?? 1;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  },
);
