import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AGENTS_ROOT } from '../src/paths';
import { ProvenanceError, assertProvenance, dropcontactAllowed } from '../src/guards/provenance';
import type { CompanyFacts } from '../src/guards/provenance';
import { CONTACT_RETENTION_YEARS, companiesPastRetention, purgePastRetention, retentionDeadline } from '../src/guards/retention';
import { ForbiddenSourceError, assertAllowedSource, assertImportSource, forbiddenSourceReason } from '../src/guards/sources-policy';
import { suppress, suppressionCount } from '../src/guards/suppression';
import { makeEnv } from './helpers';

describe('forbidden sources', () => {
  it.each([
    'https://www.pagesjaunes.fr/pros/12345',
    'pagesblanches.fr',
    'https://www.societe.com/societe/x.html',
    'https://fr.linkedin.com/company/atelier-fictif',
    'lnkd.in/abc',
    'https://www.facebook.com/atelierfictif',
    'https://www.google.com/maps/place/x',
    'https://maps.app.goo.gl/abc',
    'https://www.annuaire-artisans-fictif.example/fiche/1',
    'https://annuaire-entreprises.data.gouv.fr/entreprise/000000001',
  ])('refuses %s', (url) => {
    expect(forbiddenSourceReason(url)).not.toBeNull();
    expect(() => assertAllowedSource(url, 'test')).toThrow(ForbiddenSourceError);
  });

  it.each(['https://data.ademe.fr/data-fair/api/v1/datasets/x/lines', 'recherche-entreprises.api.gouv.fr', 'https://www.atelier-fictif.example/contact', 'https://www.google.com/search'])(
    'allows %s',
    (url) => expect(forbiddenSourceReason(url)).toBeNull(),
  );

  it('requires a declared, allowed source for an imported list', () => {
    expect(() => assertImportSource('Salon professionnel fictif 2026')).not.toThrow();
    expect(() => assertImportSource('')).toThrow(/déclarée/);
    expect(() => assertImportSource('export Pages Jaunes')).toThrow(/interdite/);
    expect(() => assertImportSource('liste LinkedIn Sales Navigator')).toThrow(/interdite/);
  });
});

describe('provenance: no rebuilt address', () => {
  const company: CompanyFacts = { domain: 'atelier-fictif.example', soleTrader: false, headcountBand: '12' };

  it('accepts an address read on the company site, refuses one read elsewhere', () => {
    expect(() => assertProvenance('contact@atelier-fictif.example', { origin: 'site', evidence: 'mailto', url: 'https://www.atelier-fictif.example/contact' }, company)).not.toThrow();
    expect(() => assertProvenance('contact@atelier-fictif.example', { origin: 'site', evidence: 'mailto', url: 'https://autre-site.example/' }, company)).toThrow(ProvenanceError);
    expect(() => assertProvenance('contact@agence-web.example', { origin: 'site', evidence: 'text', url: 'https://atelier-fictif.example/' }, company)).toThrow(/third-party-domain/);
  });

  it('refuses any origin that is not a publication or a gated provider', () => {
    const guessed = { origin: 'pattern', evidence: 'guess' } as unknown as Parameters<typeof assertProvenance>[1];
    expect(() => assertProvenance('jean.dupont@atelier-fictif.example', guessed, company)).toThrow(/reconstituée/);
  });

  it('refuses Dropcontact for sole traders, micro-businesses and unknown sizes', () => {
    expect(dropcontactAllowed(company)).toEqual({ allowed: true });
    expect(dropcontactAllowed({ ...company, soleTrader: true })).toMatchObject({ allowed: false });
    expect(dropcontactAllowed({ ...company, headcountBand: '03' })).toMatchObject({ allowed: false, reason: 'moins de 10 salariés' });
    expect(dropcontactAllowed({ ...company, headcountBand: null })).toMatchObject({ allowed: false });
    expect(dropcontactAllowed({ ...company, soleTrader: null })).toMatchObject({ allowed: false });
    expect(() => assertProvenance('jean.dupont@atelier-fictif.example', { origin: 'dropcontact', evidence: 'provider' }, { ...company, headcountBand: 'NN' })).toThrow(/Dropcontact refusé/);
  });

  it('has no code that assembles an address from parts', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (full.endsWith('.ts')) files.push(full);
      }
    };
    walk(join(AGENTS_ROOT, 'src'));
    const assembling = [/['"`]@['"`]\s*\+/, /\+\s*['"`]@/, /\$\{[^}]+\}\s*[._-]?\s*\$\{[^}]+\}@/, /\.join\(\s*['"`]@['"`]\s*\)/];
    const offenders = files.filter((file) => {
      const text = readFileSync(file, 'utf8');
      return assembling.some((pattern) => pattern.test(text));
    });
    expect(offenders).toEqual([]);
  });
});

describe('retention: 3 years after the last contact', () => {
  it('computes the deadline from the latest of collection and last contact', () => {
    expect(CONTACT_RETENTION_YEARS).toBe(3);
    expect(retentionDeadline({ sourced_at: '2023-01-10T00:00:00Z', last_contact_at: null }).toISOString()).toBe('2026-01-10T00:00:00.000Z');
    expect(retentionDeadline({ sourced_at: '2023-01-10T00:00:00Z', last_contact_at: '2025-06-01T00:00:00Z' }).toISOString()).toBe('2028-06-01T00:00:00.000Z');
  });

  it('purges expired prospects with their contacts, keeps clients and the suppression list', () => {
    const { db, store, clock } = makeEnv('2026-12-10T00:00:00Z');
    const insert = (name: string, sourced: string, last: string | null, status = 'sourced'): number =>
      db.run(`INSERT INTO companies (name, trade, source, status, sourced_at, last_seen_at, last_contact_at) VALUES (?, 'pergola', 'ademe-rge', ?, ?, ?, ?)`, [name, status, sourced, sourced, last]).lastInsertRowid;
    const old = insert('Ancien Fictif', '2022-01-01T00:00:00Z', '2023-11-01T00:00:00Z');
    const recent = insert('Récent Fictif', '2022-01-01T00:00:00Z', '2024-02-01T00:00:00Z');
    const client = insert('Client Fictif', '2020-01-01T00:00:00Z', null, 'client');
    db.run(`INSERT INTO contacts (company_id, email, kind, origin, origin_label, evidence, found_at) VALUES (?, 'contact@ancien-fictif.example', 'generic', 'site', 'de votre site internet', 'mailto', '2022-01-01')`, [old]);
    suppress(db, store, clock, 'email', 'contact@ancien-fictif.example', 'opt-out');
    expect(companiesPastRetention(db, clock.now())).toEqual([old]);
    expect(purgePastRetention(db, clock.now())).toBe(1);
    const left = db.all<{ id: number }>('SELECT id FROM companies ORDER BY id').map((row) => row.id);
    expect(left).toEqual([recent, client]);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM contacts')?.n).toBe(0);
    expect(suppressionCount(db)).toBe(1);
  });
});
