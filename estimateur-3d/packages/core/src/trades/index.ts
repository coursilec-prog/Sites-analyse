/**
 * Registre des modules de prix. Ouvert : chaque métier s'y ajoute avec `registerTrade`
 * (ou en complétant la liste ci-dessous quand son module vit dans ce paquet).
 */
import type { TradeId } from '../schema';
import { carportModule } from './carport';
import { clotureModule } from './cloture';
import { climatisationModule } from './climatisation';
import { pacModule } from './pac';
import { immobilierModule } from './immobilier';
import { pergolaModule } from './pergola';
import { photovoltaiqueModule } from './photovoltaique';
import { piscineModule } from './piscine';
import { terrasseModule } from './terrasse';
import type { TradeModule } from './types';
import { verandaModule } from './veranda';
import { extensionModule } from './extension';
import { toitureModule } from './toiture';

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

for (const module of [pergolaModule, carportModule, verandaModule, clotureModule]) registerTrade(module);
registerTrade(pacModule);
registerTrade(climatisationModule);
registerTrade(photovoltaiqueModule);
registerTrade(immobilierModule);
registerTrade(terrasseModule);
registerTrade(piscineModule);
registerTrade(extensionModule);
registerTrade(toitureModule);

export * from './shared';
export * from './pergola';
export * from './carport';
export * from './veranda';
export * from './cloture';
export * from './climatisation';
export * from './pac';
export * from './photovoltaique';
export * from './immobilier';
export * from './terrasse';
export * from './piscine';
export * from './extension';
export * from './toiture';
export * from './types';
