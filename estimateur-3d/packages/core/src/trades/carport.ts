/**
 * Carport (brief, métier 2).
 * Formule : base[matériau] × S (× majoration d'implantation) + toit (S × €/m²) + options + sol (S × €/m²) + pose,
 *           × coefficient neige/vent, puis coefficient du département (appliqué par le moteur).
 * Carport solaire : le toit est chiffré au m² depuis la grille, mais aucune production n'est estimée
 * tant que le module photovoltaïque (métier 14) n'existe pas ; une notice le dit clairement.
 */
import type { DerivedQuantity, Notice } from '../estimate';
import { fr } from '../i18n/fr';
import { frCarport } from '../i18n/fr-carport';
import type { LegalFlag } from '../schema';
import { assessUrbanism, urbanismNotice } from '../urbanism';
import { laborLines, leadTime, readZoneU, rectangleArea } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

export const CARPORT_MATERIALS = ['alu', 'bois', 'acier'] as const;
export const CARPORT_ROOFS = ['polycarbonate', 'bac-acier', 'solaire'] as const;
export const CARPORT_IMPLANTATIONS = ['autoporte', 'adosse', 'entre-murs'] as const;
export const CARPORT_OPTIONS = ['parois-laterales', 'led', 'borne-recharge', 'gouttiere', 'rangement', 'sans-poteau-central'] as const;
export const CARPORT_GROUNDS = ['plots', 'gravier-stabilise', 'dalle'] as const;
export const CARPORT_VEHICLES = ['1-vehicule', '2-vehicules', '3-vehicules', 'camping-car'] as const;

/**
 * Règles de TVA. Le BOFiP ne classe pas le carport :
 * (J) 10 % pour un carport adossé, assimilé à une avancée de toit (logement de plus de 2 ans), 20 % pour un autoporté.
 * (J) « Entre deux murs » est traité comme adossé, avec sa propre règle pour que l'entreprise puisse le régler à part.
 * Toit solaire : règles du photovoltaïque, 20 % par défaut (5,5 % seulement sous conditions, à forcer par config).
 */
export const CARPORT_VAT = {
  autoporte: 'carport-autoporte',
  adosse: 'carport-adosse',
  'entre-murs': 'carport-entre-murs',
  solar: 'carport-toit-solaire',
} as const;

export const CARPORT_GRID = {
  base: (material: string) => `base.${material}`,
  implantation: (id: string) => `majoration.implantation.${id}`,
  roof: (id: string) => `toit.${id}`,
  option: (id: string) => `option.${id}`,
  ground: (id: string) => `sol.${id}`,
  laborFlatFee: 'pose.forfait',
  hourlyRate: 'pose.taux-horaire',
  snowWindDefault: 'majoration.neige-vent.defaut',
  /** Clé facultative de la grille cliente : majoration neige/vent propre à un département. */
  snowWindPrefix: 'majoration.neige-vent.dept.',
  minimum: 'minimum-facturation',
} as const;

/** Préréglages de dimensions du brief (carports doubles), en mètres. */
export const CARPORT_PRESETS = [
  { id: 'deux-citadines', largeur: 5, profondeur: 5 },
  { id: 'standard', largeur: 6, profondeur: 5 },
  { id: 'deux-suv', largeur: 6, profondeur: 6 },
  { id: 'large', largeur: 7.5, profondeur: 5.5 },
] as const;

/**
 * Dimensions proposées quand le visiteur choisit un nombre de véhicules.
 * (J) Le brief ne donne des préréglages que pour deux véhicules (6 × 5 m en standard) ; les autres cas
 * sont des propositions de départ, que le visiteur ajuste avec les curseurs. Brief : 2,5 m de haut pour un van.
 */
export const CARPORT_VEHICLE_DIMENSIONS: Readonly<Record<(typeof CARPORT_VEHICLES)[number], { largeur: number; profondeur: number; hauteur: number }>> = {
  '1-vehicule': { largeur: 3, profondeur: 5, hauteur: 2.3 },
  '2-vehicules': { largeur: 6, profondeur: 5, hauteur: 2.3 },
  '3-vehicules': { largeur: 7.5, profondeur: 5.5, hauteur: 2.3 },
  'camping-car': { largeur: 4, profondeur: 7.5, hauteur: 2.8 },
};

/** (J) Jours de pose : 1 jour jusqu'à 20 m², 2 au-delà (abctravaux : « 1–2 jours à deux »). */
export function carportInstallDays(surface: number): number {
  return surface <= 20 ? 1 : 2;
}

function compute(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const material = ctx.option('materiau');
  const roof = ctx.option('toit');
  const implantation = ctx.option('implantation') as keyof typeof CARPORT_VAT;
  const width = ctx.number('largeur');
  const depth = ctx.number('profondeur');
  const ground = ctx.optionOr('sol', 'existant');
  const surface = rectangleArea(width, depth);
  const attached = implantation !== 'autoporte';
  const solar = roof === 'solaire';
  const vatRuleId = CARPORT_VAT[implantation] ?? CARPORT_VAT.autoporte;
  const internalWarnings: string[] = [];

  // Coefficient neige/vent : valeur du département si la grille cliente la fournit, sinon valeur par défaut.
  const department = ctx.region.department;
  const departmentKey = department ? `${CARPORT_GRID.snowWindPrefix}${department}` : null;
  const snowWindKey = departmentKey && grid.has(departmentKey) ? departmentKey : CARPORT_GRID.snowWindDefault;
  const snowWind = grid.percent(snowWindKey);
  const factor = 1 + snowWind;
  if (department && snowWindKey === CARPORT_GRID.snowWindDefault) {
    internalWarnings.push(frCarport.internalSnowWindDefault(department));
  }
  const snowWindDetail = snowWind !== 0 ? frCarport.snowWindDetail(snowWind) : undefined;
  const withDetail = <T extends DraftLine>(line: T): T => (snowWindDetail ? { ...line, detail: snowWindDetail } : line);

  const lines: DraftLine[] = [];
  const baseKey = CARPORT_GRID.base(material);
  const structureKeys = [baseKey];
  let structureUnit = grid.price(baseKey);
  if (attached) {
    const key = CARPORT_GRID.implantation(implantation);
    structureUnit *= 1 + grid.percent(key);
    structureKeys.push(key);
  }
  lines.push(
    withDetail({
      id: 'structure',
      label: frCarport.structure(ctx.label('materiau', material)),
      category: 'supply',
      quantity: surface,
      unit: fr.units.squareMeter,
      unitPriceHT: structureUnit * factor,
      gridKeys: [...structureKeys, snowWindKey],
      vatRuleId,
      main: true,
    }),
  );

  // (J) Le toit en polycarbonate est celui du kit de base : pas de ligne. Les autres toits sont un supplément au m².
  if (roof !== 'polycarbonate') {
    const key = CARPORT_GRID.roof(roof);
    lines.push(
      withDetail({
        id: 'toit',
        label: solar ? frCarport.solarRoof : frCarport.roof(ctx.label('toit', roof)),
        category: 'supply',
        quantity: surface,
        unit: fr.units.squareMeter,
        unitPriceHT: grid.price(key) * factor,
        gridKeys: [key, snowWindKey],
        vatRuleId: solar ? CARPORT_VAT.solar : vatRuleId,
      }),
    );
  }

  for (const option of ctx.options('options')) {
    const key = CARPORT_GRID.option(option);
    lines.push({
      id: `option-${option}`,
      label: fr.lines.option(ctx.label('options', option)),
      category: 'option',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: grid.price(key) * factor,
      gridKeys: [key, snowWindKey],
      vatRuleId,
    });
  }

  if (ground !== 'existant') {
    const key = CARPORT_GRID.ground(ground);
    lines.push({
      id: 'sol',
      label: fr.lines.ground(ctx.label('sol', ground)),
      category: 'civil',
      quantity: surface,
      unit: fr.units.squareMeter,
      unitPriceHT: grid.price(key) * factor,
      gridKeys: [key, snowWindKey],
      vatRuleId,
    });
  }

  const days = carportInstallDays(surface);
  lines.push(
    ...laborLines(ctx, {
      days,
      vatRuleId,
      hourlyKey: CARPORT_GRID.hourlyRate,
      flatFeeKey: CARPORT_GRID.laborFlatFee,
      factor,
      extraKeys: [snowWindKey],
    }),
  );

  const notices: Notice[] = [
    urbanismNotice(assessUrbanism({ footprint: surface, zoneU: readZoneU(ctx), attached })),
    { kind: 'legal', code: 'carport-parking-tax', severity: 'warning', text: frCarport.parkingTax },
  ];
  const extraLegalFlags: LegalFlag[] = [];
  if (solar) {
    notices.push(
      { kind: 'info', code: 'carport-solar-no-production', severity: 'warning', text: frCarport.solarNotice },
      { kind: 'vat', code: 'carport-solar-vat', severity: 'info', text: frCarport.solarVat },
    );
    extraLegalFlags.push('france-renov', 'demarchage-interdit');
    internalWarnings.push(frCarport.internalNoSolarModule);
  }

  const derived: DerivedQuantity[] = [
    { id: 'surface', label: fr.derived.coveredSurface, value: surface, unit: fr.units.squareMeter },
    { id: 'installDays', label: fr.derived.installDays, value: days, unit: '' },
  ];

  return {
    lines,
    derived,
    notices,
    leadTime: leadTime(null, [1, 2], frCarport.leadTime),
    internalWarnings,
    minimumBilling: { gridKey: CARPORT_GRID.minimum, vatRuleId },
    extraLegalFlags,
  };
}

export const carportModule: TradeModule = {
  id: 'carport',
  requiredGridKeys: [
    ...CARPORT_MATERIALS.map(CARPORT_GRID.base),
    CARPORT_GRID.implantation('adosse'),
    CARPORT_GRID.implantation('entre-murs'),
    CARPORT_GRID.roof('bac-acier'),
    CARPORT_GRID.roof('solaire'),
    ...CARPORT_OPTIONS.map(CARPORT_GRID.option),
    ...CARPORT_GROUNDS.map(CARPORT_GRID.ground),
    CARPORT_GRID.laborFlatFee,
    CARPORT_GRID.hourlyRate,
    CARPORT_GRID.snowWindDefault,
    CARPORT_GRID.minimum,
  ],
  optionalGridKeyPrefixes: [CARPORT_GRID.snowWindPrefix],
  requiredVatRules: Object.values(CARPORT_VAT),
  requiredFields: {
    materiau: CARPORT_MATERIALS,
    toit: CARPORT_ROOFS,
    implantation: CARPORT_IMPLANTATIONS,
    largeur: null,
    profondeur: null,
    options: CARPORT_OPTIONS,
    sol: ['existant', ...CARPORT_GROUNDS],
  },
  // Le brief ne prévoit pas de gamme pour le carport : pas d'offres A/B/C.
  offers: null,
  compute,
};
