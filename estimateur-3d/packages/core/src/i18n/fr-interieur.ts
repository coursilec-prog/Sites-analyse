/**
 * Chaînes françaises des métiers de la famille Intérieur (menuiseries, cuisine, salle de bain).
 * Fichier à part de `fr.ts`, comme `fr-energie.ts` : espaces ordinaires à l'écriture, puis `typo()`
 * (espaces insécables), nombres via `format.ts`.
 */
import { formatArea, formatDateFr, formatEuro, formatLength, formatNumber, formatPercent } from './format';
import { typo } from './typo';

const cm = (value: number): string => formatNumber(value, 0);
const plural = (count: number, singular: string, pluralForm: string): string =>
  `${formatNumber(count)} ${count > 1 ? pluralForm : singular}`;

const DRIVES: Record<string, string> = { manuel: 'manuel', electrique: 'électrique', solaire: 'solaire' };
const driveAdjective = (drive: string, count: number): string => `${DRIVES[drive] ?? drive}${count > 1 ? 's' : ''}`;

/** Libellé d'option en minuscule initiale, sauf un sigle (« PVC »). */
export function lowerLabel(label: string): string {
  return label === label.toUpperCase() ? label : `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

const strings = {
  units: { unit: 'u', flatFee: 'forfait', linearMeter: 'ml', squareMeter: 'm²', cabinet: 'caisson', circuit: 'circuit' },

  menuiseries: {
    product: {
      fenetre: (count: number) => (count > 1 ? 'Fenêtres' : 'Fenêtre'),
      'porte-fenetre': (count: number) => (count > 1 ? 'Portes-fenêtres' : 'Porte-fenêtre'),
      'baie-coulissante': (count: number) => (count > 1 ? 'Baies vitrées' : 'Baie vitrée'),
      'porte-entree': (count: number) => (count > 1 ? 'Portes d’entrée' : 'Porte d’entrée'),
      'volet-roulant': (count: number) => (count > 1 ? 'Volets roulants' : 'Volet roulant'),
    } as Record<string, (count: number) => string>,
    glazedLine: (product: string, material: string, width: number, height: number, opening: string, glazing: string, install: string) =>
      `${product} ${material}, ${cm(width)} × ${cm(height)} cm, ${opening}, ${glazing}, ${install}`,
    doorLine: (product: string, material: string) => `${product} ${material}, fourniture`,
    doorInstall: (install: string) => `Pose de la porte d’entrée, ${install}`,
    shutterOnly: (count: number, drive: string, width: number, height: number) =>
      `${count > 1 ? 'Volets roulants' : 'Volet roulant'} ${driveAdjective(drive, count)}, ${cm(width)} × ${cm(height)} cm, ${count > 1 ? 'posés' : 'posé'}`,
    shutterFor: (count: number, drive: string, product: string) =>
      `${count > 1 ? 'Volets roulants' : 'Volet roulant'} ${driveAdjective(drive, count)} pour ${product.toLowerCase()}`,
    sizeDetail: (area: number, reference: number, factor: number) =>
      `${formatArea(area)} par unité, au-delà du format de référence de ${formatArea(reference)} : prix multiplié par ${formatNumber(factor, 2)}`,
    glazingDetail: (label: string, pct: number) => `${label} : ${formatPercent(pct)} inclus`,
    newBuildDetail: 'pose en neuf : écart entre pose en rénovation et pose en neuf déduit',
    materialDetail: (ratio: number) => `matériau : coefficient de ${formatNumber(ratio, 2)} par rapport au PVC, celui des fenêtres`,
    fullRemoval: (count: number) => `Dépose totale des anciens dormants (${plural(count, 'menuiserie', 'menuiseries')})`,
    evacuation: 'Évacuation des anciennes menuiseries',
    floor: 'Pose en étage : accès et manutention',
    color: (label: string) => `Teinte ${label.toLowerCase()} : plus-value`,
    burglary: 'Vitrage retardateur d’effraction : plus-value',
    pocket: (product: string) => `Ouvrant à galandage (${product.toLowerCase()}) : coffre et cloison`,
    installPlural: {
      renovation: 'posées en rénovation sur dormant',
      'depose-totale': 'posées après dépose totale',
      neuf: 'posées en neuf',
    } as Record<string, string>,
    install: {
      renovation: 'posée en rénovation sur dormant',
      'depose-totale': 'posée après dépose totale',
      neuf: 'posée en neuf',
    } as Record<string, string>,
    doorInstallLabel: {
      renovation: 'en rénovation',
      'depose-totale': 'avec dépose complète de l’ancienne porte et de son cadre',
      neuf: 'en neuf',
    } as Record<string, string>,
    derivedUnits: 'Menuiseries',
    derivedGlazedArea: 'Surface des fenêtres, portes-fenêtres et baies',
    notices: {
      survey:
        'Prix établis à partir de repères de marché pour des menuiseries standard. Les cotes exactes et l’état des dormants sont vérifiés lors d’un rendez-vous de métrage.',
      vat:
        'TVA à 5,5 % retenue pour un logement achevé depuis plus de 2 ans : elle suppose des menuiseries qui respectent les seuils de performance thermique réglementaires. Sinon, l’entreprise applique 10 %.',
      largeSize: 'Au-delà du format de référence de chaque produit, le prix est rapporté à la surface : il sera affiné au métrage.',
      savings:
        'Économies de chauffage non estimées : elles dépendent du climat de votre commune et des performances de vos fenêtres actuelles, que nous ne pouvons pas chiffrer de façon fiable ici.',
      pocket: 'Une baie à galandage coulisse dans la cloison : elle demande une cloison ou un doublage adapté, que l’entreprise vérifie sur place.',
    },
    aids: {
      title: 'Aides et financement',
      mprLabel: "MaPrimeRénov' par geste",
      mprAuthority: 'Anah',
      mprClosed: (date: string) => `Fermée au remplacement des fenêtres pour toute demande déposée depuis le ${formatDateFr(date)}.`,
      ceeLabel: "Prime CEE « isolation des fenêtres » (certificats d'économies d'énergie)",
      ceeAuthority: "Fournisseurs d'énergie et autres vendeurs d'énergie signataires",
      ceeSingleOnly: 'Réservée au remplacement de fenêtres à simple vitrage.',
      ceeTooRecent: 'Réservée aux logements achevés depuis plus de 2 ans.',
      ceeNewBuild: 'Réservée au remplacement de fenêtres existantes : une pose en neuf n’y ouvre pas droit.',
      ceeNoGlazing: 'Aucune fenêtre, porte-fenêtre ou baie dans votre projet.',
      ceeNotSet: "Barème non disponible à la date d'aujourd'hui : prime non calculée.",
      ceeAmount: (area: number, rate: number) =>
        `${formatArea(area)} de menuiseries remplacées × ${formatEuro(rate)} par m² : le montant réel dépend de l’offre du fournisseur retenu.`,
      ceeBonus: (label: string) => `Barème « ${label} » de l’entreprise appliqué pour votre catégorie de revenus.`,
      ceeConditions: [
        'Remplacement de fenêtres à simple vitrage, dans un logement achevé depuis plus de 2 ans.',
        'Menuiseries qui respectent les seuils de performance thermique de la fiche.',
        'Travaux réalisés par une entreprise RGE.',
        'Prime demandée avant la signature du devis.',
      ],
      ecoPtzLabel: 'Éco-prêt à taux zéro',
      ecoPtzAuthority: "Banques ayant signé une convention avec l'État",
      ecoPtzText: (amount: number) =>
        `Prêt sans intérêts jusqu’à ${formatEuro(amount)} pour le remplacement des fenêtres. C’est un prêt à rembourser : il n’est pas déduit du prix.`,
      ecoPtzNotMainHome: 'Réservé à une résidence principale.',
      ecoPtzTooRecent: 'Réservé aux logements achevés depuis plus de 2 ans.',
      ecoPtzConditions: [
        'Résidence principale, logement achevé depuis plus de 2 ans.',
        'Travaux réalisés par une entreprise RGE.',
        'Prêt remboursé en 15 ans au plus, accordé selon l’étude de la banque.',
      ],
      notes: [
        "Prime CEE : à demander auprès d'un fournisseur d'énergie avant de signer le devis ; son montant varie d'une offre à l'autre.",
      ],
    },
  },

  cuisine: {
    base: (count: number, length: number) => `Meubles bas : ${plural(count, 'caisson', 'caissons')} sur ${formatLength(length)}`,
    wall: (count: number, length: number) => `Meubles hauts : ${plural(count, 'caisson', 'caissons')} sur ${formatLength(length)}`,
    columns: (count: number) => `${plural(count, 'colonne', 'colonnes')} de rangement ou d’encastrement`,
    cabinetDetail: (widths: number[]) => `largeurs ${widths.map((w) => cm(w)).join(', ')} cm`,
    fronts: (label: string) => `Façades ${label.toLowerCase()} : plus-value sur les meubles`,
    frontsDetail: (pct: number) => `${formatPercent(pct)} du prix des meubles`,
    worktop: (label: string, length: number) => `Plan de travail ${label.toLowerCase()}, ${formatLength(length)}, posé`,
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
      columnsCapped: (count: number) => `Seules ${plural(count, 'colonne tient', 'colonnes tiennent')} sur les murs indiqués : la cuisine est chiffrée avec ce nombre.`,
    },
  },

  sdb: {
    renovation: (area: number, gamme: string) => `Rénovation complète de la salle de bain, ${formatArea(area)}, gamme ${gamme.toLowerCase()}`,
    renovationDetail: 'dépose, plomberie, revêtements, équipements et pose',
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
  },
};

/** Applique `typo()` à toutes les chaînes, y compris celles que renvoient les fonctions. */
function withTypography<T>(node: T): T {
  if (typeof node === 'string') return typo(node) as T;
  if (typeof node === 'function') {
    const fn = node as unknown as (...args: unknown[]) => unknown;
    return ((...args: unknown[]) => withTypography(fn(...args))) as unknown as T;
  }
  if (Array.isArray(node)) return node.map((item) => withTypography(item)) as T;
  if (node !== null && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node)) out[key] = withTypography(value);
    return out as T;
  }
  return node;
}

export const frInterieur = withTypography(strings);
