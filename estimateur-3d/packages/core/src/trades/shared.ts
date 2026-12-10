/** Briques communes aux métiers de la famille Extérieur. */
import type { LeadTime } from '../estimate';
import { fr } from '../i18n/fr';
import { roundCents } from '../money';
import type { DraftLine, TradeContext } from './types';

/** (J) Une journée de pose = une équipe de 2 poseurs × 7 h, facturée au taux horaire. */
export const CREW_HOURS_PER_DAY = 14;

export const GAMME_TIERS = ['essentiel', 'confort', 'premium'] as const;
export type Gamme = (typeof GAMME_TIERS)[number];

/** Offres A/B/C portées par le champ `gamme`. */
export const GAMME_OFFERS = {
  field: 'gamme',
  tiers: GAMME_TIERS.map((tier) => ({ tier, optionId: tier })),
} as const;

/** Surface d'un rectangle, arrondie au centième de m². */
export function rectangleArea(width: number, depth: number): number {
  return roundCents(width * depth);
}

/**
 * Lecture du champ facultatif `zoneUrbaine` (J : absent du brief, ajouté pour trancher le seuil 20–40 m²).
 * « oui » → true, « non » → false, sinon null : le cas le plus strict est alors retenu.
 */
export function readZoneU(ctx: TradeContext): boolean | null {
  const value = ctx.input['zoneUrbaine'];
  if (value === 'oui') return true;
  if (value === 'non') return false;
  return null;
}

/** Lignes de pose : jours d'équipe au taux horaire, plus un forfait s'il est renseigné dans la grille. */
export function laborLines(
  ctx: TradeContext,
  params: { days: number; vatRuleId: string; hourlyKey: string; flatFeeKey?: string; factor?: number; extraKeys?: string[] },
): DraftLine[] {
  const factor = params.factor ?? 1;
  const extraKeys = params.extraKeys ?? [];
  const hours = params.days * CREW_HOURS_PER_DAY;
  const lines: DraftLine[] = [
    {
      id: 'pose',
      label: fr.lines.labor,
      category: 'labor',
      quantity: hours,
      unit: fr.units.hour,
      unitPriceHT: ctx.hourlyRate(params.hourlyKey) * factor,
      gridKeys: [params.hourlyKey, ...extraKeys],
      vatRuleId: params.vatRuleId,
      detail: fr.lines.laborDetail(params.days, hours),
    },
  ];
  if (params.flatFeeKey) {
    const flatFee = ctx.grid.price(params.flatFeeKey);
    if (flatFee > 0) {
      lines.push({
        id: 'pose-forfait',
        label: fr.lines.laborFlatFee,
        category: 'labor',
        quantity: 1,
        unit: fr.units.flatFee,
        unitPriceHT: flatFee * factor,
        gridKeys: [params.flatFeeKey, ...extraKeys],
        vatRuleId: params.vatRuleId,
      });
    }
  }
  return lines;
}

export function leadTime(
  productionWeeks: [number, number] | null,
  installDays: [number, number] | null,
  text: string,
): LeadTime {
  return { productionWeeks, installDays, text };
}
