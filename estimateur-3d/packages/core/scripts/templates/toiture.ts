/**
 * Template « Toiture et couverture » (famille Bâti).
 * (J) Les prix de couverture des sources sont lus TTC à 10 %, le taux de la rénovation d'un logement
 * de plus de 2 ans ; le sarking TTC à 5,5 % ; l'isolation sous rampants est donnée hors taxes.
 */
import type { AidTable, ClientConfig, Condition, PriceEntry, Source, TradeTemplate } from '../../src/schema';
import { ENERGY_SOURCES } from './energie';
import {
  BRIEF_DATE,
  SOURCES,
  TEMPLATE_VERSION,
  contactField,
  delaiField,
  demoClient,
  direct,
  fieldMap,
  fromTTC,
  gammeField,
  logementField,
  option,
  postcodeField,
  uncosted,
} from './shared';

const ABC: Source = {
  label: 'abctravaux, prix du m² de toiture (mis à jour le 07/12/2026, lu TTC à 10 %)',
  url: 'https://abctravaux.org/prix-m2-toiture/',
  date: '2026-12-07',
};
const INFO_FR: Source = {
  label: 'info.fr, toiture et charpente (mis à jour le 22/10/2026, lu TTC à 10 %)',
  url: 'https://info.fr/toiture-et-charpente/',
  date: '2026-10-22',
};
const SAINT_GOBAIN: Source = {
  label: 'La Maison Saint-Gobain, prix d’un nettoyage de toiture (mis à jour le 10/03/2026, TTC)',
  url: 'https://www.lamaisonsaintgobain.fr/guides-travaux/toiture-charpente/prix-nettoyage-toiture-m2',
  date: '2026-03-10',
};
const SELECTRA_CEE: Source = {
  label: 'Selectra, travaux sortis de MaPrimeRénov’ et prime CEE (19/09/2026)',
  url: 'https://selectra.info/energie/actualites/marche/travaux-hors-maprimerenov-2026-prime-cee',
  date: '2026-09-19',
};

const tiers = ['essentiel', 'confort', 'premium'] as const;
const heavyWorks: Condition = { field: 'travaux', op: 'in', value: ['refection', 'refection-sarking', 'charpente-couverture'] };
const sized: Condition = { field: 'travaux', op: 'neq', value: 'reparation' };
const pitched: Condition = { field: 'forme', op: 'neq', value: 'plat' };
const logementPlus2Ans: Condition = { field: 'logementPlus2Ans', op: 'eq', value: true };

const m2 = (value: number | [number, number], source: Source, detail: string): PriceEntry => fromTTC(value, 0.1, '€/m²', source, detail);

/** Couverture posée : un prix par gamme (info.fr, essentiel / confort / haut de gamme). */
function infoFrTiers(material: string, label: string, values: [number, number, number]): Record<string, PriceEntry> {
  return Object.fromEntries(
    tiers.map((tier, index) => [
      `couverture.${material}.${tier}`,
      m2(values[index] ?? 0, INFO_FR, `${label} fourni et posé ${values.join(' / ')} €/m² en essentiel / confort / haut de gamme`),
    ]),
  );
}

/** (J) Le shingle n'a qu'une fourchette (abctravaux) : elle est découpée en trois tiers, un par gamme. */
function shingleTiers(): Record<string, PriceEntry> {
  const bounds: [number, number][] = [
    [60, 73],
    [73, 87],
    [87, 100],
  ];
  return Object.fromEntries(
    tiers.map((tier, index) => [`couverture.shingle.${tier}`, m2(bounds[index] ?? [0, 0], ABC, 'shingle posé 60–100 €/m², fourchette découpée en trois tiers')]),
  );
}

/**
 * Prime CEE d'isolation de combles ou de toiture, en € par m² isolé selon la zone climatique.
 * Zone H1 : montant de Selectra. Zones H2 et H3 : volumes d'Hellio valorisés au même prix du MWh cumac.
 * Fiche abrogée au 01/05/2027 : opérations engagées jusqu'au 30/04/2027.
 */
export function ceeToitureTable(): AidTable {
  return {
    id: 'cee-isolation-toiture',
    label: 'Prime CEE, isolation de combles ou de toiture (fiche BAR-EN-101)',
    authority: 'Fournisseurs d’énergie (certificats d’économies d’énergie)',
    amounts: { H1: 14.81, H2: 12.19, H3: 8.01 },
    conditions: [
      'Logement achevé depuis plus de 2 ans.',
      'R ≥ 7 m².K/W en combles perdus, R ≥ 6 m².K/W en rampants.',
      'Entreprise RGE.',
      'Visite avant le devis ; 7 jours francs entre l’acceptation du devis et la pose.',
    ],
    validFrom: '2026-09-19',
    validUntil: '2027-04-30',
    source: {
      ...SELECTRA_CEE,
      label:
        'Selectra (19/09/2026) : 1 700 kWh cumac par m² en zone H1 à 8,71 € le MWh cumac, soit environ 14,81 € par m² ; Hellio (30/11/2026) : 1 400 kWh cumac par m² en H2 et 920 en H3, valorisés au même prix (12,19 et 8,01 € par m²)',
    },
  };
}

export const toitureTemplate: TradeTemplate = {
  id: 'toiture',
  version: TEMPLATE_VERSION,
  family: 'bati',
  label: 'Toiture et couverture',
  steps: [
    { id: 'travaux', title: 'Vos travaux de toiture', cta: 'Préciser la surface', fields: ['travaux', 'forme'] },
    { id: 'surface', title: 'La surface du toit', cta: 'Choisir la couverture', fields: ['modeSurface', 'surfaceSol', 'pente', 'surfaceToit'] },
    { id: 'couverture', title: 'Couverture et ouvertures', cta: 'Préciser le chantier', fields: ['materiau', 'gamme', 'fenetresToit', 'lucarnes', 'cheminees'] },
    { id: 'chantier', title: 'Isolation et chantier', cta: 'Préciser ma situation', fields: ['isolation', 'zinguerie', 'niveaux', 'fibrocimentAvant1997'] },
    { id: 'situation', title: 'Votre situation', cta: 'Voir mon prix', fields: ['cp', 'logementPlus2Ans', 'residencePrincipale', 'delai'] },
    { id: 'coordonnees', title: 'Vos coordonnées', cta: 'Recevoir mon estimation détaillée', fields: ['contact'] },
  ],
  fields: fieldMap([
    {
      id: 'travaux',
      type: 'cards',
      label: 'Quels travaux envisagez-vous ?',
      required: true,
      options: [
        option('reparation', 'Réparation ou fuite'),
        option('refection', 'Réfection de la couverture'),
        option('refection-sarking', "Réfection et isolation par l'extérieur (sarking)"),
        option('charpente-couverture', 'Charpente et couverture'),
        option('nettoyage', 'Nettoyage et traitement'),
      ],
      default: 'refection',
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: 'forme',
      type: 'cards',
      label: 'Quelle est la forme du toit ?',
      required: true,
      options: [
        option('deux-pans', 'Deux pans'),
        option('quatre-pans', 'Quatre pans (croupes)'),
        option('monopente', 'Monopente'),
        option('plat', 'Toit plat'),
        option('complexe', 'Forme complexe', 'Noues, décrochements'),
      ],
      default: 'deux-pans',
      affects: ['price', 'scene'],
    },
    {
      id: 'modeSurface',
      type: 'cards',
      label: 'Quelle surface connaissez-vous ?',
      required: true,
      options: [option('sol', 'La surface au sol de la maison'), option('toit', 'La surface du toit')],
      default: 'sol',
      visibleIf: sized,
      affects: ['price'],
    },
    {
      id: 'surfaceSol',
      type: 'slider',
      label: 'Surface au sol couverte par le toit',
      help: 'La surface du toit est calculée depuis la pente, débords compris.',
      required: true,
      min: 40,
      max: 300,
      step: 5,
      unit: 'm²',
      default: 100,
      visibleIf: { all: [sized, { field: 'modeSurface', op: 'eq', value: 'sol' }] },
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: 'pente',
      type: 'cards',
      label: 'Quelle est la pente du toit ?',
      required: true,
      options: [option('faible', 'Faible', 'Environ 20°'), option('moyenne', 'Moyenne', 'Environ 35°'), option('forte', 'Forte', 'Environ 45°')],
      default: 'moyenne',
      visibleIf: { all: [sized, pitched] },
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: 'surfaceToit',
      type: 'slider',
      label: 'Surface du toit',
      help: 'Surface de couverture, tous pans compris.',
      required: true,
      min: 20,
      max: 600,
      step: 1,
      unit: 'm²',
      default: 130,
      visibleIf: { all: [sized, { field: 'modeSurface', op: 'eq', value: 'toit' }] },
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: 'materiau',
      type: 'cards',
      label: 'Quelle couverture ?',
      required: true,
      options: [
        option('tuile-beton', 'Tuile béton'),
        option('tuile-terre-cuite', 'Tuile terre cuite'),
        option('ardoise', 'Ardoise naturelle'),
        option('zinc-bac-acier', 'Zinc ou bac acier'),
        option('shingle', 'Shingle'),
      ],
      default: 'tuile-terre-cuite',
      visibleIf: pitched,
      affects: ['price', 'scene'],
    },
    gammeField({ visibleIf: { all: [heavyWorks, pitched] } }),
    {
      id: 'fenetresToit',
      type: 'stepper',
      label: 'Combien de fenêtres de toit ?',
      required: true,
      min: 0,
      max: 10,
      step: 1,
      default: 0,
      visibleIf: heavyWorks,
      affects: ['price', 'scene'],
    },
    {
      id: 'lucarnes',
      type: 'stepper',
      label: 'Combien de lucarnes ?',
      required: true,
      min: 0,
      max: 6,
      step: 1,
      default: 0,
      visibleIf: { all: [heavyWorks, pitched] },
      affects: ['price', 'scene'],
    },
    {
      id: 'cheminees',
      type: 'stepper',
      label: 'Combien de cheminées ?',
      required: true,
      min: 0,
      max: 4,
      step: 1,
      default: 0,
      visibleIf: heavyWorks,
      affects: ['price', 'scene'],
    },
    {
      id: 'isolation',
      type: 'cards',
      label: 'Voulez-vous isoler la toiture ?',
      help: "L'isolation peut ouvrir droit à une prime énergie, sous conditions.",
      required: true,
      options: [option('aucune', 'Pas d’isolation'), option('sarking', "Par l'extérieur (sarking)"), option('sous-rampants', 'Sous rampants')],
      default: 'sous-rampants',
      visibleIf: { all: [{ field: 'travaux', op: 'in', value: ['refection', 'charpente-couverture'] }, pitched] },
      affects: ['price', 'scene', 'vat', 'aids'],
    },
    {
      id: 'zinguerie',
      type: 'toggle',
      label: 'Refaire la zinguerie (gouttières et descentes) ?',
      help: 'Le linéaire est estimé depuis le périmètre du toit.',
      required: false,
      default: true,
      visibleIf: heavyWorks,
      affects: ['price', 'scene'],
    },
    {
      id: 'niveaux',
      type: 'cards',
      label: 'Combien de niveaux a la maison ?',
      help: "Sert à prévoir l'échafaudage.",
      required: true,
      options: [option('plain-pied', 'Plain-pied'), option('r1', 'Un étage (R+1)'), option('r2', 'Deux étages (R+2)')],
      default: 'r1',
      affects: ['price', 'scene'],
    },
    {
      id: 'fibrocimentAvant1997',
      type: 'cards',
      label: 'La couverture actuelle est-elle en fibrociment posé avant 1997 ?',
      help: "Ce n'est pas un prix : un fibrociment ancien peut contenir de l'amiante.",
      required: true,
      options: [option('oui', 'Oui'), option('non', 'Non'), option('ne-sait-pas', 'Je ne sais pas')],
      affects: ['legal'],
    },
    postcodeField('Sert à vérifier la zone d’intervention, à ajuster le prix et à situer la zone climatique.'),
    logementField(),
    {
      id: 'residencePrincipale',
      type: 'toggle',
      label: "S'agit-il de votre résidence principale ?",
      help: "L'éco-prêt à taux zéro est réservé à la résidence principale.",
      required: true,
      affects: ['aids'],
    },
    delaiField(),
    contactField(),
  ]),
  pricingModule: 'toiture',
  vatRules: [
    {
      id: 'toiture-renovation',
      label: 'travaux de couverture et de charpente : 10 % si le logement est achevé depuis plus de 2 ans, 20 % sinon',
      rate: 0.1,
      when: logementPlus2Ans,
      otherwise: 0.2,
      source: SOURCES.bofipTauxReduit,
    },
    {
      id: 'toiture-isolation',
      label: "isolation de la toiture : 5,5 % si le logement est achevé depuis plus de 2 ans, 20 % sinon",
      rate: 0.055,
      when: logementPlus2Ans,
      otherwise: 0.2,
      source: ENERGY_SOURCES.bofipEnergie,
    },
  ],
  outputs: ['price-range', 'breakdown', 'offers', 'aids', 'notices', 'booking'],
  scene: { family: 'roof', preset: 'toiture' },
  legalFlags: ['estimation-indicative', 'france-renov', 'demarchage-interdit', 'aides-datees', 'rge', 'opt-in-telephone'],
  defaultGrid: {
    ...infoFrTiers('tuile-beton', 'tuile béton', [60, 80, 105]),
    ...infoFrTiers('tuile-terre-cuite', 'tuile terre cuite', [75, 100, 140]),
    ...infoFrTiers('ardoise', 'ardoise naturelle', [110, 150, 220]),
    ...infoFrTiers('zinc-bac-acier', 'zinc ou bac acier', [75, 110, 165]),
    ...shingleTiers(),
    'couverture.toit-plat': m2([100, 230], ABC, 'toit plat posé 100–230 €/m²'),
    depose: m2([15, 30], ABC, 'dépose de couverture 15–30 €/m² (repère Travaux.com du 21/08/2026)'),
    'ecran-sous-toiture': m2([5, 20], ABC, 'écran de sous-toiture 5–20 €/m² (repère Travaux.com du 21/08/2026)'),
    'charpente.remplacement': m2([80, 200], ABC, 'remplacement de charpente 80–200 €/m² (repère Prix-pose du 07/03/2025)'),
    'isolation.sarking': fromTTC([120, 280], 0.055, '€/m²', ABC, 'sarking 120–280 €/m² TTC à 5,5 % (repère Habitatpresto de février 2025)'),
    'isolation.sous-rampants': direct([20, 60], '€/m²', ABC, 'isolation sous rampants 20–60 € HT/m² (repère Prix-travaux-m2 de mai 2026)'),
    'coef.forme.quatre-pans': direct([12, 25], '%', INFO_FR, 'forme complexe (croupes, noues, lucarnes) +12 à 25 %'),
    'coef.forme.complexe': direct([12, 25], '%', INFO_FR, 'forme complexe (croupes, noues, lucarnes) +12 à 25 %'),
    echafaudage: m2([10, 15], ABC, 'échafaudage 10–15 €/m² (repère Travaux.com du 21/08/2026)'),
    'coef.niveaux.r1': uncosted('%', "l'effet d'un étage sur l'échafaudage (coefficient neutre)"),
    'coef.niveaux.r2': uncosted('%', "l'effet de deux étages sur l'échafaudage (coefficient neutre)"),
    'zinguerie.gouttiere': fromTTC([42, 85], 0.1, '€/ml', ABC, 'gouttière zinc 42–85 €/ml (repère Renovbox 2026)'),
    'singularite.fenetre-de-toit': uncosted('€/u', 'une fenêtre de toit posée'),
    'singularite.lucarne': uncosted('€/u', 'une lucarne'),
    'singularite.cheminee': uncosted('€/u', "les abergements et solins d'une cheminée"),
    'reparation.forfait': fromTTC([900, 3300], 0.1, '€', INFO_FR, 'réparation de toiture 900–3 300 €'),
    'nettoyage.traitement': m2([35, 45], SAINT_GOBAIN, 'nettoyage, démoussage et traitement hydrofuge 35–45 €/m²'),
    'minimum-facturation': direct(0, '€', SOURCES.brief, 'aucun minimum de facturation par défaut, à fixer avec le client'),
  },
  defaultAids: [ceeToitureTable()],
};

/** Démonstration : un lot isolation est proposé, le bandeau France Rénov' est donc affiché. */
export function toitureDemoClient(): ClientConfig {
  const client = demoClient('toiture');
  return { ...client, flags: { ...client.flags, franceRenov: true }, dates: { gridValidFrom: BRIEF_DATE, reviewedAt: BRIEF_DATE } };
}
