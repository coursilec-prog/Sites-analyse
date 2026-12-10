import { describe, expect, it } from 'vitest';
import { LegalConfigError, NBSP, assertNoForbiddenWording, longNotice, longNoticeText, shortNotice, typographyIssues } from '../src/index';
import { makeClient } from './fixtures';

describe('short notice', () => {
  it('names the controller, the purposes, the legal basis, the retention, the recipients, the rights and the contact', () => {
    const notice = shortNotice(makeClient({ legal: { retentionMonths: 24 } }));
    expect(notice.text).toBe(
      'Atelier Test SARL est responsable du traitement des informations saisies dans ce formulaire. ' +
        "Elles servent à répondre à votre demande d'estimation et à vous recontacter à ce sujet, sur la base de votre consentement. " +
        'Elles sont conservées 24 mois au plus, sont destinées à Atelier Test et à ses prestataires techniques, et ne sont jamais revendues. ' +
        'Vous pouvez retirer votre consentement et exercer vos droits (accès, rectification, effacement, opposition) en écrivant à contact@exemple.test.',
    );
    expect(notice).toMatchObject({ linkLabel: 'Politique de confidentialité', href: 'https://exemple.test/confidentialite' });
  });

  it('refuses an unusable configuration', () => {
    expect(() => shortNotice(makeClient({ legal: { retentionMonths: 0 } }))).toThrow(LegalConfigError);
    expect(() => shortNotice(makeClient({ legal: { retentionMonths: 1.5 } }))).toThrow(LegalConfigError);
    expect(() => shortNotice(makeClient({ contact: { email: ' ' } }))).toThrow(LegalConfigError);
  });
});

describe('long notice', () => {
  it('covers every section, in order', () => {
    expect(longNotice(makeClient()).map((section) => section.id)).toEqual([
      'controller', 'data', 'purposes', 'legal-basis', 'retention', 'recipients', 'transfers', 'rights', 'contact', 'trackers',
    ]);
  });

  it('follows the client configuration', () => {
    const base = longNoticeText(makeClient());
    expect(base).toContain('Atelier Test SARL, SIRET SIRET-DE-TEST.');
    expect(base).toContain('Brevo (acheminement des emails)');
    expect(base).toContain('12 mois au plus');
    expect(base).toContain("Aucun outil de mesure d'audience n'est installé.");
    expect(base).not.toMatch(/Google|appeler|actualités|récapitulatif/);
    expect(longNoticeText(makeClient({ leads: { confirmationToProspect: true } }))).toContain(
      'vous envoyer par email un récapitulatif de votre estimation, si vous avez indiqué une adresse email',
    );

    const full = longNoticeText(
      makeClient({
        contact: { address: 'ADRESSE-DE-TEST' },
        flags: { phoneOptIn: true, newsletterOptIn: true },
        leads: { channel: 'cf-email', sheet: { url: 'https://exemple.test/sheet' }, webhook: { url: 'https://exemple.test/hook' } },
        analytics: 'cf-web-analytics',
      }),
    );
    expect(full).toContain(`Cloudflare (hébergement de l'outil, protection du formulaire, mesure d'audience, acheminement des emails)`);
    expect(full).toContain('Google (feuille de calcul où les demandes sont copiées)');
    expect(full).toContain("l'outil de suivi des demandes utilisé par Atelier Test");
    expect(full).toContain('vous appeler au sujet de votre projet');
    expect(full).toContain('démarchage téléphonique');
    expect(full).toContain(`exercer vos droits${NBSP}: contact@exemple.test, ou par courrier à Atelier Test SARL, ADRESSE-DE-TEST.`);
    expect(full).not.toContain('Brevo');
  });

  it('stays clean: typography, no forbidden wording, no promise of compliance', () => {
    for (const client of [makeClient(), makeClient({ flags: { phoneOptIn: true, newsletterOptIn: true }, analytics: 'cf-web-analytics' })]) {
      const text = `${shortNotice(client).text}\n${longNoticeText(client)}`;
      expect(typographyIssues(text)).toEqual([]);
      expect(() => assertNoForbiddenWording(text)).not.toThrow();
      expect(text).not.toMatch(/conform|certifi/i);
    }
  });
});
