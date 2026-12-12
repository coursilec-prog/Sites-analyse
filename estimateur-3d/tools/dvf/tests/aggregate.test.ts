import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Sale } from '../src/index';
import {
  MODEL_MIN_SALES,
  aggregate,
  fitModel,
  logTukeyFences,
  quantile,
  readSales,
  referenceFactor,
  solve,
  windowStart,
  withinGroupOls,
} from '../src/index';
import { assertMarket } from '../src/cli';

const FIXTURE = join(import.meta.dirname, '../fixtures/dvf-69-echantillon.csv');
const OPTS = { generatedAt: '2026-12-10', sourceUpdatedAt: '2026-05-18' };

describe('statistiques', () => {
  it('quantiles par interpolation linéaire (méthode 7, comme R et numpy)', () => {
    const values = [1, 2, 3, 4, 10];
    expect(quantile(values, 0.25)).toBe(2);
    expect(quantile(values, 0.5)).toBe(3);
    expect(quantile(values, 0.75)).toBe(4);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(() => quantile([], 0.5)).toThrow();
  });

  it('bornes de Tukey sur le logarithme', () => {
    const [low, high] = logTukeyFences([100, 200, 400, 800, 1600]);
    // log2 : Q1 = 1·ln2+ln100… en clair : Q1 = 200, Q3 = 800, écart = ln 4 ; bornes = 200/4^1,5 et 800·4^1,5.
    expect(low).toBeCloseTo(25, 6);
    expect(high).toBeCloseTo(6400, 6);
  });

  it('résout un système linéaire et détecte un système singulier', () => {
    const x = solve([[2, 1], [1, 3]], [3, 5]);
    expect(x?.[0]).toBeCloseTo(0.8, 12);
    expect(x?.[1]).toBeCloseTo(1.4, 12);
    expect(solve([[1, 2], [2, 4]], [1, 2])).toBeNull();
  });

  it('régression à effets fixes : retrouve des coefficients exacts', () => {
    const observations = [];
    for (const [group, level] of [['a', 1], ['b', 3]] as const) {
      for (let i = 0; i < 6; i++) {
        const x1 = i;
        const x2 = (i * 7) % 3;
        observations.push({ group, y: level + 0.5 * x1 - 2 * x2, x: [x1, x2] });
      }
    }
    const beta = withinGroupOls(observations);
    expect(beta?.[0]).toBeCloseTo(0.5, 10);
    expect(beta?.[1]).toBeCloseTo(-2, 10);
    expect(withinGroupOls([])).toBeNull();
  });
});

describe('période', () => {
  it('compte les mois jusqu’à la dernière mutation, fins de mois comprises', () => {
    expect(windowStart('2025-12-31', 24)).toBe('2024-01-01');
    expect(windowStart('2025-11-28', 24)).toBe('2023-11-29');
    expect(windowStart('2025-03-31', 1)).toBe('2025-03-01');
    expect(windowStart('2024-02-29', 12)).toBe('2023-03-01');
  });
});

describe("agrégation de l'échantillon", () => {
  it('publie les secteurs au-dessus du seuil, quartiles recalculés à la main', async () => {
    const { sales } = await readSales(FIXTURE);
    const { market, report } = aggregate(sales, { ...OPTS, postcodes: ['69001', '69002', '69130'] });
    expect(report).toEqual({
      period: { from: '2023-12-04', to: '2025-12-03' },
      input: 35,
      outOfWindow: 1,
      outOfZone: 1,
      outliers: 1,
      retained: 32,
      published: 2,
      withheld: 1,
      withheldSales: 6,
    });
    // Dernière mutation de l'échantillon : le 3 décembre 2025 ; 24 mois avant, la vente de juin 2023 sort.
    expect(market.period).toEqual({ from: '2023-12-04', to: '2025-12-03' });
    expect(market.sectors.map((sector) => sector.id)).toEqual(['69001', '69130']);
    const [lyon1, ecully] = market.sectors;
    expect(lyon1?.label).toBe('Lyon 1er Arrondissement (69001)');
    // 14 prix au m² : 4 200 … 5 800. Q1 = 4 600 + 0,25 × 100 ; médiane = (4 900 + 5 000) / 2 ; Q3 = 5 200 + 0,75 × 100.
    expect(lyon1?.appartement).toEqual({
      sales: 14,
      perSqm: { p25: 4630, p50: 4950, p75: 5280 },
      // Moins de 100 ventes : effets non estimés, ventes ajustées = ventes brutes.
      adjustedPerSqm: { p25: 4630, p50: 4950, p75: 5280 },
      // Surfaces triées : … 52, 55 … → médiane 53,5, arrondie à 54.
      reference: { surface: 54 },
    });
    expect(lyon1?.maison).toBeUndefined();
    expect(ecully?.label).toBe('Écully (69130)');
    expect(ecully?.maison?.sales).toBe(12);
    // Terrains : 500, 550 … 1 050 m² ; médiane (750 + 800) / 2 = 775, arrondie à la dizaine : 780.
    expect(ecully?.maison?.reference.land).toBe(780);
    expect(market.models).toEqual({
      appartement: { surface: 0, dependency: 0, sales: 0 },
      maison: { surface: 0, dependency: 0, land: 0, sales: 0 },
    });
    expect(assertMarket(market)).toEqual(market);
  });

  it("ne publie ni adresse, ni parcelle, ni vente isolée", async () => {
    const { sales } = await readSales(FIXTURE);
    const { market } = aggregate(sales, OPTS);
    const json = JSON.stringify(market);
    expect(json).not.toMatch(/RUE|ZZ\d{4}|2025-9\d{5}|longitude|latitude|adresse|parcelle/i);
    for (const sector of market.sectors) {
      expect(Object.keys(sector).sort()).toEqual(expect.arrayContaining(['id', 'label', 'postcodes']));
      for (const stats of [sector.maison, sector.appartement]) {
        if (!stats) continue;
        expect(stats.sales).toBeGreaterThanOrEqual(market.minSales);
        expect(Object.keys(stats).every((key) => ['sales', 'perSqm', 'adjustedPerSqm', 'reference', 'years'].includes(key))).toBe(true);
      }
    }
    // Sans zone, Villeurbanne (une vente) reste sous le seuil.
    expect(market.sectors.some((sector) => sector.id === '69100')).toBe(false);
  });

  it("regroupe des codes postaux en un secteur défini par l'agence", async () => {
    const { sales } = await readSales(FIXTURE);
    const { market, report } = aggregate(sales, {
      ...OPTS,
      groups: [{ id: 'presqu-ile', label: "Presqu'île", postcodes: ['69002', '69001'] }],
    });
    const group = market.sectors.find((sector) => sector.id === 'presqu-ile');
    expect(group?.label).toBe("Presqu'île");
    expect(group?.postcodes).toEqual(['69001', '69002']);
    expect(group?.appartement?.sales).toBe(20);
    expect(report.outliers).toBe(1);
    expect(() =>
      aggregate(sales, {
        ...OPTS,
        groups: [
          { id: 'a', label: 'A', postcodes: ['69001'] },
          { id: 'b', label: 'B', postcodes: ['69001'] },
        ],
      }),
    ).toThrow(/deux secteurs/);
  });

  it('refuse un seuil sous 10 ventes, une période absurde ou une liste vide', async () => {
    const { sales } = await readSales(FIXTURE);
    expect(() => aggregate(sales, { ...OPTS, minSales: 5 })).toThrow(/au moins 10/);
    expect(() => aggregate(sales, { ...OPTS, months: 0 })).toThrow(/mois/);
    expect(() => aggregate([], OPTS)).toThrow(/Aucune vente/);
  });
});

/** Ventes synthétiques suivant exactement le modèle : prix au m² = base × (surface/60)^-0,1 × e^(0,05·dépendance) × ((1+terrain)/501)^0,08. */
function syntheticSales(type: 'maison' | 'appartement', perSector: number): Sale[] {
  const sales: Sale[] = [];
  const bases: Record<string, number> = { '69003': 4800, '69007': 4500, '69008': 3900, '69009': 3600 };
  for (const [postcode, base] of Object.entries(bases)) {
    for (let i = 0; i < perSector; i++) {
      const surface = 25 + ((i * 37) % 120);
      const dependency = i % 3 === 0;
      const land = type === 'maison' ? 200 + ((i * 53) % 900) : 0;
      const pricePerSqm =
        base *
        Math.pow(surface / 60, -0.1) *
        Math.exp(dependency ? 0.05 : 0) *
        (type === 'maison' ? Math.pow((1 + land) / 501, 0.08) : 1);
      sales.push({
        type,
        date: i % 2 === 0 ? '2024-06-15' : '2025-06-15',
        postcode,
        department: '69',
        communeCode: '69380',
        communeName: `Commune ${postcode}`,
        value: pricePerSqm * surface,
        surface,
        pricePerSqm,
        dependency,
        land,
      });
    }
  }
  return sales;
}

describe('effets estimés sur les ventes', () => {
  it('retrouve les effets de surface et de dépendance (appartements)', () => {
    const sales = syntheticSales('appartement', 40);
    const model = fitModel('appartement', sales.map((sale) => ({ sector: sale.postcode, sale })));
    expect(model).toEqual({ surface: -0.1, dependency: 0.05, sales: 160 });
  });

  it('retrouve aussi l’effet du terrain (maisons)', () => {
    const sales = syntheticSales('maison', 40);
    const model = fitModel('maison', sales.map((sale) => ({ sector: sale.postcode, sale })));
    expect(model).toEqual({ surface: -0.1, dependency: 0.05, land: 0.08, sales: 160 });
  });

  it('ne les estime pas sous le minimum de ventes', () => {
    const sales = syntheticSales('appartement', 10);
    expect(sales.length).toBeLessThan(MODEL_MIN_SALES);
    expect(fitModel('appartement', sales.map((sale) => ({ sector: sale.postcode, sale })))).toEqual({
      surface: 0,
      dependency: 0,
      sales: 0,
    });
  });

  it('ramène les ventes au bien de référence : sans bruit, les quartiles ajustés se confondent', () => {
    const { market } = aggregate(syntheticSales('appartement', 40), OPTS);
    const sector = market.sectors.find((s) => s.id === '69003');
    const stats = sector?.appartement;
    expect(stats?.sales).toBe(40);
    const reference = stats?.reference.surface ?? 0;
    const expected = Math.round((4800 * Math.pow(reference / 60, -0.1)) / 10) * 10;
    expect(stats?.adjustedPerSqm).toEqual({ p25: expected, p50: expected, p75: expected });
    expect(stats?.perSqm.p25).toBeLessThan(stats?.perSqm.p75 ?? 0);
    // Deux années de 20 ventes : médiane par année publiée.
    expect(stats?.years?.map((year) => [year.year, year.sales])).toEqual([
      [2024, 20],
      [2025, 20],
    ]);
  });

  it('facteur de référence : neutre pour le bien de référence', () => {
    const model = { surface: -0.1, dependency: 0.05, land: 0.08, sales: 200 };
    const sale = syntheticSales('maison', 1)[0] as Sale;
    const reference = { surface: sale.surface, land: sale.land };
    expect(referenceFactor({ ...sale, dependency: false }, model, reference)).toBeCloseTo(1, 12);
    expect(referenceFactor({ ...sale, dependency: true }, model, reference)).toBeCloseTo(Math.exp(-0.05), 12);
  });
});
