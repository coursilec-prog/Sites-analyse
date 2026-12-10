/**
 * Shared data of the unit tests. The « completed » configuration is entirely fictitious: names
 * that cannot be real, `.example` addresses, a telephone number of the range reserved for fiction.
 */
import siteConfig from '../site.config';
import { buildSite, type BuiltSite } from '../src/build';
import type { SiteConfig } from '../src/config';

export const NOW = new Date('2026-12-10T09:30:00Z');
export const LOCAL_DEMOS = { kind: 'local', port: 5999 } as const;

export function clone<T>(value: T): T {
  return structuredClone(value);
}

/** Every value decided, except the domain and the address, which stay `.example` (two blockers left). */
export function completedConfig(): SiteConfig {
  const config = clone(siteConfig);
  config.brand = { name: 'Estimateur 3D Premium', provisional: false };
  config.publisher = {
    name: 'Dominique Fictif',
    registration: 'Registre fictif des tests, numéro 000000000',
    registrationDate: '01/01/2026',
    address: '1 rue de l’Exemple, 00000 Nulle-Part',
    vat: 'Mention fictive pour les tests',
    publicationDirector: 'Dominique Fictif',
    host: 'Hébergeur Fictif, 2 rue de l’Exemple, 00000 Nulle-Part, 01 99 00 00 01',
  };
  config.offer.updates = { priceHT: 90, per: 'heure' };
  config.offer.deliveryTime = 'trois semaines après réception des éléments';
  config.offer.redesignCreditDays = 60;
  config.contactForm.endpoint = '/api/contact';
  config.legal.reviewedAt = '2026-12-01';
  config.legal.fields = {
    'email de contact de l’éditeur': 'contact@estimateur-3d.example',
    'représentant de l’éditeur dans l’Union européenne, si le juriste le juge nécessaire': 'Aucun (fictif).',
    'source précise des adresses de prospection': 'Source fictive des tests.',
    'outils utilisés par l’éditeur (envoi des emails, prise de rendez-vous, hébergement du site) et pays de traitement': 'Outils fictifs.',
    'garanties encadrant le traitement des données en Géorgie': 'Garanties fictives.',
    'traceurs du site de vente, ou confirmation qu’il n’y en a aucun': 'Aucun traceur.',
    'mention de facture relative à la TVA, validée par un comptable': 'Mention fictive.',
    'moyen de paiement exact et coordonnées bancaires': 'Virement, coordonnées fictives.',
    'délai de paiement, pénalités de retard et indemnité de recouvrement': 'Délai fictif.',
    'modalités et délai d’acceptation de la livraison': 'Modalités fictives.',
    'clause de limitation de responsabilité, à rédiger par le juriste': 'Clause fictive.',
    'droit applicable': 'Droit fictif.',
    'tribunal compétent': 'Tribunal fictif.',
  };
  config.demos.urls = {
    'demo-pergola': 'https://demo-pergola.estimateur-3d.example',
    'demo-carport': 'https://demo-carport.estimateur-3d.example',
    'demo-veranda': 'https://demo-veranda.estimateur-3d.example',
    'demo-cloture': 'https://demo-cloture.estimateur-3d.example',
  };
  return config;
}

let draft: Promise<BuiltSite> | null = null;

/** The draft of the real configuration, built once per test file. */
export function draftSite(): Promise<BuiltSite> {
  draft ??= buildSite(siteConfig, { mode: 'draft', demos: LOCAL_DEMOS, now: NOW });
  return draft;
}
