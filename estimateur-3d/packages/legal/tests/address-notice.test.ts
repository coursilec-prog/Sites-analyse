import { describe, expect, it } from 'vitest';
import { assertNoForbiddenWording, longNoticeText, requiredMentions, shortNotice, typographyIssues } from '../src/index';
import { makeClient, makeTemplate } from './fixtures';

describe('address suggestions in the privacy information', () => {
  it('the short notice under the form names the geocoding service only when the page uses it', () => {
    const client = makeClient();
    expect(shortNotice(client).text).not.toContain('géocodage');
    const text = shortNotice(client, { addressSuggestions: true }).text;
    expect(text).toContain("les caractères de l'adresse que vous tapez sont envoyés au service public de géocodage de l'IGN (Géoplateforme), sans aucune autre donnée.");
    expect(typographyIssues(text)).toEqual([]);
  });

  it('requiredMentions passes the information to the form mention', () => {
    const template = makeTemplate('immobilier', ['estimation-indicative', 'dvf', 'honoraires-immo']);
    const client = makeClient({ trade: 'immobilier', legal: { honorairesUrl: 'https://exemple.test/honoraires' } });
    const form = (addressSuggestions?: boolean) =>
      requiredMentions(template, client, { dvfUpdatedAt: '2026-05-18', ...(addressSuggestions === undefined ? {} : { addressSuggestions }) }).find(
        (mention) => mention.id === 'rgpd-notice',
      )?.text ?? '';
    expect(form()).not.toContain('géocodage');
    expect(form(false)).not.toContain('géocodage');
    expect(form(true)).toContain('géocodage');
  });

  it('the long notice lists the address and the service among the recipients', () => {
    const client = makeClient();
    expect(longNoticeText(client)).not.toContain('géocodage');
    const text = longNoticeText(client, { addressSuggestions: true });
    expect(text).toContain("L'adresse du bien ou du chantier, si vous l'indiquez.");
    expect(text).toContain("directement par votre navigateur au service public de géocodage de l'IGN (Géoplateforme)");
    expect(text).toContain("l'adresse n'apparaît ni dans le lien de la page ni dans le lien de partage.");
    expect(typographyIssues(text)).toEqual([]);
    expect(() => assertNoForbiddenWording(text)).not.toThrow();
  });
});
