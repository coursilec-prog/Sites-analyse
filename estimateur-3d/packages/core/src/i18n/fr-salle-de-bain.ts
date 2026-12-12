/**
 * Chaînes françaises du métier salle de bain et douche senior.
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatDateFr, formatEuro, formatNumber } from './format';
import { withTypography } from './helpers';

export const frSalleDeBain = withTypography({
  renovation: (area: number, gamme: string) => `Rénovation complète de la salle de bain, ${formatArea(area)}, gamme ${gamme.toLowerCase()}`,
  renovationDetail: 'dépose, plomberie, revêtements, équipements et pose',
  creationDetail: 'forfait de rénovation de même surface et gamme : plomberie, revêtements, équipements et pose',
  equipment: (gamme: string) => `Remplacement des équipements, gamme ${gamme.toLowerCase()}`,
  shower: {
    'extra-plat': 'Remplacement de la baignoire par une douche à receveur extra-plat',
    securisee: 'Remplacement de la baignoire par une douche sécurisée (seuil réduit, accessoires de sécurité)',
    italienne: 'Remplacement de la baignoire par une douche italienne de plain-pied sur mesure',
  } as Record<string, string>,
  showerDetail: (gamme: string) => `position gamme ${gamme.toLowerCase()} dans la fourchette`,
  creation: (area: number, gamme: string) => `Aménagement complet d’une nouvelle salle de bain, ${formatArea(area)}, gamme ${gamme.toLowerCase()}`,
  creationNetworks: 'Création des arrivées d’eau et des évacuations',
  creationRoom: 'Cloisons, ventilation et électricité de la nouvelle pièce',
  safety: {
    siege: 'Siège de douche rabattable',
    barres: 'Barres d’appui',
    'porte-pivotante': 'Porte de douche pivotante',
    'mitigeur-thermostatique': 'Mitigeur thermostatique',
    antiderapant: 'Revêtement antidérapant (classement PN18 ou PN24)',
  } as Record<string, string>,
  doubleBasin: 'Double vasque : plus-value',
  wallHungWc: 'WC suspendu : bâti-support et pose',
  drains: 'Déplacement des évacuations',
  floor: 'Chantier en étage : accès et manutention',
  access: 'Accès difficile : manutention supplémentaire',
  leadTime: {
    renovation: 'Durée indicative des travaux : 1 à 3 semaines pour une rénovation complète.',
    equipment: 'Durée indicative des travaux : 2 à 4 jours.',
    'extra-plat': 'Durée indicative des travaux : 1 à 2 jours.',
    securisee: 'Durée indicative des travaux : 2 à 3 jours.',
    italienne: 'Durée indicative des travaux : 3 à 5 jours.',
    creation: 'Durée indicative des travaux : au moins 1 à 3 semaines, selon les réseaux à créer.',
  } as Record<string, string>,
  derivedArea: 'Surface de la pièce',
  notices: {
    flatRate:
      'Les forfaits de rénovation de la source comprennent un revêtement, une douche ou une baignoire et des équipements standard de la gamme choisie : l’entreprise ajuste après sa visite.',
    vatAdapted:
      'Certains équipements conçus pour les personnes âgées ou handicapées peuvent relever du taux de 5,5 % : l’entreprise le confirme selon les produits posés.',
    largeRoom: 'Au-delà de 10 m², le forfait est prolongé à la surface : il sera affiné après la visite.',
    italian: 'Douche de plain-pied : l’entreprise vérifie la pente d’évacuation et l’étanchéité du sol lors de sa visite.',
    inbound:
      'Cette estimation ne déclenche aucun appel : vous êtes rappelé seulement si vous en faites la demande dans le formulaire.',
  },
  aids: {
    title: 'Aide à l’adaptation du logement',
    label: "MaPrimeAdapt'",
    authority: 'Anah',
    rate: (pct: number, ceiling: number) =>
      `${formatNumber(pct)} % de la dépense hors taxes prise en compte, dans la limite de ${formatEuro(ceiling)} HT de travaux.`,
    category: (label: string, persons: number, idf: boolean) =>
      `Catégorie ${label}, pour un foyer de ${formatNumber(persons)} personne${persons > 1 ? 's' : ''} ${idf ? 'en Île-de-France' : 'hors Île-de-France'}.`,
    straddle: (best: string) => `Selon le revenu exact, la catégorie pourrait être ${best} : nous retenons la moins favorable.`,
    needsAge: "Indiquez l'âge de la personne qui occupe le logement pour estimer cette aide.",
    tooYoung: "Réservée aux personnes de 60 ans et plus, ou en situation de handicap reconnue.",
    needsGir:
      "Entre 60 et 69 ans, l'aide demande un classement dans un groupe iso-ressources (GIR), établi lors d'une évaluation de la perte d'autonomie.",
    needsIncome: 'Indiquez la tranche de revenu fiscal du foyer qui occupe le logement pour estimer cette aide.',
    notMainHome: 'Réservée à la résidence principale du propriétaire occupant ou du locataire.',
    higherIncome: 'Réservée aux foyers aux revenus très modestes ou modestes (catégories Bleu et Jaune).',
    noSchedule: "Barème non disponible à la date d'aujourd'hui : aide non calculée.",
    noExpense: "Montant non estimé : il dépend du prix des travaux, que l'entreprise doit établir.",
    conditions: (validUntil: string) => [
      'Propriétaire occupant, ou locataire avec l’accord du bailleur, dans sa résidence principale.',
      '70 ans ou plus ; ou 60 à 69 ans avec un classement GIR ; ou taux d’incapacité d’au moins 50 % reconnu, ou droit à la PCH, à l’AEEH ou à l’AAH.',
      'Accompagnement par un assistant à maîtrise d’ouvrage agréé ou habilité par l’Anah.',
      'Ne pas commencer les travaux avant d’avoir reçu l’accord de l’Anah.',
      `Barème valable jusqu’au ${formatDateFr(validUntil)}.`,
    ],
    handicapCondition: 'Situation de handicap : l’aide suppose un taux d’incapacité d’au moins 50 % reconnu, ou un droit à la PCH, à l’AEEH ou à l’AAH.',
    notes: [
      "Montant fixé par l'Anah lors de l'instruction du dossier, sur le devis retenu et dans la limite des travaux éligibles.",
    ],
  },
});
