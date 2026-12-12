/**
 * Chaînes françaises du métier climatisation (famille Énergie : voir aussi fr-energie.ts).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatNumber } from './format';
import { kw, withTypography } from './helpers';

const MULTI_NAMES: Record<number, string> = { 2: 'bisplit', 3: 'trisplit', 4: 'quadrisplit' };

export const frClim = withTypography({
  roomFallback: (index: number) => `Pièce ${index}`,
  sizingLabel: 'Puissance de climatisation recommandée',
  sizingRoom: (name: string, area: number, exact: number, unit: number) =>
    `${name}, ${formatArea(area)} : environ ${kw(exact)}, unité de ${kw(unit)}.`,
  sizingDucted: (area: number, rooms: number, exact: number) =>
    `${formatArea(area)} en ${formatNumber(rooms)} pièce${rooms > 1 ? 's' : ''} desservie${rooms > 1 ? 's' : ''} par une unité gainable d’environ ${kw(exact)}.`,
  sizingMethod:
    'Calcul : surface × 2,5 m de hauteur sous plafond × 45 W par m³ (repère de Selectra), arrondi à la taille d’unité supérieure (2 ; 2,5 ; 3,5 ; 5 ou 7 kW).',
  sizingToConfirm:
    'Ordre de grandeur : orientation, vitrages et isolation changent la puissance utile, que l’entreprise confirme par une étude lors de la visite technique.',
  sizingOverseas:
    'Puissance non calculée en outre-mer : le repère utilisé ici vaut pour la métropole. L’entreprise dimensionne l’installation sur place.',
  sizingTooMany: 'Puissance non calculée au-delà de 8 pièces : l’entreprise étudie l’installation.',
  sizingNoRoom: 'Ajoutez au moins une pièce pour estimer la puissance.',
  needLabels: { reversible: 'réversible', rafraichir: 'froid seul' } as Record<string, string>,
  mono: (kind: string, need: string, unit: number, range: string) => `Climatiseur monosplit ${kind} ${need}, unité de ${kw(unit)} (gamme ${range})`,
  multi: (count: number, kind: string, need: string, units: string, range: string) =>
    `Climatisation ${MULTI_NAMES[count] ?? 'multisplit'} ${need} : unité extérieure et ${formatNumber(count)} unités ${kind} (${units}, gamme ${range})`,
  unitsList: (sizes: number[]) => sizes.map((size) => kw(size)).join(' + '),
  ducted: (exact: number, rooms: number) =>
    `Climatisation gainable : unité intérieure d’environ ${kw(exact)}, unité extérieure, gaines et bouches pour ${formatNumber(rooms)} pièce${rooms > 1 ? 's' : ''}`,
  ductedUnsized: (rooms: number) => `Climatisation gainable : unité intérieure, unité extérieure, gaines et bouches pour ${formatNumber(rooms)} pièce${rooms > 1 ? 's' : ''}`,
  cassette: (rooms: number) =>
    `Climatisation à cassette${rooms > 1 ? 's' : ''} encastrée${rooms > 1 ? 's' : ''} au plafond : ${formatNumber(rooms)} unité${rooms > 1 ? 's' : ''}, fourniture et pose`,
  unsized: (kind: string, rooms: number) => `Climatisation ${kind}, ${formatNumber(rooms)} pièce${rooms > 1 ? 's' : ''}, fourniture et pose`,
  kindLabels: { mural: 'murale', console: 'console', cassette: 'à cassette', gainable: 'gainable' } as Record<string, string>,
  kindMono: { mural: 'mural', console: 'console' } as Record<string, string>,
  kindPlural: { mural: 'murales', console: 'consoles', cassette: 'cassettes', gainable: 'gainables' } as Record<string, string>,
  rangeLabels: { standard: 'standard', silencieuse: 'silencieuse', design: 'design' } as Record<string, string>,
  pose: (what: string) => `Pose de ${what}, liaisons jusqu’à 5 m par unité`,
  poseMono: 'Pose du monosplit, liaisons jusqu’à 5 m',
  poseMulti: (count: number) => `Pose du ${MULTI_NAMES[count] ?? 'multisplit'}, liaisons jusqu’à 5 m par unité`,
  poseDucted: 'Pose du gainable, gaines et bouches, liaisons jusqu’à 5 m',
  commissioning: 'Mise en service (tirage au vide, contrôle d’étanchéité, réglages)',
  consoleSupplement: 'Supplément pour les unités consoles en multisplit',
  ductedCasing: 'Faux plafond ou coffrage pour passer les gaines',
  lines: (meters: number, units: number) =>
    `Liaisons frigorifiques au-delà de 5 m (${formatNumber(meters, 1)} m par unité${units > 1 ? `, ${formatNumber(units)} unités` : ''})`,
  concealed: 'Encastrement des liaisons dans les murs ou les cloisons',
  roof: 'Support et accès en toiture pour l’unité extérieure',
  derivedIndoor: 'Unités intérieures',
  derivedOutdoor: 'Unités extérieures',
  derivedOutlets: 'Bouches de soufflage',
  derivedPower: 'Puissance estimée',
  derivedSurface: 'Surface climatisée',
  leadTimePeak:
    'Délai d’intervention : de mai à juillet, période de forte demande, les délais des installateurs s’allongent. L’entreprise vous indique sa disponibilité.',
  leadTimeOffPeak:
    'Délai d’intervention : il s’allonge de mai à juillet, période de forte demande. Prévoir la pose avant le printemps facilite son organisation.',
  notices: {
    sizing:
      'La puissance de chaque unité est un ordre de grandeur : l’entreprise la confirme lors de la visite technique, selon l’orientation, les vitrages et l’isolation.',
    vatReversible:
      'TVA : 20 % sur le matériel, exclu du taux de 10 %, et 10 % sur la pose dans un logement achevé depuis plus de 2 ans (20 % sinon). Depuis le 18/07/2026, le taux de 5,5 % s’applique à l’ensemble si toutes ces conditions sont réunies : pompe à chaleur air/air réversible de 12 kW au plus, classe énergétique A+ en multisplit ou A++ en monosplit, en chaud comme en froid, fluide frigorigène conforme, appareil pilotable, fourni et posé par un professionnel dans un logement de plus de 2 ans. L’entreprise vous confirme le taux selon le modèle retenu.',
    vatHighPower: 'Avec une puissance estimée au-delà de 12 kW par unité extérieure, le taux de 5,5 % ne s’appliquerait pas.',
    vatCoolingOnly:
      'TVA : 20 % sur le matériel, exclu du taux de 10 %, et 10 % sur la pose dans un logement achevé depuis plus de 2 ans (20 % sinon). Un appareil qui rafraîchit seulement n’ouvre pas droit au taux de 5,5 % réservé aux pompes à chaleur air/air réversibles.',
    apartment:
      'En appartement, l’unité extérieure en façade ou sur un balcon demande l’accord de la copropriété.',
    urbanism:
      'Selon la commune et l’emplacement, une unité extérieure visible depuis la rue peut demander une déclaration préalable de travaux : la mairie vous le confirme.',
    refrigerant:
      'La mise en service d’un climatiseur à unités séparées revient à une entreprise titulaire d’une attestation de capacité pour la manipulation des fluides frigorigènes : demandez-la.',
    noise:
      'L’unité extérieure fait du bruit : son emplacement, à distance des fenêtres et du voisinage, se choisit avec l’entreprise.',
    extras:
      'Selon l’emplacement, un support particulier (console murale, pieds antivibratiles, dalle) ou une pompe de relevage des condensats peut s’ajouter : postes chiffrés par l’entreprise.',
    maintenance: 'Entretien conseillé chaque année : environ 100 € (repère de prix Selectra).',
    cassette:
      'Cassette : aucun repère de prix publié n’est retenu ici. L’entreprise chiffre l’installation, qui demande un faux plafond.',
    ducted:
      'Gainable : une unité cachée dans les combles ou un faux plafond souffle l’air par des gaines jusqu’à chaque pièce. L’entreprise vérifie la place disponible.',
    ductedNoAttic:
      'Sans combles accessibles, un faux plafond ou un coffrage est à créer pour passer les gaines : poste chiffré par l’entreprise.',
    tooMany: 'Au-delà de 8 pièces, l’installation est étudiée et chiffrée par l’entreprise.',
    noRoom: 'Ajoutez au moins une pièce à climatiser pour obtenir une estimation.',
    overseas:
      'Outre-mer : la puissance, le prix et le taux de TVA (2,10 % ou 8,50 % en Guadeloupe, en Martinique et à La Réunion, par exemple) sont à établir par l’entreprise.',
  },
  aids: {
    ceeLabel: 'Prime CEE « pompe à chaleur air/air » (fiche BAR-TH-129)',
    ceeAuthority: 'Fournisseurs d’énergie (certificats d’économies d’énergie)',
    ceeConditions: [
      'Pompe à chaleur air/air réversible de 12 kW au plus, avec un coefficient de performance saisonnier (SCOP) d’au moins 3,9.',
      'Logement achevé depuis plus de 2 ans.',
      'Travaux réalisés par une entreprise RGE.',
      'Offre de prime acceptée avant la signature du devis.',
    ],
    ceeNotSet:
      'Montant fixé par le fournisseur d’énergie qui verse la prime, selon la zone climatique et le modèle installé : non estimé ici. Repère Selectra du 23/07/2026 : de 300 à 900 € environ, à confirmer.',
    ceeCoolingOnly: 'Réservée aux pompes à chaleur air/air réversibles, qui chauffent aussi le logement.',
    ceeTooRecent: 'Réservée aux logements achevés depuis plus de 2 ans.',
    ceeHighPower:
      'La puissance estimée dépasse 12 kW par unité extérieure, limite de cette prime : l’entreprise vérifie l’éligibilité selon le modèle retenu.',
    ceeOverseas: 'Montant non estimé en outre-mer.',
    ceeAmount: (zone: string) => `Montant du barème de l’entreprise pour la zone climatique ${zone}.`,
    noMpr: 'MaPrimeRénov’ ne finance ni la climatisation ni les pompes à chaleur air/air.',
  },
});
