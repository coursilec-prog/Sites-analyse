/**
 * Zones climatiques d'hiver par département, et température extérieure de base qui en découle
 * pour un dimensionnement de chauffage en ordre de grandeur.
 *
 * Zonage réglementaire : annexe I de l'arrêté du 26 octobre 2010 (RT 2012), reprise à l'annexe I
 * de l'arrêté du 28 décembre 2012, huit sous-zones (H1a à H3) regroupées ici en trois zones.
 * La Corse (2A, 2B) est en H3. Les départements d'outre-mer n'ont pas de zone H1 à H3 dans ce
 * zonage métropolitain : ils sont rendus à part (`outre-mer`) et rien n'est calculé à partir d'une
 * zone pour eux.
 */
import type { Source } from './schema';

export type ClimateZone = 'H1' | 'H2' | 'H3';
export type ClimateSubZone = 'H1a' | 'H1b' | 'H1c' | 'H2a' | 'H2b' | 'H2c' | 'H2d' | 'H3';

export const CLIMATE_ZONE_SOURCE: Source = {
  label:
    "Arrêté du 28 décembre 2012 (RT 2012), annexe I « zones climatiques », version Légifrance en vigueur au 16/08/2026 ; liste par département recoupée avec Hellowatt (mise à jour du 31/10/2025)",
  url: 'https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000026910138/2026-08-16',
  date: '2026-08-16',
};

const SUB_ZONES: Record<ClimateSubZone, readonly string[]> = {
  H1a: ['02', '14', '27', '28', '59', '60', '61', '62', '75', '76', '77', '78', '80', '91', '92', '93', '94', '95'],
  H1b: ['08', '10', '45', '51', '52', '54', '55', '57', '58', '67', '68', '70', '88', '89', '90'],
  H1c: ['01', '03', '05', '15', '19', '21', '23', '25', '38', '39', '42', '43', '63', '69', '71', '73', '74', '87'],
  H2a: ['22', '29', '35', '50', '56'],
  H2b: ['16', '17', '18', '36', '37', '41', '44', '49', '53', '72', '79', '85', '86'],
  H2c: ['07', '09', '12', '24', '31', '32', '33', '40', '46', '47', '64', '65', '81', '82'],
  H2d: ['04', '26', '48', '84'],
  H3: ['06', '11', '13', '2A', '2B', '30', '34', '66', '83'],
};

const SUB_ZONE_OF = new Map<string, ClimateSubZone>(
  (Object.entries(SUB_ZONES) as [ClimateSubZone, readonly string[]][]).flatMap(([zone, departments]) =>
    departments.map((department) => [department, zone] as [string, ClimateSubZone]),
  ),
);

/**
 * Départements et régions d'outre-mer (codes rendus par `departmentFromPostcode`), plus
 * Saint-Pierre-et-Miquelon (975), collectivité que l'arrêté ne classe pas non plus : la méthode
 * de dimensionnement ne couvre que la métropole.
 */
export const OVERSEAS_DEPARTMENTS: readonly string[] = ['971', '972', '973', '974', '975', '976'];

export type ClimateResolution =
  | { kind: 'metropole'; department: string; zone: ClimateZone; subZone: ClimateSubZone }
  | { kind: 'outre-mer'; department: string }
  | { kind: 'unknown'; department: string | null };

export function climateOf(department: string | null): ClimateResolution {
  if (department === null) return { kind: 'unknown', department: null };
  if (OVERSEAS_DEPARTMENTS.includes(department)) return { kind: 'outre-mer', department };
  const subZone = SUB_ZONE_OF.get(department);
  if (!subZone) return { kind: 'unknown', department };
  return { kind: 'metropole', department, zone: subZone.slice(0, 2) as ClimateZone, subZone };
}

/** Tous les départements métropolitains classés (96, Corse comprise). */
export function classifiedDepartments(): string[] {
  return [...SUB_ZONE_OF.keys()];
}

/* ------------------------------------------------------------------------------------------------
 * Température extérieure de base (ordre de grandeur, à remplacer par celle de la commune dans
 * l'étude thermique).
 * ---------------------------------------------------------------------------------------------- */

export type AltitudeClass = 'moins-400' | '400-800' | 'plus-800';

/** Repère par zone : H1 −9 °C, H2 −6 °C, H3 −3 °C. */
export const BASE_TEMPERATURE: Record<ClimateZone, number> = { H1: -9, H2: -6, H3: -3 };

export const BASE_TEMPERATURE_SOURCE: Source = {
  label: 'Hellowatt, dimensionnement d’une pompe à chaleur : températures de base par zone (H1 −9 °C, H2 −6 °C, H3 −3 °C)',
  url: 'https://www.hellowatt.fr/pompe-a-chaleur/installation-pompe-chaleur/dimensionnement',
  date: '2026-12-10',
};

/**
 * (J) Correction d'altitude : classes de la RT 2012 (400 m et 800 m), et gradient de l'atmosphère
 * type (6,5 °C par kilomètre, ISO 2533) appliqué à 400 m d'écart entre deux classes, arrondi à 3 °C.
 */
export const ALTITUDE_CORRECTION: Record<AltitudeClass, number> = { 'moins-400': 0, '400-800': -3, 'plus-800': -6 };

export function baseTemperature(zone: ClimateZone, altitude: AltitudeClass): number {
  return BASE_TEMPERATURE[zone] + ALTITUDE_CORRECTION[altitude];
}
