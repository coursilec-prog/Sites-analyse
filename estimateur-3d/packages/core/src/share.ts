/**
 * Partage d'une configuration par le hash de l'URL.
 * L'état est un JSON compact encodé en base64url. Il ne contient que des champs de la liste blanche
 * tirée du template (jamais `contact` ni `address`), et uniquement des valeurs fermées : nombres bornés,
 * booléens, ids d'options, code postal à 5 chiffres. Aucune chaîne libre n'est acceptée, et un état
 * dont une seule valeur est inconnue ou hors bornes est rejeté en entier.
 */
import { departmentFromPostcode } from './regions';
import type { ClientConfig, EstimatorInput, FieldDef, FieldType, TradeTemplate } from './schema';
import { normalizeInput, validateField } from './steps';

export const SHARE_VERSION = 1;
export const SHARE_HASH_PREFIX = '#e=';
/** Longueur maximale acceptée au décodage (caractères base64url). */
export const SHARE_MAX_LENGTH = 4096;

/** Types de champs partageables. (J) Le code postal seul n'identifie personne : il est partagé pour retrouver le même prix. */
export const SHAREABLE_FIELD_TYPES: readonly FieldType[] = [
  'cards',
  'cards-multi',
  'slider',
  'stepper',
  'toggle',
  'select',
  'color',
  'postcode',
  // (J) Pièces : la surface seule, d'une liste bornée par `maxItems` ; le nom saisi n'est jamais partagé.
  'rooms',
];

type ClientOptions = Pick<ClientConfig, 'options'>;

/**
 * (J) Un champ qui ne sert qu'aux aides (revenus, composition du foyer, facture) décrit la situation
 * du ménage, pas le projet : il n'entre pas dans le lien de partage.
 */
export function isHouseholdOnlyField(field: { affects: readonly string[] }): boolean {
  return field.affects.includes('aids') && !field.affects.some((effect) => effect === 'price' || effect === 'scene' || effect === 'vat');
}

/** Liste blanche des champs partageables d'un template. */
export function shareableFieldIds(template: TradeTemplate): string[] {
  return Object.values(template.fields)
    .filter((field) => SHAREABLE_FIELD_TYPES.includes(field.type) && !isHouseholdOnlyField(field))
    .map((field) => field.id);
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string | null {
  try {
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Contrôle strict du type JavaScript attendu, avant la validation métier du champ. */
function hasExpectedShape(field: FieldDef, value: unknown): boolean {
  switch (field.type) {
    case 'cards':
    case 'select':
    case 'color':
      return typeof value === 'string';
    case 'cards-multi':
      return Array.isArray(value) && value.every((item) => typeof item === 'string');
    case 'slider':
    case 'stepper':
      return typeof value === 'number' && Number.isFinite(value);
    case 'toggle':
      return typeof value === 'boolean';
    case 'postcode':
      return typeof value === 'string' && departmentFromPostcode(value) !== null;
    case 'rooms':
      return field.maxItems !== undefined && Array.isArray(value) && value.every(isAreaOnlyRoom);
    default:
      return false;
  }
}

/** Ligne de pièce telle qu'elle voyage dans le lien : `{ area }`, rien d'autre. */
function isAreaOnlyRoom(row: unknown): boolean {
  if (!isPlainObject(row)) return false;
  const keys = Object.keys(row);
  return keys.length === 1 && keys[0] === 'area' && typeof row['area'] === 'number' && Number.isFinite(row['area']);
}

/** Les pièces sont partagées sans leur nom, texte libre saisi par le visiteur. */
function withoutRoomNames(field: FieldDef, value: unknown): unknown {
  if (field.type !== 'rooms' || !Array.isArray(value)) return value;
  return value.map((row: unknown) => ({ area: isPlainObject(row) ? row['area'] : undefined }));
}

function isShareableValue(field: FieldDef, value: unknown, client?: ClientOptions): boolean {
  return hasExpectedShape(field, value) && validateField(field, value, client) === null;
}

/**
 * Encode la saisie en base64url. Seuls les champs visibles, partageables et valides sont gardés ;
 * le reste (coordonnées, adresse, valeurs invalides) est ignoré.
 */
export function encodeShareState(template: TradeTemplate, input: EstimatorInput, client?: ClientOptions): string {
  const normalized = normalizeInput(template, input);
  const state: Record<string, unknown> = {};
  for (const id of shareableFieldIds(template)) {
    const field = template.fields[id];
    const value = field ? withoutRoomNames(field, normalized[id]) : undefined;
    if (field && value !== undefined && isShareableValue(field, value, client)) state[id] = value;
  }
  return toBase64Url(JSON.stringify({ v: SHARE_VERSION, t: template.id, s: state }));
}

export type ShareRejection =
  | 'empty'
  | 'too-long'
  | 'encoding'
  | 'json'
  | 'shape'
  | 'version'
  | 'template'
  | 'unknown-field'
  | 'invalid-value';

export type ShareDecodeResult =
  | { ok: true; input: EstimatorInput }
  | { ok: false; reason: ShareRejection; fieldId?: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Décode et valide un état partagé. Au moindre doute, l'état entier est rejeté. */
export function decodeShareState(template: TradeTemplate, encoded: unknown, client?: ClientOptions): ShareDecodeResult {
  if (typeof encoded !== 'string' || encoded.length === 0) return { ok: false, reason: 'empty' };
  if (encoded.length > SHARE_MAX_LENGTH) return { ok: false, reason: 'too-long' };
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return { ok: false, reason: 'encoding' };
  const json = fromBase64Url(encoded);
  if (json === null) return { ok: false, reason: 'encoding' };

  let payload: unknown;
  try {
    payload = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'json' };
  }
  if (!isPlainObject(payload)) return { ok: false, reason: 'shape' };
  const keys = Object.keys(payload).sort();
  if (keys.length !== 3 || keys[0] !== 's' || keys[1] !== 't' || keys[2] !== 'v') return { ok: false, reason: 'shape' };
  if (payload['v'] !== SHARE_VERSION) return { ok: false, reason: 'version' };
  if (payload['t'] !== template.id) return { ok: false, reason: 'template' };
  const state = payload['s'];
  if (!isPlainObject(state)) return { ok: false, reason: 'shape' };

  const allowed = new Set(shareableFieldIds(template));
  const input: EstimatorInput = {};
  for (const [fieldId, value] of Object.entries(state)) {
    const field = allowed.has(fieldId) ? template.fields[fieldId] : undefined;
    if (!field) return { ok: false, reason: 'unknown-field', fieldId };
    if (!isShareableValue(field, value, client)) return { ok: false, reason: 'invalid-value', fieldId };
    input[fieldId] = value;
  }
  return { ok: true, input };
}

/** Hash prêt à coller dans une URL : `#e=<état>`. */
export function buildShareHash(template: TradeTemplate, input: EstimatorInput, client?: ClientOptions): string {
  return `${SHARE_HASH_PREFIX}${encodeShareState(template, input, client)}`;
}

/** Lit le hash d'une URL (`location.hash`). Rend `empty` s'il ne porte pas d'état partagé. */
export function parseShareHash(template: TradeTemplate, hash: unknown, client?: ClientOptions): ShareDecodeResult {
  if (typeof hash !== 'string' || !hash.startsWith(SHARE_HASH_PREFIX)) return { ok: false, reason: 'empty' };
  return decodeShareState(template, hash.slice(SHARE_HASH_PREFIX.length), client);
}
