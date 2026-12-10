/**
 * Grille de prix : fusion client sur défaut, lecture stricte, suivi des clés utilisées.
 * Les valeurs sont en HT. Une fourchette [min, max] se lit en son milieu.
 */
import { fr } from './i18n/fr';
import type { PriceEntry, PriceGrid, PriceUnit } from './schema';

export class GridKeyError extends Error {
  readonly key: string;
  constructor(key: string, message: string = fr.errors.gridKeyMissing(key)) {
    super(message);
    this.name = 'GridKeyError';
    this.key = key;
  }
}

/** `client.grid` surcharge `template.defaultGrid` clé par clé (une entrée cliente remplace l'entrée entière). */
export function mergeGrid(defaultGrid: PriceGrid, clientGrid: PriceGrid | undefined): PriceGrid {
  return { ...defaultGrid, ...(clientGrid ?? {}) };
}

/** Bornes [min, max] d'une entrée (identiques pour une valeur simple). */
export function entryBounds(entry: PriceEntry): [number, number] {
  return typeof entry.value === 'number' ? [entry.value, entry.value] : [entry.value[0], entry.value[1]];
}

/** Valeur centrale : la valeur elle-même, ou le milieu de l'intervalle. */
export function centralValue(entry: PriceEntry): number {
  const [min, max] = entryBounds(entry);
  return (min + max) / 2;
}

/** Valeur à la position `t` de l'intervalle (0 = min, 1 = max). Une valeur simple ne varie pas. */
export function valueAt(entry: PriceEntry, t: number): number {
  const [min, max] = entryBounds(entry);
  const position = Math.min(1, Math.max(0, t));
  return min + (max - min) * position;
}

export interface GridReader {
  has(key: string): boolean;
  /** Entrée brute ; erreur explicite si la clé est absente. */
  entry(key: string): PriceEntry;
  /** Valeur centrale d'une entrée monétaire (toute unité sauf « % »). */
  price(key: string): number;
  /** Valeur d'une entrée monétaire à la position `t` de sa fourchette. */
  priceAt(key: string, t: number): number;
  /** Entrée en « % » rendue en fraction : 10 → 0.1. */
  percent(key: string): number;
  /** Clés lues depuis la création du lecteur, dans l'ordre de première lecture. */
  usedKeys(): string[];
  /** Parmi les clés lues, celles marquées `calibrated: false`. */
  uncalibratedKeys(): string[];
  /** Parmi les clés lues, celles dont la valeur centrale est 0. */
  zeroValuedKeys(): string[];
  /** Vrai si toutes les clés données sont calibrées. */
  areCalibrated(keys: readonly string[]): boolean;
}

function assertFinite(key: string, value: number): number {
  if (!Number.isFinite(value)) throw new GridKeyError(key, fr.errors.gridValue(key));
  return value;
}

export function createGridReader(grid: PriceGrid): GridReader {
  const used = new Set<string>();

  function entry(key: string): PriceEntry {
    const found = Object.prototype.hasOwnProperty.call(grid, key) ? grid[key] : undefined;
    if (!found) throw new GridKeyError(key);
    used.add(key);
    return found;
  }

  function monetary(key: string): PriceEntry {
    const found = entry(key);
    if (found.unit === '%') throw new GridKeyError(key, fr.errors.gridUnit(key, '€', found.unit));
    return found;
  }

  return {
    has: (key) => Object.prototype.hasOwnProperty.call(grid, key),
    entry,
    price: (key) => assertFinite(key, centralValue(monetary(key))),
    priceAt: (key, t) => assertFinite(key, valueAt(monetary(key), t)),
    percent(key) {
      const found = entry(key);
      const expected: PriceUnit = '%';
      if (found.unit !== expected) throw new GridKeyError(key, fr.errors.gridUnit(key, expected, found.unit));
      return assertFinite(key, centralValue(found)) / 100;
    },
    usedKeys: () => [...used],
    uncalibratedKeys: () => [...used].filter((key) => grid[key]?.calibrated === false),
    zeroValuedKeys: () =>
      [...used].filter((key) => {
        const found = grid[key];
        return found !== undefined && centralValue(found) === 0;
      }),
    areCalibrated: (keys) => keys.every((key) => grid[key]?.calibrated === true),
  };
}
