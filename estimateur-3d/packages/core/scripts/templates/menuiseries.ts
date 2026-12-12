/**
 * Template « menuiseries » (métier 9) : fenêtres, portes-fenêtres, baies, portes d'entrée, volets.
 * Prix posés info.fr (TTC à 10 %, fenêtre PVC 120 × 135 cm en rénovation) convertis en HT ;
 * fourchette = gamme essentiel à haut de gamme. Pose en rénovation et en neuf : Hello Watt ;
 * porte d'entrée : guide info.fr ; volets : abctravaux.
 * (J) Taux de TVA des sources sans mention : celui des prix posés info.fr (10 %) est retenu.
 * (J) Drapeaux « probables » retenus : aides datées, RGE, France Rénov' et démarchage interdit
 * (remplacement de fenêtres = travaux d'isolation ; la case téléphone devient une demande de rappel).
 */
import { JOINERY_GRID, JOINERY_SPECS, JOINERY_VAT } from '../../src/trades/menuiseries';
import type { FieldDef, TradeTemplate } from '../../src/schema';
import { anahCeilings2026, foyerField, residencePrincipaleField } from './energie';
import { ceeFenetres, ecoPtz, INTERIOR_SOURCES, trancheRevenusField } from './interieur';
import { contactField, delaiField, fieldMap, fromTTC, logementField, option, postcodeField, TEMPLATE_VERSION, uncosted } from './shared';

const F = INTERIOR_SOURCES.infoFrFenetres;
const HW = INTERIOR_SOURCES.helloWatt;
const PORTE = INTERIOR_SOURCES.infoFrPorte;
const VOLETS = INTERIOR_SOURCES.abcVolets;

const FORMAT_LABELS: Record<string, string> = {
  '60x100': '60 × 100 cm (petite fenêtre)',
  '115x100': '115 × 100 cm',
  '135x120': '135 × 120 cm',
  '120x215': '120 × 215 cm (2 vantaux)',
  '240x215': '240 × 215 cm',
  'sur-mesure': 'Sur mesure',
};

const OPENINGS = [
  option('battant', 'À la française (battant)'),
  option('oscillo-battant', 'Oscillo-battant'),
  option('coulissant', 'Coulissant'),
  option('fixe', 'Fixe'),
  option('galandage', 'À galandage'),
];

/** Champs d'un produit vitré : quantité, format, dimensions sur mesure, ouvrant. */
function glazedFields(
  product: 'fenetre' | 'porte-fenetre' | 'baie-coulissante',
  names: { plural: string; quantity: number; opening: string },
): FieldDef[] {
  const spec = JOINERY_SPECS[product];
  const visibleIf = { field: 'produits', op: 'in' as const, value: [product] };
  const custom = { all: [visibleIf, { field: `${spec.prefix}Format`, op: 'eq' as const, value: 'sur-mesure' }] };
  return [
    {
      id: `${spec.prefix}Quantite`,
      type: 'stepper',
      label: `Combien de ${names.plural} ?`,
      required: true,
      min: 1,
      max: 20,
      step: 1,
      default: names.quantity,
      visibleIf,
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: `${spec.prefix}Format`,
      type: 'cards',
      label: 'Quel format, largeur × hauteur ?',
      help: 'Un ordre de grandeur suffit : les cotes exactes sont prises au métrage.',
      required: true,
      options: spec.formats.map((format) => option(format, FORMAT_LABELS[format] ?? format)),
      default: spec.formats[product === 'fenetre' ? 2 : 0],
      visibleIf,
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: `${spec.prefix}Largeur`,
      type: 'slider',
      label: 'Largeur',
      required: true,
      min: 40,
      max: 400,
      step: 5,
      unit: 'cm',
      default: spec.reference[0],
      visibleIf: custom,
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: `${spec.prefix}Hauteur`,
      type: 'slider',
      label: 'Hauteur',
      required: true,
      min: 40,
      max: 260,
      step: 5,
      unit: 'cm',
      default: spec.reference[1],
      visibleIf: custom,
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: `${spec.prefix}Ouvrant`,
      type: 'cards',
      label: 'Comment s’ouvrent-elles ?',
      required: true,
      options: OPENINGS,
      default: names.opening,
      visibleIf,
      affects: ['price', 'scene'],
    },
  ];
}

const productIn = (products: string[]) => ({ field: 'produits', op: 'in' as const, value: products });
const glazed = productIn(['fenetre', 'porte-fenetre', 'baie-coulissante']);
const singleGlazing = { field: 'vitrageActuel', op: 'eq' as const, value: 'simple' };

export const menuiseriesTemplate: TradeTemplate = {
  id: 'menuiseries',
  version: TEMPLATE_VERSION,
  family: 'interieur',
  label: 'Fenêtres, portes et volets',
  steps: [
    { id: 'produits', title: 'Votre projet', cta: 'Préciser les quantités', fields: ['produits'] },
    {
      id: 'fenetres',
      title: 'Vos fenêtres',
      cta: 'Valider les fenêtres',
      fields: ['fenetreQuantite', 'fenetreFormat', 'fenetreLargeur', 'fenetreHauteur', 'fenetreOuvrant'],
    },
    {
      id: 'portes-fenetres',
      title: 'Vos portes-fenêtres',
      cta: 'Valider les portes-fenêtres',
      fields: ['porteFenetreQuantite', 'porteFenetreFormat', 'porteFenetreLargeur', 'porteFenetreHauteur', 'porteFenetreOuvrant'],
    },
    { id: 'baies', title: 'Vos baies vitrées', cta: 'Valider les baies', fields: ['baieQuantite', 'baieFormat', 'baieLargeur', 'baieHauteur', 'baieOuvrant'] },
    { id: 'portes', title: 'Votre porte d’entrée', cta: 'Valider la porte', fields: ['porteEntreeQuantite'] },
    { id: 'volets-seuls', title: 'Vos volets roulants', cta: 'Valider les volets', fields: ['voletSeulQuantite', 'voletSeulFormat', 'voletManoeuvre'] },
    { id: 'finitions', title: 'Matériau et finitions', cta: 'Décrire la pose', fields: ['materiau', 'couleur', 'vitrage', 'volet'] },
    {
      id: 'pose',
      title: 'La pose',
      cta: 'Préciser votre situation',
      fields: ['pose', 'etage', 'vitrageActuel', 'logementPlus2Ans', 'residencePrincipale'],
    },
    { id: 'situation', title: 'Adresse et revenus', cta: 'Voir mon prix', fields: ['cp', 'foyer', 'trancheRevenus', 'delai'] },
    { id: 'coordonnees', title: 'Vos coordonnées', cta: 'Recevoir mon estimation détaillée', fields: ['contact'] },
  ],
  fields: fieldMap([
    {
      id: 'produits',
      type: 'cards-multi',
      label: 'Que souhaitez-vous remplacer ou installer ?',
      help: 'Plusieurs choix possibles.',
      required: true,
      options: [
        option('fenetre', 'Fenêtres'),
        option('porte-fenetre', 'Portes-fenêtres'),
        option('baie-coulissante', 'Baie vitrée coulissante'),
        option('porte-entree', 'Porte d’entrée'),
        option('volet-roulant', 'Volets roulants seuls'),
      ],
      default: ['fenetre'],
      affects: ['price', 'scene', 'aids'],
    },
    ...glazedFields('fenetre', { plural: 'fenêtres', quantity: 4, opening: 'oscillo-battant' }),
    ...glazedFields('porte-fenetre', { plural: 'portes-fenêtres', quantity: 1, opening: 'battant' }),
    ...glazedFields('baie-coulissante', { plural: 'baies vitrées', quantity: 1, opening: 'coulissant' }),
    {
      id: 'porteEntreeQuantite',
      type: 'stepper',
      label: 'Combien de portes d’entrée ?',
      help: 'Prix établis pour une porte standard d’environ 90 × 215 cm.',
      required: true,
      min: 1,
      max: 20,
      step: 1,
      default: 1,
      visibleIf: productIn(['porte-entree']),
      affects: ['price', 'scene'],
    },
    {
      id: 'voletSeulQuantite',
      type: 'stepper',
      label: 'Combien de volets roulants ?',
      required: true,
      min: 1,
      max: 20,
      step: 1,
      default: 2,
      visibleIf: productIn(['volet-roulant']),
      affects: ['price', 'scene'],
    },
    {
      id: 'voletSeulFormat',
      type: 'cards',
      label: 'Pour quelle taille de fenêtre, largeur × hauteur ?',
      required: true,
      options: JOINERY_SPECS['volet-roulant'].formats.map((format) => option(format, FORMAT_LABELS[format] ?? format)),
      default: '135x120',
      visibleIf: productIn(['volet-roulant']),
      affects: ['scene'],
    },
    {
      id: 'voletManoeuvre',
      type: 'cards',
      label: 'Comment les manœuvrer ?',
      required: true,
      options: [option('manuel', 'Manuel (sangle ou manivelle)'), option('electrique', 'Électrique'), option('solaire', 'Solaire, sans fil')],
      default: 'electrique',
      visibleIf: productIn(['volet-roulant']),
      affects: ['price', 'scene'],
    },
    {
      id: 'materiau',
      type: 'cards',
      label: 'Quel matériau ?',
      required: true,
      options: [option('pvc', 'PVC'), option('alu', 'Aluminium'), option('bois', 'Bois'), option('mixte', 'Mixte bois et aluminium')],
      default: 'pvc',
      visibleIf: productIn(['fenetre', 'porte-fenetre', 'baie-coulissante', 'porte-entree']),
      affects: ['price', 'scene'],
    },
    {
      id: 'couleur',
      type: 'color',
      label: 'Quelle teinte ?',
      help: 'Rendu indicatif des couleurs. Les prix de référence sont ceux du blanc.',
      required: true,
      options: [
        option('ral-9016', 'Blanc (RAL 9016)'),
        option('ral-7016', 'Gris anthracite (RAL 7016)'),
        option('ral-9005', 'Noir (RAL 9005)'),
        option('imitation-bois', 'Chêne doré'),
        option('bicolore', 'Bicolore : blanc dedans, gris anthracite dehors'),
      ],
      default: 'ral-9016',
      affects: ['price', 'scene'],
    },
    {
      id: 'vitrage',
      type: 'cards',
      label: 'Quel vitrage ?',
      required: true,
      options: [
        option('double', 'Double vitrage'),
        option('triple', 'Triple vitrage'),
        option('phonique', 'Double vitrage phonique'),
        option('retardateur', 'Vitrage retardateur d’effraction'),
      ],
      default: 'double',
      visibleIf: glazed,
      affects: ['price', 'scene'],
    },
    {
      id: 'volet',
      type: 'cards',
      label: 'Ajouter des volets roulants ?',
      required: true,
      options: [option('aucun', 'Non'), option('manuel', 'Oui, manuels'), option('electrique', 'Oui, électriques'), option('solaire', 'Oui, solaires')],
      default: 'aucun',
      visibleIf: glazed,
      affects: ['price', 'scene'],
    },
    {
      id: 'pose',
      type: 'cards',
      label: 'Quel type de pose ?',
      help: 'En rénovation, le nouveau cadre se pose sur l’ancien dormant. La dépose totale retire tout l’ancien cadre.',
      required: true,
      options: [
        option('renovation', 'Rénovation sur l’ancien dormant'),
        option('depose-totale', 'Dépose totale'),
        option('neuf', 'Pose en neuf'),
      ],
      default: 'renovation',
      affects: ['price', 'aids'],
    },
    {
      id: 'etage',
      type: 'toggle',
      label: 'Des menuiseries sont-elles à poser en étage ?',
      required: true,
      default: false,
      affects: ['price'],
    },
    {
      id: 'vitrageActuel',
      type: 'cards',
      label: 'Quel vitrage ont vos fenêtres actuelles ?',
      help: 'La prime CEE est réservée au remplacement d’un simple vitrage.',
      required: true,
      options: [option('simple', 'Simple vitrage'), option('double', 'Double vitrage')],
      default: 'double',
      visibleIf: glazed,
      affects: ['aids'],
    },
    { ...logementField(), help: 'La réponse détermine le taux de TVA et l’accès aux aides.', affects: ['vat', 'aids'] },
    { ...residencePrincipaleField(), help: 'L’éco-prêt à taux zéro vise la résidence principale.' },
    postcodeField(),
    { ...foyerField(), visibleIf: singleGlazing },
    trancheRevenusField({
      help: "Facultatif. Il figure sur votre avis d'impôt et sert seulement à appliquer une éventuelle bonification de la prime CEE ; il n'est pas mis dans le lien de partage.",
      visibleIf: singleGlazing,
    }),
    delaiField(),
    contactField(),
  ]),
  pricingModule: 'menuiseries',
  vatRules: [
    {
      id: JOINERY_VAT,
      label:
        'menuiseries isolantes fournies et posées : 5,5 % dans un logement achevé depuis plus de 2 ans, si les produits respectent les seuils réglementaires (10 % sinon, à régler par l’entreprise) ; 20 % dans un logement plus récent',
      rate: 0.055,
      when: { field: 'logementPlus2Ans', op: 'eq', value: true },
      otherwise: 0.2,
      source: INTERIOR_SOURCES.bofipMenuiseries,
    },
  ],
  outputs: ['price-range', 'breakdown', 'aids', 'notices', 'booking'],
  scene: { family: 'interior', preset: 'joinery' },
  legalFlags: ['estimation-indicative', 'france-renov', 'demarchage-interdit', 'aides-datees', 'rge', 'opt-in-telephone'],
  defaultGrid: {
    [JOINERY_GRID.glazed('fenetre', 'pvc')]: fromTTC([680, 1270], 0.1, '€/u', F, 'fenêtre PVC double vitrage 120 × 135 cm posée en rénovation, 680 € (essentiel) à 1 270 € TTC (haut de gamme)'),
    [JOINERY_GRID.glazed('fenetre', 'alu')]: fromTTC([940, 1750], 0.1, '€/u', F, 'fenêtre aluminium 120 × 135 cm posée en rénovation, 940 € à 1 750 € TTC'),
    [JOINERY_GRID.glazed('fenetre', 'bois')]: fromTTC([1020, 1900], 0.1, '€/u', F, 'fenêtre bois 120 × 135 cm posée en rénovation, 1 020 € à 1 900 € TTC'),
    [JOINERY_GRID.glazed('fenetre', 'mixte')]: fromTTC([1230, 2280], 0.1, '€/u', F, 'fenêtre bois et aluminium 120 × 135 cm posée en rénovation, 1 230 € à 2 280 € TTC'),
    [JOINERY_GRID.glazed('porte-fenetre', 'pvc')]: fromTTC([1200, 2100], 0.1, '€/u', F, 'porte-fenêtre 2 vantaux d’environ 215 × 120 cm posée, 1 200 € à 2 100 € TTC'),
    [JOINERY_GRID.glazed('baie-coulissante', 'pvc')]: fromTTC([2000, 3650], 0.1, '€/u', F, 'baie coulissante d’environ 215 × 240 cm posée, 2 000 € à 3 650 € TTC'),
    [JOINERY_GRID.doorSupply('pvc')]: fromTTC([1000, 1400], 0.1, '€/u', PORTE, 'porte d’entrée PVC hors pose, 1 000 € à 1 400 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.doorSupply('alu')]: fromTTC([2000, 3500], 0.1, '€/u', PORTE, 'porte d’entrée aluminium hors pose, 2 000 € à 3 500 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.doorSupply('bois')]: fromTTC([1200, 4000], 0.1, '€/u', PORTE, 'porte d’entrée bois hors pose, 1 200 € à 4 000 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.doorSupply('mixte')]: uncosted('€/u', 'une porte d’entrée mixte bois et aluminium'),
    [JOINERY_GRID.doorInstall]: fromTTC([100, 500], 0.1, '€/u', PORTE, 'pose d’une porte d’entrée en rénovation, 100 € à 500 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.doorFullRemoval]: fromTTC([1500, 3000], 0.1, '€/u', PORTE, 'pose avec dépose complète de l’ancienne porte, 1 500 € à 3 000 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.shutter('manuel')]: fromTTC([200, 400], 0.1, '€/u', VOLETS, 'volet roulant PVC manuel posé, 200 € à 400 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.shutter('electrique')]: fromTTC([300, 650], 0.1, '€/u', VOLETS, 'volet roulant électrique filaire posé, 300 € à 650 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.shutter('solaire')]: fromTTC([400, 900], 0.1, '€/u', VOLETS, 'volet roulant solaire posé, 400 € à 900 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.triple]: { value: 15, unit: '%', source: { ...F, label: `${F.label} : triple vitrage, +15 % par rapport au double vitrage` }, calibrated: false },
    [JOINERY_GRID.acoustic]: { value: 10, unit: '%', source: { ...F, label: `${F.label} : vitrage phonique, +10 %` }, calibrated: false },
    [JOINERY_GRID.burglary]: uncosted('€/u', 'un vitrage retardateur d’effraction'),
    [JOINERY_GRID.color]: uncosted('€/u', 'une teinte autre que le blanc'),
    [JOINERY_GRID.pocket]: uncosted('€/u', 'un ouvrant à galandage'),
    [JOINERY_GRID.installRenovation]: fromTTC([250, 400], 0.1, '€/u', HW, 'pose seule en rénovation, 250 € à 400 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.installNew]: fromTTC([150, 250], 0.1, '€/u', HW, 'pose seule en neuf, 150 € à 250 € (TVA non précisée, 10 % retenus)'),
    [JOINERY_GRID.fullRemoval]: fromTTC([170, 290], 0.1, '€/u', F, 'dépose totale, 170 € à 290 € TTC par fenêtre'),
    [JOINERY_GRID.evacuation]: fromTTC(150, 0.1, '€', F, 'évacuation des anciennes menuiseries, environ 150 € TTC par chantier'),
    [JOINERY_GRID.floor]: uncosted('€', 'la majoration d’une pose en étage'),
  },
  defaultAids: [anahCeilings2026(), ceeFenetres(), ecoPtz()],
};
