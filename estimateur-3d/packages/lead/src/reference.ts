/** No 0/O, 1/I/L: the reference is meant to be read aloud on the phone. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export const REFERENCE_PATTERN = /^EST-\d{6}-[2-9A-HJKMNP-Z]{6}$/;

/**
 * Short, readable reference: `EST-AAMMJJ-XXXXXX` (UTC date of reception + random suffix).
 * Contains no personal data and is not derived from any.
 */
export function createReference(nowMs: number = Date.now()): string {
  const date = new Date(nowMs);
  const yy = String(date.getUTCFullYear() % 100).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  let suffix = '';
  for (const byte of crypto.getRandomValues(new Uint8Array(6))) {
    suffix += ALPHABET.charAt(byte % ALPHABET.length);
  }
  return `EST-${yy}${mm}${dd}-${suffix}`;
}
