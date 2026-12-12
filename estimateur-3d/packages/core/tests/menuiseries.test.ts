import { describe, expect, it } from 'vitest';
import { joineryItems, menuiseriesModule, shareableFieldIds } from '../src/index';
import type { AidEstimate, Estimate, EstimatorInput } from '../src/index';
import { assertConsistent, calibrated, fixture, lineOf, noticeOf, plain } from './helpers';

const menuiseries = fixture('menuiseries');

/** Maison de Nantes (coefficient 1), logement de plus de 2 ans, pose en rénovation. */
const BASE: EstimatorInput = {
  produits: ['fenetre'],
  fenetreQuantite: 4,
  fenetreFormat: '135x120',
  fenetreOuvrant: 'oscillo-battant',
  materiau: 'pvc',
  couleur: 'ral-9016',
  vitrage: 'double',
  volet: 'aucun',
  pose: 'renovation',
  etage: false,
  vitrageActuel: 'double',
  logementPlus2Ans: true,
  residencePrincipale: true,
  cp: '44000',
  delai: '3-6-mois',
};

function estimate(patch: EstimatorInput = {}): Estimate {
  const result = menuiseries.estimate({ ...BASE, ...patch });
  assertConsistent(result);
  return result;
}

function aid(result: Estimate, id: string): AidEstimate | undefined {
  return result.energy?.aids.find((candidate) => candidate.id === id);
}

/** Prix HT de la grille : centre de la fourchette TTC de la source, convertie à 10 %. */
const ht = (low: number, high: number): number => (Math.round((low / 1.1) * 100) / 100 + Math.round((high / 1.1) * 100) / 100) / 2;

describe('menuiseries : estimations de contrôle recalculées à la main', () => {
  it('6 fenêtres PVC et 1 porte-fenêtre en rénovation : l’exemple de chantier d’info.fr', () => {
    // info.fr (22/10/2026) : maison de 6 fenêtres et 1 porte-fenêtre en PVC à Nantes, 6 200 à 7 800 € TTC
    // à 10 % (6 910 € en moyenne nationale, dont fenêtres 5 445 €, porte-fenêtre 1 399 €, évacuation 152 €).
    const result = estimate({ produits: ['fenetre', 'porte-fenetre'], fenetreQuantite: 6, porteFenetreQuantite: 1, porteFenetreFormat: '120x215' });
    // Fenêtre 135 × 120 cm = 1,62 m², la surface de référence (120 × 135) : pas d'agrandissement.
    // 680 € / 1,1 = 618,18 € ; 1 270 € / 1,1 = 1 154,55 € ; centre 886,365 € HT, arrondi à 886,37 €.
    expect(lineOf(result, 'fenetre').unitPriceHT).toBeCloseTo(886.37, 2);
    expect(ht(680, 1270)).toBeCloseTo(886.365, 3);
    expect(lineOf(result, 'fenetre').totalHT).toBeCloseTo(5318.22, 2);
    // Porte-fenêtre : 1 200 / 1,1 = 1 090,91 € ; 2 100 / 1,1 = 1 909,09 € ; centre 1 500 € HT.
    expect(lineOf(result, 'porte-fenetre').unitPriceHT).toBeCloseTo(1500, 2);
    // Évacuation : 150 / 1,1 = 136,36 € HT.
    expect(lineOf(result, 'evacuation').totalHT).toBeCloseTo(136.36, 2);
    // Total HT 6 954,58 € ; TVA 5,5 % : 292,50 + 82,50 + 7,50 = 382,50 € ; TTC 7 337,08 €.
    expect(result.totals.ht).toBeCloseTo(6954.58, 2);
    expect(result.totals.ttc).toBeCloseTo(7337.08, 1);
    expect(result.lines.every((line) => line.vatRate === 0.055)).toBe(true);
    // Fourchette −5 % / +15 %, à la centaine : 7 000 à 8 400 €, dans la fourchette publiée (6 200 à 7 800 € à 10 %).
    expect(result.range).toMatchObject({ lowTTC: 7000, centralTTC: 7300, highTTC: 8400 });
    expect(result.status).toBe('priced');
  });

  it('porte d’entrée aluminium avec dépose complète et 2 volets solaires seuls', () => {
    const result = estimate({ produits: ['porte-entree', 'volet-roulant'], porteEntreeQuantite: 1, materiau: 'alu', pose: 'depose-totale', voletSeulQuantite: 2, voletManoeuvre: 'solaire' });
    // Porte alu 2 000 à 3 500 € (guide info.fr), 10 % retenus : 1 818,18 à 3 181,82 € HT, centre 2 500 € HT.
    expect(lineOf(result, 'porte-entree').unitPriceHT).toBeCloseTo(2500, 2);
    // Pose avec dépose complète 1 500 à 3 000 € : 1 363,64 à 2 727,27 € HT, centre 2 045,455 € HT.
    expect(lineOf(result, 'pose-porte-entree').unitPriceHT).toBeCloseTo(2045.46, 1);
    // Volet solaire posé 400 à 900 € (abctravaux) : 363,64 à 818,18 € HT, centre 590,91 € HT, × 2.
    expect(lineOf(result, 'volet-roulant').totalHT).toBeCloseTo(1181.82, 2);
    expect(lineOf(result, 'volet-roulant').label).toMatch(/^Volets roulants solaires, 135 × 120 cm, posés$/u);
    // Total HT 2 500 + 2 045,46 + 1 181,82 + 136,36 = 5 863,64 € ; TTC à 5,5 % = 6 186,14 €.
    expect(result.totals.ht).toBeCloseTo(5863.64, 1);
    expect(result.totals.ttc).toBeCloseTo(6186.14, 1);
    // Repères TTC des sources : 2 750 + 2 250 + 2 × 650 + 150 = 6 450 € (à 10 %) ; même ordre de grandeur.
    expect(result.range).toMatchObject({ lowTTC: 5900, centralTTC: 6200, highTTC: 7100 });
  });
});

describe('menuiseries : formule', () => {
  it('rapporte le prix à la surface au-delà du format de référence, jamais en dessous', () => {
    const small = estimate({ fenetreFormat: '60x100' });
    const reference = estimate();
    const large = estimate({ fenetreFormat: 'sur-mesure', fenetreLargeur: 240, fenetreHauteur: 135 });
    expect(lineOf(small, 'fenetre').unitPriceHT).toBe(lineOf(reference, 'fenetre').unitPriceHT);
    // 240 × 135 = 3,24 m², deux fois la référence de 1,62 m².
    expect(lineOf(large, 'fenetre').unitPriceHT).toBeCloseTo(2 * 886.365, 1);
    expect(noticeOf(large, 'menuiseries-grand-format')).toBeDefined();
    expect(noticeOf(reference, 'menuiseries-grand-format')).toBeUndefined();
  });

  it('applique le rapport matériau / PVC des fenêtres aux portes-fenêtres', () => {
    const alu = estimate({ produits: ['porte-fenetre'], materiau: 'alu' });
    // Fenêtre alu : centre de 940 / 1,1 et 1 750 / 1,1 = 1 222,73 € HT ; rapport 1 222,73 / 886,365.
    const ratio = ((Math.round((940 / 1.1) * 100) / 100 + Math.round((1750 / 1.1) * 100) / 100) / 2) / ht(680, 1270);
    expect(lineOf(alu, 'porte-fenetre').unitPriceHT).toBeCloseTo(1500 * ratio, 1);
  });

  it('ajoute les suppléments de vitrage sourcés et laisse les autres « sur devis »', () => {
    expect(lineOf(estimate({ vitrage: 'triple' }), 'fenetre').unitPriceHT).toBeCloseTo(886.365 * 1.15, 1);
    expect(lineOf(estimate({ vitrage: 'phonique' }), 'fenetre').unitPriceHT).toBeCloseTo(886.365 * 1.1, 1);
    const burglary = estimate({ vitrage: 'retardateur' });
    expect(lineOf(burglary, 'vitrage-retardateur').totalHT).toBe(0);
    expect(burglary.status).toBe('partial');
    // Teinte, galandage et étage : aucun repère, lignes à 0.
    const extras = estimate({ couleur: 'ral-7016', fenetreOuvrant: 'galandage', etage: true });
    for (const id of ['teinte', 'galandage-fenetre', 'etage']) expect(lineOf(extras, id).totalHT).toBe(0);
    expect(noticeOf(extras, 'menuiseries-galandage')).toBeDefined();
  });

  it('chiffre volets, dépose totale et pose en neuf', () => {
    const shutters = estimate({ volet: 'electrique' });
    // Volet électrique 300 à 650 € : 272,73 à 590,91 € HT, centre 431,82 € HT, × 4.
    expect(lineOf(shutters, 'volet-fenetre').totalHT).toBeCloseTo(4 * 431.82, 1);
    const removal = estimate({ pose: 'depose-totale' });
    // Dépose totale 170 à 290 € : 154,55 à 263,64 € HT, centre 209,09 € HT, × 4.
    expect(lineOf(removal, 'depose-totale').totalHT).toBeCloseTo(4 * 209.09, 1);
    const newBuild = estimate({ pose: 'neuf' });
    // Pose en neuf : écart pose rénovation − pose neuf = (295,45 − 181,82) = 113,64 € HT déduit.
    expect(lineOf(newBuild, 'fenetre').unitPriceHT).toBeCloseTo(886.365 - 113.64, 1);
    expect(newBuild.lines.some((line) => line.id === 'evacuation')).toBe(false);
  });

  it('passe à 20 % dans un logement de moins de 2 ans, et laisse l’entreprise régler le taux', () => {
    expect(estimate({ logementPlus2Ans: false }).lines.every((line) => line.vatRate === 0.2)).toBe(true);
    const ten = menuiseries.estimate({ ...BASE }, (client) => ({ ...client, vatOverrides: [{ ruleId: 'menuiseries-isolantes', rate: 0.1, note: 'Produits sous les seuils de performance' }] }));
    expect(ten.lines.every((line) => line.vatRate === 0.1)).toBe(true);
  });

  it('passe en « sur devis » quand le produit principal n’a pas de prix (porte mixte)', () => {
    const result = estimate({ produits: ['porte-entree'], materiau: 'mixte' });
    expect(result.status).toBe('quote-only');
  });

  it('lit les produits, formats et ouvrants une seule fois pour le prix et la scène', () => {
    const items = joineryItems({ produits: ['baie-coulissante', 'fenetre'], fenetreQuantite: 3, fenetreFormat: 'sur-mesure', fenetreLargeur: 90, fenetreHauteur: 500 });
    expect(items.map((item) => item.product)).toEqual(['fenetre', 'baie-coulissante']);
    expect(items[0]).toMatchObject({ quantity: 3, width: 90, height: 260, opening: 'battant' });
    expect(items[1]).toMatchObject({ quantity: 1, width: 240, height: 215, opening: 'coulissant' });
    expect(joineryItems({})).toEqual([]);
  });
});

describe('menuiseries : aides', () => {
  it('affiche MaPrimeRénov’ fermée depuis le 01/09/2026, jamais chiffrée', () => {
    const mpr = aid(estimate(), 'mpr-par-geste-fenetres');
    expect(mpr?.status).toBe('not-eligible');
    expect(plain(mpr?.text ?? '')).toContain('depuis le 01/09/2026');
  });

  it('chiffre la prime CEE seulement en remplacement de simple vitrage', () => {
    expect(aid(estimate(), 'cee-fenetres')?.status).toBe('not-eligible');
    const single = estimate({ vitrageActuel: 'simple' });
    const cee = aid(single, 'cee-fenetres');
    // 4 fenêtres de 1,62 m² = 6,48 m² × 12 €/m² = 77,76 € → 78 €.
    expect(cee).toMatchObject({ status: 'estimated', amount: 78, scheduleDate: '2026-09-01' });
    // Reste à charge = fourchette − aide, jamais nul ; la prime n'est pas présentée comme acquise.
    expect(single.energy?.netCost).toEqual({ low: single.range.lowTTC - 78, high: single.range.highTTC - 78 });
    expect(plain(cee?.text ?? '')).not.toMatch(/acquise|garantie|offerte/iu);
    expect(aid(estimate({ vitrageActuel: 'simple', pose: 'neuf' }), 'cee-fenetres')?.status).toBe('not-eligible');
    expect(aid(estimate({ vitrageActuel: 'simple', logementPlus2Ans: false }), 'cee-fenetres')?.status).toBe('not-eligible');
  });

  it('applique la bonification de l’entreprise pour un foyer très modeste, si elle la fournit', () => {
    const input = { vitrageActuel: 'simple', foyer: 1, trancheRevenus: 'rfr-moins-15000' };
    expect(aid(estimate(input), 'cee-fenetres')?.amount).toBe(78);
    const withBonus = menuiseries.estimate({ ...BASE, ...input }, (client) => ({
      ...client,
      aids: [{ ...menuiseries.template.defaultAids!.find((table) => table.id === 'cee-fenetres')!, amounts: { standard: 12, bleu: 24 } }],
    }));
    // 6,48 m² × 24 € = 155,52 € → 156 €.
    expect(aid(withBonus, 'cee-fenetres')?.amount).toBe(156);
  });

  it('affiche l’éco-PTZ sans le déduire', () => {
    const ptz = aid(estimate({ vitrageActuel: 'simple' }), 'eco-ptz');
    expect(ptz?.status).toBe('not-computed');
    expect(ptz?.amount).toBeNull();
    expect(plain(ptz?.text ?? '')).toContain('7 000 €');
    expect(aid(estimate({ residencePrincipale: false }), 'eco-ptz')?.status).toBe('not-eligible');
  });

  it('n’a aucun bloc d’aides pour des volets seuls', () => {
    expect(estimate({ produits: ['volet-roulant'] }).energy).toBeUndefined();
  });

  it('garde la tranche de revenus et le foyer hors du lien de partage', () => {
    const ids = shareableFieldIds(menuiseries.template);
    expect(ids).not.toContain('trancheRevenus');
    expect(ids).not.toContain('foyer');
    expect(ids).toContain('fenetreQuantite');
  });

  it('déclare tous les champs et options qu’il sait chiffrer', () => {
    for (const [field, options] of Object.entries(menuiseriesModule.requiredFields)) {
      const def = menuiseries.template.fields[field];
      expect(def, field).toBeDefined();
      if (options) for (const id of options) expect(def?.options?.map((option) => option.id), `${field}.${id}`).toContain(id);
    }
  });
});

describe('menuiseries : grille', () => {
  it('laisse l’entreprise recalibrer un prix', () => {
    const result = menuiseries.estimate({ ...BASE }, (client) => ({ ...client, grid: { 'fenetre.pvc': calibrated(800, '€/u') } }));
    expect(lineOf(result, 'fenetre').unitPriceHT).toBe(800);
  });
});
