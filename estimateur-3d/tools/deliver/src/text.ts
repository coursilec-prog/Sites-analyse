/**
 * Formatting shared by the reports: French typography, amounts, percentages, dates, Markdown tables.
 * Texts are written with plain spaces and go through `frenchTypography` (non-breaking space before
 * ; : ! ? and inside « », the rule of the legal kit), never by hand.
 */
import { frenchTypography, NBSP } from '@e3d/legal';

export { frenchTypography, NBSP };

/** `12345.6` -> `12 346 €` (non-breaking spaces). */
export function euros(value: number): string {
  const digits = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value));
  return `${digits.replace(/[   ]/g, NBSP)}${NBSP}€`;
}

/** `[100, 250]` or `100` -> `100 € à 250 €` or `100 €`, with decimals when the value has some. */
export function amountHT(value: number | [number, number], unit: string): string {
  const one = (amount: number): string => {
    const digits = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(amount);
    return digits.replace(/[   ]/g, NBSP);
  };
  const suffix = unit === '%' ? `${NBSP}%` : `${NBSP}${unit}`;
  return Array.isArray(value) ? `${one(value[0])}${suffix} à ${one(value[1])}${suffix}` : `${one(value)}${suffix}`;
}

/** `0.042` -> `+4,2 %`. */
export function signedPercent(ratio: number): string {
  const percent = ratio * 100;
  const text = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.abs(percent));
  const sign = percent > 0.05 ? '+' : percent < -0.05 ? '−' : '';
  return `${sign}${text}${NBSP}%`;
}

/** `2026-12-10` -> `10/12/2026`. */
export function frenchDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

/** Calendar date in France for an instant: the delivery runs on French working days. */
export function parisDate(instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
  const value = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T12:00:00Z`) - Date.parse(`${fromIso}T12:00:00Z`)) / 86_400_000);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function cell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** A Markdown table. Cells are escaped; an empty cell is written as `—`. */
export function markdownTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (values: readonly string[]): string => `| ${values.map((value) => cell(value === '' ? '—' : value)).join(' | ')} |`;
  return [line(headers), `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map(line)].join('\n');
}

/** Pads columns for a plain-text table printed on the terminal. */
export function textTable(rows: readonly (readonly string[])[]): string[] {
  const widths: number[] = [];
  for (const row of rows) row.forEach((value, index) => (widths[index] = Math.max(widths[index] ?? 0, [...value].length)));
  return rows.map((row) => row.map((value, index) => (index === row.length - 1 ? value : value + ' '.repeat((widths[index] ?? 0) - [...value].length))).join('  ').trimEnd());
}

/** Keeps the start of a value that must not be shown whole (an address that grants access). */
export function masked(value: string): string {
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.host}/… (adresse complète masquée)`;
  } catch {
    return '(valeur masquée)';
  }
}

/**
 * French typography for a Markdown document, except in code (fenced blocks and inline spans), where
 * a command or a value must stay exactly as typed.
 */
export function typographyMarkdown(text: string): string {
  let fenced = false;
  return text
    .split('\n')
    .map((line) => {
      if (/^\s*```/.test(line)) {
        fenced = !fenced;
        return line;
      }
      if (fenced) return line;
      return line
        .split(/(`[^`]*`)/)
        .map((part, index) => (index % 2 === 1 ? part : frenchTypography(part)))
        .join('');
    })
    .join('\n');
}
