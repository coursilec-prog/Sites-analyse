import { describe, expect, it } from 'vitest';
import { salleDeBainModule, shareableFieldIds } from '../src/index';
import type { AidEstimate, Estimate, EstimatorInput } from '../src/index';
import { assertConsistent, calibrated, fixture, lineOf, noticeOf, plain } from './helpers';

const sdb = fixture('salle-de-bain');

/** Salle de bain de 6 m² à Lyon, gamme confort, logement de plus de 2 ans, résidence principale. */
const BASE: EstimatorInput = {
  projet: 'renovation-complete',
  pourQui: 'moi',
  age: 'moins-60',
  girConnu: false,
  surface: 6,
  forme: 'rectangle',
  douche: 'extra-plat',
  vasque: 'simple',
  wc: 'au-sol',
  murs: 'carrelage',
  sol: 'carrelage',
  gamme: 'confort',
  securite: [],
  residencePrincipale: true,
  foyer: 2,
  contraintes: [],
  cp: '69003',
  logementPlus2Ans: true,
  delai: '3-6-mois',
};

/** Baignoire remplacée par une douche sécurisée, siège et barres, 72 ans, seule, revenus très modestes. */
const SENIOR: EstimatorInput = {
  projet: 'baignoire-douche',
  nouvelleDouche: 'securisee',
  securite: ['siege', 'barres'],
  age: '70-plus',
  foyer: 1,
  trancheRevenus: 'rfr-moins-15000',
};

function estimate(patch: EstimatorInput = {}): Estimate {
  const result = sdb.estimate({ ...BASE, ...patch });
  assertConsistent(result);
  return result;
}

function adapt(result: Estimate): AidEstimate | undefined {
  return result.energy?.aids.find((aid) => aid.id === 'maprimeadapt-2026');
}

describe('salle de bain : estimations de contrôle recalculées à la main', () => {
  it('rénovation complète de 6 m² en gamme confort', () => {
    const result = estimate();
    // info.fr : 6 m² en confort, 7 700 à 9 800 € TTC à 10 % → 7 000 à 8 909,09 € HT, centre 7 954,55 €.
    expect(lineOf(result, 'renovation').totalHT).toBeCloseTo(7954.55, 2);
    expect(result.totals.ttc).toBeCloseTo(8750.01, 2);
    expect(result.lines.every((line) => line.vatRate === 0.1)).toBe(true);
    // −5 % / +15 % à la centaine : 8 300 à 10 100 €, à cheval sur la fourchette publiée.
    expect(result.range).toMatchObject({ lowTTC: 8300, centralTTC: 8800, highTTC: 10100 });
    // Pas d'aide sans âge ni handicap déclarés : aucun bloc d'aides.
    expect(result.energy).toBeUndefined();
  });

  it('baignoire remplacée par une douche sécurisée, avec siège et barres, MaPrimeAdapt’ à 70 %', () => {
    const result = estimate(SENIOR);
    // abctravaux : douche sécurisée 5 000 à 9 000 € → 4 545,45 à 8 181,82 € HT ; gamme confort au centre : 6 363,64 €.
    expect(lineOf(result, 'douche').totalHT).toBeCloseTo(6363.64, 2);
    // Siège 150 à 600 € → 340,91 € HT ; barres 80 à 300 € → 172,73 € HT.
    expect(lineOf(result, 'securite-siege').totalHT).toBeCloseTo(340.91, 2);
    expect(lineOf(result, 'securite-barres').totalHT).toBeCloseTo(172.73, 2);
    // HT 6 877,28 € ; TTC à 10 % : 7 565,00 € ; fourchette 7 200 à 8 700 €.
    expect(result.totals.ht).toBeCloseTo(6877.28, 2);
    expect(result.totals.ttc).toBeCloseTo(7565, 2);
    expect(result.range).toMatchObject({ lowTTC: 7200, centralTTC: 7600, highTTC: 8700 });
    // Foyer d'une personne hors Île-de-France sous 15 000 € : Bleu (plafond 17 363 €), 70 % de 6 877,28 € = 4 814 €.
    const aid = adapt(result);
    expect(aid).toMatchObject({ status: 'estimated', amount: 4814 });
    expect(plain(aid?.text ?? '')).toContain('Catégorie Bleu');
    // Reste à charge : la fourchette moins l'aide, jamais nul, l'aide jamais présentée comme acquise.
    expect(result.energy?.netCost).toEqual({ low: 7200 - 4814, high: 8700 - 4814 });
    expect(plain(aid?.text ?? '')).not.toMatch(/acquise|garantie|offerte/iu);
    expect(aid?.conditions.join(' ')).toContain('Ne pas commencer les travaux avant d’avoir reçu l’accord de l’Anah.');
  });
});

describe('salle de bain : MaPrimeAdapt’', () => {
  it('retient la catégorie la moins favorable quand la tranche est à cheval (Jaune, 50 %)', () => {
    const result = estimate({ ...SENIOR, trancheRevenus: 'rfr-15000-20000' });
    // 15 000 à 20 000 € pour une personne : Bleu jusqu'à 17 363 €, Jaune jusqu'à 22 259 € → Jaune, 50 %.
    expect(adapt(result)).toMatchObject({ status: 'estimated', amount: Math.round(6877.28 * 0.5) });
    expect(plain(adapt(result)?.text ?? '')).toContain('pourrait être Bleu');
  });

  it('n’est pas due aux revenus intermédiaires (Violet)', () => {
    expect(adapt(estimate({ ...SENIOR, trancheRevenus: 'rfr-25000-30000' }))).toMatchObject({ status: 'not-eligible', amount: null });
  });

  it('n’est jamais chiffrée sans la tranche de revenus', () => {
    for (const trancheRevenus of [undefined, 'non-communique']) {
      const result = estimate({ ...SENIOR, trancheRevenus });
      expect(adapt(result)).toMatchObject({ status: 'not-computed', amount: null });
      expect(result.energy?.netCost ?? null).toBeNull();
    }
  });

  it('demande un GIR entre 60 et 69 ans, et rien sous 60 ans', () => {
    expect(adapt(estimate({ ...SENIOR, age: '60-69', girConnu: false }))?.status).toBe('not-eligible');
    expect(adapt(estimate({ ...SENIOR, age: '60-69', girConnu: true }))?.status).toBe('estimated');
    expect(estimate({ ...SENIOR, age: 'moins-60' }).energy).toBeUndefined();
  });

  it('ouvre la voie handicap sans âge, avec sa condition', () => {
    const aid = adapt(estimate({ ...SENIOR, pourQui: 'handicap', age: undefined }));
    expect(aid?.status).toBe('estimated');
    expect(plain(aid?.conditions[0] ?? '')).toContain('taux d’incapacité d’au moins 50 %');
  });

  it('est réservée à la résidence principale', () => {
    expect(adapt(estimate({ ...SENIOR, residencePrincipale: false }))?.status).toBe('not-eligible');
  });

  it('plafonne la dépense à 22 000 € HT', () => {
    const result = sdb.estimate({ ...BASE, ...SENIOR, securite: [] }, (client) => {
      client.grid['douche.securisee'] = calibrated(30000);
      return client;
    });
    assertConsistent(result);
    // 70 % de 22 000 € = 15 400 €, même pour 30 000 € HT de travaux.
    expect(adapt(result)?.amount).toBe(15400);
    expect(result.energy?.netCost?.low).toBeGreaterThan(0);
  });

  it('ne présente jamais le crédit d’impôt autonomie, ni un reste à charge nul', () => {
    for (const patch of [SENIOR, { ...SENIOR, projet: 'renovation-complete', gamme: 'essentiel', surface: 3.5 }, { ...SENIOR, pourQui: 'handicap' }]) {
      const result = estimate(patch);
      const texts = [...(result.energy?.aids ?? []).flatMap((aid) => [aid.label, aid.text, ...aid.conditions]), ...result.notices.map((notice) => notice.text)];
      expect(texts.join(' ')).not.toMatch(/crédit d.impôt/iu);
      if (result.energy?.netCost) expect(result.energy.netCost.low).toBeGreaterThan(0);
    }
  });

  it('garde l’âge, le handicap et les revenus hors du lien de partage', () => {
    const ids = shareableFieldIds(sdb.template);
    for (const id of ['pourQui', 'age', 'girConnu', 'foyer', 'trancheRevenus', 'residencePrincipale']) expect(ids).not.toContain(id);
    expect(ids).toContain('surface');
  });
});

describe('salle de bain : formule', () => {
  it('interpole le forfait entre les surfaces de la source', () => {
    // 8 m² : à mi-chemin entre 6 m² (7 954,55 €) et 10 m² (8 909,09 €, centre de 7 818,18 à 10 000 €).
    const eight = lineOf(estimate({ surface: 8 }), 'renovation').totalHT;
    expect(eight).toBeCloseTo((7954.545 + 8909.09) / 2, 0);
    expect(noticeOf(estimate({ surface: 12 }), 'sdb-grande-piece')).toBeDefined();
  });

  it('laisse « sur devis » ce qui n’a pas de repère public', () => {
    const result = estimate({ vasque: 'double', securite: ['antiderapant'], contraintes: ['etage', 'acces-difficile'] });
    for (const id of ['double-vasque', 'securite-antiderapant', 'etage', 'acces-difficile']) expect(lineOf(result, id).totalHT).toBe(0);
    expect(result.status).toBe('partial');
    expect(lineOf(estimate({ projet: 'creation' }), 'creation-piece').totalHT).toBe(0);
  });

  it('passe à 20 % dans un logement de moins de 2 ans', () => {
    expect(estimate({ logementPlus2Ans: false }).lines.every((line) => line.vatRate === 0.2)).toBe(true);
  });

  it('rappelle que l’estimation ne déclenche aucun appel', () => {
    expect(noticeOf(estimate(), 'sdb-canal-entrant')).toBeDefined();
  });

  it('déclare tous les champs et options qu’il sait chiffrer', () => {
    for (const [field, options] of Object.entries(salleDeBainModule.requiredFields)) {
      const def = sdb.template.fields[field];
      expect(def, field).toBeDefined();
      if (options) for (const id of options) expect(def?.options?.map((option) => option.id), `${field}.${id}`).toContain(id);
    }
  });
});
