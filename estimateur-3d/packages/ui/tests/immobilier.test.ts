import { buildShareHash, computeEstimate, createJourneyState, parseShareHash, toPublicEstimate } from '@e3d/core';
import { ADDRESS_SERVICE_LABEL } from '@e3d/legal';
import { describe, expect, it } from 'vitest';
import {
  addressSearchUrl,
  GEOCODING_ORIGIN,
  parseAddressSuggestions,
  searchAddresses,
  usesAddressSuggestions,
} from '../src/geocoding';
import { initialJourney, KNOWN_RESULT_BLOCKS, resultSections } from '../src/model';
import { ui } from '../src/strings';
import { demos, loadDemo } from './fixtures';

const { template, client } = loadDemo('demo-immobilier');
const answers = { cp: '69003', type: 'appartement', surface: 62, etage: 2, ascenseur: true, projet: 'moins-3-mois' };
const typedAddress = '12 Rue Fictive 69003 Lyon';

describe('immobilier : adresse et suggestions', () => {
  it('ne demande des suggestions qu’à partir de 3 caractères, sur le seul service déclaré', () => {
    expect(addressSearchUrl('')).toBeNull();
    expect(addressSearchUrl('  12 ')).toBeNull();
    expect(addressSearchUrl('x'.repeat(201))).toBeNull();
    const url = new URL(addressSearchUrl('  12   rue Fictive ') ?? '');
    expect(url.origin).toBe(GEOCODING_ORIGIN);
    expect(url.pathname).toBe('/geocodage/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: '12 rue Fictive', index: 'address', autocomplete: '1', limit: '5' });
  });

  it('ne garde de la réponse que des textes bornés, sans doublon', () => {
    const feature = (properties: Record<string, unknown>) => ({ type: 'Feature', properties });
    const body = {
      type: 'FeatureCollection',
      features: [
        feature({ label: typedAddress, postcode: '69003', city: 'Lyon' }),
        feature({ label: typedAddress, postcode: '69003' }),
        feature({ label: '3 Allée Fictive 69130 Écully', postcode: '6913', city: 42 }),
        feature({ label: 'Ligne\nbrisée', postcode: '69003' }),
        feature({ label: 12 }),
        feature({ label: 'x'.repeat(201) }),
        null,
        'texte',
      ],
    };
    expect(parseAddressSuggestions(body)).toEqual([
      { label: typedAddress, postcode: '69003', city: 'Lyon' },
      { label: '3 Allée Fictive 69130 Écully', postcode: null, city: null },
    ]);
    for (const junk of [null, 'texte', 12, {}, { features: 'non' }]) expect(parseAddressSuggestions(junk)).toEqual([]);
    const many = { features: Array.from({ length: 12 }, (_, index) => feature({ label: `${index + 1} Rue Fictive 69003 Lyon`, postcode: '69003' })) };
    expect(parseAddressSuggestions(many)).toHaveLength(5);
  });

  it('interroge le service sans cookie ni référent, et se tait en cas d’échec', async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const ok: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify({ features: [{ properties: { label: typedAddress, postcode: '69003', city: 'Lyon' } }] }), { status: 200 });
    };
    expect(await searchAddresses('12 rue Fictive', { fetch: ok })).toEqual([{ label: typedAddress, postcode: '69003', city: 'Lyon' }]);
    expect(calls[0]?.init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(await searchAddresses('12', { fetch: ok })).toEqual([]);
    expect(calls).toHaveLength(1);
    const failing: typeof fetch = async () => new Response('erreur', { status: 503 });
    const throwing: typeof fetch = async () => {
      throw new TypeError('réseau');
    };
    const invalid: typeof fetch = async () => new Response('pas du json', { status: 200 });
    for (const doFetch of [failing, throwing, invalid]) expect(await searchAddresses('12 rue Fictive', { fetch: doFetch })).toEqual([]);
  });

  it('seul le template qui pose une adresse déclenche le service', () => {
    expect(usesAddressSuggestions(template)).toBe(true);
    for (const demo of demos) expect(usesAddressSuggestions(demo.template), demo.id).toBe(false);
  });

  it('le champ nomme le service dans les mêmes termes que l’information sur les données', () => {
    expect(ui.fields.addressService).toContain(ADDRESS_SERVICE_LABEL);
  });

  it("l'adresse ne va jamais dans le lien de partage", () => {
    const input = { ...createJourneyState(template, client).input, ...answers, adresse: typedAddress };
    const hash = buildShareHash(template, input, client);
    expect(hash).not.toContain('Fictive');
    const decoded = parseShareHash(template, hash, client);
    expect(decoded.ok && decoded.input).not.toHaveProperty('adresse');
    expect(decoded.ok && decoded.input).toMatchObject({ cp: '69003', type: 'appartement', surface: 62 });
    // Un lien complet mène au résultat, sans adresse.
    const start = initialJourney(template, client, hash);
    expect(start.shared).toBe(true);
    expect(start.journey.stepId).toBe('coordonnees');
    expect(start.journey.input).not.toHaveProperty('adresse');
  });
});

describe('immobilier : blocs de résultat', () => {
  const estimateOf = (input: Record<string, unknown>) =>
    toPublicEstimate(computeEstimate(template, client, { ...createJourneyState(template, client).input, ...input }));

  it('connaît chaque bloc du template', () => {
    for (const block of template.outputs) expect(KNOWN_RESULT_BLOCKS).toContain(block);
  });

  it('valeur : fourchette, ventes du secteur, calcul pas à pas, visite', () => {
    const sections = resultSections(template, client, estimateOf(answers)).map((section) => section.kind);
    expect(sections).toEqual(['price-range', 'valuation-market', 'valuation-adjustments', 'valuation-visit']);
  });

  it('trop peu de ventes : pas de calcul, la visite et la raison restent', () => {
    const sections = resultSections(template, client, estimateOf({ ...answers, cp: '69001', type: 'maison', terrain: 200 }));
    expect(sections.map((section) => section.kind)).toEqual(['price-range', 'notices', 'valuation-visit']);
    const notices = sections.find((section) => section.kind === 'notices');
    expect(notices?.kind === 'notices' && notices.notices.map((notice) => notice.code)).toEqual(['visit-needed']);
  });

  it('hors secteur : aucune statistique, la visite reste', () => {
    const sections = resultSections(template, client, estimateOf({ ...answers, cp: '75011' })).map((section) => section.kind);
    expect(sections).toEqual(['price-range', 'notices', 'valuation-visit']);
  });

  it('prix masqué par l’agence : aucun montant, ni statistique, ni pourcentage', () => {
    const hidden = { ...client, flags: { ...client.flags, hidePrice: true } };
    const sections = resultSections(template, hidden, estimateOf({ ...answers, etat: 'a-renover' })).map((section) => section.kind);
    expect(sections).toEqual(['valuation-visit']);
  });
});
