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
import { menuiseriesModule } from './menuiseries';
import { cuisineModule } from './cuisine';
import { salleDeBainModule } from './salle-de-bain';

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
registerTrade(menuiseriesModule);
registerTrade(cuisineModule);
registerTrade(salleDeBainModule);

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
export * from './menuiseries';
export * from './cuisine';
export * from './salle-de-bain';
export * from './types';
