/**
 * Outils communs des templates de la famille Intérieur : sources datées, barèmes d'aides et champs
 * partagés (tranche de revenus pour la prime CEE et MaPrimeAdapt').
 */
import type { AidTable, FieldDef, Source } from '../../src/schema';
import { ENERGY_SOURCES, rfrField } from './energie';

/** Date de consultation des sources ci-dessous. */
export const CONSULTED_INTERIOR = '2026-12-12';

export const INTERIOR_SOURCES = {
  infoFrFenetres: {
    label: 'info.fr, prix des fenêtres (page mise à jour le 22/10/2026, prix posés TTC à 10 %)',
    url: 'https://info.fr/fenetres/',
    date: '2026-10-22',
  },
  helloWatt: {
    label: 'Hello Watt, prix d’une fenêtre (23/12/2025)',
    url: 'https://www.hellowatt.fr/isolation/isolation-fenetre/prix',
    date: '2025-12-23',
  },
  infoFrPorte: {
    label: 'info.fr, changer une porte d’entrée : guide complet (27/12/2025)',
    url: 'https://info.fr/comment-changer-une-porte-dentree-guide-complet/',
    date: '2025-12-27',
  },
  // (J) Page sans date précise, « prix 2026 » : datée au 1er janvier 2026.
  abcVolets: {
    label: 'abctravaux, prix de pose d’un volet roulant (repères 2026)',
    url: 'https://www.abctravaux.org/prix-pose-volet-roulant/',
    date: '2026-01-01',
  },
  selectraAidesFenetres: {
    label: 'Selectra, aides pour changer ses fenêtres (mise à jour du 01/09/2026)',
    url: 'https://selectra.info/energie/renovation-energetique/isolation/aides-fenetres',
    date: '2026-09-01',
  },
  servicePublicEcoPtz: {
    label: 'Service-public.gouv.fr, fiche F19905 « Éco-prêt à taux zéro » (vérifiée le 01/09/2026, consultée le 12/12/2026)',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F19905',
    date: CONSULTED_INTERIOR,
  },
  bofipMenuiseries: {
    label:
      'BOFiP BOI-TVA-LIQ-30-20-95 du 09/09/2026, § 10, 30 et 60 : taux de 5,5 % pour les parois vitrées, portes d’entrée et volets isolants qui respectent l’article 30-0 D bis de l’annexe IV au CGI, dans un logement achevé depuis au moins 2 ans',
    url: 'https://bofip.impots.gouv.fr/bofip/9417-PGP.html/identifiant=BOI-TVA-LIQ-30-20-95-20260909',
    date: '2026-09-09',
  },
  infoFrCuisine: {
    label: 'info.fr, prix d’une cuisine (page mise à jour le 21/10/2026)',
    url: 'https://info.fr/cuisine/',
    date: '2026-10-21',
  },
  habitatpresto: {
    label: 'Habitatpresto, prix d’une cuisine équipée (27/05/2025)',
    url: 'https://www.habitatpresto.com/mag/renovation-cuisine/prix-cuisine-equipee',
    date: '2025-05-27',
  },
  infoFrSdb: {
    label: 'info.fr, prix d’une salle de bain (page mise à jour le 22/10/2026, prix posés TTC à 10 %)',
    url: 'https://info.fr/salle-de-bain/',
    date: '2026-10-22',
  },
  abcSenior: {
    label: 'abctravaux, remplacer une baignoire par une douche senior (mise à jour du 13/11/2026, prix fournis et posés)',
    url: 'https://abctravaux.org/remplacement-baignoire-par-douche-senior-prix/',
    date: '2026-11-13',
  },
  servicePublicMaPrimeAdapt: {
    label: "Service-public.gouv.fr, fiche F37501 « MaPrimeAdapt' » (vérifiée le 01/01/2026, consultée le 12/12/2026)",
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F37501',
    date: CONSULTED_INTERIOR,
  },
  bofipAdapte: {
    label:
      'BOFiP BOI-TVA-LIQ-30-10-50 : taux de 5,5 % des équipements spécialement conçus pour les personnes handicapées, inscrits sur la liste de l’article 30-0 B de l’annexe IV au CGI',
    url: 'https://bofip.impots.gouv.fr/bofip/1724-PGP.html/identifiant=BOI-TVA-LIQ-30-10-50-20240619',
    date: '2024-06-19',
  },
} as const satisfies Record<string, Source>;

/** Tranche de revenu fiscal du foyer : mêmes tranches que la famille Énergie, id du métier. */
export function trancheRevenusField(overrides: Partial<FieldDef> = {}): FieldDef {
  return { ...rfrField(), id: 'trancheRevenus', ...overrides };
}

/**
 * Prime CEE pour le remplacement de fenêtres (fiche BAR-EN-104) : €/m² de menuiserie remplacée.
 * Par défaut, le bas de la fourchette publiée (12 €/m²) pour tous les ménages ; l'entreprise peut
 * ajouter ses montants `jaune` et `bleu` (bonification des ménages modestes et très modestes).
 */
export function ceeFenetres(): AidTable {
  return {
    id: 'cee-fenetres',
    label: "Prime CEE pour le remplacement de fenêtres (fiche BAR-EN-104)",
    authority: "Fournisseurs d'énergie signataires",
    amounts: { standard: 12 },
    conditions: [
      'Remplacement de fenêtres à simple vitrage, dans un logement achevé depuis plus de 2 ans.',
      'Travaux réalisés par une entreprise RGE, prime demandée avant la signature du devis.',
    ],
    validFrom: '2026-09-01',
    validUntil: '2026-12-31',
    source: {
      ...INTERIOR_SOURCES.selectraAidesFenetres,
      label: `${INTERIOR_SOURCES.selectraAidesFenetres.label} : environ 12 à 50 € par m² de vitrage selon la zone, les revenus et l’opérateur ; bas de la fourchette retenu`,
    },
  };
}

/** Éco-PTZ : plafond d'une action sur les parois vitrées (affiché, jamais déduit). */
export function ecoPtz(): AidTable {
  return {
    id: 'eco-ptz',
    label: 'Éco-prêt à taux zéro',
    authority: "Banques ayant signé une convention avec l'État",
    amounts: { 'parois-vitrees': 7000 },
    conditions: ['Résidence principale, logement achevé depuis plus de 2 ans, entreprise RGE.'],
    validFrom: '2026-01-01',
    validUntil: '2026-12-31',
    source: { ...INTERIOR_SOURCES.servicePublicEcoPtz, label: `${INTERIOR_SOURCES.servicePublicEcoPtz.label} : 7 000 € pour une action sur les parois vitrées` },
  };
}

/**
 * MaPrimeAdapt' 2026 : taux par catégorie de revenus (`taux.bleu` 70 %, `taux.jaune` 50 %), plafond
 * de 22 000 € HT de travaux. Les plafonds de ressources sont ceux de l'Anah (`anahCeilings2026`).
 */
export function maprimeadapt2026(): AidTable {
  return {
    id: 'maprimeadapt-2026',
    label: "MaPrimeAdapt'",
    authority: 'Anah',
    amounts: { 'taux.bleu': 70, 'taux.jaune': 50 },
    ceilings: { depense: 22000 },
    conditions: [
      '70 ans ou plus ; 60 à 69 ans avec un classement GIR ; ou handicap reconnu (taux d’incapacité d’au moins 50 %, PCH, AEEH ou AAH).',
      'Revenus très modestes (70 %) ou modestes (50 %), plafond de 22 000 € HT de travaux.',
      'Accompagnement par un assistant à maîtrise d’ouvrage ; travaux commencés après l’accord de l’Anah.',
    ],
    validFrom: '2026-01-01',
    validUntil: '2026-12-31',
    source: {
      ...INTERIOR_SOURCES.servicePublicMaPrimeAdapt,
      label: `${INTERIOR_SOURCES.servicePublicMaPrimeAdapt.label} : 70 % ou 50 % des travaux selon les revenus, plafond de 22 000 € HT`,
    },
  };
}

export { ENERGY_SOURCES };
