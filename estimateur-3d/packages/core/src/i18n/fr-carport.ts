/**
 * Chaînes françaises du métier carport.
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatPercent } from './format';
import { withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

export const frCarport = withTypography({
  structure: (material: string) => t(`Structure du carport (${material})`),
  roof: (label: string) => t(`Toit : ${label}`),
  solarRoof: 'Toit en panneaux solaires',
  snowWindDetail: (pct: number) => t(`majoration neige et vent de ${formatPercent(pct)} incluse`),
  parkingTax: t(
    "Un carport crée une aire de stationnement : il peut être soumis à la taxe d'aménagement et à la redevance d'archéologie préventive. Montants à vérifier auprès de votre mairie.",
  ),
  solarNotice: t(
    "Toit solaire : le prix comprend les panneaux, mais cette estimation n'affiche ni production ni économies d'électricité. L'entreprise vous proposera une étude solaire dédiée, avec ses hypothèses.",
  ),
  solarVat: t(
    'Toit solaire : TVA à 20 % retenue par défaut. Le taux de 5,5 % ne vaut que pour une installation de 9 kWc au plus qui remplit tous les critères réglementaires.',
  ),
  leadTime: t('Délai indicatif : pose en 1 à 2 jours, hors délai de fabrication et de dossier en mairie.'),
  internalNoSolarModule: t(
    "Carport solaire : le module photovoltaïque n'est pas encore branché, aucune production n'est estimée. Le toit solaire est chiffré au m² à partir de la grille.",
  ),
  internalSnowWindDefault: (department: string) =>
    t(`Majoration neige et vent : aucune valeur propre au département ${department} dans la grille, valeur par défaut appliquée.`),
});
