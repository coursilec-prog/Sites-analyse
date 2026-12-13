/**
 * Registre des métiers de ce paquet : fichier généré par `pnpm trades` depuis le manifeste
 * apps/estimator/build/trades.ts, à ne pas modifier à la main. Le build d'un client le remplace
 * par une version réduite à son seul métier.
 */
import type { PresetKit } from './types';
import { preset as pergola } from './pergola';
import { preset as carport } from './carport';
import { preset as veranda } from './veranda';
import { preset as cloture } from './cloture';
import { preset as houseEnergy } from './house-energy';
import { preset as floorplan } from './floorplan';
import { preset as roof } from './roof';
import { preset as immobilier } from './immobilier';
import { preset as terrasse } from './terrasse';
import { preset as piscine } from './piscine';
import { preset as joinery } from './joinery';
import { preset as kitchen } from './kitchen';
import { preset as bathroom } from './bathroom';
import { preset as extension } from './extension';
import { preset as toiture } from './toiture';

export const PRESETS: Readonly<Record<string, PresetKit>> = { pergola, carport, veranda, cloture, 'house-energy': houseEnergy, floorplan, roof, immobilier, terrasse, piscine, joinery, kitchen, bathroom, extension, toiture };
