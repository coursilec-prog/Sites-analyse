/**
 * Chaînes françaises du métier photovoltaïque (famille Énergie : voir aussi fr-energie.ts).
 * Mêmes règles que fr.ts : espaces ordinaires à l'écriture, puis `typo()`, nombres via `format.ts`.
 */
import { formatEuro, formatNumber, formatPercent } from './format';
import { withTypography } from './helpers';

export const frPv = withTypography({
  installation: (count: number, wattPeak: number, kWc: number) =>
    `Installation photovoltaïque de ${formatNumber(kWc, 2)} kWc : ${formatNumber(count)} modules de ${formatNumber(wattPeak)} Wc, onduleur, pose et mise en service`,
  installationNone: 'Installation photovoltaïque : toiture à étudier par l’entreprise',
  premium: 'Supplément de la gamme premium (modules et gestionnaire d’énergie visant les critères de la TVA à 5,5 %)',
  battery: 'Batterie de stockage',
  batteryPose: 'Installation de la batterie',
  connection: 'Raccordement au réseau public d’électricité (Enedis)',
  flatOrientation: 'au sud, sur supports',
  productionLabel: 'Production solaire estimée',
  productionUnit: 'kWh par an',
  noModule: 'Avec les marges retenues, aucun module ne tient sur ce pan : production non estimée.',
  overseas: 'Production non estimée en outre-mer : les repères utilisés ici valent pour la métropole.',
  noDepartment: 'Indiquez un code postal de métropole pour estimer la production.',
  assumptionModules: (count: number, wattPeak: number, kWc: number, rows: number) =>
    `${formatNumber(count)} modules de ${formatNumber(wattPeak)} Wc sur ${formatNumber(rows)} ${rows > 1 ? 'rangées' : 'rangée'}, soit ${formatNumber(kWc, 2)} kWc, avec une marge libre sur chaque bord du pan.`,
  assumptionYield: (department: string, value: number) =>
    `Productible de votre département (${department}) : ${formatNumber(value)} kWh par kWc et par an à angle optimal (PVGIS, Commission européenne, repris par Selectra).`,
  assumptionFactor: (orientation: string, pitch: number, factor: number) =>
    `Pan orienté ${orientation}, incliné à ${formatNumber(pitch)}° : ${formatPercent(factor, 0)} du productible optimal.`,
  assumptionFlat: (tilt: number, factor: number) =>
    `Toit plat : modules sur supports inclinés à ${formatNumber(tilt)}° vers le sud, ${formatPercent(factor, 0)} du productible optimal.`,
  assumptionSpread: 'Fourchette de ±10 % autour du calcul ; ombrages et masques non compris.',
  toConfirm: 'Ordre de grandeur : l’entreprise le confirme par une étude (ombrages, charpente, raccordement).',
  savingsSelf: (rate: number, capped: boolean, bill: number, consumption: number) =>
    `Part autoconsommée : ${formatPercent(rate, 0)} de la production (repère ADEME / IEA PVPS cité par Selectra)${
      capped ? ', plafonnée à votre consommation estimée' : ''
    } ; facture d’électricité déclarée de ${formatEuro(bill)} par mois, soit environ ${formatNumber(Math.round(consumption / 100) * 100)} kWh par an.`,
  savingsSurplus: (price: number) =>
    `Surplus vendu ${formatNumber(price * 100, 1)} c€ le kWh (contrat de 20 ans, demande de raccordement déposée depuis le 05/06/2026).`,
  savingsMargin: 'Fourchette de ±15 % autour du calcul ; prix de l’électricité constant, abonnement non compris.',
  savingsInverter: 'Remplacement de l’onduleur, environ tous les 10 ans (de 1 000 à 2 000 €) : non compté.',
  savingsNone: 'Économies non estimées : la facture déclarée ne laisse pas d’économie avec ces hypothèses.',
  savingsNotComputed: 'Économies non estimées sans production estimée.',
  aidsTitle: 'Aides publiques',
  noPrime:
    'Prime à l’autoconsommation supprimée pour les demandes de raccordement déposées depuis le 05/06/2026 : aucune aide publique n’est estimée ici.',
  noMpr: 'MaPrimeRénov’ ne finance pas les panneaux photovoltaïques.',
  derivedPower: 'Puissance',
  derivedModules: 'Panneaux',
  derivedProduction: 'Production',
  derivedSurface: 'Surface du pan',
  notices: {
    tooSmall: 'Avec les marges retenues, aucun module ne tient sur ce pan : l’entreprise étudie la toiture et chiffre le projet.',
    overseas: 'Outre-mer : prix et production à établir par l’entreprise ; les repères utilisés ici valent pour la métropole.',
    production:
      'Production estimée à partir du productible de votre département, corrigé de l’inclinaison et de l’orientation : ordre de grandeur, à confirmer par une étude (ombrages, masques, état de la charpente).',
    /** Détail de la TVA retenue, à la suite de « TVA retenue : 20 % (installation photovoltaïque). » (moteur). */
    vat: 'Le taux réduit de 5,5 % ne s’applique, depuis le 01/12/2026, qu’à une installation de 9 kWc au plus qui remplit tous les critères de l’arrêté du 10/11/2026 : bilan carbone inférieur à 530 kgCO2eq par kWc, faible teneur en argent, plomb et cadmium, gestionnaire d’énergie qui pilote au moins un appareil, modules résistant à la grêle, pose par une entreprise qualifiée ; le taux dépend donc du matériel retenu.',
    vatHighPower: (kWc: number) => `Avec ${formatNumber(kWc, 2)} kWc, au-delà de 9 kWc, le taux de 5,5 % ne s’applique pas.`,
    surplus:
      'Surplus vendu 1,1 c€ le kWh, avec un contrat de 20 ans, pour une demande de raccordement déposée depuis le 05/06/2026 ; la prime à l’autoconsommation est supprimée.',
    urbanismTitle: 'Déclaration préalable',
    urbanism:
      'Des panneaux posés en toiture demandent une déclaration préalable de travaux en mairie, et l’accord de l’architecte des Bâtiments de France en secteur protégé.',
    flat: 'Toit plat : l’étanchéité, le lestage et la tenue au vent des supports sont vérifiés par l’entreprise.',
    battery: 'La batterie garde une partie du surplus pour le soir : son effet sur la part autoconsommée n’est pas chiffré ici.',
    batteryUnsure: 'Batterie non comptée : l’entreprise vous conseille selon vos horaires et votre consommation.',
    absent:
      'Absent en journée : la part autoconsommée peut être plus faible que l’hypothèse retenue ; faire fonctionner le ballon d’eau chaude ou le lave-linge en journée l’augmente.',
    loads:
      'Les appareils pilotables (ballon d’eau chaude, véhicule électrique, pompe à chaleur, piscine) peuvent fonctionner en journée pour consommer votre production : la part autoconsommée en dépend.',
    inverter: 'L’onduleur se remplace environ tous les 10 ans : de 1 000 à 2 000 € (repère Selectra).',
  },
});
