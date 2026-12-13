/**
 * Chaînes françaises du métier piscine et spa.
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatLength, formatNumber } from './format';
import { withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

export const frPiscine = withTypography({
  basin: (type: string, shape: string) => {
    const nouns: Record<string, string> = {
      coque: 'Piscine coque',
      beton: 'Piscine en béton',
      blocs: 'Piscine en kit de blocs',
      mini: 'Mini-piscine',
    };
    return t(`${nouns[type] ?? 'Piscine'}, ${shape.toLowerCase()}, fournie et posée`);
  },
  basinDetail: (length: number, width: number, surface: number) =>
    t(`${formatLength(length)} × ${formatLength(width)}, soit ${formatArea(surface)} de bassin`),
  miniTooLarge: (surface: number) =>
    t(`Une mini-piscine fait moins de 10 m² : avec ${formatArea(surface)}, l'estimation reprend les prix d'une mini-piscine agrandie à cette taille. Réduisez les dimensions pour rester sous 10 m².`),
  finish: (label: string) => t(`Revêtement : ${label.toLowerCase()}`),
  tiledDetail: (area: number) => t(`fond et parois : ${formatArea(area)}`),
  earthworks: (terrain: string) => t(`Terrassement, ${terrain.toLowerCase()}`),
  earthworksDetail: (volume: number) => t(`bassin de ${formatNumber(volume, 1)}\u00a0m³ environ`),
  soilStudy: 'Étude de sol (mission G1)',
  filtration: 'Filtration',
  plantRoom: 'Local technique',
  safety: (label: string) => t(`Sécurité : ${label.charAt(0).toLowerCase()}${label.slice(1)}`),
  deck: (label: string) => t(`Plage en ${label.toLowerCase()}`),
  spa: (type: string, places: number) =>
    t(`${type === 'encastrable' ? 'Spa encastrable' : 'Spa rigide'}, ${formatNumber(places, 0)}\u00a0places, fourni`),
  spaInstall: 'Livraison et mise en place du spa',
  toDefine: 'Rénovation de la piscine',
  urbanismSmall: (surface: number) =>
    t(`Avec ${formatArea(surface)} de bassin (10 m² au plus), une piscine ne demande en principe aucune formalité. En secteur protégé, une déclaration préalable peut être exigée.`),
  urbanismDp: (surface: number) =>
    t(`Avec ${formatArea(surface)} de bassin (entre 10 et 100 m²), une piscine non couverte, ou couverte d'un abri de 1,80 m de haut au plus, demande en principe une déclaration préalable.`),
  urbanismHighEnclosure: t(
    "Un abri plus haut que 1,80 m relève d'une autorisation plus lourde, qui peut aller jusqu'au permis de construire.",
  ),
  urbanismClosing: t('Ces règles sont indicatives : à confirmer auprès de votre mairie (PLU).'),
  urbanismRenovation: t(
    "Rénovation d'une piscine existante : en principe aucune formalité si l'emprise et l'aspect extérieur ne changent pas. L'ajout d'un abri peut demander une déclaration préalable : à confirmer auprès de votre mairie (PLU).",
  ),
  urbanismSpa: t(
    "Un spa de moins de 10 m², posé ou encastrable, ne demande en principe aucune formalité. En secteur protégé, renseignez-vous auprès de votre mairie (PLU).",
  ),
  // L'obligation elle-même est la mention de @e3d/legal (POOL_SAFETY_MENTION), affichée une fois : ce rappel la complète.
  safetyReminder: t(
    "Sécurité du bassin : sans dispositif normalisé (barrière, alarme, couverture ou abri), le propriétaire s'expose à une amende pouvant atteindre 45 000 €. Le constructeur ou l'installateur remet une note technique sur le dispositif retenu.",
  ),
  schedule: (declaration: boolean) =>
    t(
      `Calendrier type : ${declaration ? 'déclaration préalable en mairie, puis ' : ''}terrassement, pose du bassin et des équipements, raccordements, mise en eau. Les dates se fixent avec l'entreprise, selon son planning.`,
    ),
  annualRange: (low: string, high: string) => t(`${low} à ${high} par an`),
  annualCostSmall: (range: string) =>
    t(`Coût de fonctionnement estimé : ${range} pour un bassin de moins de 25 m² (repère de marché, non compris dans l'estimation).`),
  annualCostMedium: (range: string) =>
    t(`Coût de fonctionnement estimé : ${range} pour un bassin de 25 à 50 m² (repère de marché, non compris dans l'estimation).`),
  annualCostLarge: (range: string) =>
    t(`Coût de fonctionnement estimé : ${range} pour un bassin de 25 à 50 m², davantage au-delà (repère de marché, non compris dans l'estimation).`),
  scoreSchedule: (schedule: string) =>
    t(`Baignade souhaitée ${schedule === 'cet-ete' ? "dès l'été prochain" : 'plus tard'}`),
  cubicMeter: 'm³',
  /** Étiquettes posées sur la vue 3D : courtes, pour tenir sur une ligne d'un téléphone sans cacher la plage. */
  derived: {
    surface: 'Bassin',
    volume: 'Volume',
    deck: 'Plage',
  },
});
