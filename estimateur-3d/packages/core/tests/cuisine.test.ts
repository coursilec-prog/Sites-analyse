import { describe, expect, it } from 'vitest';
import { cuisineModule, fillCabinets, kitchenPlan } from '../src/index';
import type { Estimate, EstimatorInput } from '../src/index';
import { assertConsistent, fixture, lineOf, noticeOf, plain } from './helpers';

const cuisine = fixture('cuisine');

/** Cuisine en L de 3,6 m et 2,4 m, rénovation, valeurs par défaut du parcours. */
const BASE: EstimatorInput = {
  projet: 'renovation',
  implantation: 'l',
  murA: 3.6,
  murB: 2.4,
  murC: 2.4,
  meublesHauts: 'partiels',
  colonnes: 1,
  ilot: 'simple',
  facades: 'melamine',
  couleurFacades: 'ral-9010',
  plan: 'stratifie',
  electromenager: 'confort',
  annexes: [],
  cp: '69003',
  delai: '3-6-mois',
};

function estimate(patch: EstimatorInput = {}): Estimate {
  const result = cuisine.estimate({ ...BASE, ...patch });
  assertConsistent(result);
  return result;
}

/** Centre HT d'une fourchette TTC à 10 %, chaque borne arrondie au centime (comme la grille). */
const ht = (low: number, high: number): number => (Math.round((low / 1.1) * 100) / 100 + Math.round((high / 1.1) * 100) / 100) / 2;

describe('cuisine : estimations de contrôle recalculées à la main', () => {
  it('cuisine en L de 3,6 m × 2,4 m, mélaminé, stratifié, électroménager confort', () => {
    const result = estimate();
    // Murs : A = 3,6 m ; B = 2,4 − 0,6 (angle) = 1,8 m ; une colonne de 60 cm au bout de B → 1,2 m.
    // Meubles bas : 3,6 + 1,2 = 4,8 m = 8 caissons de 60 cm ; hauts partiels : 1,8 + 0,6 = 2,4 m = 4 caissons.
    const plan = kitchenPlan(BASE);
    expect(plan.baseLength).toBe(4.8);
    expect(plan.wallUnitLength).toBe(2.4);
    expect(plan.cabinetCount).toBe(13);
    // Meuble 200 à 500 € pièce (Habitatpresto, TVA non précisée, 10 % retenus) : 181,82 à 454,55 € HT, centre 318,185 €.
    expect(ht(200, 500)).toBeCloseTo(318.185, 3);
    expect(lineOf(result, 'meubles-bas').totalHT).toBeCloseTo(8 * 318.19, 2);
    expect(lineOf(result, 'meubles-hauts').totalHT).toBeCloseTo(4 * 318.19, 2);
    expect(lineOf(result, 'colonnes').totalHT).toBeCloseTo(318.19, 2);
    // Plan stratifié 120 €/ml TTC (info.fr) → 109,09 € HT × 4,8 m = 523,63 €.
    expect(lineOf(result, 'plan-de-travail').totalHT).toBeCloseTo(523.63, 2);
    // Électroménager 1 700 à 6 800 € TTC à 20 % : 1 416,67 à 5 666,67 € HT ; gamme confort au milieu : 3 541,67 €.
    expect(lineOf(result, 'electromenager').totalHT).toBeCloseTo(3541.67, 2);
    expect(lineOf(result, 'electromenager').vatRate).toBe(0.2);
    // Pose 10 à 30 % : 20 % de 13 × 318,185 = 4 136,405 € → 827,28 € (ni plan ni électroménager).
    expect(lineOf(result, 'pose').totalHT).toBeCloseTo(827.28, 2);
    // HT : 2 545,52 + 1 272,76 + 318,19 + 523,63 + 3 541,67 + 827,28 = 9 029,05 €.
    expect(result.totals.ht).toBeCloseTo(9029.05, 2);
    // TTC : (9 029,05 − 3 541,67) × 1,1 + 3 541,67 × 1,2 = 6 036,12 + 4 250,00 = 10 286,12 €.
    expect(result.totals.ttc).toBeCloseTo(10286.12, 1);
    // −5 % / +15 %, à la centaine : 9 800 à 11 800 €. Repères : cuisine moyenne 9 200 € (Habitatpresto),
    // petite cuisine de cuisiniste (4 à 5 ml) 7 000 à 10 000 € (info.fr).
    expect(result.range).toMatchObject({ lowTTC: 9800, centralTTC: 10300, highTTC: 11800 });
    expect(result.status).toBe('priced');
  });

  it('cuisine en U de 3 m, 2,4 m et 2,4 m, haut de gamme, avec dépose, électricité et crédence', () => {
    const result = estimate({
      implantation: 'u',
      murA: 3,
      meublesHauts: 'pleine-longueur',
      colonnes: 2,
      facades: 'laque',
      plan: 'quartz',
      electromenager: 'premium',
      annexes: ['depose', 'electricite', 'credence'],
    });
    // Murs : 3 + 1,8 + 1,8 = 6,6 m ; 2 colonnes au bout de C → 3 + 1,8 + 0,6 = 5,4 m, 9 caissons bas et 9 hauts.
    expect(lineOf(result, 'meubles-bas').quantity).toBe(9);
    expect(lineOf(result, 'meubles-hauts').quantity).toBe(9);
    expect(lineOf(result, 'colonnes').quantity).toBe(2);
    // Façades laquées +30 % (info.fr) sur 20 × 318,185 = 6 363,70 € : 1 909,11 €.
    expect(lineOf(result, 'facades').totalHT).toBeCloseTo(1909.11, 2);
    expect(plain(lineOf(result, 'facades').label)).toBe('Façades laquées : plus-value sur les meubles');
    // Quartz 450 €/ml TTC → 409,09 € HT × 5,4 m = 2 209,09 €.
    expect(lineOf(result, 'plan-de-travail').totalHT).toBeCloseTo(2209.09, 2);
    expect(plain(lineOf(result, 'plan-de-travail').label)).toBe('Plan de travail en quartz, 5,4 m, posé');
    // Crédence 100 à 200 €/ml : 136,37 € HT (unité arrondie) × 5,4 m = 736,40 €.
    expect(lineOf(result, 'credence').totalHT).toBeCloseTo(736.4, 2);
    // Électroménager premium : haut de la fourchette, 5 666,67 € HT.
    expect(lineOf(result, 'electromenager').totalHT).toBeCloseTo(5666.67, 2);
    // Pose : 20 % de (6 363,70 + 1 909,11 + 736,37) = 1 801,84 €.
    expect(lineOf(result, 'pose').totalHT).toBeCloseTo(1801.84, 2);
    // Dépose 500 € HT ; 3 circuits × 227,27 € = 681,81 €.
    expect(lineOf(result, 'depose').totalHT).toBe(500);
    expect(lineOf(result, 'electricite').totalHT).toBeCloseTo(681.81, 2);
    // HT : 2 863,71 × 2 + 636,38 + 1 909,11 + 2 209,09 + 736,40 + 5 666,67 + 1 801,84 + 500 + 681,81 = 19 868,72 €.
    expect(result.totals.ht).toBeCloseTo(19868.72, 2);
    // TTC : 14 202,05 × 1,1 + 5 666,67 × 1,2 = 15 622,26 + 6 800,00 = 22 422,25 € (arrondis par ligne).
    expect(result.totals.ttc).toBeCloseTo(22422.25, 1);
    // 21 300 à 25 800 € : haut de gamme de 11 à 25 k€ (Habitatpresto), sur-mesure moyenne 20 à 38 k€ (info.fr).
    expect(result.range).toMatchObject({ lowTTC: 21300, centralTTC: 22400, highTTC: 25800 });
  });
});

describe('cuisine : formule', () => {
  it('remplit les murs en caissons de 30 à 120 cm', () => {
    expect(fillCabinets(4.8)).toEqual([60, 60, 60, 60, 60, 60, 60, 60]);
    for (const length of [0.3, 0.45, 1.25, 2.05, 3.15, 5.95]) {
      const widths = fillCabinets(length);
      for (const width of widths) {
        expect(width).toBeGreaterThanOrEqual(30);
        expect(width).toBeLessThanOrEqual(120);
      }
    }
    expect(fillCabinets(0)).toEqual([]);
  });

  it('ne pose pas plus de colonnes que les murs n’en portent', () => {
    const plan = kitchenPlan({ ...BASE, implantation: 'i', murA: 1.8, colonnes: 4 });
    // 1,8 m : 2 colonnes et 60 cm de meubles bas au minimum.
    expect(plan.columns).toBe(2);
    expect(plan.columnsDropped).toBe(2);
  });

  it('chiffre l’îlot au forfait, avec l’évier ou la plaque raccordés', () => {
    const sink = estimate({ implantation: 'ilot', ilot: 'evier' });
    // Îlot 2 000 à 6 000 € TTC (info.fr) : 1 818,18 à 5 454,55 € HT, centre 3 636,365 €.
    expect(lineOf(sink, 'ilot').totalHT).toBeCloseTo(3636.37, 1);
    expect(lineOf(sink, 'ilot-evier').totalHT).toBeCloseTo(909.09, 2);
    expect(lineOf(estimate({ implantation: 'ilot', ilot: 'plaque' }), 'ilot-plaque').totalHT).toBeCloseTo(227.27, 2);
  });

  it('passe à 20 % dans un logement neuf et signale la pose partielle', () => {
    const recent = estimate({ projet: 'neuf' });
    expect(recent.lines.every((line) => line.vatRate === 0.2)).toBe(true);
    expect(noticeOf(estimate(), 'cuisine-tva-pose')).toBeDefined();
  });

  it('laisse « sur devis » les façades stratifiées et le sol', () => {
    const result = estimate({ facades: 'stratifie', annexes: ['sol'] });
    expect(lineOf(result, 'facades').totalHT).toBe(0);
    expect(lineOf(result, 'sol').totalHT).toBe(0);
    expect(result.status).toBe('partial');
  });

  it('déclare tous les champs et options qu’il sait chiffrer', () => {
    for (const [field, options] of Object.entries(cuisineModule.requiredFields)) {
      const def = cuisine.template.fields[field];
      expect(def, field).toBeDefined();
      if (options) for (const id of options) expect(def?.options?.map((option) => option.id), `${field}.${id}`).toContain(id);
    }
  });
});
