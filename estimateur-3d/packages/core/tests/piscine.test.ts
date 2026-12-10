import { describe, expect, it } from 'vitest';
import { computeTaxeAmenagement, finishGroup, poolVolume, scoreLead, spaTier, tiledSurface } from '../src/index';
import { assertConsistent, badgeOf, calibrated, fixture, lineOf, noticeOf, plain } from './helpers';

const { template, client, estimate } = fixture('piscine');
const base = { cp: '69003', calendrier: 'cet-ete' };
const noDeck = { ...base, plageSurface: 0 };

describe('piscine : contrôles recalculés à la main', () => {
  it('coque 8 × 4 m, alarme, plage en pierre de 20 m² (valeurs par défaut)', () => {
    const result = estimate(base);
    assertConsistent(result);
    expect(result.status).toBe('priced');
    expect(result.derived['surface']?.value).toBe(32);
    expect(result.derived['volume']).toMatchObject({ value: 43.2, unit: 'm³' });
    // Bassin : part fixe 9 375–11 562,50 € TTC → 7 812,50–9 635,42 € HT, milieu 8 723,96 ;
    // 312,50–468,75 € TTC/m² → 260,42–390,63 € HT, milieu 325,525 ; 8 723,96 + 32 × 325,525 = 19 140,76 € HT.
    expect(lineOf(result, 'bassin')).toMatchObject({ quantity: 1, unitPriceHT: 19140.76, vatRate: 0.2, category: 'supply' });
    // 19 140,76 × 1,2 = 22 968,91 € TTC : dans le repère « coque posée 8 × 4 m 18–30 k€ ».
    expect(lineOf(result, 'bassin').totalTTC).toBeGreaterThanOrEqual(18000);
    expect(lineOf(result, 'bassin').totalTTC).toBeLessThanOrEqual(30000);
    // Terrassement 1,5–3 k€ TTC ramené à 32 m² : 39,06–78,13 € HT/m², milieu 58,60 ; × 32 = 1 875,20.
    expect(lineOf(result, 'terrassement')).toMatchObject({ quantity: 32, unit: 'm²', unitPriceHT: 58.6, totalHT: 1875.2 });
    // Filtration 400–800 € TTC → 500 € HT ; local technique 800–1 500 € → 958,34 € HT ; alarme 150–800 € → 395,84 € HT.
    expect(lineOf(result, 'filtration').totalHT).toBe(500);
    expect(lineOf(result, 'local-technique').totalHT).toBe(958.34);
    expect(lineOf(result, 'securite')).toMatchObject({ totalHT: 395.84, label: expect.stringContaining('alarme') });
    // Plage en pierre 100–200 €/m² TTC → 125 € HT × 20 m².
    expect(lineOf(result, 'plage')).toMatchObject({ quantity: 20, unitPriceHT: 125, totalHT: 2500 });
    expect(result.lines.map((line) => line.id)).toEqual(['bassin', 'terrassement', 'filtration', 'local-technique', 'securite', 'plage']);
    expect(result.totals).toMatchObject({ ht: 25370.14, ttc: 30444.17 });
    expect(result.range).toMatchObject({ lowTTC: 28900, centralTTC: 30400, highTTC: 35000 });
    // Somme des repères de la source pour ce projet : 22 850 à 40 100 € TTC.
    expect(result.totals.ttc).toBeGreaterThan(22850);
    expect(result.totals.ttc).toBeLessThan(40100);
    expect(result.leadTime).toBeNull();
  });

  it('repères de taille de la coque : 6 × 3 m et 10 × 5 m au milieu de leur fourchette', () => {
    // La droite passe par les deux repères : 17 500 € TTC (15–20 k€) et 30 000 € TTC (25–35 k€).
    const small = estimate({ ...noDeck, longueur: 6, largeur: 3 });
    const large = estimate({ ...noDeck, longueur: 10, largeur: 5 });
    expect(lineOf(small, 'bassin').totalTTC).toBeCloseTo(17500, 0);
    expect(lineOf(large, 'bassin').totalTTC).toBeCloseTo(30000, 0);
    // Une mini-piscine de 3 × 3 m prolonge la même droite : 9 375 + 312,50 × 9 à 11 562,50 + 468,75 × 9 € TTC.
    const mini = estimate({ ...noDeck, type: 'mini', longueur: 3, largeur: 3 });
    expect(lineOf(mini, 'bassin').totalTTC).toBeCloseTo((9375 + 312.5 * 9 + 11562.5 + 468.75 * 9) / 2, 0);
    expect(noticeOf(mini, 'piscine-mini-trop-grande')).toBeUndefined();
    expect(noticeOf(estimate({ ...noDeck, type: 'mini' }), 'piscine-mini-trop-grande')?.severity).toBe('warning');
  });

  it('béton 8 × 4 m en liner : bassin et liner au milieu des repères de la source', () => {
    const result = estimate({ ...noDeck, type: 'beton' });
    assertConsistent(result);
    // Béton coulé 8 × 4 m 20–35 k€ TTC : 27 500 € TTC ; liner 3–5 k€ : 4 000 € TTC pour 32 m².
    expect(lineOf(result, 'bassin').totalTTC).toBeCloseTo(27500, 0);
    expect(lineOf(result, 'revetement')).toMatchObject({ quantity: 32, unitPriceHT: 104.17, totalHT: 3333.44 });
    expect(result.lines.map((line) => line.id)).toEqual(['bassin', 'revetement', 'terrassement', 'filtration', 'local-technique', 'securite']);
    expect(result.totals.ttc).toBe(35975.55);
    // Forme libre : piscine sur mesure 40–60 k€, soit 50 000 € TTC pour 8 × 4 m.
    expect(lineOf(estimate({ ...noDeck, type: 'beton', forme: 'libre' }), 'bassin').totalTTC).toBeCloseTo(50000, 0);
    // Carrelage : fond et parois, 32 + 2 × (8 + 4) × 1,35 = 64,4 m² à 80–150 € TTC.
    const tiles = estimate({ ...noDeck, type: 'beton', revetement: 'carrelage' });
    expect(lineOf(tiles, 'revetement')).toMatchObject({ quantity: 64.4, unitPriceHT: 95.84 });
    expect(tiledSurface(8, 4)).toBe(64.4);
  });

  it('terrain, sécurité et confort : un poste par choix, sans source il reste à préciser', () => {
    const result = estimate({ ...noDeck, terrain: 'roche', securite: 'volet', confort: ['pac', 'led', 'robot', 'electrolyseur', 'escalier'] });
    assertConsistent(result);
    expect(result.status).toBe('partial');
    // Roche 3–8 k€ TTC ramené à 32 m² ; étude de sol G1 500–1 500 € ; volet immergé 4–8 k€.
    expect(lineOf(result, 'terrassement').totalTTC).toBeCloseTo(5500, 0);
    expect(lineOf(result, 'etude-sol').totalTTC).toBeCloseTo(1000, 0);
    expect(lineOf(result, 'securite').totalTTC).toBeCloseTo(6000, 0);
    expect(lineOf(result, 'confort-pac').totalTTC).toBeCloseTo(9000, 0);
    expect(lineOf(result, 'confort-led').totalTTC).toBeCloseTo(1500, 0);
    expect(lineOf(result, 'confort-robot').totalTTC).toBeCloseTo(1800, 0);
    expect(lineOf(result, 'confort-electrolyseur').unitPriceHT).toBe(0);
    expect(lineOf(result, 'confort-escalier').unitPriceHT).toBe(0);
    expect(plain(noticeOf(result, 'unpriced-items')?.text ?? '')).toContain('Électrolyseur au sel ; Escalier intérieur');
    // Pas d'étude de sol sur un terrain plat.
    expect(estimate(noDeck).lines.some((line) => line.id === 'etude-sol')).toBe(false);
  });

  it('kit en blocs et membrane armée : aucun repère, l\'estimation passe sur devis', () => {
    const kit = estimate({ ...noDeck, type: 'blocs' });
    expect(kit.status).toBe('quote-only');
    expect(lineOf(kit, 'bassin').unitPriceHT).toBe(0);
    const membrane = estimate({ ...noDeck, projet: 'renovation', travaux: ['revetement'], revetement: 'membrane' });
    expect(membrane.status).toBe('quote-only');
  });
});

describe('piscine : rénovation et spa', () => {
  it('rénovation poste par poste : liner au m² et volet, sans terrassement ni taxe', () => {
    const result = estimate({ ...noDeck, projet: 'renovation', travaux: ['revetement', 'securite', 'filtration'], securite: 'volet', revetement: 'liner-gris' });
    assertConsistent(result);
    expect(result.lines.map((line) => line.id)).toEqual(['revetement', 'securite', 'filtration']);
    expect(plain(lineOf(result, 'revetement').label)).toBe('Revêtement : liner gris');
    expect(result.totals.ttc).toBeCloseTo(4000 + 6000 + 600, 0);
    expect(result.separate).toEqual([]);
    expect(noticeOf(result, 'urbanism-piscine-existante')).toBeDefined();
    // Sans poste choisi, le projet reste à préciser.
    const empty = estimate({ ...noDeck, projet: 'renovation', travaux: [] });
    expect(empty.status).toBe('quote-only');
  });

  it('spa rigide : prix selon les places, mise en place en option ; spa encastrable au forfait', () => {
    // 2 à 4 places 3 500–5 000 € + mise en place 500–1 000 € : 4 250 + 750 = 5 000 € TTC.
    const four = estimate({ ...base, projet: 'spa' });
    assertConsistent(four);
    expect(four.lines.map((line) => line.id)).toEqual(['spa', 'spa-mise-en-place']);
    expect(four.totals.ttc).toBeCloseTo(5000, 0);
    expect(four.range).toMatchObject({ lowTTC: 4800, highTTC: 5800 });
    expect(badgeOf(four)).toBe('aucune-formalite');
    expect(four.separate).toEqual([]);
    expect(estimate({ ...base, projet: 'spa', spaPlaces: 6, spaMiseEnPlace: false }).totals.ttc).toBeCloseTo(7000, 0);
    expect(estimate({ ...base, projet: 'spa', spaPlaces: 8, spaMiseEnPlace: false }).totals.ttc).toBeCloseTo(11000, 0);
    const inground = estimate({ ...base, projet: 'spa', spaType: 'encastrable', spaPlaces: 6 });
    expect(inground.lines.map((line) => line.id)).toEqual(['spa']);
    expect(inground.totals.ttc).toBeCloseTo(12500, 0);
    expect(spaTier('rigide', 2)).toBe('rigide-2-4');
    expect(spaTier('rigide', 5)).toBe('rigide-5-6');
    expect(spaTier('rigide', 7)).toBe('rigide-7-8');
    expect(spaTier('encastrable', 2)).toBe('encastrable');
  });
});

describe('piscine : urbanisme, taxe, sécurité et informations', () => {
  it('urbanisme du bassin : rien jusqu\'à 10 m², déclaration préalable au-delà', () => {
    expect(badgeOf(estimate({ ...noDeck, type: 'mini', longueur: 3, largeur: 3 }))).toBe('aucune-formalite');
    const dp = estimate(noDeck);
    expect(badgeOf(dp)).toBe('dp');
    expect(noticeOf(dp, 'urbanism-dp')?.source?.url).toContain('F1722');
    expect(plain(noticeOf(estimate({ ...noDeck, securite: 'abri' }), 'urbanism-dp')?.text ?? '')).toContain('plus haut que 1,80 m');
  });

  it("taxe d'aménagement hors total : 32 m² × 251 € × 7,5 %", () => {
    const result = estimate(noDeck);
    const tax = result.separate.find((item) => item.kind === 'taxe-amenagement');
    expect(tax?.amount).toBe(602);
    expect(tax?.amount).toBe(computeTaxeAmenagement({ surface: 32, kind: 'piscine', ileDeFrance: false, communalRate: 0.05, departmentalRate: 0.025 }).amount);
    expect(result.totals.ttc).toBe(estimate({ ...noDeck }).totals.ttc);
    // Un bassin de 10 m² au plus n'est pas taxé.
    expect(estimate({ ...noDeck, type: 'mini', longueur: 3, largeur: 3 }).separate).toEqual([]);
    // Taux calibrés par l'entreprise : plus de mention « par défaut ».
    const rates = estimate(noDeck, (c) => ({
      ...c,
      grid: { 'taxe-amenagement.taux-communal': calibrated(4, '%'), 'taxe-amenagement.taux-departemental': calibrated(2, '%') },
    }));
    const calibratedTax = rates.separate.find((item) => item.kind === 'taxe-amenagement');
    expect(calibratedTax?.amount).toBe(482);
    expect(calibratedTax?.assumptions.join(' ')).not.toContain('par défaut');
  });

  it('rappel de sécurité, mention légale, calendrier type et coût annuel', () => {
    const result = estimate(noDeck);
    const safety = noticeOf(result, 'piscine-securite');
    expect(safety).toMatchObject({ kind: 'legal', severity: 'warning' });
    expect(plain(safety?.text ?? '')).toContain('45 000 €');
    expect(plain(safety?.text ?? '')).toContain('note technique');
    expect(template.legalFlags).toEqual(expect.arrayContaining(['securite-piscine', 'taxe-amenagement', 'urbanisme', 'credit']));
    expect(plain(noticeOf(result, 'piscine-calendrier')?.text ?? '')).toContain('déclaration préalable');
    expect(plain(noticeOf(result, 'piscine-cout-annuel')?.text ?? '')).toContain('1 100 € à 2 200 € par an');
    expect(plain(noticeOf(estimate({ ...noDeck, longueur: 6, largeur: 3 }), 'piscine-cout-annuel')?.text ?? '')).toContain('400 € à 900 € par an');
    expect(noticeOf(result, 'piscine-cout-annuel')?.source?.date).toBe('2026-09-04');
    // Le spa n'a ni rappel de sécurité du bassin ni coût annuel.
    expect(noticeOf(estimate({ ...base, projet: 'spa' }), 'piscine-securite')).toBeUndefined();
  });

  it('TVA unique à 20 %, prix non calibrés et sourcés, aucune question sur l\'âge du logement', () => {
    const result = estimate({ ...base, confort: ['pac', 'led'] });
    expect(new Set(result.lines.map((line) => line.vatRate))).toEqual(new Set([0.2]));
    expect(template.fields['logementPlus2Ans']).toBeUndefined();
    for (const [key, entry] of Object.entries(template.defaultGrid)) {
      expect(entry.calibrated, key).toBe(false);
      expect(entry.source.date, key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (entry.value === 0) expect(entry.source.label, key).toMatch(/aucun repère|aucun minimum/);
    }
    expect(finishGroup('liner-noir')).toBe('liner');
    expect(poolVolume(18)).toBe(24.3);
  });

  it('score : baignade dès l\'été prochain mieux classée que plus tard', () => {
    const contact = { firstName: 'Camille', email: 'camille@exemple.example' };
    const soon = scoreLead({ template, client, input: { ...base, contact }, estimate: estimate(base) });
    const later = scoreLead({ template, client, input: { ...base, calendrier: 'an-prochain', contact }, estimate: estimate(base) });
    expect(soon.value - later.value).toBe(12);
    expect(soon.reasons.join(' ')).toContain("dès l'été prochain");
  });
});
