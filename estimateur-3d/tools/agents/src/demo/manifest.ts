/**
 * The mock-up of a prospect's estimator, as data under `data/demos/<slug>/` (never in the repository):
 * the company name as plain text, colours read from its CSS and checked, no logo, example prices
 * labelled as such, a permanent banner, and a private, unguessable address that search engines are
 * told not to index.
 */
import { randomBytes } from 'node:crypto';
import { PALETTE_COLOR } from '../audit/palette';

/** 33 characters (no l, 0 or 1): 24 of them give about 121 bits. */
const TOKEN_ALPHABET = 'abcdefghijkmnopqrstuvwxyz23456789';
export const TOKEN_LENGTH = 24;

export function demoToken(random: (size: number) => Uint8Array = randomBytes): string {
  let token = '';
  while (token.length < TOKEN_LENGTH) {
    for (const byte of random(32)) {
      // Rejection sampling keeps every character equally likely.
      if (byte < 256 - (256 % TOKEN_ALPHABET.length) && token.length < TOKEN_LENGTH) token += TOKEN_ALPHABET[byte % TOKEN_ALPHABET.length];
    }
  }
  return token;
}

export function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return base || 'entreprise';
}

/** Default colours when the site gives none (neutral blue and orange). */
export const DEFAULT_COLORS = { primary: '#1f3a5f', accent: '#c2571a' } as const;

export function demoColors(palette: readonly string[]): { primary: string; accent: string } {
  const valid = palette.filter((color) => PALETTE_COLOR.test(color));
  return { primary: valid[0] ?? DEFAULT_COLORS.primary, accent: valid[1] ?? DEFAULT_COLORS.accent };
}

export function demoBanner(companyName: string): string {
  return `Maquette non contractuelle, préparée sans lien avec ${companyName} pour une démonstration. Les montants affichés sont des prix d’exemple.`;
}

export interface DemoManifest {
  slug: string;
  url: string;
  trade: string;
  company: { name: string };
  colors: { primary: string; accent: string };
  logo: null;
  prices: { label: string };
  banner: string;
  robots: { meta: string; header: string };
  createdAt: string;
  expiresAt: string;
}

export function demoManifest(input: {
  slug: string;
  url: string;
  trade: string;
  companyName: string;
  palette: readonly string[];
  createdAt: string;
  expiresAt: string;
}): DemoManifest {
  return {
    slug: input.slug,
    url: input.url,
    trade: input.trade,
    company: { name: input.companyName },
    colors: demoColors(input.palette),
    logo: null,
    prices: { label: 'prix d’exemple' },
    banner: demoBanner(input.companyName),
    robots: { meta: 'noindex, nofollow', header: 'noindex, nofollow' },
    createdAt: input.createdAt,
    expiresAt: input.expiresAt,
  };
}
