/** A client or template configuration that would make a mandatory legal text impossible or false. */
export class LegalConfigError extends Error {
  override name = 'LegalConfigError';
}

/** Throws a `LegalConfigError` when a text that must be displayed would be empty. */
export function requireText(value: string | undefined, what: string): string {
  const text = (value ?? '').trim();
  if (text === '') throw new LegalConfigError(`Missing ${what}.`);
  return text;
}

/** Formats an ISO date ('AAAA-MM-JJ') as 'JJ/MM/AAAA'. Rejects anything that is not a real calendar date. */
export function formatDateFr(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new LegalConfigError(`Invalid ISO date "${iso}" (expected AAAA-MM-JJ).`);
  const [, year, month, day] = match as unknown as [string, string, string, string];
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const real =
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day);
  if (!real) throw new LegalConfigError(`Invalid calendar date "${iso}".`);
  return `${day}/${month}/${year}`;
}
