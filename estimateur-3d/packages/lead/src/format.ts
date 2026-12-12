/** Formatting helpers for the email templates. French typography, no dependency on runtime locale data. */
import type { LeadPriority, TradeId } from '@e3d/core';

/** No-break space, used before « : », « € », « % » and as thousands separator (safest in email clients). */
export const NBSP = '\u00a0';

/** Label of each trade as written in subjects and emails. Also the runtime list of valid `TradeId`. */
export const TRADE_LABELS: Record<TradeId, string> = {
  pergola: 'pergola',
  carport: 'carport',
  veranda: 'véranda',
  cloture: 'clôture',
  terrasse: 'terrasse',
  piscine: 'piscine',
  extension: 'extension',
  toiture: 'toiture',
  menuiseries: 'menuiseries',
  cuisine: 'cuisine',
  'salle-de-bain': 'salle de bain',
  pac: 'pompe à chaleur',
  climatisation: 'climatisation',
  photovoltaique: 'photovoltaïque',
  immobilier: 'immobilier',
};

export const PRIORITY_LABELS: Record<LeadPriority, string> = {
  prioritaire: 'priorité haute',
  normal: 'priorité normale',
  faible: 'priorité faible',
};

/** Name of each consent box in the email to the business. */
export const CONSENT_LABELS: Record<'recontact' | 'phone' | 'newsletter', string> = {
  recontact: 'Être recontacté au sujet de la demande',
  phone: 'Appel téléphonique',
  newsletter: 'Lettre d’information',
};

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapes text for HTML content and for double- or single-quoted attribute values. */
export function escapeHtml(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (char) => HTML_ENTITIES[char] ?? char);
}

/** `12345.4` -> `12 345` with no-break spaces. */
export function formatInteger(value: number): string {
  const rounded = Math.round(value);
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return rounded < 0 ? `-${digits}` : digits;
}

/** « 12 345 € » */
export function formatEuro(value: number): string {
  return `${formatInteger(value)}${NBSP}€`;
}

/** `0.055` -> « 5,5 % » */
export function formatVatRate(rate: number): string {
  const percent = Math.round(rate * 1000) / 10;
  return `${String(percent).replace('.', ',')}${NBSP}%`;
}

/**
 * « 10/12/2026 à 15 h 32 (heure de Paris) ». Only needs time zone data, not French locale data
 * (the Workers runtime does not guarantee every locale). Falls back to UTC, then to the raw string.
 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const render = (timeZone: string, zoneLabel: string): string => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
    return `${get('day')}/${get('month')}/${get('year')} à ${get('hour')}${NBSP}h${NBSP}${get('minute')} (${zoneLabel})`;
  };
  try {
    return render('Europe/Paris', 'heure de Paris');
  } catch {
    try {
      return render('UTC', 'UTC');
    } catch {
      return iso;
    }
  }
}

/** E.164 form of a phone number typed by a visitor in France, or null when it cannot be derived safely. */
export function normalizePhone(raw: string): string | null {
  const compact = raw.replace(/[\s().-]/g, '');
  if (/^0[1-9]\d{8}$/.test(compact)) return `+33${compact.slice(1)}`;
  if (/^00[1-9]\d{6,13}$/.test(compact)) return `+${compact.slice(2)}`;
  if (/^\+330?[1-9]\d{8}$/.test(compact)) return `+33${compact.slice(-9)}`;
  if (/^\+[1-9]\d{6,14}$/.test(compact)) return compact;
  return null;
}

/** `tel:` link. Built from digits only, so it is safe to place in an attribute. */
export function telHref(raw: string): string | null {
  const e164 = normalizePhone(raw);
  if (e164) return `tel:${e164}`;
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 6 ? `tel:${digits}` : null;
}

/**
 * WhatsApp click-to-chat link. Only for French mobiles and foreign numbers:
 * a French landline is almost never a WhatsApp account.
 */
export function whatsappHref(raw: string, prefilledText?: string): string | null {
  const e164 = normalizePhone(raw);
  if (!e164) return null;
  if (e164.startsWith('+33') && !/^\+33[67]/.test(e164)) return null;
  const base = `https://wa.me/${e164.slice(1)}`;
  return prefilledText ? `${base}?text=${encodeURIComponent(prefilledText)}` : base;
}

/** `mailto:` link for an address that already passed validation. */
export function mailtoHref(email: string, subject?: string): string {
  const address = encodeURIComponent(email).replace(/%40/g, '@');
  return subject ? `mailto:${address}?subject=${encodeURIComponent(subject)}` : `mailto:${address}`;
}
