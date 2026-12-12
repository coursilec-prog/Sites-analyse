/**
 * Taxe d'aménagement, barème 2026. Fonction pure : le montant n'entre jamais dans le total des travaux.
 * montant = surface taxable × valeur forfaitaire × (taux communal + taux départemental).
 */
import type { SeparateItem } from './estimate';
import { frTaxeAmenagement } from './i18n/fr-taxe-amenagement';
import { roundEuro } from './money';
import type { Source } from './schema';

export const TAXE_AMENAGEMENT_SOURCE: Source = {
  label: "Que Choisir, « Piscine, abri de jardin : la taxe d'aménagement baisse en 2026 »",
  url: 'https://www.quechoisir.org/actualite-piscine-abri-de-jardin-la-taxe-d-amenagement-baisse-en-2026-n174050/',
  date: '2026-01-01',
};

export const TAXE_AMENAGEMENT_2026 = {
  year: 2026,
  /** €/m² hors Île-de-France. */
  valueOutsideIdf: 892,
  /** €/m² en Île-de-France. */
  valueIdf: 1011,
  /** €/m² de bassin. */
  poolValue: 251,
  /** Abattement sur les 100 premiers m² d'une résidence principale. */
  abatementRate: 0.5,
  abatementSurface: 100,
} as const;

export interface TaxeAmenagementInput {
  /** Surface taxable créée, en m² (surface de bassin pour une piscine). */
  surface: number;
  kind: 'construction' | 'piscine';
  ileDeFrance: boolean;
  /** Taux communal en fraction (0.05 = 5 %). */
  communalRate: number;
  /** Taux départemental en fraction. */
  departmentalRate: number;
  /** Vrai si les taux sont des valeurs par défaut, non saisies : la mention « à confirmer » est ajoutée. */
  ratesAreDefaults?: boolean;
  /** Résidence principale : ouvre l'abattement de 50 % sur les 100 premiers m². Défaut : false (cas prudent). */
  primaryResidence?: boolean;
  /** Surface taxable déjà existante, qui consomme les 100 premiers m². Défaut : 0. */
  existingSurface?: number;
  /** Valeurs forfaitaires, si elles viennent de la grille. Défaut : barème 2026. */
  values?: { outsideIdf?: number; idf?: number; pool?: number; year?: number };
}

export interface TaxeAmenagementResult {
  /** Montant estimé, arrondi à l'euro. */
  amount: number;
  /** Valeur forfaitaire retenue, en €/m². */
  unitValue: number;
  /** Surface qui profite de l'abattement. */
  abatedSurface: number;
  /** Assiette en euros (surface × valeur, abattement déduit). */
  taxableBase: number;
  totalRate: number;
  year: number;
  assumptions: string[];
  source: Source;
}

export function computeTaxeAmenagement(input: TaxeAmenagementInput): TaxeAmenagementResult {
  const surface = Math.max(0, input.surface);
  const year = input.values?.year ?? TAXE_AMENAGEMENT_2026.year;
  const assumptions: string[] = [];
  let unitValue: number;
  let abatedSurface = 0;

  if (input.kind === 'piscine') {
    unitValue = input.values?.pool ?? TAXE_AMENAGEMENT_2026.poolValue;
    assumptions.push(frTaxeAmenagement.poolBase(surface, unitValue));
  } else {
    unitValue = input.ileDeFrance
      ? (input.values?.idf ?? TAXE_AMENAGEMENT_2026.valueIdf)
      : (input.values?.outsideIdf ?? TAXE_AMENAGEMENT_2026.valueOutsideIdf);
    assumptions.push(
      frTaxeAmenagement.base(surface, unitValue),
      input.ileDeFrance ? frTaxeAmenagement.ileDeFrance : frTaxeAmenagement.outsideIleDeFrance,
    );
    if (input.primaryResidence) {
      const remaining = Math.max(0, TAXE_AMENAGEMENT_2026.abatementSurface - Math.max(0, input.existingSurface ?? 0));
      abatedSurface = Math.min(surface, remaining);
    }
    assumptions.push(
      abatedSurface > 0 ? frTaxeAmenagement.abatementApplied(abatedSurface) : frTaxeAmenagement.abatementNotApplied,
    );
  }

  const taxableBase = (surface - abatedSurface * TAXE_AMENAGEMENT_2026.abatementRate) * unitValue;
  const totalRate = Math.max(0, input.communalRate) + Math.max(0, input.departmentalRate);
  assumptions.push(frTaxeAmenagement.rates(input.communalRate, input.departmentalRate));
  if (input.ratesAreDefaults) assumptions.push(frTaxeAmenagement.defaultRates);
  assumptions.push(frTaxeAmenagement.notInTotal);

  return {
    amount: roundEuro(taxableBase * totalRate),
    unitValue,
    abatedSurface,
    taxableBase,
    totalRate,
    year,
    assumptions,
    source: TAXE_AMENAGEMENT_SOURCE,
  };
}

/** Poste « hors total » prêt à être rangé dans `Estimate.separate`. */
export function taxeAmenagementItem(result: TaxeAmenagementResult): SeparateItem {
  return {
    id: 'taxe-amenagement',
    kind: 'taxe-amenagement',
    label: frTaxeAmenagement.label(result.year),
    amount: result.amount,
    assumptions: result.assumptions,
    source: result.source,
  };
}
