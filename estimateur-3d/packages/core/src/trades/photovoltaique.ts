/**
 * Photovoltaïque en toiture (brief, métier 14).
 * Calepinage : le pan déclaré est rempli de modules de 425 Wc (1,722 × 1,134 m), avec une marge
 * (J) ; même règle que la scène 3D (`solarLayout` du carport), vérifiée par un test de l'interface.
 * Puissance = nombre de modules × 425 Wc. Prix Selectra (TTC convertis à 20 %) : 2 €/Wc à 3 kWc,
 * environ 1,67 €/Wc à 6 et 9 kWc, interpolés. TVA : 20 % ; le taux de 5,5 % (9 kWc au plus et six
 * critères depuis le 01/12/2026) n'est jamais appliqué d'office, ses conditions sont affichées.
 * Production : productible du département (PVGIS à angle optimal, Selectra), corrigé de
 * l'inclinaison et de l'orientation. Économies : part autoconsommée au prix du kWh, surplus vendu
 * 1,1 c€/kWh. Aucune aide : prime à l'autoconsommation supprimée, pas de MaPrimeRénov'.
 */
import { climateOf } from '../climate';
import type { EnergyDraft, EnergySavings, EnergySizing } from '../energy';
import { energyFamily, PAC_SAVINGS, SAVINGS_SOURCES } from '../energy';
import type { DerivedQuantity, Notice } from '../estimate';
import { frEnergie } from '../i18n/fr-energie';
import { frPv } from '../i18n/fr-photovoltaique';
import type { Source } from '../schema';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

const t = { ...frEnergie, pv: frPv };

export const PV_SHAPES = ['deux-pans', 'quatre-pans', 'plat', 'appentis'] as const;
export const PV_ORIENTATIONS = ['sud', 'sud-est-ouest', 'est-ouest'] as const;
export const PV_PRESENCE = ['souvent', 'parfois', 'rarement'] as const;
export const PV_LOADS = ['vehicule', 'pac', 'ballon', 'piscine'] as const;
export const PV_BATTERY = ['oui', 'non', 'ne-sait-pas'] as const;
export const PV_RANGES = ['standard', 'premium'] as const;
export type PvShape = (typeof PV_SHAPES)[number];
export type PvOrientation = (typeof PV_ORIENTATIONS)[number];

export const PV_VAT = { installation: 'pv-installation' } as const;

export const PV_GRID = {
  /** Prix complet (modules, onduleur, pose, mise en service) par Wc, aux trois puissances repères. */
  wc3: 'pv.installation.3kwc',
  wc6: 'pv.installation.6kwc',
  wc9: 'pv.installation.9kwc',
  batteryMateriel: 'pv.batterie.materiel',
  batteryPose: 'pv.batterie.pose',
  premium: 'pv.supplement-premium',
  raccordement: 'pv.raccordement',
} as const;

/** Module de référence, identique à celui de la scène 3D (format courant de 108 demi-cellules). */
export const PV_MODULE = { long: 1.722, short: 1.134, gap: 0.02, wattPeak: 425 } as const;

/**
 * Géométrie du pan (J) : rectangle deux fois plus large que long dans la pente ; pan en trapèze
 * pour quatre pans (arêtiers à 45° en plan) ; toit plat 1,5 fois plus large que profond, modules
 * sur supports inclinés à 10° vers le sud, rangées espacées de 0,6 m, 1 m de marge (acrotère).
 */
export const PV_ROOF = {
  panRatio: 2,
  margin: 0.3,
  flatRatio: 1.5,
  flatMargin: 1,
  flatTilt: 10,
  flatRowGap: 0.6,
  minSurface: 10,
  maxSurface: 80,
  maxPitch: 45,
} as const;

/** Seuil de puissance du taux de 5,5 % et repères de prix. */
export const PV_LIMITS = { reducedMaxKwc: 9, priceKwc: [3, 6, 9] } as const;

/**
 * Production (J) : pertes d'inclinaison de Selectra (à plat −10 à −15 %, optimum de 30 à 35°,
 * 60° −20 à −25 %, milieux retenus) ; orientation à 30° : sud 100 %, sud-est 95 %, est 80 %
 * (choisir.com), atténuée linéairement sous 30° (un module à plat n'a pas d'orientation).
 */
export const PV_PRODUCTION = {
  tilt: [
    [0, 0.875],
    [30, 1],
    [35, 1],
    [60, 0.775],
  ] as ReadonlyArray<readonly [number, number]>,
  orientation: { sud: 1, 'sud-est-ouest': 0.95, 'est-ouest': 0.8 } as Record<PvOrientation, number>,
  spread: 0.1,
} as const;

/** Économies : part autoconsommée (Selectra), électricité et rachat du surplus. */
export const PV_SAVINGS = { selfConsumption: 0.65, surplusPrice: 0.011, margin: 0.15 } as const;

export const PV_SOURCES = {
  prix: {
    label: 'Selectra, prix des panneaux solaires photovoltaïques (2026)',
    url: 'https://selectra.info/energie/solaire/prix',
    date: '2026-06-16',
  },
  productible: {
    label: 'Selectra, productible photovoltaïque par département à angle optimal (PVGIS, Commission européenne ; modules cristallins, 14 % de pertes)',
    url: 'https://selectra.info/energie/solaire/installation-orientation-inclinaison',
    date: '2026-09-01',
  },
  inclinaison: {
    label: 'Selectra, rendement d’un panneau solaire : à plat −10 à −15 %, angle optimal de 30 à 35°, 60° −20 à −25 %',
    url: 'https://selectra.info/energie/solaire/rendement-panneaux',
    date: '2026-06-18',
  },
  orientation: {
    label: 'Choisir.com, orientation et inclinaison des panneaux solaires : sud 100 %, sud-est 95 %, est 80 %',
    url: 'https://www.choisir.com/energie/articles/137322/choisir-lorientation-et-linclinaison-de-panneaux-solaires-le-guide-complet',
    date: '2024-12-18',
  },
  rachat: {
    label: 'Selectra, tarifs de rachat du surplus au 3e trimestre 2026 : 1,1 c€/kWh pour une demande de raccordement déposée depuis le 05/06/2026, prime à l’autoconsommation supprimée',
    url: 'https://selectra.info/energie/actualites/renovation-energetique/tarifs-revente-electricite-solaire-t3-2026',
    date: '2026-06-23',
  },
  tva: {
    label: 'Hello Watt, TVA à 5,5 % des installations solaires : six critères depuis le 01/12/2026 (arrêté du 10/11/2026)',
    url: 'https://www.hellowatt.fr/blog/nouveaux-criteres-2026-tva-solaire/',
    date: '2026-11-25',
  },
} as const satisfies Record<string, Source>;

/**
 * Productible annuel à angle optimal, kWh par kWc (Selectra, d'après PVGIS), pour les 96
 * départements métropolitains. Valeur de la source reprise telle quelle, y compris le 04 (1 155),
 * plus bas que ses voisins.
 */
export const PV_YIELD: Readonly<Record<string, number>> = {
  '01': 1228, '02': 1009, '03': 1198, '04': 1155, '05': 1328, '06': 1336, '07': 1340, '08': 1056, '09': 1239,
  '10': 1157, '11': 1312, '12': 1306, '13': 1545, '14': 1146, '15': 1230, '16': 1248, '17': 1296, '18': 1202,
  '19': 1230, '2A': 1422, '2B': 1510, '21': 1158, '22': 1105, '23': 1175, '24': 1249, '25': 1132, '26': 1348,
  '27': 1140, '28': 1187, '29': 1094, '30': 1453, '31': 1321, '32': 1297, '33': 1260, '34': 1504, '35': 1156,
  '36': 1187, '37': 1217, '38': 1296, '39': 1184, '40': 1231, '41': 1181, '42': 1259, '43': 1256, '44': 1216,
  '45': 1151, '46': 1282, '47': 1284, '48': 1309, '49': 1209, '50': 1103, '51': 1176, '52': 1118, '53': 1117,
  '54': 1115, '55': 1089, '56': 1160, '57': 1115, '58': 1188, '59': 1073, '60': 1101, '61': 1115, '62': 1077,
  '63': 1244, '64': 1181, '65': 1167, '66': 1329, '67': 1132, '68': 1220, '69': 1258, '70': 1165, '71': 1199,
  '72': 1156, '73': 1183, '74': 1110, '75': 1147, '76': 1084, '77': 1150, '78': 1136, '79': 1231, '80': 1091,
  '81': 1282, '82': 1294, '83': 1396, '84': 1550, '85': 1256, '86': 1222, '87': 1219, '88': 1131, '89': 1171,
  '90': 1172, '91': 1160, '92': 1149, '93': 1128, '94': 1131, '95': 1119,
};

/* ------------------------------------------------------------------ calepinage */

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export interface PvPan {
  /** Largeur à l'égout (m). */
  width: number;
  /** Longueur dans la pente (m) ; profondeur pour un toit plat. */
  length: number;
  /** Largeur au faîtage : plus courte que `width` pour un pan de toit à quatre pans. */
  topWidth: number;
}

/** Pan de `surface` m² pour une forme et une pente (degrés). */
export function pvPan(shape: PvShape, surface: number, pitch: number): PvPan {
  const area = clamp(surface, PV_ROOF.minSurface, PV_ROOF.maxSurface);
  if (shape === 'plat') {
    const length = Math.sqrt(area / PV_ROOF.flatRatio);
    const width = length * PV_ROOF.flatRatio;
    return { width, length, topWidth: width };
  }
  const length = Math.sqrt(area / PV_ROOF.panRatio);
  if (shape !== 'quatre-pans') return { width: length * PV_ROOF.panRatio, length, topWidth: length * PV_ROOF.panRatio };
  // Trapèze de largeur moyenne 2 L : arêtiers à 45° en plan, chacun rentre de L × cos(pente).
  const run = length * Math.cos((clamp(pitch, 0, PV_ROOF.maxPitch) * Math.PI) / 180);
  return { width: 2 * length + run, length, topWidth: 2 * length - run };
}

export interface PvLayout {
  pan: PvPan;
  orientation: 'portrait' | 'landscape';
  columns: number;
  rows: number;
  count: number;
  kWc: number;
}

/** Nombre de modules de `size` dans `available` mètres, marges déjà retirées. */
function fitInside(available: number, size: number): number {
  return Math.max(0, Math.floor((available + PV_MODULE.gap + 1e-9) / (size + PV_MODULE.gap)));
}

/**
 * Calepinage du pan : grille de modules en portrait ou en paysage (la plus fournie), marge sur
 * chaque bord ; sur un pan en trapèze, la largeur utile est celle du haut de la dernière rangée ;
 * sur un toit plat, rangées de modules en paysage inclinés à 10°, espacées.
 */
export function pvLayout(shape: PvShape, surface: number, pitch: number): PvLayout {
  const pan = pvPan(shape, surface, pitch);
  const { long, short, gap, wattPeak } = PV_MODULE;
  let best = { orientation: 'portrait' as PvLayout['orientation'], columns: 0, rows: 0 };
  if (shape === 'plat') {
    const depth = short * Math.cos((PV_ROOF.flatTilt * Math.PI) / 180) + PV_ROOF.flatRowGap;
    const rows = Math.max(0, Math.floor((pan.length - 2 * PV_ROOF.flatMargin + PV_ROOF.flatRowGap + 1e-9) / depth));
    const columns = fitInside(pan.width - 2 * PV_ROOF.flatMargin, long);
    best = { orientation: 'landscape', columns, rows };
  } else {
    const inset = (pan.width - pan.topWidth) / 2 / pan.length;
    for (const orientation of ['portrait', 'landscape'] as const) {
      const sizeU = orientation === 'portrait' ? short : long;
      const sizeV = orientation === 'portrait' ? long : short;
      const maxRows = fitInside(pan.length - 2 * PV_ROOF.margin, sizeV);
      for (let rows = maxRows; rows >= 1; rows -= 1) {
        const top = PV_ROOF.margin + rows * sizeV + (rows - 1) * gap;
        const columns = fitInside(pan.width - 2 * inset * top - 2 * PV_ROOF.margin, sizeU);
        if (columns * rows > best.columns * best.rows) best = { orientation, columns, rows };
        if (inset === 0) break;
      }
    }
  }
  const count = best.columns * best.rows;
  return { pan, ...best, count, kWc: Math.round(count * wattPeak) / 1000 };
}

/* ------------------------------------------------------------------ production */

function interpolate(points: ReadonlyArray<readonly [number, number]>, x: number): number {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  for (let index = 1; index < points.length; index += 1) {
    const [x1, y1] = points[index]!;
    const [x0, y0] = points[index - 1]!;
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return last[1];
}

/** Part du productible optimal obtenue avec cette inclinaison et cette orientation. */
export function pvOrientationFactor(orientation: PvOrientation, tilt: number): number {
  const tiltFactor = interpolate(PV_PRODUCTION.tilt, clamp(tilt, 0, 90));
  const loss = 1 - PV_PRODUCTION.orientation[orientation];
  return tiltFactor * (1 - loss * Math.min(1, clamp(tilt, 0, 90) / 30));
}

/** Production annuelle (kWh) ; null hors des 96 départements métropolitains. */
export function pvProduction(kWc: number, department: string | null, orientation: PvOrientation, tilt: number): number | null {
  const productible = department === null ? undefined : PV_YIELD[department];
  if (productible === undefined) return null;
  return kWc * productible * pvOrientationFactor(orientation, tilt);
}

/* ------------------------------------------------------------------ prix */

/** Prix HT par Wc à cette puissance : repères à 3, 6 et 9 kWc, interpolés, constants au-delà. */
function pricePerWc(ctx: TradeContext, kWc: number): number {
  const [p3, p6, p9] = PV_LIMITS.priceKwc;
  const points: Array<[number, number]> = [
    [p3, ctx.grid.price(PV_GRID.wc3)],
    [p6, ctx.grid.price(PV_GRID.wc6)],
    [p9, ctx.grid.price(PV_GRID.wc9)],
  ];
  return interpolate(points, kWc);
}

const round10 = (value: number): number => Math.round(value / 10) * 10;

function computePv(ctx: TradeContext): TradeComputation {
  const shape = ctx.option('formeToit') as PvShape;
  const flat = shape === 'plat';
  // Toit plat : orientation et inclinaison ne sont pas demandées (supports orientés au sud).
  const orientation = (flat ? 'sud' : ctx.optionOr('orientation', 'sud')) as PvOrientation;
  const pitch = flat ? PV_ROOF.flatTilt : clamp(ctx.numberOr('inclinaison', 30), 0, PV_ROOF.maxPitch);
  const surface = clamp(ctx.number('surfacePan'), PV_ROOF.minSurface, PV_ROOF.maxSurface);
  const layout = pvLayout(shape, surface, pitch);
  const battery = ctx.option('batterie');
  const premium = ctx.option('gamme') === 'premium';
  const climate = climateOf(ctx.region.department);
  const overseas = climate.kind === 'outre-mer';
  const priced = layout.count > 0 && !overseas;
  const vatRuleId = PV_VAT.installation;

  /* Lignes. */
  const lines: DraftLine[] = [];
  const kWcText = layout.kWc;
  lines.push({
    id: 'installation',
    label: layout.count > 0 ? t.pv.installation(layout.count, PV_MODULE.wattPeak, kWcText) : t.pv.installationNone,
    category: 'supply',
    quantity: priced ? kWcText : 1,
    unit: priced ? t.units.kwc : t.units.flatFee,
    unitPriceHT: priced ? Math.round(pricePerWc(ctx, kWcText) * 1000 * 100) / 100 : 0,
    gridKeys: [PV_GRID.wc3, PV_GRID.wc6, PV_GRID.wc9],
    vatRuleId,
    main: true,
  });
  if (priced && premium) {
    lines.push({
      id: 'premium',
      label: t.pv.premium,
      category: 'option',
      quantity: 1,
      unit: t.units.flatFee,
      unitPriceHT: ctx.grid.price(PV_GRID.premium),
      gridKeys: [PV_GRID.premium],
      vatRuleId,
    });
  }
  if (priced && battery === 'oui') {
    // (J) Position dans la fourchette de la source : de 3 à 6 kWc, batterie de 3 000 W à 6 000 W.
    const position = clamp((kWcText - 3) / 3, 0, 1);
    lines.push(
      {
        id: 'batterie',
        label: t.pv.battery,
        category: 'option',
        quantity: 1,
        unit: t.units.unit,
        unitPriceHT: ctx.grid.priceAt(PV_GRID.batteryMateriel, position),
        gridKeys: [PV_GRID.batteryMateriel],
        vatRuleId,
      },
      {
        id: 'batterie-pose',
        label: t.pv.batteryPose,
        category: 'labor',
        quantity: 1,
        unit: t.units.flatFee,
        unitPriceHT: ctx.grid.priceAt(PV_GRID.batteryPose, position),
        gridKeys: [PV_GRID.batteryPose],
        vatRuleId,
      },
    );
  }
  if (priced) {
    lines.push({
      id: 'raccordement',
      label: t.pv.connection,
      category: 'admin',
      quantity: 1,
      unit: t.units.flatFee,
      unitPriceHT: ctx.grid.price(PV_GRID.raccordement),
      gridKeys: [PV_GRID.raccordement],
      vatRuleId,
    });
  }

  /* Production et économies. */
  const production = priced ? pvProduction(layout.kWc, ctx.region.department, orientation, pitch) : null;
  let sizing: EnergySizing | null = null;
  let sizingNote: string | null = null;
  let savings: EnergySavings | null = null;
  let savingsNote: string | null = null;
  const orientationLabel = flat ? t.pv.flatOrientation : ctx.label('orientation', orientation).toLowerCase();
  if (layout.count === 0) {
    sizingNote = t.pv.noModule;
  } else if (overseas) {
    sizingNote = t.pv.overseas;
  } else if (production === null) {
    sizingNote = t.pv.noDepartment;
  } else {
    const department = ctx.region.department!;
    const factor = pvOrientationFactor(orientation, pitch);
    sizing = {
      label: t.pv.productionLabel,
      unit: t.pv.productionUnit,
      value: round10(production),
      low: round10(production * (1 - PV_PRODUCTION.spread)),
      high: round10(production * (1 + PV_PRODUCTION.spread)),
      assumptions: [
        t.pv.assumptionModules(layout.count, PV_MODULE.wattPeak, layout.kWc, layout.rows),
        t.pv.assumptionYield(department, PV_YIELD[department]!),
        flat ? t.pv.assumptionFlat(PV_ROOF.flatTilt, factor) : t.pv.assumptionFactor(orientationLabel, pitch, factor),
        t.pv.assumptionSpread,
        t.pv.toConfirm,
      ],
      sources: [PV_SOURCES.productible, PV_SOURCES.inclinaison, PV_SOURCES.orientation],
    };
    const bill = ctx.numberOr('facture', 0);
    const price = PAC_SAVINGS.electricityPrice;
    const consumption = (bill * 12) / price;
    const selfConsumed = Math.min(production * PV_SAVINGS.selfConsumption, consumption);
    const central = selfConsumed * price + (production - selfConsumed) * PV_SAVINGS.surplusPrice;
    if (central > 0) {
      savings = {
        low: round10(central * (1 - PV_SAVINGS.margin)),
        high: round10(central * (1 + PV_SAVINGS.margin)),
        assumptions: [
          t.pv.savingsSelf(PV_SAVINGS.selfConsumption, selfConsumed < production * PV_SAVINGS.selfConsumption, bill, consumption),
          t.savings.electricity(price),
          t.pv.savingsSurplus(PV_SAVINGS.surplusPrice),
          t.pv.savingsMargin,
          t.pv.savingsInverter,
        ],
        sources: [PV_SOURCES.prix, SAVINGS_SOURCES[1]!, PV_SOURCES.rachat],
      };
    } else {
      savingsNote = t.pv.savingsNone;
    }
  }
  if (!sizing && sizingNote) savingsNote = t.pv.savingsNotComputed;

  const energy: EnergyDraft = {
    sizing,
    sizingNote,
    sizingTitle: t.pv.productionLabel,
    aids: [],
    aidNotes: [t.pv.noPrime, t.pv.noMpr],
    aidsTitle: t.pv.aidsTitle,
    savings,
    savingsNote,
  };

  /* Avis. */
  const notices: Notice[] = [];
  if (layout.count === 0) notices.push({ kind: 'info', code: 'pv-pan-trop-petit', severity: 'warning', text: t.pv.notices.tooSmall });
  if (overseas) notices.push({ kind: 'info', code: 'pv-outre-mer', severity: 'warning', text: t.pv.notices.overseas });
  if (production !== null) notices.push({ kind: 'info', code: 'pv-production', severity: 'info', text: t.pv.notices.production, source: PV_SOURCES.productible });
  if (overseas) {
    notices.push({ kind: 'vat', code: 'pv-tva', severity: 'info', text: t.overseasVat });
  } else {
    // Code `vat-<règle>` : le moteur fait de ce détail et de la TVA retenue un seul paragraphe.
    const vatText = layout.kWc > PV_LIMITS.reducedMaxKwc ? `${t.pv.notices.vat} ${t.pv.notices.vatHighPower(layout.kWc)}` : t.pv.notices.vat;
    notices.push({ kind: 'vat', code: `vat-${vatRuleId}`, severity: 'info', text: vatText, source: PV_SOURCES.tva });
  }
  // Le tarif de rachat cité vaut pour la métropole ; en outre-mer, l'entreprise l'indique.
  if (!overseas) notices.push({ kind: 'info', code: 'pv-rachat', severity: 'info', text: t.pv.notices.surplus, source: PV_SOURCES.rachat });
  notices.push({ kind: 'urbanism', code: 'pv-urbanisme', severity: 'info', title: t.pv.notices.urbanismTitle, text: t.pv.notices.urbanism, badge: 'dp' });
  if (flat) notices.push({ kind: 'info', code: 'pv-toit-plat', severity: 'info', text: t.pv.notices.flat });
  if (battery === 'oui') notices.push({ kind: 'info', code: 'pv-batterie', severity: 'info', text: t.pv.notices.battery });
  if (battery === 'ne-sait-pas') notices.push({ kind: 'info', code: 'pv-batterie', severity: 'info', text: t.pv.notices.batteryUnsure });
  const presence = ctx.optionOr('presenceJournee', '');
  const loads = Array.isArray(ctx.input['pilotables']) ? (ctx.input['pilotables'] as unknown[]).filter((id) => typeof id === 'string') : [];
  if (presence === 'rarement' || loads.length > 0) {
    notices.push({ kind: 'info', code: 'pv-autoconsommation', severity: 'info', text: presence === 'rarement' ? t.pv.notices.absent : t.pv.notices.loads });
  }
  notices.push({ kind: 'info', code: 'pv-onduleur', severity: 'info', text: t.pv.notices.inverter, source: PV_SOURCES.prix });

  /* Quantités affichées. */
  const derived: DerivedQuantity[] = [];
  if (layout.count > 0) {
    derived.push({ id: 'puissance', label: t.pv.derivedPower, value: layout.kWc, unit: t.units.kwc });
    derived.push({ id: 'panneaux', label: t.pv.derivedModules, value: layout.count, unit: '' });
  }
  if (production !== null) derived.push({ id: 'production', label: t.pv.derivedProduction, value: round10(production), unit: 'kWh/an' });
  derived.push({ id: 'surface', label: t.pv.derivedSurface, value: surface, unit: 'm²' });

  return { lines, derived, notices, energy };
}

export const photovoltaiqueModule: TradeModule = {
  id: 'photovoltaique',
  requiredGridKeys: Object.values(PV_GRID),
  requiredVatRules: [PV_VAT.installation],
  requiredFields: {
    formeToit: PV_SHAPES,
    orientation: PV_ORIENTATIONS,
    inclinaison: null,
    surfacePan: null,
    facture: null,
    presenceJournee: PV_PRESENCE,
    pilotables: PV_LOADS,
    batterie: PV_BATTERY,
    gamme: PV_RANGES,
    cp: null,
  },
  offers: null,
  energy: energyFamily,
  compute: computePv,
  score: () => [],
};
