/**
 * Registre des métiers de ce paquet : fichier généré par `pnpm trades` depuis le manifeste
 * apps/estimator/build/trades.ts, à ne pas modifier à la main. Le build d'un client le remplace
 * par une version réduite à son seul métier.
 */
import type { ModelKit } from './types';
import { model as pergola } from './pergola';
import { model as carport } from './carport';
import { model as veranda } from './veranda';
import { model as cloture } from './cloture';
import { model as houseEnergy } from './house-energy';
import { model as floorplan } from './floorplan';
import { model as roof } from './roof';
import { model as immobilier } from './immobilier';
import { model as terrasse } from './terrasse';
import { model as piscine } from './piscine';
import { model as joinery } from './joinery';
import { model as kitchen } from './kitchen';
import { model as bathroom } from './bathroom';
import { model as extension } from './extension';
import { model as toiture } from './toiture';

export const MODELS: Readonly<Record<string, ModelKit>> = { pergola, carport, veranda, cloture, 'house-energy': houseEnergy, floorplan, roof, immobilier, terrasse, piscine, joinery, kitchen, bathroom, extension, toiture };
