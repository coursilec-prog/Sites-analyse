/**
 * Chaînes françaises du métier toiture (couverture, charpente, isolation par la toiture).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatDateFr, formatEuro, formatLength, formatNumber, formatPercent } from './format';
import { withTypography } from './helpers';

const lower = (label: string): string => label.charAt(0).toLowerCase() + label.slice(1);

const LEVELS: Record<string, string> = {
  'plain-pied': 'maison de plain-pied',
  r1: 'maison à un étage',
  r2: 'maison à deux étages',
};

export const frToiture = withTypography({
  removal: "Dépose de l'ancienne couverture",
  underlay: 'Écran de sous-toiture',
  covering: (material: string, gamme: string) => `Couverture en ${lower(material)}, gamme ${lower(gamme)}`,
  flatCovering: 'Étanchéité de toit plat',
  framing: 'Charpente : remplacement',
  sarking: "Isolation par l'extérieur (sarking)",
  underRafters: 'Isolation sous rampants',
  scaffolding: (level: string) => `Échafaudage (${LEVELS[level] ?? 'maison'})`,
  gutters: 'Zinguerie : gouttières et descentes',
  repair: 'Réparation localisée de la couverture (forfait)',
  cleaning: 'Nettoyage, démoussage et traitement hydrofuge',
  roofWindows: (count: number) => `Fenêtres de toit (${formatNumber(count)})`,
  dormers: (count: number) => `Lucarnes (${formatNumber(count)})`,
  chimneys: (count: number) => `Cheminées : abergements et solins (${formatNumber(count)})`,
  shapeDetail: (label: string, pct: number) => `${label} : +${formatPercent(pct)} sur les postes au m² de la toiture`,
  levelDetail: (pct: number) => `Hauteur : +${formatPercent(pct)}`,
  guttersDetail: (length: number) => `${formatLength(length)} estimés depuis le périmètre du toit`,
  derived: {
    roofSurface: 'Surface de toit',
    groundSurface: 'Surface au sol',
    gutters: 'Zinguerie estimée',
  },
  notices: {
    roofSurface: (ground: number, angle: number, roof: number) =>
      `Surface de toit calculée : ${formatArea(ground)} au sol, pente d'environ ${formatNumber(angle)}°, débords compris (+5 %) : ${formatArea(roof)}.`,
    flatSurface: (ground: number, roof: number) => `Surface de toit plat : ${formatArea(ground)} au sol, relevés et débords compris (+5 %) : ${formatArea(roof)}.`,
    asbestos:
      "Couverture en fibrociment posée avant 1997 : elle contient probablement de l'amiante. Un repérage amiante avant travaux est en principe obligatoire, et le retrait relève d'une entreprise certifiée ; obligations à vérifier, coût non compris.",
    asbestosUnknown:
      "Si votre couverture est en fibrociment posé avant 1997, un repérage amiante avant travaux est en principe obligatoire ; l'entreprise le vérifiera lors de la visite.",
    repair: "Une réparation se chiffre après diagnostic : le forfait couvre une intervention localisée, sans recherche de fuite approfondie.",
    visit: 'Prochaine étape : une visite technique de la toiture et de la charpente.',
  },
  aids: {
    title: 'Aides pour isoler la toiture',
    ceeLabel: "Prime énergie (CEE), isolation de combles ou de toiture",
    ceeAuthority: 'Fournisseur d’énergie (certificats d’économies d’énergie)',
    ceeAmount: (zone: string, rate: number, surface: number) =>
      `Zone climatique ${zone} : ${formatEuro(rate, { decimals: 2 })} par m² isolé × ${formatArea(surface)}. Estimation : le montant réel dépend du fournisseur d'énergie qui verse la prime.`,
    ceeTooRecent: 'Non éligible : la prime vise les logements achevés depuis plus de 2 ans.',
    ceeNoZone: 'Non chiffrée : la zone climatique du chantier n’est pas connue (code postal manquant ou hors métropole).',
    ceeNotSet: 'Non chiffrée : aucun barème daté n’est en vigueur à cette date.',
    ceeNoExpense: 'Non chiffrée : le lot isolation est chiffré par l’entreprise.',
    ceeConditions: (validUntil: string) => [
      'Logement achevé depuis plus de 2 ans.',
      'Résistance thermique R ≥ 7 m².K/W en combles, R ≥ 6 m².K/W en rampants.',
      'Entreprise RGE.',
      "Visite du chantier avant le devis, et 7 jours francs entre l'acceptation du devis et la pose.",
      `Engagement de l'opération au plus tard le ${formatDateFr(validUntil)} : la fiche de la prime est abrogée ensuite.`,
      "La prime est versée par un fournisseur d'énergie : son montant varie de l'un à l'autre.",
    ],
    mprLabel: "MaPrimeRénov' par geste",
    mprAuthority: 'Anah',
    mprClosed:
      "Fermée à l'isolation de la toiture depuis le 01/09/2026. Une rénovation d'ampleur accompagnée reste possible : renseignez-vous auprès de France Rénov'.",
    ecoPtz:
      "Éco-prêt à taux zéro : un prêt, pas une aide, donc non déduit ici. Jusqu'à 15 000 € pour une action (isolation de la toiture), 25 000 € pour deux, 30 000 € pour trois ou plus, 50 000 € pour une rénovation globale ; résidence principale achevée depuis plus de 2 ans, entreprise RGE (service-public.gouv.fr, fiche F19905 vérifiée le 01/09/2026).",
    ecoPtzNotMainHome: "Éco-prêt à taux zéro : réservé à la résidence principale.",
    capping: 'Une aide ne dépasse jamais la dépense : elle reste une estimation tant que le dossier n’est pas accepté.',
    expiredWarning: (id: string, date: string) => `Barème d'aide « ${id} » expiré depuis le ${formatDateFr(date)} : à mettre à jour.`,
  },
});
