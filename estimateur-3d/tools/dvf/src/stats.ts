/** Statistiques élémentaires, sans dépendance. */

/** Quantile d'une liste triée par ordre croissant, interpolation linéaire (méthode 7 de Hyndman et Fan, celle de R et numpy). */
export function quantile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) throw new Error('quantile : liste vide.');
  const h = (sorted.length - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(h);
  const low = sorted[lo] as number;
  const high = sorted[Math.min(lo + 1, sorted.length - 1)] as number;
  return low + (h - lo) * (high - low);
}

export function sortedCopy(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

export function median(values: readonly number[]): number {
  return quantile(sortedCopy(values), 0.5);
}

/** Bornes de Tukey sur le logarithme des valeurs : [Q1 − k·IQR, Q3 + k·IQR], rendues en valeurs. */
export function logTukeyFences(values: readonly number[], k = 1.5): [number, number] {
  const logs = sortedCopy(values.map((value) => Math.log(value)));
  const q1 = quantile(logs, 0.25);
  const q3 = quantile(logs, 0.75);
  const spread = q3 - q1;
  return [Math.exp(q1 - k * spread), Math.exp(q3 + k * spread)];
}

/** Résout A·x = b par élimination de Gauss avec pivot partiel ; null si le système est singulier. */
export function solve(matrix: readonly (readonly number[])[], vector: readonly number[]): number[] | null {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i] as number]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs((a[row] as number[])[col] as number) > Math.abs((a[pivot] as number[])[col] as number)) pivot = row;
    }
    const pivotRow = a[pivot] as number[];
    if (Math.abs(pivotRow[col] as number) < 1e-12) return null;
    [a[col], a[pivot]] = [pivotRow, a[col] as number[]];
    const current = a[col] as number[];
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const target = a[row] as number[];
      const factor = (target[col] as number) / (current[col] as number);
      if (factor === 0) continue;
      for (let k = col; k <= n; k++) target[k] = (target[k] as number) - factor * (current[k] as number);
    }
  }
  return a.map((row, i) => (row[n] as number) / (row[i] as number));
}

export interface Observation {
  /** Groupe (secteur) : la régression compare les ventes d'un même groupe. */
  group: string;
  y: number;
  x: readonly number[];
}

/**
 * Moindres carrés à effets fixes de groupe (estimateur « within ») : chaque variable est centrée
 * sur la moyenne de son groupe, puis on résout les équations normales. Renvoie null si les
 * variables n'ont pas de variation à l'intérieur des groupes.
 */
export function withinGroupOls(observations: readonly Observation[]): number[] | null {
  const first = observations[0];
  if (!first) return null;
  const k = first.x.length;
  const sums = new Map<string, { n: number; y: number; x: number[] }>();
  for (const obs of observations) {
    const sum = sums.get(obs.group) ?? { n: 0, y: 0, x: new Array<number>(k).fill(0) };
    sum.n++;
    sum.y += obs.y;
    obs.x.forEach((value, i) => (sum.x[i] = (sum.x[i] as number) + value));
    sums.set(obs.group, sum);
  }
  const xtx = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty = new Array<number>(k).fill(0);
  for (const obs of observations) {
    const sum = sums.get(obs.group);
    if (!sum || sum.n < 2) continue;
    const y = obs.y - sum.y / sum.n;
    const x = obs.x.map((value, i) => value - (sum.x[i] as number) / sum.n);
    for (let i = 0; i < k; i++) {
      xty[i] = (xty[i] as number) + (x[i] as number) * y;
      const row = xtx[i] as number[];
      for (let j = 0; j < k; j++) row[j] = (row[j] as number) + (x[i] as number) * (x[j] as number);
    }
  }
  return solve(xtx, xty);
}
