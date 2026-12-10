/**
 * Every address kept has a provenance: it was published as it is (on the company's own site, in the
 * ADEME list, in a declared import) or returned by Dropcontact under strict conditions. No code
 * builds an address from a name (prenom.nom@): a test scans the sources for such constructions.
 *
 * Dropcontact, a fallback for nominative addresses only, is refused for sole traders and for
 * companies under 10 employees, or of unknown size: for a micro-business little present online, a
 * nominative address is the address of a person.
 */
import { judgeEmail } from './email-policy';
import { hostMatches, normalizeDomain, normalizeEmail } from './normalize';

export type ContactOrigin = 'site' | 'ademe-rge' | 'dropcontact' | 'import';
export type Evidence = 'mailto' | 'text' | 'obfuscated' | 'cloudflare' | 'json-ld' | 'dataset' | 'provider' | 'import';

export const SITE_EVIDENCE: readonly Evidence[] = ['mailto', 'text', 'obfuscated', 'cloudflare', 'json-ld'];

/** How the origin is named in the email (« Vos coordonnées proviennent … »). */
export const ORIGIN_PHRASES: Readonly<Record<Exclude<ContactOrigin, 'import'>, string>> = {
  site: 'de votre site internet',
  'ademe-rge': 'de la liste publique des entreprises RGE de l’ADEME',
  dropcontact: 'du service d’enrichissement Dropcontact, à partir des informations publiques de votre entreprise',
};

export interface ContactProvenance {
  origin: ContactOrigin;
  evidence: Evidence;
  /** Page where the address was read (origin `site`). */
  url?: string | null;
}

export interface CompanyFacts {
  domain: string | null;
  soleTrader: boolean | null;
  /** INSEE headcount band (`NN`, `00`, `01`, `02`, `03`, `11`…), null when unknown. */
  headcountBand: string | null;
}

export class ProvenanceError extends Error {
  override name = 'ProvenanceError';
}

/** INSEE bands of fewer than 10 employees (`NN`: no employee). */
const MICRO_BANDS = new Set(['NN', '00', '01', '02', '03']);

export function dropcontactAllowed(company: CompanyFacts): { allowed: true } | { allowed: false; reason: string } {
  if (company.soleTrader !== false) {
    return { allowed: false, reason: company.soleTrader ? 'entrepreneur individuel' : 'forme juridique inconnue' };
  }
  if (company.headcountBand === null || MICRO_BANDS.has(company.headcountBand)) {
    return { allowed: false, reason: company.headcountBand === null ? 'effectif inconnu' : 'moins de 10 salariés' };
  }
  return { allowed: true };
}

/** Throws unless the address may be kept with this provenance. */
export function assertProvenance(email: string, provenance: ContactProvenance, company: CompanyFacts): void {
  const normal = normalizeEmail(email);
  if (normal === null) throw new ProvenanceError('Adresse invalide.');
  switch (provenance.origin) {
    case 'site': {
      if (!SITE_EVIDENCE.includes(provenance.evidence)) throw new ProvenanceError('Preuve de lecture sur le site absente.');
      if (!provenance.url || company.domain === null) throw new ProvenanceError('Page source ou domaine de l’entreprise absent.');
      let host: string | null = null;
      try {
        const url = new URL(provenance.url);
        host = url.protocol === 'https:' || url.protocol === 'http:' ? normalizeDomain(url.hostname) : null;
      } catch {
        host = null;
      }
      if (host === null || !hostMatches(host, company.domain)) {
        throw new ProvenanceError('L’adresse doit avoir été lue sur le site de l’entreprise elle-même.');
      }
      const verdict = judgeEmail({ email: normal, siteDomain: company.domain });
      if (!verdict.ok) throw new ProvenanceError(`Adresse refusée (${verdict.reason}).`);
      return;
    }
    case 'ademe-rge':
      if (provenance.evidence !== 'dataset') throw new ProvenanceError('Une adresse de la liste RGE vient du jeu de données.');
      return;
    case 'import':
      if (provenance.evidence !== 'import') throw new ProvenanceError('Une adresse importée garde la preuve de son import.');
      return;
    case 'dropcontact': {
      if (provenance.evidence !== 'provider') throw new ProvenanceError('Une adresse Dropcontact vient du fournisseur.');
      const gate = dropcontactAllowed(company);
      if (!gate.allowed) throw new ProvenanceError(`Dropcontact refusé : ${gate.reason}.`);
      return;
    }
    default:
      throw new ProvenanceError('Origine non autorisée : aucune adresse n’est reconstituée.');
  }
}
