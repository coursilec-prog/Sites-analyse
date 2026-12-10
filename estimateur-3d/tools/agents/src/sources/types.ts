import { normalizeDomain } from '../guards/normalize';
import { forbiddenSourceReason } from '../guards/sources-policy';

/** A company as the sources describe it, minimised: no phone, no leader name, no coordinates. */
export interface SourcedCompany {
  siren: string;
  siret: string | null;
  name: string;
  naf: string | null;
  department: string | null;
  postcode: string | null;
  city: string | null;
  website: string | null;
  websiteSource: 'ademe-rge' | 'google-places' | null;
  legalForm: string | null;
  headcountBand: string | null;
  soleTrader: boolean | null;
  /** All leaders are natural persons (no holding company): a sign of an owner-managed business. */
  ownerManaged: boolean | null;
  rge: boolean;
  /** Address published in the dataset itself (ADEME list), kept with that provenance. */
  datasetEmail: string | null;
  active: boolean;
  source: 'ademe-rge' | 'recherche-entreprises';
}

export type WebsiteVerdict = { website: string; domain: string } | { website: null; reason: string };

/**
 * Cleans a website field: http(s) only, a real domain, never a directory, a social network page or
 * a map. Keeps the path (a site may live under one) and drops query and fragment.
 */
export function normalizeWebsite(raw: string | null | undefined): WebsiteVerdict {
  const text = (raw ?? '').trim();
  if (!text) return { website: null, reason: 'absent' };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return { website: null, reason: 'invalide' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { website: null, reason: 'protocole refusé' };
  if (url.username || url.password || url.port) return { website: null, reason: 'adresse inhabituelle' };
  const domain = normalizeDomain(url.hostname);
  if (domain === null) return { website: null, reason: 'invalide' };
  const forbidden = forbiddenSourceReason(url.href);
  if (forbidden !== null) return { website: null, reason: `source interdite (${forbidden})` };
  const path = url.pathname === '/' ? '/' : url.pathname.replace(/\/+$/, '/');
  return { website: `${url.protocol}//${url.hostname.toLowerCase()}${path}`, domain };
}
