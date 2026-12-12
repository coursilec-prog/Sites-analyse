/**
 * Delivery log of one client: one JSON line per command run (what, when, by which command, with
 * which outcome and which waiver). It holds identifiers, dates, hashes, counts and result codes,
 * never a secret and never anything about a private person (no lead, no visitor data).
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DeliverError } from './context';
import type { ClientPaths } from './paths';

export type Step =
  | 'questionnaire'
  | 'config'
  | 'acceptation'
  | 'build'
  | 'controle'
  | 'deploiement'
  | 'recette'
  | 'remise'
  | 'bilan';

export const STEPS: readonly Step[] = ['questionnaire', 'config', 'acceptation', 'build', 'controle', 'deploiement', 'recette', 'remise', 'bilan'];

/**
 * `ok`: done. `refus`: a criterion was not met, nothing was produced. `derogation`: done although a
 * criterion was not met, by an explicit and recorded decision. `a-blanc`: dry run, nothing executed.
 * `echec`: started and failed (a real deployment step that went wrong).
 */
export type Outcome = 'ok' | 'refus' | 'derogation' | 'a-blanc' | 'echec';

export type JournalValue = string | number | boolean | null | readonly string[];

export interface JournalEntry {
  at: string;
  step: Step;
  /** The command as typed, rebuilt from the known options only. */
  command: string;
  outcome: Outcome;
  summary: string;
  /** Who ran it (`E3D_OPERATEUR`), when known. */
  operator?: string;
  derogation?: { reason: string; by: string };
  data?: Record<string, JournalValue>;
}

/** Values that look like a secret: an API key prefix, or a long random-looking string. */
const SECRET_PREFIXES = /^(?:xkeysib-|xsmtpsib-|re_[A-Za-z0-9]{6,}|sk_|pk_live|ghp_|github_pat_|Bearer\s)/;

export function looksLikeSecret(value: string): boolean {
  const trimmed = value.trim();
  if (SECRET_PREFIXES.test(trimmed)) return true;
  // 32 characters or more of a token alphabet, mixing case and digits: a key, not a word or a path.
  if (/^[A-Za-z0-9_-]{32,}$/.test(trimmed) && /[a-z]/.test(trimmed) && /[A-Z]/.test(trimmed) && /\d/.test(trimmed)) return true;
  return false;
}

/** Refuses a secret passed on the command line: tokens and keys are read from the environment or typed at a prompt. */
export function assertNoSecretInArguments(argv: readonly string[]): void {
  for (const arg of argv) {
    const [name, value] = arg.startsWith('--') ? arg.slice(2).split('=', 2) : [undefined, arg];
    if (name && /(?:token|jeton|secret|password|mot-de-passe|api-?key|cle-api|cle)$/i.test(name)) {
      throw new DeliverError(
        `Option « --${name} » refusée : un jeton ou une clé ne se passe jamais en argument (il resterait dans l'historique du terminal et la liste des processus). Le jeton Cloudflare se lit dans la variable d'environnement CLOUDFLARE_API_TOKEN ; les clés se tapent à l'invite de wrangler.`,
      );
    }
    if (value !== undefined && looksLikeSecret(value)) {
      throw new DeliverError(
        "Un argument ressemble à une clé ou à un jeton : refusé. Les secrets se lisent dans l'environnement ou se tapent à l'invite, jamais en argument.",
      );
    }
  }
}

export function appendJournal(paths: ClientPaths, entry: JournalEntry): void {
  const line = JSON.stringify(entry);
  if (looksLikeSecretInside(line)) {
    throw new DeliverError('Entrée de journal refusée : elle contiendrait une valeur qui ressemble à un secret.', 1);
  }
  mkdirSync(dirname(paths.journal), { recursive: true });
  appendFileSync(paths.journal, `${line}\n`, 'utf8');
}

function looksLikeSecretInside(line: string): boolean {
  return line.split(/[\s"',:;{}[\]]+/).some((token) => token.length >= 32 && looksLikeSecret(token) && !/^[0-9a-f]{64}$/.test(token));
}

export function readJournal(paths: ClientPaths): JournalEntry[] {
  if (!existsSync(paths.journal)) return [];
  return readFileSync(paths.journal, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line, index) => {
      try {
        return JSON.parse(line) as JournalEntry;
      } catch {
        throw new DeliverError(`Journal illisible (${paths.journal}, ligne ${index + 1}).`);
      }
    });
}

/** Last entry of a step, optionally among the given outcomes. */
export function lastEntry(entries: readonly JournalEntry[], step: Step, outcomes?: readonly Outcome[]): JournalEntry | undefined {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry && entry.step === step && (!outcomes || outcomes.includes(entry.outcome))) return entry;
  }
  return undefined;
}
