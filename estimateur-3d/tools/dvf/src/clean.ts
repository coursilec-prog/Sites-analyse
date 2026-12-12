/**
 * Nettoyage : une mutation DVF devient une vente exploitable, ou une raison d'exclusion.
 * On ne garde que les ventes simples d'un seul logement (une maison ou un appartement),
 * avec ou sans dépendance (garage, parking, cave), à un prix au m² plausible.
 */
import type { PropertyType } from '@e3d/core';
import type { DvfRow } from './format';
import { readMutations } from './format';

export interface Sale {
  type: PropertyType;
  /** Date de mutation, AAAA-MM-JJ. */
  date: string;
  postcode: string;
  department: string;
  communeCode: string;
  communeName: string;
  /** Valeur foncière, en euros. */
  value: number;
  /** Surface réelle bâtie du logement, en m². */
  surface: number;
  pricePerSqm: number;
  /** Au moins une dépendance vendue avec le logement. */
  dependency: boolean;
  /** Surface de terrain des parcelles de la vente, en m² (maisons ; 0 pour un appartement). */
  land: number;
}

export const EXCLUSIONS = [
  'not-a-sale',
  'several-dispositions',
  'building-land',
  'commercial-premises',
  'no-dwelling',
  'several-dwellings',
  'missing-surface',
  'surface-out-of-bounds',
  'large-land',
  'missing-value',
  'price-out-of-bounds',
  'missing-postcode',
] as const;
export type Exclusion = (typeof EXCLUSIONS)[number];

/** Libellés des raisons d'exclusion, pour le rapport de l'outil. */
export const EXCLUSION_LABELS: Record<Exclusion, string> = {
  'not-a-sale': "pas une vente simple (VEFA, échange, adjudication, expropriation, terrain à bâtir)",
  'several-dispositions': 'plusieurs dispositions dans la même mutation',
  'building-land': 'parcelle en terrain à bâtir',
  'commercial-premises': 'local industriel ou commercial dans la vente',
  'no-dwelling': 'aucun logement (dépendance ou terrain seul)',
  'several-dwellings': 'plusieurs logements vendus ensemble',
  'missing-surface': 'surface bâtie absente',
  'surface-out-of-bounds': 'surface hors bornes',
  'large-land': 'terrain trop grand pour une maison seule',
  'missing-value': 'valeur foncière absente',
  'price-out-of-bounds': 'prix au m² hors bornes',
  'missing-postcode': 'code postal absent',
};

export interface CleaningRules {
  /** Surface habitable retenue, en m² (bornes du parcours). */
  surface: [number, number];
  /** Prix au m² plausible, en euros : écarte les cessions symboliques et les erreurs de saisie. */
  pricePerSqm: [number, number];
  /** Au-delà, la vente comprend sans doute des terres agricoles ou un domaine. */
  maxLand: number;
}

export const DEFAULT_RULES: CleaningRules = {
  surface: [9, 500],
  pricePerSqm: [300, 25_000],
  maxLand: 10_000,
};

const DWELLING: Record<string, PropertyType> = { '1': 'maison', '2': 'appartement' };

function toNumber(text: string): number {
  if (text.trim() === '') return Number.NaN;
  return Number(text.replace(',', '.'));
}

function postcodeOf(text: string): string | null {
  const trimmed = text.trim();
  if (/^\d{5}$/.test(trimmed)) return trimmed;
  // Certains fichiers perdent le zéro initial (Ain, Aisne…).
  if (/^\d{4}$/.test(trimmed)) return `0${trimmed}`;
  return null;
}

/** Transforme les lignes d'une mutation en vente, ou renvoie la raison de son exclusion. */
export function saleFromMutation(rows: readonly DvfRow[], rules: CleaningRules = DEFAULT_RULES): Sale | Exclusion {
  const first = rows[0];
  if (!first || first.nature_mutation !== 'Vente') return 'not-a-sale';
  if (new Set(rows.map((row) => row.numero_disposition)).size > 1) return 'several-dispositions';
  if (rows.some((row) => row.code_nature_culture === 'AB')) return 'building-land';

  // Un même local est répété pour chaque nature de culture de sa parcelle : on le compte une fois.
  const locals = new Map<string, DvfRow>();
  for (const row of rows) {
    if (row.code_type_local === '') continue;
    const key = [
      row.id_parcelle,
      row.code_type_local,
      row.surface_reelle_bati,
      row.nombre_pieces_principales,
      row.lot1_numero,
      row.numero_volume,
    ].join('|');
    locals.set(key, row);
  }
  const dwellings: DvfRow[] = [];
  let dependency = false;
  for (const local of locals.values()) {
    if (local.code_type_local === '4') return 'commercial-premises';
    if (local.code_type_local === '3') dependency = true;
    if (DWELLING[local.code_type_local]) dwellings.push(local);
  }
  const dwelling = dwellings[0];
  if (!dwelling) return 'no-dwelling';
  if (dwellings.length > 1) return 'several-dwellings';
  const type = DWELLING[dwelling.code_type_local] as PropertyType;

  const surface = toNumber(dwelling.surface_reelle_bati);
  if (!(surface > 0)) return 'missing-surface';
  if (surface < rules.surface[0] || surface > rules.surface[1]) return 'surface-out-of-bounds';

  // Terrain : une surface par parcelle et nature de culture, répétée elle aussi pour chaque local.
  let land = 0;
  if (type === 'maison') {
    const plots = new Map<string, number>();
    for (const row of rows) {
      const area = toNumber(row.surface_terrain);
      if (row.code_nature_culture !== '' && area > 0) plots.set(`${row.id_parcelle}|${row.code_nature_culture}|${area}`, area);
    }
    for (const area of plots.values()) land += area;
    if (land > rules.maxLand) return 'large-land';
  }

  const value = toNumber(first.valeur_fonciere);
  if (!(value > 0)) return 'missing-value';
  const pricePerSqm = value / surface;
  if (pricePerSqm < rules.pricePerSqm[0] || pricePerSqm > rules.pricePerSqm[1]) return 'price-out-of-bounds';

  const postcode = postcodeOf(dwelling.code_postal) ?? postcodeOf(first.code_postal);
  if (postcode === null) return 'missing-postcode';

  return {
    type,
    date: first.date_mutation,
    postcode,
    department: first.code_departement,
    communeCode: dwelling.code_commune,
    communeName: dwelling.nom_commune,
    value,
    surface,
    pricePerSqm,
    dependency,
    land,
  };
}

export interface CleanReport {
  file: string;
  rows: number;
  mutations: number;
  sales: number;
  excluded: Record<Exclusion, number>;
}

export function emptyExclusions(): Record<Exclusion, number> {
  return Object.fromEntries(EXCLUSIONS.map((reason) => [reason, 0])) as Record<Exclusion, number>;
}

/** Lit un fichier DVF et renvoie ses ventes exploitables, avec le décompte des exclusions. */
export async function readSales(
  path: string,
  rules: CleaningRules = DEFAULT_RULES,
): Promise<{ sales: Sale[]; report: CleanReport }> {
  const sales: Sale[] = [];
  const excluded = emptyExclusions();
  let mutations = 0;
  const rows = await readMutations(path, (mutation) => {
    mutations++;
    const result = saleFromMutation(mutation, rules);
    if (typeof result === 'string') excluded[result]++;
    else sales.push(result);
  });
  return { sales, report: { file: path, rows, mutations, sales: sales.length, excluded } };
}
