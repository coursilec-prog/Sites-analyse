/**
 * Chaînes françaises du métier véranda.
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatPercent } from './format';
import { plural, withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

function formatSignedPercent(fraction: number): string {
  return `${fraction > 0 ? '+' : ''}${formatPercent(fraction)}`;
}

export const frVeranda = withTypography({
  structure: (material: string, gamme: string) => t(`Véranda (structure ${material}, gamme ${gamme})`),
  structureDetail: (parts: string[]) => parts.join(t(' ; ')),
  roofCoefficient: (label: string, pct: number) => t(`toit ${label} : ${formatSignedPercent(pct)}`),
  glazingCoefficient: (label: string, pct: number) => t(`vitrage ${label} : ${formatSignedPercent(pct)}`),
  openings: (count: number, label: string) => t(`Ouvrants : ${plural(count, 'vantail', 'vantaux')} (${label})`),
  blinds: (count: number) => t(`Stores intérieurs manuels : ${plural(count, 'ouverture', 'ouvertures')}`),
  shutters: (count: number) => t(`Volets : ${plural(count, 'vantail', 'vantaux')}`),
  slab: 'Dalle isolée à créer',
  removal: "Dépose de l'ancienne véranda",
  roofRenovation: (label: string) => t(`Rénovation du toit (${label}), fourniture et pose`),
  leadTime: t("Délai indicatif : pose en 3 à 6 jours, après le délai d'instruction de votre dossier d'urbanisme."),
  vatSmallExtension: (surface: number, increasePct: number) =>
    t(`Surface créée de ${formatArea(surface)} (9 m² au plus) et augmentation de ${formatPercent(increasePct)} (10 % au plus) : taux réduit possible.`),
  vatLargeExtension: (surface: number, increasePct: number) =>
    t(`Surface créée de ${formatArea(surface)}, soit ${formatPercent(increasePct)} de surface en plus : au-delà de 9 m² ou de 10 %, la TVA est de 20 %.`),
});
