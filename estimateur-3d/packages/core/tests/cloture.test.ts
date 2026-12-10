import { describe, expect, it } from 'vitest';
import { fenceHeightPosition, fencePostCount, gateWidthCoefficient, generateOffers } from '../src/index';
import { TODAY, assertConsistent, calibrated, fixture, lineOf, noticeOf, plain } from './helpers';

const { template, client, estimate } = fixture('cloture');
const base = { logementPlus2Ans: true, cp: '69003' };
const gateOnly = { ...base, projet: 'portail' };
const fenceOnly = { ...base, projet: 'cloture' };

describe('clôture et portail : cas nominaux et bornes', () => {
  it('portail alu battant de 3,5 m en gamme confort', () => {
    const result = estimate(gateOnly);
    assertConsistent(result);
    expect(result.status).toBe('priced');
    // 3 590,91 € HT posé (milieu de 3 500–4 400 € TTC à 10 %), dont 37,5 % de pose.
    expect(lineOf(result, 'portail')).toMatchObject({ category: 'supply', totalHT: 2244.32 });
    expect(lineOf(result, 'portail-pose')).toMatchObject({ category: 'labor', totalHT: 1346.59 });
    expect(result.totals).toMatchObject({ ht: 3590.91, vat: 359.09, ttc: 3950 });
    expect(result.range).toMatchObject({ lowTTC: 3800, centralTTC: 4000, highTTC: 4500 });
    expect(result.leadTime).toBeNull();
  });

  it('clôture en grillage rigide de 30 m à 1,5 m de haut', () => {
    const result = estimate(fenceOnly);
    assertConsistent(result);
    expect(lineOf(result, 'cloture')).toMatchObject({ quantity: 30, unit: 'ml', unitPriceHT: 36.93 });
    expect(lineOf(result, 'cloture-pose')).toMatchObject({ quantity: 30, unitPriceHT: 22.16 });
    expect(result.totals.ht).toBe(1772.7);
    expect(result.derived['fencePosts']?.value).toBe(13);
    expect(result.lines.some((line) => line.id === 'portail')).toBe(false);
  });

  it('les deux, avec motorisation', () => {
    const result = estimate({ ...base, motorisation: true });
    assertConsistent(result);
    expect(lineOf(result, 'motorisation')).toMatchObject({ category: 'option', totalHT: 1363.64, vatRuleId: 'portail-motorisation' });
    expect(result.totals.ht).toBe(6727.25);
    expect(result.range.centralTTC).toBe(7400);
  });

  it('bornes et fonctions de calcul', () => {
    assertConsistent(estimate({ ...base, largeurPortail: 2.5, hauteur: 1, longueur: 5, gamme: 'essentiel' }));
    assertConsistent(estimate({ ...base, largeurPortail: 6, hauteur: 2, longueur: 200, gamme: 'premium', typeCloture: 'muret-grille', ouverture: 'coulissant', motorisation: true }));
    expect(fencePostCount(30)).toBe(13);
    expect(fencePostCount(5)).toBe(3);
    expect(fencePostCount(31)).toBe(14);
    expect(gateWidthCoefficient(3.5)).toBe(1);
    expect(gateWidthCoefficient(5.25)).toBe(1.5);
    expect(fenceHeightPosition(1)).toBe(0);
    expect(fenceHeightPosition(2)).toBe(1);
    expect(fenceHeightPosition(3)).toBe(1);
  });
});

describe('clôture et portail : monotonie et options', () => {
  it('une clôture plus longue ou plus haute, un portail plus large coûtent plus cher', () => {
    for (const typeCloture of ['grillage-rigide', 'alu-lames', 'bois', 'muret-grille']) {
      let previous = 0;
      for (const longueur of [5, 20, 50, 100, 200]) {
        const total = estimate({ ...fenceOnly, typeCloture, longueur }).totals.ttc;
        expect(total).toBeGreaterThan(previous);
        previous = total;
      }
      previous = 0;
      for (const hauteur of [1, 1.2, 1.5, 1.8, 2]) {
        const total = estimate({ ...fenceOnly, typeCloture, hauteur }).totals.ttc;
        expect(total).toBeGreaterThan(previous);
        previous = total;
      }
    }
    // Hauteur : bas de fourchette à 1 m (30 € TTC/ml), haut à 2 m (100 € TTC/ml).
    expect(estimate({ ...fenceOnly, hauteur: 1 }).totals.ht).toBe(818.1);
    expect(estimate({ ...fenceOnly, hauteur: 2 }).totals.ht).toBe(2727.3);
    let previous = 0;
    for (const largeurPortail of [2.5, 3, 3.5, 4.5, 6]) {
      const total = estimate({ ...gateOnly, largeurPortail }).totals.ttc;
      expect(total).toBeGreaterThan(previous);
      previous = total;
    }
  });

  it('chaque option augmente le prix ou le laisse inchangé', () => {
    const reference = estimate(gateOnly).totals.ht;
    // Coulissant : +32,5 % (milieu de +20 à 45 %).
    expect(estimate({ ...gateOnly, ouverture: 'coulissant' }).totals.ht).toBeCloseTo(reference * 1.325, 1);
    expect(estimate({ ...gateOnly, ouverture: 'autoportant' }).totals.ht).toBeCloseTo(reference * 1.325, 1);
    for (const input of [{ stylePortail: 'contemporain' }, { materiau: 'bois' }, { materiau: 'acier' }, { piliers: 'a-creer' }, { portillon: true }, { accessoires: ['visiophone', 'digicode', 'feu-clignotant'] }, { motorisation: true, distanceElec: 25 }]) {
      expect(estimate({ ...gateOnly, ...input }).totals.ht).toBeGreaterThanOrEqual(reference);
    }
    for (const terrain of ['pente', 'muret-existant']) {
      expect(estimate({ ...fenceOnly, terrain }).totals.ht).toBe(estimate(fenceOnly).totals.ht);
    }
    const [essentiel, confort, premium] = ['essentiel', 'confort', 'premium'].map((gamme) => estimate({ ...gateOnly, gamme, motorisation: true }).totals.ht);
    expect(essentiel).toBeLessThan(confort ?? 0);
    expect(confort).toBeLessThan(premium ?? 0);
  });

  it('les postes sans repère de prix restent « non chiffrés » jusqu\'au calibrage', () => {
    const result = estimate({ ...gateOnly, accessoires: ['visiophone'], portillon: true, piliers: 'a-creer', motorisation: true, distanceElec: 25 });
    expect(result.status).toBe('partial');
    for (const id of ['accessoire-visiophone', 'portillon', 'piliers', 'electricite']) expect(lineOf(result, id).unpriced).toBe(true);
    expect(lineOf(result, 'piliers').quantity).toBe(2);
    expect(lineOf(result, 'electricite')).toMatchObject({ quantity: 25, unit: 'ml' });
    expect(plain(noticeOf(result, 'unpriced-items')?.text ?? '')).toContain('Portillon');
    const priced = estimate({ ...gateOnly, portillon: true }, (config) => {
      config.grid['portillon'] = calibrated(950);
      return config;
    });
    expect(priced.status).toBe('priced');
    expect(lineOf(priced, 'portillon').totalHT).toBe(950);
    // Clôture en composite : cœur du projet non chiffrable, « sur devis ».
    expect(estimate({ ...fenceOnly, typeCloture: 'composite' }).status).toBe('quote-only');
    expect(estimate({ ...base, typeCloture: 'composite' }).status).toBe('quote-only');
    // Fondations facturées à part si la grille le prévoit.
    const foundations = estimate(fenceOnly, (config) => {
      config.grid['fondation.poteau'] = calibrated(40, '€/u');
      return config;
    });
    expect(lineOf(foundations, 'fondations')).toMatchObject({ category: 'civil', quantity: 13, totalHT: 520 });
  });
});

describe('clôture et portail : TVA, région, minimum, urbanisme', () => {
  it('10 % sur un logement de plus de 2 ans, 20 % sinon ; motorisation paramétrable', () => {
    expect(estimate({ ...base, motorisation: true }).lines.every((line) => line.vatRate === 0.1)).toBe(true);
    expect(estimate({ ...base, motorisation: true, logementPlus2Ans: false }).lines.every((line) => line.vatRate === 0.2)).toBe(true);
    const forced = estimate({ ...base, motorisation: true }, (config) => {
      config.vatOverrides = [{ ruleId: 'portail-motorisation', rate: 0.2, note: 'Motorisation au taux normal' }];
      return config;
    });
    expect(lineOf(forced, 'motorisation').vatRate).toBe(0.2);
    expect(lineOf(forced, 'portail').vatRate).toBe(0.1);
    expect(forced.totals.byVatRate.map((entry) => entry.rate)).toEqual([0.1, 0.2]);
    assertConsistent(forced);
  });

  it('mode taux horaire : seule la part de pose suit le taux du département', () => {
    const patch = (config: typeof client) => {
      config.regions = { ...config.regions, mode: 'hourly-rate', coefficients: { '75': 56 } };
      return config;
    };
    const paris = estimate({ ...gateOnly, cp: '75011' }, patch);
    expect(lineOf(paris, 'portail').totalHT).toBe(2244.32);
    expect(lineOf(paris, 'portail-pose').totalHT).toBe(1675.76);
    expect(paris.region.hourlyRate).toBe(56);
    expect(lineOf(estimate(gateOnly, patch), 'portail-pose').totalHT).toBe(1346.59);
    expect(estimate({ ...gateOnly, cp: '75011' }).totals.ht).toBeCloseTo(3590.91 * 1.24, 1);
  });

  it('minimum de facturation, alerte d\'urbanisme et offres', () => {
    const minimum = estimate({ ...fenceOnly, longueur: 5, hauteur: 1 }, (config) => {
      config.grid['minimum-facturation'] = calibrated(800);
      return config;
    });
    expect(minimum.totals.ht).toBe(800);
    const notice = noticeOf(estimate(base), 'cloture-dp-possible');
    expect(notice?.kind).toBe('urbanism');
    expect(plain(notice?.text ?? '')).toContain('Une DP peut être exigée par le PLU');
    expect(plain(notice?.text ?? '')).toContain('À confirmer auprès de votre mairie (PLU)');
    expect(generateOffers(template, client, base, { today: TODAY }).map((offer) => offer.tier)).toEqual(['essentiel', 'confort', 'premium']);
    // Sans portail, le champ de gamme est masqué : pas d'offres.
    expect(generateOffers(template, client, fenceOnly, { today: TODAY })).toEqual([]);
  });
});
