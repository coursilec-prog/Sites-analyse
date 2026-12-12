/**
 * Chaînes françaises du métier cuisine sur mesure.
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatLength, formatNumber, formatPercent } from './format';
import { plural, withTypography } from './helpers';

const cm = (value: number): string => formatNumber(value, 0);

/** Accord des façades et du plan selon l'option ; une option inconnue garde son libellé. */
const FRONTS: Record<string, string> = {
  melamine: 'Façades mélaminées :',
  stratifie: 'Façades stratifiées :',
  laque: 'Façades laquées :',
  'bois-massif': 'Façades en bois massif :',
};
const WORKTOPS: Record<string, string> = {
  stratifie: 'stratifié',
  bois: 'en bois massif',
  quartz: 'en quartz',
  granit: 'en granit',
  ceramique: 'en céramique',
};

export const frCuisine = withTypography({
  units: { cabinet: 'caisson', circuit: 'circuit' },
  base: (count: number, length: number) => `Meubles bas : ${plural(count, 'caisson', 'caissons')} sur ${formatLength(length)}`,
  wall: (count: number, length: number) => `Meubles hauts : ${plural(count, 'caisson', 'caissons')} sur ${formatLength(length)}`,
  columns: (count: number) => `${plural(count, 'colonne', 'colonnes')} de rangement ou d’encastrement`,
  cabinetDetail: (widths: number[]) => `largeurs ${widths.map((w) => cm(w)).join(', ')} cm`,
  fronts: (id: string, label: string) => `${FRONTS[id] ?? `Façades : ${label.toLowerCase()},`} plus-value sur les meubles`,
  frontsDetail: (pct: number) => `${formatPercent(pct)} du prix des meubles`,
  worktop: (id: string, label: string, length: number) => `Plan de travail ${WORKTOPS[id] ?? label.toLowerCase()}, ${formatLength(length)}, posé`,
  splashback: (length: number) => `Crédence, ${formatLength(length)}`,
  island: 'Îlot central',
  islandSink: 'Raccordement de l’évier de l’îlot (arrivée et évacuation)',
  islandHob: 'Circuit électrique de la plaque de l’îlot',
  appliances: (label: string) => `Électroménager, ${label.toLowerCase()}`,
  install: 'Pose et montage de la cuisine',
  installDetail: (pct: number) => `${formatPercent(pct)} des meubles, de la crédence et de l’îlot`,
  removal: 'Dépose et évacuation de l’ancienne cuisine',
  plumbing: 'Raccordement de l’évier en place',
  electricity: (count: number) => `Circuits électriques spécialisés (${plural(count, 'circuit', 'circuits')} : plaque, four, lave-vaisselle)`,
  floor: 'Revêtement de sol de la cuisine',
  derivedBase: 'Linéaire de meubles bas',
  derivedWall: 'Linéaire de meubles hauts',
  derivedWorktop: 'Linéaire de plan de travail',
  derivedCabinets: 'Caissons',
  leadTime: 'Délai indicatif : 2 à 7 jours de pose selon la cuisine, après la fabrication ou la livraison des meubles.',
  notices: {
    layout: 'Les caissons sont répartis automatiquement en largeurs standard (30 à 120 cm) : le plan définitif est dessiné avec vous en showroom.',
    selfInstall: 'Taux de 10 % seulement si l’entreprise fournit et pose toute la cuisine : une partie posée par vous-même reste à 20 %.',
    columnsCapped: (count: number) => `${count > 1 ? 'Seules' : 'Seule'} ${plural(count, 'colonne tient', 'colonnes tiennent')} sur les murs indiqués : la cuisine est chiffrée avec ce nombre.`,
  },
});
