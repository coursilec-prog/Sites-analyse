/**
 * Registre des métiers de ce paquet : fichier généré par `pnpm trades` depuis le manifeste
 * apps/estimator/build/trades.ts, à ne pas modifier à la main. Le build d'un client le remplace
 * par une version réduite à son seul métier.
 */
import type { UiTrade } from './types';
import { trade as pergola } from './pergola';
import { trade as carport } from './carport';
import { trade as veranda } from './veranda';
import { trade as cloture } from './cloture';
import { trade as pac } from './pac';
import { trade as climatisation } from './climatisation';
import { trade as photovoltaique } from './photovoltaique';
import { trade as immobilier } from './immobilier';
import { trade as terrasse } from './terrasse';
import { trade as piscine } from './piscine';
import { trade as menuiseries } from './menuiseries';
import { trade as cuisine } from './cuisine';
import { trade as salleDeBain } from './salle-de-bain';
import { trade as extension } from './extension';
import { trade as toiture } from './toiture';

export const UI_TRADES: Readonly<Record<string, UiTrade>> = { pergola, carport, veranda, cloture, pac, climatisation, photovoltaique, immobilier, terrasse, piscine, menuiseries, cuisine, 'salle-de-bain': salleDeBain, extension, toiture };
