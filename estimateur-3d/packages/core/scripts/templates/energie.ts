/**
 * Outils communs des templates de la famille Énergie : sources, barèmes d'aides datés,
 * champs partagés et configuration de démonstration (bandeau France Rénov' forcé).
 */
import type { AidTable, ClientConfig, FieldDef, Source, TradeId } from '../../src/schema';
import { BRIEF_DATE, demoClient, option } from './shared';

/** Date de consultation des sources ci-dessous. */
export const CONSULTED = '2026-12-10';

export const ENERGY_SOURCES = {
  selectraPacPrix: {
    label: 'Selectra, prix d’une pompe à chaleur (page mise à jour le 09/12/2026, repères de juin 2025)',
    url: 'https://selectra.info/energie/renovation-energetique/pompe-a-chaleur/prix',
    date: '2026-12-09',
  },
  bofipEnergie: {
    label: 'BOFiP BOI-TVA-LIQ-30-20-95 du 09/09/2026 (taux de 5,5 % des travaux d’amélioration de la qualité énergétique)',
    url: 'https://bofip.impots.gouv.fr/bofip/9417-PGP.html/identifiant=BOI-TVA-LIQ-30-20-95-20260909',
    date: '2026-09-09',
  },
  bofipGrosEquipements: {
    label:
      'BOFiP BOI-TVA-LIQ-30-20-90-20 du 09/09/2026, § 50 et 100 : fourniture des systèmes de climatisation et des pompes à chaleur air/air exclue du taux de 10 %, travaux d’installation à 10 %, sans incidence sur le taux de 5,5 %',
    url: 'https://bofip.impots.gouv.fr/bofip/1666-PGP.html/identifiant=BOI-TVA-LIQ-30-20-90-20-20260909',
    date: '2026-09-09',
  },
  selectraTvaClim: {
    label: 'Selectra, TVA à 5,5 % pour les pompes à chaleur air/air posées depuis le 18/07/2026 (arrêté du 13/07/2026), article du 20/07/2026',
    url: 'https://selectra.info/energie/actualites/renovation-energetique/tva-5-5-climatisation-pac-air-air-arrete-juillet-2026',
    date: '2026-07-20',
  },
  servicePublicMpr: {
    label: "Service-public.gouv.fr, fiche F35083 « MaPrimeRénov' » (vérifiée le 01/09/2026, consultée le 10/12/2026)",
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F35083',
    date: CONSULTED,
  },
} as const satisfies Record<string, Source>;

/**
 * Plafonds de revenu fiscal de référence de l'Anah pour 2026 (catégories Bleu, Jaune, Violet ;
 * au-delà : Rose), de 1 à 5 personnes puis par personne supplémentaire.
 */
export function anahCeilings2026(): AidTable {
  const rows = (area: 'idf' | 'hors-idf', category: string, values: number[], supp: number): Record<string, number> =>
    Object.fromEntries([...values.map((value, index) => [`${area}.${category}.${index + 1}`, value]), [`${area}.${category}.supp`, supp]]);
  return {
    id: 'anah-plafonds-ressources-2026',
    label: "Plafonds de ressources de l'Anah 2026 (MaPrimeRénov')",
    authority: 'Anah',
    amounts: {},
    ceilings: {
      ...rows('hors-idf', 'bleu', [17363, 25393, 30540, 35676, 40835], 5151),
      ...rows('hors-idf', 'jaune', [22259, 32553, 39148, 45735, 52348], 6598),
      ...rows('hors-idf', 'violet', [31185, 45842, 55196, 64550, 73907], 9357),
      ...rows('idf', 'bleu', [24031, 35270, 42357, 49455, 56580], 7116),
      ...rows('idf', 'jaune', [29253, 42933, 51564, 60208, 68877], 8663),
      ...rows('idf', 'violet', [40851, 60051, 71846, 84562, 96817], 12257),
    },
    conditions: ['Revenu fiscal de référence du foyer, plafonds différents en Île-de-France et hors Île-de-France.'],
    validFrom: '2026-01-01',
    validUntil: '2026-12-31',
    source: { ...ENERGY_SOURCES.servicePublicMpr, label: `${ENERGY_SOURCES.servicePublicMpr.label} : plafonds de ressources` },
  };
}

/** MaPrimeRénov' par geste 2026, pompe à chaleur air/eau : forfaits par catégorie, dépense prise en compte plafonnée. */
export function mprPacAirEau2026(): AidTable {
  return {
    id: 'mpr-pac-air-eau-2026',
    label: "MaPrimeRénov' par geste 2026, pompe à chaleur air/eau",
    authority: 'Anah',
    amounts: { bleu: 5000, jaune: 4000, violet: 3000 },
    ceilings: { depense: 12000 },
    conditions: [
      'Résidence principale, logement achevé depuis plus de 2 ans.',
      'Entreprise RGE.',
      'Demande déposée avant le début des travaux ; dossier déposé au plus tard le 31/12/2026 pour ce barème.',
      'Catégorie Rose : pas de forfait pour ce geste.',
    ],
    excludes: ['offre-integree-pac'],
    validFrom: '2026-01-01',
    validUntil: '2026-12-31',
    source: {
      ...ENERGY_SOURCES.servicePublicMpr,
      label: `${ENERGY_SOURCES.servicePublicMpr.label} : forfaits par geste, pompe à chaleur air/eau (5 000, 4 000 et 3 000 €, dépense prise en compte dans la limite de 12 000 €)`,
    },
  };
}

/** Champs « situation du ménage » : servent aux aides, jamais mis dans le lien de partage. */
export function residencePrincipaleField(): FieldDef {
  return {
    id: 'residencePrincipale',
    type: 'toggle',
    label: "S'agit-il de votre résidence principale ?",
    help: 'Les aides à la rénovation énergétique visent la résidence principale.',
    required: true,
    affects: ['aids'],
  };
}

export function foyerField(): FieldDef {
  return {
    id: 'foyer',
    type: 'stepper',
    label: 'Combien de personnes composent votre foyer ?',
    help: "Personnes inscrites sur l'avis d'impôt. Sert seulement à estimer votre catégorie de revenus.",
    required: true,
    min: 1,
    max: 10,
    step: 1,
    default: 2,
    affects: ['aids'],
  };
}

export function rfrField(): FieldDef {
  return {
    id: 'rfr',
    type: 'cards',
    label: 'Quel est le revenu fiscal de référence de votre foyer ?',
    help: "Il figure sur votre avis d'impôt. Une tranche suffit : elle sert seulement à estimer les aides, et n'est pas mise dans le lien de partage.",
    required: false,
    options: [
      option('rfr-moins-15000', 'Moins de 15 000 €'),
      option('rfr-15000-20000', 'De 15 000 à 20 000 €'),
      option('rfr-20000-25000', 'De 20 000 à 25 000 €'),
      option('rfr-25000-30000', 'De 25 000 à 30 000 €'),
      option('rfr-30000-40000', 'De 30 000 à 40 000 €'),
      option('rfr-40000-50000', 'De 40 000 à 50 000 €'),
      option('rfr-50000-65000', 'De 50 000 à 65 000 €'),
      option('rfr-65000-85000', 'De 65 000 à 85 000 €'),
      option('rfr-plus-85000', 'Plus de 85 000 €'),
      option('non-communique', 'Je préfère ne pas répondre'),
    ],
    affects: ['aids'],
  };
}

/** Démonstration de la famille Énergie : bandeau France Rénov' obligatoire. */
export function energyDemoClient(trade: TradeId): ClientConfig {
  const client = demoClient(trade);
  return { ...client, flags: { ...client.flags, franceRenov: true }, dates: { gridValidFrom: BRIEF_DATE, reviewedAt: BRIEF_DATE } };
}
