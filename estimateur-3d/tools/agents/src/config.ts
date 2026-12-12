/**
 * Local settings of the pipeline.
 *
 * - `data/config/agents.json`: operator name, spending cap, politeness, sending infrastructure.
 * - `data/config/sender.json`: identity of the sender (first name, legal identity, postal address).
 *
 * Both live under `data/` (ignored by git): the sender identity never enters the repository.
 * `tools/agents/config/*.example.json` are fictitious examples. Simulation falls back on them when
 * a local file is missing; live mode refuses to start without the local files.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as v from 'valibot';
import { EXAMPLE_CONFIG_DIR } from './paths';
import type { RunMode } from './paths';

const nonEmpty = v.pipe(v.string(), v.trim(), v.minLength(1));
const isoDate = v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.'));
const hostname = v.pipe(
  v.string(),
  v.toLowerCase(),
  v.regex(/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/, 'Nom de domaine attendu.'),
);
const positive = v.pipe(v.number(), v.minValue(0));

export const MailboxSchema = v.strictObject({
  address: v.pipe(v.string(), v.email()),
  domain: hostname,
  spf: v.boolean(),
  dkim: v.boolean(),
  dmarc: v.picklist(['none', 'quarantine', 'reject', 'absent']),
  warmupStartedAt: v.nullable(isoDate),
  dailyCap: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(30)),
});

export const AgentsConfigSchema = v.strictObject({
  operator: nonEmpty,
  budget: v.strictObject({
    /** Global monthly cap on metered spending (LLM and paid APIs), in USD. 0 stops every paid step. */
    monthlyCapUsd: positive,
    /** Ceiling passed to `--max-budget-usd` for each LLM call, per job. */
    llmMaxPerCallUsd: v.strictObject({ audit: positive, copy: positive, replies: positive }),
  }),
  /** Unit prices used to meter paid APIs (estimates, to be checked against the invoices). */
  unitCostsUsd: v.strictObject({ bouncer: positive, dropcontact: positive, places: positive }),
  crawler: v.strictObject({
    userAgent: v.pipe(nonEmpty, v.maxLength(200)),
    minDelayMs: v.pipe(v.number(), v.integer(), v.minValue(1000)),
    maxPagesPerSite: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(10)),
    timeoutMs: v.pipe(v.number(), v.integer(), v.minValue(1000), v.maxValue(60000)),
    maxBytes: v.pipe(v.number(), v.integer(), v.minValue(10000), v.maxValue(5_000_000)),
  }),
  sending: v.strictObject({
    /** Domains that must never send cold email: the main domain and the sales site. */
    protectedDomains: v.array(hostname),
    mailboxes: v.array(MailboxSchema),
    minWarmupDays: v.pipe(v.number(), v.integer(), v.minValue(28)),
    cruiseDailyPerMailbox: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(30)),
    allowCatchAll: v.boolean(),
  }),
  demos: v.strictObject({
    baseUrl: v.pipe(v.string(), v.regex(/^https:\/\/[^\s/]+(?:\/[^\s]*)?$/, 'URL https attendue.')),
    ttlDays: v.pipe(v.number(), v.integer(), v.minValue(30), v.maxValue(60)),
  }),
  naf: v.strictObject({ nomenclature: v.picklist(['rev2', 'naf2025']) }),
  /** Dropcontact stays off until its use is validated (nominative addresses, see the report). */
  enrichment: v.strictObject({ dropcontactEnabled: v.boolean() }),
  /** Names of networks and franchises to exclude, matched in the page text (local list). */
  networks: v.array(v.pipe(nonEmpty, v.maxLength(80))),
});

export const SenderSchema = v.strictObject({
  /** Signature of the emails. */
  signature: v.pipe(nonEmpty, v.maxLength(40)),
  /** Legal identity: name, legal form, registration number. */
  legalIdentity: v.pipe(nonEmpty, v.maxLength(160)),
  postalAddress: v.pipe(nonEmpty, v.maxLength(160)),
});

export type AgentsConfig = v.InferOutput<typeof AgentsConfigSchema>;
export type SenderIdentity = v.InferOutput<typeof SenderSchema>;
export type Mailbox = v.InferOutput<typeof MailboxSchema>;

export class ConfigError extends Error {
  override name = 'ConfigError';
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new ConfigError(`Fichier de configuration illisible : ${file} (${error instanceof Error ? error.message : String(error)})`);
  }
}

function parseWith<T extends v.GenericSchema>(schema: T, value: unknown, file: string): v.InferOutput<T> {
  const result = v.safeParse(schema, value);
  if (!result.success) {
    const issues = result.issues.map((issue) => `${v.getDotPath(issue) ?? '(racine)'} : ${issue.message}`).join(' ; ');
    throw new ConfigError(`Configuration invalide (${file}) : ${issues}`);
  }
  return result.output;
}

export interface LoadedConfig {
  agents: AgentsConfig;
  sender: SenderIdentity;
  /** Where each file came from: the local file, or the fictitious example. */
  origin: { agents: 'local' | 'example'; sender: 'local' | 'example' };
}

export function loadConfig(configDir: string, mode: RunMode): LoadedConfig {
  const pick = (name: 'agents' | 'sender'): { file: string; origin: 'local' | 'example' } => {
    const local = join(configDir, `${name}.json`);
    if (existsSync(local)) return { file: local, origin: 'local' };
    if (mode === 'live') {
      throw new ConfigError(
        `Mode réel : ${local} est requis (copiez tools/agents/config/${name}.example.json et remplacez les valeurs fictives).`,
      );
    }
    return { file: join(EXAMPLE_CONFIG_DIR, `${name}.example.json`), origin: 'example' };
  };
  const agentsFile = pick('agents');
  const senderFile = pick('sender');
  return {
    agents: parseWith(AgentsConfigSchema, readJson(agentsFile.file), agentsFile.file),
    sender: parseWith(SenderSchema, readJson(senderFile.file), senderFile.file),
    origin: { agents: agentsFile.origin, sender: senderFile.origin },
  };
}

/** The fictitious example configuration, for tests. */
export function exampleConfig(): LoadedConfig {
  return loadConfig(join(EXAMPLE_CONFIG_DIR, '__none__'), 'simulation');
}
