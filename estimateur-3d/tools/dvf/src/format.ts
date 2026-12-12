/**
 * Format des fichiers « Demandes de valeurs foncières géolocalisées » (Etalab, d'après la DGFiP) :
 * un CSV par année et par département, séparateur virgule, en-tête sur la première ligne.
 * Une mutation (une vente) occupe plusieurs lignes : une par couple (local, nature de culture)
 * de chaque parcelle ; la valeur foncière est répétée sur chacune.
 * https://files.data.gouv.fr/geo-dvf/latest/csv/
 */
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

/** En-tête exact des fichiers, dans l'ordre. */
export const DVF_COLUMNS = [
  'id_mutation',
  'date_mutation',
  'numero_disposition',
  'nature_mutation',
  'valeur_fonciere',
  'adresse_numero',
  'adresse_suffixe',
  'adresse_nom_voie',
  'adresse_code_voie',
  'code_postal',
  'code_commune',
  'nom_commune',
  'code_departement',
  'ancien_code_commune',
  'ancien_nom_commune',
  'id_parcelle',
  'ancien_id_parcelle',
  'numero_volume',
  'lot1_numero',
  'lot1_surface_carrez',
  'lot2_numero',
  'lot2_surface_carrez',
  'lot3_numero',
  'lot3_surface_carrez',
  'lot4_numero',
  'lot4_surface_carrez',
  'lot5_numero',
  'lot5_surface_carrez',
  'nombre_lots',
  'code_type_local',
  'type_local',
  'surface_reelle_bati',
  'nombre_pieces_principales',
  'code_nature_culture',
  'nature_culture',
  'code_nature_culture_speciale',
  'nature_culture_speciale',
  'surface_terrain',
  'longitude',
  'latitude',
] as const;

/**
 * Colonnes lues. Les adresses, les coordonnées et les noms de voie ne sont jamais chargés en mémoire :
 * l'outil n'en a pas besoin et ils ne doivent pas pouvoir finir dans un agrégat.
 */
export const USED_COLUMNS = [
  'id_mutation',
  'date_mutation',
  'numero_disposition',
  'nature_mutation',
  'valeur_fonciere',
  'code_postal',
  'code_commune',
  'nom_commune',
  'code_departement',
  'id_parcelle',
  'numero_volume',
  'lot1_numero',
  'code_type_local',
  'surface_reelle_bati',
  'nombre_pieces_principales',
  'code_nature_culture',
  'surface_terrain',
] as const satisfies readonly (typeof DVF_COLUMNS)[number][];

export type UsedColumn = (typeof USED_COLUMNS)[number];
export type DvfRow = Record<UsedColumn, string>;

export class DvfFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DvfFormatError';
  }
}

/** Découpe une ligne CSV (virgule, guillemets doubles optionnels, "" pour un guillemet). */
export function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"' && current === '') {
      quoted = true;
    } else if (char === ',') {
      fields.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (quoted) throw new DvfFormatError('Guillemet non fermé dans une ligne du fichier DVF.');
  fields.push(current);
  return fields;
}

/** Position de chaque colonne lue ; erreur si l'en-tête ne correspond pas au format attendu. */
export function headerIndex(header: readonly string[]): Record<UsedColumn, number> {
  const positions = new Map(header.map((name, index) => [name.trim(), index]));
  const missing = USED_COLUMNS.filter((column) => !positions.has(column));
  if (missing.length > 0) {
    throw new DvfFormatError(`En-tête DVF inattendu : colonne(s) absente(s) ${missing.join(', ')}.`);
  }
  return Object.fromEntries(USED_COLUMNS.map((column) => [column, positions.get(column) as number])) as Record<
    UsedColumn,
    number
  >;
}

/**
 * Lit un fichier DVF (`.csv` ou `.csv.gz`) et appelle `onMutation` avec les lignes de chaque mutation.
 * Les lignes d'une mutation sont consécutives dans les fichiers publiés ; sinon, erreur explicite.
 * Renvoie le nombre de lignes de données lues.
 */
export async function readMutations(path: string, onMutation: (rows: DvfRow[]) => void): Promise<number> {
  const raw = createReadStream(path);
  const input = path.endsWith('.gz') ? raw.pipe(createGunzip()) : raw;
  const lines = createInterface({ input, crlfDelay: Infinity });
  let index: Record<UsedColumn, number> | null = null;
  let width = 0;
  let current: DvfRow[] = [];
  const closed = new Set<string>();
  let count = 0;

  const flush = (): void => {
    const first = current[0];
    if (!first) return;
    closed.add(first.id_mutation);
    onMutation(current);
    current = [];
  };

  for await (const line of lines) {
    if (line === '') continue;
    const cells = splitCsvLine(line);
    if (index === null) {
      index = headerIndex(cells.map((cell) => cell.replace(/^﻿/, '')));
      width = cells.length;
      continue;
    }
    if (cells.length !== width) {
      throw new DvfFormatError(`Ligne ${count + 2} : ${cells.length} colonnes au lieu de ${width}.`);
    }
    const positions: Record<UsedColumn, number> = index;
    const row = Object.fromEntries(USED_COLUMNS.map((column) => [column, cells[positions[column]] ?? ''])) as DvfRow;
    count++;
    const first = current[0];
    if (first && first.id_mutation !== row.id_mutation) flush();
    if (current.length === 0 && closed.has(row.id_mutation)) {
      throw new DvfFormatError(`Les lignes de la mutation ${row.id_mutation} ne sont pas consécutives.`);
    }
    current.push(row);
  }
  flush();
  if (index === null) throw new DvfFormatError(`Fichier DVF vide : ${path}.`);
  return count;
}
