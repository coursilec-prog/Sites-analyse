import type { ClientConfig } from '@e3d/core';
import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy, buildHeadersFile, buildPagesVariables } from '../src/index';

const domain = {
  host: 'estimation.artisan-fictif.example',
  embedOrigins: ['https://www.artisan-fictif.example', 'https://*.filesusr.com'],
};

describe('buildHeadersFile', () => {
  it('produces the _headers file of the Pages project', () => {
    expect(buildHeadersFile({ domain })).toBe(
      [
        '/*',
        "  Content-Security-Policy: default-src 'self'; script-src 'self' https://challenges.cloudflare.com; " +
          "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; " +
          "frame-src https://challenges.cloudflare.com; worker-src 'self' blob:; base-uri 'self'; form-action 'self'; " +
          "object-src 'none'; frame-ancestors 'self' https://www.artisan-fictif.example https://*.filesusr.com",
        '  X-Content-Type-Options: nosniff',
        '  Referrer-Policy: strict-origin-when-cross-origin',
        '  Strict-Transport-Security: max-age=31536000',
        '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        '',
        '/assets/*',
        '  Cache-Control: public, max-age=31536000, immutable',
        '',
        '/embed.js',
        '  Cache-Control: public, max-age=300',
        '',
      ].join('\n'),
    );
  });

  it('limits frame-ancestors to self when the estimator is not embedded anywhere', () => {
    expect(buildContentSecurityPolicy({ domain: { host: domain.host, embedOrigins: [] } })).toMatch(/frame-ancestors 'self'$/);
  });

  it('takes X-Robots-Tag, asset paths, analytics and extra CSP sources as parameters', () => {
    const file = buildHeadersFile(
      { domain, analytics: 'cf-web-analytics' },
      {
        robots: 'noindex, nofollow',
        hashedAssetPaths: ['/assets/*', '/models/*'],
        embedMaxAge: 600,
        extraCsp: { 'connect-src': ['https://api-adresse.data.gouv.fr'] },
      },
    );
    expect(file).toContain('\n  X-Robots-Tag: noindex, nofollow\n');
    expect(file).toContain('/models/*\n  Cache-Control: public, max-age=31536000, immutable');
    expect(file).toContain('/embed.js\n  Cache-Control: public, max-age=600');
    expect(file).toContain("connect-src 'self' https://cloudflareinsights.com https://api-adresse.data.gouv.fr;");
    expect(file).toContain("script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com;");
    expect(buildHeadersFile({ domain }, { robots: false })).not.toContain('X-Robots-Tag');
  });

  it('normalizes embed origins and refuses anything that could inject a header or widen the policy', () => {
    const ok = buildContentSecurityPolicy({ domain: { host: domain.host, embedOrigins: ['https://WWW.Artisan-Fictif.example/'] } });
    expect(ok).toMatch(/frame-ancestors 'self' https:\/\/www\.artisan-fictif\.example$/);

    for (const origin of ['*', 'https://*', 'https://a.example; script-src *', 'https://a.example\n/*', 'https://a.example/page', 'a.example', "'unsafe-inline'"]) {
      expect(() => buildHeadersFile({ domain: { host: domain.host, embedOrigins: [origin] } })).toThrow(/embed origin/);
    }
    expect(() => buildHeadersFile({ domain }, { robots: 'noindex\nSet-Cookie: a=b' })).toThrow(/X-Robots-Tag/);
    expect(() => buildHeadersFile({ domain }, { extraCsp: { 'connect-src': ['https://a.example; frame-ancestors *'] } })).toThrow(/CSP source/);
    expect(() => buildHeadersFile({ domain }, { hashedAssetPaths: ['/assets/*\n  X-Evil: 1'] })).toThrow(/asset path/);
  });

  it('writes the rules of a page served from a sub-folder, without the anti-robot host nor the loader', () => {
    const file = buildHeadersFile(
      { domain: { host: 'demos.exemple.example', embedOrigins: [] } },
      { robots: 'noindex, nofollow', antiRobot: false, basePath: '/d/abcdefghijkmnopqrstuvwxy/', embedScript: false },
    );
    expect(file).toBe(
      [
        '/d/abcdefghijkmnopqrstuvwxy/*',
        "  Content-Security-Policy: default-src 'self'; script-src 'self'; " +
          "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; " +
          "frame-src 'none'; worker-src 'self' blob:; base-uri 'self'; form-action 'self'; " +
          "object-src 'none'; frame-ancestors 'self'",
        '  X-Content-Type-Options: nosniff',
        '  Referrer-Policy: strict-origin-when-cross-origin',
        '  Strict-Transport-Security: max-age=31536000',
        '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        '  X-Robots-Tag: noindex, nofollow',
        '',
        '/d/abcdefghijkmnopqrstuvwxy/assets/*',
        '  Cache-Control: public, max-age=31536000, immutable',
        '',
      ].join('\n'),
    );
    expect(file).not.toContain('challenges.cloudflare.com');
    for (const basePath of ['d/abc/', '/d/abc', '/d/../', '/d/./', '/d/a b/', '/d/abc/\n/*']) {
      expect(() => buildHeadersFile({ domain }, { basePath }), basePath).toThrow(/base path/);
    }
  });

  it('stays far below the 100 rules allowed by Pages', () => {
    const rules = buildHeadersFile({ domain }).split('\n').filter((line) => line.startsWith('/'));
    expect(rules.length).toBeLessThanOrEqual(5);
  });
});

describe('buildPagesVariables', () => {
  const config = {
    brand: { name: 'Pergolas Fictives & Fils' },
    contact: { phone: '01 99 00 12 34', email: 'contact@artisan-fictif.example' },
    leads: {
      recipients: ['contact@artisan-fictif.example', 'devis@artisan-fictif.example'],
      channel: 'brevo',
      webhook: { url: 'https://hooks.crm-fictif.example/leads' },
      sheet: { url: 'https://script.google.com/macros/s/FAKE_DEPLOYMENT_ID/exec' },
      confirmationToProspect: true,
    },
    domain,
  } as unknown as ClientConfig;

  it('maps a client config to plain variables and names the secrets without valuing them', () => {
    expect(buildPagesVariables(config)).toEqual({
      vars: {
        LEAD_CHANNEL: 'brevo',
        LEAD_RECIPIENTS: 'contact@artisan-fictif.example,devis@artisan-fictif.example',
        COMPANY_NAME: 'Pergolas Fictives & Fils',
        COMPANY_PHONE: '01 99 00 12 34',
        ALLOWED_ORIGINS: 'https://estimation.artisan-fictif.example',
        CONFIRMATION_TO_PROSPECT: 'true',
        WEBHOOK_URL: 'https://hooks.crm-fictif.example/leads',
      },
      secrets: ['TURNSTILE_SECRET_KEY', 'IP_SALT', 'BREVO_API_KEY', 'WEBHOOK_SECRET', 'SHEET_URL'],
    });
  });

  it('adds LEAD_FROM, required by resolveConfig, when the sender is given', () => {
    const { vars } = buildPagesVariables(config, { leadFrom: ' Pergolas Fictives <estimation@artisan-fictif.example> ' });
    expect(vars.LEAD_FROM).toBe('Pergolas Fictives <estimation@artisan-fictif.example>');
    expect(buildPagesVariables(config).vars).not.toHaveProperty('LEAD_FROM');
  });
});
