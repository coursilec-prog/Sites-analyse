/**
 * Outils des fichiers de chaînes (fr.ts, fr-energie.ts, fr-<métier>.ts), hors de l'API du paquet.
 * Chaque métier a ses chaînes dans son propre fichier : elles n'entrent dans un build qu'avec lui.
 */
import { formatNumber } from './format';
import { typo } from './typo';

export function plural(count: number, singular: string, pluralForm: string): string {
  return `${formatNumber(count)} ${count > 1 ? pluralForm : singular}`;
}

/** Applique `typo()` à toutes les chaînes, y compris celles que renvoient les fonctions. */
export function withTypography<T>(node: T): T {
  if (typeof node === 'string') return typo(node) as T;
  if (typeof node === 'function') {
    const fn = node as unknown as (...args: unknown[]) => unknown;
    return ((...args: unknown[]) => withTypography(fn(...args))) as unknown as T;
  }
  if (Array.isArray(node)) return node.map((item) => withTypography(item)) as T;
  if (node !== null && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node)) out[key] = withTypography(value);
    return out as T;
  }
  return node;
}

/** Puissance en kW, une décimale (famille Énergie). */
export const kw = (value: number): string => `${formatNumber(value, 1)} kW`;
