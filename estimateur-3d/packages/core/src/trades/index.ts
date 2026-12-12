/**
 * Registre des modules de prix. Ouvert : chaque métier s'y ajoute avec `registerTrade`
 * (ou par le manifeste des métiers quand son module vit dans ce paquet, voir ./registry.ts).
 */
import type { TradeId } from '../schema';
import { TRADE_MODULES } from './registry';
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

// Les métiers du manifeste (apps/estimator/build/trades.ts) ; le build d'un client n'en garde qu'un.
for (const module of TRADE_MODULES) registerTrade(module);

export * from './shared';
export * from './registry';
export * from './types';
