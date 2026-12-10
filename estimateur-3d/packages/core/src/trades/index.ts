/**
 * Registre des modules de prix. Ouvert : chaque métier s'y ajoute avec `registerTrade`
 * (ou en complétant la liste ci-dessous quand son module vit dans ce paquet).
 */
import type { TradeId } from '../schema';
import { pergolaModule } from './pergola';
import type { TradeModule } from './types';

const registry = new Map<TradeId, TradeModule>();

/** Enregistre (ou remplace) le module de prix d'un métier. */
export function registerTrade(module: TradeModule): void {
  registry.set(module.id, module);
}

export function getTradeModule(id: TradeId): TradeModule | undefined {
  return registry.get(id);
}

export function listTradeModules(): TradeModule[] {
  return [...registry.values()];
}

for (const module of [pergolaModule]) registerTrade(module);

export { pergolaModule };
export * from './types';
