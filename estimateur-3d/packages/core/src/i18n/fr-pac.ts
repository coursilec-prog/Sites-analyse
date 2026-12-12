/**
 * Chaînes françaises du métier pompe à chaleur air/eau (famille Énergie : voir aussi fr-energie.ts).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { kw, withTypography } from './helpers';

export const frPac = withTypography({
  unit: (type: string, power: number) => `Pompe à chaleur air/eau ${type}, environ ${kw(power)}`,
  unitUnsized: (type: string) => `Pompe à chaleur air/eau ${type}`,
  typeUnknown: '(monobloc ou bi-bloc, à définir)',
  ecs: "Production d'eau chaude sanitaire intégrée",
  pose: 'Pose, raccordements et mise en service',
  desembouage: 'Désembouage du circuit de chauffage',
  deposeChaudiere: (energy: string) => `Dépose de la chaudière actuelle (${energy.toLowerCase()})`,
  deposeCuve: 'Dépose ou neutralisation de la cuve à fioul',
  reseau: 'Création du circuit de chauffage à eau et des émetteurs',
  derivedPower: 'Puissance estimée',
  derivedSurface: 'Surface chauffée',
  notices: {
    sizing:
      "La puissance et le prix dépendent de l'étude thermique : l'entreprise établit une note de dimensionnement lors de la visite technique.",
    highPower: (power: number) =>
      `Au-delà de 16 kW (environ ${kw(power)} ici), l'installation demande souvent une pompe à chaleur de forte puissance ou un appoint : prix à confirmer.`,
    emitters:
      "Radiateurs en fonte ou en acier : ils fonctionnent souvent avec une eau plus chaude. L'entreprise vérifie s'ils conviennent ou s'il faut une pompe à chaleur haute température.",
    electric:
      "Avec un chauffage électrique, il n'y a en général pas de circuit d'eau chaude : le circuit et les émetteurs sont à créer, poste chiffré par l'entreprise.",
    apartment:
      "En appartement, la pose d'une unité extérieure en façade ou sur un balcon demande l'accord de la copropriété.",
    noise:
      "L'unité extérieure fait du bruit : son emplacement, à distance des fenêtres et du voisinage, se choisit avec l'entreprise.",
    maintenance: 'Entretien obligatoire : de 150 à 175 € par an environ (repère de prix Selectra).',
    overseas:
      "Outre-mer : la puissance, le prix et le taux de TVA (2,10 % en Guadeloupe, en Martinique et à La Réunion, par exemple) sont à établir par l'entreprise.",
    noZone: 'Code postal non reconnu : la puissance et le prix sont à établir par l’entreprise.',
  },
  scoreFioul: 'Chauffage actuel au fioul',
  scoreGaz: 'Chauffage actuel au gaz',
});
