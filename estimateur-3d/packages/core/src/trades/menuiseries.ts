/**
 * Menuiseries : fenêtres, portes-fenêtres, baies, portes d'entrée et volets roulants (métier 9).
 *
 * Formule, pour chaque produit choisi :
 * - fenêtre, porte-fenêtre, baie : prix posé en rénovation[produit][matériau]
 *   × max(1, surface / surface de référence) × (1 + supplément de vitrage), moins l'écart
 *   pose en rénovation − pose en neuf pour une pose en neuf ; volet roulant, dépose totale,
 *   teinte, vitrage retardateur et galandage en lignes séparées ;
 * - porte d'entrée : fourniture[matériau] + pose (rénovation ou dépose complète) ;
 * - volet roulant seul : prix posé[manœuvre].
 * Puis évacuation des anciennes menuiseries (hors pose en neuf) et majoration d'étage.
 *
 * (J) Décisions où le cahier des charges est muet ou ambigu :
 * - pas de champ « lignes » libre : une étape par produit choisi (quantité, format, ouvrant) ;
 * - aucun prix réduit sous le format de référence : la fourniture varie peu avec la taille
 *   (Hello Watt), et la pose pas du tout ; au-delà, prix rapporté à la surface ;
 * - portes-fenêtres et baies : seul le PVC est sourcé, les autres matériaux reprennent le
 *   rapport matériau / PVC des fenêtres (info.fr donne +30 à 40 % pour une baie alu, cohérent) ;
 * - teinte autre que blanc, vitrage retardateur, galandage, porte mixte et étage : aucun repère,
 *   lignes à 0 (« sur devis ») tant que l'entreprise ne les a pas calibrées ;
 * - TVA unique 5,5 % (logement de plus de 2 ans) / 20 %, l'entreprise passe à 10 % si ses
 *   produits ne respectent pas les seuils (article 30-0 D bis de l'annexe IV au CGI) ;
 * - aides : MaPrimeRénov' affichée « fermée », prime CEE au bas de la fourchette publiée,
 *   éco-PTZ affiché sans être déduit ; pas de MaPrimeAdapt' (pas de question d'âge ici).
 */
import type { AidEstimate } from '../aids';
import { bracketCategory, CATEGORY_LABELS, findAidTable, tableState } from '../aids';
import type { EnergyDraft } from '../energy';
import type { DerivedQuantity, Notice } from '../estimate';
import { frEnergie } from '../i18n/fr-energie';
import { frInterieur, lowerLabel } from '../i18n/fr-interieur';
import { roundCents } from '../money';
import { isIleDeFrance } from '../regions';
import type { EstimatorInput, Source } from '../schema';
import { RFR_BRACKETS, RFR_UNKNOWN } from './pac';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

const t = frInterieur.menuiseries;

export const JOINERY_PRODUCTS = ['fenetre', 'porte-fenetre', 'baie-coulissante', 'porte-entree', 'volet-roulant'] as const;
export type JoineryProduct = (typeof JOINERY_PRODUCTS)[number];
export const JOINERY_MATERIALS = ['pvc', 'alu', 'bois', 'mixte'] as const;
export const JOINERY_COLORS = ['ral-9016', 'ral-7016', 'ral-9005', 'imitation-bois', 'bicolore'] as const;
/** Teinte de base des prix de la source : blanc. */
export const JOINERY_WHITE = 'ral-9016';
export const JOINERY_GLAZING = ['double', 'triple', 'phonique', 'retardateur'] as const;
export const JOINERY_SHUTTERS = ['aucun', 'manuel', 'electrique', 'solaire'] as const;
export const JOINERY_DRIVES = ['manuel', 'electrique', 'solaire'] as const;
export const JOINERY_INSTALL = ['renovation', 'depose-totale', 'neuf'] as const;
export const JOINERY_OPENINGS = ['battant', 'oscillo-battant', 'coulissant', 'fixe', 'galandage'] as const;
export const OLD_GLAZING = ['simple', 'double'] as const;
export const CUSTOM_FORMAT = 'sur-mesure';

/** Produits vitrés : ils ont un format, un ouvrant, et comptent dans la surface des aides. */
export const GLAZED_PRODUCTS: readonly JoineryProduct[] = ['fenetre', 'porte-fenetre', 'baie-coulissante'];

interface ProductSpec {
  /** Préfixe des ids de champs du produit (`fenetreQuantite`, `fenetreFormat`…). */
  prefix: string;
  /** Formats proposés, `LxH` en cm, puis éventuellement `sur-mesure`. */
  formats: readonly string[];
  /** Format de référence des prix (cm). */
  reference: readonly [number, number];
  /** Le produit a un champ d'ouvrant. */
  opening: boolean;
}

export const JOINERY_SPECS: Record<JoineryProduct, ProductSpec> = {
  // Référence info.fr : fenêtre 120 × 135 cm.
  fenetre: { prefix: 'fenetre', formats: ['60x100', '115x100', '135x120', CUSTOM_FORMAT], reference: [120, 135], opening: true },
  // Référence info.fr : porte-fenêtre 2 vantaux d'environ 215 × 120 cm.
  'porte-fenetre': { prefix: 'porteFenetre', formats: ['120x215', CUSTOM_FORMAT], reference: [120, 215], opening: true },
  // Référence info.fr : baie coulissante d'environ 215 × 240 cm.
  'baie-coulissante': { prefix: 'baie', formats: ['240x215', CUSTOM_FORMAT], reference: [240, 215], opening: true },
  'porte-entree': { prefix: 'porteEntree', formats: [], reference: [90, 215], opening: false },
  'volet-roulant': { prefix: 'voletSeul', formats: ['60x100', '115x100', '135x120', '240x215'], reference: [135, 120], opening: false },
};

/** Bornes des dimensions sur mesure (cm). */
export const JOINERY_BOUNDS = { width: [40, 400], height: [40, 260], quantity: [1, 20] } as const;

export const JOINERY_VAT = 'menuiseries-isolantes';

export const JOINERY_GRID = {
  glazed: (product: string, material: string) => `${product}.${material}`,
  doorSupply: (material: string) => `porte-entree.${material}`,
  doorInstall: 'porte-entree.pose',
  doorFullRemoval: 'porte-entree.depose-complete',
  shutter: (drive: string) => `volet.${drive}`,
  triple: 'option.triple-vitrage',
  acoustic: 'option.vitrage-phonique',
  burglary: 'option.vitrage-retardateur',
  color: 'option.teinte',
  pocket: 'option.galandage',
  installRenovation: 'pose.renovation',
  installNew: 'pose.neuf',
  fullRemoval: 'pose.depose-totale',
  evacuation: 'pose.evacuation',
  floor: 'pose.etage',
} as const;

export const JOINERY_AIDS = {
  ceilings: 'anah-plafonds-ressources-2026',
  cee: 'cee-fenetres',
  ecoPtz: 'eco-ptz',
} as const;

/** MaPrimeRénov' par geste fermée aux fenêtres pour toute demande déposée depuis cette date. */
export const MPR_WINDOWS_CLOSED = '2026-09-01';
export const MPR_WINDOWS_SOURCE: Source = {
  label: "Selectra, aides pour changer ses fenêtres (mise à jour du 01/09/2026, arrêté du 25/08/2026)",
  url: 'https://selectra.info/energie/renovation-energetique/isolation/aides-fenetres',
  date: '2026-09-01',
};

export interface JoineryItem {
  product: JoineryProduct;
  quantity: number;
  /** Largeur et hauteur en cm. */
  width: number;
  height: number;
  /** Ouvrant (produits vitrés) ; null sinon. */
  opening: string | null;
}

function parseFormat(format: string): [number, number] | null {
  const match = /^(\d+)x(\d+)$/.exec(format);
  return match ? [Number(match[1]), Number(match[2])] : null;
}

function numberIn(value: unknown, [min, max]: readonly [number, number], fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

/**
 * Produits choisis, avec quantité, dimensions et ouvrant résolus. Fonction pure partagée par le
 * chiffrage et l'adaptateur de la scène 3D (même lecture des champs, mêmes valeurs par défaut).
 */
export function joineryItems(input: EstimatorInput): JoineryItem[] {
  const selected = Array.isArray(input['produits']) ? (input['produits'] as unknown[]) : [];
  const items: JoineryItem[] = [];
  for (const product of JOINERY_PRODUCTS) {
    if (!selected.includes(product)) continue;
    const spec = JOINERY_SPECS[product];
    const quantity = Math.round(numberIn(input[`${spec.prefix}Quantite`], JOINERY_BOUNDS.quantity, 1));
    let [width, height] = spec.reference;
    if (spec.formats.length > 0) {
      const format = typeof input[`${spec.prefix}Format`] === 'string' ? (input[`${spec.prefix}Format`] as string) : (spec.formats[0] as string);
      const preset = parseFormat(format);
      if (preset) [width, height] = preset;
      else if (format === CUSTOM_FORMAT) {
        width = numberIn(input[`${spec.prefix}Largeur`], JOINERY_BOUNDS.width, width);
        height = numberIn(input[`${spec.prefix}Hauteur`], JOINERY_BOUNDS.height, height);
      }
    }
    const rawOpening = input[`${spec.prefix}Ouvrant`];
    const opening = spec.opening
      ? typeof rawOpening === 'string' && (JOINERY_OPENINGS as readonly string[]).includes(rawOpening)
        ? rawOpening
        : product === 'baie-coulissante'
          ? 'coulissant'
          : 'battant'
      : null;
    items.push({ product, quantity, width, height, opening });
  }
  return items;
}

const round2 = roundCents;

interface AidSituation {
  oldGlazing: string;
  install: string;
  olderThan2: boolean | undefined;
  mainHome: boolean | undefined;
  glazedArea: number;
  persons: number;
  bracket: string | null;
  idf: boolean;
  today: string;
}

/** Prime CEE (fiche BAR-EN-104) : surface × €/m² du barème, seulement en remplacement de simple vitrage. */
function ceeAid(ctx: TradeContext, s: AidSituation, warnings: string[]): AidEstimate | null {
  const table = findAidTable(ctx.template, ctx.client, JOINERY_AIDS.cee);
  if (!table) return null;
  const shell = {
    id: table.id,
    label: t.aids.ceeLabel,
    authority: t.aids.ceeAuthority,
    conditions: t.aids.ceeConditions,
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
  if (state === 'not-yet-valid') return { ...shell, status: 'not-computed', amount: null, text: t.aids.ceeNotSet };
  if (s.glazedArea <= 0) return { ...shell, status: 'not-eligible', amount: null, text: t.aids.ceeNoGlazing };
  if (s.oldGlazing !== 'simple') return { ...shell, status: 'not-eligible', amount: null, text: t.aids.ceeSingleOnly };
  if (s.install === 'neuf') return { ...shell, status: 'not-eligible', amount: null, text: t.aids.ceeNewBuild };
  if (s.olderThan2 === false) return { ...shell, status: 'not-eligible', amount: null, text: t.aids.ceeTooRecent };
  // Bonification de l'entreprise pour les ménages modestes (`jaune`) ou très modestes (`bleu`), si son barème la donne.
  let key = 'standard';
  let bonusText = '';
  const ceilings = findAidTable(ctx.template, ctx.client, JOINERY_AIDS.ceilings);
  const bracket = s.bracket ? RFR_BRACKETS[s.bracket] : undefined;
  if (bracket && ceilings && tableState(ceilings, s.today) === 'valid') {
    const category = bracketCategory(ceilings, s.idf ? 'idf' : 'hors-idf', s.persons, bracket);
    const retained = category?.retained;
    if (retained && (retained === 'bleu' || retained === 'jaune') && (table.amounts[retained] ?? 0) > 0) {
      key = retained;
      bonusText = ` ${t.aids.ceeBonus(CATEGORY_LABELS[retained])}`;
    }
  }
  const rate = table.amounts[key] ?? 0;
  if (rate <= 0) return { ...shell, status: 'not-computed', amount: null, text: t.aids.ceeNotSet };
  const amount = Math.round(s.glazedArea * rate);
  return {
    ...shell,
    status: 'estimated',
    amount,
    text: `${t.aids.ceeAmount(s.glazedArea, rate)}${bonusText}`,
    scheduleDate: table.source.date,
  };
}

/** Éco-PTZ : affiché pour information, jamais déduit (c'est un prêt). */
function ecoPtzAid(ctx: TradeContext, s: AidSituation, warnings: string[]): AidEstimate | null {
  const table = findAidTable(ctx.template, ctx.client, JOINERY_AIDS.ecoPtz);
  if (!table) return null;
  const state = tableState(table, s.today);
  if (state === 'expired') {
    warnings.push(frEnergie.aids.expiredWarning(table.id, table.validUntil));
    return null;
  }
  const ceiling = table.amounts['parois-vitrees'] ?? 0;
  if (state !== 'valid' || ceiling <= 0 || s.glazedArea <= 0) return null;
  const shell = {
    id: table.id,
    label: t.aids.ecoPtzLabel,
    authority: t.aids.ecoPtzAuthority,
    conditions: t.aids.ecoPtzConditions,
    scheduleDate: null,
    validUntil: table.validUntil,
    source: table.source,
    excludes: table.excludes ?? [],
    amount: null,
  };
  if (s.mainHome === false) return { ...shell, status: 'not-eligible', text: t.aids.ecoPtzNotMainHome };
  if (s.olderThan2 === false) return { ...shell, status: 'not-eligible', text: t.aids.ecoPtzTooRecent };
  return { ...shell, status: 'not-computed', text: t.aids.ecoPtzText(ceiling) };
}

function computeMenuiseries(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const items = joineryItems(ctx.input);
  const material = ctx.optionOr('materiau', 'pvc');
  const color = ctx.optionOr('couleur', JOINERY_WHITE);
  const glazing = ctx.optionOr('vitrage', 'double');
  const shutter = ctx.optionOr('volet', 'aucun');
  const drive = ctx.optionOr('voletManoeuvre', 'electrique');
  const install = ctx.option('pose');
  const vatRuleId = JOINERY_VAT;
  const lines: DraftLine[] = [];
  const notices: Notice[] = [{ kind: 'info', code: 'menuiseries-metrage', severity: 'info', text: t.notices.survey }];

  
  const pvcWindow = grid.price(JOINERY_GRID.glazed('fenetre', 'pvc'));
  const materialRatio = material === 'pvc' ? 1 : pvcWindow > 0 ? grid.price(JOINERY_GRID.glazed('fenetre', material)) / pvcWindow : 0;
  const glazingKey = glazing === 'triple' ? JOINERY_GRID.triple : glazing === 'phonique' ? JOINERY_GRID.acoustic : null;
  const glazingPct = glazingKey ? grid.percent(glazingKey) : 0;
  const newBuildDelta = install === 'neuf' ? grid.price(JOINERY_GRID.installRenovation) - grid.price(JOINERY_GRID.installNew) : 0;
  let enlarged = false;
  let glazedArea = 0;
  let glazedUnits = 0;
  let replacedUnits = 0;
  let pocket = false;

  for (const item of items) {
    const name = t.product[item.product]?.(item.quantity) ?? item.product;
    const spec = JOINERY_SPECS[item.product];
    if (GLAZED_PRODUCTS.includes(item.product)) {
      const area = (item.width * item.height) / 10000;
      const reference = (spec.reference[0] * spec.reference[1]) / 10000;
      const sizeFactor = Math.max(1, area / reference);
      if (sizeFactor > 1) enlarged = true;
      glazedArea += area * item.quantity;
      glazedUnits += item.quantity;
      const keys =
        item.product === 'fenetre'
          ? [JOINERY_GRID.glazed('fenetre', material)]
          : [JOINERY_GRID.glazed(item.product, 'pvc'), ...(material === 'pvc' ? [] : [JOINERY_GRID.glazed('fenetre', 'pvc'), JOINERY_GRID.glazed('fenetre', material)])];
      const base = item.product === 'fenetre' ? grid.price(keys[0] as string) : grid.price(JOINERY_GRID.glazed(item.product, 'pvc')) * materialRatio;
      let unit = base * sizeFactor * (1 + glazingPct);
      const details: string[] = [];
      if (item.product !== 'fenetre' && material !== 'pvc') details.push(t.materialDetail(materialRatio));
      if (sizeFactor > 1) details.push(t.sizeDetail(area, reference, sizeFactor));
      if (glazingKey) {
        keys.push(glazingKey);
        details.push(t.glazingDetail(ctx.label('vitrage', glazing), glazingPct));
      }
      if (install === 'neuf' && unit > 0) {
        unit = Math.max(0, unit - newBuildDelta);
        keys.push(JOINERY_GRID.installRenovation, JOINERY_GRID.installNew);
        details.push(t.newBuildDetail);
      }
      const opening = item.opening ?? 'battant';
      if (opening === 'galandage') pocket = true;
      lines.push({
        id: item.product,
        label: t.glazedLine(
          name,
          lowerLabel(ctx.label('materiau', material)),
          item.width,
          item.height,
          ctx.label(`${spec.prefix}Ouvrant`, opening).toLowerCase(),
          ctx.label('vitrage', glazing).toLowerCase(),
          (item.quantity > 1 ? t.installPlural[install] : t.install[install]) ?? install,
        ),
        category: 'supply',
        quantity: item.quantity,
        unit: frInterieur.units.unit,
        unitPriceHT: round2(unit),
        gridKeys: keys,
        vatRuleId,
        main: true,
        ...(details.length > 0 ? { detail: details.join(' ; ') } : {}),
      });
      if (opening === 'galandage') {
        lines.push({
          id: `galandage-${item.product}`,
          label: t.pocket(name),
          category: 'option',
          quantity: item.quantity,
          unit: frInterieur.units.unit,
          unitPriceHT: grid.price(JOINERY_GRID.pocket),
          gridKeys: [JOINERY_GRID.pocket],
          vatRuleId,
        });
      }
      if (shutter !== 'aucun') {
        lines.push({
          id: `volet-${item.product}`,
          label: t.shutterFor(item.quantity, shutter, name),
          category: 'option',
          quantity: item.quantity,
          unit: frInterieur.units.unit,
          unitPriceHT: grid.price(JOINERY_GRID.shutter(shutter)),
          gridKeys: [JOINERY_GRID.shutter(shutter)],
          vatRuleId,
        });
      }
      if (install !== 'neuf') replacedUnits += item.quantity;
    } else if (item.product === 'porte-entree') {
      lines.push({
        id: 'porte-entree',
        label: t.doorLine(name, lowerLabel(ctx.label('materiau', material))),
        category: 'supply',
        quantity: item.quantity,
        unit: frInterieur.units.unit,
        unitPriceHT: grid.price(JOINERY_GRID.doorSupply(material)),
        gridKeys: [JOINERY_GRID.doorSupply(material)],
        vatRuleId,
        main: true,
      });
      // (J) Pas de repère de pose de porte en neuf : la pose en rénovation est retenue.
      const installKey = install === 'depose-totale' ? JOINERY_GRID.doorFullRemoval : JOINERY_GRID.doorInstall;
      lines.push({
        id: 'pose-porte-entree',
        label: t.doorInstall(t.doorInstallLabel[install] ?? install),
        category: 'labor',
        quantity: item.quantity,
        unit: frInterieur.units.unit,
        unitPriceHT: grid.price(installKey),
        gridKeys: [installKey],
        vatRuleId,
      });
      glazedUnits += item.quantity;
      if (install !== 'neuf') replacedUnits += item.quantity;
    } else {
      lines.push({
        id: 'volet-roulant',
        label: t.shutterOnly(item.quantity, drive, item.width, item.height),
        category: 'supply',
        quantity: item.quantity,
        unit: frInterieur.units.unit,
        unitPriceHT: grid.price(JOINERY_GRID.shutter(drive)),
        gridKeys: [JOINERY_GRID.shutter(drive)],
        vatRuleId,
        main: true,
      });
    }
  }

  /* Plus-values et dépose. */
  const framed = items.filter((item) => item.product !== 'volet-roulant').reduce((sum, item) => sum + item.quantity, 0);
  if (color !== JOINERY_WHITE && framed > 0) {
    lines.push({
      id: 'teinte',
      label: t.color(ctx.label('couleur', color)),
      category: 'option',
      quantity: framed,
      unit: frInterieur.units.unit,
      unitPriceHT: grid.price(JOINERY_GRID.color),
      gridKeys: [JOINERY_GRID.color],
      vatRuleId,
    });
  }
  const glassUnits = items.filter((item) => GLAZED_PRODUCTS.includes(item.product)).reduce((sum, item) => sum + item.quantity, 0);
  if (glazing === 'retardateur' && glassUnits > 0) {
    lines.push({
      id: 'vitrage-retardateur',
      label: t.burglary,
      category: 'option',
      quantity: glassUnits,
      unit: frInterieur.units.unit,
      unitPriceHT: grid.price(JOINERY_GRID.burglary),
      gridKeys: [JOINERY_GRID.burglary],
      vatRuleId,
    });
  }
  if (install === 'depose-totale' && glassUnits > 0) {
    lines.push({
      id: 'depose-totale',
      label: t.fullRemoval(glassUnits),
      category: 'labor',
      quantity: glassUnits,
      unit: frInterieur.units.unit,
      unitPriceHT: grid.price(JOINERY_GRID.fullRemoval),
      gridKeys: [JOINERY_GRID.fullRemoval],
      vatRuleId,
    });
  }
  if (replacedUnits > 0) {
    lines.push({
      id: 'evacuation',
      label: t.evacuation,
      category: 'labor',
      quantity: 1,
      unit: frInterieur.units.flatFee,
      unitPriceHT: grid.price(JOINERY_GRID.evacuation),
      gridKeys: [JOINERY_GRID.evacuation],
      vatRuleId,
    });
  }
  if (ctx.flag('etage') === true && items.length > 0) {
    lines.push({
      id: 'etage',
      label: t.floor,
      category: 'labor',
      quantity: 1,
      unit: frInterieur.units.flatFee,
      unitPriceHT: grid.price(JOINERY_GRID.floor),
      gridKeys: [JOINERY_GRID.floor],
      vatRuleId,
    });
  }

  /* Avis. */
  const olderThan2 = ctx.flag('logementPlus2Ans');
  if (olderThan2 === true) notices.push({ kind: 'vat', code: 'menuiseries-tva', severity: 'info', text: t.notices.vat });
  if (enlarged) notices.push({ kind: 'info', code: 'menuiseries-grand-format', severity: 'info', text: t.notices.largeSize });
  if (pocket) notices.push({ kind: 'info', code: 'menuiseries-galandage', severity: 'info', text: t.notices.pocket });
  if (glazedUnits > 0) notices.push({ kind: 'info', code: 'menuiseries-economies', severity: 'info', text: t.notices.savings });

  /* Aides. */
  const internalWarnings: string[] = [];
  const bracketId = ctx.optionOr('trancheRevenus', RFR_UNKNOWN);
  const situation: AidSituation = {
    oldGlazing: ctx.optionOr('vitrageActuel', 'double'),
    install,
    olderThan2,
    mainHome: ctx.flag('residencePrincipale'),
    glazedArea: round2(glazedArea),
    persons: ctx.numberOr('foyer', 1),
    bracket: bracketId === RFR_UNKNOWN ? null : bracketId,
    idf: isIleDeFrance(ctx.region.department),
    today: ctx.today,
  };
  const aids: AidEstimate[] = [];
  if (glazedArea > 0 && ctx.today >= MPR_WINDOWS_CLOSED) {
    aids.push({
      id: 'mpr-par-geste-fenetres',
      label: t.aids.mprLabel,
      authority: t.aids.mprAuthority,
      status: 'not-eligible',
      amount: null,
      text: t.aids.mprClosed(MPR_WINDOWS_CLOSED),
      conditions: [],
      scheduleDate: null,
      validUntil: null,
      source: MPR_WINDOWS_SOURCE,
      excludes: [],
    });
  }
  const cee = glazedArea > 0 ? ceeAid(ctx, situation, internalWarnings) : null;
  if (cee) aids.push(cee);
  const ecoPtz = ecoPtzAid(ctx, situation, internalWarnings);
  if (ecoPtz) aids.push(ecoPtz);
  const aidNotes = aids.some((aid) => aid.status === 'estimated') ? [...t.aids.notes] : [];
  const energy: EnergyDraft = {
    sizing: null,
    sizingNote: null,
    aids,
    aidsTitle: t.aids.title,
    aidNotes,
    savings: null,
    savingsNote: null,
  };

  const derived: DerivedQuantity[] = [{ id: 'menuiseries', label: t.derivedUnits, value: items.reduce((sum, item) => sum + item.quantity, 0), unit: '' }];
  if (glazedArea > 0) derived.push({ id: 'surface-vitree', label: t.derivedGlazedArea, value: round2(glazedArea), unit: 'm²' });

  return { lines, notices, derived, ...(aids.length > 0 ? { energy } : {}), internalWarnings, leadTime: null };
}

export const menuiseriesModule: TradeModule = {
  id: 'menuiseries',
  requiredGridKeys: [
    ...JOINERY_MATERIALS.map((material) => JOINERY_GRID.glazed('fenetre', material)),
    JOINERY_GRID.glazed('porte-fenetre', 'pvc'),
    JOINERY_GRID.glazed('baie-coulissante', 'pvc'),
    ...JOINERY_MATERIALS.map((material) => JOINERY_GRID.doorSupply(material)),
    JOINERY_GRID.doorInstall,
    JOINERY_GRID.doorFullRemoval,
    ...JOINERY_DRIVES.map((drive) => JOINERY_GRID.shutter(drive)),
    JOINERY_GRID.triple,
    JOINERY_GRID.acoustic,
    JOINERY_GRID.burglary,
    JOINERY_GRID.color,
    JOINERY_GRID.pocket,
    JOINERY_GRID.installRenovation,
    JOINERY_GRID.installNew,
    JOINERY_GRID.fullRemoval,
    JOINERY_GRID.evacuation,
    JOINERY_GRID.floor,
  ],
  requiredVatRules: [JOINERY_VAT],
  requiredFields: {
    produits: JOINERY_PRODUCTS,
    fenetreQuantite: null,
    fenetreFormat: JOINERY_SPECS.fenetre.formats,
    fenetreLargeur: null,
    fenetreHauteur: null,
    fenetreOuvrant: JOINERY_OPENINGS,
    porteFenetreQuantite: null,
    porteFenetreFormat: JOINERY_SPECS['porte-fenetre'].formats,
    porteFenetreLargeur: null,
    porteFenetreHauteur: null,
    porteFenetreOuvrant: JOINERY_OPENINGS,
    baieQuantite: null,
    baieFormat: JOINERY_SPECS['baie-coulissante'].formats,
    baieLargeur: null,
    baieHauteur: null,
    baieOuvrant: JOINERY_OPENINGS,
    porteEntreeQuantite: null,
    voletSeulQuantite: null,
    voletSeulFormat: JOINERY_SPECS['volet-roulant'].formats,
    voletManoeuvre: JOINERY_DRIVES,
    materiau: JOINERY_MATERIALS,
    couleur: JOINERY_COLORS,
    vitrage: JOINERY_GLAZING,
    volet: JOINERY_SHUTTERS,
    pose: JOINERY_INSTALL,
    etage: null,
    vitrageActuel: OLD_GLAZING,
    logementPlus2Ans: null,
    residencePrincipale: null,
    foyer: null,
    trancheRevenus: [...Object.keys(RFR_BRACKETS), RFR_UNKNOWN],
    cp: null,
  },
  offers: null,
  compute: computeMenuiseries,
};
