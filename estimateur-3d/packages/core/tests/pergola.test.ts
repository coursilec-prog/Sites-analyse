import { describe, expect, it } from 'vitest';
import {
  EstimateError,
  GridKeyError,
  computeEstimate,
  pergolaClosedSideLengths,
  pergolaInstallDays,
  toPublicEstimate,
} from '../src/index';
import { TODAY, assertConsistent, badgeOf, calibrated, fixture, lineOf, noticeOf, plain } from './helpers';

const { template, client, estimate } = fixture('pergola');
const base = { logementPlus2Ans: true, cp: '69003' };

describe('pergola : cas nominaux', () => {
  it('bioclimatique adossée 4 × 3,5 m en gamme confort', () => {
    const result = estimate(base);
    assertConsistent(result);
    expect(result.status).toBe('priced');
    expect(result.derived['surface']?.value).toBe(14);
    const structure = lineOf(result, 'structure');
    expect(structure).toMatchObject({ category: 'supply', quantity: 14, unit: 'm²', unitPriceHT: 727.27, totalHT: 10181.78, vatRate: 0.1 });
    expect(structure.gridKeys).toEqual(['base.bioclimatique.confort']);
    expect(lineOf(result, 'pose')).toMatchObject({ category: 'labor', quantity: 14, unit: 'h', unitPriceHT: 45, totalHT: 630 });
    expect(result.totals).toMatchObject({ ht: 10811.78, vat: 1081.18, ttc: 11892.96 });
    expect(result.range).toMatchObject({ lowTTC: 11300, centralTTC: 11900, highTTC: 13700 });
    expect(result.totals.byCategory.supply.ht).toBe(10181.78);
    expect(result.totals.byCategory.labor.ht).toBe(630);
    expect(result.totals.byVatRate).toEqual([{ rate: 0.1, baseHT: 10811.78, vat: 1081.18, ttc: 11892.96 }]);
  });

  it('bois autoportée 5 × 4 m en gamme essentiel', () => {
    const result = estimate({ ...base, type: 'bois', implantation: 'autoportee', largeur: 5, avancee: 4, gamme: 'essentiel' });
    assertConsistent(result);
    const structure = lineOf(result, 'structure');
    // 181,82 €/m² × 1,18 (autoportée) = 214,55 €/m².
    expect(structure.unitPriceHT).toBe(214.55);
    expect(structure.gridKeys).toEqual(['base.bois.essentiel', 'majoration.autoportee']);
    expect(lineOf(result, 'pose').quantity).toBe(28);
    expect(result.totals.ht).toBe(5551);
    expect(result.range.centralTTC).toBe(6100);
  });

  it('bornes : la plus petite et la plus grande pergola se chiffrent', () => {
    const smallest = estimate({ ...base, type: 'bois', gamme: 'essentiel', largeur: 2, avancee: 2, hauteur: 2.2 });
    const largest = estimate({ ...base, type: 'bioclimatique', gamme: 'premium', largeur: 7, avancee: 6, hauteur: 3.2, implantation: 'autoportee' });
    assertConsistent(smallest);
    assertConsistent(largest);
    expect(smallest.derived['surface']?.value).toBe(4);
    expect(largest.derived['surface']?.value).toBe(42);
    expect(smallest.totals.ttc).toBeGreaterThan(0);
    expect(largest.totals.ttc).toBeGreaterThan(smallest.totals.ttc * 10);
  });

  it('chaque type et chaque gamme a un prix, croissant avec la gamme', () => {
    for (const type of ['bioclimatique', 'alu-toit-fixe', 'toile-retractable', 'bois']) {
      const prices = ['essentiel', 'confort', 'premium'].map((gamme) => estimate({ ...base, type, gamme }).totals.ttc);
      expect(prices[0]).toBeLessThan(prices[1] ?? 0);
      expect(prices[1]).toBeLessThan(prices[2] ?? 0);
    }
  });
});

describe('pergola : monotonie et options', () => {
  it('une surface plus grande donne un prix plus élevé', () => {
    for (const type of ['bioclimatique', 'alu-toit-fixe', 'toile-retractable', 'bois']) {
      let previous = 0;
      for (let largeur = 2; largeur <= 7; largeur += 0.5) {
        const total = estimate({ ...base, type, largeur }).totals.ttc;
        expect(total).toBeGreaterThan(previous);
        previous = total;
      }
      previous = 0;
      for (let avancee = 2; avancee <= 6; avancee += 0.5) {
        const total = estimate({ ...base, type, avancee }).totals.ttc;
        expect(total).toBeGreaterThan(previous);
        previous = total;
      }
    }
  });

  it("chaque option augmente le prix ou le laisse inchangé", () => {
    const reference = estimate(base).totals.ttc;
    const options = template.fields['options']?.options?.map((option) => option.id) ?? [];
    expect(options).toHaveLength(4);
    for (const option of options) {
      const result = estimate({ ...base, options: [option] });
      expect(result.totals.ttc).toBeGreaterThan(reference);
      expect(lineOf(result, `option-${option}`).category).toBe('option');
    }
    expect(estimate({ ...base, options }).totals.ttc).toBeGreaterThan(estimate({ ...base, options: options.slice(0, 2) }).totals.ttc);
    for (const sol of ['plots-beton', 'dalle']) {
      const result = estimate({ ...base, sol });
      expect(result.totals.ttc).toBeGreaterThan(reference);
      expect(lineOf(result, 'sol')).toMatchObject({ category: 'civil', quantity: 14 });
    }
    for (const ral of ['ral-9016', 'ral-9005', 'ral-1015', 'imitation-bois']) {
      expect(estimate({ ...base, ral }).totals.ttc).toBe(reference);
    }
    const customRal = estimate({ ...base, ral: 'autre-ral' });
    // +10 % sur la structure : 10 181,78 € × 10 %.
    expect(lineOf(customRal, 'ral-autre').totalHT).toBe(1018.18);
    for (const fermeture of ['aucune', 'store-zip', 'vitrage-coulissant', 'claustra']) {
      for (const cotesFermes of [1, 2, 3]) {
        expect(estimate({ ...base, cotesFermes, fermeture }).totals.ht).toBeGreaterThanOrEqual(estimate(base).totals.ht);
      }
    }
  });
});

describe("pergola : corrections d'EstimPro sur les fermetures", () => {
  it('une fermeture se calcule sur la surface du côté, pas sur celle du sol', () => {
    // 2 côtés latéraux de 3,5 m × 2,5 m de haut = 17,5 m² (et non les 14 m² du sol).
    const two = estimate({ ...base, cotesFermes: 2, fermeture: 'store-zip' });
    const line = lineOf(two, 'fermetures');
    expect(line.quantity).toBe(17.5);
    expect(line.unit).toBe('m²');
    expect(line.unitPriceHT).toBe(109.09);
    expect(line.totalHT).toBe(1909.08);
    expect(two.derived['closureSurface']?.value).toBe(17.5);
    // La hauteur change le prix, à surface au sol identique.
    const taller = estimate({ ...base, cotesFermes: 2, fermeture: 'store-zip', hauteur: 3 });
    expect(lineOf(taller, 'fermetures').quantity).toBe(21);
    expect(taller.derived['surface']?.value).toBe(14);
  });

  it('le nombre de stores est le nombre de côtés fermés', () => {
    expect(pergolaClosedSideLengths(4, 3.5, 0)).toEqual([]);
    expect(pergolaClosedSideLengths(4, 3.5, 1)).toEqual([3.5]);
    expect(pergolaClosedSideLengths(4, 3.5, 2)).toEqual([3.5, 3.5]);
    expect(pergolaClosedSideLengths(4, 3.5, 3)).toEqual([3.5, 3.5, 4]);
    expect(pergolaClosedSideLengths(4, 3.5, 9)).toHaveLength(3);
    const quantities = [1, 2, 3].map((cotesFermes) => {
      const result = estimate({ ...base, cotesFermes, fermeture: 'store-zip' });
      expect(plain(lineOf(result, 'fermetures').label)).toContain(cotesFermes === 1 ? '1 côté :' : `${cotesFermes} côtés :`);
      return lineOf(result, 'fermetures').quantity;
    });
    expect(quantities).toEqual([8.75, 17.5, 27.5]);
  });

  it('sans côté fermé, le choix de fermeture est ignoré', () => {
    const result = estimate({ ...base, cotesFermes: 0, fermeture: 'store-zip' });
    expect(result.lines.some((line) => line.id === 'fermetures')).toBe(false);
    expect(estimate({ ...base, cotesFermes: 2, fermeture: 'aucune' }).totals.ht).toBe(estimate(base).totals.ht);
  });

  it('une fermeture sans prix de marché reste « non chiffrée » tant que la grille ne la calibre pas', () => {
    const result = estimate({ ...base, cotesFermes: 1, fermeture: 'claustra' });
    expect(result.status).toBe('partial');
    expect(lineOf(result, 'fermetures')).toMatchObject({ unpriced: true, totalHT: 0, quantity: 8.75 });
    expect(plain(noticeOf(result, 'unpriced-items')?.text ?? '')).toContain('Non chiffré dans cette estimation');
    expect(result.internal.zeroValuedKeys).toContain('fermeture.claustra');

    const priced = estimate({ ...base, cotesFermes: 1, fermeture: 'claustra' }, (config) => {
      config.grid['fermeture.claustra'] = calibrated(200, '€/m²');
      return config;
    });
    expect(priced.status).toBe('priced');
    expect(lineOf(priced, 'fermetures')).toMatchObject({ unpriced: false, totalHT: 1750, calibrated: true });
  });
});

describe('pergola : TVA par ligne', () => {
  it('10 % pour un logement de plus de 2 ans, 20 % sinon', () => {
    const old = estimate({ ...base, options: ['led'], sol: 'dalle' });
    expect(old.lines.every((line) => line.vatRate === 0.1 && line.vatRuleId === 'pergola-avancee-de-toit')).toBe(true);
    const recent = estimate({ ...base, logementPlus2Ans: false, options: ['led'], sol: 'dalle' });
    expect(recent.lines.every((line) => line.vatRate === 0.2)).toBe(true);
    expect(recent.totals.ht).toBe(old.totals.ht);
    expect(recent.totals.ttc).toBeGreaterThan(old.totals.ttc);
    expect(plain(noticeOf(old, 'vat-pergola-avancee-de-toit')?.text ?? '')).toContain('TVA retenue : 10 %');
  });

  it('sans réponse sur le logement, 20 % par défaut et une notice', () => {
    const result = estimate({ cp: '69003' });
    expect(result.lines.every((line) => line.vatRate === 0.2)).toBe(true);
    expect(noticeOf(result, 'vat-missing-info')?.severity).toBe('warning');
    expect(noticeOf(estimate(base), 'vat-missing-info')).toBeUndefined();
  });

  it('trois côtés fermés par du vitrage : espace clos, 20 % et avertissement', () => {
    const enclosed = estimate({ ...base, cotesFermes: 3, fermeture: 'vitrage-coulissant' });
    expect(enclosed.lines.every((line) => line.vatRate === 0.2 && line.vatRuleId === 'pergola-espace-clos')).toBe(true);
    expect(noticeOf(enclosed, 'pergola-enclosed')?.kind).toBe('vat');
    // Deux côtés vitrés, trois stores, ou une autoportée (4 côtés ouverts) : l'espace n'est pas clos.
    for (const input of [
      { cotesFermes: 2, fermeture: 'vitrage-coulissant' },
      { cotesFermes: 3, fermeture: 'store-zip' },
      { cotesFermes: 3, fermeture: 'vitrage-coulissant', implantation: 'autoportee' },
    ]) {
      const open = estimate({ ...base, ...input });
      expect(lineOf(open, 'structure').vatRate).toBe(0.1);
      expect(noticeOf(open, 'pergola-enclosed')).toBeUndefined();
    }
  });

  it("le client peut forcer le taux (sources en conflit), sans toucher au cas « moins de 2 ans »", () => {
    const patch = (config: typeof client) => {
      config.vatOverrides = [{ ruleId: 'pergola-avancee-de-toit', rate: 0.2, note: 'Position du cabinet comptable' }];
      return config;
    };
    const forced = estimate(base, patch);
    expect(forced.lines.every((line) => line.vatRate === 0.2)).toBe(true);
    expect(forced.internal.vatOverrides).toEqual([{ ruleId: 'pergola-avancee-de-toit', rate: 0.2, note: 'Position du cabinet comptable' }]);
    expect(forced.internal.warnings.some((warning) => warning.includes('TVA forcée'))).toBe(true);

    // Une surcharge à 5,5 % ne s'applique pas à un logement de moins de 2 ans : la branche « sinon » reste à 20 %.
    const reduced = (config: typeof client) => {
      config.vatOverrides = [{ ruleId: 'pergola-avancee-de-toit', rate: 0.055, note: 'Essai' }];
      return config;
    };
    expect(lineOf(estimate(base, reduced), 'structure').vatRate).toBe(0.055);
    expect(lineOf(estimate({ ...base, logementPlus2Ans: false }, reduced), 'structure').vatRate).toBe(0.2);
  });
});

describe('pergola : arrondis, fourchette, minimum, région', () => {
  it('arrondit le prix central à la centaine et ancre la fourchette sur le total calculé', () => {
    const result = estimate(base);
    expect(result.internal.rawTotalTTC).toBe(11892.96);
    expect(result.range.centralTTC).toBe(11900);
    expect(result.range.lowTTC).toBe(Math.round((11892.96 * 0.95) / 100) * 100);
    expect(result.range.highTTC).toBe(Math.round((11892.96 * 1.15) / 100) * 100);
    expect(result.range).toMatchObject({ lowPct: -0.05, highPct: 0.15 });
  });

  it('applique la fourchette du client', () => {
    const result = estimate(base, (config) => ({ ...config, range: { low: -0.1, high: 0.2 } }));
    expect(result.range).toMatchObject({ lowTTC: 10700, centralTTC: 11900, highTTC: 14300, lowPct: -0.1, highPct: 0.2 });
  });

  it('applique le minimum de facturation', () => {
    const patch = (config: typeof client) => {
      config.grid['minimum-facturation'] = calibrated(15000);
      return config;
    };
    const result = estimate(base, patch);
    assertConsistent(result);
    expect(lineOf(result, 'minimum-facturation')).toMatchObject({ category: 'labor', totalHT: 4188.22, vatRate: 0.1 });
    expect(result.totals.ht).toBe(15000);
    expect(result.internal.minimumBillingTopUpHT).toBe(4188.22);
    expect(plain(noticeOf(result, 'minimum-billing')?.text ?? '')).toContain('15 000 € HT');
    // Au-dessus du minimum : aucune ligne ajoutée.
    const above = estimate({ ...base, largeur: 7, avancee: 6 }, patch);
    expect(above.lines.some((line) => line.id === 'minimum-facturation')).toBe(false);
    expect(above.internal.minimumBillingTopUpHT).toBe(0);
  });

  it('applique le coefficient du département', () => {
    const lyon = estimate(base);
    const paris = estimate({ ...base, cp: '75011' });
    const cantal = estimate({ ...base, cp: '15000' });
    expect(lyon.region).toMatchObject({ department: '69', coefficient: 1, inServiceArea: true, mode: 'department' });
    expect(paris.region.coefficient).toBe(1.24);
    expect(lineOf(paris, 'structure').unitPriceHT).toBe(901.81);
    expect(lineOf(paris, 'pose').unitPriceHT).toBe(55.8);
    expect(cantal.totals.ht).toBeLessThan(lyon.totals.ht);
    assertConsistent(paris);
    // Sans code postal : coefficient 1, zone inconnue.
    expect(estimate({ logementPlus2Ans: true }).region).toMatchObject({ department: null, inServiceArea: null, coefficient: 1 });
  });

  it('utilise le taux horaire du département en mode « hourly-rate »', () => {
    const patch = (config: typeof client) => {
      config.regions = { ...config.regions, mode: 'hourly-rate', coefficients: { '75': 56, '15': 40 } };
      return config;
    };
    const paris = estimate({ ...base, cp: '75011' }, patch);
    expect(paris.region).toMatchObject({ mode: 'hourly-rate', coefficient: 1, hourlyRate: 56 });
    expect(lineOf(paris, 'pose').unitPriceHT).toBe(56);
    expect(lineOf(paris, 'structure').unitPriceHT).toBe(727.27);
    const lyon = estimate(base, patch);
    expect(lineOf(lyon, 'pose').unitPriceHT).toBe(45);
    expect(lyon.internal.warnings.some((warning) => plain(warning).includes('Aucun taux horaire pour le département 69'))).toBe(true);
  });

  it('signale une commune hors zone desservie', () => {
    const result = estimate({ ...base, cp: '33000' }, (config) => {
      config.regions.serviceArea = ['69', '01', '38'];
      return config;
    });
    expect(result.region.inServiceArea).toBe(false);
    expect(noticeOf(result, 'out-of-area')).toBeDefined();
    expect(result.internal.warnings.some((warning) => warning.includes('33'))).toBe(true);
    expect(noticeOf(estimate(base), 'out-of-area')).toBeUndefined();
  });
});

describe('pergola : urbanisme et délais', () => {
  it('applique les seuils de 5, 20 et 40 m² et la zone U', () => {
    expect(badgeOf(estimate({ ...base, largeur: 2, avancee: 2.5 }))).toBe('aucune-formalite');
    expect(badgeOf(estimate({ ...base, largeur: 2.1, avancee: 2.5 }))).toBe('dp');
    expect(badgeOf(estimate({ ...base, largeur: 4, avancee: 5 }))).toBe('dp');
    const mid = { ...base, largeur: 4.1, avancee: 5 };
    expect(badgeOf(estimate(mid))).toBe('pc');
    expect(badgeOf(estimate({ ...mid, zoneUrbaine: 'oui' }))).toBe('dp');
    expect(badgeOf(estimate({ ...mid, zoneUrbaine: 'non' }))).toBe('pc');
    // Autoportée : ce n'est pas une extension, la zone U n'y change rien.
    expect(badgeOf(estimate({ ...mid, zoneUrbaine: 'oui', implantation: 'autoportee' }))).toBe('pc');
    expect(badgeOf(estimate({ ...base, largeur: 7, avancee: 5.8, zoneUrbaine: 'oui' }))).toBe('pc');
    const notice = estimate(base).notices.find((candidate) => candidate.kind === 'urbanism');
    expect(plain(notice?.title ?? '')).toBe('Déclaration préalable (DP), à confirmer auprès de votre mairie (PLU)');
    expect(notice?.source?.date).toBe('2025-04-11');
  });

  it('donne un délai indicatif selon la gamme', () => {
    expect(estimate({ ...base, gamme: 'essentiel' }).leadTime).toMatchObject({ productionWeeks: [2, 4], installDays: [1, 3] });
    expect(estimate({ ...base, gamme: 'premium' }).leadTime).toMatchObject({ productionWeeks: [6, 10], installDays: [1, 3] });
    expect(pergolaInstallDays(15)).toBe(1);
    expect(pergolaInstallDays(15.1)).toBe(2);
    expect(pergolaInstallDays(30)).toBe(2);
    expect(pergolaInstallDays(42)).toBe(3);
  });
});

describe('pergola : bloc interne et erreurs', () => {
  it("signale les prix non calibrés à l'entreprise, jamais au particulier", () => {
    const result = estimate(base);
    expect(result.internal.uncalibratedKeys).toContain('base.bioclimatique.confort');
    expect(lineOf(result, 'structure').calibrated).toBe(false);
    expect(result.internal.usedGridKeys).toEqual(expect.arrayContaining(['base.bioclimatique.confort', 'pose.taux-horaire', 'pose.forfait', 'minimum-facturation']));
    const publicEstimate = toPublicEstimate(result);
    expect('internal' in publicEstimate).toBe(false);
    expect(JSON.stringify(publicEstimate)).not.toContain('non calibrés');
    expect(result.notices.every((notice) => !notice.text.includes('calibr'))).toBe(true);
  });

  it('retient le drapeau crédit seulement si le client l\'active', () => {
    expect(estimate(base).legalFlags).toEqual(['estimation-indicative', 'urbanisme']);
    const withCredit = estimate(base, (config) => {
      config.flags.credit = { mode: 'illustrative', taeg: 4.9, months: [12, 24] };
      return config;
    });
    expect(withCredit.legalFlags).toContain('credit');
  });

  it('refuse une option inconnue, une valeur hors bornes ou un type inattendu', () => {
    expect(() => estimate({ ...base, type: 'yourte' })).toThrow(EstimateError);
    expect(() => estimate({ ...base, largeur: 12 })).toThrow(EstimateError);
    expect(() => estimate({ ...base, largeur: '4' })).toThrow(EstimateError);
    expect(() => estimate({ ...base, options: ['jacuzzi'] })).toThrow(EstimateError);
    expect(() => estimate({ ...base, options: 'led' })).toThrow(EstimateError);
    expect(() => estimate({ ...base, cotesFermes: 1.5 })).toThrow(EstimateError);
    expect(() => estimate({ ...base, logementPlus2Ans: 'oui' })).toThrow(EstimateError);
  });

  it('échoue explicitement si une clé de grille manque', () => {
    const broken = structuredClone(template);
    delete broken.defaultGrid['base.bioclimatique.confort'];
    expect(() => computeEstimate(broken, client, base, { today: TODAY })).toThrow(GridKeyError);
    expect(() => computeEstimate(broken, client, base, { today: TODAY })).toThrow(/base\.bioclimatique\.confort/);
  });
});
