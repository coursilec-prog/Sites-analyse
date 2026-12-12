/** Manifest of a prospect demonstration as `tools/agents` writes it, for an obviously fictitious company. */
export const PROSPECT_COMPANY = 'Ferronnerie Témoin Fictive';
export const PROSPECT_TOKEN = 'abcdefghijkmnopqrstuvwxy';
export const PROSPECT_HOST = 'demos.exemple.example';

export function fictitiousManifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slug: 'ferronnerie-temoin-fictive',
    url: `https://${PROSPECT_HOST}/d/${PROSPECT_TOKEN}`,
    trade: 'pergola',
    company: { name: PROSPECT_COMPANY },
    colors: { primary: '#2d6a4f', accent: '#e9c46a' },
    logo: null,
    prices: { label: 'prix d’exemple' },
    banner: `Maquette non contractuelle, préparée sans lien avec ${PROSPECT_COMPANY} pour une démonstration. Les montants affichés sont des prix d’exemple.`,
    robots: { meta: 'noindex, nofollow', header: 'noindex, nofollow' },
    createdAt: '2026-12-10T09:00:00.000Z',
    expiresAt: '2027-01-24T09:00:00.000Z',
    ...overrides,
  };
}
