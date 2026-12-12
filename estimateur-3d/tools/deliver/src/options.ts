/**
 * Options of the command line. Unknown options are refused (`strict`), so a token can never be
 * passed by mistake under another name.
 */
import type { ParseArgsConfig } from 'node:util';
import type { Context } from './context';

export const OPTIONS = {
  client: { type: 'string' },
  metier: { type: 'string' },
  questionnaire: { type: 'string' },
  force: { type: 'boolean' },
  derogation: { type: 'string' },
  par: { type: 'string' },
  projet: { type: 'string' },
  reel: { type: 'boolean' },
  local: { type: 'boolean' },
  url: { type: 'string' },
  'envoi-test': { type: 'boolean' },
  date: { type: 'string' },
  'retrait-acces': { type: 'string' },
  'contact-editeur': { type: 'string' },
  statistiques: { type: 'string' },
  demandes: { type: 'string' },
  performance: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} as const satisfies ParseArgsConfig['options'];

export type CliValues = { [K in keyof typeof OPTIONS]?: (typeof OPTIONS)[K]['type'] extends 'boolean' ? boolean : string };

export type Command = (ctx: Context, values: CliValues) => Promise<number>;

/** The command as typed, rebuilt from the known options only, for the delivery log. */
export function commandLine(name: string, values: CliValues): string {
  const parts = ['pnpm deliver', name];
  for (const key of Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]) {
    const value = values[key];
    if (value === undefined || value === false || key === 'help') continue;
    if (value === true) parts.push(`--${key}`);
    else parts.push(`--${key}`, /^[\w./@:-]+$/.test(value) ? value : JSON.stringify(value));
  }
  return parts.join(' ');
}
