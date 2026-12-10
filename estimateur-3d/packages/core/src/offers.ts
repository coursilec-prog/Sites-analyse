/**
 * Offres A/B/C : la même demande chiffrée en « Essentiel / Confort / Premium »,
 * en ne faisant varier que le champ de gamme déclaré par le module du métier.
 */
import { computeEstimate } from './engine';
import type { ComputeOptions } from './engine';
import type { Estimate } from './estimate';
import { fr } from './i18n/fr';
import type { ClientConfig, EstimatorInput, TradeTemplate } from './schema';
import { isFieldVisible, normalizeInput, resolveFieldOptions } from './steps';
import { getTradeModule } from './trades/index';
import type { OfferTierId } from './trades/types';

export interface Offer {
  tier: OfferTierId;
  /** « Essentiel », « Confort » ou « Premium ». */
  label: string;
  /** Champ et option qui définissent cette offre (ex. `gamme` = `confort`). */
  fieldId: string;
  optionId: string;
  /** Vrai pour l'offre qui correspond à la saisie actuelle. */
  selected: boolean;
  /** Saisie complète de cette offre : à réinjecter telle quelle si le visiteur la choisit. */
  input: EstimatorInput;
  estimate: Estimate;
}

/**
 * Rend les offres disponibles, de la moins chère à la plus chère dans l'ordre des gammes.
 * Rend [] si le métier n'a pas de gamme, si le champ est masqué pour cette saisie,
 * ou si le client a laissé moins de deux gammes actives.
 */
export function generateOffers(
  template: TradeTemplate,
  client: ClientConfig,
  input: EstimatorInput,
  opts: ComputeOptions = {},
): Offer[] {
  const module = opts.module ?? getTradeModule(template.pricingModule);
  const definition = module?.offers;
  if (!definition) return [];
  const field = template.fields[definition.field];
  if (!field || !isFieldVisible(template, definition.field, input)) return [];
  const enabled = new Set(resolveFieldOptions(field, client).map((option) => option.id));
  const tiers = definition.tiers.filter((tier) => enabled.has(tier.optionId));
  if (tiers.length < 2) return [];

  const current = normalizeInput(template, input)[definition.field];
  return tiers.map((tier) => {
    const offerInput = { ...input, [definition.field]: tier.optionId };
    return {
      tier: tier.tier,
      label: fr.offers[tier.tier],
      fieldId: definition.field,
      optionId: tier.optionId,
      selected: current === tier.optionId,
      input: offerInput,
      estimate: computeEstimate(template, client, offerInput, opts),
    };
  });
}
