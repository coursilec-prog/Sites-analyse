import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  DVF_COLUMNS,
  DvfFormatError,
  EXCLUSIONS,
  headerIndex,
  readMutations,
  readSales,
  saleFromMutation,
  splitCsvLine,
} from '../src/index';
import type { DvfRow } from '../src/index';

export const FIXTURE = join(import.meta.dirname, '../fixtures/dvf-69-echantillon.csv');

function row(overrides: Partial<DvfRow>): DvfRow {
  return {
    id_mutation: '2025-1',
    date_mutation: '2025-04-01',
    numero_disposition: '000001',
    nature_mutation: 'Vente',
    valeur_fonciere: '250000',
    code_postal: '69003',
    code_commune: '69383',
    nom_commune: 'Lyon 3e Arrondissement',
    code_departement: '69',
    id_parcelle: '69383000ZZ0001',
    numero_volume: '',
    lot1_numero: '12',
    code_type_local: '2',
    surface_reelle_bati: '50',
    nombre_pieces_principales: '2',
    code_nature_culture: '',
    surface_terrain: '',
    ...overrides,
  };
}

describe('format DVF', () => {
  it('découpe une ligne CSV, guillemets compris', () => {
    expect(splitCsvLine('a,b,,d,')).toEqual(['a', 'b', '', 'd', '']);
    expect(splitCsvLine('"a,b","c ""d""",e')).toEqual(['a,b', 'c "d"', 'e']);
    expect(() => splitCsvLine('"a,b')).toThrow(DvfFormatError);
  });

  it("reconnaît l'en-tête réel et refuse un en-tête incomplet", () => {
    const index = headerIndex([...DVF_COLUMNS]);
    expect(index.id_mutation).toBe(0);
    expect(index.surface_terrain).toBe(37);
    expect(() => headerIndex(DVF_COLUMNS.filter((c) => c !== 'valeur_fonciere'))).toThrow(/valeur_fonciere/);
  });

  it("l'échantillon a exactement l'en-tête des fichiers publiés", () => {
    const header = readFileSync(FIXTURE, 'utf8').split('\n')[0];
    expect(header).toBe(DVF_COLUMNS.join(','));
  });

  it('regroupe les lignes par mutation, fichier compressé ou non', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dvf-'));
    const gz = join(dir, '69.csv.gz');
    writeFileSync(gz, gzipSync(readFileSync(FIXTURE)));
    for (const path of [FIXTURE, gz]) {
      let mutations = 0;
      const rows = await readMutations(path, () => mutations++);
      expect(rows).toBe(81);
      expect(mutations).toBe(49);
    }
  });

  it('refuse des lignes de mutation non consécutives', async () => {
    const lines = readFileSync(FIXTURE, 'utf8').trim().split('\n');
    const [header, a, b, c] = lines as [string, string, string, string];
    expect(a.split(',')[0]).toBe(b.split(',')[0]);
    const dir = mkdtempSync(join(tmpdir(), 'dvf-'));
    const path = join(dir, 'melange.csv');
    writeFileSync(path, [header, a, c, b].join('\n'));
    await expect(readMutations(path, () => undefined)).rejects.toThrow(/consécutives/);
  });

  it('refuse une ligne au mauvais nombre de colonnes', async () => {
    const [header, first] = readFileSync(FIXTURE, 'utf8').split('\n') as [string, string];
    const dir = mkdtempSync(join(tmpdir(), 'dvf-'));
    const path = join(dir, 'tronque.csv');
    writeFileSync(path, [header, first.split(',').slice(0, 30).join(',')].join('\n'));
    await expect(readMutations(path, () => undefined)).rejects.toThrow(/colonnes/);
  });
});

describe('nettoyage des mutations', () => {
  it("garde une vente simple et la décrit sans adresse", () => {
    const sale = saleFromMutation([row({}), row({ code_type_local: '3', surface_reelle_bati: '', lot1_numero: '40' })]);
    expect(sale).toEqual({
      type: 'appartement',
      date: '2025-04-01',
      postcode: '69003',
      department: '69',
      communeCode: '69383',
      communeName: 'Lyon 3e Arrondissement',
      value: 250000,
      surface: 50,
      pricePerSqm: 5000,
      dependency: true,
      land: 0,
    });
  });

  it('compte une seule fois une maison répétée par nature de culture, et additionne son terrain', () => {
    const house = { code_type_local: '1', surface_reelle_bati: '100', lot1_numero: '' };
    const sale = saleFromMutation([
      row({ ...house, code_nature_culture: 'S', surface_terrain: '400' }),
      row({ ...house, code_nature_culture: 'J', surface_terrain: '600' }),
    ]);
    expect(sale).toMatchObject({ type: 'maison', land: 1000, dependency: false, pricePerSqm: 2500 });
  });

  it('applique chaque règle', () => {
    expect(saleFromMutation([row({ nature_mutation: "Vente en l'état futur d'achèvement" })])).toBe('not-a-sale');
    expect(saleFromMutation([row({}), row({ numero_disposition: '000002', id_parcelle: 'X' })])).toBe('several-dispositions');
    expect(saleFromMutation([row({}), row({ code_type_local: '', code_nature_culture: 'AB', surface_terrain: '500' })])).toBe(
      'building-land',
    );
    expect(saleFromMutation([row({}), row({ code_type_local: '4', lot1_numero: '2' })])).toBe('commercial-premises');
    expect(saleFromMutation([row({ code_type_local: '3' })])).toBe('no-dwelling');
    expect(saleFromMutation([row({}), row({ lot1_numero: '13' })])).toBe('several-dwellings');
    expect(saleFromMutation([row({ surface_reelle_bati: '' })])).toBe('missing-surface');
    expect(saleFromMutation([row({ surface_reelle_bati: '8' })])).toBe('surface-out-of-bounds');
    expect(saleFromMutation([row({ surface_reelle_bati: '501' })])).toBe('surface-out-of-bounds');
    expect(
      saleFromMutation([row({ code_type_local: '1', code_nature_culture: 'T', surface_terrain: String(DEFAULT_RULES.maxLand + 1) })]),
    ).toBe('large-land');
    expect(saleFromMutation([row({ valeur_fonciere: '' })])).toBe('missing-value');
    expect(saleFromMutation([row({ valeur_fonciere: '1' })])).toBe('price-out-of-bounds');
    expect(saleFromMutation([row({ valeur_fonciere: '2000000' })])).toBe('price-out-of-bounds');
    expect(saleFromMutation([row({ code_postal: '' })])).toBe('missing-postcode');
  });

  it('rétablit le zéro initial perdu d’un code postal', () => {
    expect(saleFromMutation([row({ code_postal: '1000' })])).toMatchObject({ postcode: '01000' });
  });

  it("lit l'échantillon : 35 ventes, une exclusion par règle", async () => {
    const { sales, report } = await readSales(FIXTURE);
    expect(report.mutations).toBe(49);
    expect(sales).toHaveLength(35);
    expect(report.sales).toBe(35);
    const expected = Object.fromEntries(EXCLUSIONS.map((reason) => [reason, reason === 'not-a-sale' ? 3 : 1]));
    expect(report.excluded).toEqual(expected);
    const firstHouse = sales.find((sale) => sale.type === 'maison' && sale.surface === 90);
    expect(firstHouse).toMatchObject({ postcode: '69130', communeName: 'Écully', land: 500, dependency: true, pricePerSqm: 3800 });
  });
});
