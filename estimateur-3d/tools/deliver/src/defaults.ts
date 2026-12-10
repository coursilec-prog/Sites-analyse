/**
 * Values the configuration needs and that neither the questionnaire nor the trade template gives.
 * Each one is written in the report as « défaut du produit », never as an answer of the client.
 */
import type { ClientConfig } from '@e3d/core';

export const PRODUCT_DEFAULTS = {
  /** Palette of the demonstrations, checked for contrast by the interface. */
  colors: { primary: '#1F3A5F', accent: '#C2571A', bg: '#FFFFFF', ink: '#1A1F29' },
  /** Discreet mention of the editor, as in the licence. */
  poweredBy: true,
  /** Same value as the demonstrations; the client, data controller, confirms it. */
  retentionMonths: 36,
  /** Range around the computed price, as in the demonstrations and the schema example. */
  range: { low: -0.05, high: 0.15 },
  regionsMode: 'department' as ClientConfig['regions']['mode'],
  outOfArea: 'flag-lead' as ClientConfig['regions']['outOfArea'],
  showPriceBeforeContact: true,
  hidePrice: false,
  /** The phone consent box is offered: calling back needs it. */
  phoneOptIn: true,
  newsletterOptIn: false,
  /** No email to the visitor unless the client asks for it. */
  confirmationToProspect: false,
  /** Brevo: the only standard channel that works without moving the DNS of the client. */
  channel: 'brevo' as ClientConfig['leads']['channel'],
  /** No tracker in the estimator by default, hence no cookie banner. */
  analytics: 'none' as ClientConfig['analytics'],
} as const;

/** Turnstile site keys published by Cloudflare for tests: they accept anyone. */
export const TURNSTILE_TEST_SITE_KEYS: readonly string[] = [
  '1x00000000000000000000AA',
  '2x00000000000000000000AB',
  '1x00000000000000000000BB',
  '2x00000000000000000000BB',
  '3x00000000000000000000FF',
];

/** Turnstile secret keys published by Cloudflare for tests (`1x…` always passes). */
export const TURNSTILE_TEST_SECRET_KEYS: readonly string[] = [
  '1x0000000000000000000000000000000AA',
  '2x0000000000000000000000000000000AA',
  '3x0000000000000000000000000000000AA',
];

/** Token produced by the test site keys, the only one a test secret key accepts. */
export const TURNSTILE_DUMMY_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
