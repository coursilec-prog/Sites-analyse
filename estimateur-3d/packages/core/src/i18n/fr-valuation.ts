/**
 * Chaînes françaises de l'estimation immobilière (valuation.ts, métier immobilier).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatDateFr, formatNumber } from './format';
import { withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

export const frValuation = withTypography({
  adjustments: {
    surface: (surface: number, reference: number) =>
      t(`Surface de ${formatArea(surface)} (bien de référence du secteur : ${formatArea(reference)})`),
    land: (land: number, reference: number) => t(`Terrain de ${formatArea(land)} (bien de référence : ${formatArea(reference)})`),
    dependency: 'Stationnement ou cave',
    agencyReference: "Prix de référence de l'agence pour ce secteur",
    etat: (label: string) => t(`Bien ${label.charAt(0).toLowerCase()}${label.slice(1)}`),
    dpe: (energyClass: string) => t(`Étiquette énergie ${energyClass}`),
    floorGround: 'Rez-de-chaussée',
    floor: (floor: number, lift: boolean) =>
      t(`${formatNumber(floor)}e étage, ${lift ? 'avec ascenseur' : 'sans ascenseur'}`),
    outdoorFlat: 'Balcon, terrasse ou jardin',
    noOutdoorHouse: 'Maison sans terrasse ni jardin',
    view: 'Vue dégagée',
    marketUpdate: 'Évolution du marché depuis la période des ventes',
  },
  unpriced: (labels: string[]) =>
    t(
      `Faute de repère de prix publié, ${labels.length > 1 ? 'ces caractéristiques ne sont pas prises' : "cette caractéristique n'est pas prise"} en compte : ${labels.map((label) => label.charAt(0).toLowerCase() + label.slice(1)).join(', ')}. Un conseiller en tiendra compte lors d'une visite.`,
    ),
  dvfSource: (updatedAt: string) =>
    t(`Effet mesuré sur les ventes DVF de la zone (fichiers mis à jour le ${formatDateFr(updatedAt)})`),
  visitNeeded: {
    'no-market': t(
      "Nous ne disposons pas encore de ventes de référence pour afficher une fourchette : un conseiller peut estimer votre bien lors d'une visite.",
    ),
    'no-sector': t(
      "Votre code postal est en dehors des secteurs couverts par nos données de ventes : un conseiller peut estimer votre bien lors d'une visite.",
    ),
    'few-sales': (minSales: number) =>
      t(
        `Moins de ${formatNumber(minSales)} ventes comparables dans votre secteur : trop peu pour afficher une fourchette fiable. Un conseiller peut estimer votre bien lors d'une visite.`,
      ),
  },
  derived: {
    perSqm: 'Prix au m² estimé',
    surface: 'Surface habitable',
  },
  projet: {
    'moins-3-mois': 'Vente envisagée dans moins de 3 mois',
    '3-6-mois': 'Vente envisagée dans 3 à 6 mois',
    'plus-6-mois': 'Vente envisagée dans plus de 6 mois',
    curiosite: 'Simple curiosité',
    'succession-divorce': 'Succession ou divorce',
  },
});
