/**
 * Chaînes françaises du métier clôture et portail.
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatLength } from './format';
import { withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

export const frCloture = withTypography({
  gateSupply: (style: string, opening: string, material: string, gamme: string) =>
    t(`Portail ${style.toLowerCase()}, ${opening.toLowerCase()}, ${material.toLowerCase()} (gamme ${gamme})`),
  gateDetail: (width: number) => t(`largeur ${formatLength(width)}, prix de référence pour 3,5 m`),
  gateLabor: 'Pose du portail',
  motorisation: 'Motorisation du portail, posée',
  accessory: (label: string) => t(`Accessoire : ${label}`),
  wicket: 'Portillon',
  pillars: 'Création de deux piliers',
  electricity: 'Alimentation électrique du portail',
  fenceSupply: (label: string) => t(`Clôture : ${label}`),
  fenceDetail: (height: number) => t(`hauteur ${formatLength(height)}`),
  fenceLabor: 'Pose de la clôture',
  foundations: 'Fondations des poteaux',
  urbanismAlert: t(
    'Une DP peut être exigée par le PLU, en secteur protégé ou sur délibération de la commune ; hauteur souvent limitée à 1,60–2,00 m. À confirmer auprès de votre mairie (PLU).',
  ),
  urbanismTitle: t('Déclaration préalable possible, à confirmer auprès de votre mairie (PLU)'),
});
