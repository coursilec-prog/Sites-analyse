/**
 * Template « climatisation et pompe à chaleur air/air » (brief, métier 13).
 * Prix Selectra (TTC, hors mise en service) convertis en HT : matériel vendu seul à 20 %, pose et
 * mise en service à 10 % (J : taux de la source non précisé, celui de la pose dans un logement de plus
 * de 2 ans est retenu). Cassette, liaisons au-delà de 5 m, encastrement, toiture, faux plafond du
 * gainable et supplément des consoles en multisplit : aucun repère, « sur devis ».
 */
import { CLIM_GRID, CLIM_SOURCES, CLIM_VAT } from '../../src/trades/climatisation';
import type { TradeTemplate } from '../../src/schema';
import { ENERGY_SOURCES } from './energie';
import { contactField, delaiField, fieldMap, fromTTC, logementField, option, postcodeField, TEMPLATE_VERSION, uncosted } from './shared';

const S = CLIM_SOURCES.prix;

export const climatisationTemplate: TradeTemplate = {
  id: 'climatisation',
  version: TEMPLATE_VERSION,
  family: 'energie',
  label: 'Climatisation et pompe à chaleur air/air',
  steps: [
    { id: 'projet', title: 'Votre projet', cta: 'Ajouter les pièces', fields: ['besoin', 'logement', 'logementPlus2Ans'] },
    { id: 'pieces', title: 'Les pièces à équiper', cta: 'Choisir les unités', fields: ['pieces'] },
    {
      id: 'unites',
      title: 'Unités et liaisons',
      cta: 'Indiquer l’adresse',
      fields: ['typeUnite', 'comblesAccessibles', 'gamme', 'emplacementExterieur', 'distanceLiaisons', 'finition'],
    },
    { id: 'adresse', title: 'Adresse et calendrier', cta: 'Voir mon prix', fields: ['cp', 'delai'] },
    { id: 'coordonnees', title: 'Vos coordonnées', cta: 'Recevoir mon estimation détaillée', fields: ['contact'] },
  ],
  fields: fieldMap([
    {
      id: 'besoin',
      type: 'cards',
      label: 'Que doit faire l’installation ?',
      help: 'Une pompe à chaleur air/air réversible chauffe aussi en hiver. Seule une installation réversible peut ouvrir droit à la prime CEE et au taux de TVA de 5,5 %.',
      required: true,
      options: [option('reversible', 'Chauffer et rafraîchir (réversible)'), option('rafraichir', 'Rafraîchir seulement')],
      default: 'reversible',
      affects: ['vat', 'aids'],
    },
    {
      id: 'logement',
      type: 'cards',
      label: 'Quel type de logement ?',
      help: 'En appartement, l’unité extérieure demande l’accord de la copropriété.',
      required: true,
      options: [option('maison', 'Maison'), option('appartement', 'Appartement')],
      default: 'maison',
      affects: ['scene', 'legal'],
    },
    { ...logementField(), help: 'La réponse détermine le taux de TVA et l’accès à la prime CEE.', affects: ['vat', 'aids'] },
    {
      id: 'pieces',
      type: 'rooms',
      label: 'Quelles pièces équiper ?',
      help: 'Ajoutez chaque pièce avec sa surface, de 5 à 60 m², 8 pièces au plus. Chaque pièce reçoit son unité intérieure (ou sa bouche, en gainable).',
      required: true,
      min: 5,
      max: 60,
      maxItems: 8,
      unit: 'm²',
      default: [
        { name: 'Séjour', area: 28 },
        { name: 'Chambre', area: 12 },
      ],
      affects: ['price', 'scene'],
    },
    {
      id: 'typeUnite',
      type: 'cards',
      label: 'Quel type d’unité intérieure ?',
      help: 'Murale : la plus courante. Console : posée en bas du mur. Cassette : encastrée dans un faux plafond. Gainable : une seule unité cachée, une bouche par pièce.',
      required: true,
      options: [option('mural', 'Murale'), option('console', 'Console'), option('cassette', 'Cassette'), option('gainable', 'Gainable')],
      default: 'mural',
      affects: ['price', 'scene'],
    },
    {
      id: 'comblesAccessibles',
      type: 'toggle',
      label: 'Avez-vous des combles accessibles au-dessus des pièces ?',
      help: 'Les gaines y passent. Sinon, un faux plafond ou un coffrage est à créer.',
      required: true,
      visibleIf: { field: 'typeUnite', op: 'eq', value: 'gainable' },
      affects: ['price', 'scene'],
    },
    {
      id: 'gamme',
      type: 'cards',
      label: 'Quelle gamme d’unités ?',
      help: 'Silencieuse : unités plus discrètes. Design : finition soignée, coloris au choix.',
      required: true,
      options: [option('standard', 'Standard'), option('silencieuse', 'Silencieuse'), option('design', 'Design')],
      default: 'standard',
      visibleIf: { field: 'typeUnite', op: 'neq', value: 'gainable' },
      affects: ['price', 'scene'],
    },
    {
      id: 'emplacementExterieur',
      type: 'cards',
      label: 'Où placer l’unité extérieure ?',
      required: true,
      options: [option('sol', 'Au sol'), option('mur', 'Au mur'), option('balcon', 'Sur un balcon'), option('toit', 'Sur le toit')],
      default: 'sol',
      affects: ['price', 'scene', 'legal'],
    },
    {
      id: 'distanceLiaisons',
      type: 'slider',
      label: 'Distance entre l’unité extérieure et les unités intérieures',
      help: 'Longueur approximative des liaisons frigorifiques. Au-delà de 5 m par unité, le supplément est chiffré par l’entreprise.',
      required: true,
      min: 1,
      max: 30,
      step: 1,
      unit: 'm',
      default: 5,
      affects: ['price', 'scene'],
    },
    {
      id: 'finition',
      type: 'cards',
      label: 'Comment passer les liaisons ?',
      help: 'En goulotte : apparentes, dans un habillage. Encastrées : dans les murs ou les cloisons, poste chiffré par l’entreprise.',
      required: true,
      options: [option('goulotte', 'Apparentes, en goulotte'), option('encastrees', 'Encastrées')],
      default: 'goulotte',
      affects: ['price', 'scene'],
    },
    postcodeField('Sert à vérifier la zone d’intervention et à situer la zone climatique de la prime CEE.'),
    { ...delaiField(), help: 'De mai à juillet, la demande est forte et les délais d’intervention s’allongent.' },
    contactField(),
  ]),
  pricingModule: 'climatisation',
  vatRules: [
    {
      id: CLIM_VAT.equipment,
      label:
        'matériel de climatisation ou de pompe à chaleur air/air : 20 %, gros équipement exclu du taux de 10 % (5,5 % seulement si toutes les conditions du taux réduit sont réunies)',
      rate: 0.2,
      source: ENERGY_SOURCES.bofipGrosEquipements,
    },
    {
      id: CLIM_VAT.labor,
      label:
        'pose et mise en service : 10 % si le logement est achevé depuis plus de 2 ans, 20 % sinon (5,5 % seulement si toutes les conditions du taux réduit sont réunies)',
      rate: 0.1,
      when: { field: 'logementPlus2Ans', op: 'eq', value: true },
      otherwise: 0.2,
      source: ENERGY_SOURCES.bofipGrosEquipements,
    },
  ],
  outputs: ['price-range', 'breakdown', 'sizing', 'aids', 'notices', 'lead-time', 'booking'],
  scene: { family: 'energy', preset: 'floorplan' },
  legalFlags: ['estimation-indicative', 'france-renov', 'demarchage-interdit', 'aides-datees', 'opt-in-telephone'],
  defaultGrid: {
    [CLIM_GRID.monoMuralMateriel]: fromTTC([750, 1500], 0.2, '€/u', S, 'monosplit mural, matériel seul 750–1 500 € TTC (TVA 20 %)'),
    [CLIM_GRID.monoMuralPose]: fromTTC([800, 1500], 0.1, '€', S, 'installation d’un monosplit mural 800–1 500 € TTC (10 % retenu, J)'),
    [CLIM_GRID.monoConsoleMateriel]: fromTTC([1500, 2500], 0.2, '€/u', S, 'monosplit au sol (console), matériel seul 1 500–2 500 € TTC (TVA 20 %)'),
    [CLIM_GRID.monoConsolePose]: fromTTC([1500, 2500], 0.1, '€', S, 'installation d’un monosplit au sol 1 500–2 500 € TTC (10 % retenu, J)'),
    [CLIM_GRID.multiMateriel]: fromTTC([1500, 7000], 0.2, '€/u', S, 'multisplit, matériel seul 1 500–7 000 € TTC (TVA 20 %)'),
    [CLIM_GRID.multiPose2]: fromTTC([1000, 1500], 0.1, '€', S, 'installation d’un bisplit 1 000–1 500 € TTC (10 % retenu, J)'),
    [CLIM_GRID.multiPose3]: fromTTC([1300, 1900], 0.1, '€', S, 'installation d’un trisplit 1 300–1 900 € TTC (10 % retenu, J)'),
    [CLIM_GRID.multiPose4]: fromTTC([1600, 2500], 0.1, '€', S, 'installation d’un quadrisplit 1 600–2 500 € TTC (10 % retenu, J)'),
    [CLIM_GRID.miseEnServiceMono]: fromTTC([100, 200], 0.1, '€', S, 'mise en service d’un monosplit 100–200 € TTC (10 % retenu, J)'),
    [CLIM_GRID.miseEnServiceMulti]: fromTTC([150, 500], 0.1, '€', S, 'mise en service d’un multisplit 150–500 € TTC (10 % retenu, J)'),
    [CLIM_GRID.gainableMateriel]: fromTTC([1000, 8000], 0.2, '€/u', S, 'gainable, matériel seul 1 000–8 000 € TTC (TVA 20 %)'),
    [CLIM_GRID.gainablePose]: fromTTC([2500, 5000], 0.1, '€', S, 'installation d’un gainable 2 500–5 000 € TTC (10 % retenu, J)'),
    [CLIM_GRID.multiConsole]: uncosted('€/u', 'le supplément des unités consoles en multisplit'),
    [CLIM_GRID.cassette]: uncosted('€', 'une climatisation à cassette'),
    [CLIM_GRID.gainableCoffrage]: uncosted('€', 'le faux plafond ou le coffrage des gaines'),
    [CLIM_GRID.liaisons]: uncosted('€/ml', 'les liaisons frigorifiques au-delà de 5 m'),
    [CLIM_GRID.encastrement]: uncosted('€', 'l’encastrement des liaisons'),
    [CLIM_GRID.toiture]: uncosted('€/u', 'le support et l’accès en toiture'),
  },
};
