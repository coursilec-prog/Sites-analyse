/**
 * Pergola (brief, métier 1).
 * Formule : S × €/m²[type][gamme] (× majoration autoportée) + Σ côtés fermés (longueur × hauteur × €/m²[fermeture])
 *           + options forfaitaires + sol (S × €/m²) + pose (forfait + jours × taux horaire),
 *           puis coefficient du département et minimum de facturation (appliqués par le moteur).
 * Corrections d'EstimPro : une fermeture se calcule sur la surface du CÔTÉ, pas sur celle du sol,
 * et le nombre de stores est le nombre de côtés fermés.
 */
import type { DerivedQuantity, Notice } from '../estimate';
import { fr } from '../i18n/fr';
import { frPergola } from '../i18n/fr-pergola';
import { roundCents } from '../money';
import { assessUrbanism, urbanismNotice } from '../urbanism';
import { GAMME_OFFERS, GAMME_TIERS, laborLines, leadTime, readZoneU, rectangleArea } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

export const PERGOLA_TYPES = ['bioclimatique', 'alu-toit-fixe', 'toile-retractable', 'bois'] as const;
export const PERGOLA_IMPLANTATIONS = ['adossee', 'autoportee'] as const;
export const PERGOLA_CLOSURES = ['store-zip', 'vitrage-coulissant', 'claustra'] as const;
export const PERGOLA_OPTIONS = ['led', 'capteurs-pluie-vent', 'chauffage-infrarouge', 'motorisation-connectee'] as const;
export const PERGOLA_GROUNDS = ['plots-beton', 'dalle'] as const;

export const PERGOLA_VAT = {
  /** 10 % au titre des avancées de toit (espace non clos, logement de plus de 2 ans), 20 % sinon. */
  open: 'pergola-avancee-de-toit',
  /** (J) Tous les côtés ouverts fermés par du vitrage : l'espace est clos, 20 %. */
  enclosed: 'pergola-espace-clos',
} as const;

export const PERGOLA_GRID = {
  base: (type: string, gamme: string) => `base.${type}.${gamme}`,
  freestanding: 'majoration.autoportee',
  customRal: 'majoration.ral-autre',
  closure: (id: string) => `fermeture.${id}`,
  option: (id: string) => `option.${id}`,
  ground: (id: string) => `sol.${id}`,
  laborFlatFee: 'pose.forfait',
  hourlyRate: 'pose.taux-horaire',
  minimum: 'minimum-facturation',
} as const;

/**
 * Longueurs des côtés fermés.
 * (J) Le brief ne dit pas quels côtés sont fermés : on ferme d'abord les deux côtés latéraux
 * (longueur = avancée), puis la façade (longueur = largeur). Une pergola adossée a 3 côtés ouverts,
 * une autoportée 4 ; le champ `cotesFermes` plafonne à 3.
 */
export function pergolaClosedSideLengths(width: number, depth: number, closedSides: number): number[] {
  const order = [depth, depth, width];
  return order.slice(0, Math.max(0, Math.min(3, Math.floor(closedSides))));
}

/** (J) Jours de pose : 1 jour jusqu'à 15 m², 2 jusqu'à 30 m², 3 au-delà (brief : « pose en 1–3 jours »). */
export function pergolaInstallDays(surface: number): number {
  if (surface <= 15) return 1;
  if (surface <= 30) return 2;
  return 3;
}

function compute(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const type = ctx.option('type');
  const implantation = ctx.option('implantation');
  const gamme = ctx.option('gamme');
  const width = ctx.number('largeur');
  const depth = ctx.number('avancee');
  const height = ctx.numberOr('hauteur', 2.5);
  const surface = rectangleArea(width, depth);
  const closedSides = ctx.numberOr('cotesFermes', 0);
  const closure = closedSides > 0 ? ctx.optionOr('fermeture', 'aucune') : 'aucune';
  const ground = ctx.optionOr('sol', 'existant');
  const attached = implantation === 'adossee';

  // (J) Espace clos = pergola adossée dont les 3 côtés ouverts sont fermés par du vitrage.
  const enclosed = attached && closedSides >= 3 && closure === 'vitrage-coulissant';
  const vatRuleId = enclosed ? PERGOLA_VAT.enclosed : PERGOLA_VAT.open;

  const lines: DraftLine[] = [];
  const baseKey = PERGOLA_GRID.base(type, gamme);
  const structureKeys = [baseKey];
  let structureUnit = grid.price(baseKey);
  if (!attached) {
    structureUnit *= 1 + grid.percent(PERGOLA_GRID.freestanding);
    structureKeys.push(PERGOLA_GRID.freestanding);
  }
  lines.push({
    id: 'structure',
    label: frPergola.structure(ctx.label('type', type), ctx.label('gamme', gamme)),
    category: 'supply',
    quantity: surface,
    unit: fr.units.squareMeter,
    unitPriceHT: structureUnit,
    gridKeys: structureKeys,
    vatRuleId,
    main: true,
  });

  if (ctx.optionOr('ral', '') === 'autre-ral') {
    const pct = grid.percent(PERGOLA_GRID.customRal);
    if (pct > 0) {
      lines.push({
        id: 'ral-autre',
        label: fr.lines.ralCustom,
        category: 'option',
        quantity: 1,
        unit: fr.units.flatFee,
        unitPriceHT: roundCents(structureUnit * surface * pct),
        gridKeys: [PERGOLA_GRID.customRal, ...structureKeys],
        vatRuleId,
      });
    }
  }

  let closureArea = 0;
  if (closure !== 'aucune') {
    const lengths = pergolaClosedSideLengths(width, depth, closedSides);
    closureArea = roundCents(lengths.reduce((sum, length) => sum + length * height, 0));
    const key = PERGOLA_GRID.closure(closure);
    lines.push({
      id: 'fermetures',
      label: frPergola.closure(lengths.length, ctx.label('fermeture', closure)),
      category: 'option',
      quantity: closureArea,
      unit: fr.units.squareMeter,
      unitPriceHT: grid.price(key),
      gridKeys: [key],
      vatRuleId,
      detail: frPergola.closureDetail(lengths, height, closureArea),
    });
  }

  for (const option of ctx.options('options')) {
    const key = PERGOLA_GRID.option(option);
    lines.push({
      id: `option-${option}`,
      label: fr.lines.option(ctx.label('options', option)),
      category: 'option',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: grid.price(key),
      gridKeys: [key],
      vatRuleId,
    });
  }

  if (ground !== 'existant') {
    const key = PERGOLA_GRID.ground(ground);
    lines.push({
      id: 'sol',
      label: fr.lines.ground(ctx.label('sol', ground)),
      category: 'civil',
      quantity: surface,
      unit: fr.units.squareMeter,
      unitPriceHT: grid.price(key),
      gridKeys: [key],
      vatRuleId,
    });
  }

  const days = pergolaInstallDays(surface);
  lines.push(
    ...laborLines(ctx, {
      days,
      vatRuleId,
      hourlyKey: PERGOLA_GRID.hourlyRate,
      flatFeeKey: PERGOLA_GRID.laborFlatFee,
    }),
  );

  const notices: Notice[] = [
    urbanismNotice(assessUrbanism({ footprint: surface, zoneU: readZoneU(ctx), attached })),
  ];
  if (enclosed) {
    notices.push({ kind: 'vat', code: 'pergola-enclosed', severity: 'warning', text: frPergola.enclosedWarning });
  }

  const derived: DerivedQuantity[] = [
    { id: 'surface', label: fr.derived.coveredSurface, value: surface, unit: fr.units.squareMeter },
    { id: 'installDays', label: fr.derived.installDays, value: days, unit: '' },
  ];
  if (closureArea > 0) {
    derived.push({ id: 'closureSurface', label: fr.derived.closureSurface, value: closureArea, unit: fr.units.squareMeter });
  }

  // (J) Gamme essentiel = modèle en kit (2–4 semaines) ; confort et premium = sur-mesure (6–10 semaines).
  const kit = gamme === 'essentiel';
  return {
    lines,
    derived,
    notices,
    leadTime: kit
      ? leadTime([2, 4], [1, 3], frPergola.leadTimeKit)
      : leadTime([6, 10], [1, 3], frPergola.leadTimeCustom),
    minimumBilling: { gridKey: PERGOLA_GRID.minimum, vatRuleId },
  };
}

export const pergolaModule: TradeModule = {
  id: 'pergola',
  requiredGridKeys: [
    ...PERGOLA_TYPES.flatMap((type) => GAMME_TIERS.map((gamme) => PERGOLA_GRID.base(type, gamme))),
    PERGOLA_GRID.freestanding,
    PERGOLA_GRID.customRal,
    ...PERGOLA_CLOSURES.map(PERGOLA_GRID.closure),
    ...PERGOLA_OPTIONS.map(PERGOLA_GRID.option),
    ...PERGOLA_GROUNDS.map(PERGOLA_GRID.ground),
    PERGOLA_GRID.laborFlatFee,
    PERGOLA_GRID.hourlyRate,
    PERGOLA_GRID.minimum,
  ],
  requiredVatRules: [PERGOLA_VAT.open, PERGOLA_VAT.enclosed],
  requiredFields: {
    type: PERGOLA_TYPES,
    implantation: PERGOLA_IMPLANTATIONS,
    largeur: null,
    avancee: null,
    hauteur: null,
    gamme: GAMME_TIERS,
    ral: null,
    cotesFermes: null,
    fermeture: ['aucune', ...PERGOLA_CLOSURES],
    options: PERGOLA_OPTIONS,
    sol: ['existant', ...PERGOLA_GROUNDS],
  },
  offers: GAMME_OFFERS,
  compute,
};
