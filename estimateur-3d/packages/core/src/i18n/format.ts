/** Formats français : nombres via `Intl.NumberFormat('fr-FR')`, dates JJ/MM/AAAA. */
import type { ISODate } from '../schema';
import { NBSP } from './typo';

const LOCALE = 'fr-FR';
const euro0 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const euro2 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numberFormats = new Map<number, Intl.NumberFormat>();

/** « 11 900 € » (sans décimales par défaut) ou « 1 234,50 € ». */
export function formatEuro(amount: number, options: { decimals?: 0 | 2 } = {}): string {
  return (options.decimals === 2 ? euro2 : euro0).format(amount);
}

/** « 1 234,5 » : séparateur de milliers en espace fine insécable, virgule décimale. */
export function formatNumber(value: number, maxFractionDigits = 2): string {
  let format = numberFormats.get(maxFractionDigits);
  if (!format) {
    format = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: maxFractionDigits });
    numberFormats.set(maxFractionDigits, format);
  }
  return format.format(value);
}

/** Nombre suivi de son unité, séparés par une espace insécable : « 14 m² ». */
export function formatQuantity(value: number, unit: string, maxFractionDigits = 2): string {
  return unit ? `${formatNumber(value, maxFractionDigits)}${NBSP}${unit}` : formatNumber(value, maxFractionDigits);
}

/** « 14 m² » (une décimale au plus). */
export function formatArea(squareMeters: number): string {
  return formatQuantity(squareMeters, 'm²', 1);
}

/** « 3,5 m ». */
export function formatLength(meters: number): string {
  return formatQuantity(meters, 'm', 2);
}

/** Taux exprimé en fraction : 0.1 → « 10 % », 0.055 → « 5,5 % ». */
export function formatPercent(fraction: number, maxFractionDigits = 1): string {
  return `${formatNumber(fraction * 100, maxFractionDigits)}${NBSP}%`;
}

/** « 11 300 € à 13 700 € ». */
export function formatEuroRange(low: number, high: number): string {
  return `${formatEuro(low)} à ${formatEuro(high)}`;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/** Date locale au format AAAA-MM-JJ. */
export function toISODate(date: Date): ISODate {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Vrai pour une date AAAA-MM-JJ qui existe au calendrier. */
export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** JJ/MM/AAAA à partir d'une date ISO (sans passage par un fuseau) ou d'un objet Date. */
export function formatDateFr(value: ISODate | Date): string {
  const iso = value instanceof Date ? toISODate(value) : value;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Date de référence du calcul : valeur injectée (tests) ou date du jour. */
export function resolveToday(today?: ISODate | Date): ISODate {
  if (today instanceof Date) return toISODate(today);
  if (typeof today === 'string' && isValidISODate(today)) return today;
  return toISODate(new Date());
}
