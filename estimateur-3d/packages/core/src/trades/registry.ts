/**
 * Registre des métiers de ce paquet : fichier généré par `pnpm trades` depuis le manifeste
 * apps/estimator/build/trades.ts, à ne pas modifier à la main. Le build d'un client le remplace
 * par une version réduite à son seul métier.
 */
import type { TradeModule } from './types';
import { pergolaModule } from './pergola';
import { carportModule } from './carport';
import { verandaModule } from './veranda';
import { clotureModule } from './cloture';
import { pacModule } from './pac';
import { climatisationModule } from './climatisation';
import { photovoltaiqueModule } from './photovoltaique';
import { immobilierModule } from './immobilier';
import { terrasseModule } from './terrasse';
import { piscineModule } from './piscine';
import { menuiseriesModule } from './menuiseries';
import { cuisineModule } from './cuisine';
import { salleDeBainModule } from './salle-de-bain';
import { extensionModule } from './extension';
import { toitureModule } from './toiture';

export * from './pergola';
export * from './carport';
export * from './veranda';
export * from './cloture';
export * from './pac';
export * from './climatisation';
export * from './photovoltaique';
export * from './immobilier';
export * from './terrasse';
export * from './piscine';
export * from './menuiseries';
export * from './cuisine';
export * from './salle-de-bain';
export * from './extension';
export * from './toiture';

export const TRADE_MODULES: readonly TradeModule[] = [pergolaModule, carportModule, verandaModule, clotureModule, pacModule, climatisationModule, photovoltaiqueModule, immobilierModule, terrasseModule, piscineModule, menuiseriesModule, cuisineModule, salleDeBainModule, extensionModule, toitureModule];
