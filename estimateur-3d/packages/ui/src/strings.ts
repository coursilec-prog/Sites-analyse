/**
 * French strings of the interface. Written with plain spaces, then passed through the
 * typography helper of `@e3d/core` (non-breaking spaces before ; : ! ? and around units).
 * The engine strings (validation messages, notices, line labels) live in `@e3d/core`,
 * the legal texts in `@e3d/legal`: nothing is duplicated here.
 */
import { formatNumber, formatPercent, typo } from '@e3d/core';

const raw = {
  app: {
    tagline: 'Estimation en ligne',
    title: (trade: string) => `${trade} : estimation en ligne`,
    documentTitle: (trade: string, brand: string) => `${trade} : estimation en ligne | ${brand}`,
    description: (trade: string, brand: string) => `${trade} : configurez votre projet en 3D et obtenez une estimation indicative avec ${brand}.`,
    loading: 'Chargement de l\'estimateur…',
    noScript: (brand: string) => `Cet estimateur a besoin de JavaScript pour fonctionner. Vous pouvez contacter ${brand} directement.`,
  },

  header: {
    share: 'Copier le lien',
    shareDone: 'Lien copié',
    shareHint: 'Copier un lien vers cette configuration (sans vos coordonnées)',
    shareManual: 'Copie automatique impossible. Sélectionnez puis copiez ce lien :',
    shareField: 'Lien vers cette configuration',
    shareClose: 'Fermer',
    presentation: 'Mode présentation',
    presentationExit: 'Quitter la présentation',
    call: (phone: string) => `Appeler le ${phone}`,
  },

  steps: {
    navLabel: 'Étapes du parcours',
    position: (index: number, total: number) => `Étape ${index} sur ${total}`,
    back: 'Retour',
    goTo: (index: number, title: string) => `Revenir à l'étape ${index} : ${title}`,
    current: (index: number, title: string) => `Étape ${index} en cours : ${title}`,
    upcoming: (index: number, title: string) => `Étape ${index} à venir : ${title}`,
    errorSummary: (count: number) =>
      count > 1 ? `${count} réponses sont à compléter ou à corriger.` : 'Une réponse est à compléter ou à corriger.',
    result: 'Votre estimation',
  },

  fields: {
    yes: 'Oui',
    no: 'Non',
    optional: 'facultatif',
    multiHint: 'Plusieurs choix possibles.',
    decrease: 'Diminuer',
    increase: 'Augmenter',
    exactValue: (label: string) => `${label} : saisir une valeur exacte`,
    bounds: (min: number, max: number, unit: string) => `De ${formatNumber(min)} à ${formatNumber(max)} ${unit}`.trim(),
    selectPlaceholder: 'Choisir…',
    postcodeExample: 'Par exemple 69003',
    addLine: 'Ajouter une ligne',
    addRoom: 'Ajouter une pièce',
    remove: (label: string) => `Supprimer : ${label}`,
    lineLabel: 'Désignation',
    lineQuantity: 'Quantité',
    roomName: 'Nom de la pièce',
    roomArea: 'Surface (m²)',
    lineNumber: (index: number) => `Ligne ${index}`,
    roomNumber: (index: number) => `Pièce ${index}`,
    listEmpty: 'Aucun élément pour le moment.',
    addressSuggestions: 'Adresses suggérées',
    // Said where the address is typed, before anything is sent (also in the information on the data).
    addressService: "Pour vous suggérer des adresses, les caractères tapés sont envoyés au service public de géocodage de l'IGN (Géoplateforme).",
    addressCount: (count: number) =>
      count === 0 ? 'Aucune adresse suggérée.' : count === 1 ? 'Une adresse suggérée.' : `${count} adresses suggérées.`,
  },

  scene: {
    label: 'Aperçu de votre projet',
    loading: 'Chargement de la vue 3D…',
    hint: 'Faites glisser pour tourner autour du projet.',
    fallback: 'Vue 3D indisponible sur cet appareil : voici un schéma de votre projet.',
    lost: 'La vue 3D a été interrompue par votre appareil.',
    restart: 'Relancer la vue 3D',
    description: 'Description de la vue',
    indicative: 'Illustration indicative : dimensions et couleurs à confirmer lors de la visite.',
    indicativeProperty: "Illustration schématique tirée de vos réponses : elle ne reproduit pas l'aspect réel de votre bien.",
    viewsLabel: 'Angle de vue',
    views: { default: "Vue d'ensemble", top: 'Vue de dessus', front: 'Vue de face' },
    viewsShort: { default: 'Ensemble', top: 'Dessus', front: 'Face' },
  },

  result: {
    heading: 'Votre estimation',
    priceLabel: 'Estimation de votre projet, TTC',
    range: (low: string, high: string) => `${low} à ${high}`,
    rangeSpoken: (low: string, high: string) => `Estimation de votre projet : de ${low} à ${high} TTC.`,
    rangeBasis: (lowPct: number, highPct: number) =>
      `Fourchette de ${formatPercent(lowPct).replace('-', '−')} à +${formatPercent(highPct)} autour du montant calculé, arrondie à la centaine d'euros.`,
    quoteOnly: 'Sur devis',
    quoteOnlySpoken: 'Ce projet sera chiffré sur devis.',
    toContact: 'Recevoir cette estimation',
    /** Without the confirmation email (`leads.confirmationToProspect` off), nothing promises an email. */
    toContactNoEmail: 'Être recontacté',
    updated: 'Estimation mise à jour.',
    hiddenPrice: 'Votre projet est prêt',
    hiddenPriceText: (brand: string) =>
      `${brand} ne publie pas de prix en ligne : votre configuration lui sera transmise pour préparer votre rendez-vous.`,
    gated: 'Votre estimation est prête',
    gatedText: 'Indiquez vos coordonnées pour afficher votre estimation et la recevoir.',
    gatedTextNoEmail: 'Indiquez vos coordonnées pour afficher votre estimation.',
    unavailable: "Votre estimation n'a pas pu être calculée avec ces réponses. Vérifiez les étapes précédentes ou contactez directement l'entreprise.",

    breakdown: 'Détail de l\'estimation',
    breakdownCaption: 'Détail de l\'estimation par poste, hors taxes, TVA et toutes taxes comprises',
    item: 'Poste',
    ht: 'HT',
    vat: 'TVA',
    ttc: 'TTC',
    unpriced: 'sur devis',
    total: 'Total',
    totalNote: 'Montants arrondis à l\'euro. La fourchette affichée est établie autour de ce total calculé.',
    vatTotal: (rate: number) => `dont TVA à ${formatPercent(rate)}`,
    showBreakdown: 'Afficher le détail par poste',

    offers: 'Comparer les gammes',
    offersHint: 'Même projet, trois niveaux de gamme. Choisissez-en une pour mettre à jour votre configuration.',
    offerSelected: 'Sélectionnée',
    offerChoose: (label: string) => `Choisir la gamme ${label}`,
    offerQuoteOnly: 'Sur devis',
    offerPick: 'Choisir',

    urbanism: "Formalités d'urbanisme",
    source: 'Source',
    leadTime: 'Délai',
    separate: 'À prévoir en plus',
    separateAmount: 'Montant estimé',
    separateUnknown: 'Montant non chiffré',
    assumptions: 'Hypothèses retenues',
    notices: 'À savoir',
    booking: 'Prendre rendez-vous',
    bookingText: (brand: string) => `Vous préférez en parler directement ? Réservez un créneau avec ${brand}.`,
    newTab: '(nouvel onglet)',
    summary: 'Votre configuration',
    edit: 'Modifier mon projet',
  },

  /** Immobilier: the result is the value of the property, without VAT. */
  valuation: {
    priceLabel: 'Estimation de la valeur de votre bien',
    rangeSpoken: (low: string, high: string) => `Estimation de la valeur de votre bien : de ${low} à ${high}.`,
    visitNeeded: 'À estimer lors d\'une visite',
    visitNeededSpoken: 'Votre bien sera estimé lors d\'une visite.',
    perSqm: (central: string) => `Soit environ ${central} le m²`,
    confidence: 'Indice de confiance',
    confidenceLevels: { elevee: 'élevé', moyenne: 'moyen', faible: 'faible' },
    confidenceHelp: {
      elevee: 'De nombreuses ventes comparables, à des prix proches les uns des autres.',
      moyenne: 'Des ventes comparables moins nombreuses ou des prix plus dispersés.',
      faible: 'Peu de ventes comparables ou des prix très dispersés : la visite d\'un conseiller est conseillée.',
    },
    market: 'Les ventes de votre secteur',
    sector: 'Secteur',
    sales: 'Ventes retenues',
    salesValue: (count: number, type: 'maison' | 'appartement') =>
      `${formatNumber(count)} ventes ${type === 'maison' ? 'de maisons' : 'd\'appartements'}`,
    period: 'Période',
    periodValue: (from: string, to: string) => `du ${from} au ${to}`,
    salesPerSqm: 'Prix au m² constatés',
    salesPerSqmValue: (p25: string, p50: string, p75: string) => `médiane ${p50} ; la moitié des ventes entre ${p25} et ${p75}`,
    trend: 'Évolution de la médiane',
    trendValue: (change: string, from: number, to: number) => `${change} entre ${from} et ${to}`,
    notUpdated: 'Prix des ventes de la période, sans actualisation.',
    adjustments: 'Le calcul pas à pas',
    start: 'Point de départ',
    startValue: (perSqm: string, reference: string) => `${perSqm} le m², prix médian des ventes du secteur ramenées à un bien de ${reference}`,
    referenceHouse: (surface: string, land: string) => `${surface} sur ${land} de terrain`,
    estimatedPerSqm: 'Prix au m² estimé',
    noAdjustment: 'Votre bien correspond au bien de référence du secteur : aucun ajustement.',
    effectNegligible: 'effet négligeable',
    dvf: 'mesuré sur les ventes du secteur',
    visit: 'Affiner avec une visite',
    visitText: (brand: string) =>
      `Une estimation en ligne ne voit ni la luminosité, ni le vis-à-vis, ni l'état réel du bien. Lors d'une visite, ${brand} peut l'estimer sur place.`,
    visitCta: 'Demander une visite',
    printTitle: 'Estimation de la valeur du bien',
  },

  contact: {
    firstName: 'Prénom',
    lastName: 'Nom',
    email: 'Email',
    phone: 'Téléphone',
    message: 'Message',
    reachHint: 'Indiquez un email ou un numéro de téléphone : un seul suffit.',
    messageHint: 'Précisions utiles : accès au chantier, contraintes, questions.',
    messageHintProperty: 'Précisions utiles : vos disponibilités pour une visite, vos questions.',
    consents: 'Vos choix',
    requiredMark: 'obligatoire',
    consentRequired: 'Cochez cette case pour envoyer votre demande.',
    honeypot: 'Ne remplissez pas ce champ',
    antiRobot: 'Vérification anti-robot',
    antiRobotLoading: 'Vérification anti-robot en cours de chargement…',
    antiRobotError: "La vérification anti-robot n'a pas pu se charger. Vérifiez votre connexion ou un éventuel bloqueur, puis réessayez.",
    antiRobotRetry: 'Recharger la vérification',
    sending: 'Envoi en cours…',
    sendingLong: "L'envoi prend plus de temps que prévu, merci de patienter…",
    errorSummary: 'Le formulaire contient des erreurs.',
  },

  failure: {
    title: "Votre demande n'a pas pu être envoyée",
    kept: 'Vos réponses sont conservées : vous pouvez réessayer sans rien ressaisir.',
    retry: 'Réessayer',
    direct: (brand: string) => `Vous pouvez aussi contacter directement ${brand} :`,
    reasons: {
      network: 'La connexion a été interrompue avant la fin de l\'envoi.',
      timeout: "Le serveur n'a pas répondu à temps.",
      'delivery-failed': "Le service d'envoi est momentanément indisponible.",
      server: 'Le serveur a rencontré une erreur.',
      'bad-response': "Le serveur a renvoyé une réponse inattendue : l'envoi n'est pas confirmé.",
      invalid: "Certaines informations n'ont pas été acceptées. Vérifiez vos coordonnées, puis réessayez.",
      forbidden: "La vérification anti-robot n'a pas abouti. Recommencez-la, puis réessayez.",
      spam: "L'envoi a été refusé par la protection anti-robot. Patientez quelques secondes, puis réessayez.",
      turnstile: "La vérification anti-robot n'a pas abouti. Recommencez-la, puis réessayez.",
      build: "Votre demande n'a pas pu être préparée. Vérifiez vos coordonnées, puis réessayez.",
    },
  },

  success: {
    title: 'Votre demande est bien envoyée',
    text: (brand: string) => `Votre demande et votre configuration ont été transmises à ${brand}.`,
    reference: 'Référence de votre demande',
    referenceHint: 'Conservez-la pour vos échanges avec l\'entreprise.',
    print: 'Imprimer ou enregistrer le récapitulatif',
    share: 'Copier le lien de ma configuration',
  },

  print: {
    button: 'Imprimer le récapitulatif',
    date: (date: string) => `Établie le ${date}`,
    reference: (reference: string) => `Référence : ${reference}`,
    configuration: 'Votre configuration',
    view: 'Vue du projet',
    viewAlt: 'Vue 3D du projet configuré',
    estimate: 'Estimation',
    preparing: 'Préparation du récapitulatif…',
  },

  presentation: {
    title: 'Mode présentation',
    price: 'Estimation',
    steps: 'Réglages',
  },

  /** Prospect demonstration (`demo` of the app): a mock-up that sends nothing. */
  demo: {
    bannerLabel: 'Maquette de démonstration',
    formNotice:
      "Démonstration : ce formulaire n'envoie rien. Dans l'estimateur en service, la demande et la configuration choisie arrivent directement à l'entreprise.",
    formDone: "Démonstration : rien n'a été envoyé. Dans l'estimateur en service, cette demande serait maintenant transmise à l'entreprise.",
    footer: "Maquette de démonstration non contractuelle. Les informations saisies restent dans votre navigateur : rien n'est envoyé ni enregistré.",
    editor: (editor: string) => `Maquette réalisée par ${editor}.`,
    expiredTitle: 'Démonstration expirée',
    expiredText: "Cette maquette n'est plus disponible.",
  },

  footer: {
    legalNotice: 'Mentions légales',
    privacy: 'Politique de confidentialité',
    siret: (siret: string) => `SIRET ${siret}`,
    insurance: (insurer: string) => `Assurance : ${insurer}`,
    policy: (policy: string) => `contrat ${policy}`,
    rge: (domains: string) => `Qualification RGE : ${domains}`,
    rgeUntil: (date: string) => `valable jusqu'au ${date}`,
    labels: 'Labels',
    poweredBy: 'Réalisé avec Estimateur 3D',
    nav: 'Informations légales',
  },
};

/** Applies the French typography to every string, including those returned by functions. */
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

export const ui = withTypography(raw);

export type UiStrings = typeof ui;
