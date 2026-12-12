/**
 * Template « salle de bain et douche senior » (métier 11).
 * Forfaits de rénovation complète, changement d'équipements, déplacement des évacuations et WC
 * suspendu : info.fr (22/10/2026, prix posés TTC à 10 %). Douches de remplacement de baignoire et
 * équipements de sécurité : abctravaux (13/11/2026, prix fournis et posés, TVA non précisée).
 * MaPrimeAdapt' : fiche F37501 de service-public.gouv.fr, plafonds de ressources de l'Anah 2026.
 * (J) Taux de TVA des sources sans mention : 10 %, celui du métier en rénovation.
 * (J) Drapeau `demarchage-interdit` ajouté : canal entrant uniquement pour une clientèle senior,
 * la case téléphone devient une demande de rappel explicite.
 */
import { BATHROOM_GRID, BATHROOM_VAT } from '../../src/trades/salle-de-bain';
import type { TradeTemplate } from '../../src/schema';
import { anahCeilings2026, foyerField, residencePrincipaleField } from './energie';
import { INTERIOR_SOURCES, maprimeadapt2026, trancheRevenusField } from './interieur';
import { contactField, delaiField, fieldMap, fromTTC, gammeField, logementField, option, postcodeField, SOURCES, TEMPLATE_VERSION, uncosted } from './shared';

const IF = INTERIOR_SOURCES.infoFrSdb;
const ABC = INTERIOR_SOURCES.abcSenior;
const notStated = '(TVA non précisée, 10 % retenus)';

/** Branche « aides » : une personne âgée, ou en situation de handicap. */
const seniorBranch = {
  any: [
    { field: 'pourQui', op: 'eq' as const, value: 'handicap' },
    { field: 'age', op: 'in' as const, value: ['60-69', '70-plus'] },
  ],
};

const renovation = (gamme: string, range: [number, number], area: string) =>
  fromTTC(range, 0.1, '€', IF, `rénovation complète d’une salle de bain de ${area}, gamme ${gamme}, ${range[0]} € à ${range[1]} € TTC`);

export const salleDeBainTemplate: TradeTemplate = {
  id: 'salle-de-bain',
  version: TEMPLATE_VERSION,
  family: 'interieur',
  label: 'Salle de bain et douche senior',
  steps: [
    { id: 'projet', title: 'Votre projet', cta: 'Décrire la pièce', fields: ['projet', 'pourQui', 'age', 'girConnu'] },
    { id: 'piece', title: 'La pièce', cta: 'Choisir les finitions', fields: ['surface', 'forme', 'nouvelleDouche', 'douche', 'vasque', 'wc'] },
    { id: 'finitions', title: 'Finitions et sécurité', cta: 'Valider les finitions', fields: ['murs', 'sol', 'gamme', 'securite'] },
    { id: 'aides', title: 'Aide à l’adaptation', cta: 'Décrire le chantier', fields: ['residencePrincipale', 'foyer', 'trancheRevenus'] },
    { id: 'chantier', title: 'Le chantier', cta: 'Voir mon prix', fields: ['contraintes', 'cp', 'logementPlus2Ans', 'delai'] },
    { id: 'coordonnees', title: 'Vos coordonnées', cta: 'Recevoir mon estimation détaillée', fields: ['contact'] },
  ],
  fields: fieldMap([
    {
      id: 'projet',
      type: 'cards',
      label: 'Quel est votre projet ?',
      required: true,
      options: [
        option('renovation-complete', 'Rénover toute la salle de bain'),
        option('equipements', 'Changer les équipements'),
        option('baignoire-douche', 'Remplacer la baignoire par une douche'),
        option('creation', 'Créer une salle de bain'),
      ],
      default: 'renovation-complete',
      affects: ['price', 'scene', 'aids'],
    },
    {
      id: 'pourQui',
      type: 'cards',
      label: 'Pour qui sont ces travaux ?',
      help: 'Une aide publique existe pour adapter le logement d’une personne âgée ou en situation de handicap.',
      required: true,
      options: [option('moi', 'Pour moi'), option('parent-age', 'Pour un parent âgé'), option('handicap', 'Pour une personne en situation de handicap')],
      default: 'moi',
      affects: ['aids', 'scene'],
    },
    {
      id: 'age',
      type: 'cards',
      label: 'Quel âge a la personne qui occupe le logement ?',
      help: 'Il sert seulement à estimer l’aide à l’adaptation du logement.',
      required: true,
      options: [option('moins-60', 'Moins de 60 ans'), option('60-69', 'De 60 à 69 ans'), option('70-plus', '70 ans ou plus')],
      visibleIf: { field: 'pourQui', op: 'in', value: ['moi', 'parent-age'] },
      affects: ['aids'],
    },
    {
      id: 'girConnu',
      type: 'toggle',
      label: 'A-t-elle été classée dans un groupe iso-ressources (GIR) ?',
      help: 'Le classement GIR mesure la perte d’autonomie : il est établi lors d’une évaluation, par exemple pour l’allocation personnalisée d’autonomie.',
      required: true,
      default: false,
      visibleIf: { field: 'age', op: 'eq', value: '60-69' },
      affects: ['aids'],
    },
    {
      id: 'surface',
      type: 'slider',
      label: 'Surface de la salle de bain',
      help: 'Repères : 3,5 m² pour une petite salle d’eau, 6 m² en moyenne, 10 m² pour une grande pièce.',
      required: true,
      min: 2,
      max: 15,
      step: 0.5,
      unit: 'm²',
      default: 6,
      affects: ['price', 'scene'],
    },
    {
      id: 'forme',
      type: 'cards',
      label: 'Quelle forme de pièce ?',
      required: true,
      options: [option('rectangle', 'Rectangle'), option('en-l', 'En L'), option('sous-pente', 'Sous une pente de toit')],
      default: 'rectangle',
      affects: ['scene'],
    },
    {
      id: 'nouvelleDouche',
      type: 'cards',
      label: 'Quelle douche à la place de la baignoire ?',
      required: true,
      options: [
        option('extra-plat', 'Receveur extra-plat'),
        option('securisee', 'Douche sécurisée (seuil réduit, siège, barres)'),
        option('italienne', 'Douche italienne de plain-pied, sur mesure'),
      ],
      default: 'extra-plat',
      visibleIf: { field: 'projet', op: 'eq', value: 'baignoire-douche' },
      affects: ['price', 'scene'],
    },
    {
      id: 'douche',
      type: 'cards',
      label: 'Douche ou baignoire ?',
      required: true,
      options: [
        option('italienne', 'Douche italienne de plain-pied'),
        option('extra-plat', 'Douche à receveur extra-plat'),
        option('baignoire', 'Baignoire'),
        option('les-deux', 'Les deux'),
      ],
      default: 'extra-plat',
      visibleIf: { field: 'projet', op: 'neq', value: 'baignoire-douche' },
      affects: ['scene'],
    },
    {
      id: 'vasque',
      type: 'cards',
      label: 'Simple ou double vasque ?',
      required: true,
      options: [option('simple', 'Simple vasque'), option('double', 'Double vasque')],
      default: 'simple',
      visibleIf: { field: 'projet', op: 'neq', value: 'baignoire-douche' },
      affects: ['price', 'scene'],
    },
    {
      id: 'wc',
      type: 'cards',
      label: 'Des WC dans la pièce ?',
      required: true,
      options: [option('suspendu', 'WC suspendu'), option('au-sol', 'WC au sol'), option('absent', 'Pas de WC dans la pièce')],
      default: 'au-sol',
      visibleIf: { field: 'projet', op: 'neq', value: 'baignoire-douche' },
      affects: ['price', 'scene'],
    },
    {
      id: 'murs',
      type: 'cards',
      label: 'Quels murs ?',
      required: true,
      options: [option('carrelage', 'Carrelage'), option('panneaux', 'Panneaux muraux'), option('peinture', 'Peinture')],
      default: 'carrelage',
      affects: ['scene'],
    },
    {
      id: 'sol',
      type: 'cards',
      label: 'Quel sol ?',
      required: true,
      options: [option('carrelage', 'Carrelage'), option('vinyle', 'Sol vinyle')],
      default: 'carrelage',
      affects: ['scene'],
    },
    gammeField({ label: 'Quelle gamme d’équipements et de finitions ?', affects: ['price', 'scene'] }),
    {
      id: 'securite',
      type: 'cards-multi',
      label: 'Des équipements de sécurité ?',
      help: 'Facultatif, plusieurs choix possibles.',
      required: false,
      options: [
        option('siege', 'Siège de douche rabattable'),
        option('barres', 'Barres d’appui'),
        option('porte-pivotante', 'Porte de douche pivotante'),
        option('mitigeur-thermostatique', 'Mitigeur thermostatique'),
        option('antiderapant', 'Sol antidérapant'),
      ],
      default: [],
      affects: ['price', 'scene'],
    },
    { ...residencePrincipaleField(), help: 'L’aide à l’adaptation vise la résidence principale.', visibleIf: seniorBranch },
    { ...foyerField(), visibleIf: seniorBranch, help: "Personnes inscrites sur l'avis d'impôt de la personne qui occupe le logement." },
    trancheRevenusField({
      help: "Celui de la personne qui occupe le logement, sur son avis d'impôt. Une tranche suffit : elle sert seulement à estimer l'aide, et n'est pas mise dans le lien de partage.",
      visibleIf: seniorBranch,
    }),
    {
      id: 'contraintes',
      type: 'cards-multi',
      label: 'Des contraintes particulières ?',
      help: 'Facultatif, plusieurs choix possibles.',
      required: false,
      options: [
        option('evacuations', 'Déplacer les évacuations'),
        option('etage', 'Salle de bain en étage, sans ascenseur'),
        option('acces-difficile', 'Accès difficile'),
      ],
      default: [],
      affects: ['price'],
    },
    postcodeField(),
    logementField(),
    delaiField(),
    contactField(),
  ]),
  pricingModule: 'salle-de-bain',
  vatRules: [
    {
      id: BATHROOM_VAT.works,
      label: 'travaux de salle de bain fournis et posés : 10 % dans un logement achevé depuis plus de 2 ans, 20 % sinon',
      rate: 0.1,
      when: { field: 'logementPlus2Ans', op: 'eq', value: true },
      otherwise: 0.2,
      source: SOURCES.bofipTauxReduit,
    },
    {
      id: BATHROOM_VAT.adapted,
      label:
        'équipements de sécurité : 10 % dans un logement achevé depuis plus de 2 ans, 20 % sinon ; 5,5 % pour les équipements de la liste réglementaire, à régler par l’entreprise selon les produits',
      rate: 0.1,
      when: { field: 'logementPlus2Ans', op: 'eq', value: true },
      otherwise: 0.2,
      source: INTERIOR_SOURCES.bofipAdapte,
    },
  ],
  outputs: ['price-range', 'breakdown', 'offers', 'aids', 'lead-time', 'notices', 'booking'],
  scene: { family: 'interior', preset: 'bathroom' },
  legalFlags: ['estimation-indicative', 'maprimeadapt', 'aides-datees', 'demarchage-interdit', 'opt-in-telephone', 'credit'],
  defaultGrid: {
    [BATHROOM_GRID.renovation('3-5', 'essentiel')]: renovation('essentiel', [4800, 6100], '3,5 m²'),
    [BATHROOM_GRID.renovation('3-5', 'confort')]: renovation('confort', [7100, 9100], '3,5 m²'),
    [BATHROOM_GRID.renovation('3-5', 'premium')]: renovation('haut de gamme', [11400, 14500], '3,5 m²'),
    [BATHROOM_GRID.renovation('6', 'essentiel')]: renovation('essentiel', [5300, 6700], '6 m²'),
    [BATHROOM_GRID.renovation('6', 'confort')]: renovation('confort', [7700, 9800], '6 m²'),
    [BATHROOM_GRID.renovation('6', 'premium')]: renovation('haut de gamme', [12200, 15500], '6 m²'),
    [BATHROOM_GRID.renovation('10', 'essentiel')]: renovation('essentiel', [6000, 7600], '10 m²'),
    [BATHROOM_GRID.renovation('10', 'confort')]: renovation('confort', [8600, 11000], '10 m²'),
    [BATHROOM_GRID.renovation('10', 'premium')]: renovation('haut de gamme', [13400, 17100], '10 m²'),
    [BATHROOM_GRID.equipment]: fromTTC([2700, 7000], 0.1, '€', IF, 'changement des équipements seuls, 2 700 € à 7 000 € TTC'),
    [BATHROOM_GRID.shower('extra-plat')]: fromTTC([3500, 5000], 0.1, '€', ABC, `douche extra-plate à la place d’une baignoire, 3 500 € à 5 000 € ${notStated}`),
    [BATHROOM_GRID.shower('securisee')]: fromTTC([5000, 9000], 0.1, '€', ABC, `douche sécurisée senior, 5 000 € à 9 000 € ${notStated}`),
    [BATHROOM_GRID.shower('italienne')]: fromTTC([7000, 12000], 0.1, '€', ABC, `douche italienne PMR sur mesure, 7 000 € à 12 000 € ${notStated}`),
    [BATHROOM_GRID.safety('siege')]: fromTTC([150, 600], 0.1, '€/u', ABC, `siège de douche mural rabattable, 150 € à 600 € ${notStated}`),
    [BATHROOM_GRID.safety('barres')]: fromTTC([80, 300], 0.1, '€/u', ABC, `barres d’appui (2 ou 3), 80 € à 300 € ${notStated}`),
    [BATHROOM_GRID.safety('porte-pivotante')]: fromTTC([400, 1200], 0.1, '€/u', ABC, `porte vitrée pivotante, 400 € à 1 200 € ${notStated}`),
    [BATHROOM_GRID.safety('mitigeur-thermostatique')]: fromTTC([150, 450], 0.1, '€/u', ABC, `robinetterie thermostatique anti-brûlure, 150 € à 450 € ${notStated}`),
    [BATHROOM_GRID.safety('antiderapant')]: uncosted('€/u', 'un revêtement antidérapant (la source l’annonce « inclus à 400 € », sans fourchette exploitable)'),
    [BATHROOM_GRID.wallHungWc]: fromTTC([430, 960], 0.1, '€', IF, 'WC suspendu, 430 € à 960 € TTC de plus'),
    [BATHROOM_GRID.doubleBasin]: uncosted('€', 'une double vasque'),
    [BATHROOM_GRID.drains]: fromTTC([800, 3000], 0.1, '€', IF, 'déplacement des évacuations, 800 € à 3 000 € TTC de plus'),
    [BATHROOM_GRID.floor]: uncosted('€', 'un chantier en étage sans ascenseur'),
    [BATHROOM_GRID.access]: uncosted('€', 'un accès difficile'),
    [BATHROOM_GRID.creationRoom]: uncosted('€', 'les cloisons, la ventilation et l’électricité d’une nouvelle pièce'),
  },
  defaultAids: [anahCeilings2026(), maprimeadapt2026()],
};
