import { describe, expect, it } from 'vitest';
import {
  classifiedDepartments,
  PV_YIELD,
  pvLayout,
  pvOrientationFactor,
  pvPan,
  pvProduction,
  shareableFieldIds,
} from '../src/index';
import type { Estimate, EstimatorInput } from '../src/index';
import { fixture, lineOf, noticeOf, plain } from './helpers';

const pv = fixture('photovoltaique');

/** Maison à Lyon, toit à deux pans plein sud incliné à 30°, pan de 30 m², facture de 120 € par mois. */
const BASE: EstimatorInput = {
  formeToit: 'deux-pans',
  orientation: 'sud',
  inclinaison: 30,
  surfacePan: 30,
  facture: 120,
  presenceJournee: 'souvent',
  pilotables: [],
  batterie: 'non',
  gamme: 'standard',
  cp: '69003',
  delai: '3-6-mois',
};

function estimate(patch: EstimatorInput = {}): Estimate {
  return pv.estimate({ ...BASE, ...patch });
}

describe('photovoltaïque : calepinage et production', () => {
  it('remplit le pan de modules avec 30 cm de marge, en portrait ou en paysage', () => {
    // 30 m² : pan de 7,75 × 3,87 m ; utile 7,15 × 3,27 m ; paysage 4 × 2 = 8 (portrait 6 × 1 = 6).
    expect(pvLayout('deux-pans', 30, 30)).toMatchObject({ orientation: 'landscape', columns: 4, rows: 2, count: 8, kWc: 3.4 });
    // 50 m² : pan de 10 × 5 m ; portrait 8 × 2 = 16, soit 6,8 kWc.
    expect(pvLayout('deux-pans', 50, 30)).toMatchObject({ orientation: 'portrait', columns: 8, rows: 2, count: 16, kWc: 6.8 });
    expect(pvLayout('appentis', 50, 10).count).toBe(16);
    expect(pvLayout('deux-pans', 80, 45)).toMatchObject({ count: 30, kWc: 12.75 });
  });

  it('pan de quatre pans en trapèze : la largeur utile se réduit en montant vers le faîtage', () => {
    const pan = pvPan('quatre-pans', 40, 35);
    expect(pan.length).toBeCloseTo(Math.sqrt(20), 6);
    expect((pan.width + pan.topWidth) / 2).toBeCloseTo(2 * pan.length, 6);
    expect(pan.width - pan.topWidth).toBeCloseTo(2 * pan.length * Math.cos((35 * Math.PI) / 180), 6);
    // 2 rangées en portrait : 5 modules sous les arêtiers (7 tiendraient sur le rectangle).
    expect(pvLayout('quatre-pans', 40, 35)).toMatchObject({ orientation: 'portrait', columns: 5, rows: 2, count: 10, kWc: 4.25 });
  });

  it('toit plat : rangées en paysage inclinées à 10°, espacées, à 1 m des bords', () => {
    // 60 m² : 9,49 × 6,32 m ; 4 colonnes ; rangées de 1,72 m (1,134 × cos 10° + 0,6) : 2.
    expect(pvLayout('plat', 60, 0)).toMatchObject({ orientation: 'landscape', columns: 4, rows: 2, count: 8 });
    expect(pvLayout('plat', 10, 0).count).toBe(0);
  });

  it('corrige le productible optimal selon l’inclinaison et l’orientation', () => {
    expect(pvOrientationFactor('sud', 30)).toBe(1);
    expect(pvOrientationFactor('sud', 0)).toBe(0.875);
    expect(pvOrientationFactor('est-ouest', 0)).toBe(0.875);
    expect(pvOrientationFactor('sud-est-ouest', 30)).toBeCloseTo(0.95, 10);
    expect(pvOrientationFactor('est-ouest', 30)).toBeCloseTo(0.8, 10);
    expect(pvOrientationFactor('sud', 45)).toBeCloseTo(0.91, 10);
    expect(pvOrientationFactor('est-ouest', 15)).toBeCloseTo(0.9375 * 0.9, 10);
    expect(pvProduction(3.4, '69', 'sud', 30)).toBeCloseTo(3.4 * 1258, 6);
    expect(pvProduction(3.4, '974', 'sud', 30)).toBeNull();
    expect(pvProduction(3.4, null, 'sud', 30)).toBeNull();
  });

  it('a un productible pour chacun des 96 départements métropolitains, Corse comprise', () => {
    expect(Object.keys(PV_YIELD).sort()).toEqual([...classifiedDepartments()].sort());
    expect(PV_YIELD['2A']).toBe(1422);
    expect(PV_YIELD['2B']).toBe(1510);
    for (const value of Object.values(PV_YIELD)) expect(value).toBeGreaterThanOrEqual(1009);
  });
});

describe('photovoltaïque : estimations de contrôle', () => {
  it('3,4 kWc à Lyon : prix interpolé entre 3 et 6 kWc, production et économies', () => {
    const result = estimate();
    // 1,67 €/Wc HT à 3 kWc, 1,39 à 6 kWc : 1,67 − 0,28 × 0,4 / 3 = 1,63267 €/Wc, soit 1 632,67 € HT le kWc.
    expect(lineOf(result, 'installation')).toMatchObject({ quantity: 3.4, unitPriceHT: 1632.67, vatRate: 0.2, totalHT: 5551.08, totalTTC: 6661.3 });
    expect(plain(lineOf(result, 'installation').label)).toBe(
      'Installation photovoltaïque de 3,4 kWc : 8 modules de 425 Wc, onduleur, pose et mise en service',
    );
    expect(lineOf(result, 'raccordement').unitPriceHT).toBe(0);
    expect(result.status).toBe('partial');
    expect(result.range).toMatchObject({ lowTTC: 6300, centralTTC: 6700, highTTC: 7700 });
    // 3,4 × 1 258 = 4 277,2 kWh ; ±10 %.
    expect(result.energy!.sizing).toMatchObject({ value: 4280, low: 3850, high: 4700, unit: 'kWh par an' });
    // 65 % × 4 277,2 = 2 780,18 kWh × 0,2001 € + 1 497,02 kWh × 0,011 € = 572,78 € ; ±15 %.
    expect(result.energy!.savings).toMatchObject({ low: 490, high: 660 });
    // 6 300 ÷ 660 = 9,5 → 9 ; 7 700 ÷ 490 = 15,7 → 16.
    expect(result.energy!.payback).toEqual({ low: 9, high: 16 });
    expect(result.energy!.paybackBasis).toMatchObject({ kind: 'price', partial: true });
  });

  it('6,8 kWc avec batterie : prix des repères de 6 et 9 kWc, batterie au haut de sa fourchette', () => {
    const result = estimate({ surfacePan: 50, batterie: 'oui' });
    expect(lineOf(result, 'installation')).toMatchObject({ quantity: 6.8, unitPriceHT: 1390, totalHT: 9452 });
    expect(lineOf(result, 'batterie').unitPriceHT).toBe(1166.67);
    expect(lineOf(result, 'batterie-pose').unitPriceHT).toBe(3333.33);
    // 13 952 € HT, 16 742,40 € TTC.
    expect(result.range).toMatchObject({ lowTTC: 15900, centralTTC: 16700, highTTC: 19300 });
    expect(noticeOf(result, 'pv-batterie')).toBeDefined();
  });

  it('quatre pans à 35° et toit plat : production corrigée', () => {
    const hip = estimate({ formeToit: 'quatre-pans', surfacePan: 40, inclinaison: 35 });
    expect(lineOf(hip, 'installation')).toMatchObject({ quantity: 4.25, unitPriceHT: 1553.33 });
    expect(hip.range).toMatchObject({ lowTTC: 7500, centralTTC: 7900, highTTC: 9100 });
    expect(hip.energy!.sizing!.value).toBe(5350);
    const flat = estimate({ formeToit: 'plat', surfacePan: 60, orientation: 'est-ouest', inclinaison: 45 });
    // Orientation et pente ignorées : supports à 10° vers le sud, 91,7 % du productible.
    expect(flat.energy!.sizing!.value).toBe(3920);
    expect(noticeOf(flat, 'pv-toit-plat')).toBeDefined();
  });

  it('au-delà de 9 kWc et de la consommation : taux réduit exclu, autoconsommation plafonnée', () => {
    const result = estimate({ surfacePan: 80, orientation: 'est-ouest', cp: '13001' });
    expect(lineOf(result, 'installation').quantity).toBe(12.75);
    expect(result.energy!.sizing!.value).toBe(15760);
    // 12,75 × 1 545 × 0,8 = 15 759 kWh ; consommation 1 440 € ÷ 0,2001 = 7 196 kWh, toute autoconsommée.
    expect(result.energy!.savings).toMatchObject({ low: 1300, high: 1760 });
    expect(plain(result.energy!.savings!.assumptions[0]!)).toContain('plafonnée à votre consommation estimée');
    expect(plain(noticeOf(result, 'vat-pv-installation')!.text)).toContain('Avec 12,75 kWc, au-delà de 9 kWc, le taux de 5,5 % ne s’applique pas. Le taux définitif');
  });
});

describe('photovoltaïque : TVA, aides et cas particuliers', () => {
  it('TVA à 20 % sur toutes les lignes, gamme premium comprise ; les critères du 5,5 % sont affichés', () => {
    const result = estimate({ gamme: 'premium', batterie: 'oui' });
    for (const line of result.lines) expect(line.vatRate, line.id).toBe(0.2);
    expect(lineOf(result, 'premium').unitPriceHT).toBe(0);
    // Un seul paragraphe de TVA : le taux retenu, ses conditions, puis la confirmation par le devis.
    const vatNotices = result.notices.filter((notice) => notice.kind === 'vat');
    expect(vatNotices.map((notice) => notice.code)).toEqual(['vat-pv-installation']);
    const vat = plain(vatNotices[0]!.text);
    expect(vat).toMatch(/^TVA retenue : 20 % \(installation photovoltaïque\)\. Le taux réduit de 5,5 % ne s’applique, depuis le 01\/12\/2026, qu’à une installation de 9 kWc au plus/);
    expect(vat).toContain('bilan carbone inférieur à 530 kgCO2eq par kWc');
    expect(vat).toMatch(/le taux dépend donc du matériel retenu\. Le taux définitif figure sur le devis\.$/);
    expect(vatNotices[0]!.source?.date).toBe('2026-11-25');
  });

  it('le paragraphe de TVA suit le taux réellement retenu, même imposé par l’entreprise', () => {
    const result = pv.estimate(BASE, (client) => ({ ...client, vatOverrides: [{ ruleId: 'pv-installation', rate: 0.055, note: 'Kit conforme à l’arrêté.' }] }));
    for (const line of result.lines.filter((candidate) => !candidate.unpriced)) expect(line.vatRate, line.id).toBe(0.055);
    const vatNotices = result.notices.filter((notice) => notice.kind === 'vat');
    expect(vatNotices).toHaveLength(1);
    expect(plain(vatNotices[0]!.text)).toMatch(/^TVA retenue : 5,5 % \(installation photovoltaïque\)\. Le taux réduit/);
  });

  it('aucune aide estimée : prime à l’autoconsommation supprimée, pas de MaPrimeRénov’', () => {
    const energy = estimate().energy!;
    expect(energy.aids).toEqual([]);
    expect(energy.aidsTotal).toBeNull();
    expect(energy.netCost).toBeNull();
    expect(plain(energy.aidNotes.join(' '))).toContain('Prime à l’autoconsommation supprimée pour les demandes de raccordement déposées depuis le 05/06/2026');
    expect(plain(energy.aidNotes.join(' '))).toContain('MaPrimeRénov’ ne finance pas les panneaux photovoltaïques.');
    expect(plain(noticeOf(estimate(), 'pv-rachat')!.text)).toContain('1,1 c€ le kWh');
  });

  it('outre-mer : prix et production à établir, sans les taux ni le tarif de rachat de la métropole', () => {
    const result = estimate({ cp: '97400' });
    expect(result.status).toBe('quote-only');
    expect(result.energy!.sizing).toBeNull();
    expect(plain(result.energy!.sizingNote!)).toContain('outre-mer');
    expect(plain(noticeOf(result, 'pv-tva')!.text)).toContain('diffèrent de ceux de la métropole');
    expect(noticeOf(result, 'vat-pv-installation')).toBeUndefined();
    expect(noticeOf(result, 'pv-rachat')).toBeUndefined();
    expect(result.energy!.payback).toBeNull();
  });

  it('pan trop petit pour un module : rien n’est chiffré, l’entreprise étudie la toiture', () => {
    const result = estimate({ formeToit: 'plat', surfacePan: 10 });
    expect(result.status).toBe('quote-only');
    expect(noticeOf(result, 'pv-pan-trop-petit')).toBeDefined();
    expect(result.energy!.savings).toBeNull();
  });

  it('absence en journée et appareils pilotables : conseils, sans effet chiffré', () => {
    expect(plain(noticeOf(estimate({ presenceJournee: 'rarement' }), 'pv-autoconsommation')!.text)).toContain('Absent en journée');
    expect(noticeOf(estimate({ pilotables: ['ballon'] }), 'pv-autoconsommation')).toBeDefined();
    expect(estimate({ presenceJournee: 'rarement' }).energy!.savings).toEqual(estimate().energy!.savings);
  });

  it('laisse la facture et les habitudes du foyer hors du lien de partage', () => {
    const ids = shareableFieldIds(pv.template);
    expect(ids).toEqual(expect.arrayContaining(['formeToit', 'orientation', 'inclinaison', 'surfacePan', 'batterie', 'gamme', 'cp']));
    for (const id of ['facture', 'presenceJournee', 'pilotables']) expect(ids).not.toContain(id);
  });

  it('affiche puissance, panneaux et production sur la vue', () => {
    expect(Object.keys(estimate().derived).slice(0, 3)).toEqual(['puissance', 'panneaux', 'production']);
  });

});
