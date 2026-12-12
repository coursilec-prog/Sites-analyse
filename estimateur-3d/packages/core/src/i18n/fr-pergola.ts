/**
 * Chaînes françaises du métier pergola.
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatLength } from './format';
import { plural, withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

export const frPergola = withTypography({
  structure: (type: string, gamme: string) => t(`Pergola (${type}, gamme ${gamme})`),
  closure: (sides: number, label: string) => t(`Fermeture de ${plural(sides, 'côté', 'côtés')} : ${label}`),
  closureDetail: (lengths: number[], height: number, area: number) =>
    t(`${lengths.map((l) => formatLength(l)).join(' + ')} de long × ${formatLength(height)} de haut, soit ${formatArea(area)}`),
  enclosedWarning: t(
    "Les trois côtés ouverts sont fermés par du vitrage : l'espace devient clos et la TVA retenue passe à 20 %.",
  ),
  leadTimeKit: t('Délai indicatif : 2 à 4 semaines pour un modèle en kit, puis 1 à 3 jours de pose.'),
  leadTimeCustom: t('Délai indicatif : 6 à 10 semaines pour une fabrication sur mesure, puis 1 à 3 jours de pose.'),
});
