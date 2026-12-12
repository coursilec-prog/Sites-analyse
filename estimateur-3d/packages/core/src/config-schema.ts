/**
 * Schémas valibot des configs (`TradeTemplate`, `ClientConfig`), miroir de `schema.ts`.
 * Les objets sont stricts : une clé inconnue (faute de frappe, champ renommé) est une erreur.
 * Quand un champ est ajouté dans `schema.ts`, l'ajouter ici ; les gardes de type en bas de fichier
 * font échouer `tsc` si les deux divergent.
 */
import * as v from 'valibot';
import type {
  AidTable,
  ClientConfig,
  Condition,
  FieldDef,
  MarketData,
  PriceEntry,
  Source,
  TradeTemplate,
  VatRule,
} from './schema';

export const TRADE_IDS = [
  'pergola',
  'carport',
  'veranda',
  'cloture',
  'terrasse',
  'piscine',
  'extension',
  'toiture',
  'menuiseries',
  'cuisine',
  'salle-de-bain',
  'pac',
  'climatisation',
  'photovoltaique',
  'immobilier',
] as const;

export const FAMILIES = ['exterieur', 'bassin', 'bati', 'interieur', 'energie', 'immobilier'] as const;

export const LEGAL_FLAGS = [
  'estimation-indicative',
  'france-renov',
  'credit',
  'urbanisme',
  'taxe-amenagement',
  'securite-piscine',
  'aides-datees',
  'rge',
  'demarchage-interdit',
  'dvf',
  'honoraires-immo',
  'opt-in-telephone',
  'maprimeadapt',
] as const;

const nonEmpty = v.pipe(v.string(), v.minLength(1));
const isoDate = v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.'));
const hexColor = v.pipe(v.string(), v.regex(/^#[0-9A-Fa-f]{6}$/, 'Couleur attendue au format #RRGGBB.'));
const httpsUrl = v.pipe(v.string(), v.regex(/^https:\/\/[^\s]+$/, 'URL https attendue.'));
/**
 * Origin allowed to frame the estimator: https, or a loopback origin (`http://localhost:5360`,
 * `http://127.0.0.1:5364`) so that a real build can be framed by a page served on the same machine.
 */
const embedOrigin = v.pipe(
  v.string(),
  v.regex(
    /^(?:https:\/\/[^\s]+|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?)$/,
    'URL https attendue (ou origine locale http://localhost ou http://127.0.0.1).',
  ),
);
const email = v.pipe(v.string(), v.email('Email invalide.'));
const vatRate = v.picklist([0.055, 0.1, 0.2], 'Taux de TVA attendu : 0.055, 0.1 ou 0.2.');
const tradeId = v.picklist(TRADE_IDS);
const kebabId = v.pipe(v.string(), v.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Identifiant attendu en kebab-case ASCII.'));

export const SourceSchema = v.strictObject({
  label: nonEmpty,
  url: v.optional(httpsUrl),
  date: isoDate,
});

export const ConditionSchema: v.GenericSchema<Condition> = v.lazy(() =>
  v.union([
    v.strictObject({
      field: nonEmpty,
      op: v.picklist(['eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte']),
      value: v.unknown(),
    }),
    v.strictObject({ all: v.array(ConditionSchema) }),
    v.strictObject({ any: v.array(ConditionSchema) }),
  ]),
);

export const FieldOptionSchema = v.strictObject({
  id: kebabId,
  label: nonEmpty,
  image: v.optional(nonEmpty),
  badge: v.optional(nonEmpty),
});

export const FieldDefSchema = v.strictObject({
  id: nonEmpty,
  type: v.picklist([
    'cards',
    'cards-multi',
    'slider',
    'stepper',
    'toggle',
    'select',
    'color',
    'postcode',
    'address',
    'rooms',
    'lines',
    'contact',
  ]),
  label: nonEmpty,
  help: v.optional(nonEmpty),
  required: v.boolean(),
  options: v.optional(v.array(FieldOptionSchema)),
  min: v.optional(v.number()),
  max: v.optional(v.number()),
  step: v.optional(v.number()),
  unit: v.optional(v.string()),
  maxItems: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1))),
  default: v.optional(v.unknown()),
  visibleIf: v.optional(ConditionSchema),
  affects: v.array(v.picklist(['price', 'scene', 'vat', 'aids', 'legal', 'score'])),
});

export const StepDefSchema = v.strictObject({
  id: kebabId,
  title: nonEmpty,
  cta: nonEmpty,
  fields: v.pipe(v.array(nonEmpty), v.minLength(1)),
});

export const VatRuleSchema = v.strictObject({
  id: kebabId,
  label: nonEmpty,
  rate: vatRate,
  when: v.optional(ConditionSchema),
  otherwise: v.optional(vatRate),
  source: SourceSchema,
});

export const PriceEntrySchema = v.strictObject({
  value: v.union([v.number(), v.tuple([v.number(), v.number()])]),
  unit: v.picklist(['€/m²', '€/ml', '€/u', '€', '€/Wc', '€/h', '%']),
  source: SourceSchema,
  calibrated: v.boolean(),
});

export const PriceGridSchema = v.record(v.string(), PriceEntrySchema);

export const AidTableSchema = v.strictObject({
  id: nonEmpty,
  label: nonEmpty,
  authority: nonEmpty,
  amounts: v.record(v.string(), v.number()),
  ceilings: v.optional(v.record(v.string(), v.number())),
  conditions: v.array(v.string()),
  excludes: v.optional(v.array(v.string())),
  validFrom: isoDate,
  validUntil: isoDate,
  source: SourceSchema,
});

export const TradeTemplateSchema = v.strictObject({
  id: tradeId,
  version: v.pipe(v.string(), v.regex(/^\d+\.\d+\.\d+$/, 'Version attendue au format x.y.z.')),
  family: v.picklist(FAMILIES),
  label: nonEmpty,
  steps: v.pipe(v.array(StepDefSchema), v.minLength(1)),
  fields: v.record(v.string(), FieldDefSchema),
  pricingModule: tradeId,
  vatRules: v.array(VatRuleSchema),
  outputs: v.array(nonEmpty),
  scene: v.nullable(v.strictObject({ family: nonEmpty, preset: nonEmpty })),
  legalFlags: v.array(v.picklist(LEGAL_FLAGS)),
  defaultGrid: PriceGridSchema,
  defaultAids: v.optional(v.array(AidTableSchema)),
});

const euroPerSqm = v.pipe(v.number(), v.minValue(0), v.maxValue(100_000));
const PriceQuartilesSchema = v.strictObject({ p25: euroPerSqm, p50: euroPerSqm, p75: euroPerSqm });
const salesCount = v.pipe(v.number(), v.integer(), v.minValue(1));
const effect = v.pipe(v.number(), v.minValue(-1), v.maxValue(1));

const MarketTypeStatsSchema = v.strictObject({
  sales: salesCount,
  perSqm: PriceQuartilesSchema,
  adjustedPerSqm: PriceQuartilesSchema,
  reference: v.strictObject({
    surface: v.pipe(v.number(), v.minValue(1), v.maxValue(10_000)),
    land: v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(1_000_000))),
  }),
  years: v.optional(
    v.array(
      v.strictObject({ year: v.pipe(v.number(), v.integer(), v.minValue(2000), v.maxValue(2100)), sales: salesCount, p50: euroPerSqm }),
    ),
  ),
});

const MarketModelSchema = v.strictObject({
  surface: effect,
  dependency: effect,
  land: v.optional(effect),
  sales: v.pipe(v.number(), v.integer(), v.minValue(0)),
});

export const MarketDataSchema = v.strictObject({
  source: v.strictObject({ label: nonEmpty, license: nonEmpty, updatedAt: isoDate }),
  period: v.strictObject({ from: isoDate, to: isoDate }),
  generatedAt: isoDate,
  minSales: v.pipe(
    v.number(),
    v.integer(),
    v.minValue(10),
    v.description('Seuil de ventes : en dessous, aucune valeur affichée. 10 au minimum, aucun agrégat plus petit.'),
  ),
  models: v.strictObject({ maison: v.optional(MarketModelSchema), appartement: v.optional(MarketModelSchema) }),
  sectors: v.array(
    v.strictObject({
      id: v.pipe(v.string(), v.regex(/^(?:\d{5}|[a-z0-9]+(?:-[a-z0-9]+)*)$/, 'Secteur attendu : code postal ou identifiant kebab-case.')),
      label: nonEmpty,
      postcodes: v.pipe(v.array(v.pipe(v.string(), v.regex(/^\d{5}$/, 'Code postal à 5 chiffres attendu.'))), v.minLength(1)),
      maison: v.optional(MarketTypeStatsSchema),
      appartement: v.optional(MarketTypeStatsSchema),
    }),
  ),
});

export const ClientConfigSchema = v.strictObject({
  schemaVersion: v.literal(2),
  clientId: v.pipe(kebabId, v.description('Identifiant du client : le nom de son dossier dans configs/clients/.')),
  trade: tradeId,
  templateVersion: v.pipe(v.string(), v.regex(/^\d+\.\d+\.\d+$/, 'Version attendue au format x.y.z.')),
  brand: v.strictObject({
    name: nonEmpty,
    legalName: nonEmpty,
    logo: v.optional(v.strictObject({ src: nonEmpty, alt: v.string() })),
    colors: v.strictObject({
      primary: hexColor,
      accent: hexColor,
      bg: v.optional(hexColor),
      ink: v.optional(hexColor),
    }),
    fonts: v.optional(v.strictObject({ display: v.optional(nonEmpty), ui: v.optional(nonEmpty) })),
    poweredBy: v.boolean(),
  }),
  contact: v.strictObject({
    phone: v.optional(nonEmpty),
    email,
    address: v.optional(nonEmpty),
    whatsapp: v.optional(nonEmpty),
  }),
  booking: v.optional(v.strictObject({ url: httpsUrl, provider: v.picklist(['calcom', 'calendly', 'autre']) })),
  legal: v.strictObject({
    siret: v.pipe(v.string(), v.regex(/^\d{3} ?\d{3} ?\d{3} ?\d{5}$/, 'SIRET attendu : 14 chiffres.')),
    insurance: v.optional(
      v.strictObject({ insurer: nonEmpty, policy: v.optional(nonEmpty), area: v.optional(nonEmpty) }),
    ),
    rge: v.optional(v.strictObject({ domains: v.array(nonEmpty), validUntil: v.optional(isoDate) })),
    labels: v.optional(v.array(nonEmpty)),
    legalNoticeUrl: httpsUrl,
    privacyPolicyUrl: httpsUrl,
    honorairesUrl: v.optional(httpsUrl),
    retentionMonths: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(120)),
  }),
  flags: v.strictObject({
    franceRenov: v.boolean(),
    credit: v.strictObject({
      mode: v.picklist(['none', 'illustrative', 'partner']),
      taeg: v.optional(v.pipe(v.number(), v.minValue(0))),
      months: v.optional(v.array(v.pipe(v.number(), v.integer(), v.minValue(1)))),
      lender: v.optional(nonEmpty),
    }),
    phoneOptIn: v.boolean(),
    newsletterOptIn: v.boolean(),
    showPriceBeforeContact: v.boolean(),
    hidePrice: v.boolean(),
  }),
  grid: v.pipe(
    PriceGridSchema,
    v.description('Grille du client, en HT : surcharge la grille par défaut du template clé par clé.'),
  ),
  options: v.array(v.strictObject({ id: nonEmpty, enabled: v.boolean(), label: v.optional(nonEmpty) })),
  vatOverrides: v.optional(v.array(v.strictObject({ ruleId: nonEmpty, rate: vatRate, note: nonEmpty }))),
  regions: v.strictObject({
    mode: v.picklist(['department', 'hourly-rate']),
    coefficients: v.record(v.string(), v.pipe(v.number(), v.minValue(0))),
    serviceArea: v.array(nonEmpty),
    outOfArea: v.picklist(['flag-lead', 'message-only']),
  }),
  aids: v.optional(v.array(AidTableSchema)),
  range: v.strictObject({
    low: v.pipe(v.number(), v.minValue(-0.5), v.maxValue(0)),
    high: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
  }),
  leads: v.strictObject({
    recipients: v.pipe(v.array(email), v.minLength(1)),
    channel: v.picklist(['brevo', 'resend', 'cf-email']),
    webhook: v.optional(v.strictObject({ url: httpsUrl })),
    sheet: v.optional(v.strictObject({ url: httpsUrl })),
    confirmationToProspect: v.boolean(),
  }),
  domain: v.strictObject({ host: nonEmpty, embedOrigins: v.array(embedOrigin) }),
  turnstile: v.optional(
    v.strictObject({
      siteKey: v.pipe(
        v.string(),
        v.regex(/^[0-9A-Za-z_-]{16,64}$/, 'Clé de site Turnstile attendue (16 à 64 caractères : lettres, chiffres, _ ou -).'),
        v.description('Clé de site Turnstile (publique). La clé secrète ne va jamais dans la config.'),
      ),
    }),
  ),
  analytics: v.picklist(['none', 'cf-web-analytics']),
  dates: v.strictObject({ gridValidFrom: isoDate, reviewedAt: isoDate }),
  market: v.optional(
    v.pipe(MarketDataSchema, v.description('Immobilier : ventes DVF agrégées de la zone du client, produites par tools/dvf.')),
  ),
});

// Gardes de type : les schémas valibot et les types normatifs de `schema.ts` doivent rester identiques.
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Normalize<T> = T extends (infer U)[] ? Normalize<U>[] : T extends object ? { [K in keyof T]-?: Normalize<T[K]> } : T;
type Same<A, B> = Equals<Normalize<A>, Normalize<B>>;

const typeChecks: [
  Same<v.InferOutput<typeof SourceSchema>, Source>,
  Same<v.InferOutput<typeof FieldDefSchema>, FieldDef>,
  Same<v.InferOutput<typeof VatRuleSchema>, VatRule>,
  Same<v.InferOutput<typeof PriceEntrySchema>, PriceEntry>,
  Same<v.InferOutput<typeof AidTableSchema>, AidTable>,
  Same<v.InferOutput<typeof TradeTemplateSchema>, TradeTemplate>,
  Same<v.InferOutput<typeof ClientConfigSchema>, ClientConfig>,
  Same<v.InferOutput<typeof MarketDataSchema>, MarketData>,
] = [true, true, true, true, true, true, true, true];
void typeChecks;
