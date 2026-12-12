/**
 * Bloc « énergie » d'une estimation : puissance recommandée, aides estimées, reste à charge,
 * économies et retour sur investissement. Le module métier rend un brouillon ; le moteur le
 * complète avec la fourchette de prix finale (reste à charge, retour sur investissement).
 */
import type { AidEstimate } from './aids';
import { cumulate, scheduleDateOf } from './aids';
import type { EstimateRange, EstimateStatus } from './estimate';
import { frEnergie } from './i18n/fr-energie';
import type { ISODate, Source } from './schema';

/**
 * Hypothèses d'économies de la famille : prix des énergies sourcés et datés (PAC ; le photovoltaïque
 * reprend le prix de l'électricité et sa source).
 */
export const PAC_SAVINGS = {
  scop: 2.9,
  electricityPrice: 0.2001,
  gasPrice: 0.169,
  gasBoilerEfficiency: 0.92,
  margin: 0.15,
} as const;

export const SAVINGS_SOURCES: Source[] = [
  {
    label: 'Selectra, prix d’une pompe à chaleur : hypothèse de SCOP de 2,9 et rendement de chaudière gaz de 92 % (ADEME)',
    url: 'https://selectra.info/energie/renovation-energetique/pompe-a-chaleur/prix',
    date: '2026-12-09',
  },
  {
    label: 'Selectra, tarif réglementé (Tarif Bleu) option Base 6 kVA au 1er août 2026, délibération de la CRE du 15/07/2026 : 0,2001 € le kWh',
    url: 'https://selectra.info/energie/actualites/marche/nouveaux-prix-electricite-tarif-bleu-1er-aout-2026',
    date: '2026-07-17',
  },
  {
    label: 'Selectra, prix repère de vente du gaz de la CRE pour décembre 2026 (chauffage) : 0,169 € le kWh',
    url: 'https://selectra.info/energie/guides/tarifs/gaz/evolution',
    date: '2026-11-19',
  },
];

export interface EnergySizing {
  label: string;
  unit: string;
  /** Valeur centrale et fourchette, déjà arrondies pour l'affichage. */
  value: number;
  low: number;
  high: number;
  /** Hypothèses affichées avec le résultat. */
  assumptions: string[];
  sources: Source[];
}

export interface EnergySavings {
  /** Économies annuelles estimées, en euros TTC. */
  low: number;
  high: number;
  assumptions: string[];
  sources: Source[];
}

export interface EnergyDraft {
  sizing: EnergySizing | null;
  /** Pourquoi la puissance n'est pas calculée. */
  sizingNote: string | null;
  /** Titre du bloc quand la puissance n'est pas calculée (sinon `sizing.label`). */
  sizingTitle?: string;
  aids: AidEstimate[];
  /** Titre du bloc des aides, quand il diffère du titre commun. */
  aidsTitle?: string;
  /** Textes du bloc aides : dispositif suivant, alternative non cumulable, conditions communes. */
  aidNotes: string[];
  savings: EnergySavings | null;
  /** Pourquoi les économies ne sont pas calculées. */
  savingsNote: string | null;
}

export interface EnergyOutcome extends EnergyDraft {
  /** Total des aides chiffrées et cumulables ; null si aucune aide n'est chiffrée. */
  aidsTotal: number | null;
  /** Aides chiffrées mais laissées hors du total parce qu'incompatibles avec une aide retenue. */
  excludedAidIds: string[];
  /** Fourchette TTC moins les aides ; null quand elle n'est pas établie (jamais nulle ni négative). */
  netCost: { low: number; high: number } | null;
  netCostNote: string | null;
  /** Retour sur investissement en années ; null sans montant à amortir ou sans économies. */
  payback: { low: number; high: number } | null;
  /**
   * Montant amorti par les économies : le reste à charge, ou l'estimation des travaux quand aucune
   * aide n'est chiffrée. `partial` : des postes chiffrés par l'entreprise n'y sont pas comptés.
   */
  paybackBasis: { kind: 'net-cost' | 'price'; low: number; high: number; partial: boolean } | null;
  /** Date du barème des aides chiffrées (mention « barème en vigueur au … ») ; null si aucune. */
  aidsScheduleDate: ISODate | null;
}

/** Complète le brouillon du module avec la fourchette finale de l'estimation. */
export function finalizeEnergy(draft: EnergyDraft, range: EstimateRange, status: EstimateStatus): EnergyOutcome {
  const { kept, dropped, total } = cumulate(draft.aids);
  const aidsScheduleDate = scheduleDateOf(kept);
  let netCost: EnergyOutcome['netCost'] = null;
  let netCostNote: string | null = null;
  if (total === null) {
    netCostNote = null;
  } else if (status === 'quote-only') {
    netCostNote = frEnergie.aids.netCostQuoteOnly;
  } else {
    const low = range.lowTTC - total;
    const high = range.highTTC - total;
    if (low <= 0) netCostNote = frEnergie.aids.netCostUnsettled;
    else {
      netCost = { low, high };
      netCostNote = status === 'partial' ? frEnergie.aids.netCostPartial : frEnergie.aids.netCostBasis;
    }
  }
  // Sans aide chiffrée, c'est l'estimation des travaux qui s'amortit (jamais quand le prix est « sur devis »).
  const partial = status === 'partial';
  let paybackBasis: EnergyOutcome['paybackBasis'] = null;
  if (netCost) paybackBasis = { kind: 'net-cost', ...netCost, partial };
  else if (total === null && status !== 'quote-only' && range.lowTTC > 0) {
    paybackBasis = { kind: 'price', low: range.lowTTC, high: range.highTTC, partial };
  }
  let payback: EnergyOutcome['payback'] = null;
  const savings = draft.savings;
  if (paybackBasis && savings && savings.low > 0) {
    payback = { low: Math.max(1, Math.floor(paybackBasis.low / savings.high)), high: Math.ceil(paybackBasis.high / savings.low) };
  }
  return {
    ...draft,
    aidsTotal: total,
    excludedAidIds: dropped.map((aid) => aid.id),
    netCost,
    netCostNote,
    payback,
    paybackBasis: payback ? paybackBasis : null,
    aidsScheduleDate,
  };
}

/** Puissance, aides, reste à charge et économies, en tête des avis du lead (métiers de l'énergie). */
export function energyLeadSummary(energy: EnergyOutcome): string[] {
  const out: string[] = [];
  const { sizing } = energy;
  if (sizing) out.push(frEnergie.lead.sizing(sizing.label, sizing.value, sizing.low, sizing.high, sizing.unit));
  if (energy.aids.length > 0) {
    out.push(frEnergie.lead.aids(energy.aidsScheduleDate, energy.aids.map((aid) => frEnergie.lead.aidPart(aid.label, aid.amount, aid.status))));
  }
  if (energy.netCost) out.push(frEnergie.lead.netCost(energy.netCost.low, energy.netCost.high));
  if (energy.savings) out.push(frEnergie.lead.savings(energy.savings.low, energy.savings.high));
  return out;
}

/** Ce que le moteur et le lead demandent à un module de la famille Énergie (`TradeModule.energy`). */
export interface EnergyFamily {
  finalize(draft: EnergyDraft, range: EstimateRange, status: EstimateStatus): EnergyOutcome;
  leadSummary(energy: EnergyOutcome): string[];
}

export const energyFamily: EnergyFamily = { finalize: finalizeEnergy, leadSummary: energyLeadSummary };
