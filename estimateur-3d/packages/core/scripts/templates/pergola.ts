import type { TradeTemplate } from '../../src/schema';
import {
  SOURCES,
  TEMPLATE_VERSION,
  contactField,
  delaiField,
  direct,
  fieldMap,
  fromTTC,
  gammeField,
  logementField,
  option,
  postcodeField,
  ralField,
  uncosted,
  zoneUrbaineField,
} from './shared';

const E = SOURCES.estimPro;
const tiers = ['essentiel', 'confort', 'premium'] as const;

function estimProTiers(prefix: string, label: string, values: [number, number, number]) {
  return Object.fromEntries(
    tiers.map((tier, index) => [
      `${prefix}.${tier}`,
      fromTTC(values[index] ?? 0, 0.1, '€/m²', E, `${label} ${values.join(' / ')} €/m² TTC en éco / milieu / premium`),
    ]),
  );
}

/** (J) info.fr donne une seule fourchette posée pour la toile : elle est découpée en trois tiers, un par gamme. */
function toileTiers() {
  const bounds: [number, number][] = [
    [330, 640],
    [640, 950],
    [950, 1260],
  ];
  return Object.fromEntries(
    tiers.map((tier, index) => [
      `base.toile-retractable.${tier}`,
      fromTTC(
        bounds[index] ?? [0, 0],
        0.2,
        '€/m²',
        SOURCES.infoFrPergola,
        'toile 330–1 260 €/m² posé TTC, fourchette découpée en trois tiers (J), prix posé repris comme prix de fourniture',
      ),
    ]),
  );
}

export const pergolaTemplate: TradeTemplate = {
  id: 'pergola',
  version: TEMPLATE_VERSION,
  family: 'exterieur',
  label: 'Pergola',
  steps: [
    { id: 'modele', title: 'Votre pergola', cta: 'Choisir les dimensions', fields: ['type', 'implantation'] },
    { id: 'dimensions', title: 'Les dimensions', cta: 'Choisir la gamme et la couleur', fields: ['largeur', 'avancee', 'hauteur'] },
    { id: 'finitions', title: 'Gamme et couleur', cta: 'Ajouter les fermetures et les options', fields: ['gamme', 'ral'] },
    { id: 'equipements', title: 'Fermetures, options et sol', cta: 'Préciser mon projet', fields: ['cotesFermes', 'fermeture', 'options', 'sol'] },
    { id: 'projet', title: 'Votre projet', cta: 'Voir mon prix', fields: ['cp', 'zoneUrbaine', 'logementPlus2Ans', 'delai'] },
    { id: 'coordonnees', title: 'Vos coordonnées', cta: 'Recevoir mon estimation détaillée', fields: ['contact'] },
  ],
  fields: fieldMap([
    {
      id: 'type',
      type: 'cards',
      label: 'Quel type de pergola ?',
      required: true,
      options: [
        option('bioclimatique', 'Bioclimatique alu'),
        option('alu-toit-fixe', 'Alu à toit fixe'),
        option('toile-retractable', 'Toile rétractable'),
        option('bois', 'Bois'),
      ],
      default: 'bioclimatique',
      affects: ['price', 'scene'],
    },
    {
      id: 'implantation',
      type: 'cards',
      label: 'Quelle implantation ?',
      required: true,
      options: [option('adossee', 'Adossée à la maison'), option('autoportee', 'Autoportée')],
      default: 'adossee',
      affects: ['price', 'scene', 'legal'],
    },
    { id: 'largeur', type: 'slider', label: 'Largeur', required: true, min: 2, max: 7, step: 0.1, unit: 'm', default: 4, affects: ['price', 'scene', 'legal'] },
    { id: 'avancee', type: 'slider', label: 'Avancée', required: true, min: 2, max: 6, step: 0.1, unit: 'm', default: 3.5, affects: ['price', 'scene', 'legal'] },
    {
      id: 'hauteur',
      type: 'slider',
      label: 'Hauteur',
      help: 'Sert au rendu 3D et au calcul des fermetures.',
      required: true,
      min: 2.2,
      max: 3.2,
      step: 0.1,
      unit: 'm',
      default: 2.5,
      affects: ['price', 'scene'],
    },
    gammeField(),
    ralField({ affects: ['price', 'scene'] }),
    {
      id: 'cotesFermes',
      type: 'stepper',
      label: 'Combien de côtés souhaitez-vous fermer ?',
      help: 'Les côtés latéraux sont fermés en premier, puis la façade.',
      required: true,
      min: 0,
      max: 3,
      step: 1,
      default: 0,
      affects: ['price', 'scene', 'vat'],
    },
    {
      id: 'fermeture',
      type: 'cards',
      label: 'Quelle fermeture pour ces côtés ?',
      required: true,
      options: [
        option('aucune', 'Aucune'),
        option('store-zip', 'Store zip'),
        option('vitrage-coulissant', 'Panneau vitré coulissant'),
        option('claustra', 'Claustra'),
      ],
      default: 'aucune',
      visibleIf: { field: 'cotesFermes', op: 'gte', value: 1 },
      affects: ['price', 'scene', 'vat'],
    },
    {
      id: 'options',
      type: 'cards-multi',
      label: 'Quelles options ?',
      required: false,
      options: [
        option('led', 'LED dans les lames'),
        option('capteurs-pluie-vent', 'Capteurs pluie et vent'),
        option('chauffage-infrarouge', 'Chauffage infrarouge'),
        option('motorisation-connectee', 'Motorisation connectée'),
      ],
      default: [],
      affects: ['price', 'scene'],
    },
    {
      id: 'sol',
      type: 'cards',
      label: 'Sur quel sol ?',
      required: true,
      options: [option('existant', 'Sol existant'), option('plots-beton', 'Plots béton'), option('dalle', 'Dalle à créer')],
      default: 'existant',
      affects: ['price', 'scene'],
    },
    postcodeField(),
    zoneUrbaineField(),
    logementField(),
    delaiField(),
    contactField(),
  ]),
  pricingModule: 'pergola',
  vatRules: [
    {
      id: 'pergola-avancee-de-toit',
      label: 'pergola non close, assimilée à une avancée de toit : 10 % si le logement est achevé depuis plus de 2 ans, 20 % sinon',
      rate: 0.1,
      when: { field: 'logementPlus2Ans', op: 'eq', value: true },
      otherwise: 0.2,
      source: SOURCES.bofipAnnexe,
    },
    {
      id: 'pergola-espace-clos',
      label: 'pergola dont les fermetures vitrées closent l\'espace : 20 %',
      rate: 0.2,
      when: { field: 'logementPlus2Ans', op: 'eq', value: true },
      otherwise: 0.2,
      source: { ...SOURCES.brief, label: 'Brief Estimateurs 3D du 10/12/2026, règle (J) : tous les côtés ouverts fermés par du vitrage' },
    },
  ],
  outputs: ['price-range', 'breakdown', 'offers', 'urbanism', 'lead-time', 'booking'],
  scene: { family: 'frame', preset: 'pergola' },
  legalFlags: ['estimation-indicative', 'urbanisme', 'credit'],
  defaultGrid: {
    ...estimProTiers('base.bioclimatique', 'bioclimatique', [550, 800, 1400]),
    ...estimProTiers('base.alu-toit-fixe', 'alu', [280, 380, 550]),
    ...toileTiers(),
    ...estimProTiers('base.bois', 'bois', [200, 350, 600]),
    'majoration.autoportee': direct(
      18,
      '%',
      SOURCES.quelleEnergie,
      'adossée ~400–700 €/m², autoportée ~500–800 €/m² ; écart des milieux de fourchette (650 / 550), soit +18 % (J)',
    ),
    'majoration.ral-autre': direct(10, '%', E, 'thermolaquage RAL +10 %'),
    'fermeture.store-zip': fromTTC(
      1200,
      0.1,
      '€/m²',
      E,
      'stores ZIP 1 200 € TTC par face, ramenés au m² pour une face de référence de 4 m × 2,5 m, soit 10 m² (J)',
      10,
    ),
    'fermeture.vitrage-coulissant': uncosted('€/m²', 'les panneaux vitrés coulissants'),
    'fermeture.claustra': uncosted('€/m²', 'les claustras'),
    'option.led': fromTTC(650, 0.1, '€', E, 'LED 650 € TTC'),
    'option.capteurs-pluie-vent': fromTTC(550, 0.1, '€', E, 'capteurs 550 € TTC'),
    'option.chauffage-infrarouge': fromTTC(1200, 0.1, '€', E, 'chauffage infrarouge 1 200 € TTC'),
    'option.motorisation-connectee': fromTTC(850, 0.1, '€', E, 'motorisation 850 € TTC'),
    'sol.plots-beton': fromTTC(
      [300, 900],
      0.2,
      '€/m²',
      SOURCES.abcTravaux,
      'plots 300–900 € TTC pour environ 30 m², transposés du carport à la pergola (J)',
      30,
    ),
    'sol.dalle': fromTTC(110, 0.1, '€/m²', E, 'dalle béton 110 €/m² TTC'),
    'pose.forfait': direct(
      0,
      '€',
      SOURCES.quelleEnergie,
      'pose 500–1 500 € en standard : fourchette déjà couverte par 1 à 2 jours d\'équipe au taux horaire, forfait de déplacement laissé à 0, à calibrer',
    ),
    'pose.taux-horaire': direct(45, '€/h', SOURCES.infoFrMethode, '≈ 45 €/h en moyenne nationale (40 €/h dans le Cantal, 56 €/h à Paris), pris hors taxes (J)'),
    'minimum-facturation': direct(0, '€', SOURCES.brief, 'aucun minimum de facturation par défaut, à fixer avec le client'),
  },
};
