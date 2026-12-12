/**
 * Which companies to source for each trade: NAF codes (main activity) and, for energy trades, the
 * work domains of the ADEME RGE list.
 *
 * Nomenclature: NAF rév. 2 is in force until 31/12/2026; NAF 2025 replaces it on 01/01/2027 (décret
 * n° 2025-736 du 31 juillet 2025). Every unit of the Sirene register then gets a new APE code. The
 * NAF 2025 codes below come from INSEE's correspondence table NAF rév. 2 → NAF 2025 (edition of
 * October 2026). `config.naf.nomenclature` picks the one sent to the API; records are accepted when
 * their code is in either list, so the switch does not drop anyone.
 *
 * `basis`: `reference` for the codes given as indicative in the specification and checked against
 * the nomenclature, `judgement` for trades it did not cover (to be confirmed).
 * RGE domains are the exact values of the field `domaine` of the ADEME dataset (checked 10/12/2026).
 */
import type { TradeId } from '@e3d/core';

export interface TradeTargeting {
  naf: { rev2: readonly string[]; naf2025: readonly string[] };
  /** Values of `domaine` in the ADEME RGE list. Empty: the trade is not sourced from that list. */
  rgeDomains: readonly string[];
  /** Full-text filter for catch-all classes (43.99D holds pool builders among many others). */
  keyword?: string;
  basis: 'reference' | 'judgement';
  note?: string;
}

export const NAF_SOURCE = {
  label: 'INSEE, table de correspondances NAF rév. 2 → NAF 2025 (édition d’octobre 2026)',
  url: 'https://www.insee.fr/fr/information/8617910',
  date: '2026-12-10',
} as const;

const METAL = { rev2: ['43.32B'], naf2025: ['43.32H'] } as const;

export const TARGETING: Readonly<Record<TradeId, TradeTargeting>> = {
  pergola: { naf: METAL, rgeDomains: [], basis: 'reference' },
  carport: { naf: METAL, rgeDomains: [], basis: 'reference' },
  veranda: { naf: METAL, rgeDomains: [], basis: 'reference' },
  cloture: { naf: METAL, rgeDomains: [], basis: 'reference' },
  menuiseries: {
    naf: { rev2: ['43.32A', '43.32B'], naf2025: ['43.32G', '43.32H'] },
    rgeDomains: ['Fenêtres, volets, portes donnant sur l\'extérieur', 'Fenêtres de toit'],
    basis: 'reference',
    note: '43.32B devient 43.32H, sauf la pose de serrures (43.24Y).',
  },
  toiture: {
    naf: { rev2: ['43.91A', '43.91B'], naf2025: ['43.41G', '43.41H'] },
    rgeDomains: ['Isolation des toitures terrasses ou des toitures par l\'extérieur'],
    basis: 'reference',
    note: 'Domaine RGE ajouté par jugement. L’étanchéité de toiture (43.99A) devient 43.41J ; non incluse.',
  },
  pac: {
    naf: { rev2: ['43.22B'], naf2025: ['43.22H'] },
    rgeDomains: ['Pompe à chaleur : chauffage'],
    basis: 'reference',
  },
  climatisation: {
    naf: { rev2: ['43.22B'], naf2025: ['43.22H'] },
    rgeDomains: ['Pompe à chaleur : chauffage'],
    basis: 'reference',
    note: 'Pas de domaine RGE propre à la climatisation : les PAC air/air relèvent du domaine « Pompe à chaleur : chauffage ».',
  },
  terrasse: {
    naf: { rev2: ['81.30Z'], naf2025: ['81.30Y'] },
    rgeDomains: [],
    basis: 'reference',
    note: 'Paysagistes (81.30Z) ; les menuisiers bois (43.32A) posent aussi des terrasses.',
  },
  immobilier: {
    naf: { rev2: ['68.31Z'], naf2025: ['68.31Y'] },
    rgeDomains: [],
    basis: 'reference',
    note: '68.31Z se répartit entre 68.31Y (intermédiation) et 68.32H (évaluation, conseil).',
  },
  photovoltaique: {
    naf: { rev2: ['43.21A'], naf2025: ['43.21G'] },
    rgeDomains: ['Panneaux solaires photovoltaïques'],
    basis: 'judgement',
  },
  piscine: {
    naf: { rev2: ['43.99D'], naf2025: ['42.99Y'] },
    rgeDomains: [],
    keyword: 'piscine',
    basis: 'judgement',
    note: '43.99D est une classe fourre-tout : filtre par mot « piscine ». L’annuaire FPP reste refusé tant que ses conditions de réutilisation ne sont pas vérifiées.',
  },
  extension: {
    naf: { rev2: ['41.20A', '43.99C'], naf2025: ['41.00G', '43.91Y'] },
    rgeDomains: [],
    basis: 'judgement',
  },
  cuisine: {
    naf: { rev2: ['43.32A', '47.59A'], naf2025: ['43.32G', '47.55G'] },
    rgeDomains: [],
    basis: 'judgement',
  },
  'salle-de-bain': {
    naf: { rev2: ['43.22A', '43.33Z'], naf2025: ['43.22G', '43.33Y'] },
    rgeDomains: [],
    basis: 'judgement',
  },
};

const NAF_CODE = /^\d{2}\.\d{2}[A-Z]$/;

export function isNafCode(code: string): boolean {
  return NAF_CODE.test(code);
}

/** Codes to query, in the configured nomenclature. */
export function nafQueryCodes(trade: TradeId, nomenclature: 'rev2' | 'naf2025'): readonly string[] {
  return TARGETING[trade].naf[nomenclature];
}

/** A record matches when its main activity is in either nomenclature's list. */
export function matchesTrade(trade: TradeId, naf: string | null): boolean {
  if (!naf) return false;
  const { rev2, naf2025 } = TARGETING[trade].naf;
  return rev2.includes(naf) || naf2025.includes(naf);
}
