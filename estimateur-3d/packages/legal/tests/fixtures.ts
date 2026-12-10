import type { ClientConfig, Family, LegalFlag, TradeId, TradeTemplate } from '@e3d/core';

/** Fictional company, used only by the tests. No real person, number or address. */
export function makeClient(overrides: {
  trade?: TradeId;
  brand?: Partial<ClientConfig['brand']>;
  contact?: Partial<ClientConfig['contact']>;
  legal?: Partial<ClientConfig['legal']>;
  flags?: Partial<ClientConfig['flags']>;
  leads?: Partial<ClientConfig['leads']>;
  analytics?: ClientConfig['analytics'];
} = {}): ClientConfig {
  return {
    schemaVersion: 2,
    clientId: 'test-client',
    trade: overrides.trade ?? 'pergola',
    templateVersion: '1.0.0',
    brand: {
      name: 'Atelier Test',
      legalName: 'Atelier Test SARL',
      colors: { primary: '#123456', accent: '#654321' },
      poweredBy: false,
      ...overrides.brand,
    },
    contact: { email: 'contact@exemple.test', ...overrides.contact },
    legal: {
      siret: 'SIRET-DE-TEST',
      legalNoticeUrl: 'https://exemple.test/mentions-legales',
      privacyPolicyUrl: 'https://exemple.test/confidentialite',
      retentionMonths: 12,
      ...overrides.legal,
    },
    flags: {
      franceRenov: false,
      credit: { mode: 'none' },
      phoneOptIn: false,
      newsletterOptIn: false,
      showPriceBeforeContact: true,
      hidePrice: false,
      ...overrides.flags,
    },
    grid: {},
    options: [],
    regions: { mode: 'department', coefficients: {}, serviceArea: [], outOfArea: 'message-only' },
    range: { low: -0.05, high: 0.15 },
    leads: { recipients: ['contact@exemple.test'], channel: 'brevo', confirmationToProspect: false, ...overrides.leads },
    domain: { host: 'estimation.exemple.test', embedOrigins: [] },
    analytics: overrides.analytics ?? 'none',
    dates: { gridValidFrom: '2026-12-01', reviewedAt: '2026-12-01' },
  };
}

export function makeTemplate(family: Family, legalFlags: LegalFlag[] = ['estimation-indicative']): Pick<TradeTemplate, 'family' | 'legalFlags'> {
  return { family, legalFlags };
}
