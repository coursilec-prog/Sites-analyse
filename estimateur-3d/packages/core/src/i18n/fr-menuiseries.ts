/**
 * Chaînes françaises du métier menuiseries (fenêtres, portes, volets, baies).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatDateFr, formatEuro, formatNumber, formatPercent } from './format';
import { plural, withTypography } from './helpers';

const cm = (value: number): string => formatNumber(value, 0);

const DRIVES: Record<string, string> = { manuel: 'manuel', electrique: 'électrique', solaire: 'solaire' };
const driveAdjective = (drive: string, count: number): string => `${DRIVES[drive] ?? drive}${count > 1 ? 's' : ''}`;

/** Libellé d'option en minuscule initiale, sauf un sigle (« PVC »). */
export function lowerLabel(label: string): string {
  return label === label.toUpperCase() ? label : `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

export const frMenuiseries = withTypography({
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
});
