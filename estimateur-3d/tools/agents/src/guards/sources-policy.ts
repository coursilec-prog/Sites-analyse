/**
 * Where prospect data may come from.
 *
 * Allowed: the ADEME list of RGE companies (Licence Ouverte 2.0), the API Recherche d'entreprises,
 * Google Places through its official API (not connected), imports of existing lists with a declared
 * source, and the prospect's own website.
 *
 * Refused, whatever the job: directories (database right of their producer: PagesJaunes and the like,
 * company-data sites), LinkedIn and the other social networks (their terms forbid scraping), Google
 * Maps pages (only the Places API is allowed), and the swimming-pool federation directory until its
 * reuse terms are checked.
 */
import { hostMatches, normalizeDomain } from './normalize';

export class ForbiddenSourceError extends Error {
  override name = 'ForbiddenSourceError';
}

const DIRECTORY = 'annuaire : droit sui generis du producteur de la base de données, extraction interdite';
const SOCIAL = 'réseau social : ses conditions interdisent les robots et l’extraction';

const FORBIDDEN_HOSTS: Readonly<Record<string, string>> = {
  'pagesjaunes.fr': DIRECTORY,
  'pagesblanches.fr': DIRECTORY,
  '118712.fr': DIRECTORY,
  '118000.fr': DIRECTORY,
  'societe.com': DIRECTORY,
  'pappers.fr': DIRECTORY,
  'verif.com': DIRECTORY,
  'manageo.fr': DIRECTORY,
  'infogreffe.fr': DIRECTORY,
  'kompass.com': DIRECTORY,
  'europages.fr': DIRECTORY,
  'europages.com': DIRECTORY,
  'cylex-france.fr': DIRECTORY,
  'cylex.fr': DIRECTORY,
  'hoodspot.fr': DIRECTORY,
  'justacote.com': DIRECTORY,
  'mappy.com': DIRECTORY,
  'yelp.fr': DIRECTORY,
  'yelp.com': DIRECTORY,
  'houzz.fr': DIRECTORY,
  'habitatpresto.com': DIRECTORY,
  'travaux.com': DIRECTORY,
  'quotatis.fr': DIRECTORY,
  'starofservice.com': DIRECTORY,
  // The public website of the company register: use its API (recherche-entreprises.api.gouv.fr) instead.
  'annuaire-entreprises.data.gouv.fr': 'site de consultation : passer par l’API Recherche d’entreprises',
  'propiscines.fr': 'annuaire professionnel : conditions de réutilisation non vérifiées',
  'linkedin.com': SOCIAL,
  'lnkd.in': SOCIAL,
  'facebook.com': SOCIAL,
  'fb.com': SOCIAL,
  'instagram.com': SOCIAL,
  'maps.google.com': 'Google Maps : seule l’API Places est autorisée',
  'maps.app.goo.gl': 'Google Maps : seule l’API Places est autorisée',
};

const FORBIDDEN_WORDS = /annuaire|directory|pages-?jaunes|linkedin/i;

/** Why a URL or host may not be used as a data source, or null when it may. */
export function forbiddenSourceReason(urlOrHost: string): string | null {
  const host = normalizeDomain(urlOrHost);
  if (host === null) return 'adresse de source invalide';
  for (const [forbidden, reason] of Object.entries(FORBIDDEN_HOSTS)) {
    if (hostMatches(host, forbidden)) return reason;
  }
  if (/^(?:[a-z0-9-]+\.)*google\.[a-z.]+$/.test(host)) {
    let path = '';
    try {
      path = new URL(/^[a-z]+:\/\//i.test(urlOrHost) ? urlOrHost : `https://${urlOrHost}`).pathname;
    } catch {
      path = '';
    }
    if (path.startsWith('/maps')) return 'Google Maps : seule l’API Places est autorisée';
  }
  if (FORBIDDEN_WORDS.test(host)) return DIRECTORY;
  return null;
}

export function assertAllowedSource(urlOrHost: string, context: string): void {
  const reason = forbiddenSourceReason(urlOrHost);
  if (reason !== null) throw new ForbiddenSourceError(`Source refusée (${context}) : ${reason}.`);
}

/** Sources of companies the pipeline knows, with the host it reads. */
export const KNOWN_SOURCES = {
  'ademe-rge': { host: 'data.ademe.fr' },
  'recherche-entreprises': { host: 'recherche-entreprises.api.gouv.fr' },
  'google-places': { host: 'places.googleapis.com' },
} as const;

export type SourceName = keyof typeof KNOWN_SOURCES | 'import';

/**
 * Checks the source declared for an imported list: a known source, or a free-text origin that does
 * not name a forbidden one (« salon professionnel 2026 », « fichier de clients »).
 */
export function assertImportSource(declared: string): void {
  const text = declared.trim();
  if (text.length < 3) throw new ForbiddenSourceError('Import refusé : la source de la liste doit être déclarée.');
  if (FORBIDDEN_WORDS.test(text) || /pages\s*jaunes|soci[ée]t[ée]\.com|pappers|kompass|118\s?712|facebook|instagram|google\s*maps/i.test(text)) {
    throw new ForbiddenSourceError(`Import refusé : la source déclarée (« ${text.slice(0, 60)} ») est une source interdite.`);
  }
}
