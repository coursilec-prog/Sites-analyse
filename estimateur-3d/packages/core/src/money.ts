/** Arrondis monétaires. Les montants restent des nombres en euros, arrondis au centime. */

/** Arrondi au centime, insensible aux erreurs binaires (1,005 → 1,01). */
export function roundCents(n: number): number {
  return Math.round(Number((n * 100).toPrecision(15))) / 100;
}

/** Arrondi à la centaine d'euros la plus proche. */
export function roundToHundred(n: number): number {
  return Math.round(Number((n / 100).toPrecision(15))) * 100;
}

/** Arrondi à l'euro. */
export function roundEuro(n: number): number {
  return Math.round(Number(n.toPrecision(15)));
}
