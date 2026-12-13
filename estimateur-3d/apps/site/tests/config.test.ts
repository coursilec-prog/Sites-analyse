import { describe, expect, it } from 'vitest';
import siteConfig from '../site.config';
import { isDemoOrigin, isTodo, productionBlockers, todo, validateSiteConfig, type ProductionContext } from '../src/config';
import { clone, completedConfig } from './helpers';

const CLEAN_CONTEXT: ProductionContext = { openLegalFields: {}, readyTrades: ['pergola', 'carport'], brandMismatches: [] };

describe('site.config.ts', () => {
  it('is valid', () => {
    expect(validateSiteConfig(siteConfig)).toEqual([]);
  });

  it('lists every trade of the product once, each with its demonstration, and no public address filled in', () => {
    expect(siteConfig.trades).toHaveLength(15);
    for (const trade of siteConfig.trades) expect(trade.demo, trade.id).toBe(`demo-${trade.id}`);
    // The public addresses are filled in by hand once the demonstrations are deployed.
    expect(Object.keys(siteConfig.demos.urls).sort()).toEqual(siteConfig.trades.map((trade) => `demo-${trade.id}`).sort());
    expect(Object.values(siteConfig.demos.urls).every((url) => url === null)).toBe(true);
  });

  it('keeps the undecided values undecided: no update price, no delivery time, no credit delay', () => {
    expect(siteConfig.offer.priceHT).toBe(945);
    expect(siteConfig.offer.updates).toEqual({ priceHT: null, per: null });
    expect(siteConfig.offer.deliveryTime).toBeNull();
    expect(siteConfig.offer.redesignCreditDays).toBeNull();
    expect(siteConfig.brand.provisional).toBe(true);
  });
});

describe('validateSiteConfig', () => {
  it('refuses a domain with a scheme, a bad address and a demonstration address with a path', () => {
    const config = clone(siteConfig);
    config.domain = 'https://www.estimateur-3d.example/';
    config.contactEmail = 'contact';
    config.demos.urls['demo-pergola'] = 'https://demo.estimateur-3d.example/pergola';
    const errors = validateSiteConfig(config).join('\n');
    expect(errors).toContain('domain');
    expect(errors).toContain('contactEmail');
    expect(errors).toContain('demos.urls.demo-pergola');
  });

  it('refuses an update price without its unit, an unknown or repeated trade, and a home demonstration not listed', () => {
    const config = clone(siteConfig);
    config.offer.updates = { priceHT: 80, per: null };
    config.trades = [
      { id: 'carport', demo: 'demo-carport' },
      { id: 'carport', demo: null },
      { id: 'fenetres' as never, demo: null },
    ];
    const errors = validateSiteConfig(config).join('\n');
    expect(errors).toContain('offer.updates');
    expect(errors).toContain('« carport » en double');
    expect(errors).toContain('métier inconnu « fenetres »');
    expect(errors).toContain('demos.home');
  });

  it('accepts an https origin without path for a demonstration, nothing else', () => {
    expect(isDemoOrigin('https://demo-pergola.estimateur-3d.example')).toBe(true);
    expect(isDemoOrigin('https://demo-pergola.estimateur-3d.example/')).toBe(true);
    expect(isDemoOrigin('http://demo-pergola.estimateur-3d.example')).toBe(false);
    expect(isDemoOrigin('https://demo.estimateur-3d.example/?embed=1')).toBe(false);
    expect(isDemoOrigin('https://user@demo.estimateur-3d.example')).toBe(false);
  });
});

describe('productionBlockers', () => {
  it('blocks the current configuration on the brand, the domain, every field of the identity and the review', () => {
    const blockers = productionBlockers(siteConfig, CLEAN_CONTEXT).join('\n');
    for (const key of ['brand', 'domain', 'contactEmail', 'legal.reviewedAt', 'contactForm.endpoint']) expect(blockers).toContain(key);
    for (const field of Object.keys(siteConfig.publisher)) expect(blockers).toContain(`publisher.${field}`);
  });

  it('blocks on open legal fields, a draft naming another offer, and a home page without its demonstration', () => {
    const blockers = productionBlockers(completedConfig(), {
      openLegalFields: { '/cgv/': [todo('droit applicable')] },
      readyTrades: ['carport'],
      brandMismatches: ['/cgv/'],
    }).join('\n');
    expect(blockers).toContain('/cgv/ : 1 champ(s)');
    expect(blockers).toContain('nomme une autre offre');
    expect(blockers).toContain('demos.home');
  });

  it('leaves only the provisional domain and address once everything else is decided', () => {
    expect(productionBlockers(completedConfig(), CLEAN_CONTEXT)).toEqual([
      'domain : nom de domaine provisoire (« www.estimateur-3d.example »).',
      'contactEmail : adresse provisoire (« contact@estimateur-3d.example »).',
    ]);
  });

  it('treats a « [À COMPLÉTER : …] » value as missing', () => {
    expect(isTodo(todo('nom'))).toBe(true);
    expect(isTodo('')).toBe(true);
    expect(isTodo('Dominique Fictif')).toBe(false);
  });
});
