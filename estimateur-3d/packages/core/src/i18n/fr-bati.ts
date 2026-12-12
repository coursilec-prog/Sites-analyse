/**
 * Chaînes françaises des métiers de la famille Bâti (extension, toiture).
 * Fichier à part de `fr.ts` pour que chaque famille garde ses textes ensemble ; mêmes règles :
 * espaces ordinaires à l'écriture, puis `typo()` (espaces insécables), nombres via `format.ts`.
 */
import { formatArea, formatDateFr, formatEuro, formatLength, formatNumber, formatPercent } from './format';
import { typo } from './typo';

const lower = (label: string): string => label.charAt(0).toLowerCase() + label.slice(1);

const EXTENSION_NOUNS: Record<string, string> = {
  'plain-pied': 'Extension de plain-pied',
  surelevation: 'Surélévation',
  'piece-vitree': 'Pièce vitrée',
};

const LEVELS: Record<string, string> = {
  'plain-pied': 'maison de plain-pied',
  r1: 'maison à un étage',
  r2: 'maison à deux étages',
};

const strings = {
  extension: {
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
  },

  toiture: {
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

export const frBati = withTypography(strings);
