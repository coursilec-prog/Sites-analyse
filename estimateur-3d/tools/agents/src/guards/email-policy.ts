/**
 * Which published address to use.
 *
 * - Generic addresses come first (contact@, info@…): they reach the business, not a person.
 * - Role addresses that are not meant for commercial contact (noreply, dpo, compta, rh…) are never used.
 * - When the address was found on a website, it must belong to that website's domain or to a webmail
 *   provider (common for craftsmen); an address of a third-party domain (web agency, platform, a trap
 *   in the page) is refused.
 * - Nominative addresses are only kept when published as they are; none is ever rebuilt from a name
 *   (see `provenance.ts`).
 */
import { hostMatches, normalizeDomain, normalizeEmail } from './normalize';

export type EmailKind = 'generic' | 'nominative' | 'unknown';

/** Local parts of business mailboxes, without accents or separators. */
const GENERIC = new Set([
  'contact', 'contacts', 'info', 'infos', 'information', 'informations', 'accueil', 'bonjour', 'hello', 'salut',
  'commercial', 'commerciale', 'commerce', 'vente', 'ventes', 'devis', 'secretariat', 'administration',
  'direction', 'gerance', 'agence', 'atelier', 'bureau', 'bureaux', 'entreprise', 'societe', 'mail', 'email',
  'courrier', 'renseignement', 'renseignements', 'demande', 'demandes', 'projet', 'projets', 'showroom',
  'magasin', 'boutique', 'office', 'service', 'serviceclient', 'clients', 'client', 'sav', 'planning', 'chantier',
  'chantiers', 'technique', 'etudes', 'location', 'gestion', 'transaction', 'immobilier', 'rdv',
]);

/** Role addresses never used for prospecting. */
const UNSUITABLE = new Set([
  'noreply', 'donotreply', 'nepasrepondre', 'nereplypas', 'postmaster', 'abuse', 'hostmaster', 'webmaster',
  'mailerdaemon', 'root', 'dpo', 'rgpd', 'privacy', 'gdpr', 'cnil', 'jobs', 'job', 'emploi', 'recrutement',
  'candidature', 'candidatures', 'rh', 'compta', 'comptabilite', 'facturation', 'factures', 'paie', 'juridique',
  'legal', 'presse', 'newsletter', 'unsubscribe', 'desinscription', 'admin', 'test', 'exemple', 'example',
]);

/** Words that name a business rather than a person, when they appear in a local part. */
const BUSINESS_WORDS = [
  'menuiserie', 'menuisier', 'alu', 'pvc', 'bois', 'metal', 'serrurerie', 'veranda', 'pergola', 'carport', 'cloture',
  'portail', 'store', 'fermeture', 'renovation', 'habitat', 'maison', 'batiment', 'construction', 'construct',
  'energie', 'energies', 'solaire', 'climatisation', 'clim', 'chauffage', 'thermique', 'plomberie', 'electricite',
  'isolation', 'toiture', 'couverture', 'charpente', 'paysage', 'jardin', 'piscine', 'terrasse', 'cuisine', 'bain',
  'immo', 'immobilier', 'sarl', 'sas', 'eurl', 'ets', 'entreprise', 'groupe', 'services', 'concept', 'design',
];

/** Consumer mailbox providers: an address there is fine, the domain as a whole is never a company. */
const WEBMAIL = new Set([
  'gmail.com', 'googlemail.com', 'orange.fr', 'wanadoo.fr', 'free.fr', 'sfr.fr', 'neuf.fr', 'cegetel.net',
  'laposte.net', 'hotmail.fr', 'hotmail.com', 'live.fr', 'live.com', 'outlook.fr', 'outlook.com', 'msn.com',
  'yahoo.fr', 'yahoo.com', 'ymail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'aol.fr', 'bbox.fr',
  'numericable.fr', 'club-internet.fr', 'aliceadsl.fr', 'gmx.fr', 'gmx.com', 'protonmail.com', 'proton.me',
  'mailo.com', 'netcourrier.com', 'sfr.com',
]);

/** Domains that only appear in examples, placeholders or tooling, never a real contact. */
const PLACEHOLDER_DOMAINS = [
  'example.com', 'example.org', 'example.net', 'domain.com', 'domaine.com', 'domaine.fr', 'votredomaine.fr',
  'votre-domaine.fr', 'email.com', 'mail.com', 'test.com', 'sentry.io', 'sentry.wixpress.com', 'wixpress.com',
  'sentry-next.wixpress.com', 'wix.com', 'jimdo.com', 'godaddy.com', 'squarespace.com', 'shopify.com',
];

function compact(local: string): string {
  return local.normalize('NFD').replace(/\p{M}/gu, '').replace(/[._-]/g, '');
}

export function isWebmailDomain(domainOrEmail: string): boolean {
  const domain = normalizeDomain(domainOrEmail);
  return domain !== null && WEBMAIL.has(domain);
}

export function isPlaceholderDomain(domain: string): boolean {
  return PLACEHOLDER_DOMAINS.some((placeholder) => hostMatches(domain, placeholder));
}

export function isUnsuitableRole(email: string): boolean {
  const normal = normalizeEmail(email);
  if (!normal) return true;
  return UNSUITABLE.has(compact(normal.slice(0, normal.indexOf('@'))));
}

export function classifyEmail(email: string): EmailKind {
  const normal = normalizeEmail(email);
  if (!normal) return 'unknown';
  const local = normal.slice(0, normal.indexOf('@'));
  if (GENERIC.has(compact(local))) return 'generic';
  const tokens = local.split(/[._-]+/).filter(Boolean);
  if (tokens.some((token) => GENERIC.has(token))) return 'generic';
  // Whole tokens for every business word; inside a token only for long words (a surname such as
  // « Dubois » must not read as the word « bois »).
  const joined = compact(local);
  if (BUSINESS_WORDS.some((word) => tokens.includes(word) || (word.length >= 7 && joined.includes(word)))) return 'generic';
  if (tokens.length >= 2 && tokens.every((token) => /^\p{L}+$/u.test(token))) return 'nominative';
  if (/^\p{L}\.?\p{L}{2,}$/u.test(local) && tokens.length === 2) return 'nominative';
  return 'unknown';
}

export interface EmailCandidate {
  email: string;
  /** Domain of the website the address was found on (`null` for a dataset). */
  siteDomain: string | null;
}

export type EmailVerdict =
  | { ok: true; email: string; kind: EmailKind; score: number; webmail: boolean }
  | { ok: false; email: string; reason: 'invalid' | 'placeholder' | 'role' | 'third-party-domain' };

/**
 * Judges one candidate. Score: 100 generic on the company's domain, 80 generic on a webmail,
 * 60 unknown on the domain, 50 nominative on the domain, 40 unknown on a webmail, 30 nominative on a webmail.
 */
export function judgeEmail(candidate: EmailCandidate): EmailVerdict {
  const normal = normalizeEmail(candidate.email);
  if (!normal) return { ok: false, email: candidate.email, reason: 'invalid' };
  const domain = normal.slice(normal.indexOf('@') + 1);
  if (isPlaceholderDomain(domain)) return { ok: false, email: normal, reason: 'placeholder' };
  if (isUnsuitableRole(normal)) return { ok: false, email: normal, reason: 'role' };
  const webmail = isWebmailDomain(domain);
  if (candidate.siteDomain !== null && !webmail && !hostMatches(domain, candidate.siteDomain)) {
    return { ok: false, email: normal, reason: 'third-party-domain' };
  }
  const kind = classifyEmail(normal);
  const table: Record<EmailKind, [number, number]> = { generic: [100, 80], unknown: [60, 40], nominative: [50, 30] };
  const [own, mail] = table[kind];
  return { ok: true, email: normal, kind, score: webmail ? mail : own, webmail };
}

/** Accepted candidates, best first (ties keep the order of discovery). */
export function rankEmails(candidates: readonly EmailCandidate[]): Extract<EmailVerdict, { ok: true }>[] {
  const seen = new Set<string>();
  const accepted: Extract<EmailVerdict, { ok: true }>[] = [];
  for (const candidate of candidates) {
    const verdict = judgeEmail(candidate);
    if (!verdict.ok || seen.has(verdict.email)) continue;
    seen.add(verdict.email);
    accepted.push(verdict);
  }
  return accepted.map((verdict, index) => ({ verdict, index })).sort((a, b) => b.verdict.score - a.verdict.score || a.index - b.index).map(({ verdict }) => verdict);
}
