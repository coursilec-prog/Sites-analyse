import { describe, expect, it } from 'vitest';
import { openDatabase } from '../src/db';
import { classifyEmail, judgeEmail, rankEmails } from '../src/guards/email-policy';
import { normalizeDomain, normalizeEmail } from '../src/guards/normalize';
import {
  SUPPRESSION_FILE,
  SuppressionInputError,
  isSuppressed,
  suppress,
  suppressContact,
  suppressedBy,
  suppressionCount,
  syncSuppressionFromDisk,
} from '../src/guards/suppression';
import { makeEnv } from './helpers';

describe('suppression list', () => {
  it('stores hashes only, and matches whatever the case, the www or a +tag', () => {
    const { db, store, clock } = makeEnv();
    suppressContact(db, store, clock, 'Contact+promo@Atelier-Fictif.example', 'opt-out');
    expect(isSuppressed(db, { email: 'contact@atelier-fictif.example' })).toBe(true);
    // The whole company domain is suppressed with the address.
    expect(suppressedBy(db, { email: 'devis@atelier-fictif.example' })).toBe('domain');
    expect(isSuppressed(db, { domain: 'https://www.atelier-fictif.example/contact' })).toBe(true);
    const disk = store.read(SUPPRESSION_FILE) as string;
    expect(disk).not.toContain('atelier');
    expect(disk.trim().split('\n')).toHaveLength(2);
  });

  it('never suppresses a whole webmail domain', () => {
    const { db, store, clock } = makeEnv();
    suppressContact(db, store, clock, 'menuiserie.fictive@orange.fr', 'opt-out');
    expect(isSuppressed(db, { email: 'menuiserie.fictive@orange.fr' })).toBe(true);
    expect(isSuppressed(db, { email: 'autre.artisan@orange.fr' })).toBe(false);
    expect(() => suppress(db, store, clock, 'domain', 'gmail.com', 'manual')).toThrow(SuppressionInputError);
  });

  it('suppresses a SIREN and survives the loss of the database', () => {
    const { db, store, clock } = makeEnv();
    expect(suppress(db, store, clock, 'siren', '000 000 001', 'legal-request')).toBe(true);
    expect(suppress(db, store, clock, 'siren', '000000001', 'legal-request')).toBe(false);
    const fresh = openDatabase(':memory:');
    expect(syncSuppressionFromDisk(fresh, store, clock)).toBe(1);
    expect(isSuppressed(fresh, { siren: '00000000100012' })).toBe(true);
    expect(suppressionCount(fresh)).toBe(1);
  });
});

describe('email policy', () => {
  it('normalises addresses and domains', () => {
    expect(normalizeEmail(' Contact+x@WWW.Exemple.example ')).toBe('contact@exemple.example');
    expect(normalizeEmail('pas-une-adresse')).toBeNull();
    expect(normalizeDomain('https://www.Exemple.example/page?x=1')).toBe('exemple.example');
    expect(normalizeDomain('192.168.0.1')).toBeNull();
  });

  it('classifies generic, nominative and unknown local parts', () => {
    expect(classifyEmail('contact@a.example')).toBe('generic');
    expect(classifyEmail('menuiserie.fictive@orange.fr')).toBe('generic');
    expect(classifyEmail('jean.dupont@a.example')).toBe('nominative');
    expect(classifyEmail('j.dubois@a.example')).toBe('nominative');
    expect(classifyEmail('jdupont@a.example')).toBe('unknown');
  });

  it('puts generic addresses first and refuses roles, placeholders and third-party domains', () => {
    const site = 'atelier-fictif.example';
    const ranked = rankEmails([
      { email: 'jean.dupont@atelier-fictif.example', siteDomain: site },
      { email: 'noreply@atelier-fictif.example', siteDomain: site },
      { email: 'contact@agence-web-fictive.example', siteDomain: site },
      { email: 'info@atelier-fictif.example', siteDomain: site },
      { email: 'user@example.com', siteDomain: site },
    ]);
    expect(ranked.map((r) => r.email)).toEqual(['info@atelier-fictif.example', 'jean.dupont@atelier-fictif.example']);
    expect(judgeEmail({ email: 'contact@agence-web-fictive.example', siteDomain: site })).toMatchObject({ ok: false, reason: 'third-party-domain' });
    expect(judgeEmail({ email: 'dpo@atelier-fictif.example', siteDomain: site })).toMatchObject({ ok: false, reason: 'role' });
  });
});
