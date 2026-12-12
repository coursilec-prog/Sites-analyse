/**
 * Chaînes françaises du métier terrasse et aménagement extérieur.
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatLength } from './format';
import { withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

export const frTerrasse = withTypography({
  covering: (material: string, gamme: string) => t(`Terrasse en ${material.toLowerCase()}, fournie et posée (gamme ${gamme})`),
  lShapeDetail: (length: number, width: number, area: number) =>
    t(`forme en L : 75 % du rectangle de ${formatLength(length)} × ${formatLength(width)}, soit ${formatArea(area)}`),
  removal: "Dépose de l'ancienne terrasse",
  earthworks: 'Terrassement et préparation du sol',
  drainage: 'Drainage sous la terrasse',
  structurePlots: 'Structure sur plots',
  structureSlab: 'Dalle béton à créer',
  structureRaised: 'Ossature de terrasse surélevée',
  railing: 'Garde-corps',
  steps: 'Marches',
  lights: "Points d'éclairage",
  planter: 'Jardinière intégrée',
  lawn: (label: string) => t(`Gazon ${label.toLowerCase()}`),
  lawnPreparation: 'Préparation du sol avant gazon',
  irrigation: 'Arrosage automatique',
  pathSupply: (label: string) => t(`Allée en ${label.toLowerCase()}, fourniture`),
  pathInstalled: (label: string) => t(`Allée en ${label.toLowerCase()}, fournie et posée`),
  pathLabor: "Pose de l'allée",
  toDefine: "Projet d'aménagement extérieur",
  urbanismGroundLevel: t(
    "Une terrasse de plain-pied (60 cm au plus au-dessus du sol) ne demande en principe aucune formalité. En secteur protégé (abords d'un monument historique, site classé), une déclaration préalable peut être exigée. Ces règles sont indicatives : à confirmer auprès de votre mairie (PLU).",
  ),
  fenceElsewhere: t(
    "La clôture et le portail ne sont pas compris dans cette estimation : l'entreprise les chiffre à part, avec leurs propres options.",
  ),
  maintenance: (material: string) => {
    const advice: Record<string, string> = {
      'pin-traite': "Entretien du pin traité : un nettoyage chaque année et un saturateur tous les un à deux ans prolongent la vie des lames.",
      exotique: "Entretien du bois exotique : un nettoyage chaque année ; sans saturateur, le bois grisera naturellement.",
      composite: "Entretien du composite : un nettoyage à l'eau savonneuse suffit, sans ponçage ni saturateur.",
      'gres-cerame': 'Entretien du grès cérame : un nettoyage courant suffit ; surveillez l\'état des joints.',
      pierre: 'Entretien de la pierre naturelle : un traitement hydrofuge et anti-taches, à renouveler selon l\'exposition.',
      'beton-desactive': 'Entretien du béton désactivé : un nettoyage régulier et un hydrofuge de temps en temps limitent les mousses.',
    };
    return t(advice[material] ?? "L'entreprise vous indiquera l'entretien adapté au revêtement choisi.");
  },
  derived: {
    surface: 'Surface de la terrasse',
    lawn: 'Surface de gazon',
    path: "Surface de l'allée",
  },
});
