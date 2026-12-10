import { describe, expect, it } from 'vitest';
import { CARPORT_PRESETS, CARPORT_VEHICLE_DIMENSIONS, carportInstallDays, generateOffers, toPublicEstimate } from '../src/index';
import { TODAY, assertConsistent, badgeOf, calibrated, fixture, lineOf, noticeOf } from './helpers';

const { template, client, estimate } = fixture('carport');
const base = { logementPlus2Ans: true, cp: '69003' };

describe('carport : cas nominaux et bornes', () => {
  it('alu autoporté 6 × 5 m, toit polycarbonate', () => {
    const result = estimate(base);
    assertConsistent(result);
    expect(result.status).toBe('priced');
    expect(lineOf(result, 'structure')).toMatchObject({ quantity: 30, unitPriceHT: 166.67, totalHT: 5000.1, vatRate: 0.2 });
    expect(lineOf(result, 'pose')).toMatchObject({ quantity: 28, unitPriceHT: 45, totalHT: 1260 });
    expect(lineOf(result, 'pose-forfait').totalHT).toBe(430);
    expect(result.totals).toMatchObject({ ht: 6690.1, vat: 1338.02, ttc: 8028.12 });
    expect(result.range).toMatchObject({ lowTTC: 7600, centralTTC: 8000, highTTC: 9200 });
    expect(result.lines.some((line) => line.id === 'toit')).toBe(false);
    expect(result.leadTime?.installDays).toEqual([1, 2]);
  });

  it('bornes et matériaux', () => {
    const smallest = estimate({ ...base, materiau: 'acier', largeur: 2.5, profondeur: 4.5 });
    const largest = estimate({ ...base, materiau: 'alu', largeur: 8, profondeur: 7.5, toit: 'solaire' });
    assertConsistent(smallest);
    assertConsistent(largest);
    expect(smallest.derived['surface']?.value).toBe(11.25);
    expect(largest.derived['surface']?.value).toBe(60);
    expect(largest.totals.ttc).toBeGreaterThan(smallest.totals.ttc);
    const [acier, bois, alu] = ['acier', 'bois', 'alu'].map((materiau) => estimate({ ...base, materiau }).totals.ht);
    expect(acier).toBeLessThan(bois ?? 0);
    expect(bois).toBeLessThan(alu ?? 0);
    expect(carportInstallDays(20)).toBe(1);
    expect(carportInstallDays(20.1)).toBe(2);
    expect(CARPORT_PRESETS.map((preset) => `${preset.largeur}x${preset.profondeur}`)).toEqual(['5x5', '6x5', '6x6', '7.5x5.5']);
    expect(CARPORT_VEHICLE_DIMENSIONS['camping-car'].hauteur).toBe(2.8);
  });

  it('une surface plus grande donne un prix plus élevé', () => {
    for (const materiau of ['alu', 'bois', 'acier']) {
      let previous = 0;
      for (let largeur = 2.5; largeur <= 8; largeur += 0.5) {
        const total = estimate({ ...base, materiau, largeur, sol: 'dalle', toit: 'bac-acier' }).totals.ttc;
        expect(total).toBeGreaterThan(previous);
        previous = total;
      }
    }
  });

  it('chaque option, chaque toit et chaque sol augmente le prix ou le laisse inchangé', () => {
    const reference = estimate(base).totals.ht;
    for (const option of template.fields['options']?.options ?? []) {
      expect(estimate({ ...base, options: [option.id] }).totals.ht).toBeGreaterThan(reference);
    }
    for (const sol of ['plots', 'gravier-stabilise', 'dalle']) {
      expect(lineOf(estimate({ ...base, sol }), 'sol')).toMatchObject({ category: 'civil', quantity: 30 });
      expect(estimate({ ...base, sol }).totals.ht).toBeGreaterThan(reference);
    }
    expect(lineOf(estimate({ ...base, toit: 'bac-acier' }), 'toit')).toMatchObject({ quantity: 30, unitPriceHT: 18.75 });
    expect(estimate({ ...base, vehicules: 'camping-car', hauteur: 2.8, ral: 'ral-9005' }).totals.ht).toBe(reference);
  });
});

describe('carport : TVA par ligne', () => {
  it('20 % en autoporté, 10 % en adossé ou entre deux murs sur un logement de plus de 2 ans', () => {
    expect(estimate(base).lines.every((line) => line.vatRate === 0.2 && line.vatRuleId === 'carport-autoporte')).toBe(true);
    const adosse = estimate({ ...base, implantation: 'adosse' });
    expect(adosse.lines.every((line) => line.vatRate === 0.1 && line.vatRuleId === 'carport-adosse')).toBe(true);
    // Adossé : −15 % sur la structure.
    expect(lineOf(adosse, 'structure').unitPriceHT).toBe(141.67);
    expect(lineOf(estimate({ ...base, implantation: 'entre-murs' }), 'structure')).toMatchObject({ vatRate: 0.1, vatRuleId: 'carport-entre-murs' });
    expect(lineOf(estimate({ ...base, implantation: 'adosse', logementPlus2Ans: false }), 'structure').vatRate).toBe(0.2);
  });

  it('laisse le client trancher le cas du carport autoporté', () => {
    const result = estimate(base, (config) => {
      config.vatOverrides = [{ ruleId: 'carport-autoporte', rate: 0.1, note: 'Validé par le comptable' }];
      return config;
    });
    expect(lineOf(result, 'structure').vatRate).toBe(0.1);
    expect(result.internal.vatOverrides).toHaveLength(1);
  });
});

describe('carport solaire', () => {
  const solar = { ...base, toit: 'solaire', consoAnnuelle: 6000, vehiculeElectrique: true };

  it('chiffre le toit solaire depuis la grille, à 20 % par défaut', () => {
    const result = estimate(solar);
    assertConsistent(result);
    const roof = lineOf(result, 'toit');
    expect(roof).toMatchObject({ category: 'supply', quantity: 30, vatRate: 0.2, vatRuleId: 'carport-toit-solaire' });
    expect(roof.gridKeys).toContain('toit.solaire');
    // Milieu de la fourchette 166,67–305,56 €/m² HT.
    expect(roof.unitPriceHT).toBeGreaterThan(236);
    expect(roof.unitPriceHT).toBeLessThan(236.2);
    expect(result.totals.ht).toBeGreaterThan(estimate(base).totals.ht + 7000);
    // Adossé : la structure passe à 10 %, le toit solaire reste à 20 %.
    const adosse = estimate({ ...solar, implantation: 'adosse' });
    expect(lineOf(adosse, 'structure').vatRate).toBe(0.1);
    expect(lineOf(adosse, 'toit').vatRate).toBe(0.2);
    expect(adosse.totals.byVatRate.map((entry) => entry.rate)).toEqual([0.1, 0.2]);
    const forced = estimate(solar, (config) => {
      config.vatOverrides = [{ ruleId: 'carport-toit-solaire', rate: 0.055, note: 'Installation éligible, 6 critères remplis' }];
      return config;
    });
    expect(lineOf(forced, 'toit').vatRate).toBe(0.055);
  });

  it("n'affiche aucune estimation de production et le dit clairement", () => {
    const result = estimate(solar);
    expect(noticeOf(result, 'carport-solar-no-production')?.severity).toBe('warning');
    expect(noticeOf(result, 'carport-solar-vat')?.kind).toBe('vat');
    expect(Object.keys(result.derived).sort()).toEqual(['installDays', 'surface']);
    expect(result.separate).toEqual([]);
    expect(JSON.stringify(toPublicEstimate(result))).not.toMatch(/kWh|kWc par an|rentabilis/);
    expect(result.legalFlags).toEqual(expect.arrayContaining(['france-renov', 'demarchage-interdit']));
    expect(result.internal.warnings.some((warning) => warning.includes('module photovoltaïque'))).toBe(true);
    expect(estimate(base).legalFlags).not.toContain('demarchage-interdit');
    expect(noticeOf(estimate(base), 'carport-solar-no-production')).toBeUndefined();
  });
});

describe('carport : neige et vent, urbanisme, minimum', () => {
  it('applique la majoration neige/vent du département quand la grille la fournit', () => {
    const patch = (config: typeof client) => {
      config.grid['majoration.neige-vent.dept.73'] = calibrated(20, '%');
      return config;
    };
    const lyon = estimate(base, patch);
    const savoie = estimate({ ...base, cp: '73000' }, patch);
    expect(lyon.totals.ht).toBe(6690.1);
    expect(lineOf(savoie, 'structure').unitPriceHT).toBe(200);
    expect(lineOf(savoie, 'pose').unitPriceHT).toBe(54);
    expect(lineOf(savoie, 'structure').gridKeys).toContain('majoration.neige-vent.dept.73');
    expect(savoie.totals.ht).toBeGreaterThan(lyon.totals.ht * 1.19);
    expect(lyon.internal.warnings.some((warning) => warning.includes('neige et vent'))).toBe(true);
    assertConsistent(savoie);
  });

  it('applique les seuils d\'urbanisme et prévient pour la taxe d\'aménagement', () => {
    expect(badgeOf(estimate({ ...base, largeur: 4, profondeur: 4.5 }))).toBe('dp');
    expect(badgeOf(estimate({ ...base, largeur: 4, profondeur: 5 }))).toBe('dp');
    expect(badgeOf(estimate(base))).toBe('pc');
    expect(badgeOf(estimate({ ...base, zoneUrbaine: 'oui' }))).toBe('pc');
    expect(badgeOf(estimate({ ...base, implantation: 'adosse', zoneUrbaine: 'oui' }))).toBe('dp');
    expect(badgeOf(estimate({ ...base, implantation: 'adosse', zoneUrbaine: 'non' }))).toBe('pc');
    expect(badgeOf(estimate({ ...base, implantation: 'adosse', zoneUrbaine: 'oui', largeur: 7.5, profondeur: 5.5 }))).toBe('pc');
    expect(noticeOf(estimate(base), 'carport-parking-tax')).toMatchObject({ kind: 'legal', severity: 'warning' });
    expect(estimate(base).legalFlags).toContain('taxe-amenagement');
  });

  it('applique le minimum de facturation et le coefficient régional', () => {
    const result = estimate({ ...base, materiau: 'acier', largeur: 2.5, profondeur: 4.5 }, (config) => {
      config.grid['minimum-facturation'] = calibrated(5000);
      return config;
    });
    expect(result.totals.ht).toBe(5000);
    expect(lineOf(result, 'minimum-facturation').vatRate).toBe(0.2);
    expect(estimate({ ...base, cp: '75011' }).totals.ht).toBeGreaterThan(estimate(base).totals.ht * 1.23);
  });

  it("n'a pas d'offres A/B/C : le brief ne prévoit pas de gamme", () => {
    expect(generateOffers(template, client, base, { today: TODAY })).toEqual([]);
  });
});
