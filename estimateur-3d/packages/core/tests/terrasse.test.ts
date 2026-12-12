import { describe, expect, it } from 'vitest';
import { generateOffers, pathInstallDays, terraceArea, terraceStructureKey } from '../src/index';
import { TODAY, assertConsistent, badgeOf, calibrated, fixture, lineOf, noticeOf, plain } from './helpers';

const { template, client, estimate } = fixture('terrasse');
const base = { logementPlus2Ans: true, cp: '69003' };
const lawnOnly = { ...base, projet: ['gazon'] };
const pathOnly = { ...base, projet: ['allee'] };

describe('terrasse : contrôles recalculés à la main', () => {
  it('composite confort de 5 × 4 m sur terre, de plain-pied (valeurs par défaut)', () => {
    const result = estimate(base);
    assertConsistent(result);
    expect(result.status).toBe('priced');
    expect(result.derived['surface']?.value).toBe(20);
    // Revêtement : milieu de 220–270 € TTC posé, lu à 20 % : 245 / 1,2 = 204,17 € HT/m².
    expect(lineOf(result, 'revetement')).toMatchObject({ category: 'supply', quantity: 20, unit: 'm²', unitPriceHT: 204.17, totalHT: 4083.4, vatRate: 0.2 });
    // Terrassement 20–80 € TTC/m² → 41,67 € HT ; plots 20–50 € TTC/m² → 29,17 € HT.
    expect(lineOf(result, 'terrassement')).toMatchObject({ category: 'civil', unitPriceHT: 41.67, totalHT: 833.4 });
    expect(lineOf(result, 'structure')).toMatchObject({ category: 'civil', unitPriceHT: 29.17, totalHT: 583.4 });
    expect(result.lines.map((line) => line.id)).toEqual(['revetement', 'terrassement', 'structure']);
    expect(result.totals).toMatchObject({ ht: 5500.2, vat: 1100.04, ttc: 6600.24 });
    expect(result.range).toMatchObject({ lowTTC: 6300, centralTTC: 6600, highTTC: 7600 });
    expect(result.leadTime).toBeNull();
  });

  it('repère info.fr : 25 m² de composite en essentiel, confort et haut de gamme', () => {
    // Sur dalle existante (plots seuls) : 25 × (183,33 / 204,17 / 225 + 29,17) € HT, TVA à 20 %.
    const totals = ['essentiel', 'confort', 'premium'].map(
      (gamme) => estimate({ ...base, longueur: 5, largeur: 5, support: 'dalle-beton', gamme }).totals.ttc,
    );
    expect(totals).toEqual([6375, 7000.2, 7625.1]);
    // info.fr donne 2 400–3 000 / 4 100–5 200 / 7 400–9 400 € pour 25 m². Le premium tombe dans la
    // fourchette haut de gamme ; l'essentiel et le confort, tirés des prix posés de La Maison Saint-Gobain
    // (220–270 €/m²), restent au-dessus des repères info.fr : écart à caler sur les devis du client.
    expect(totals[2]).toBeGreaterThanOrEqual(7400);
    expect(totals[2]).toBeLessThanOrEqual(9400);
    expect(totals[1]).toBeGreaterThan(5200);
    expect(totals[0]).toBeGreaterThan(3000);
  });

  it('repère La Maison Saint-Gobain : pin traité de plain-pied, puis surélevé', () => {
    // De plain-pied sur terre : résineux 130–160 + terrassement 20–80 + plots 20–50 = 170–290 € TTC/m², milieu 230.
    const ground = estimate({ ...base, revetement: 'pin-traite' });
    assertConsistent(ground);
    expect(ground.totals.ht).toBe(3833.4);
    expect(ground.totals.ttc).toBeCloseTo(20 * 230, 0);
    // Surélevé sur dalle : 145 € de revêtement + 155 € d'ossature (150–450 moins 130–160) = 300 € TTC/m²,
    // soit le milieu de la fourchette 150–450 €/m² de la source pour une terrasse surélevée.
    const raised = estimate({ ...base, revetement: 'pin-traite', hauteur: 'surelevee', support: 'dalle-beton' });
    assertConsistent(raised);
    expect(lineOf(raised, 'structure')).toMatchObject({ label: 'Ossature de terrasse surélevée', unitPriceHT: 129.17 });
    expect(raised.totals).toMatchObject({ ht: 5000, ttc: 6000 });
    expect(raised.totals.ttc / 20).toBeGreaterThanOrEqual(150);
    expect(raised.totals.ttc / 20).toBeLessThanOrEqual(450);
  });

  it('carrelage et béton désactivé sur terre : dalle, drainage et terrassement', () => {
    const tiles = estimate({ ...base, revetement: 'gres-cerame' });
    assertConsistent(tiles);
    expect(tiles.lines.map((line) => line.id)).toEqual(['revetement', 'terrassement', 'drainage', 'structure']);
    expect(lineOf(tiles, 'structure')).toMatchObject({ label: 'Dalle béton à créer', unitPriceHT: 83.34 });
    expect(lineOf(tiles, 'drainage').unitPriceHT).toBe(16.67);
    expect(tiles.totals.ht).toBe(4875.4);
    // Le béton désactivé forme lui-même la dalle : pas de structure ajoutée.
    const concrete = estimate({ ...base, revetement: 'beton-desactive' });
    expect(concrete.lines.map((line) => line.id)).toEqual(['revetement', 'terrassement', 'drainage']);
    expect(concrete.totals.ht).toBe(4250.2);
    // Sur une dalle existante, le carrelage n'a besoin d'aucune structure.
    expect(estimate({ ...base, revetement: 'pierre', support: 'dalle-beton' }).lines.map((line) => line.id)).toEqual(['revetement']);
  });

  it('forme en L : 75 % du rectangle', () => {
    const result = estimate({ ...base, forme: 'en-l', longueur: 6, largeur: 4 });
    assertConsistent(result);
    expect(result.derived['surface']?.value).toBe(18);
    expect(lineOf(result, 'revetement').quantity).toBe(18);
    expect(plain(lineOf(result, 'revetement').detail ?? '')).toContain('75 % du rectangle de 6 m × 4 m');
    expect(terraceArea('rectangle', 6, 4)).toBe(24);
    expect(terraceArea('en-l', 15, 10)).toBe(112.5);
  });
});

describe('terrasse : postes, options et monotonie', () => {
  it('rénovation sur ancienne terrasse : dépose « non chiffrée », ossature conservée', () => {
    const result = estimate({ ...base, terrasse: 'refaire', support: 'ancienne-terrasse' });
    assertConsistent(result);
    expect(result.status).toBe('partial');
    expect(lineOf(result, 'depose')).toMatchObject({ category: 'civil', quantity: 20, unpriced: true });
    expect(result.lines.map((line) => line.id)).toEqual(['revetement', 'depose']);
    expect(plain(noticeOf(result, 'unpriced-items')?.text ?? '')).toContain("Dépose de l'ancienne terrasse");
    const priced = estimate({ ...base, terrasse: 'refaire', support: 'ancienne-terrasse' }, (config) => {
      config.grid['depose.ancienne-terrasse'] = calibrated(15, '€/m²');
      return config;
    });
    expect(priced.status).toBe('priced');
    expect(lineOf(priced, 'depose').totalHT).toBe(300);
  });

  it('garde-corps, marches, éclairage et jardinière restent « non chiffrés » jusqu\'au calibrage', () => {
    const options = { ...base, gardeCorps: 12, marches: 3, eclairage: 6, jardiniere: true };
    const result = estimate(options);
    assertConsistent(result);
    expect(result.status).toBe('partial');
    expect(lineOf(result, 'garde-corps')).toMatchObject({ quantity: 12, unit: 'ml', unpriced: true });
    expect(lineOf(result, 'marches')).toMatchObject({ quantity: 3, unit: 'u', unpriced: true });
    expect(lineOf(result, 'eclairage')).toMatchObject({ quantity: 6, unpriced: true });
    expect(lineOf(result, 'jardiniere')).toMatchObject({ quantity: 1, unpriced: true });
    expect(result.totals.ht).toBe(estimate(base).totals.ht);
    const calibratedOptions = estimate(options, (config) => {
      config.grid['option.garde-corps'] = calibrated(180, '€/ml');
      config.grid['option.marche'] = calibrated(250, '€/u');
      config.grid['option.point-eclairage'] = calibrated(90, '€/u');
      config.grid['option.jardiniere'] = calibrated(400, '€/u');
      return config;
    });
    expect(calibratedOptions.status).toBe('priced');
    expect(calibratedOptions.totals.ht).toBe(5500.2 + 12 * 180 + 3 * 250 + 6 * 90 + 400);
    // Sans réponse, aucune option n'est ajoutée.
    expect(estimate({ ...base, gardeCorps: 0, marches: 0 }).lines.length).toBe(3);
  });

  it('plus grand coûte plus cher ; les gammes sont croissantes pour chaque revêtement', () => {
    for (const revetement of ['pin-traite', 'exotique', 'composite', 'gres-cerame', 'pierre', 'beton-desactive']) {
      let previous = 0;
      for (const longueur of [1, 3, 6, 10, 15]) {
        const total = estimate({ ...base, revetement, longueur }).totals.ttc;
        expect(total).toBeGreaterThan(previous);
        previous = total;
      }
      const [essentiel, confort, premium] = ['essentiel', 'confort', 'premium'].map((gamme) => estimate({ ...base, revetement, gamme }).totals.ht);
      expect(essentiel).toBeLessThan(confort ?? 0);
      expect(confort).toBeLessThan(premium ?? 0);
      expect(noticeOf(estimate({ ...base, revetement }), `entretien-${revetement}`)?.kind).toBe('info');
    }
    // Bornes du formulaire.
    assertConsistent(estimate({ ...base, longueur: 1, largeur: 1, gamme: 'essentiel', revetement: 'gres-cerame', support: 'dalle-beton' }));
    assertConsistent(estimate({ ...base, longueur: 15, largeur: 10, gamme: 'premium', revetement: 'pierre', hauteur: 'surelevee', gardeCorps: 60, marches: 10, eclairage: 20 }));
  });

  it('structure retenue selon le revêtement, le support et la hauteur', () => {
    expect(terraceStructureKey('composite', 'terre', false)).toBe('structure.plots');
    expect(terraceStructureKey('exotique', 'dalle-beton', false)).toBe('structure.plots');
    expect(terraceStructureKey('pierre', 'terre', false)).toBe('structure.dalle-beton');
    expect(terraceStructureKey('gres-cerame', 'dalle-beton', false)).toBeNull();
    expect(terraceStructureKey('beton-desactive', 'terre', false)).toBeNull();
    expect(terraceStructureKey('beton-desactive', 'terre', true)).toBe('structure.surelevee');
    expect(terraceStructureKey('pin-traite', 'ancienne-terrasse', true)).toBeNull();
  });
});

describe('gazon et allée', () => {
  it('gazon en rouleau de 100 m² avec préparation et arrosage, TVA à 20 %', () => {
    const result = estimate({ ...lawnOnly, gazonSurface: 100, gazonType: 'rouleau', arrosage: true });
    assertConsistent(result);
    expect(result.status).toBe('priced');
    // Rouleau 4–12, préparation 2–8, arrosage 5–15 € TTC/m², lus à 20 %.
    expect(lineOf(result, 'gazon')).toMatchObject({ label: 'Gazon en rouleau', unitPriceHT: 6.67, totalHT: 667, vatRuleId: 'espaces-verts' });
    expect(lineOf(result, 'gazon-preparation')).toMatchObject({ unitPriceHT: 4.17, totalHT: 417 });
    expect(lineOf(result, 'arrosage')).toMatchObject({ category: 'option', unitPriceHT: 8.34, totalHT: 834 });
    expect(result.totals).toMatchObject({ ht: 1918, ttc: 2301.6 });
    expect(badgeOf(result)).toBeUndefined();
    // Semé, sans préparation : seul le semis reste.
    const seeded = estimate({ ...lawnOnly, gazonSurface: 200, gazonPreparation: false });
    expect(seeded.lines.map((line) => line.id)).toEqual(['gazon']);
    expect(lineOf(seeded, 'gazon')).toMatchObject({ label: 'Gazon semé', unitPriceHT: 1.67, totalHT: 334 });
    // 0 m² de gazon : rien à chiffrer, « sur devis ».
    expect(estimate({ ...lawnOnly, gazonSurface: 0 }).status).toBe('quote-only');
  });

  it('allée en pavés : fourniture hors pose et pose au taux horaire du paysagiste', () => {
    const result = estimate(pathOnly);
    assertConsistent(result);
    // 8 × 1,2 m = 9,6 m² ; pavés 30 € TTC/m² hors pose → 25 € HT ; une journée d'équipe à 45,83 € HT/h.
    expect(lineOf(result, 'allee')).toMatchObject({ label: 'Allée en pavés, fourniture', quantity: 9.6, unitPriceHT: 25, totalHT: 240 });
    expect(lineOf(result, 'allee-pose')).toMatchObject({ category: 'labor', quantity: 14, unit: 'h', unitPriceHT: 45.83, totalHT: 641.62 });
    expect(result.totals.ht).toBe(881.62);
    expect(result.derived['pathSurface']?.value).toBe(9.6);
    expect(pathInstallDays(3)).toBe(0.5);
    expect(pathInstallDays(10)).toBe(1);
    expect(pathInstallDays(10.5)).toBe(1.5);
    expect(pathInstallDays(150)).toBe(15);
  });

  it('allée en béton désactivé : prix posé, sans ligne de pose ; gravier et dalles « sur devis »', () => {
    const concrete = estimate({ ...pathOnly, alleeMateriau: 'beton-desactive' });
    expect(concrete.lines.map((line) => line.id)).toEqual(['allee']);
    expect(lineOf(concrete, 'allee')).toMatchObject({ label: 'Allée en béton désactivé, fournie et posée', unitPriceHT: 154.17 });
    for (const alleeMateriau of ['gravier', 'dalles']) {
      const result = estimate({ ...pathOnly, alleeMateriau });
      expect(result.status).toBe('quote-only');
      expect(result.lines.map((line) => line.id)).toEqual(['allee']);
      // Avec une terrasse chiffrée, l'allée non chiffrée laisse l'estimation partielle.
      expect(estimate({ ...base, projet: ['terrasse', 'allee'], alleeMateriau }).status).toBe('partial');
    }
    const calibratedGravel = estimate({ ...pathOnly, alleeMateriau: 'gravier' }, (config) => {
      config.grid['allee.gravier'] = calibrated(12, '€/m²');
      return config;
    });
    expect(calibratedGravel.status).toBe('priced');
    expect(lineOf(calibratedGravel, 'allee-pose').quantity).toBe(14);
  });

  it('mode taux horaire : la pose de l\'allée suit le taux du département', () => {
    const patch = (config: typeof client) => {
      config.regions = { ...config.regions, mode: 'hourly-rate', coefficients: { '75': 56 } };
      return config;
    };
    const paris = estimate({ ...pathOnly, cp: '75011' }, patch);
    expect(lineOf(paris, 'allee-pose')).toMatchObject({ unitPriceHT: 56, totalHT: 784 });
    expect(lineOf(paris, 'allee').totalHT).toBe(240);
    expect(paris.region.hourlyRate).toBe(56);
  });

  it('tout le projet à la fois, et la clôture renvoyée à son estimation propre', () => {
    const all = estimate({ ...base, projet: ['terrasse', 'gazon', 'allee', 'cloture'] });
    assertConsistent(all);
    expect(all.status).toBe('priced');
    expect(all.lines.map((line) => line.id)).toEqual(['revetement', 'terrassement', 'structure', 'gazon', 'gazon-preparation', 'allee', 'allee-pose']);
    expect(Object.keys(all.derived)).toEqual(['surface', 'lawnSurface', 'pathSurface']);
    expect(plain(noticeOf(all, 'terrasse-cloture')?.text ?? '')).toContain('ne sont pas compris dans cette estimation');
    const fenceOnly = estimate({ ...base, projet: ['cloture'] });
    expect(fenceOnly.status).toBe('quote-only');
    expect(fenceOnly.lines.map((line) => line.id)).toEqual(['a-preciser']);
  });
});

describe('terrasse : TVA, urbanisme, offres, minimum', () => {
  it('20 % par défaut ; le taux réduit, une fois validé, ne touche ni le gazon ni un logement récent', () => {
    const input = { ...base, projet: ['terrasse', 'gazon', 'allee'] };
    expect(estimate(input).lines.every((line) => line.vatRate === 0.2)).toBe(true);
    const reduced = (config: typeof client) => {
      config.vatOverrides = [{ ruleId: 'terrasse-allee', rate: 0.1, note: 'Taux réduit validé par le comptable' }];
      return config;
    };
    const old = estimate(input, reduced);
    assertConsistent(old);
    expect(lineOf(old, 'revetement').vatRate).toBe(0.1);
    expect(lineOf(old, 'allee-pose').vatRate).toBe(0.1);
    expect(lineOf(old, 'gazon').vatRate).toBe(0.2);
    expect(old.totals.byVatRate.map((entry) => entry.rate)).toEqual([0.1, 0.2]);
    expect(old.internal.vatOverrides).toHaveLength(1);
    const recent = estimate({ ...input, logementPlus2Ans: false }, reduced);
    expect(recent.lines.every((line) => line.vatRate === 0.2)).toBe(true);
    // Gazon seul : la question sur l'ancienneté du logement n'est pas posée.
    expect(template.fields['logementPlus2Ans']?.visibleIf).toEqual({ field: 'projet', op: 'in', value: ['terrasse', 'allee'] });
    expect(estimate({ ...lawnOnly, logementPlus2Ans: undefined }).notices.some((notice) => notice.code === 'vat-missing-info')).toBe(false);
  });

  it('urbanisme : de plain-pied aucune formalité, surélevée selon l\'emprise', () => {
    const ground = estimate({ ...base, longueur: 15, largeur: 10 });
    expect(badgeOf(ground)).toBe('aucune-formalite');
    expect(plain(noticeOf(ground, 'urbanism-aucune-formalite')?.text ?? '')).toContain('secteur protégé');
    const raised = { ...base, hauteur: 'surelevee' };
    expect(badgeOf(estimate({ ...raised, longueur: 2, largeur: 2 }))).toBe('aucune-formalite');
    expect(badgeOf(estimate({ ...raised, longueur: 5, largeur: 3 }))).toBe('dp');
    expect(badgeOf(estimate({ ...raised, longueur: 6, largeur: 5 }))).toBe('pc');
    expect(badgeOf(estimate({ ...raised, longueur: 6, largeur: 5, zoneUrbaine: 'oui' }))).toBe('dp');
    expect(badgeOf(estimate({ ...raised, longueur: 6, largeur: 5, zoneUrbaine: 'non' }))).toBe('pc');
    expect(badgeOf(estimate({ ...raised, longueur: 9, largeur: 5, zoneUrbaine: 'oui' }))).toBe('pc');
    for (const notice of estimate({ ...raised, longueur: 6, largeur: 5 }).notices.filter((n) => n.kind === 'urbanism')) {
      expect(plain(notice.title ?? '')).toContain('à confirmer auprès de votre mairie (PLU)');
    }
  });

  it('offres A/B/C avec une terrasse, aucune sans elle ; minimum de facturation', () => {
    const offers = generateOffers(template, client, base, { today: TODAY });
    expect(offers.map((offer) => offer.tier)).toEqual(['essentiel', 'confort', 'premium']);
    expect(offers.map((offer) => offer.estimate.totals.ht)).toEqual([5083.4, 5500.2, 5916.8]);
    expect(generateOffers(template, client, lawnOnly, { today: TODAY })).toEqual([]);
    const minimum = estimate(pathOnly, (config) => {
      config.grid['minimum-facturation'] = calibrated(1500);
      return config;
    });
    expect(minimum.totals.ht).toBe(1500);
    expect(lineOf(minimum, 'minimum-facturation').vatRate).toBe(0.2);
  });
});
