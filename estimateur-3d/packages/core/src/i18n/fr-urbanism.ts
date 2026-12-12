/**
 * Chaînes françaises des démarches d'urbanisme (urbanism.ts, métiers extérieurs qui s'en servent).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea } from './format';
import { withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

export const frUrbanism = withTypography({
  suffix: 'à confirmer auprès de votre mairie (PLU)',
  badges: {
    'aucune-formalite': 'Aucune formalité',
    dp: 'Déclaration préalable (DP)',
    pc: 'Permis de construire (PC)',
    architecte: 'Permis de construire avec architecte',
  },
  title: (badgeLabel: string) => t(`${badgeLabel}, à confirmer auprès de votre mairie (PLU)`),
  none: (surface: number) =>
    t(`Avec ${formatArea(surface)} d'emprise au sol (5 m² au plus), aucune formalité n'est en principe exigée.`),
  noneProtected: t('En secteur protégé, une déclaration préalable reste exigée.'),
  dpSmall: (surface: number) =>
    t(`Avec ${formatArea(surface)} d'emprise au sol (entre 5 et 20 m²), une déclaration préalable est en principe exigée.`),
  dpProtected: (surface: number) =>
    t(`En secteur protégé, une déclaration préalable est exigée jusqu'à 20 m² (${formatArea(surface)} ici).`),
  dpZoneU: (surface: number) =>
    t(`Avec ${formatArea(surface)} (entre 20 et 40 m²), une déclaration préalable suffit en principe pour une extension en zone urbaine d'un PLU.`),
  pcMid: (surface: number) =>
    t(`Avec ${formatArea(surface)} (entre 20 et 40 m²), un permis de construire est en principe exigé hors extension en zone urbaine d'un PLU.`),
  pcMidUnknownZone: t(
    "Une déclaration préalable peut suffire si votre terrain est en zone urbaine d'un PLU et que l'ouvrage est accolé à la maison.",
  ),
  pcMidTotal: (total: number) =>
    t(`La surface totale après travaux (${formatArea(total)}) dépasse 150 m² : un permis de construire est en principe exigé.`),
  pcLarge: (surface: number) =>
    t(`Avec ${formatArea(surface)} (plus de 40 m²), un permis de construire est en principe exigé.`),
  architect: (total: number) =>
    t(`La surface totale après travaux (${formatArea(total)}) dépasse 150 m² : le recours à un architecte est en principe obligatoire.`),
  setback: t('Implantation en limite de propriété ou à 3 m minimum, sauf règle différente du PLU.'),
  closing: t('Ces seuils sont indicatifs : à confirmer auprès de votre mairie (PLU).'),
  existingBuilding: t(
    "Remplacement ou rénovation d'une véranda existante : une déclaration préalable peut être exigée si l'aspect extérieur change, à confirmer auprès de votre mairie (PLU).",
  ),
});
