/**
 * Outils d'écriture des templates de la famille Extérieur.
 * Les prix du brief sont des valeurs de marché TTC : ils sont convertis ici en HT avec le taux
 * de TVA de la source, et chaque entrée garde le montant TTC d'origine dans le libellé de sa source.
 */
import { typo } from '../../src/i18n/typo';
import { roundCents } from '../../src/money';
import type { ClientConfig, FieldDef, FieldOption, PriceEntry, PriceUnit, Source, TradeId } from '../../src/schema';

/** Date du brief : sert de date de relevé quand la source n'est pas datée. */
export const BRIEF_DATE = '2026-12-10';
export const TEMPLATE_VERSION = '2.0.0';

export const SOURCES = {
  // (J) « Quelle Énergie (2026) » : année seule dans le brief, datée au 1er janvier 2026.
  quelleEnergie: {
    label: 'Quelle Énergie, prix 2026',
    url: 'https://www.quelleenergie.fr/pergola-bioclimatique/prix',
    date: '2026-01-01',
  },
  infoFrPergola: { label: 'info.fr, pergola (TTC à 20 %, base 16 m²)', url: 'https://info.fr/pergola/', date: BRIEF_DATE },
  infoFrVeranda: { label: 'info.fr, véranda', url: 'https://info.fr/veranda/', date: BRIEF_DATE },
  infoFrCloture: { label: 'info.fr, portail et clôture (TTC à 10 %)', url: 'https://info.fr/portail-cloture/', date: BRIEF_DATE },
  infoFrMethode: { label: 'info.fr, repère de méthode (taux horaire moyen national)', url: 'https://info.fr/pergola/', date: BRIEF_DATE },
  // (J) « marché 2025 » : daté au 1er janvier 2025. TTC à 10 % (EstimPro divisait par 1,10).
  estimPro: { label: 'Repli historique EstimPro (« marché 2025 », TTC à 10 %)', date: '2025-01-01' },
  abcTravaux: {
    label: 'abctravaux, carport 2 voitures (27/11/2026, environ 30 m², TTC à 20 %)',
    url: 'https://abctravaux.org/carport-2-voitures/',
    date: '2026-11-27',
  },
  construires: {
    label: 'Construires, prix véranda 2026 (31/10/2026, TTC à 20 %)',
    url: 'https://www.construires.fr/veranda-prix-2026-aluminium-bois-acier/',
    date: '2026-10-31',
  },
  queChoisirTaxe: {
    label: "Que Choisir, taxe d'aménagement 2026",
    url: 'https://www.quechoisir.org/actualite-piscine-abri-de-jardin-la-taxe-d-amenagement-baisse-en-2026-n174050/',
    date: '2026-01-01',
  },
  bofipAnnexe: {
    label: 'BOFiP BOI-ANNX-000208',
    url: 'https://bofip.impots.gouv.fr/bofip/1735-PGP.html/identifiant=BOI-ANNX-000208-20240731',
    date: '2024-07-31',
  },
  bofipTauxReduit: {
    label: 'BOFiP BOI-TVA-LIQ-30-20-90-20 du 09/09/2026',
    url: 'https://bofip.impots.gouv.fr/bofip/1666-PGP.html/identifiant=BOI-TVA-LIQ-30-20-90-20-20260909',
    date: '2026-09-09',
  },
  brief: { label: 'Hypothèse par défaut de l’outil (10/12/2026)', date: BRIEF_DATE },
} as const satisfies Record<string, Source>;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function withDetail(source: Source, detail: string): Source {
  return { ...source, label: `${source.label} : ${detail}` };
}

/**
 * Prix de marché TTC converti en HT avec le taux de la source. `detail` rappelle le montant TTC d'origine.
 * Le HT est arrondi au centime. Une fourchette se lit en son milieu : quand le milieu des bornes arrondies
 * tombe sur un autre centime que le milieu exact (500–1 500 € TTC lu 833,34 € HT, soit 1 000,01 € TTC),
 * les bornes gardent le dixième de centime.
 */
export function fromTTC(
  valueTTC: number | [number, number],
  vatRate: number,
  unit: PriceUnit,
  source: Source,
  detail: string,
  divisor = 1,
): PriceEntry {
  const exact = (value: number): number => value / (1 + vatRate) / divisor;
  let value: number | [number, number];
  if (typeof valueTTC === 'number') value = round2(exact(valueTTC));
  else {
    const [low, high] = [exact(valueTTC[0]), exact(valueTTC[1])];
    const cents: [number, number] = [round2(low), round2(high)];
    value = roundCents((cents[0] + cents[1]) / 2) === roundCents((low + high) / 2) ? cents : [round3(low), round3(high)];
  }
  return { value, unit, source: withDetail(source, detail), calibrated: false };
}

/** Valeur déjà hors taxes (taux horaire, pourcentage, valeur forfaitaire légale). */
export function direct(value: number | [number, number], unit: PriceUnit, source: Source, detail: string): PriceEntry {
  return { value, unit, source: withDetail(source, detail), calibrated: false };
}

/**
 * Entrée à 0 : aucun repère de prix dans les sources du brief. Le poste reste « non chiffré »
 * (ou le coefficient neutre) tant que le client ne l'a pas calibré : aucune valeur n'est inventée.
 */
export function uncosted(unit: PriceUnit, what: string): PriceEntry {
  return {
    value: 0,
    unit,
    source: withDetail(SOURCES.brief, `aucun repère de prix pour ${what} ; valeur à 0, à calibrer avec le client`),
    calibrated: false,
  };
}

export function option(id: string, label: string, badge?: string): FieldOption {
  return badge ? { id, label, badge } : { id, label };
}

export const GAMME_OPTIONS: FieldOption[] = [
  option('essentiel', 'Essentiel'),
  option('confort', 'Confort'),
  option('premium', 'Premium'),
];

export function gammeField(overrides: Partial<FieldDef> = {}): FieldDef {
  return {
    id: 'gamme',
    type: 'cards',
    label: 'Quelle gamme ?',
    required: true,
    options: GAMME_OPTIONS,
    default: 'confort',
    affects: ['price'],
    ...overrides,
  };
}

export function ralField(overrides: Partial<FieldDef> = {}): FieldDef {
  return {
    id: 'ral',
    type: 'color',
    label: 'Quelle couleur ?',
    help: 'Rendu indicatif des couleurs.',
    required: true,
    options: [
      option('ral-7016', 'Gris anthracite (RAL 7016)'),
      option('ral-9016', 'Blanc (RAL 9016)'),
      option('ral-9005', 'Noir (RAL 9005)'),
      option('ral-1015', 'Ivoire clair (RAL 1015)'),
      option('imitation-bois', 'Imitation bois'),
      option('autre-ral', 'Autre RAL'),
    ],
    default: 'ral-7016',
    affects: ['scene'],
    ...overrides,
  };
}

export function postcodeField(help = "Sert à vérifier la zone d'intervention et à ajuster le prix."): FieldDef {
  return { id: 'cp', type: 'postcode', label: 'Code postal du chantier', help, required: true, affects: ['price', 'legal', 'score'] };
}

/** (J) Champ ajouté au brief : tranche le seuil d'urbanisme de 20 à 40 m². */
export function zoneUrbaineField(): FieldDef {
  return {
    id: 'zoneUrbaine',
    type: 'cards',
    label: "Votre terrain est-il en zone urbaine d'un PLU ?",
    help: 'Votre mairie peut vous le confirmer. Dans le doute, nous retenons la règle la plus stricte.',
    required: false,
    options: [option('oui', 'Oui'), option('non', 'Non'), option('ne-sait-pas', 'Je ne sais pas')],
    default: 'ne-sait-pas',
    affects: ['legal'],
  };
}

export function logementField(): FieldDef {
  return {
    id: 'logementPlus2Ans',
    type: 'toggle',
    label: 'Votre logement est-il achevé depuis plus de 2 ans ?',
    help: 'La réponse détermine le taux de TVA.',
    required: true,
    affects: ['vat'],
  };
}

export function delaiField(): FieldDef {
  return {
    id: 'delai',
    type: 'cards',
    label: 'Quand souhaitez-vous réaliser ce projet ?',
    required: true,
    options: [
      option('moins-3-mois', 'Dans moins de 3 mois'),
      option('3-6-mois', 'Dans 3 à 6 mois'),
      option('plus-6-mois', 'Dans plus de 6 mois'),
    ],
    affects: ['score'],
  };
}

export function contactField(): FieldDef {
  return {
    id: 'contact',
    type: 'contact',
    label: 'Vos coordonnées',
    help: "Elles servent uniquement à vous envoyer l'estimation et à vous recontacter.",
    required: true,
    affects: [],
  };
}

/** Table de champs indexée par id (l'id de chaque champ est sa clé). */
export function fieldMap(fields: FieldDef[]): Record<string, FieldDef> {
  return Object.fromEntries(fields.map((field) => [field.id, field]));
}

const TEXT_KEYS = new Set(['label', 'help', 'title', 'cta', 'badge', 'note', 'name', 'legalName']);

/** Applique la typographie française à tous les textes affichables d'une config. */
export function withFrenchTypography<T>(node: T, key?: string): T {
  if (typeof node === 'string') return (key !== undefined && TEXT_KEYS.has(key) ? typo(node) : node) as T;
  if (Array.isArray(node)) return node.map((item) => withFrenchTypography(item, key)) as T;
  if (node !== null && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [childKey, value] of Object.entries(node)) out[childKey] = withFrenchTypography(value, childKey);
    return out as T;
  }
  return node;
}

/** JSON stable, espaces insécables écrites en séquences d'échappement pour rester visibles. */
export function toConfigJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2).replace(/\u00a0/g, '\\u00a0').replace(/\u202f/g, '\\u202f')}\n`;
}

/**
 * Config de démonstration : entreprise visiblement fictive, aucun secret, aucune preuve sociale.
 * (J) Coefficients régionaux d'exemple tirés du repère info.fr (56 €/h à Paris et 40 €/h dans le Cantal,
 * pour 45 €/h en moyenne) ; `serviceArea` vide = toute la France.
 */
export function demoClient(trade: TradeId): ClientConfig {
  const host = 'estimation.entreprise-demo.example';
  return {
    schemaVersion: 2,
    clientId: `demo-${trade}`,
    trade,
    templateVersion: TEMPLATE_VERSION,
    brand: {
      name: 'Entreprise Démo',
      legalName: 'Entreprise Démo SARL, société fictive',
      colors: { primary: '#1F3A5F', accent: '#C2571A', bg: '#FFFFFF', ink: '#1A1F29' },
      poweredBy: true,
    },
    contact: { email: 'contact@entreprise-demo.example' },
    legal: {
      siret: '000 000 000 00000',
      legalNoticeUrl: `https://${host}/mentions-legales`,
      privacyPolicyUrl: `https://${host}/confidentialite`,
      retentionMonths: 36,
    },
    flags: {
      franceRenov: false,
      credit: { mode: 'none' },
      phoneOptIn: true,
      newsletterOptIn: false,
      showPriceBeforeContact: true,
      hidePrice: false,
    },
    grid: {},
    options: [],
    regions: {
      mode: 'department',
      coefficients: { '15': 0.89, '75': 1.24 },
      serviceArea: [],
      outOfArea: 'flag-lead',
    },
    range: { low: -0.05, high: 0.15 },
    leads: {
      recipients: ['demandes@entreprise-demo.example'],
      channel: 'resend',
      // Off by default: the confirmation writes to an address typed by a visitor (opt-in per client).
      confirmationToProspect: false,
    },
    domain: { host, embedOrigins: ['https://www.entreprise-demo.example'] },
    // Clé de site de test documentée par Cloudflare (réussit toujours, widget visible) : jamais en production.
    turnstile: { siteKey: '1x00000000000000000000AA' },
    analytics: 'none',
    dates: { gridValidFrom: BRIEF_DATE, reviewedAt: BRIEF_DATE },
  };
}
