/**
 * Seuils d'urbanisme indicatifs (pergola, carport, abri, véranda).
 * Source : fiche service-public F36773 via justice.fr, mise à jour du 11/04/2025.
 * Le résultat est toujours « à confirmer auprès de votre mairie (PLU) ».
 */
import type { Notice, UrbanismBadge } from './estimate';
import { fr } from './i18n/fr';
import type { Source } from './schema';

export const URBANISM_SOURCE: Source = {
  label: 'Service-public, fiche F36773 (via justice.fr), mise à jour du 11/04/2025',
  url: 'https://www.justice.fr/fiche/autorisation-urbanisme-deposer-installer-pergola-carport-abri-bois',
  date: '2025-04-11',
};

/** Seuils en m². */
export const URBANISM_THRESHOLDS = {
  noFormalityMax: 5,
  declarationMax: 20,
  zoneUDeclarationMax: 40,
  /** Surface totale au-delà de laquelle une extension de 20 à 40 m² repasse en PC, et l'architecte devient obligatoire. */
  architectTotalFloorArea: 150,
} as const;

export type UrbanismFormality = 'none' | 'dp' | 'pc';

export interface UrbanismInput {
  /** Emprise au sol ou surface de plancher créée, en m². */
  footprint: number;
  /** Terrain en zone urbaine d'un PLU : true, false, ou null / absent si inconnu (cas le plus strict retenu). */
  zoneU?: boolean | null;
  /** Ouvrage accolé à la maison (extension). Seule une extension profite du seuil de 40 m² en zone U. Défaut : false. */
  attached?: boolean;
  /** Secteur protégé (abords de monument historique, site classé…) : DP dès le premier m². */
  protectedSector?: boolean;
  /** Surface de plancher totale après travaux (véranda, extension). Absent si l'ouvrage ne crée pas de surface. */
  totalFloorAreaAfter?: number | null;
}

export interface UrbanismResult {
  formality: UrbanismFormality;
  architectRequired: boolean;
  badge: UrbanismBadge;
  /** Libellé du badge, toujours suivi de « à confirmer auprès de votre mairie (PLU) ». */
  title: string;
  /** Explication complète, affichable telle quelle. */
  text: string;
  source: Source;
}

export function assessUrbanism(input: UrbanismInput): UrbanismResult {
  const { footprint } = input;
  const zoneU = input.zoneU ?? null;
  const attached = input.attached ?? false;
  const total = input.totalFloorAreaAfter ?? null;
  const limits = URBANISM_THRESHOLDS;
  const overTotal = total !== null && total > limits.architectTotalFloorArea;
  const sentences: string[] = [];
  let formality: UrbanismFormality;

  if (footprint <= limits.noFormalityMax) {
    if (input.protectedSector) {
      formality = 'dp';
      sentences.push(fr.urbanism.dpProtected(footprint));
    } else {
      formality = 'none';
      sentences.push(fr.urbanism.none(footprint), fr.urbanism.noneProtected);
    }
  } else if (footprint <= limits.declarationMax) {
    formality = 'dp';
    sentences.push(fr.urbanism.dpSmall(footprint));
  } else if (footprint <= limits.zoneUDeclarationMax) {
    if (zoneU === true && attached && !overTotal) {
      formality = 'dp';
      sentences.push(fr.urbanism.dpZoneU(footprint));
    } else {
      formality = 'pc';
      if (zoneU === true && attached && overTotal && total !== null) sentences.push(fr.urbanism.pcMidTotal(total));
      else sentences.push(fr.urbanism.pcMid(footprint));
      if (zoneU === null && attached && !overTotal) sentences.push(fr.urbanism.pcMidUnknownZone);
    }
  } else {
    formality = 'pc';
    sentences.push(fr.urbanism.pcLarge(footprint));
  }

  const architectRequired = formality === 'pc' && overTotal;
  if (architectRequired && total !== null) sentences.push(fr.urbanism.architect(total));
  sentences.push(fr.urbanism.setback, fr.urbanism.closing);

  const badge: UrbanismBadge = architectRequired
    ? 'architecte'
    : formality === 'none'
      ? 'aucune-formalite'
      : formality;

  return {
    formality,
    architectRequired,
    badge,
    title: fr.urbanism.title(fr.urbanism.badges[badge]),
    text: sentences.join(' '),
    source: URBANISM_SOURCE,
  };
}

/** Notice d'urbanisme prête à être rangée dans `Estimate.notices`. */
export function urbanismNotice(result: UrbanismResult): Notice {
  return {
    kind: 'urbanism',
    code: `urbanism-${result.badge}`,
    severity: result.formality === 'none' ? 'info' : 'warning',
    title: result.title,
    text: result.text,
    badge: result.badge,
    source: result.source,
  };
}
