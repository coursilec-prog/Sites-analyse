/** Régions : département tiré du code postal, coefficient ou taux horaire, zone desservie. */
import type { ClientConfig } from './schema';

const DROM = new Set(['971', '972', '973', '974', '975', '976']);
const ILE_DE_FRANCE = new Set(['75', '77', '78', '91', '92', '93', '94', '95']);

/**
 * Département d'un code postal français à 5 chiffres, ou null s'il n'est pas reconnu.
 * Corse : 20000–20199 → 2A, 20200–20699 → 2B. Outre-mer : 971 à 976.
 */
export function departmentFromPostcode(postcode: unknown): string | null {
  if (typeof postcode !== 'string' || !/^\d{5}$/.test(postcode)) return null;
  const two = postcode.slice(0, 2);
  if (two === '97') {
    const three = postcode.slice(0, 3);
    return DROM.has(three) ? three : null;
  }
  if (two === '20') {
    const number = Number(postcode);
    if (number >= 20000 && number <= 20199) return '2A';
    if (number >= 20200 && number <= 20699) return '2B';
    return null;
  }
  const value = Number(two);
  return value >= 1 && value <= 95 ? two : null;
}

/** Vrai pour un code de département connu (« 01 » à « 95 », « 2A », « 2B », « 971 » à « 976 »). */
export function isDepartmentCode(code: string): boolean {
  if (code === '2A' || code === '2B') return true;
  if (DROM.has(code)) return true;
  if (!/^\d{2}$/.test(code) || code === '20') return false;
  const value = Number(code);
  return value >= 1 && value <= 95;
}

export function isIleDeFrance(department: string | null): boolean {
  return department !== null && ILE_DE_FRANCE.has(department);
}

export interface RegionResolution {
  postcode: string | null;
  department: string | null;
  /** null tant que le département est inconnu. (J) Une `serviceArea` vide signifie « toute la France ». */
  inServiceArea: boolean | null;
  mode: ClientConfig['regions']['mode'];
  /** Multiplicateur de toutes les lignes en mode `department` ; 1 sinon. */
  coefficient: number;
  /** Taux horaire HT du département en mode `hourly-rate` ; null = taux de la grille. */
  hourlyRate: number | null;
  /** Vrai si le département n'a pas d'entrée dans `regions.coefficients`. */
  usesDefault: boolean;
}

export function resolveRegion(regions: ClientConfig['regions'], postcode: unknown): RegionResolution {
  const department = departmentFromPostcode(postcode);
  const validPostcode = department !== null && typeof postcode === 'string' ? postcode : null;
  const configured =
    department !== null && Object.prototype.hasOwnProperty.call(regions.coefficients, department)
      ? regions.coefficients[department]
      : undefined;
  const value = typeof configured === 'number' && Number.isFinite(configured) && configured > 0 ? configured : undefined;
  const inServiceArea =
    department === null ? null : regions.serviceArea.length === 0 || regions.serviceArea.includes(department);

  return {
    postcode: validPostcode,
    department,
    inServiceArea,
    mode: regions.mode,
    coefficient: regions.mode === 'department' ? (value ?? 1) : 1,
    hourlyRate: regions.mode === 'hourly-rate' ? (value ?? null) : null,
    usesDefault: value === undefined,
  };
}
