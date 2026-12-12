/**
 * Toiture et couverture.
 * S_toit = S_sol × k_pente, k_pente = 1,05 / cos(pente) (débords compris) ; toit plat : S_sol × 1,05.
 * Prix = S_toit × (dépose + écran + couverture[matériau][gamme] [+ charpente] [+ isolation]) × k_forme
 *        + S_toit × échafaudage × k_niveaux + ml_zinguerie × €/ml + singularités × €/u.
 * TVA par ligne : 5,5 % sur l'isolation, 10 % sur le reste (logement achevé depuis plus de 2 ans), 20 % sinon.
 * Aides : prime CEE d'isolation de toiture chiffrée avec un barème daté ; MaPrimeRénov' par geste
 * signalée fermée ; éco-PTZ cité comme prêt, jamais déduit.
 *
 * (J) Décisions où le cahier des charges ne tranche pas :
 * - pentes par défaut 20°, 35° et 45° ; toit plat compté à 1,05 (relevés et débords) ;
 * - k_forme (+12 à 25 %, « croupes, noues, lucarnes ») appliqué aux toits à quatre pans et aux formes complexes ;
 * - plan du toit supposé rectangulaire, deux fois plus long que large, pour estimer la zinguerie ;
 * - aucun repère pour l'effet de la hauteur sur l'échafaudage, ni pour fenêtres de toit, lucarnes et
 *   cheminées : coefficients neutres et postes à 0 (« sur devis ») ;
 * - réparation au forfait, nettoyage au m², sans échafaudage ;
 * - travaux « réfection + sarking » : l'isolation est toujours le sarking ;
 * - prime CEE chiffrée au prix moyen du MWh cumac classique relevé par Selectra (pas le prix « précarité ») :
 *   estimation prudente, présentée comme dépendant du fournisseur d'énergie.
 */
import type { AidEstimate } from '../aids';
import { findAidTable, tableState } from '../aids';
import { climateOf } from '../climate';
import type { EnergyDraft } from '../energy';
import { energyFamily } from '../energy';
import type { DerivedQuantity, Notice } from '../estimate';
import { fr } from '../i18n/fr';
import { frToiture } from '../i18n/fr-toiture';
import type { Source } from '../schema';
import { GAMME_OFFERS, GAMME_TIERS } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

const t = frToiture;

export const TOITURE_WORKS = ['reparation', 'refection', 'refection-sarking', 'charpente-couverture', 'nettoyage'] as const;
export const TOITURE_SHAPES = ['deux-pans', 'quatre-pans', 'monopente', 'plat', 'complexe'] as const;
export const TOITURE_SLOPES = ['faible', 'moyenne', 'forte'] as const;
export const TOITURE_MATERIALS = ['tuile-beton', 'tuile-terre-cuite', 'ardoise', 'zinc-bac-acier', 'shingle'] as const;
export const TOITURE_INSULATIONS = ['aucune', 'sarking', 'sous-rampants'] as const;
export const TOITURE_LEVELS = ['plain-pied', 'r1', 'r2'] as const;
export const TOITURE_SURFACE_MODES = ['sol', 'toit'] as const;
export const TOITURE_ASBESTOS = ['oui', 'non', 'ne-sait-pas'] as const;

/** Pente retenue pour chaque choix, en degrés. */
export const TOITURE_SLOPE_DEGREES: Readonly<Record<(typeof TOITURE_SLOPES)[number], number>> = { faible: 20, moyenne: 35, forte: 45 };
/** Débords de toit (et relevés d'un toit plat) : +5 %. */
export const TOITURE_OVERHANG = 1.05;
/** Rapport longueur / largeur supposé du plan du toit. */
export const TOITURE_PLAN_RATIO = 2;

export const TOITURE_VAT = {
  /** 10 % dans un logement achevé depuis plus de 2 ans, 20 % sinon. */
  renovation: 'toiture-renovation',
  /** 5,5 % pour l'isolation dans un logement achevé depuis plus de 2 ans, 20 % sinon. */
  insulation: 'toiture-isolation',
} as const;

export const TOITURE_GRID = {
  covering: (material: string, gamme: string) => `couverture.${material}.${gamme}`,
  flatRoof: 'couverture.toit-plat',
  removal: 'depose',
  underlay: 'ecran-sous-toiture',
  framing: 'charpente.remplacement',
  sarking: 'isolation.sarking',
  underRafters: 'isolation.sous-rampants',
  shape: (shape: string) => `coef.forme.${shape}`,
  scaffolding: 'echafaudage',
  level: (level: string) => `coef.niveaux.${level}`,
  gutters: 'zinguerie.gouttiere',
  roofWindow: 'singularite.fenetre-de-toit',
  dormer: 'singularite.lucarne',
  chimney: 'singularite.cheminee',
  repair: 'reparation.forfait',
  cleaning: 'nettoyage.traitement',
  minimum: 'minimum-facturation',
} as const;

export const TOITURE_AIDS = {
  /** Prime CEE, fiche d'isolation de combles ou de toiture : montants en € par m² isolé, par zone climatique. */
  cee: 'cee-isolation-toiture',
} as const;

/** Source de la fermeture de MaPrimeRénov' par geste à l'isolation de toiture. */
export const MPR_CLOSED_SOURCE: Source = {
  label: 'Selectra, travaux sortis de MaPrimeRénov’ au 01/09/2026 et prime CEE (19/09/2026)',
  url: 'https://selectra.info/energie/actualites/marche/travaux-hors-maprimerenov-2026-prime-cee',
  date: '2026-09-19',
};

const SHAPED = new Set(['quatre-pans', 'complexe']);
const HEAVY_WORKS = new Set(['refection', 'refection-sarking', 'charpente-couverture']);

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Coefficient de pente : 1,05 / cos(pente), ou 1,05 pour un toit plat. */
export function slopeFactor(slope: string | null): number {
  if (slope === null) return TOITURE_OVERHANG;
  const degrees = TOITURE_SLOPE_DEGREES[slope as keyof typeof TOITURE_SLOPE_DEGREES] ?? TOITURE_SLOPE_DEGREES.moyenne;
  return TOITURE_OVERHANG / Math.cos((degrees * Math.PI) / 180);
}

/** Linéaire de gouttières estimé depuis le plan au sol (rectangle 2 × 1). */
export function gutterLength(shape: string, groundSurface: number): number {
  const length = Math.sqrt(groundSurface * TOITURE_PLAN_RATIO);
  const width = length / TOITURE_PLAN_RATIO;
  if (shape === 'deux-pans') return round1(2 * length);
  if (shape === 'monopente') return round1(length);
  return round1(2 * (length + width));
}

interface Surfaces {
  ground: number;
  roof: number;
}

function readSurfaces(ctx: TradeContext, slope: string | null): Surfaces {
  const k = slopeFactor(slope);
  if (ctx.optionOr('modeSurface', 'sol') === 'toit') {
    const roof = ctx.number('surfaceToit');
    return { roof, ground: round1(roof / k) };
  }
  const ground = ctx.number('surfaceSol');
  return { ground, roof: round1(ground * k) };
}

function perSquareMeter(
  id: string,
  label: string,
  surface: number,
  price: number,
  keys: string[],
  vatRuleId: string,
  extra: Partial<DraftLine> = {},
): DraftLine {
  return { id, label, category: 'supply', quantity: surface, unit: fr.units.squareMeter, unitPriceHT: price, gridKeys: keys, vatRuleId, ...extra };
}

/** Prime CEE : barème daté par zone climatique, en € par m² isolé. */
function ceeAid(ctx: TradeContext, surface: number, insulationHT: number, warnings: string[]): AidEstimate | null {
  const table = findAidTable(ctx.template, ctx.client, TOITURE_AIDS.cee);
  if (!table) return null;
  const shell = {
    id: table.id,
    label: t.aids.ceeLabel,
    authority: t.aids.ceeAuthority,
    conditions: t.aids.ceeConditions(table.validUntil),
    scheduleDate: null,
    validUntil: table.validUntil,
    source: table.source,
    excludes: table.excludes ?? [],
  };
  const state = tableState(table, ctx.today);
  if (state === 'expired') {
    // Barème expiré : l'aide disparaît pour le visiteur, l'entreprise est prévenue dans le lead.
    warnings.push(t.aids.expiredWarning(table.id, table.validUntil));
    return null;
  }
  if (state === 'not-yet-valid') return { ...shell, status: 'not-computed', amount: null, text: t.aids.ceeNotSet };
  if (ctx.flag('logementPlus2Ans') === false) return { ...shell, status: 'not-eligible', amount: null, text: t.aids.ceeTooRecent };
  const climate = climateOf(ctx.region.department);
  if (climate.kind !== 'metropole') return { ...shell, status: 'not-computed', amount: null, text: t.aids.ceeNoZone };
  const rate = table.amounts[climate.zone];
  if (rate === undefined || rate <= 0) return { ...shell, status: 'not-computed', amount: null, text: t.aids.ceeNotSet };
  if (insulationHT <= 0) return { ...shell, status: 'not-computed', amount: null, text: t.aids.ceeNoExpense };
  // Jamais plus que la dépense d'isolation.
  const amount = Math.round(Math.min(rate * surface, insulationHT));
  return { ...shell, status: 'estimated', amount, text: t.aids.ceeAmount(climate.zone, rate, surface), scheduleDate: table.source.date };
}

function mprClosed(): AidEstimate {
  return {
    id: 'mpr-isolation-toiture',
    label: t.aids.mprLabel,
    authority: t.aids.mprAuthority,
    status: 'not-eligible',
    amount: null,
    text: t.aids.mprClosed,
    conditions: [],
    scheduleDate: null,
    validUntil: null,
    source: MPR_CLOSED_SOURCE,
    excludes: [],
  };
}

function compute(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const works = ctx.option('travaux');
  const shape = ctx.option('forme');
  const flat = shape === 'plat';
  const level = ctx.optionOr('niveaux', 'r1');
  const asbestos = ctx.optionOr('fibrocimentAvant1997', 'ne-sait-pas');
  const lines: DraftLine[] = [];
  const notices: Notice[] = [];
  const derived: DerivedQuantity[] = [];
  const internalWarnings: string[] = [];
  const reno = TOITURE_VAT.renovation;
  let energy: EnergyDraft | undefined;

  if (works === 'reparation') {
    lines.push({
      id: 'reparation',
      label: t.repair,
      category: 'supply',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: grid.price(TOITURE_GRID.repair),
      gridKeys: [TOITURE_GRID.repair],
      vatRuleId: reno,
      main: true,
    });
    notices.push({ kind: 'info', code: 'toiture-reparation', severity: 'info', text: t.notices.repair });
  } else {
    const slope = flat ? null : ctx.optionOr('pente', 'moyenne');
    const { ground, roof } = readSurfaces(ctx, slope);
    derived.push(
      { id: 'roofSurface', label: t.derived.roofSurface, value: roof, unit: fr.units.squareMeter },
      { id: 'groundSurface', label: t.derived.groundSurface, value: ground, unit: fr.units.squareMeter },
    );
    notices.push({
      kind: 'info',
      code: 'toiture-surface',
      severity: 'info',
      text: slope === null ? t.notices.flatSurface(ground, roof) : t.notices.roofSurface(ground, TOITURE_SLOPE_DEGREES[slope as keyof typeof TOITURE_SLOPE_DEGREES] ?? 35, roof),
    });

    if (works === 'nettoyage') {
      lines.push(perSquareMeter('nettoyage', t.cleaning, roof, grid.price(TOITURE_GRID.cleaning), [TOITURE_GRID.cleaning], reno, { main: true }));
    } else {
      // Réfection, sarking, charpente : lignes au m² de toit, multipliées par k_forme.
      const shapeKey = SHAPED.has(shape) ? TOITURE_GRID.shape(shape) : null;
      const shapePct = shapeKey ? grid.percent(shapeKey) : 0;
      const k = 1 + shapePct;
      const shapeKeys = shapeKey ? [shapeKey] : [];
      const shapeDetail = shapePct !== 0 ? { detail: t.shapeDetail(ctx.label('forme', shape), shapePct) } : {};

      lines.push(perSquareMeter('depose', t.removal, roof, grid.price(TOITURE_GRID.removal) * k, [TOITURE_GRID.removal, ...shapeKeys], reno, { category: 'civil' }));
      if (works === 'charpente-couverture') {
        lines.push(perSquareMeter('charpente', t.framing, roof, grid.price(TOITURE_GRID.framing) * k, [TOITURE_GRID.framing, ...shapeKeys], reno));
      }
      if (flat) {
        lines.push(perSquareMeter('couverture', t.flatCovering, roof, grid.price(TOITURE_GRID.flatRoof), [TOITURE_GRID.flatRoof], reno, { main: true }));
      } else {
        const material = ctx.option('materiau');
        const gamme = ctx.option('gamme');
        const coveringKey = TOITURE_GRID.covering(material, gamme);
        lines.push(perSquareMeter('ecran', t.underlay, roof, grid.price(TOITURE_GRID.underlay) * k, [TOITURE_GRID.underlay, ...shapeKeys], reno));
        lines.push(
          perSquareMeter(
            'couverture',
            t.covering(ctx.label('materiau', material), ctx.label('gamme', gamme)),
            roof,
            grid.price(coveringKey) * k,
            [coveringKey, ...shapeKeys],
            reno,
            { main: true, ...shapeDetail },
          ),
        );
      }

      // Isolation : toujours le sarking pour ces travaux-là ; sinon le choix du visiteur.
      const insulation = flat ? 'aucune' : works === 'refection-sarking' ? 'sarking' : ctx.optionOr('isolation', 'aucune');
      if (insulation !== 'aucune') {
        const key = insulation === 'sarking' ? TOITURE_GRID.sarking : TOITURE_GRID.underRafters;
        const line = perSquareMeter(
          'isolation',
          insulation === 'sarking' ? t.sarking : t.underRafters,
          roof,
          grid.price(key) * k,
          [key, ...shapeKeys],
          TOITURE_VAT.insulation,
        );
        lines.push(line);

        const aids: AidEstimate[] = [];
        const cee = ceeAid(ctx, roof, line.quantity * line.unitPriceHT, internalWarnings);
        if (cee) aids.push(cee);
        aids.push(mprClosed());
        const aidNotes = [ctx.flag('residencePrincipale') === false ? t.aids.ecoPtzNotMainHome : t.aids.ecoPtz];
        if (aids.some((aid) => aid.status === 'estimated')) aidNotes.unshift(t.aids.capping);
        energy = { sizing: null, sizingNote: null, aids, aidsTitle: t.aids.title, aidNotes, savings: null, savingsNote: null };
      }

      const levelKey = TOITURE_GRID.level(level);
      const levelPct = level === 'plain-pied' ? 0 : grid.percent(levelKey);
      lines.push({
        id: 'echafaudage',
        label: t.scaffolding(level),
        category: 'civil',
        quantity: roof,
        unit: fr.units.squareMeter,
        unitPriceHT: grid.price(TOITURE_GRID.scaffolding) * (1 + levelPct),
        gridKeys: [TOITURE_GRID.scaffolding, ...(level === 'plain-pied' ? [] : [levelKey])],
        vatRuleId: reno,
        ...(levelPct !== 0 ? { detail: t.levelDetail(levelPct) } : {}),
      });

      if (ctx.flag('zinguerie') === true) {
        const length = gutterLength(shape, ground);
        derived.push({ id: 'gutters', label: t.derived.gutters, value: length, unit: fr.units.linearMeter });
        lines.push({
          id: 'zinguerie',
          label: t.gutters,
          category: 'supply',
          quantity: length,
          unit: fr.units.linearMeter,
          unitPriceHT: grid.price(TOITURE_GRID.gutters),
          gridKeys: [TOITURE_GRID.gutters],
          vatRuleId: reno,
          detail: t.guttersDetail(length),
        });
      }

      const singular: [string, string, number, (count: number) => string][] = [
        ['fenetres-de-toit', TOITURE_GRID.roofWindow, ctx.numberOr('fenetresToit', 0), t.roofWindows],
        ['lucarnes', TOITURE_GRID.dormer, ctx.numberOr('lucarnes', 0), t.dormers],
        ['cheminees', TOITURE_GRID.chimney, ctx.numberOr('cheminees', 0), t.chimneys],
      ];
      for (const [id, key, count, label] of singular) {
        if (count <= 0) continue;
        lines.push({ id, label: label(count), category: 'option', quantity: count, unit: fr.units.unit, unitPriceHT: grid.price(key), gridKeys: [key], vatRuleId: reno });
      }
    }
  }

  if (asbestos === 'oui') {
    notices.push({ kind: 'info', code: 'toiture-amiante', severity: 'warning', text: t.notices.asbestos });
    internalWarnings.push('Fibrociment déclaré posé avant 1997 : diagnostic amiante probable avant travaux.');
  } else if (asbestos === 'ne-sait-pas') {
    notices.push({ kind: 'info', code: 'toiture-amiante-inconnu', severity: 'info', text: t.notices.asbestosUnknown });
  }
  notices.push({ kind: 'info', code: 'toiture-visite', severity: 'info', text: t.notices.visit });

  return {
    lines,
    derived,
    notices,
    leadTime: null,
    internalWarnings,
    minimumBilling: { gridKey: TOITURE_GRID.minimum, vatRuleId: reno },
    ...(energy ? { energy } : {}),
  };
}

export const toitureModule: TradeModule = {
  id: 'toiture',
  requiredGridKeys: [
    ...TOITURE_MATERIALS.flatMap((material) => GAMME_TIERS.map((gamme) => TOITURE_GRID.covering(material, gamme))),
    TOITURE_GRID.flatRoof,
    TOITURE_GRID.removal,
    TOITURE_GRID.underlay,
    TOITURE_GRID.framing,
    TOITURE_GRID.sarking,
    TOITURE_GRID.underRafters,
    ...[...SHAPED].map(TOITURE_GRID.shape),
    TOITURE_GRID.scaffolding,
    TOITURE_GRID.level('r1'),
    TOITURE_GRID.level('r2'),
    TOITURE_GRID.gutters,
    TOITURE_GRID.roofWindow,
    TOITURE_GRID.dormer,
    TOITURE_GRID.chimney,
    TOITURE_GRID.repair,
    TOITURE_GRID.cleaning,
    TOITURE_GRID.minimum,
  ],
  requiredVatRules: Object.values(TOITURE_VAT),
  requiredFields: {
    travaux: TOITURE_WORKS,
    forme: TOITURE_SHAPES,
    modeSurface: TOITURE_SURFACE_MODES,
    surfaceSol: null,
    pente: TOITURE_SLOPES,
    surfaceToit: null,
    materiau: TOITURE_MATERIALS,
    gamme: GAMME_TIERS,
    fenetresToit: null,
    lucarnes: null,
    cheminees: null,
    isolation: TOITURE_INSULATIONS,
    zinguerie: null,
    niveaux: TOITURE_LEVELS,
    fibrocimentAvant1997: TOITURE_ASBESTOS,
    logementPlus2Ans: null,
    residencePrincipale: null,
  },
  offers: GAMME_OFFERS,
  energy: energyFamily,
  compute,
};
