/**
 * Chaînes françaises communes aux métiers de la famille Énergie ; celles de chaque métier sont dans
 * fr-pac.ts, fr-climatisation.ts et fr-photovoltaique.ts. Fichier à part de `fr.ts` ; mêmes règles :
 * espaces ordinaires à l'écriture, puis `typo()` (espaces insécables), nombres via `format.ts`.
 */
import { formatArea, formatDateFr, formatEuro, formatNumber, formatPercent } from './format';
import { kw, withTypography } from './helpers';

/** Nombre signé avec le vrai signe moins (−6 °C). */
const signed = (value: number): string => (value < 0 ? `\u2212${formatNumber(-value)}` : formatNumber(value));

const strings = {
  units: { kw: 'kW', kwc: 'kWc', unit: 'u', flatFee: 'forfait' },

  sizing: {
    heatingLabel: 'Puissance de chauffage recommandée',
    heatingValue: (value: number) => `Environ ${kw(value)}`,
    heatingRange: (low: number, high: number) => `soit une pompe à chaleur de ${kw(low)} à ${kw(high)} environ`,
    surface: (surface: number) => `Surface chauffée de ${formatArea(surface)}, hauteur sous plafond de 2,5 m.`,
    insulation: (label: string, g: number) =>
      `Isolation ${label.toLowerCase()} : coefficient de déperdition G de ${formatNumber(g)} W par m³ et par degré.`,
    climate: (zone: string, altitude: string, base: number) =>
      `Zone climatique ${zone}, ${altitude} : température extérieure de base de ${signed(base)} °C, intérieur à 20 °C.`,
    altitude: {
      'moins-400': "à moins de 400 m d'altitude",
      '400-800': "entre 400 et 800 m d'altitude",
      'plus-800': "à plus de 800 m d'altitude",
    } as Record<string, string>,
    method: 'Calcul : G × volume chauffé × (20 °C − température de base), à ±15 %.',
    toConfirm: "Ordre de grandeur : la puissance est confirmée par une étude thermique (note de dimensionnement) lors de la visite technique.",
    overseas:
      "Puissance non calculée en outre-mer : les températures de base de la méthode utilisée ici valent pour la métropole. L'entreprise dimensionne l'installation sur place.",
    unknownPlace: 'Puissance non calculée : le code postal ne permet pas de trouver la zone climatique.',
  },

  /** TVA en outre-mer : taux propres, jamais ceux de la métropole. */
  overseasVat: 'TVA : les taux applicables en outre-mer diffèrent de ceux de la métropole ; l’entreprise vous indique celui de votre projet.',

  aids: {
    title: 'Aides estimées',
    netCostLabel: 'Reste à charge estimé',
    netCostBasis: 'Estimation des travaux moins les aides chiffrées ci-dessus, sous réserve d’éligibilité.',
    netCostPartial:
      'Estimation des travaux moins les aides chiffrées ci-dessus, hors postes chiffrés par l’entreprise, sous réserve d’éligibilité.',
    netCostQuoteOnly: "Reste à charge à établir avec le chiffrage de l'entreprise.",
    netCostUnsettled: "Reste à charge à établir avec l'entreprise : les aides doivent d'abord être confirmées.",
    category: (label: string, persons: number, idf: boolean) =>
      `Catégorie ${label}, pour un foyer de ${formatNumber(persons)} personne${persons > 1 ? 's' : ''} ${idf ? 'en Île-de-France' : 'hors Île-de-France'}.`,
    categoryStraddle: (best: string) =>
      `Selon votre revenu exact, vous pourriez relever de la catégorie ${best} : nous retenons la moins favorable.`,
    capped: (ceiling: number) => `Montant limité à la dépense prise en compte (plafond de ${formatEuro(ceiling)}).`,
    mprLabel: "MaPrimeRénov' par geste",
    mprAuthority: 'Anah',
    mprAmount: 'Forfait du barème pour une pompe à chaleur air/eau.',
    mprNeedsIncome: 'Indiquez la tranche de revenu fiscal de votre foyer pour estimer cette aide.',
    mprRose: "Catégorie Rose (revenus supérieurs) : ce geste n'ouvre pas droit à cette aide.",
    mprNotMainHome: 'Cette aide est réservée à une résidence principale.',
    mprTooRecent: 'Cette aide demande un logement achevé depuis plus de 2 ans.',
    mprNoSchedule: "Barème non disponible à la date d'aujourd'hui : aide non calculée.",
    noExpense: "Montant non estimé : il dépend du prix de l'installation, que l'entreprise doit établir.",
    mprConditions: (validUntil: string) => [
      'Résidence principale, logement achevé depuis plus de 2 ans.',
      'Travaux réalisés par une entreprise RGE.',
      'Demande déposée, et accusé de réception reçu, avant le début des travaux.',
      `Dossier déposé au plus tard le ${formatDateFr(validUntil)}.`,
    ],
    coupDePouceLabel: 'Coup de pouce « Chauffage » (prime CEE)',
    coupDePouceAuthority: "Entreprises signataires de la charte (certificats d'économies d'énergie)",
    coupDePouceFossilOnly: "Réservé au remplacement d'un chauffage au fioul, au gaz ou au charbon.",
    coupDePouceNotSet:
      "Montant fixé par l'entreprise signataire de la charte, selon la zone, la surface et le modèle installé : non estimé ici.",
    coupDePouceOverseas: 'Montant non estimé en outre-mer.',
    coupDePouceAmount: (zone: string, band: string) => `Montant du barème de l'entreprise pour la zone ${zone} et une surface ${band}.`,
    coupDePouceConditions: [
      'Remplacement d’un chauffage au fioul, au gaz ou au charbon.',
      'Modèle de pompe à chaleur agréé (depuis le 01/09/2026).',
      'Travaux réalisés par une entreprise RGE.',
    ],
    surfaceBands: { 'moins-70': 'de moins de 70 m²', '70-90': 'de 70 à 90 m²', 'plus-90': 'de 90 m² ou plus' } as Record<string, string>,
    offreIntegreeLabel: 'Offre intégrée (bonification CEE)',
    offreIntegreeAuthority: "Certificats d'économies d'énergie",
    offreIntegreeText:
      "Votre situation semble correspondre à cette offre, réservée aux ménages aux revenus modestes ou très modestes. Son montant n'est pas estimé ici : aucun barème n'est publié. Elle ne se cumule ni avec MaPrimeRénov' ni avec le Coup de pouce.",
    offreIntegreeMaybe:
      "Selon votre revenu exact, votre situation pourrait correspondre à cette offre, réservée aux ménages aux revenus modestes ou très modestes. Son montant n'est pas estimé ici : aucun barème n'est publié. Elle ne se cumule ni avec MaPrimeRénov' ni avec le Coup de pouce.",
    offreIntegreeConditions: [
      'Maison individuelle, résidence principale.',
      'Remplacement d’une chaudière au fioul, au gaz ou au charbon.',
      'Travaux démarrés depuis le 17/11/2026.',
    ],
    next2027: 'Nouveau dispositif au 01/01/2027, montants à confirmer.',
    capping:
      "Le total des aides peut être plafonné selon vos revenus et le montant des travaux : le montant définitif est fixé lors de l'instruction du dossier.",
    excluded: (label: string) => `${label} : non cumulable avec l'aide retenue ci-dessus, non comptée dans le total.`,
    expiredWarning: (id: string, date: string) =>
      `Barème « ${id} » expiré le ${formatDateFr(date)} : aide non affichée au visiteur, barème à mettre à jour.`,
    total: 'Total des aides estimées',
  },

  ui: {
    assumptions: 'Hypothèses du calcul',
    conditions: 'Conditions',
    source: 'Source',
    notComputed: 'Non chiffrée',
    notEligible: 'Non éligible',
    aidsTotal: 'Total des aides estimées',
    netCost: 'Reste à charge estimé',
    range: (low: number, high: number) => `De ${formatEuro(low)} à ${formatEuro(high)}`,
    sizingRange: (low: number, high: number, unit: string) => `Fourchette : de ${formatNumber(low, 1)} à ${formatNumber(high, 1)} ${unit}`,
    sizingValue: (value: number, unit: string) => `Environ ${formatNumber(value, 1)} ${unit}`,
    split: (aids: number, low: number, high: number) =>
      `Sur l'estimation, ${formatEuro(aids)} d'aides estimées et de ${formatEuro(low)} à ${formatEuro(high)} à votre charge.`,
    splitAids: 'Aides estimées',
    splitNet: 'À votre charge',
    perYear: 'par an',
    chartTitle: (years: number) => `Économies cumulées sur ${formatNumber(years)} ans`,
    chartSavings: 'Économies cumulées estimées',
    chartBasis: (basis: 'net-cost' | 'price') => (basis === 'net-cost' ? 'Reste à charge estimé' : 'Estimation des travaux'),
    chartCaveat: 'Prix de l’énergie supposés constants ; entretien et abonnements non compris.',
    chartSummary: (years: number, low: number, high: number, basis: 'net-cost' | 'price', basisLow: number, basisHigh: number) =>
      `Sur ${formatNumber(years)} ans, économies cumulées estimées de ${formatEuro(low)} à ${formatEuro(high)}, pour ${
        basis === 'net-cost' ? 'un reste à charge estimé' : 'une estimation des travaux'
      } de ${formatEuro(basisLow)} à ${formatEuro(basisHigh)}.`,
    chartKeys: 'Flèches gauche et droite : valeurs année par année.',
    chartYear: (year: number) => `Après ${formatNumber(year)} an${year > 1 ? 's' : ''}`,
    chartYears: (years: number) => `${formatNumber(years)} ans`,
    chartTable: 'Valeurs année par année',
    chartYearColumn: 'Année',
    compactEuro: (amount: number) => `${formatNumber(amount / 1000, 1)} k€`,
  },

  lead: {
    sizing: (label: string, value: number, low: number, high: number, unit: string) =>
      `${label} : environ ${formatNumber(value, 1)} ${unit} (de ${formatNumber(low, 1)} à ${formatNumber(high, 1)} ${unit}).`,
    aids: (date: string | null, parts: string[]) =>
      `Aides${date ? ` (barème au ${formatDateFr(date)}, sous réserve d'éligibilité)` : ''} : ${parts.join(' ; ')}.`,
    aidPart: (label: string, amount: number | null, status: string) =>
      amount !== null ? `${label} ${formatEuro(amount)}` : `${label} ${status === 'not-eligible' ? 'non éligible' : 'non chiffrée'}`,
    netCost: (low: number, high: number) => `Reste à charge estimé : ${formatEuro(low)} à ${formatEuro(high)}.`,
    savings: (low: number, high: number) => `Économies estimées : ${formatEuro(low)} à ${formatEuro(high)} par an.`,
  },

  savings: {
    title: 'Économies et retour sur investissement',
    perYear: (low: number, high: number) => `De ${formatEuro(low)} à ${formatEuro(high)} par an`,
    payback: (low: number, high: number, basis: 'net-cost' | 'price', partial: boolean) =>
      `Retour sur investissement : de ${formatNumber(low)} à ${formatNumber(high)} ans environ (${
        basis === 'net-cost' ? 'reste à charge' : 'estimation des travaux, sans aide chiffrée'
      } ÷ économies annuelles${partial ? ', hors postes chiffrés par l’entreprise' : ''}).`,
    bill: (amount: number) => `Facture de chauffage actuelle déclarée : ${formatEuro(amount)} par an.`,
    scop: (scop: number) => `Coefficient de performance saisonnier (SCOP) de ${formatNumber(scop)}, hypothèse prudente de Selectra.`,
    electricity: (price: number) => `Électricité à ${formatNumber(price, 4)} € le kWh (tarif réglementé en option Base au 1er août 2026).`,
    gas: (price: number, efficiency: number) =>
      `Gaz à ${formatNumber(price, 3)} € le kWh (prix repère de décembre 2026, chauffage) ; rendement de la chaudière actuelle de ${formatPercent(efficiency, 0)}.`,
    margin: 'Fourchette de ±15 % autour du calcul ; abonnements et entretien non compris.',
    notComputed: (energy: string) =>
      `Économies non estimées pour un chauffage ${energy.toLowerCase()} : aucun prix de référence daté de cette énergie n'est retenu ici.`,
    none: 'Économies non estimées : la facture actuelle ne laisse pas d’économie avec ces hypothèses.',
  },
};

export const frEnergie = withTypography(strings);
