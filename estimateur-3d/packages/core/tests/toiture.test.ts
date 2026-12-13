import { describe, expect, it } from 'vitest';
import {
  TOITURE_INSULATIONS,
  TOITURE_LEVELS,
  TOITURE_MATERIALS,
  TOITURE_SHAPES,
  TOITURE_SLOPES,
  TOITURE_WORKS,
  computeEstimate,
  gutterLength,
  slopeFactor,
} from '../src/index';
import { assertConsistent, fixture, lineOf, noticeOf, plain } from './helpers';

const { template, client, estimate } = fixture('toiture');
/** Lyon : zone climatique H1, département sans coefficient dans la démo. */
const base = { cp: '69003', logementPlus2Ans: true, residencePrincipale: true, fibrocimentAvant1997: 'non', delai: 'moins-3-mois' };

describe('toiture : contrôles recalculés à la main', () => {
  it('réfection en tuile terre cuite, 100 m² au sol, pente moyenne, isolation sous rampants (valeurs par défaut)', () => {
    const result = estimate(base);
    assertConsistent(result);
    expect(result.status).toBe('priced');
    // S_toit = 100 × 1,05 / cos 35° = 128,18 → 128,2 m².
    expect(result.derived['roofSurface']?.value).toBe(128.2);
    // Prix lus TTC à 10 % : dépose 15–30 € → 13,636–27,273 € HT, milieu 20,45 ; écran 5–20 € → 11,36 ;
    // terre cuite confort 100 € → 90,91 ; échafaudage 10–15 € → 11,36 ; gouttière 42–85 €/ml → 57,73.
    expect(lineOf(result, 'depose')).toMatchObject({ quantity: 128.2, unitPriceHT: 20.45, totalHT: 2621.69, vatRate: 0.1 });
    expect(lineOf(result, 'ecran').totalHT).toBe(1456.35);
    expect(lineOf(result, 'couverture')).toMatchObject({ unitPriceHT: 90.91, totalHT: 11654.66 });
    // Isolation sous rampants 20–60 € HT → 40 € HT, TVA à 5,5 %.
    expect(lineOf(result, 'isolation')).toMatchObject({ unitPriceHT: 40, totalHT: 5128, vatRate: 0.055 });
    expect(lineOf(result, 'echafaudage').totalHT).toBe(1456.35);
    // Deux pans sur un plan de 14,14 × 7,07 m : 2 × 14,14 = 28,3 ml de gouttières.
    expect(lineOf(result, 'zinguerie')).toMatchObject({ quantity: 28.3, unit: 'ml', totalHT: 1633.76 });
    expect(result.lines.map((line) => line.id)).toEqual(['depose', 'ecran', 'couverture', 'isolation', 'echafaudage', 'zinguerie']);
    expect(result.totals).toMatchObject({ ht: 23950.81, ttc: 26115.15 });
    expect(result.totals.byVatRate.map((entry) => entry.rate)).toEqual([0.055, 0.1]);
    expect(result.range).toMatchObject({ lowTTC: 24800, centralTTC: 26100, highTTC: 30000 });
    // Repère abctravaux « réfection avec isolation » 160–300 €/m² : 20 512 à 38 460 € pour 128,2 m².
    expect(result.totals.ttc).toBeGreaterThan(128.2 * 160);
    expect(result.totals.ttc).toBeLessThan(128.2 * 300);
    // Prime CEE en zone H1 : 14,81 € × 128,2 m² = 1 898,64 → 1 899 €, datée du barème du 19/09/2026.
    const cee = result.energy?.aids.find((aid) => aid.id === 'cee-isolation-toiture');
    expect(cee).toMatchObject({ status: 'estimated', amount: 1899, scheduleDate: '2026-09-19', validUntil: '2027-04-30' });
    expect(result.energy?.aids.find((aid) => aid.id === 'mpr-isolation-toiture')?.status).toBe('not-eligible');
    expect(result.energy).toMatchObject({ aidsTotal: 1899, aidsScheduleDate: '2026-09-19', netCost: { low: 22901, high: 28101 } });
    expect(plain(result.energy?.aidNotes.join(' ') ?? '')).toContain('Éco-prêt à taux zéro : un prêt, pas une aide');
  });

  it('charpente et couverture en tuile béton confort, sans isolation : dans le repère « toiture neuve avec charpente »', () => {
    const result = estimate({ ...base, travaux: 'charpente-couverture', materiau: 'tuile-beton', isolation: 'aucune' });
    assertConsistent(result);
    // Charpente 80–200 € → 72,727–181,818 € HT, milieu 127,27 ; tuile béton confort 80 € → 72,73 € HT.
    expect(lineOf(result, 'charpente')).toMatchObject({ unitPriceHT: 127.27, totalHT: 16316.01 });
    expect(lineOf(result, 'couverture')).toMatchObject({ unitPriceHT: 72.73, totalHT: 9323.99 });
    expect(result.lines.map((line) => line.id)).toEqual(['depose', 'charpente', 'ecran', 'couverture', 'echafaudage', 'zinguerie']);
    expect(result.totals).toMatchObject({ ht: 32808.15 });
    expect(result.totals.byVatRate).toEqual([expect.objectContaining({ rate: 0.1 })]);
    // Dépose + charpente + écran + couverture : (2 621,69 + 16 316,01 + 1 456,35 + 9 323,99) × 1,1 / 128,2 = 255 € TTC/m²,
    // dans le repère abctravaux 170–320 €/m².
    const perM2 = ((2621.69 + 16316.01 + 1456.35 + 9323.99) * 1.1) / 128.2;
    expect(perM2).toBeGreaterThan(170);
    expect(perM2).toBeLessThan(320);
    // Sans isolation : ni bloc d'aides, ni mention datée.
    expect(result.energy).toBeUndefined();
  });

  it('quatre pans en ardoise premium sur charpente neuve, sarking, à Marseille : k_forme, zone H3, postes sur devis', () => {
    const result = estimate({
      ...base,
      cp: '13001',
      travaux: 'charpente-couverture',
      forme: 'quatre-pans',
      pente: 'forte',
      materiau: 'ardoise',
      gamme: 'premium',
      isolation: 'sarking',
      fenetresToit: 2,
      cheminees: 1,
      niveaux: 'r2',
      residencePrincipale: false,
      fibrocimentAvant1997: 'oui',
    });
    assertConsistent(result);
    // S_toit = 100 × 1,05 / cos 45° = 148,49 → 148,5 m² ; k_forme = 1 + (12 % + 25 %) / 2 = 1,185.
    expect(result.derived['roofSurface']?.value).toBe(148.5);
    // Ardoise haut de gamme 220 € TTC → 200 € HT × 1,185 = 237 € HT.
    expect(lineOf(result, 'couverture')).toMatchObject({ unitPriceHT: 237, totalHT: 35194.5 });
    // Sarking 120–280 € TTC à 5,5 % → 113,74–265,40 € HT, milieu 189,57 × 1,185 = 224,64 € HT.
    expect(lineOf(result, 'isolation')).toMatchObject({ unitPriceHT: 224.64, totalHT: 33359.04, vatRate: 0.055 });
    expect(lineOf(result, 'depose').unitPriceHT).toBe(24.24);
    expect(lineOf(result, 'charpente').unitPriceHT).toBe(150.82);
    // Quatre pans : périmètre 2 × (14,14 + 7,07) = 42,4 ml.
    expect(lineOf(result, 'zinguerie').quantity).toBe(42.4);
    // Fenêtres de toit et cheminée sans repère de prix : « sur devis ».
    expect(lineOf(result, 'fenetres-de-toit').totalHT).toBe(0);
    expect(lineOf(result, 'cheminees').totalHT).toBe(0);
    expect(result.status).toBe('partial');
    expect(result.totals.ht).toBe(100684.96);
    // Zone H3 : 8,01 € × 148,5 m² = 1 189,49 → 1 189 €.
    expect(result.energy?.aids[0]).toMatchObject({ status: 'estimated', amount: 1189 });
    expect(plain(result.energy?.aidNotes.join(' ') ?? '')).toContain('réservé à la résidence principale');
    expect(noticeOf(result, 'toiture-amiante')?.severity).toBe('warning');
    expect(result.internal.warnings.join(' ')).toContain('amiante');
  });

  it('nettoyage et traitement de 120 m² au sol, pente faible', () => {
    const result = estimate({ ...base, travaux: 'nettoyage', surfaceSol: 120, pente: 'faible' });
    assertConsistent(result);
    // S_toit = 120 × 1,05 / cos 20° = 134,08 → 134,1 m² ; 35–45 € TTC → 31,818–40,909 € HT, milieu 36,36.
    expect(lineOf(result, 'nettoyage')).toMatchObject({ quantity: 134.1, unitPriceHT: 36.36, totalHT: 4875.88 });
    expect(result.lines).toHaveLength(1);
    expect(result.totals.ttc).toBe(5363.47);
    // 40 € TTC/m², dans le repère Saint-Gobain 35–45 €.
    expect(36.36 * 1.1).toBeCloseTo(40, 0);
  });
});

describe('toiture : règles', () => {
  it('surface de toit saisie directement : la surface au sol est déduite de la pente', () => {
    const result = estimate({ ...base, modeSurface: 'toit', surfaceToit: 150 });
    expect(result.derived['roofSurface']?.value).toBe(150);
    expect(result.derived['groundSurface']?.value).toBe(117);
    expect(slopeFactor('moyenne')).toBeCloseTo(1.2818, 4);
    expect(slopeFactor(null)).toBe(1.05);
    expect(gutterLength('monopente', 100)).toBe(14.1);
  });

  it('toit plat : étanchéité, ni écran ni isolation proposés', () => {
    const result = estimate({ ...base, forme: 'plat', surfaceSol: 80, zinguerie: false, niveaux: 'plain-pied' });
    assertConsistent(result);
    // 80 × 1,05 = 84 m² ; toit plat 100–230 € TTC → 90,91–209,09 € HT, milieu 150.
    expect(lineOf(result, 'couverture')).toMatchObject({ quantity: 84, unitPriceHT: 150 });
    expect(result.lines.map((line) => line.id)).toEqual(['depose', 'couverture', 'echafaudage']);
    expect(result.energy).toBeUndefined();
  });

  it('réparation au forfait info.fr, sans surface ni échafaudage', () => {
    const result = estimate({ ...base, travaux: 'reparation' });
    // 900–3 300 € TTC → 818,18–3 000 € HT, milieu 1 909,09.
    expect(result.lines).toEqual([expect.objectContaining({ id: 'reparation', totalHT: 1909.09, vatRate: 0.1 })]);
    expect(noticeOf(result, 'toiture-reparation')).toBeDefined();
  });

  it('logement de moins de 2 ans : TVA à 20 % partout et prime CEE non éligible', () => {
    const result = estimate({ ...base, logementPlus2Ans: false });
    expect(result.totals.byVatRate).toEqual([expect.objectContaining({ rate: 0.2 })]);
    expect(result.energy?.aids[0]?.status).toBe('not-eligible');
    expect(result.energy?.aidsTotal).toBeNull();
  });

  it('outre-mer : prime non chiffrée, faute de zone climatique métropolitaine', () => {
    const result = estimate({ ...base, cp: '97400' });
    expect(result.energy?.aids[0]?.status).toBe('not-computed');
  });

  it('barème CEE daté : rien de chiffré après le 30/04/2027, l’entreprise est prévenue', () => {
    const later = computeEstimate(template, client, base, { today: '2027-05-01' });
    expect(later.energy?.aids.some((aid) => aid.id === 'cee-isolation-toiture')).toBe(false);
    expect(later.energy?.aidsTotal).toBeNull();
    expect(later.internal.warnings.join(' ')).toContain('cee-isolation-toiture');
    const before = computeEstimate(template, client, base, { today: '2026-09-01' });
    expect(before.energy?.aids[0]?.status).toBe('not-computed');
  });

  it('mentions : aides datées, RGE, France Rénov’ et démarchage', () => {
    expect(estimate(base).legalFlags).toEqual(['estimation-indicative', 'france-renov', 'demarchage-interdit', 'aides-datees', 'rge', 'opt-in-telephone']);
    expect(client.flags.franceRenov).toBe(true);
  });

  it('calcule chaque option de chaque champ sans erreur', () => {
    const cases = [
      ...TOITURE_WORKS.map((travaux) => ({ travaux })),
      ...TOITURE_SHAPES.map((forme) => ({ forme })),
      ...TOITURE_SLOPES.map((pente) => ({ pente })),
      ...TOITURE_MATERIALS.flatMap((materiau) => ['essentiel', 'confort', 'premium'].map((gamme) => ({ materiau, gamme }))),
      ...TOITURE_INSULATIONS.map((isolation) => ({ isolation })),
      ...TOITURE_LEVELS.map((niveaux) => ({ niveaux })),
      ...['oui', 'non', 'ne-sait-pas'].map((fibrocimentAvant1997) => ({ fibrocimentAvant1997 })),
      { fenetresToit: 10, lucarnes: 6, cheminees: 4 },
      { modeSurface: 'toit', surfaceToit: 600 },
      { surfaceSol: 300, pente: 'forte', forme: 'complexe' },
    ];
    for (const extra of cases) assertConsistent(estimate({ ...base, ...extra }));
  });
});

describe('toiture : paragraphes de TVA', () => {
  it('dit « Le taux définitif figure sur le devis » une seule fois, à la fin du dernier taux', () => {
    const vat = estimate(base).notices.filter((notice) => notice.kind === 'vat');
    expect(vat.map((notice) => notice.code)).toEqual(['vat-toiture-renovation', 'vat-toiture-isolation']);
    const finals = vat.filter((notice) => plain(notice.text).includes('Le taux définitif figure sur le devis.'));
    expect(finals.map((notice) => notice.code)).toEqual(['vat-toiture-isolation']);
    expect(plain(vat[1]!.text)).toMatch(/Le taux définitif figure sur le devis\.$/);
  });
});
