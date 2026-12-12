/**
 * Salle de bain et douche senior (métier 11).
 *
 * Formule : forfait[projet][surface][gamme] (prix posés de la source) + équipements de sécurité
 * + options (WC suspendu, double vasque) + contraintes (évacuations, étage, accès).
 * - rénovation complète : forfaits à 3,5, 6 et 10 m², interpolés à la surface, prolongés au-delà
 *   de 10 m² avec la pente 6–10 m² ;
 * - changement des équipements, baignoire → douche : fourchette de la source, position selon la gamme ;
 * - création : forfait de rénovation de la même surface + création des réseaux + pièce « sur devis ».
 * MaPrimeAdapt' = min(dépense HT, plafond) × taux de la catégorie de revenus, seulement quand
 * l'éligibilité (âge et GIR, ou handicap) et les revenus sont renseignés ; jamais le crédit d'impôt.
 *
 * (J) Décisions où le cahier des charges est muet :
 * - la surface est un curseur (2 à 15 m²) ; les préréglages de la source sont les points du forfait ;
 * - les sources donnent des prix posés : pas de ligne de main-d'œuvre au taux horaire, qui
 *   compterait la pose deux fois ; la durée des travaux est affichée ;
 * - murs, sol, type de douche (hors remplacement de baignoire) : dans le forfait, ils ne changent
 *   que la scène ; double vasque, antidérapant, étage et accès difficile : « sur devis » ;
 * - équipements de sécurité : règle de TVA à part (10 % par défaut), que l'entreprise passe à 5,5 %
 *   pour les produits de la liste réglementaire ;
 * - canal entrant uniquement : drapeau `demarchage-interdit`, la case téléphone devient une
 *   demande de rappel explicite (à faire valider par un juriste).
 */
import type { AidEstimate } from '../aids';
import { aidExpenseHT, bracketCategory, CATEGORY_LABELS, findAidTable, RFR_BRACKETS, RFR_UNKNOWN, tableState } from '../aids';
import type { EnergyDraft } from '../energy';
import { energyFamily } from '../energy';
import type { DerivedQuantity, LeadTime, Notice } from '../estimate';
import { frEnergie } from '../i18n/fr-energie';
import { fr } from '../i18n/fr';
import { frSalleDeBain } from '../i18n/fr-salle-de-bain';
import { roundCents } from '../money';
import { isIleDeFrance } from '../regions';
import { GAMME_OFFERS, GAMME_TIERS, leadTime } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

const t = frSalleDeBain;

export const BATHROOM_PROJECTS = ['renovation-complete', 'equipements', 'baignoire-douche', 'creation'] as const;
export const BATHROOM_FOR = ['moi', 'parent-age', 'handicap'] as const;
export const BATHROOM_AGES = ['moins-60', '60-69', '70-plus'] as const;
export const BATHROOM_SHAPES = ['rectangle', 'en-l', 'sous-pente'] as const;
export const BATHROOM_SHOWERS = ['italienne', 'extra-plat', 'baignoire', 'les-deux'] as const;
export const BATHROOM_NEW_SHOWERS = ['extra-plat', 'securisee', 'italienne'] as const;
export const BATHROOM_BASINS = ['simple', 'double'] as const;
export const BATHROOM_WC = ['suspendu', 'au-sol', 'absent'] as const;
export const BATHROOM_WALLS = ['carrelage', 'panneaux', 'peinture'] as const;
export const BATHROOM_FLOORS = ['carrelage', 'vinyle'] as const;
export const BATHROOM_SAFETY = ['siege', 'barres', 'porte-pivotante', 'mitigeur-thermostatique', 'antiderapant'] as const;
export const BATHROOM_CONSTRAINTS = ['evacuations', 'etage', 'acces-difficile'] as const;

export const BATHROOM_AREA = { min: 2, max: 15 } as const;
/** Surfaces des forfaits de la source (m²) et leur suffixe de clé. */
export const BATHROOM_AREA_POINTS = [
  { area: 3.5, key: '3-5' },
  { area: 6, key: '6' },
  { area: 10, key: '10' },
] as const;

export const BATHROOM_VAT = {
  works: 'sdb-renovation',
  /** Équipements de sécurité : même taux par défaut, réglable à 5,5 % par l'entreprise. */
  adapted: 'sdb-equipements-adaptes',
} as const;

export const BATHROOM_GRID = {
  renovation: (areaKey: string, gamme: string) => `renovation.${areaKey}.${gamme}`,
  equipment: 'equipements',
  shower: (kind: string) => `douche.${kind}`,
  safety: (item: string) => `securite.${item}`,
  wallHungWc: 'option.wc-suspendu',
  doubleBasin: 'option.double-vasque',
  drains: 'contrainte.evacuations',
  floor: 'contrainte.etage',
  access: 'contrainte.acces-difficile',
  creationRoom: 'creation.piece',
} as const;

export const BATHROOM_AIDS = {
  ceilings: 'anah-plafonds-ressources-2026',
  maprimeadapt: 'maprimeadapt-2026',
} as const;

const GAMME_POSITION: Record<string, number> = { essentiel: 0, confort: 0.5, premium: 1 };
const round2 = roundCents;

/** Forfait de rénovation complète à une surface donnée, à partir des trois points de la grille. */
export function renovationFlatRate(points: ReadonlyArray<{ area: number; price: number }>, area: number): number {
  const [a, b, c] = points as [{ area: number; price: number }, { area: number; price: number }, { area: number; price: number }];
  const lerp = (p: typeof a, q: typeof a): number => p.price + ((q.price - p.price) * (area - p.area)) / (q.area - p.area);
  if (area <= a.area) return a.price;
  if (area <= b.area) return lerp(a, b);
  return lerp(b, c);
}

interface AidSituation {
  forWhom: string;
  age: string | null;
  gir: boolean | undefined;
  mainHome: boolean | undefined;
  persons: number;
  bracket: string | null;
  idf: boolean;
  today: string;
  expenseHT: number | null;
}

/** MaPrimeAdapt' : jamais chiffrée sans âge (ou handicap) et revenus renseignés. */
function maprimeadaptAid(ctx: TradeContext, s: AidSituation, warnings: string[]): AidEstimate | null {
  const table = findAidTable(ctx.template, ctx.client, BATHROOM_AIDS.maprimeadapt);
  if (!table) return null;
  const ceiling = table.ceilings?.depense ?? 0;
  const conditions = [...t.aids.conditions(table.validUntil)];
  if (s.forWhom === 'handicap') conditions.unshift(t.aids.handicapCondition);
  const shell = {
    id: table.id,
    label: t.aids.label,
    authority: t.aids.authority,
    conditions,
    scheduleDate: null,
    validUntil: table.validUntil,
    source: table.source,
    excludes: table.excludes ?? [],
  };
  const state = tableState(table, s.today);
  if (state === 'expired') {
    warnings.push(frEnergie.aids.expiredWarning(table.id, table.validUntil));
    return null;
  }
  if (state === 'not-yet-valid' || ceiling <= 0) return { ...shell, status: 'not-computed', amount: null, text: t.aids.noSchedule };
  if (s.forWhom !== 'handicap') {
    if (s.age === null) return { ...shell, status: 'not-computed', amount: null, text: t.aids.needsAge };
    if (s.age === 'moins-60') return { ...shell, status: 'not-eligible', amount: null, text: t.aids.tooYoung };
    if (s.age === '60-69' && s.gir !== true) return { ...shell, status: 'not-eligible', amount: null, text: t.aids.needsGir };
  }
  if (s.mainHome === false) return { ...shell, status: 'not-eligible', amount: null, text: t.aids.notMainHome };
  const bracket = s.bracket ? RFR_BRACKETS[s.bracket] : undefined;
  if (!bracket) return { ...shell, status: 'not-computed', amount: null, text: t.aids.needsIncome };
  const ceilings = findAidTable(ctx.template, ctx.client, BATHROOM_AIDS.ceilings);
  if (!ceilings || tableState(ceilings, s.today) !== 'valid') {
    if (ceilings && tableState(ceilings, s.today) === 'expired') warnings.push(frEnergie.aids.expiredWarning(ceilings.id, ceilings.validUntil));
    return { ...shell, status: 'not-computed', amount: null, text: t.aids.noSchedule };
  }
  const category = bracketCategory(ceilings, s.idf ? 'idf' : 'hors-idf', s.persons, bracket);
  if (!category) return { ...shell, status: 'not-computed', amount: null, text: t.aids.noSchedule };
  const categoryText = t.aids.category(CATEGORY_LABELS[category.retained], s.persons, s.idf);
  const straddle = category.best !== category.retained ? ` ${t.aids.straddle(CATEGORY_LABELS[category.best])}` : '';
  const rate = table.amounts[`taux.${category.retained}`] ?? 0;
  if (rate <= 0) return { ...shell, status: 'not-eligible', amount: null, text: `${t.aids.higherIncome}${straddle}` };
  if (s.expenseHT === null) return { ...shell, status: 'not-computed', amount: null, text: `${categoryText} ${t.aids.noExpense}${straddle}` };
  const amount = Math.round((Math.min(s.expenseHT, ceiling) * rate) / 100);
  return {
    ...shell,
    status: 'estimated',
    amount,
    text: `${categoryText} ${t.aids.rate(rate, ceiling)}${straddle}`,
    scheduleDate: table.source.date,
  };
}

function computeSalleDeBain(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const project = ctx.option('projet');
  const gamme = ctx.option('gamme');
  const area = ctx.number('surface');
  const gammeLabel = ctx.label('gamme', gamme);
  const position = GAMME_POSITION[gamme] ?? 0.5;
  const works = BATHROOM_VAT.works;
  const lines: DraftLine[] = [];
  const notices: Notice[] = [];
  let duration: LeadTime | null = null;

  const renovationKeys = BATHROOM_AREA_POINTS.map((point) => BATHROOM_GRID.renovation(point.key, gamme));
  const flatRate = (): number =>
    round2(renovationFlatRate(BATHROOM_AREA_POINTS.map((point, index) => ({ area: point.area, price: grid.price(renovationKeys[index] as string) })), area));
  const main = (id: string, label: string, price: number, keys: string[], detail?: string): DraftLine => ({
    id,
    label,
    category: 'supply',
    quantity: 1,
    unit: fr.units.flatFee,
    unitPriceHT: price,
    gridKeys: keys,
    vatRuleId: works,
    main: true,
    ...(detail ? { detail } : {}),
  });

  if (project === 'renovation-complete') {
    lines.push(main('renovation', t.renovation(area, gammeLabel), flatRate(), renovationKeys, t.renovationDetail));
    notices.push({ kind: 'info', code: 'sdb-forfait', severity: 'info', text: t.notices.flatRate });
    duration = leadTime(null, [5, 15], t.leadTime['renovation'] as string);
  } else if (project === 'equipements') {
    lines.push(main('equipements', t.equipment(gammeLabel), round2(grid.priceAt(BATHROOM_GRID.equipment, position)), [BATHROOM_GRID.equipment]));
    duration = leadTime(null, [2, 4], t.leadTime['equipment'] as string);
  } else if (project === 'baignoire-douche') {
    const kind = ctx.optionOr('nouvelleDouche', 'extra-plat');
    const key = BATHROOM_GRID.shower(kind);
    lines.push(main('douche', t.shower[kind] ?? kind, round2(grid.priceAt(key, position)), [key], t.showerDetail(gammeLabel)));
    const days: Record<string, [number, number]> = { 'extra-plat': [1, 2], securisee: [2, 3], italienne: [3, 5] };
    duration = leadTime(null, days[kind] ?? [1, 5], t.leadTime[kind] ?? '');
    if (kind === 'italienne') notices.push({ kind: 'info', code: 'sdb-italienne', severity: 'info', text: t.notices.italian });
  } else {
    lines.push(main('creation', t.creation(area, gammeLabel), flatRate(), renovationKeys, t.renovationDetail));
    lines.push({
      id: 'creation-reseaux',
      label: t.creationNetworks,
      category: 'civil',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: grid.price(BATHROOM_GRID.drains),
      gridKeys: [BATHROOM_GRID.drains],
      vatRuleId: works,
    });
    lines.push({
      id: 'creation-piece',
      label: t.creationRoom,
      category: 'civil',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: grid.price(BATHROOM_GRID.creationRoom),
      gridKeys: [BATHROOM_GRID.creationRoom],
      vatRuleId: works,
    });
    notices.push({ kind: 'info', code: 'sdb-forfait', severity: 'info', text: t.notices.flatRate });
    duration = leadTime(null, [5, 15], t.leadTime['creation'] as string);
  }
  if ((project === 'renovation-complete' || project === 'creation') && area > 10) {
    notices.push({ kind: 'info', code: 'sdb-grande-piece', severity: 'info', text: t.notices.largeRoom });
  }
  if (project !== 'baignoire-douche' && ctx.optionOr('douche', 'extra-plat') === 'italienne') {
    notices.push({ kind: 'info', code: 'sdb-italienne', severity: 'info', text: t.notices.italian });
  }

  /* Équipements de sécurité. */
  for (const item of ctx.options('securite')) {
    const key = BATHROOM_GRID.safety(item);
    lines.push({
      id: `securite-${item}`,
      label: t.safety[item] ?? item,
      category: 'option',
      quantity: 1,
      unit: fr.units.unit,
      unitPriceHT: round2(grid.priceAt(key, position)),
      gridKeys: [key],
      vatRuleId: BATHROOM_VAT.adapted,
    });
  }

  /* Options d'équipement (hors remplacement de baignoire). */
  if (project !== 'baignoire-douche') {
    if (ctx.optionOr('vasque', 'simple') === 'double') {
      lines.push({
        id: 'double-vasque',
        label: t.doubleBasin,
        category: 'option',
        quantity: 1,
        unit: fr.units.flatFee,
        unitPriceHT: grid.price(BATHROOM_GRID.doubleBasin),
        gridKeys: [BATHROOM_GRID.doubleBasin],
        vatRuleId: works,
      });
    }
    if (ctx.optionOr('wc', 'absent') === 'suspendu') {
      lines.push({
        id: 'wc-suspendu',
        label: t.wallHungWc,
        category: 'option',
        quantity: 1,
        unit: fr.units.flatFee,
        unitPriceHT: round2(grid.priceAt(BATHROOM_GRID.wallHungWc, position)),
        gridKeys: [BATHROOM_GRID.wallHungWc],
        vatRuleId: works,
      });
    }
  }

  /* Contraintes. */
  const constraints = ctx.options('contraintes');
  const constraint = (id: string, label: string, key: string): DraftLine => ({
    id,
    label,
    category: 'civil',
    quantity: 1,
    unit: fr.units.flatFee,
    unitPriceHT: key === BATHROOM_GRID.drains ? round2(grid.priceAt(key, position)) : grid.price(key),
    gridKeys: [key],
    vatRuleId: works,
  });
  if (constraints.includes('evacuations') && project !== 'creation') lines.push(constraint('evacuations', t.drains, BATHROOM_GRID.drains));
  if (constraints.includes('etage')) lines.push(constraint('etage', t.floor, BATHROOM_GRID.floor));
  if (constraints.includes('acces-difficile')) lines.push(constraint('acces-difficile', t.access, BATHROOM_GRID.access));

  /* Avis. */
  if (ctx.options('securite').length > 0) notices.push({ kind: 'vat', code: 'sdb-tva-equipements', severity: 'info', text: t.notices.vatAdapted });
  notices.push({ kind: 'legal', code: 'sdb-canal-entrant', severity: 'info', text: t.notices.inbound });

  /* MaPrimeAdapt'. */
  const forWhom = ctx.option('pourQui');
  const internalWarnings: string[] = [];
  const bracketId = ctx.optionOr('trancheRevenus', RFR_UNKNOWN);
  const age = ctx.input['age'];
  const situation: AidSituation = {
    forWhom,
    age: typeof age === 'string' && (BATHROOM_AGES as readonly string[]).includes(age) ? age : null,
    gir: ctx.flag('girConnu'),
    mainHome: ctx.flag('residencePrincipale'),
    persons: ctx.numberOr('foyer', 1),
    bracket: bracketId === RFR_UNKNOWN ? null : bracketId,
    idf: isIleDeFrance(ctx.region.department),
    today: ctx.today,
    expenseHT: aidExpenseHT(lines),
  };
  const aids: AidEstimate[] = [];
  const senior = forWhom === 'handicap' || situation.age === '60-69' || situation.age === '70-plus' || (forWhom === 'parent-age' && situation.age === null);
  const aid = senior ? maprimeadaptAid(ctx, situation, internalWarnings) : null;
  if (aid) aids.push(aid);
  const energy: EnergyDraft = {
    sizing: null,
    sizingNote: null,
    aids,
    aidsTitle: t.aids.title,
    aidNotes: aids.some((entry) => entry.status === 'estimated') ? [...t.aids.notes] : [],
    savings: null,
    savingsNote: null,
  };

  const derived: DerivedQuantity[] = [{ id: 'surface', label: t.derivedArea, value: area, unit: 'm²' }];
  return { lines, notices, derived, ...(aids.length > 0 ? { energy } : {}), internalWarnings, leadTime: duration };
}

export const salleDeBainModule: TradeModule = {
  id: 'salle-de-bain',
  requiredGridKeys: [
    ...GAMME_TIERS.flatMap((gamme) => BATHROOM_AREA_POINTS.map((point) => BATHROOM_GRID.renovation(point.key, gamme))),
    BATHROOM_GRID.equipment,
    ...BATHROOM_NEW_SHOWERS.map((kind) => BATHROOM_GRID.shower(kind)),
    ...BATHROOM_SAFETY.map((item) => BATHROOM_GRID.safety(item)),
    BATHROOM_GRID.wallHungWc,
    BATHROOM_GRID.doubleBasin,
    BATHROOM_GRID.drains,
    BATHROOM_GRID.floor,
    BATHROOM_GRID.access,
    BATHROOM_GRID.creationRoom,
  ],
  requiredVatRules: [BATHROOM_VAT.works, BATHROOM_VAT.adapted],
  requiredFields: {
    projet: BATHROOM_PROJECTS,
    pourQui: BATHROOM_FOR,
    age: BATHROOM_AGES,
    girConnu: null,
    surface: null,
    forme: BATHROOM_SHAPES,
    douche: BATHROOM_SHOWERS,
    nouvelleDouche: BATHROOM_NEW_SHOWERS,
    vasque: BATHROOM_BASINS,
    wc: BATHROOM_WC,
    murs: BATHROOM_WALLS,
    sol: BATHROOM_FLOORS,
    gamme: GAMME_TIERS,
    securite: BATHROOM_SAFETY,
    contraintes: BATHROOM_CONSTRAINTS,
    residencePrincipale: null,
    foyer: null,
    trancheRevenus: [...Object.keys(RFR_BRACKETS), RFR_UNKNOWN],
    logementPlus2Ans: null,
    cp: null,
  },
  offers: GAMME_OFFERS,
  compute: computeSalleDeBain,
  energy: energyFamily,
};
