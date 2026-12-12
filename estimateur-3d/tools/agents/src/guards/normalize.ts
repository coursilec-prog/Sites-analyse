/** Canonical forms of addresses and domains, shared by the guards. */
import { domainToASCII } from 'node:url';

/** Lower case, NFC, trimmed, `+tag` removed from the local part. Returns null when not an address. */
export function normalizeEmail(input: string): string | null {
  const value = input.normalize('NFC').trim().toLowerCase();
  const at = value.lastIndexOf('@');
  if (at <= 0 || at === value.length - 1) return null;
  const local = value.slice(0, at).replace(/\+.*$/, '');
  const domain = normalizeDomain(value.slice(at + 1));
  if (!local || !domain) return null;
  if (!/^[a-z0-9!#$%&'*/=?^_`{|}~.-]+$/.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  return `${local}@${domain}`;
}

/**
 * Host of a URL, a bare host or the domain of an address, lower case, ASCII (punycode), without a
 * leading `www.` and without a trailing dot. Returns null when nothing valid is found.
 */
export function normalizeDomain(input: string): string | null {
  let value = input.normalize('NFC').trim().toLowerCase();
  if (!value) return null;
  if (value.includes('@') && !value.includes('/')) value = value.slice(value.lastIndexOf('@') + 1);
  if (/^[a-z][a-z0-9+.-]*:\/\//.test(value)) {
    try {
      value = new URL(value).hostname;
    } catch {
      return null;
    }
  } else {
    value = value.replace(/[/?#].*$/, '').replace(/:\d+$/, '');
  }
  value = value.replace(/\.$/, '').replace(/^www\./, '');
  const ascii = domainToASCII(value);
  if (!ascii || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(ascii)) {
    return null;
  }
  return ascii;
}

/** `true` when `host` is `domain` or one of its subdomains. */
export function hostMatches(host: string, domain: string): boolean {
  const h = normalizeDomain(host);
  const d = normalizeDomain(domain);
  if (!h || !d) return false;
  return h === d || h.endsWith(`.${d}`);
}

export function normalizeSiren(input: string): string | null {
  const digits = input.replace(/[\s.]/g, '');
  return /^\d{9}$/.test(digits) ? digits : /^\d{14}$/.test(digits) ? digits.slice(0, 9) : null;
}
