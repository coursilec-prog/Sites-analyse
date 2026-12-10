/**
 * Conditions déclaratives des templates (`visibleIf`, `VatRule.when`).
 * Évaluation pure, sans `eval` : la condition est une donnée, jamais du code.
 */
import type { Condition } from './schema';

function isPlainEqual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => isPlainEqual(item, b[index]));
  }
  return a === b;
}

function compareNumbers(a: unknown, b: unknown, test: (x: number, y: number) => boolean): boolean {
  return typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b) && test(a, b);
}

/**
 * Règles :
 * - `eq` / `neq` : égalité stricte (tableaux comparés élément par élément) ;
 * - `in` : la valeur du champ appartient à la liste ; pour un champ multiple, au moins un élément y appartient ;
 * - `gt`, `gte`, `lt`, `lte` : vrais seulement entre deux nombres finis ;
 * - `all` vide = vrai, `any` vide = faux ;
 * - un champ absent ne satisfait que `neq`.
 */
export function evaluateCondition(condition: Condition, values: Readonly<Record<string, unknown>>): boolean {
  if ('all' in condition) return condition.all.every((c) => evaluateCondition(c, values));
  if ('any' in condition) return condition.any.some((c) => evaluateCondition(c, values));

  const actual = values[condition.field];
  const expected = condition.value;
  switch (condition.op) {
    case 'eq':
      return actual !== undefined && isPlainEqual(actual, expected);
    case 'neq':
      return actual === undefined || !isPlainEqual(actual, expected);
    case 'in': {
      if (!Array.isArray(expected) || actual === undefined) return false;
      if (Array.isArray(actual)) return actual.some((item) => expected.includes(item));
      return expected.includes(actual);
    }
    case 'gt':
      return compareNumbers(actual, expected, (x, y) => x > y);
    case 'gte':
      return compareNumbers(actual, expected, (x, y) => x >= y);
    case 'lt':
      return compareNumbers(actual, expected, (x, y) => x < y);
    case 'lte':
      return compareNumbers(actual, expected, (x, y) => x <= y);
    default:
      return false;
  }
}

/** Ids de champs référencés par une condition (pour les contrôles croisés). */
export function conditionFields(condition: Condition): string[] {
  if ('all' in condition) return [...new Set(condition.all.flatMap(conditionFields))];
  if ('any' in condition) return [...new Set(condition.any.flatMap(conditionFields))];
  return [condition.field];
}
