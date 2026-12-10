/**
 * Deterministic extraction of the addresses a website publishes, without any LLM:
 * `mailto:` links, schema.org JSON-LD, Cloudflare-protected addresses, plain text, and the usual
 * masked forms (« contact [at] site [dot] fr », « contact arobase site point fr », « contact @ site . fr »).
 *
 * Only what a visitor can see counts: hidden elements, comments and scripts are ignored, so text
 * planted for a robot is not read as data. Whether an address may be used is decided afterwards by
 * `email-policy.ts` (own domain, role addresses, placeholders) and `provenance.ts`.
 */
import { normalizeEmail } from '../guards/normalize';
import type { Evidence } from '../guards/provenance';
import type { PageModel } from '../web/html';

export interface FoundEmail {
  email: string;
  evidence: Evidence;
  url: string;
}

/** Top-level domains that are file extensions: `logo@2x.png` is an image, not an address. */
const FILE_TLDS = /\.(?:png|jpe?g|gif|svg|webp|avif|ico|css|js|mjs|json|pdf|zip|mp4|webm|woff2?|ttf)$/i;

const PLAIN = /[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,24}/g;

const AT = String.raw`(?:\s*[\[\(\{<]\s*(?:at|arobase|@)\s*[\]\)\}>]\s*|\s+(?:arobase|\(a\))\s+|\s+@\s+)`;
const DOT = String.raw`(?:\s*[\[\(\{<]\s*(?:dot|point|\.)\s*[\]\)\}>]\s*|\s+(?:point|dot)\s+|\s*\.\s*)`;
const LABEL = String.raw`[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?`;
const MASKED = new RegExp(String.raw`([A-Za-z0-9][A-Za-z0-9._+-]{0,63})${AT}(${LABEL}(?:${DOT}${LABEL})*${DOT}[A-Za-z]{2,24})\b`, 'gi');

function clean(raw: string): string | null {
  const candidate = raw.trim().replace(/^mailto:/i, '').replace(/[.,;:]+$/, '');
  if (FILE_TLDS.test(candidate)) return null;
  return normalizeEmail(candidate);
}

function jsonLdEmails(value: unknown, out: string[], depth = 0): void {
  if (depth > 8 || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) jsonLdEmails(item, out, depth + 1);
    return;
  }
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (key.toLowerCase() === 'email' && typeof item === 'string') out.push(item);
    else jsonLdEmails(item, out, depth + 1);
  }
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function extractEmails(page: PageModel): FoundEmail[] {
  const found: FoundEmail[] = [];
  const seen = new Set<string>();
  const add = (raw: string, evidence: Evidence): void => {
    const email = clean(raw);
    if (email === null || seen.has(email)) return;
    seen.add(email);
    found.push({ email, evidence, url: page.url });
  };

  for (const link of page.links) {
    if (link.hidden || !link.href.toLowerCase().startsWith('mailto:')) continue;
    const addresses = safeDecode(link.href.slice('mailto:'.length)).split('?')[0] ?? '';
    for (const address of addresses.split(/[,;]/)) add(address, 'mailto');
  }
  const ld: string[] = [];
  for (const block of page.jsonLd) jsonLdEmails(block, ld);
  for (const address of ld) add(address, 'json-ld');
  for (const address of page.cfEmails) add(address, 'cloudflare');
  for (const match of page.visibleText.matchAll(PLAIN)) add(match[0], 'text');
  for (const match of page.visibleText.matchAll(MASKED)) {
    const local = match[1] as string;
    const domain = (match[2] as string).split(new RegExp(DOT, 'i')).join('.');
    add(`${local}@${domain}`, 'obfuscated');
  }
  return found;
}
