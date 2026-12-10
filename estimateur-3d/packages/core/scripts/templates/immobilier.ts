/**
 * Agence immobilière, estimation vendeur.
 * La valeur vient des ventes DVF du secteur (`client.market`, produit par tools/dvf) ; la grille ne porte
 * que des coefficients en %, relatifs au bien de référence (état correct, étiquette D, 1er ou 2e étage).
 * Un coefficient sans source publique vaut 0 : il est signalé au visiteur et reste à calibrer par l'agence.
 */
import * as v from 'valibot';
import { MarketDataSchema } from '../../src/config-schema';
import type { ClientConfig, PriceEntry, Source, TradeTemplate } from '../../src/schema';
import marketDemo from './immobilier-marche-demo.json';
import { BRIEF_DATE, TEMPLATE_VERSION, contactField, demoClient, direct, fieldMap, option, uncosted } from './shared';

const IMMO_SOURCES = {
  valeurVerte: {
    label: 'Notaires de France, « La valeur verte des logements en France », transactions 2024 (décembre 2025)',
    url: 'https://portail.documentation.developpement-durable.gouv.fr/pub/PACOUV00268611-valeur-verte-des-logements-france-transactions-202.html',
    date: '2025-12-01',
  },
  etage: {
    label: "Étude Liberkeys sur l'étage et l'ascenseur, relayée par Meilleurtaux (07/09/2021)",
    url: 'https://www.meilleurtaux.com/assurance-de-pret/actualites/2021-septembre/etage-ascenseur-facteurs-influents-prix-appartements.html',
    date: '2021-09-07',
  },
  exterieur: {
    label: 'Étude Meilleurs Agents du 22/05/2023, relayée par Meilleurtaux (21/06/2023)',
    url: 'https://www.meilleurtaux.com/credit-immobilier/actualites/2023-juin/espace-exterieur-quel-impact-prix-vente-bien-immobilier.html',
    date: '2023-06-21',
  },
  casavo: {
    label: 'Étude Casavo, relayée par MySweetImmo (07/04/2025)',
    url: 'https://www.mysweetimmo.com/2025/04/07/immobilier-parking-ascenseur-ou-terrasse-quel-impact-sur-le-prix-de-vente/',
    date: '2025-04-07',
  },
} as const satisfies Record<string, Source>;

const V = IMMO_SOURCES.valeurVerte;
const E = IMMO_SOURCES.etage;
const appartement = { field: 'type', op: 'eq', value: 'appartement' } as const;
const maison = { field: 'type', op: 'eq', value: 'maison' } as const;

/** Écart de prix d'une étiquette énergie par rapport à D, intervalle à 95 % publié par les notaires. */
function dpe(range: [number, number], detail: string): PriceEntry {
  return direct(range, '%', V, detail);
}

export const immobilierTemplate: TradeTemplate = {
  id: 'immobilier',
  version: TEMPLATE_VERSION,
  family: 'immobilier',
  label: 'Estimation immobilière',
  steps: [
    { id: 'bien', title: 'Votre bien', cta: 'Indiquer la surface', fields: ['adresse', 'cp', 'type'] },
    {
      id: 'surface',
      title: 'Surface et pièces',
      cta: "Préciser l'état du bien",
      fields: ['surface', 'terrain', 'pieces', 'chambres', 'niveaux', 'etage', 'ascenseur'],
    },
    { id: 'etat', title: 'Époque, état et énergie', cta: 'Ajouter les atouts', fields: ['epoque', 'etat', 'dpe'] },
    { id: 'atouts', title: 'Atouts et projet', cta: 'Voir mon prix', fields: ['atouts', 'projet'] },
    { id: 'coordonnees', title: 'Vos coordonnées', cta: 'Recevoir mon estimation détaillée', fields: ['contact'] },
  ],
  fields: fieldMap([
    {
      id: 'adresse',
      type: 'address',
      label: 'Adresse du bien',
      help: "Facultative. Les suggestions viennent du service d'adresses public de l'IGN. L'adresse n'apparaît jamais dans un lien de partage.",
      required: false,
      affects: [],
    },
    {
      id: 'cp',
      type: 'postcode',
      label: 'Code postal du bien',
      help: 'Sert à retrouver les ventes de votre secteur.',
      required: true,
      affects: ['price', 'score'],
    },
    {
      id: 'type',
      type: 'cards',
      label: 'Quel type de bien ?',
      required: true,
      options: [option('appartement', 'Appartement'), option('maison', 'Maison')],
      default: 'appartement',
      affects: ['price', 'scene'],
    },
    {
      id: 'surface',
      type: 'slider',
      label: 'Surface habitable',
      help: 'Pour un appartement en copropriété, la surface loi Carrez.',
      required: true,
      min: 9,
      max: 500,
      step: 1,
      unit: 'm²',
      default: 65,
      affects: ['price', 'scene'],
    },
    {
      id: 'terrain',
      type: 'slider',
      label: 'Surface du terrain',
      help: "Emprise de la maison comprise. 0 si la maison n'a pas de terrain.",
      required: true,
      min: 0,
      max: 10000,
      step: 10,
      unit: 'm²',
      default: 400,
      visibleIf: maison,
      affects: ['price', 'scene'],
    },
    {
      id: 'pieces',
      type: 'stepper',
      label: 'Nombre de pièces',
      help: 'Pièces principales, sans la cuisine ni la salle de bains.',
      required: true,
      min: 1,
      max: 15,
      step: 1,
      default: 3,
      affects: ['scene'],
    },
    { id: 'chambres', type: 'stepper', label: 'Dont chambres', required: true, min: 0, max: 10, step: 1, default: 2, affects: [] },
    {
      id: 'niveaux',
      type: 'cards',
      label: 'Sur combien de niveaux ?',
      required: true,
      options: [option('plain-pied', 'Plain-pied'), option('etage', 'Avec étage')],
      default: 'etage',
      visibleIf: maison,
      affects: ['scene'],
    },
    {
      id: 'etage',
      type: 'stepper',
      label: 'À quel étage ?',
      help: '0 pour le rez-de-chaussée.',
      required: true,
      min: 0,
      max: 40,
      step: 1,
      default: 2,
      visibleIf: appartement,
      affects: ['price', 'scene'],
    },
    {
      id: 'ascenseur',
      type: 'toggle',
      label: "L'immeuble a-t-il un ascenseur ?",
      required: true,
      visibleIf: appartement,
      affects: ['price'],
    },
    {
      id: 'epoque',
      type: 'cards',
      label: 'Quand a-t-il été construit ?',
      required: true,
      options: [
        option('avant-1948', 'Avant 1948'),
        option('1948-1974', 'De 1948 à 1974'),
        option('1975-2000', 'De 1975 à 2000'),
        option('2001-2012', 'De 2001 à 2012'),
        option('apres-2012', 'Après 2012'),
        option('inconnue', 'Je ne sais pas'),
      ],
      default: 'inconnue',
      affects: ['scene'],
    },
    {
      id: 'etat',
      type: 'cards',
      label: 'Dans quel état est-il ?',
      required: true,
      options: [option('a-renover', 'À rénover'), option('correct', 'Correct'), option('refait', 'Refait à neuf')],
      default: 'correct',
      affects: ['price'],
    },
    {
      id: 'dpe',
      type: 'cards',
      label: 'Quelle étiquette énergie (DPE) ?',
      help: 'Elle figure sur le diagnostic de performance énergétique du bien.',
      required: true,
      options: [
        option('a', 'A'),
        option('b', 'B'),
        option('c', 'C'),
        option('d', 'D'),
        option('e', 'E'),
        option('f', 'F'),
        option('g', 'G'),
        option('inconnu', 'Je ne sais pas'),
      ],
      default: 'inconnu',
      affects: ['price'],
    },
    {
      id: 'atouts',
      type: 'cards-multi',
      label: 'Quels sont ses atouts ?',
      required: false,
      options: [
        option('balcon', 'Balcon'),
        option('terrasse', 'Terrasse'),
        option('jardin', 'Jardin'),
        option('stationnement', 'Garage ou parking'),
        option('vue', 'Vue dégagée'),
        option('cave', 'Cave'),
      ],
      default: [],
      affects: ['price', 'scene'],
    },
    {
      id: 'projet',
      type: 'cards',
      label: 'Où en est votre projet ?',
      required: true,
      options: [
        option('moins-3-mois', 'Vendre dans moins de 3 mois'),
        option('3-6-mois', 'Vendre dans 3 à 6 mois'),
        option('plus-6-mois', 'Vendre dans plus de 6 mois'),
        option('curiosite', 'Simple curiosité'),
        option('succession-divorce', 'Succession ou divorce'),
      ],
      affects: ['score'],
    },
    contactField(),
  ]),
  pricingModule: 'immobilier',
  vatRules: [],
  outputs: ['price-range', 'valuation-market', 'valuation-adjustments', 'notices', 'valuation-visit', 'booking'],
  scene: { family: 'building', preset: 'immobilier' },
  legalFlags: ['estimation-indicative', 'dvf', 'honoraires-immo', 'opt-in-telephone'],
  defaultGrid: {
    'etat.a-renover': uncosted('%', "la décote d'un bien à rénover"),
    'etat.refait': direct(
      9,
      '%',
      IMMO_SOURCES.casavo,
      'bien rénové +9 % (5 969 contre 5 475 €/m² en France), appliqué à « refait à neuf » contre « correct » (J)',
    ),
    'dpe.maison.a': dpe([17, 18], 'maisons, classe A +17 à +18 % par rapport à D, France 2024'),
    'dpe.maison.b': dpe([12, 13], 'maisons, classe B +12 à +13 % par rapport à D, France 2024'),
    'dpe.maison.c': dpe([7, 8], 'maisons, classe C +7 à +8 % par rapport à D, France 2024'),
    'dpe.maison.e': dpe([-9, -8], 'maisons, classe E −8 à −9 % par rapport à D, France 2024'),
    'dpe.maison.f': dpe([-19, -18], 'maisons, classe F −18 à −19 % par rapport à D, France 2024'),
    'dpe.maison.g': dpe([-25, -24], 'maisons, classe G −24 à −25 % par rapport à D, France 2024'),
    'dpe.appartement.a': dpe([15, 18], 'appartements, classe A +15 à +18 % par rapport à D, France 2024'),
    'dpe.appartement.b': dpe([11, 13], 'appartements, classe B +11 à +13 % par rapport à D, France 2024'),
    'dpe.appartement.c': dpe([5, 6], 'appartements, classe C +5 à +6 % par rapport à D, France 2024'),
    'dpe.appartement.e': dpe([-5, -4], 'appartements, classe E −4 à −5 % par rapport à D, France 2024'),
    'dpe.appartement.f': dpe([-8, -7], 'appartements, classe F −7 à −8 % par rapport à D, France 2024'),
    'dpe.appartement.g': dpe([-13, -12], 'appartements, classe G −12 à −13 % par rapport à D, France 2024'),
    'etage.rdc': direct([-6.1, -3.9], '%', E, 'rez-de-chaussée −3,9 % avec ascenseur, −6,1 % sans, par rapport au 2e étage'),
    'etage.3-4.avec-ascenseur': direct([0.8, 1], '%', E, 'avec ascenseur, 3e étage +0,8 %, 4e +1 %, par rapport au 2e'),
    'etage.3-4.sans-ascenseur': direct([-0.2, 0.6], '%', E, 'sans ascenseur, 3e étage +0,6 %, 4e −0,2 %, par rapport au 2e'),
    'etage.5-plus.avec-ascenseur': direct([1.5, 2.3], '%', E, 'avec ascenseur, 5e étage +2,3 %, 6e +1,5 %, par rapport au 2e'),
    'etage.5-plus.sans-ascenseur': direct([-2.6, -0.9], '%', E, 'sans ascenseur, 5e étage −0,9 %, 6e −2,6 %, par rapport au 2e'),
    'exterieur.appartement': direct(
      9.7,
      '%',
      IMMO_SOURCES.exterieur,
      'appartement avec balcon ou terrasse +9,7 %, moyenne des 50 plus grandes villes',
    ),
    'exterieur.maison-sans': direct(
      -4,
      '%',
      IMMO_SOURCES.exterieur,
      "maison avec jardin ou terrasse +4,2 %, soit −4 % pour une maison qui n'en a pas",
    ),
    vue: uncosted('%', "l'effet d'une vue dégagée"),
    'marche.remise-a-date': uncosted('%', "la remise à date des prix (indice Notaires-INSEE au choix de l'agence)"),
  },
};

/** Statistiques DVF de la démo (Lyon et sa proche couronne), produites par tools/dvf et validées ici. */
export const IMMOBILIER_DEMO_MARKET = v.parse(MarketDataSchema, marketDemo);

/** Repère régional, sans lien : les URL d'une config de démonstration restent sur un domaine `.example`. */
const REGIONAL: Source = {
  label: 'Notaires de France, « La valeur verte des logements en France », transactions 2024 (décembre 2025), Auvergne-Rhône-Alpes',
  date: V.date,
};

function regionalDpe(range: [number, number], detail: string): PriceEntry {
  return direct(range, '%', REGIONAL, detail);
}

/**
 * Agence de démonstration à Lyon : statistiques DVF embarquées, barème d'honoraires sur un domaine fictif,
 * coefficients DPE régionaux et prime d'extérieur mesurée à Lyon. Aucun prix d'agence inventé.
 */
export function immobilierDemoClient(): ClientConfig {
  const base = demoClient('immobilier');
  return {
    ...base,
    legal: { ...base.legal, honorairesUrl: `https://${base.domain.host}/honoraires` },
    grid: {
      'dpe.maison.a': regionalDpe([10, 13], 'maisons, classes A et B +10 à +13 % par rapport à D'),
      'dpe.maison.b': regionalDpe([10, 13], 'maisons, classes A et B +10 à +13 % par rapport à D'),
      'dpe.maison.c': regionalDpe([5, 7], 'maisons, classe C +5 à +7 % par rapport à D'),
      'dpe.maison.e': regionalDpe([-8, -7], 'maisons, classe E −7 à −8 % par rapport à D'),
      'dpe.maison.f': regionalDpe([-18, -16], 'maisons, classe F −16 à −18 % par rapport à D'),
      'dpe.maison.g': regionalDpe([-25, -23], 'maisons, classe G −23 à −25 % par rapport à D'),
      'dpe.appartement.a': regionalDpe([9, 13], 'appartements, classes A et B +9 à +13 % par rapport à D'),
      'dpe.appartement.b': regionalDpe([9, 13], 'appartements, classes A et B +9 à +13 % par rapport à D'),
      'dpe.appartement.c': regionalDpe([5, 6], 'appartements, classe C +5 à +6 % par rapport à D'),
      'dpe.appartement.e': regionalDpe([-7, -5], 'appartements, classe E −5 à −7 % par rapport à D'),
      'dpe.appartement.f': regionalDpe([-10, -8], 'appartements, classe F −8 à −10 % par rapport à D'),
      'dpe.appartement.g': regionalDpe([-16, -13], 'appartements, classe G −13 à −16 % par rapport à D'),
      'exterieur.appartement': direct(
        7.2,
        '%',
        { label: 'Étude Casavo, relayée par MySweetImmo (07/04/2025)', date: IMMO_SOURCES.casavo.date },
        'à Lyon, appartement avec balcon ou terrasse environ +7,2 %',
      ),
    },
    regions: { mode: 'department', coefficients: {}, serviceArea: ['69'], outOfArea: 'flag-lead' },
    market: IMMOBILIER_DEMO_MARKET,
    dates: { gridValidFrom: BRIEF_DATE, reviewedAt: BRIEF_DATE },
  };
}
