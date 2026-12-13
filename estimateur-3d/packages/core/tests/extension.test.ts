import { describe, expect, it } from 'vitest';
import { EXTENSION_FINISHES, EXTENSION_ROOFS, EXTENSION_TECHNIQUES, EXTENSION_TERRAINS, EXTENSION_TYPES, EXTENSION_USAGES, WOOD_HOUSE_FORMULAS } from '../src/index';
import { assertConsistent, badgeOf, calibrated, fixture, lineOf, noticeOf, plain } from './helpers';

const { template, client, estimate } = fixture('extension');
/** Lyon : département sans coefficient dans la démo (coefficient 1). */
const base = { cp: '69003', logementPlus2Ans: true, residencePrincipale: true, delai: 'moins-3-mois' };

describe('extension : contrôles recalculés à la main', () => {
  it('extension de plain-pied de 25 m² en ossature bois, clé en main, une grande baie (valeurs par défaut)', () => {
    const result = estimate(base);
    assertConsistent(result);
    expect(result.status).toBe('priced');
    // Clos-couvert : ossature bois brute 950–1 900 € TTC/m² → 791,67–1 583,33 € HT, milieu 1 187,50 € HT.
    expect(lineOf(result, 'gros-oeuvre')).toMatchObject({ quantity: 25, unitPriceHT: 1187.5, totalHT: 29687.5, vatRate: 0.2 });
    // Avec finitions 1 800–3 000 € TTC/m² → 1 500–2 500 € HT, milieu 2 000 ; second œuvre = 2 000 − 1 187,50 = 812,50 € HT/m².
    expect(lineOf(result, 'second-oeuvre')).toMatchObject({ quantity: 25, unitPriceHT: 812.5, totalHT: 20312.5 });
    // Grande baie 1 500–4 500 € TTC → 1 250–3 750 € HT, milieu 2 500 ; jonction de toiture 500–1 500 € TTC → 833,33 € HT, soit 1 000 € TTC.
    expect(lineOf(result, 'baies')).toMatchObject({ quantity: 1, totalHT: 2500 });
    expect(lineOf(result, 'jonction-toiture')).toMatchObject({ totalHT: 833.33, totalTTC: 1000 });
    expect(result.lines.map((line) => line.id)).toEqual(['gros-oeuvre', 'second-oeuvre', 'baies', 'jonction-toiture']);
    // 53 333,33 € HT × 1,20 = 64 000 € TTC ; fourchette de ±15 % de la démonstration.
    expect(result.totals).toMatchObject({ ht: 53333.33, ttc: 64000 });
    expect(result.range).toMatchObject({ lowTTC: 54400, centralTTC: 64000, highTTC: 73600, lowPct: -0.15, highPct: 0.15 });
    // Hors baie et jonction : 50 000 € HT × 1,2 / 25 m² = 2 400 € TTC/m², au milieu du repère Construires 1 800–3 000 €.
    expect(((29687.5 + 20312.5) * 1.2) / 25).toBe(2400);
    // 25 m² sur 100 m² : +25 %, TVA à 20 % ; zone du PLU inconnue : permis de construire retenu.
    expect(result.derived['floorAreaIncrease']).toMatchObject({ value: 25, unit: '%' });
    expect(noticeOf(result, 'extension-vat-increase')).toBeDefined();
    expect(badgeOf(result)).toBe('pc');
    expect(plain(result.leadTime?.text ?? '')).toBe(
      'Instruction du permis de construire : environ 2 mois. Chantier : 2 à 5 semaines en ossature bois préfabriquée.',
    );
    // Taxe d'aménagement hors total : 25 × 892 × (5 % + 2,5 %) = 1 672,50 → 1 673 € ; les 100 m² existants
    // consomment déjà l'abattement de la résidence principale.
    expect(result.separate).toEqual([expect.objectContaining({ id: 'taxe-amenagement', amount: 1673 })]);
    expect(result.legalFlags).toEqual(['estimation-indicative', 'urbanisme', 'taxe-amenagement']);
  });

  it('agrandissement de 12 m² sur 150 m² en maçonnerie, clos-couvert : TVA à 10 %, mur porteur, sol argileux', () => {
    const input = {
      ...base,
      surfaceCreee: 12,
      surfaceHabitableActuelle: 150,
      technique: 'maconnerie',
      finition: 'clos-couvert',
      baies: 0,
      murPorteur: true,
      terrain: 'argileux',
    };
    const result = estimate(input);
    assertConsistent(result);
    // Parpaing brut 1 200–2 000 € TTC/m² → 1 000–1 666,667 € HT, milieu 1 333,33 € HT.
    expect(lineOf(result, 'gros-oeuvre')).toMatchObject({ unitPriceHT: 1333.33, totalHT: 15999.96, vatRate: 0.1 });
    // Mur porteur 2–6 k€ TTC → 3 333,33 € HT ; fondations profondes 5–15 k€ TTC → 8 333,33 € HT.
    expect(lineOf(result, 'mur-porteur').totalHT).toBe(3333.33);
    expect(lineOf(result, 'fondations').totalHT).toBe(8333.33);
    expect(result.lines.map((line) => line.id)).toEqual(['gros-oeuvre', 'mur-porteur', 'fondations', 'jonction-toiture']);
    // 12 / 150 = 8 % : au plus 10 %, TVA à 10 % dans un logement de plus de 2 ans.
    expect(result.totals).toMatchObject({ ht: 28499.95, ttc: 31349.94 });
    expect(result.totals.byVatRate).toEqual([expect.objectContaining({ rate: 0.1 })]);
    expect(noticeOf(result, 'extension-vat-small-increase')).toBeDefined();
    expect(badgeOf(result)).toBe('dp');
    // Logement de moins de 2 ans : 20 %.
    expect(estimate({ ...input, logementPlus2Ans: false }).totals.ttc).toBe(34199.95);
  });

  it('surélévation de 60 m² sur 110 m², maçonnerie clé en main, suite avec salle d’eau : architecte et étude thermique', () => {
    const result = estimate({
      ...base,
      type: 'surelevation',
      usage: 'suite',
      surfaceCreee: 60,
      surfaceHabitableActuelle: 110,
      technique: 'maconnerie',
      toiture: 'deux-pans',
      baies: 2,
      baieGrandeLargeur: false,
      zoneUrbaine: 'oui',
    });
    assertConsistent(result);
    // Surélévation : +29 % (ECOinfos) sur 1 333,335 € HT → 1 720 € HT/m².
    expect(lineOf(result, 'gros-oeuvre')).toMatchObject({ unitPriceHT: 1720, totalHT: 103200 });
    // Maçonnerie finie 1 500–3 000 € TTC → 1 875 € HT ; (1 875 − 1 333,335) × 1,29 = 698,75 € HT/m².
    expect(lineOf(result, 'second-oeuvre')).toMatchObject({ unitPriceHT: 698.75, totalHT: 41925 });
    // Plomberie de la pièce d'eau : aucun repère, poste « sur devis ».
    expect(lineOf(result, 'plomberie').totalHT).toBe(0);
    expect(result.status).toBe('partial');
    // 170 m² au total, 60 m² créés : permis avec architecte ; 11,5 % × 145 125 € = 16 689,38 € HT.
    expect(badgeOf(result)).toBe('architecte');
    expect(lineOf(result, 'architecte')).toMatchObject({ totalHT: 16689.38, vatRate: 0.2 });
    // 60 m² ≥ 50 m² : étude thermique 400–700 € HT, milieu 550.
    expect(lineOf(result, 'etude-thermique').totalHT).toBe(550);
    expect(result.totals.ht).toBe(162364.38);
    expect(result.totals.ttc).toBe(194837.26);
    // Travaux seuls : 145 125 × 1,2 / 60 = 2 902,50 € TTC/m², dans le repère ECOinfos 1 800–3 500 €.
    expect((145125 * 1.2) / 60).toBeGreaterThan(1800);
    expect((145125 * 1.2) / 60).toBeLessThan(3500);
    // Baies standard comprises dans le prix au m² ; pas de jonction de toiture ni de mur porteur pour un étage.
    expect(result.lines.map((line) => line.id)).toEqual(['gros-oeuvre', 'second-oeuvre', 'plomberie', 'architecte', 'etude-thermique']);
    expect(noticeOf(result, 'extension-surelevation')?.severity).toBe('warning');
    expect(noticeOf(result, 'extension-re2020')?.text).toContain('exigences allégées');
  });

  it("maison à ossature bois de 120 m² hors d'eau hors d'air sur sol argileux", () => {
    const result = estimate({ cp: '69003', residencePrincipale: true, type: 'maison-ossature-bois', surfaceMaison: 120, formule: 'hors-d-eau-hors-d-air', toiture: 'deux-pans', terrain: 'argileux' });
    assertConsistent(result);
    // 1 100–1 500 € TTC/m² → 916,667–1 250 € HT, milieu 1 083,33 € HT × 120 m².
    expect(lineOf(result, 'maison')).toMatchObject({ quantity: 120, unitPriceHT: 1083.33, totalHT: 129999.6 });
    // Fondations 10–25 k€ → 14 583,33 € HT ; raccordements 3–12 k€ → 6 250 ; étude G2 1 000–2 500 € → 1 458,33.
    expect(lineOf(result, 'fondations').totalHT).toBe(14583.33);
    expect(lineOf(result, 'raccordements').totalHT).toBe(6250);
    expect(lineOf(result, 'etude-sol').totalHT).toBe(1458.33);
    expect(lineOf(result, 'etude-thermique').totalHT).toBe(550);
    expect(result.lines.map((line) => line.id)).toEqual(['maison', 'fondations', 'raccordements', 'etude-sol', 'etude-thermique']);
    expect(result.totals).toMatchObject({ ht: 152841.26, ttc: 183409.52 });
    // Ligne maison : 156 000 € TTC, dans le repère abctravaux 1 100–1 500 € × 120 m² (132 000 à 180 000 €).
    expect(lineOf(result, 'maison').totalTTC).toBeGreaterThan(132000);
    expect(lineOf(result, 'maison').totalTTC).toBeLessThan(180000);
    // Construction neuve : permis de construire, sans architecte sous 150 m².
    expect(badgeOf(result)).toBe('pc');
    // Taxe : (120 − 100 × 50 %) × 892 × 7,5 % = 4 683 € ; dommages-ouvrage 2,5 % × 150 832,93 × 1,2 = 4 525 €.
    expect(result.separate).toEqual([
      expect.objectContaining({ id: 'taxe-amenagement', amount: 4683 }),
      expect.objectContaining({ id: 'dommages-ouvrage', kind: 'other', amount: 4525 }),
    ]);
  });
});

describe('extension : règles', () => {
  it('Paris : coefficient régional sur toutes les lignes et valeur forfaitaire Île-de-France', () => {
    const lyon = estimate(base);
    const paris = estimate({ ...base, cp: '75011' });
    expect(lineOf(paris, 'gros-oeuvre').unitPriceHT).toBe(1472.5);
    expect(paris.totals.ht).toBeCloseTo(lyon.totals.ht * 1.24, 0);
    expect(paris.separate[0]?.amount).toBe(Math.round(25 * 1011 * 0.075));
  });

  it('seuils de démarches : zone U jusqu’à 40 m², permis au-delà de 150 m² au total, architecte sur option', () => {
    expect(badgeOf(estimate({ ...base, surfaceCreee: 5 }))).toBe('aucune-formalite');
    expect(badgeOf(estimate({ ...base, surfaceCreee: 18 }))).toBe('dp');
    expect(badgeOf(estimate({ ...base, surfaceCreee: 35, zoneUrbaine: 'oui' }))).toBe('dp');
    expect(badgeOf(estimate({ ...base, surfaceCreee: 35, zoneUrbaine: 'non' }))).toBe('pc');
    expect(badgeOf(estimate({ ...base, surfaceCreee: 45, zoneUrbaine: 'oui' }))).toBe('pc');
    const over = estimate({ ...base, surfaceCreee: 30, surfaceHabitableActuelle: 130, zoneUrbaine: 'oui' });
    expect(badgeOf(over)).toBe('architecte');
    expect(lineOf(over, 'architecte').detail).toContain('11,5');
    const chosen = estimate({ ...base, architecte: true });
    expect(lineOf(chosen, 'architecte').totalHT).toBe(Math.round(0.115 * 53333.33 * 100) / 100);
    expect(noticeOf(chosen, 'extension-architecte-option')).toBeDefined();
    expect(estimate(base).lines.some((line) => line.id === 'architecte')).toBe(false);
  });

  it('RE2020 : exigences de moyens sous 50 m², allégées jusqu’à 80 m², complètes au-delà ; étude thermique dès 50 m²', () => {
    const at = (surfaceCreee: number) => estimate({ ...base, surfaceCreee, surfaceHabitableActuelle: 400 });
    expect(noticeOf(at(49), 'extension-re2020')?.text).toContain('exigences de moyens');
    expect(at(49).lines.some((line) => line.id === 'etude-thermique')).toBe(false);
    expect(noticeOf(at(50), 'extension-re2020')?.text).toContain('allégées');
    expect(lineOf(at(50), 'etude-thermique').totalHT).toBe(550);
    expect(noticeOf(at(80), 'extension-re2020')?.text).toContain('allégées');
    expect(noticeOf(at(80), 'extension-re2020')?.text).not.toContain('complète');
  });

  it('garage accolé : prix info.fr, TVA à 20 % même sous 10 %, pas de surface de plancher ajoutée', () => {
    const result = estimate({ ...base, type: 'garage', surfaceCreee: 18, surfaceHabitableActuelle: 250, baies: 0 });
    assertConsistent(result);
    // 1 100–2 300 € TTC/m² → 916,67–1 916,67 € HT, milieu 1 416,67.
    expect(lineOf(result, 'garage')).toMatchObject({ unitPriceHT: 1416.67, vatRate: 0.2 });
    expect(result.derived['floorAreaIncrease']).toBeUndefined();
    expect(result.derived['totalFloorArea']?.value).toBe(250);
    expect(noticeOf(result, 'extension-vat-garage')).toBeDefined();
  });

  it('« prêt à finir » et plomberie : postes sans repère laissés « sur devis », jamais inventés', () => {
    const result = estimate({ ...base, finition: 'pret-a-finir', usage: 'cuisine' });
    expect(result.status).toBe('partial');
    expect(lineOf(result, 'second-oeuvre').totalHT).toBe(0);
    expect(lineOf(result, 'plomberie').totalHT).toBe(0);
    expect(noticeOf(result, 'unpriced-items')?.text).toContain('Second œuvre');
    // Une grille calibrée par l'entreprise les chiffre.
    const priced = estimate({ ...base, finition: 'pret-a-finir', usage: 'cuisine' }, (config) => ({
      ...config,
      grid: { 'prix.ossature-bois.pret-a-finir': calibrated(1800, '€/m²'), 'plomberie.piece-d-eau': calibrated(3000) },
    }));
    expect(priced.status).toBe('priced');
    expect(lineOf(priced, 'second-oeuvre').unitPriceHT).toBe(612.5);
  });

  it('technique à définir : prix moyen de Construires et avis de conseil', () => {
    const result = estimate({ ...base, technique: 'conseil' });
    // 1 700 € TTC/m² en clos-couvert, 2 300 € TTC/m² clé en main.
    expect(lineOf(result, 'gros-oeuvre')).toMatchObject({ unitPriceHT: 1416.67, label: expect.stringContaining('technique à définir') });
    expect(lineOf(result, 'second-oeuvre').unitPriceHT).toBe(500);
    expect(noticeOf(result, 'extension-technique')).toBeDefined();
  });

  it('calcule chaque option de chaque champ sans erreur', () => {
    const cases = [
      ...EXTENSION_TYPES.map((type) => ({ type })),
      ...EXTENSION_USAGES.map((usage) => ({ usage })),
      ...EXTENSION_TECHNIQUES.map((technique) => ({ technique })),
      ...EXTENSION_ROOFS.map((toiture) => ({ toiture })),
      ...EXTENSION_FINISHES.map((finition) => ({ finition })),
      ...EXTENSION_TERRAINS.map((terrain) => ({ terrain })),
      ...WOOD_HOUSE_FORMULAS.map((formule) => ({ type: 'maison-ossature-bois', formule })),
      ...[0, 1, 4].map((baies) => ({ baies })),
    ];
    for (const extra of cases) assertConsistent(estimate({ ...base, ...extra }));
    expect(Object.keys(template.fields)).toContain('budget');
    expect(client.range).toEqual({ low: -0.15, high: 0.15 });
  });
});
