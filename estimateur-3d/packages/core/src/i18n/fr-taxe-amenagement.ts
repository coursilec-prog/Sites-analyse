/**
 * Chaînes françaises de la taxe d'aménagement (taxe-amenagement.ts, véranda et piscine).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatArea, formatEuro, formatPercent } from './format';
import { withTypography } from './helpers';
import { typo } from './typo';

const t = typo;

export const frTaxeAmenagement = withTypography({
  label: (year: number) => t(`Taxe d'aménagement estimée (barème ${year})`),
  base: (surface: number, unitValue: number) =>
    t(`Base : ${formatArea(surface)} × ${formatEuro(unitValue)} par m² (valeur forfaitaire).`),
  poolBase: (surface: number, unitValue: number) =>
    t(`Base : ${formatArea(surface)} de bassin × ${formatEuro(unitValue)} par m².`),
  ileDeFrance: t('Valeur forfaitaire Île-de-France.'),
  outsideIleDeFrance: t('Valeur forfaitaire hors Île-de-France.'),
  abatementApplied: (surface: number) =>
    t(`Abattement de 50 % appliqué sur ${formatArea(surface)} (100 premiers m² d'une résidence principale).`),
  abatementNotApplied: t(
    "Abattement de 50 % (100 premiers m² d'une résidence principale) non appliqué : à vérifier selon votre situation.",
  ),
  rates: (communal: number, departmental: number) =>
    t(`Taux retenus : part communale ${formatPercent(communal, 2)}, part départementale ${formatPercent(departmental, 2)}.`),
  defaultRates: t('Taux par défaut, à confirmer auprès de votre mairie.'),
  notInTotal: t("Montant payé à l'administration, non compris dans l'estimation des travaux."),
  outdated: (year: number) =>
    t(`Valeurs forfaitaires de la taxe d'aménagement au barème ${year} : à actualiser dans la grille.`),
});
