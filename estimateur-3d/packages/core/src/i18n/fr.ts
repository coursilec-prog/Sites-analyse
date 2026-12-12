/**
 * Toutes les chaînes françaises produites par le moteur.
 * Écrites avec des espaces ordinaires, puis passées par `typo()` (espaces insécables).
 * Les nombres passent par les helpers de `format.ts` (`Intl.NumberFormat('fr-FR')`).
 */
import { formatArea, formatDateFr, formatEuro, formatLength, formatNumber, formatPercent } from './format';
import { typo } from './typo';

const t = typo;

function plural(count: number, singular: string, pluralForm: string): string {
  return `${formatNumber(count)} ${count > 1 ? pluralForm : singular}`;
}

const strings = {
  common: {
    yes: 'Oui',
    no: 'Non',
    notProvided: 'Non précisé',
    none: 'Aucune',
    items: (count: number) => plural(count, 'élément', 'éléments'),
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
    vatApplied: (rate: number, ruleLabel: string) =>
      t(`TVA retenue : ${formatPercent(rate)} (${ruleLabel}). Le taux définitif figure sur le devis.`),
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

  valuation: {
    adjustments: {
      surface: (surface: number, reference: number) =>
        t(`Surface de ${formatArea(surface)} (bien de référence du secteur : ${formatArea(reference)})`),
      land: (land: number, reference: number) => t(`Terrain de ${formatArea(land)} (bien de référence : ${formatArea(reference)})`),
      dependency: 'Stationnement ou cave',
      agencyReference: "Prix de référence de l'agence pour ce secteur",
      etat: (label: string) => t(`Bien ${label.charAt(0).toLowerCase()}${label.slice(1)}`),
      dpe: (energyClass: string) => t(`Étiquette énergie ${energyClass}`),
      floorGround: 'Rez-de-chaussée',
      floor: (floor: number, lift: boolean) =>
        t(`${formatNumber(floor)}e étage, ${lift ? 'avec ascenseur' : 'sans ascenseur'}`),
      outdoorFlat: 'Balcon, terrasse ou jardin',
      noOutdoorHouse: 'Maison sans terrasse ni jardin',
      view: 'Vue dégagée',
      marketUpdate: 'Évolution du marché depuis la période des ventes',
    },
    unpriced: (labels: string[]) =>
      t(
        `Faute de repère de prix publié, ${labels.length > 1 ? 'ces caractéristiques ne sont pas prises' : "cette caractéristique n'est pas prise"} en compte : ${labels.map((label) => label.charAt(0).toLowerCase() + label.slice(1)).join(', ')}. Un conseiller en tiendra compte lors d'une visite.`,
      ),
    dvfSource: (updatedAt: string) =>
      t(`Effet mesuré sur les ventes DVF de la zone (fichiers mis à jour le ${formatDateFr(updatedAt)})`),
    visitNeeded: {
      'no-market': t(
        "Nous ne disposons pas encore de ventes de référence pour afficher une fourchette : un conseiller peut estimer votre bien lors d'une visite.",
      ),
      'no-sector': t(
        "Votre code postal est en dehors des secteurs couverts par nos données de ventes : un conseiller peut estimer votre bien lors d'une visite.",
      ),
      'few-sales': (minSales: number) =>
        t(
          `Moins de ${formatNumber(minSales)} ventes comparables dans votre secteur : trop peu pour afficher une fourchette fiable. Un conseiller peut estimer votre bien lors d'une visite.`,
        ),
    },
    derived: {
      perSqm: 'Prix au m² estimé',
      surface: 'Surface habitable',
    },
    projet: {
      'moins-3-mois': 'Vente envisagée dans moins de 3 mois',
      '3-6-mois': 'Vente envisagée dans 3 à 6 mois',
      'plus-6-mois': 'Vente envisagée dans plus de 6 mois',
      curiosite: 'Simple curiosité',
      'succession-divorce': 'Succession ou divorce',
    },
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

  urbanism: {
    suffix: 'à confirmer auprès de votre mairie (PLU)',
    badges: {
      'aucune-formalite': 'Aucune formalité',
      dp: 'Déclaration préalable (DP)',
      pc: 'Permis de construire (PC)',
      architecte: 'Permis de construire avec architecte',
    },
    title: (badgeLabel: string) => t(`${badgeLabel}, à confirmer auprès de votre mairie (PLU)`),
    none: (surface: number) =>
      t(`Avec ${formatArea(surface)} d'emprise au sol (5 m² au plus), aucune formalité n'est en principe exigée.`),
    noneProtected: t('En secteur protégé, une déclaration préalable reste exigée.'),
    dpSmall: (surface: number) =>
      t(`Avec ${formatArea(surface)} d'emprise au sol (entre 5 et 20 m²), une déclaration préalable est en principe exigée.`),
    dpProtected: (surface: number) =>
      t(`En secteur protégé, une déclaration préalable est exigée jusqu'à 20 m² (${formatArea(surface)} ici).`),
    dpZoneU: (surface: number) =>
      t(`Avec ${formatArea(surface)} (entre 20 et 40 m²), une déclaration préalable suffit en principe pour une extension en zone urbaine d'un PLU.`),
    pcMid: (surface: number) =>
      t(`Avec ${formatArea(surface)} (entre 20 et 40 m²), un permis de construire est en principe exigé hors extension en zone urbaine d'un PLU.`),
    pcMidUnknownZone: t(
      "Une déclaration préalable peut suffire si votre terrain est en zone urbaine d'un PLU et que l'ouvrage est accolé à la maison.",
    ),
    pcMidTotal: (total: number) =>
      t(`La surface totale après travaux (${formatArea(total)}) dépasse 150 m² : un permis de construire est en principe exigé.`),
    pcLarge: (surface: number) =>
      t(`Avec ${formatArea(surface)} (plus de 40 m²), un permis de construire est en principe exigé.`),
    architect: (total: number) =>
      t(`La surface totale après travaux (${formatArea(total)}) dépasse 150 m² : le recours à un architecte est en principe obligatoire.`),
    setback: t('Implantation en limite de propriété ou à 3 m minimum, sauf règle différente du PLU.'),
    closing: t('Ces seuils sont indicatifs : à confirmer auprès de votre mairie (PLU).'),
    existingBuilding: t(
      "Remplacement ou rénovation d'une véranda existante : une déclaration préalable peut être exigée si l'aspect extérieur change, à confirmer auprès de votre mairie (PLU).",
    ),
  },

  taxeAmenagement: {
    label: (year: number) => t(`Taxe d'aménagement estimée (barème ${year})`),
    base: (surface: number, unitValue: number) =>
      t(`Base : ${formatArea(surface)} × ${formatEuro(unitValue)} par m² (valeur forfaitaire).`),
    poolBase: (surface: number, unitValue: number) =>
      t(`Base : ${formatArea(surface)} de bassin × ${formatEuro(unitValue)} par m².`),
    ileDeFrance: t('Valeur forfaitaire Île-de-France.'),
    outsideIleDeFrance: t('Valeur forfaitaire hors Île-de-France.'),
    abatementApplied: (surface: number) =>
      t(`Abattement de 50 % appliqué sur ${formatArea(surface)} (100 premiers m² d'une résidence principale).`),
    abatementNotApplied: t(
      "Abattement de 50 % (100 premiers m² d'une résidence principale) non appliqué : à vérifier selon votre situation.",
    ),
    rates: (communal: number, departmental: number) =>
      t(`Taux retenus : part communale ${formatPercent(communal, 2)}, part départementale ${formatPercent(departmental, 2)}.`),
    defaultRates: t('Taux par défaut, à confirmer auprès de votre mairie.'),
    notInTotal: t("Montant payé à l'administration, non compris dans l'estimation des travaux."),
    outdated: (year: number) =>
      t(`Valeurs forfaitaires de la taxe d'aménagement au barème ${year} : à actualiser dans la grille.`),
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

  pergola: {
    structure: (type: string, gamme: string) => t(`Pergola (${type}, gamme ${gamme})`),
    closure: (sides: number, label: string) => t(`Fermeture de ${plural(sides, 'côté', 'côtés')} : ${label}`),
    closureDetail: (lengths: number[], height: number, area: number) =>
      t(`${lengths.map((l) => formatLength(l)).join(' + ')} de long × ${formatLength(height)} de haut, soit ${formatArea(area)}`),
    enclosedWarning: t(
      "Les trois côtés ouverts sont fermés par du vitrage : l'espace devient clos et la TVA retenue passe à 20 %.",
    ),
    leadTimeKit: t('Délai indicatif : 2 à 4 semaines pour un modèle en kit, puis 1 à 3 jours de pose.'),
    leadTimeCustom: t('Délai indicatif : 6 à 10 semaines pour une fabrication sur mesure, puis 1 à 3 jours de pose.'),
  },

  carport: {
    structure: (material: string) => t(`Structure du carport (${material})`),
    roof: (label: string) => t(`Toit : ${label}`),
    solarRoof: 'Toit en panneaux solaires',
    snowWindDetail: (pct: number) => t(`majoration neige et vent de ${formatPercent(pct)} incluse`),
    parkingTax: t(
      "Un carport crée une aire de stationnement : il peut être soumis à la taxe d'aménagement et à la redevance d'archéologie préventive. Montants à vérifier auprès de votre mairie.",
    ),
    solarNotice: t(
      "Toit solaire : le prix comprend les panneaux, mais cette estimation n'affiche ni production ni économies d'électricité. L'entreprise vous proposera une étude solaire dédiée, avec ses hypothèses.",
    ),
    solarVat: t(
      'Toit solaire : TVA à 20 % retenue par défaut. Le taux de 5,5 % ne vaut que pour une installation de 9 kWc au plus qui remplit tous les critères réglementaires.',
    ),
    leadTime: t('Délai indicatif : pose en 1 à 2 jours, hors délai de fabrication et de dossier en mairie.'),
    internalNoSolarModule: t(
      "Carport solaire : le module photovoltaïque n'est pas encore branché, aucune production n'est estimée. Le toit solaire est chiffré au m² à partir de la grille.",
    ),
    internalSnowWindDefault: (department: string) =>
      t(`Majoration neige et vent : aucune valeur propre au département ${department} dans la grille, valeur par défaut appliquée.`),
  },

  veranda: {
    structure: (material: string, gamme: string) => t(`Véranda (structure ${material}, gamme ${gamme})`),
    structureDetail: (parts: string[]) => parts.join(t(' ; ')),
    roofCoefficient: (label: string, pct: number) => t(`toit ${label} : ${formatSignedPercent(pct)}`),
    glazingCoefficient: (label: string, pct: number) => t(`vitrage ${label} : ${formatSignedPercent(pct)}`),
    openings: (count: number, label: string) => t(`Ouvrants : ${plural(count, 'vantail', 'vantaux')} (${label})`),
    blinds: (count: number) => t(`Stores intérieurs manuels : ${plural(count, 'ouverture', 'ouvertures')}`),
    shutters: (count: number) => t(`Volets : ${plural(count, 'vantail', 'vantaux')}`),
    slab: 'Dalle isolée à créer',
    removal: "Dépose de l'ancienne véranda",
    roofRenovation: (label: string) => t(`Rénovation du toit (${label}), fourniture et pose`),
    leadTime: t("Délai indicatif : pose en 3 à 6 jours, après le délai d'instruction de votre dossier d'urbanisme."),
    vatSmallExtension: (surface: number, increasePct: number) =>
      t(`Surface créée de ${formatArea(surface)} (9 m² au plus) et augmentation de ${formatPercent(increasePct)} (10 % au plus) : taux réduit possible.`),
    vatLargeExtension: (surface: number, increasePct: number) =>
      t(`Surface créée de ${formatArea(surface)}, soit ${formatPercent(increasePct)} de surface en plus : au-delà de 9 m² ou de 10 %, la TVA est de 20 %.`),
  },

  cloture: {
    gateSupply: (style: string, opening: string, material: string, gamme: string) =>
      t(`Portail ${style.toLowerCase()}, ${opening.toLowerCase()}, ${material.toLowerCase()} (gamme ${gamme})`),
    gateDetail: (width: number) => t(`largeur ${formatLength(width)}, prix de référence pour 3,5 m`),
    gateLabor: 'Pose du portail',
    motorisation: 'Motorisation du portail, posée',
    accessory: (label: string) => t(`Accessoire : ${label}`),
    wicket: 'Portillon',
    pillars: 'Création de deux piliers',
    electricity: 'Alimentation électrique du portail',
    fenceSupply: (label: string) => t(`Clôture : ${label}`),
    fenceDetail: (height: number) => t(`hauteur ${formatLength(height)}`),
    fenceLabor: 'Pose de la clôture',
    foundations: 'Fondations des poteaux',
    urbanismAlert: t(
      'Une DP peut être exigée par le PLU, en secteur protégé ou sur délibération de la commune ; hauteur souvent limitée à 1,60–2,00 m. À confirmer auprès de votre mairie (PLU).',
    ),
    urbanismTitle: t('Déclaration préalable possible, à confirmer auprès de votre mairie (PLU)'),
  },

  terrasse: {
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
  },

  piscine: {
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
    safetyReminder: t(
      "Obligation légale : une piscine enterrée ou semi-enterrée non close doit être équipée d'au moins un dispositif de sécurité normalisé (barrière, alarme, couverture ou abri). À défaut, le propriétaire s'expose à une amende pouvant atteindre 45 000 €. Le constructeur ou l'installateur remet une note technique sur le dispositif retenu.",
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
    derived: {
      surface: 'Surface du bassin',
      volume: "Volume d'eau",
      deck: 'Surface de plage',
    },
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

/** Applique `typo()` à toutes les chaînes, y compris celles que renvoient les fonctions. */
function withTypography<T>(node: T): T {
  if (typeof node === 'string') return typo(node) as T;
  if (typeof node === 'function') {
    const fn = node as unknown as (...args: unknown[]) => unknown;
    return ((...args: unknown[]) => withTypography(fn(...args))) as unknown as T;
  }
  if (node !== null && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node)) out[key] = withTypography(value);
    return out as T;
  }
  return node;
}

export const fr = withTypography(strings);

function formatSignedPercent(fraction: number): string {
  return `${fraction > 0 ? '+' : ''}${formatPercent(fraction)}`;
}

export type FrenchStrings = typeof fr;
