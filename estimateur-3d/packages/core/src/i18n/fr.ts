/**
 * Chaînes françaises communes du moteur ; celles d'un métier sont dans `fr-<métier>.ts`.
 * Écrites avec des espaces ordinaires, puis passées par `typo()` (espaces insécables).
 * Les nombres passent par les helpers de `format.ts` (`Intl.NumberFormat('fr-FR')`).
 */
import { formatEuro, formatNumber, formatPercent } from './format';
import { plural, withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

const strings = {
  common: {
    yes: 'Oui',
    no: 'Non',
    notProvided: 'Non précisé',
    none: 'Aucune',
    items: (count: number) => plural(count, 'élément', 'éléments'),
    /** Pièces d'un champ `rooms` : leurs surfaces, jamais leur nom (texte libre du visiteur). */
    rooms: (count: number, areas: string) => t(`${plural(count, 'pièce', 'pièces')} : ${areas}`),
    listSeparator: ', ',
  },

  units: {
    squareMeter: 'm²',
    linearMeter: 'ml',
    unit: 'u',
    hour: 'h',
    flatFee: 'forfait',
  },

  categories: {
    supply: 'Fournitures',
    labor: 'Pose',
    option: 'Options',
    civil: 'Sol et génie civil',
    admin: 'Démarches administratives',
  },

  offers: {
    essentiel: 'Essentiel',
    confort: 'Confort',
    premium: 'Premium',
  },

  validation: {
    required: 'Ce champ est obligatoire.',
    chooseOption: 'Choisissez une option.',
    unknownOption: "Cette option n'est pas disponible.",
    chooseAtLeastOne: 'Choisissez au moins une option.',
    duplicateOption: 'Une option est sélectionnée deux fois.',
    number: 'Indiquez un nombre.',
    min: (min: number, unit: string) => t(`La valeur minimale est ${formatNumber(min)} ${unit}`.trim() + '.'),
    max: (max: number, unit: string) => t(`La valeur maximale est ${formatNumber(max)} ${unit}`.trim() + '.'),
    step: (step: number) => t(`La valeur doit avancer par pas de ${formatNumber(step)}.`),
    yesOrNo: 'Répondez par oui ou par non.',
    postcode: 'Indiquez un code postal français à 5 chiffres.',
    text: 'Indiquez une valeur.',
    textTooLong: (max: number) => t(`Ce texte dépasse ${formatNumber(max)} caractères.`),
    list: 'Cette liste est invalide.',
    roomArea: (min: number, max: number) => t(`Indiquez pour chaque pièce une surface de ${formatNumber(min)} à ${formatNumber(max)} m².`),
    roomCount: (max: number) => t(`Indiquez au plus ${formatNumber(max)} pièces.`),
    contactFirstName: 'Indiquez votre prénom.',
    contactReach: 'Indiquez un email ou un numéro de téléphone.',
    contactEmail: 'Cet email ne semble pas valide.',
    contactPhone: 'Ce numéro de téléphone ne semble pas valide.',
    contactShape: 'Vos coordonnées sont incomplètes.',
  },

  notices: {
    indicative: t(
      "Estimation indicative et non contractuelle : seul un devis établi après visite engage l'entreprise.",
    ),
    vatApplied: (rate: number, ruleLabel: string, detail?: string) =>
      t(`TVA retenue : ${formatPercent(rate)} (${ruleLabel}).${detail ? ` ${detail}` : ''}`),
    /** Dit une seule fois, à la fin du dernier paragraphe de TVA. */
    vatFinal: 'Le taux définitif figure sur le devis.',
    vatMissingInfo: t(
      "Ancienneté du logement non précisée : la TVA à 20 % est retenue par défaut. Elle peut être réduite pour un logement achevé depuis plus de 2 ans.",
    ),
    outOfArea: t(
      "Votre commune est en dehors de la zone d'intervention habituelle de l'entreprise : votre demande sera étudiée au cas par cas.",
    ),
    unpriced: (labels: string[]) =>
      t(`Non chiffré dans cette estimation : ${labels.join(' ; ')}. À préciser lors du devis.`),
    quoteOnly: t(
      "Ce projet ne peut pas être chiffré en ligne : il fera l'objet d'un devis après échange avec l'entreprise.",
    ),
    minimumBilling: (amountHT: number) =>
      t(`Un minimum de facturation de ${formatEuro(amountHT)} HT s'applique à ce projet.`),
    indicativeValuation: t(
      "Estimation indicative et non contractuelle, calculée à partir des ventes passées du secteur. Elle ne remplace pas l'estimation d'un conseiller après visite du bien.",
    ),
  },

  lines: {
    minimumBilling: 'Complément : minimum de facturation',
    labor: "Pose par l'équipe",
    laborDetail: (days: number, hours: number) => t(`${plural(days, 'jour', 'jours')}, soit ${formatNumber(hours)} h d'équipe`),
    laborFlatFee: 'Déplacement et mise en chantier',
    ralCustom: 'Thermolaquage dans un autre RAL',
    ground: (label: string) => t(`Sol : ${label}`),
    option: (label: string) => label,
    urbanismFileDp: 'Dossier de déclaration préalable',
    urbanismFilePc: 'Dossier de permis de construire',
  },

  derived: {
    surface: 'Surface',
    coveredSurface: 'Surface couverte',
    closureSurface: 'Surface des fermetures',
    installDays: 'Jours de pose estimés',
    totalFloorArea: 'Surface totale après travaux',
    floorAreaIncrease: 'Augmentation de la surface',
    fenceLength: 'Longueur de clôture',
    fencePosts: 'Nombre de poteaux estimé',
    gateWidth: 'Largeur du portail',
  },

  leadTime: {
    weeks: (min: number, max: number) => t(`${formatNumber(min)} à ${formatNumber(max)} semaines`),
    days: (min: number, max: number) => t(`${formatNumber(min)} à ${formatNumber(max)} jours`),
  },

  ral: {
    notice: 'Rendu indicatif des couleurs',
    woodFinish: 'Imitation bois',
    custom: 'Autre RAL',
  },

  scoring: {
    timeline: (label: string, points: number) => t(`Délai : ${label} (+${points})`),
    timelineMissing: 'Délai non précisé (+0)',
    budget: (points: number) => t(`Budget déclaré cohérent avec l'estimation (+${points})`),
    budgetLow: (points: number) => t(`Budget déclaré inférieur à l'estimation (+${points})`),
    completeness: (ratioPct: number, points: number) => t(`Parcours rempli à ${formatNumber(ratioPct, 0)} % (+${points})`),
    reachBoth: (points: number) => t(`Email et téléphone fournis (+${points})`),
    reachOne: (points: number) => t(`Un seul moyen de contact fourni (+${points})`),
    inArea: (points: number) => t(`Dans la zone desservie (+${points})`),
    outOfArea: 'Hors zone desservie (+0)',
    areaUnknown: (points: number) => t(`Zone non vérifiable, code postal absent (+${points})`),
    size: (amount: number, points: number) => t(`Taille du projet : environ ${formatEuro(amount)} TTC (+${points})`),
    propertyValue: (amount: number, points: number) => t(`Valeur estimée du bien : environ ${formatEuro(amount)} (+${points})`),
    sizeUnknown: 'Taille du projet non chiffrée (+0)',
    tradeRule: (label: string, points: number) => t(`${label} (${points >= 0 ? '+' : ''}${points})`),
  },

  lead: {
    estimateHidden: "Prix masqué par l'entreprise : aucune estimation transmise au visiteur.",
    quoteOnly: 'Projet non chiffrable en ligne : devis à établir.',
    visitNeeded: 'Bien non estimable en ligne faute de ventes comparables : visite à proposer.',
    outOfArea: (department: string) => t(`Demande hors zone desservie (département ${department}).`),
    separateItem: (label: string, amount: number) => t(`${label} : ${formatEuro(amount)} (hors estimation des travaux).`),
    noticeWithTitle: (title: string, text: string) => t(`${title}. ${text}`),
    errors: {
      firstName: 'Le prénom est obligatoire.',
      reach: 'Un email ou un téléphone est obligatoire.',
      consent: 'Le consentement à être recontacté est obligatoire.',
    },
  },

  internal: {
    uncalibrated: (keys: string[]) =>
      t(`Prix de marché par défaut, non calibrés sur vos devis : ${keys.join(', ')}.`),
    zeroValued: (keys: string[]) =>
      t(`Clés de grille à 0 (poste non chiffré ou coefficient neutre par défaut) : ${keys.join(', ')}.`),
    vatOverride: (ruleId: string, rate: number, note: string) =>
      t(`TVA forcée par la configuration pour « ${ruleId} » : ${formatPercent(rate)} (${note}).`),
    templateVersionMismatch: (clientVersion: string, templateVersion: string) =>
      t(`La configuration vise le template ${clientVersion}, mais le template chargé est en version ${templateVersion}.`),
    unknownDepartment: (postcode: string) => t(`Code postal non reconnu : ${postcode}.`),
    outOfArea: (department: string) => t(`Département ${department} hors de la zone desservie.`),
    noHourlyRate: (department: string) =>
      t(`Aucun taux horaire pour le département ${department} : taux de la grille appliqué.`),
    minimumBilling: (topUp: number) => t(`Minimum de facturation appliqué : complément de ${formatEuro(topUp, { decimals: 2 })} HT.`),
    quoteOnly: 'Poste principal non chiffré dans la grille : estimation affichée « sur devis ».',
    visitNeeded: (reason: string) => t(`Aucune valeur affichée au visiteur (${reason}) : visite proposée.`),
    unpricedLine: (label: string, keys: string[]) =>
      t(`Poste non chiffré : ${label} (${keys.join(', ')}).`),
  },

  errors: {
    gridKeyMissing: (key: string) => t(`Clé de grille absente : « ${key} ».`),
    gridUnit: (key: string, expected: string, actual: string) =>
      t(`Clé de grille « ${key} » : unité « ${actual} » inattendue, « ${expected} » attendue.`),
    gridValue: (key: string) => t(`Clé de grille « ${key} » : valeur invalide.`),
    vatRuleMissing: (ruleId: string) => t(`Règle de TVA inconnue : « ${ruleId} ».`),
    unknownTrade: (trade: string) => t(`Aucun module de prix enregistré pour le métier « ${trade} ».`),
    tradeMismatch: (clientTrade: string, templateId: string) =>
      t(`La configuration cliente vise le métier « ${clientTrade} », pas « ${templateId} ».`),
    inputMissing: (field: string) => t(`Valeur absente pour le champ « ${field} ».`),
    inputInvalid: (field: string) => t(`Valeur invalide pour le champ « ${field} ».`),
    valuationWithLines: (trade: string) => t(`Métier « ${trade} » : une valeur de bien ne s'accompagne d'aucune ligne de travaux.`),
    fieldMissing: (field: string) => t(`Champ « ${field} » absent du template.`),
  },

  config: {
    stepUnknownField: (step: string, field: string) => t(`Étape « ${step} » : champ « ${field} » absent du template.`),
    fieldIdMismatch: (key: string, id: string) => t(`Champ « ${key} » : l'id déclaré est « ${id} ».`),
    fieldNotInStep: (field: string) => t(`Champ « ${field} » : présent dans aucune étape.`),
    fieldInSeveralSteps: (field: string) => t(`Champ « ${field} » : présent dans plusieurs étapes.`),
    visibleIfUnknownField: (field: string, target: string) =>
      t(`Champ « ${field} » : visibleIf pointe sur le champ inconnu « ${target} ».`),
    vatWhenUnknownField: (rule: string, target: string) =>
      t(`Règle de TVA « ${rule} » : la condition pointe sur le champ inconnu « ${target} ».`),
    optionsMissing: (field: string) => t(`Champ « ${field} » : des options sont attendues pour ce type.`),
    optionsDuplicate: (field: string, option: string) => t(`Champ « ${field} » : option « ${option} » en double.`),
    boundsMissing: (field: string) => t(`Champ « ${field} » : min et max sont obligatoires pour ce type.`),
    boundsInvalid: (field: string) => t(`Champ « ${field} » : min, max ou pas incohérents.`),
    defaultInvalid: (field: string, reason: string) => t(`Champ « ${field} » : valeur par défaut invalide (${reason})`),
    ctaGeneric: (step: string, cta: string) =>
      t(`Étape « ${step} » : le bouton « ${cta} » n'est pas explicite (ex. « Voir mon prix »).`),
    duplicateId: (kind: string, id: string) => t(`${kind} en double : « ${id} ».`),
    pricingModuleUnknown: (id: string) => t(`Module de prix « ${id} » non enregistré.`),
    pricingModuleMismatch: (id: string, module: string) =>
      t(`Le template « ${id} » déclare le module de prix « ${module} ».`),
    gridKeyRequired: (key: string) => t(`Clé de grille requise par le module de prix absente : « ${key} ».`),
    vatRuleRequired: (rule: string) => t(`Règle de TVA requise par le module de prix absente : « ${rule} ».`),
    fieldRequired: (field: string) => t(`Champ requis par le module de prix absent : « ${field} ».`),
    optionRequired: (field: string, option: string) =>
      t(`Champ « ${field} » : option « ${option} » inconnue du module de prix.`),
    sourceMissing: (key: string) => t(`Prix « ${key} » : source (libellé et date) obligatoire.`),
    sourceDate: (key: string, date: string) => t(`« ${key} » : date de source invalide (${date}).`),
    priceRange: (key: string) => t(`Prix « ${key} » : la fourchette doit être [min, max] avec min ≤ max.`),
    priceNegative: (key: string) => t(`Prix « ${key} » : une valeur négative n'est admise que pour un pourcentage.`),
    aidExpired: (id: string, validUntil: string) => t(`Barème d'aides « ${id} » expiré depuis le ${validUntil}.`),
    aidDates: (id: string) => t(`Barème d'aides « ${id} » : dates de validité incohérentes.`),
    colorHex: (path: string) => t(`Couleur « ${path} » : format hexadécimal attendu (#RRGGBB).`),
    franceRenovForced: (trade: string) =>
      t(`Métier « ${trade} » (famille énergie) : flags.franceRenov doit être à true.`),
    tradeMismatch: (clientTrade: string, templateId: string) =>
      t(`La configuration vise le métier « ${clientTrade} », le template est « ${templateId} ».`),
    templateVersionMismatch: (clientVersion: string, templateVersion: string) =>
      t(`templateVersion « ${clientVersion} » différent de la version du template « ${templateVersion} ».`),
    vatOverrideUnknown: (rule: string) => t(`vatOverrides : règle de TVA inconnue « ${rule} ».`),
    optionOverrideUnknown: (id: string) => t(`options : aucune option de champ ne correspond à « ${id} ».`),
    gridKeyUnknown: (key: string) => t(`Grille cliente : clé « ${key} » inconnue du template (ignorée par le calcul).`),
    rangeInvalid: 'range : low doit être négatif ou nul, high positif ou nul.',
    departmentInvalid: (path: string, code: string) => t(`${path} : code de département inconnu « ${code} ».`),
    coefficientInvalid: (code: string) => t(`regions.coefficients : valeur invalide pour « ${code} ».`),
    creditIncomplete: 'flags.credit : TAEG, durées et prêteur sont obligatoires hors mode « none ».',
    outputsEmpty: 'outputs : au moins un bloc de résultat est attendu.',
    flagMissing: (flag: string) => t(`legalFlags : le drapeau « ${flag} » est obligatoire.`),
    schema: (path: string, message: string) => (path ? t(`${path} : ${message}`) : message),
    marketMissing: 'market : statistiques de ventes (DVF) absentes, à produire avec tools/dvf.',
    honorairesMissing: "legal.honorairesUrl : lien vers le barème d'honoraires obligatoire en immobilier.",
    marketDate: (path: string, date: string) => t(`${path} : date invalide « ${date} ».`),
    marketPeriod: 'market.period : la date de début suit la date de fin.',
    marketSectorDuplicate: (id: string) => t(`market.sectors : secteur « ${id} » en double.`),
    marketPostcodeDuplicate: (postcode: string) => t(`market.sectors : code postal ${postcode} dans plusieurs secteurs.`),
    marketSectorEmpty: (id: string) => t(`market.sectors : le secteur « ${id} » ne contient aucune statistique.`),
    marketBelowThreshold: (path: string, sales: number, minSales: number) =>
      t(`${path} : ${formatNumber(sales)} ventes, sous le seuil de publication de ${formatNumber(minSales)}.`),
    marketQuartiles: (path: string) => t(`${path} : quartiles attendus dans l'ordre p25 ≤ p50 ≤ p75.`),
  },
};

export const fr = withTypography(strings);

export type FrenchStrings = typeof fr;
