import { describe, expect, it } from 'vitest';
import {
  IMMOBILIER_GRID_KEYS,
  VALUATION_SETTINGS,
  buildLead,
  computeEstimate,
  confidenceOf,
  floorKey,
  getTradeModule,
  scoreLead,
  summarizeEstimate,
  toPublicEstimate,
  validateClientConfig,
  valueProperty,
} from '../src/index';
import type { ClientConfig, GridAdjustment, MarketData, PriceEntry, ValuationRequest } from '../src/index';
import { TODAY, fixture, noticeOf, plain } from './helpers';

const { template, client, estimate } = fixture('immobilier');

/** Marché synthétique : chiffres ronds pour recalculer les contrôles à la main. */
function market(): MarketData {
  return {
    source: { label: 'Ventes de test', license: 'Licence Ouverte 2.0', updatedAt: '2026-05-18' },
    period: { from: '2024-01-01', to: '2025-12-31' },
    generatedAt: TODAY,
    minSales: 10,
    models: {
      appartement: { surface: -0.1, dependency: 0.05, sales: 500 },
      maison: { surface: -0.2, dependency: 0.08, land: 0.04, sales: 300 },
    },
    sectors: [
      {
        id: '69003',
        label: 'Lyon 3e (69003)',
        postcodes: ['69003'],
        appartement: {
          sales: 100,
          perSqm: { p25: 3900, p50: 4400, p75: 5100 },
          adjustedPerSqm: { p25: 4000, p50: 4500, p75: 5000 },
          reference: { surface: 60 },
          years: [
            { year: 2024, sales: 50, p50: 4400 },
            { year: 2025, sales: 50, p50: 4600 },
          ],
        },
      },
      {
        id: 'ouest',
        label: 'Écully et alentours',
        postcodes: ['69130', '69160'],
        maison: {
          sales: 16,
          perSqm: { p25: 3800, p50: 5000, p75: 6200 },
          adjustedPerSqm: { p25: 4000, p50: 5000, p75: 6000 },
          reference: { surface: 120, land: 600 },
        },
        appartement: {
          sales: 9,
          perSqm: { p25: 3000, p50: 3500, p75: 4000 },
          adjustedPerSqm: { p25: 3000, p50: 3500, p75: 4000 },
          reference: { surface: 70 },
        },
      },
    ],
  };
}

const request = (patch: Partial<ValuationRequest> = {}): ValuationRequest => ({
  type: 'appartement',
  postcode: '69003',
  surface: 60,
  land: 0,
  dependency: false,
  adjustments: [],
  ...patch,
});

const gridAdjustment = (id: string, effect: number): GridAdjustment => ({
  id,
  label: id,
  effect,
  gridKey: id,
  source: { label: 'Source de test', date: TODAY },
  calibrated: false,
});

const percent = (value: number | [number, number]): PriceEntry => ({
  value,
  unit: '%',
  source: { label: 'Coefficient de test', date: TODAY },
  calibrated: true,
});

describe('valeur d’un bien : contrôles recalculés à la main', () => {
  it('appartement de référence du secteur : quartiles ramenés, élargis de leur erreur type', () => {
    // Départ : médiane ramenée 4 500 €/m², bien de référence (60 m², sans dépendance) : aucun ajustement.
    // Écarts : ln(4 500/4 000) = 0,11778 et ln(5 000/4 500) = 0,10536 ; erreur type (0,11778 + 0,10536)/√100 = 0,02231.
    // Bas : 4 500 × e^-(0,11778 + 0,02231) = 3 911,7 €/m², × 60 m² = 234 704 €, arrondi au millier inférieur.
    // Haut : 4 500 × e^(0,10536 + 0,02231) = 5 112,8 €/m², × 60 m² = 306 770 €, arrondi au millier supérieur.
    const result = valueProperty(market(), request());
    expect(result).toMatchObject({
      outcome: 'value',
      reason: null,
      sector: { id: '69003', label: 'Lyon 3e (69003)' },
      perSqm: { low: 3910, central: 4500, high: 5110 },
      value: { low: 234000, central: 270000, high: 307000 },
      // 100 ventes et écart interquartile de (5 000 - 4 000)/4 500 = 0,22 : confiance élevée.
      confidence: 'elevee',
      adjustments: [],
    });
    // Tendance : 4 600/4 400 - 1 = +4,5 % entre 2024 et 2025.
    expect(result.market?.trend).toEqual({ fromYear: 2024, toYear: 2025, change: 0.045 });
    expect(result.market).toMatchObject({ sales: 100, period: { from: '2024-01-01', to: '2025-12-31' }, reference: { surface: 60 } });
  });

  it('maison avec terrain, garage, DPE F et sans extérieur : effets DVF puis coefficients de la grille', () => {
    // Surface : -0,2 × ln(150/120) = -0,04463, soit -4,4 %.
    // Terrain : 0,04 × (ln 1 001 - ln 601) = 0,02041, soit +2,1 %.
    // Dépendance : 0,08, soit +8,3 %. Grille : ln(1 - 0,18) + ln(1 - 0,04) = -0,23927.
    // Prix au m² : 5 000 × e^(-0,04463 + 0,02041 + 0,08 - 0,23927) = 4 161,8 €/m², × 150 m² = 624 267 €.
    // Écarts : ln(5 000/4 000) = 0,22314 et ln(6 000/5 000) = 0,18232 ; erreur type 0,40547/√16 = 0,10137.
    // Bas : 4 161,8 × e^-0,32451 × 150 = 451 271 € ; haut : 4 161,8 × e^0,28369 × 150 = 829 038 €.
    const result = valueProperty(
      market(),
      request({
        type: 'maison',
        postcode: '69160',
        surface: 150,
        land: 1000,
        dependency: true,
        adjustments: [gridAdjustment('dpe', -0.18), gridAdjustment('exterieur', -0.04)],
      }),
    );
    expect(result.perSqm).toEqual({ low: 3010, central: 4160, high: 5530 });
    expect(result.value).toEqual({ low: 451000, central: 624000, high: 830000 });
    expect(result.adjustments.map((adjustment) => [adjustment.id, adjustment.effect, adjustment.origin])).toEqual([
      ['surface', -0.044, 'dvf'],
      ['terrain', 0.021, 'dvf'],
      ['dependance', 0.083, 'dvf'],
      ['dpe', -0.18, 'grid'],
      ['exterieur', -0.04, 'grid'],
    ]);
    // 16 ventes, écart interquartile de 0,40 : confiance moyenne. Une seule année publiée : pas de tendance.
    expect(result.confidence).toBe('moyenne');
    expect(result.market?.trend).toBeNull();
    expect(result.sector?.label).toBe('Écully et alentours');
  });

  it('démo : appartement de 62 m² à Lyon 3e, ventes DVF réelles agrégées', () => {
    // Secteur 69003 : 2 454 ventes, quartiles ramenés 3 870 / 4 500 / 5 050 €/m², bien de référence de 62 m².
    // Bas : 4 500 × e^-(ln(4 500/3 870) + 0,26613/√2 454) = 3 849,3 €/m², × 62 = 238 654 €.
    // Haut : 4 500 × e^(ln(5 050/4 500) + 0,00537) = 5 077,2 €/m², × 62 = 314 787 €.
    const result = estimate({ cp: '69003', type: 'appartement', surface: 62, etage: 2, ascenseur: true, etat: 'correct', dpe: 'd' });
    expect(result.status).toBe('priced');
    expect(result.range).toEqual({ lowTTC: 238000, centralTTC: 279000, highTTC: 315000, lowPct: -0.147, highPct: 0.129 });
    expect(result.valuation).toMatchObject({ outcome: 'value', confidence: 'elevee', perSqm: { low: 3850, central: 4500, high: 5080 } });
    expect(result.derived['prix-m2']).toMatchObject({ value: 4500, unit: '€/m²' });
    expect(result.derived['surface']).toMatchObject({ value: 62, unit: 'm²' });
  });

  it('démo : studio refait au rez-de-chaussée, DPE F, balcon et cave', () => {
    // Surface : -0,116 × ln(40/62) = +5,2 % ; cave : effet mesuré -0,1 % ; refait +9 % (Casavo) ;
    // F en Auvergne-Rhône-Alpes -9 % ; rez-de-chaussée -5 % ; extérieur à Lyon +7,2 %.
    // 4 500 × 1,052 × 0,999 × 1,09 × 0,91 × 0,95 × 1,072 × 40 m² = 191 119 €.
    const result = estimate({
      cp: '69003',
      type: 'appartement',
      surface: 40,
      etage: 0,
      ascenseur: false,
      etat: 'refait',
      dpe: 'f',
      atouts: ['balcon', 'cave'],
    });
    expect(result.range).toMatchObject({ lowTTC: 163000, centralTTC: 191000, highTTC: 216000 });
    expect(result.valuation?.adjustments.map((adjustment) => [adjustment.id, adjustment.effect])).toEqual([
      ['surface', 0.052],
      ['dependance', -0.001],
      ['etat', 0.09],
      ['dpe', -0.09],
      ['etage', -0.05],
      ['exterieur', 0.072],
    ]);
    for (const adjustment of result.valuation?.adjustments ?? []) {
      expect(adjustment.source.label.length).toBeGreaterThan(0);
      expect(adjustment.calibrated).toBe(false);
    }
  });
});

describe('valeur d’un bien : pas de valeur sans ventes suffisantes', () => {
  it('sans données, hors secteur ou sous le seuil : visite proposée, aucune valeur', () => {
    expect(valueProperty(undefined, request())).toMatchObject({ outcome: 'visit-needed', reason: 'no-market', value: null, perSqm: null });
    expect(valueProperty(market(), request({ postcode: '75011' }))).toMatchObject({ outcome: 'visit-needed', reason: 'no-sector', sector: null });
    expect(valueProperty(market(), request({ postcode: null }))).toMatchObject({ reason: 'no-sector' });
    // Secteur sans maisons publiées, et 9 ventes d'appartements pour un seuil de 10.
    expect(valueProperty(market(), request({ type: 'maison' }))).toMatchObject({ reason: 'few-sales', sector: { id: '69003' } });
    const few = valueProperty(market(), request({ postcode: '69130' }));
    expect(few).toMatchObject({ outcome: 'visit-needed', reason: 'few-sales', minSales: 10, value: null, confidence: null, adjustments: [] });
  });

  it('dans le parcours : statut « quote-only », fourchette à zéro et proposition de visite', () => {
    // La démo ne publie pas les maisons de Lyon 1er : moins de 10 ventes sur la période.
    const result = estimate({ cp: '69001', type: 'maison', surface: 120, terrain: 200 });
    expect(result.status).toBe('quote-only');
    expect(result.range).toEqual({ lowTTC: 0, centralTTC: 0, highTTC: 0, lowPct: 0, highPct: 0 });
    expect(result.lines).toEqual([]);
    expect(plain(noticeOf(result, 'visit-needed')?.text ?? '')).toBe(
      'Moins de 10 ventes comparables dans votre secteur : trop peu pour afficher une fourchette fiable. Un conseiller peut estimer votre bien lors d\'une visite.',
    );
    expect(noticeOf(result, 'quote-only')).toBeUndefined();
    expect(result.internal.warnings.join('\n')).toMatch(/few-sales/);
    const outside = estimate({ cp: '75011' });
    expect(outside.valuation?.reason).toBe('no-sector');
    expect(outside.region.inServiceArea).toBe(false);
    const withoutMarket = estimate({ cp: '69003' }, (config) => {
      delete config.market;
      return config;
    });
    expect(withoutMarket.valuation?.reason).toBe('no-market');
  });
});

describe('valeur d’un bien : fourchette et confiance', () => {
  it('la fourchette s’élargit quand les ventes sont peu nombreuses', () => {
    const withSales = (sales: number) => {
      const data = market();
      data.sectors[0]!.appartement!.sales = sales;
      return valueProperty(data, request()).value;
    };
    expect(withSales(16)).toEqual({ low: 226000, central: 270000, high: 318000 });
    expect(withSales(1600)).toEqual({ low: 238000, central: 270000, high: 302000 });
  });

  it('jamais plus étroite que ±5 %, même avec des ventes très homogènes', () => {
    const data = market();
    data.sectors[0]!.appartement!.adjustedPerSqm = { p25: 5000, p50: 5000, p75: 5000 };
    // 5 000 €/m² × 60 m² = 300 000 € ; bas 300 000/1,05 = 285 714 € ; haut 300 000 × 1,05 = 315 000 € tout rond.
    expect(valueProperty(data, request()).value).toEqual({ low: 285000, central: 300000, high: 315000 });
    expect(VALUATION_SETTINGS.minHalfWidth).toBeCloseTo(Math.log(1.05), 12);
  });

  it('effet de surface plafonné à ±0,3 en logarithme', () => {
    const data = market();
    data.models.appartement = { surface: -0.5, dependency: 0, sales: 500 };
    // -0,5 × ln(9/60) = 0,949, plafonné à 0,3 : e^0,3 - 1 = +35 %.
    const result = valueProperty(data, request({ surface: 9 }));
    expect(result.adjustments[0]).toMatchObject({ id: 'surface', effect: 0.35 });
  });

  it('indice de confiance : nombre de ventes et dispersion', () => {
    expect(confidenceOf(30, 0.3)).toBe('elevee');
    expect(confidenceOf(29, 0.1)).toBe('moyenne');
    expect(confidenceOf(500, 0.31)).toBe('moyenne');
    expect(confidenceOf(15, 0.45)).toBe('moyenne');
    expect(confidenceOf(14, 0.1)).toBe('faible');
    expect(confidenceOf(500, 0.46)).toBe('faible');
  });

  it("le prix de référence de l'agence prime sur la médiane des ventes", () => {
    const result = valueProperty(
      market(),
      request({ agencyReference: { perSqm: 4800, gridKey: 'secteur.69003.appartement', source: { label: 'Agence', date: TODAY }, calibrated: true } }),
    );
    // 4 800 €/m² × 60 m² ; écart affiché : 4 800/4 500 - 1 = +6,7 %.
    expect(result.value?.central).toBe(288000);
    expect(result.adjustments[0]).toMatchObject({ id: 'reference-agence', effect: 0.067, origin: 'grid', calibrated: true });
    // Dans le parcours : clé de grille facultative `secteur.<secteur>.<type>`.
    const overlay = estimate({ cp: '69003', surface: 62, etage: 2, ascenseur: true }, (config) => ({
      ...config,
      grid: { ...config.grid, 'secteur.69003.appartement': { value: 4800, unit: '€/m²', source: { label: 'Prix de l\'agence', date: TODAY }, calibrated: true } },
    }));
    // 4 800 €/m² × 62 m² = 297 600 €, arrondi au millier.
    expect(overlay.range.centralTTC).toBe(298000);
    expect(overlay.valuation?.adjustments[0]?.id).toBe('reference-agence');
    expect(validateClientConfig({ ...client, grid: { ...client.grid, 'secteur.69003.appartement': percent(1) } }, { today: TODAY, template }).ok).toBe(true);
  });
});

describe('module immobilier : réponses du parcours', () => {
  const base = { cp: '69003', type: 'appartement', surface: 62, etage: 2, ascenseur: true, etat: 'correct', dpe: 'd' };
  const ids = (patch: Record<string, unknown>) => estimate({ ...base, ...patch }).valuation?.adjustments.map((adjustment) => adjustment.id) ?? [];

  it("étages : référence au 1er et au 2e, rez-de-chaussée, 3e-4e et 5e et plus selon l'ascenseur", () => {
    expect(floorKey(0, true)).toBe('rdc');
    expect(floorKey(1, false)).toBeNull();
    expect(floorKey(2, true)).toBeNull();
    expect(floorKey(3, true)).toBe('3-4.avec-ascenseur');
    expect(floorKey(4, false)).toBe('3-4.sans-ascenseur');
    expect(floorKey(5, true)).toBe('5-plus.avec-ascenseur');
    expect(floorKey(40, false)).toBe('5-plus.sans-ascenseur');
    expect(ids({ etage: 1 })).toEqual([]);
    const fifth = estimate({ ...base, etage: 5, ascenseur: false }).valuation?.adjustments[0];
    expect(fifth).toMatchObject({ id: 'etage', effect: -0.018, gridKey: 'etage.5-plus.sans-ascenseur' });
    expect(plain(fifth?.label ?? '')).toBe('5e étage, sans ascenseur');
  });

  it('extérieur : prime pour un appartement, décote pour une maison qui n’en a pas', () => {
    expect(ids({ atouts: ['terrasse'] })).toEqual(['exterieur']);
    expect(ids({ atouts: ['jardin'] })).toEqual(['exterieur']);
    const house = { cp: '69130', type: 'maison', surface: 140, terrain: 1080 };
    expect(estimate(house).valuation?.adjustments.map((adjustment) => adjustment.id)).toEqual(['exterieur']);
    expect(estimate({ ...house, atouts: ['jardin'] }).valuation?.adjustments).toEqual([]);
    // Une maison au terrain de référence (1 080 m²) et à la surface de référence (140 m²) n'a aucun effet DVF.
  });

  it('stationnement ou cave : effet de dépendance mesuré sur les ventes', () => {
    const house = { cp: '69130', type: 'maison', surface: 140, terrain: 1080, atouts: ['jardin'] };
    expect(estimate({ ...house, atouts: ['jardin', 'stationnement'] }).valuation?.adjustments[0]).toMatchObject({ id: 'dependance', effect: 0.102 });
    expect(estimate({ ...house, atouts: ['jardin', 'cave'] }).valuation?.adjustments[0]?.id).toBe('dependance');
  });

  it('DPE : D et « je ne sais pas » sont la référence ; chaque autre classe a son coefficient', () => {
    expect(ids({ dpe: 'inconnu' })).toEqual([]);
    const effects = ['a', 'b', 'c', 'e', 'f', 'g'].map((dpe) => estimate({ ...base, dpe }).valuation?.adjustments[0]?.effect);
    expect(effects).toEqual([0.11, 0.11, 0.055, -0.06, -0.09, -0.145]);
  });

  it('coefficient sans source (état à rénover, vue) : sans effet, et dit au visiteur', () => {
    const result = estimate({ ...base, etat: 'a-renover', atouts: ['vue'] });
    expect(result.range.centralTTC).toBe(estimate(base).range.centralTTC);
    expect(plain(noticeOf(result, 'unpriced-items')?.text ?? '')).toBe(
      'Faute de repère de prix publié, ces caractéristiques ne sont pas prises en compte : bien à rénover, vue dégagée. Un conseiller en tiendra compte lors d\'une visite.',
    );
    expect(plain(noticeOf(estimate({ ...base, atouts: ['vue'] }), 'unpriced-items')?.text ?? '')).toMatch(/^Faute de repère de prix publié, cette caractéristique n'est pas prise en compte : vue dégagée\./);
    expect(result.internal.warnings.join('\n')).toMatch(/etat\.a-renover/);
    // Calibrée par l'agence, la décote s'applique et la mention disparaît.
    const calibratedResult = estimate({ ...base, etat: 'a-renover' }, (config) => ({ ...config, grid: { ...config.grid, 'etat.a-renover': percent(-12) } }));
    expect(calibratedResult.valuation?.adjustments[0]).toMatchObject({ id: 'etat', effect: -0.12, calibrated: true });
    expect(noticeOf(calibratedResult, 'unpriced-items')).toBeUndefined();
    // Remise à date : appliquée seulement si l'agence la renseigne.
    const updated = estimate(base, (config) => ({ ...config, grid: { ...config.grid, 'marche.remise-a-date': percent(2) } }));
    expect(updated.valuation?.adjustments.map((adjustment) => [adjustment.id, adjustment.effect])).toEqual([['remise-a-date', 0.02]]);
  });

  it('aucune ligne, aucune TVA, mention indicative propre à une valeur', () => {
    const result = estimate(base);
    expect(result.lines).toEqual([]);
    expect(result.totals.ttc).toBe(0);
    expect(result.totals.byVatRate).toEqual([]);
    expect(plain(noticeOf(result, 'estimation-indicative')?.text ?? '')).toMatch(/^Estimation indicative et non contractuelle, calculée à partir des ventes passées du secteur\./);
    expect(JSON.stringify(toPublicEstimate(result))).not.toMatch(/expertise|avis de valeur|devis/i);
    expect(getTradeModule('immobilier')?.requiredGridKeys).toEqual(IMMOBILIER_GRID_KEYS);
  });
});

describe('immobilier : lead, scoring et validation', () => {
  const contact = { firstName: 'Camille', lastName: 'Exemple', email: 'camille@exemple.example', phone: '01 99 00 12 34' };
  const consent = (text: string) => ({ granted: true, text, version: 'test', at: '2026-12-10T09:30:00.000Z' });
  const input = {
    adresse: '1 rue de l’Exemple, 69003 Lyon',
    cp: '69003',
    type: 'appartement',
    surface: 62,
    etage: 2,
    ascenseur: true,
    projet: 'moins-3-mois',
    contact,
  };

  it('le lead résume la valeur et la base de ventes', () => {
    const lead = buildLead({ template, client, input, consents: { recontact: consent('Recontact accepté.') }, now: new Date('2026-12-10T09:30:00Z') });
    expect(lead.estimate).toMatchObject({
      lowTTC: 238000,
      centralTTC: 279000,
      highTTC: 315000,
      lines: [],
      valuation: {
        propertyType: 'appartement',
        surface: 62,
        sector: 'Lyon 3e Arrondissement (69003)',
        sales: 2454,
        period: { from: '2024-01-01', to: '2025-12-31' },
        perSqm: { low: 3850, central: 4500, high: 5080 },
        confidence: 'elevee',
        adjustments: [],
      },
    });
    expect(lead.project.inputs['adresse']).toBe(input.adresse);
    const visit = buildLead({ template, client, input: { ...input, cp: '75011' }, consents: { recontact: consent('Recontact accepté.') } });
    expect(visit.estimate).toBeNull();
    expect(visit.warnings.join('\n')).toMatch(/visite/);
    expect(summarizeEstimate(estimate({ cp: '75011' })).valuation).toBeUndefined();
  });

  it('scoring : projet de vente et valeur du bien', () => {
    const score = scoreLead({ template, client, input, estimate: estimate(input) });
    expect(plain(score.reasons.join('\n'))).toMatch(/Vente envisagée dans moins de 3 mois \(\+30\)/);
    expect(plain(score.reasons.join('\n'))).toMatch(/Valeur estimée du bien : environ 279 000 € \(\+20\)/);
    const curious = scoreLead({ template, client, input: { ...input, projet: 'curiosite' }, estimate: estimate(input) });
    expect(curious.value).toBe(score.value - 30);
    expect(scoreLead({ template, client, input: { ...input, projet: 'inconnu' }, estimate: null }).reasons.join('\n')).not.toMatch(/Vente envisagée/);
  });

  it("refuse une config d'agence sans statistiques, sans barème d'honoraires ou sous le seuil de ventes", () => {
    const errorsOf = (config: unknown): string =>
      (() => {
        const result = validateClientConfig(config, { today: TODAY, template });
        return result.ok ? '' : result.issues.map((issue) => `${issue.path} | ${issue.message}`).join('\n');
      })();
    const clone = (): ClientConfig => structuredClone(client);
    const withoutMarket = clone();
    delete withoutMarket.market;
    expect(errorsOf(withoutMarket)).toMatch(/^market \|/m);
    const withoutFees = clone();
    delete withoutFees.legal.honorairesUrl;
    expect(errorsOf(withoutFees)).toMatch(/honorairesUrl/);
    const belowThreshold = clone();
    belowThreshold.market!.sectors[0]!.appartement!.sales = 9;
    expect(errorsOf(belowThreshold)).toMatch(/market\.sectors\[0\]\.appartement/);
    const duplicate = clone();
    duplicate.market!.sectors[1]!.postcodes = ['69001'];
    expect(errorsOf(duplicate)).toMatch(/69001/);
    const unordered = clone();
    unordered.market!.sectors[0]!.appartement!.perSqm = { p25: 5000, p50: 4000, p75: 6000 };
    expect(errorsOf(unordered)).toMatch(/quartiles|ordonn/i);
    const badDate = clone();
    badDate.market!.source.updatedAt = '2026-02-30';
    expect(errorsOf(badDate)).toMatch(/market\.source\.updatedAt/);
  });
});

describe('immobilier : statistiques de démonstration', () => {
  it('aucun agrégat sous le seuil, aucune adresse, période et source datées', () => {
    const data = client.market!;
    expect(data.minSales).toBeGreaterThanOrEqual(10);
    for (const sector of data.sectors) {
      for (const stats of [sector.maison, sector.appartement]) {
        if (!stats) continue;
        expect(stats.sales).toBeGreaterThanOrEqual(data.minSales);
        for (const year of stats.years ?? []) expect(year.sales).toBeGreaterThanOrEqual(data.minSales);
      }
    }
    const raw = JSON.stringify(data);
    expect(raw).not.toMatch(/adresse|voie|parcelle|latitude|longitude|id_mutation/i);
    expect(data.source).toMatchObject({ license: 'Licence Ouverte 2.0', updatedAt: '2026-05-18' });
    expect(data.period).toEqual({ from: '2024-01-01', to: '2025-12-31' });
  });
});
