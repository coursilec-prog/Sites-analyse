import { describe, expect, it } from 'vitest';
import { generateOffers, verandaInstallDays, verandaOpeningCount } from '../src/index';
import { TODAY, assertConsistent, badgeOf, calibrated, fixture, lineOf, noticeOf, plain } from './helpers';

const { template, client, estimate } = fixture('veranda');
const base = { logementPlus2Ans: true, cp: '69003', largeur: 5, avancee: 4 };

describe('véranda : cas nominaux et bornes', () => {
  it('création alu confort de 20 m² avec dalle', () => {
    const result = estimate(base);
    assertConsistent(result);
    expect(result.status).toBe('priced');
    expect(lineOf(result, 'structure')).toMatchObject({ quantity: 20, unitPriceHT: 1363.64, totalHT: 27272.8, vatRate: 0.2 });
    expect(lineOf(result, 'sol')).toMatchObject({ category: 'civil', quantity: 20, unitPriceHT: 312.5 });
    expect(lineOf(result, 'pose')).toMatchObject({ quantity: 70, totalHT: 3150 });
    expect(lineOf(result, 'dossier-urbanisme')).toMatchObject({ category: 'admin', totalHT: 458.34, vatRate: 0.2 });
    expect(result.totals).toMatchObject({ ht: 37131.14, vat: 7426.23, ttc: 44557.37 });
    expect(result.range).toMatchObject({ lowTTC: 42300, centralTTC: 44600, highTTC: 51200 });
    expect(result.leadTime?.installDays).toEqual([3, 6]);
    expect(result.derived['totalFloorArea']?.value).toBe(120);
    expect(result.derived['floorAreaIncrease']?.value).toBe(20);
  });

  it('bornes, structures et monotonie', () => {
    const smallest = estimate({ ...base, structure: 'pvc', gamme: 'essentiel', largeur: 2, avancee: 2, sol: 'dalle-existante' });
    const largest = estimate({ ...base, structure: 'acier', gamme: 'premium', largeur: 8, avancee: 5 });
    assertConsistent(smallest);
    assertConsistent(largest);
    expect(largest.totals.ttc).toBeGreaterThan(smallest.totals.ttc * 10);
    for (const structure of ['alu', 'pvc', 'bois', 'acier']) {
      let previous = 0;
      // À partir de 3,5 m de large (14 m²) : sous 9 m², le taux réduit de TVA crée un palier voulu.
      for (let largeur = 3.5; largeur <= 8; largeur += 0.5) {
        const total = estimate({ ...base, structure, largeur }).totals.ttc;
        expect(total).toBeGreaterThan(previous);
        previous = total;
      }
      previous = 0;
      for (let largeur = 2; largeur <= 8; largeur += 0.5) {
        const total = estimate({ ...base, structure, largeur }).totals.byCategory.supply.ht;
        expect(total).toBeGreaterThan(previous);
        previous = total;
      }
    }
    expect(verandaInstallDays(10)).toBe(3);
    expect(verandaInstallDays(16)).toBe(4);
    expect(verandaInstallDays(25)).toBe(5);
    expect(verandaInstallDays(40)).toBe(6);
  });

  it('chaque option augmente le prix ou le laisse inchangé', () => {
    const reference = estimate(base).totals.ht;
    for (const option of template.fields['confort']?.options ?? []) {
      expect(estimate({ ...base, confort: [option.id] }).totals.ht).toBeGreaterThan(reference);
    }
    // Stores : un par ouverture de deux vantaux ; volets : un par vantail.
    const equipped = estimate({ ...base, vantaux: 5, confort: ['stores', 'volets'] });
    expect(lineOf(equipped, 'confort-stores').quantity).toBe(3);
    expect(lineOf(equipped, 'confort-volets').quantity).toBe(5);
    expect(verandaOpeningCount(1)).toBe(1);
    expect(verandaOpeningCount(8)).toBe(4);
    // Vitrage de contrôle solaire : +20 % sur la structure.
    expect(lineOf(estimate({ ...base, vitrage: 'controle-solaire' }), 'structure').unitPriceHT).toBe(1636.37);
    // Coefficients sans repère de marché : neutres, signalés à l'entreprise seulement.
    for (const input of [{ toit: 'polycarbonate' }, { toit: 'toit-plein-isole' }, { toit: 'mixte' }, { vitrage: 'renforce' }, { ouvertures: 'galandage' }, { ouvertures: 'frappe', vantaux: 6 }]) {
      const result = estimate({ ...base, ...input });
      expect(result.totals.ht).toBe(reference);
      expect(result.status).toBe('priced');
    }
    expect(estimate({ ...base, toit: 'mixte' }).internal.zeroValuedKeys).toContain('coef.toit.mixte');
    expect(estimate({ ...base, sol: 'dalle-existante' }).totals.ht).toBeLessThan(reference);
    // Supplément d'ouvrants calibré par le client : la ligne apparaît.
    const withOpenings = estimate({ ...base, ouvertures: 'galandage', vantaux: 4 }, (config) => {
      config.grid['ouvrant.galandage'] = calibrated(900, '€/u');
      config.grid['coef.toit.polycarbonate'] = calibrated(-10, '%');
      return config;
    });
    expect(lineOf(withOpenings, 'ouvrants')).toMatchObject({ quantity: 4, totalHT: 3600 });
    const cheaperRoof = estimate({ ...base, toit: 'polycarbonate' }, (config) => {
      config.grid['coef.toit.polycarbonate'] = calibrated(-10, '%');
      return config;
    });
    expect(lineOf(cheaperRoof, 'structure').unitPriceHT).toBe(1227.28);
  });
});

describe('véranda : TVA par ligne', () => {
  it('10 % seulement si la surface créée est ≤ 9 m² et augmente le bâtiment de 10 % au plus', () => {
    const small = estimate({ ...base, largeur: 3, avancee: 3, surfaceHabitableActuelle: 100 });
    expect(lineOf(small, 'structure')).toMatchObject({ vatRate: 0.1, vatRuleId: 'veranda-extension-limitee' });
    expect(noticeOf(small, 'veranda-vat-small-extension')).toBeDefined();
    // Le dossier d'urbanisme reste à 20 % : deux taux dans la même estimation.
    expect(lineOf(small, 'dossier-urbanisme').vatRate).toBe(0.2);
    expect(small.totals.byVatRate.map((entry) => entry.rate)).toEqual([0.1, 0.2]);
    assertConsistent(small);
    // 9 m² sur 80 m² = 11,25 % : 20 %.
    expect(lineOf(estimate({ ...base, largeur: 3, avancee: 3, surfaceHabitableActuelle: 80 }), 'structure')).toMatchObject({ vatRate: 0.2, vatRuleId: 'veranda-creation-surface' });
    // 10 m² sur 200 m² = 5 %, mais plus de 9 m² : 20 %.
    expect(lineOf(estimate({ ...base, largeur: 4, avancee: 2.5, surfaceHabitableActuelle: 200 }), 'structure').vatRate).toBe(0.2);
    // Logement de moins de 2 ans : 20 %.
    expect(lineOf(estimate({ ...base, largeur: 3, avancee: 3, logementPlus2Ans: false }), 'structure').vatRate).toBe(0.2);
    expect(noticeOf(estimate(base), 'veranda-vat-new-surface')).toBeDefined();
  });

  it('remplacement : 10 % sur un logement de plus de 2 ans, dépose non chiffrée par défaut', () => {
    const result = estimate({ ...base, projet: 'remplacement' });
    expect(lineOf(result, 'structure')).toMatchObject({ vatRate: 0.1, vatRuleId: 'veranda-existante' });
    expect(lineOf(result, 'depose').unpriced).toBe(true);
    expect(result.status).toBe('partial');
    expect(result.separate).toEqual([]);
    expect(noticeOf(result, 'urbanism-existing-building')).toBeDefined();
    expect(result.lines.some((line) => line.id === 'dossier-urbanisme')).toBe(false);
  });

  it('rénovation du toit : « sur devis » tant que la grille ne la chiffre pas', () => {
    const result = estimate({ ...base, projet: 'renovation-toit', confort: ['stores'] });
    expect(result.status).toBe('quote-only');
    expect(noticeOf(result, 'quote-only')).toBeDefined();
    expect(result.leadTime).toBeNull();
    const priced = estimate({ ...base, projet: 'renovation-toit' }, (config) => {
      config.grid['renovation-toit.verre'] = calibrated(450, '€/m²');
      return config;
    });
    expect(priced.status).toBe('priced');
    expect(lineOf(priced, 'renovation-toit')).toMatchObject({ quantity: 20, totalHT: 9000, vatRate: 0.1 });
  });
});

describe('véranda : urbanisme et taxe d\'aménagement', () => {
  it('applique les seuils de 5, 20 et 40 m², la zone U et le seuil architecte de 150 m²', () => {
    const tiny = estimate({ ...base, largeur: 2, avancee: 2 });
    expect(badgeOf(tiny)).toBe('aucune-formalite');
    expect(tiny.lines.some((line) => line.id === 'dossier-urbanisme')).toBe(false);
    expect(badgeOf(estimate(base))).toBe('dp');
    const mid = { ...base, largeur: 6, avancee: 4 };
    expect(badgeOf(estimate(mid))).toBe('pc');
    expect(badgeOf(estimate({ ...mid, zoneUrbaine: 'oui' }))).toBe('dp');
    expect(badgeOf(estimate({ ...mid, zoneUrbaine: 'non' }))).toBe('pc');
    expect(badgeOf(estimate({ ...base, largeur: 8, avancee: 5, zoneUrbaine: 'oui' }))).toBe('dp');
    // 24 m² + 140 m² = 164 m² : permis de construire avec architecte, même en zone U.
    const large = estimate({ ...mid, zoneUrbaine: 'oui', surfaceHabitableActuelle: 140 });
    expect(badgeOf(large)).toBe('architecte');
    expect(plain(large.notices[0]?.title ?? '')).toBe('Permis de construire avec architecte, à confirmer auprès de votre mairie (PLU)');
    // Dossier de permis : pas de repère de prix, poste non chiffré.
    expect(lineOf(large, 'dossier-urbanisme')).toMatchObject({ unpriced: true });
    expect(large.status).toBe('partial');
  });

  it('estime la taxe d\'aménagement à part, sans l\'ajouter au total', () => {
    const result = estimate(base);
    const tax = result.separate[0];
    // 20 m² × 892 € × (5 % + 2,5 %) = 1 338 €.
    expect(tax).toMatchObject({ kind: 'taxe-amenagement', amount: 1338 });
    expect(tax?.assumptions.some((text) => plain(text).includes('à confirmer'))).toBe(true);
    expect(result.totals.ttc).toBe(44557.37);
    // Île-de-France : 20 m² × 1 011 € × 7,5 % = 1 516,50 €, arrondi à 1 517 €.
    expect(estimate({ ...base, cp: '92100' }).separate[0]?.amount).toBe(1517);
    const outdated = fixture('veranda');
    expect(estimate(base).internal.warnings.some((warning) => warning.includes('à actualiser'))).toBe(false);
    void outdated;
  });

  it('offres A/B/C croissantes et minimum de facturation', () => {
    const offers = generateOffers(template, client, base, { today: TODAY });
    expect(offers.map((offer) => offer.label)).toEqual(['Essentiel', 'Confort', 'Premium']);
    expect(offers[0]?.estimate.totals.ttc).toBeLessThan(offers[1]?.estimate.totals.ttc ?? 0);
    expect(offers[1]?.estimate.totals.ttc).toBeLessThan(offers[2]?.estimate.totals.ttc ?? 0);
    const minimum = estimate({ ...base, largeur: 2, avancee: 2, structure: 'pvc', gamme: 'essentiel', sol: 'dalle-existante' }, (config) => {
      config.grid['minimum-facturation'] = calibrated(9000);
      return config;
    });
    expect(minimum.totals.ht).toBe(9000);
  });
});
