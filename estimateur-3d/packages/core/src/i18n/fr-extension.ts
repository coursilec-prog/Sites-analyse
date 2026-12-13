/**
 * Chaînes françaises du métier extension (extension, surélévation, maison à ossature bois).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatEuro, formatPercent } from './format';
import { withTypography } from './helpers';

const lower = (label: string): string => label.charAt(0).toLowerCase() + label.slice(1);

const EXTENSION_NOUNS: Record<string, string> = {
  'plain-pied': 'Extension de plain-pied',
  surelevation: 'Surélévation',
  'piece-vitree': 'Pièce vitrée',
};

export const frExtension = withTypography({
  shell: (type: string, technique: string) =>
    `${EXTENSION_NOUNS[type] ?? 'Extension'} : gros œuvre et clos-couvert (${lower(technique)})`,
  finishing: (finish: string) => `Second œuvre et finitions (${lower(finish)})`,
  undecidedTechnique: 'Technique à définir',
  garage: (technique: string) => `Garage accolé, construit clé en main (${lower(technique)})`,
  coefficient: (label: string, pct: number) => `${label} : ${pct >= 0 ? '+' : ''}${formatPercent(pct)}`,
  coefficientsDetail: (parts: string[]) => `Prix au m² ajusté : ${parts.join(', ')}`,
  typeCoefficient: (label: string) => label,
  usageCoefficient: (label: string) => `Usage ${lower(label)}`,
  roofCoefficient: (label: string) => `Toiture ${lower(label)}`,
  wideBays: 'Baies vitrées grande largeur',
  bays: 'Baies vitrées',
  loadBearingWall: 'Ouverture dans le mur porteur (linteau, étaiement, étude)',
  specialFoundations: 'Fondations spéciales (terrain en pente ou argileux)',
  roofJunction: 'Jonction avec la toiture existante et traitement préventif',
  plumbing: (usage: string) => `Réseaux de plomberie de la pièce d'eau (${lower(usage)})`,
  architect: "Honoraires d'architecte (mission complète)",
  architectDetail: (pct: number, base: number) => `${formatPercent(pct)} du montant HT des travaux chiffrés (${formatEuro(base)})`,
  thermalStudy: 'Étude thermique RE2020',
  house: (formula: string) => `Maison à ossature bois, formule ${lower(formula)}`,
  connections: 'Raccordements aux réseaux (eau, électricité, assainissement)',
  soilStudy: 'Étude de sol G2',
  derived: {
    createdSurface: 'Surface créée',
    // Libellés courts : ils s'affichent en pastilles sur la vue 3D, trois sur une largeur de mobile.
    totalSurface: 'Surface totale',
    increase: 'Hausse de surface',
    houseSurface: 'Surface de la maison',
  },
  notices: {
    vatIncrease: (surface: number, increase: number) =>
      `Avec ${formatArea(surface)} créés, la surface de plancher augmente de ${formatPercent(increase)} : au-delà de 10 %, les travaux relèvent de la TVA à 20 %, comme une construction neuve.`,
    vatSmall: (surface: number, increase: number) =>
      `Avec ${formatArea(surface)} créés, la surface de plancher augmente de ${formatPercent(increase)} : jusqu'à 10 %, la TVA à 10 % s'applique si le logement est achevé depuis plus de 2 ans.`,
    vatGarage: 'Un garage accolé crée une construction nouvelle : TVA à 20 %.',
    vatHouse: 'Construction neuve : TVA à 20 %.',
    re2020Means: (surface: number) =>
      `Avec ${formatArea(surface)} créés (moins de 50 m²), la réglementation thermique impose en principe des exigences de moyens : performances minimales des isolants, des fenêtres et des équipements, sans étude RE2020 complète.`,
    re2020Light: (surface: number) =>
      `Avec ${formatArea(surface)} créés (de 50 à 80 m²), la RE2020 s'applique en principe avec des exigences allégées : une étude thermique est comptée.`,
    re2020Full: (surface: number) =>
      `Avec ${formatArea(surface)} créés (plus de 80 m²), la RE2020 s'applique en principe en entier : une étude thermique est comptée.`,
    re2020House: 'Construction neuve : la RE2020 s’applique en principe en entier, étude thermique comprise.',
    re2020Garage: 'Un garage non chauffé échappe en principe aux exigences thermiques.',
    raising:
      "Une surélévation suppose de vérifier que la structure et les fondations de la maison portent un étage de plus, et de prévoir l'escalier : l'entreprise le chiffre après une étude de structure.",
    soilUnknown:
      "Nature du sol inconnue : une étude de sol peut révéler le besoin de fondations spéciales, non comprises dans cette estimation.",
    soilStudyIncluded: 'Nature du sol inconnue : l’étude de sol comptée ici dira si des fondations spéciales sont nécessaires.',
    technique:
      "Technique à définir : l'estimation retient un prix moyen ; l'entreprise vous conseillera entre ossature bois et maçonnerie.",
    kit: 'Formule kit : le montage n’est pas compris, il reste à votre charge ou à confier à un artisan.',
    finishing:
      'Prêt à finir : clos-couvert, isolation, cloisons et réseaux en attente ; les finitions restent à votre charge. Le second œuvre est chiffré par l’entreprise.',
    architectOptional: "Architecte choisi sur option : ses honoraires sont comptés même si la surface totale reste sous 150 m².",
    visit: "Prochaine étape : une visite technique pour vérifier la structure, le terrain, les raccordements et l'accès au chantier.",
  },
  insurance: {
    label: 'Assurance dommages-ouvrage estimée',
    rate: (low: number, high: number) => `Environ ${formatPercent(low)} à ${formatPercent(high)} du coût TTC de la construction (repère abctravaux).`,
    base: (cost: number) => `Calcul sur ${formatEuro(cost)} TTC de travaux chiffrés, avant arrondi de la fourchette.`,
    mandatory: 'Obligatoire pour le maître d’ouvrage, à souscrire avant l’ouverture du chantier ; prime à demander à un assureur.',
    notInTotal: 'Montant hors du total des travaux.',
  },
  leadTime: {
    dp: 'Instruction de la déclaration préalable : environ 1 mois.',
    pc: 'Instruction du permis de construire : environ 2 mois.',
    none: 'Aucune formalité d’urbanisme en principe.',
    wood: 'Chantier : 2 à 5 semaines en ossature bois préfabriquée.',
    masonry: 'Chantier : 2 à 4 mois en maçonnerie traditionnelle.',
    unknown: 'Chantier : 2 à 5 semaines en ossature bois préfabriquée, 2 à 4 mois en maçonnerie traditionnelle.',
    house: 'La durée du chantier dépend de la formule : l’entreprise la précise après la visite technique.',
  },
});
