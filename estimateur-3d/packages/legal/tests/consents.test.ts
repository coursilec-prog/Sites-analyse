import { describe, expect, it } from 'vitest';
import {
  LegalConfigError,
  NBSP,
  assertNoForbiddenWording,
  canDisplayResult,
  canSubmitLead,
  consentRequests,
  consentVersion,
  initialConsentState,
  makeConsentProof,
  makeConsentProofs,
  phoneConsentMode,
  typographyIssues,
  verifyConsentProof,
} from '../src/index';
import { makeClient, makeTemplate } from './fixtures';

const standard = makeTemplate('exterieur', ['estimation-indicative', 'opt-in-telephone']);
const banned = makeTemplate('energie', ['estimation-indicative', 'demarchage-interdit', 'opt-in-telephone']);
const allBoxes = makeClient({ flags: { phoneOptIn: true, newsletterOptIn: true } });
const now = new Date('2026-12-10T09:30:00.000Z');

describe('consent boxes', () => {
  it('offers only the recontact box by default', () => {
    const requests = consentRequests(standard, makeClient());
    expect(requests.map((request) => request.kind)).toEqual(['recontact']);
    expect(requests[0]).toMatchObject({ requiredToSubmit: true, defaultChecked: false });
    expect(requests[0]?.text).toBe('Je souhaite être recontacté(e) par Atelier Test au sujet de cette estimation.');
  });

  it('keeps the boxes separate, optional and never pre-ticked', () => {
    const requests = consentRequests(standard, allBoxes);
    expect(requests.map((request) => request.kind)).toEqual(['recontact', 'phone', 'newsletter']);
    expect(new Set(requests.map((request) => request.text)).size).toBe(3);
    expect(requests.every((request) => request.defaultChecked === false)).toBe(true);
    expect(requests.filter((request) => request.requiredToSubmit).map((request) => request.kind)).toEqual(['recontact']);
    expect(Object.values(initialConsentState())).toEqual([false, false, false]);
  });

  it('never mentions a partner or a third party, and stays clean', () => {
    for (const template of [standard, banned]) {
      for (const request of consentRequests(template, allBoxes)) {
        expect(request.text).not.toMatch(/partenaire|tiers|sociétés? du groupe/i);
        expect(typographyIssues(request.text), request.kind).toEqual([]);
        expect(() => assertNoForbiddenWording(request.text)).not.toThrow();
      }
    }
  });

  it('writes the phone opt-in with the company, the purpose and the one-year limit', () => {
    const phone = consentRequests(standard, allBoxes).find((request) => request.kind === 'phone');
    expect(phone?.phoneMode).toBe('opt-in');
    expect(phone?.text).toBe(
      "J'accepte d'être appelé(e) par Atelier Test (Atelier Test SARL) au sujet de mon projet de pergola, " +
        'pendant un an au plus à compter de ce jour. ' +
        'Je peux retirer mon accord à tout moment et obtenir la preuve de mon consentement sur simple demande.',
    );
  });

  it('turns the phone box into an explicit callback request where phone canvassing is banned', () => {
    expect(phoneConsentMode(banned)).toBe('callback-request');
    const phone = consentRequests(banned, makeClient({ trade: 'pac', flags: { phoneOptIn: true } }))[1];
    expect(phone).toMatchObject({ kind: 'phone', phoneMode: 'callback-request', defaultChecked: false, requiredToSubmit: false });
    expect(phone?.text).toBe('Je demande à être rappelé(e) par Atelier Test (Atelier Test SARL) au sujet de ce projet.');
  });
});

describe('consent proof', () => {
  it('records the exact text, a stable version and an ISO timestamp', () => {
    const proof = makeConsentProof('recontact', true, makeClient(), now);
    expect(proof).toEqual({
      granted: true,
      text: 'Je souhaite être recontacté(e) par Atelier Test au sujet de cette estimation.',
      version: consentVersion('recontact', proof.text),
      at: '2026-12-10T09:30:00.000Z',
    });
    expect(proof.version).toMatch(/^recontact-[0-9a-f]{8}$/);
    expect(makeConsentProof('recontact', true, makeClient(), '2027-01-05T10:00:00Z').version).toBe(proof.version);
    expect(makeConsentProof('recontact', true, makeClient({ brand: { name: 'Autre Atelier' } }), now).version).not.toBe(proof.version);
    expect(() => makeConsentProof('recontact', true, makeClient(), 'pas une date')).toThrow(LegalConfigError);
  });

  it('records a refusal and refuses a proof for a box that is not offered', () => {
    expect(makeConsentProof('newsletter', false, allBoxes, now)).toMatchObject({ granted: false, at: now.toISOString() });
    expect(() => makeConsentProof('newsletter', true, makeClient(), now)).toThrow(LegalConfigError);
    expect(() => makeConsentProof('phone', true, makeClient(), now, standard)).toThrow(LegalConfigError);
  });

  it('needs the trade template for the phone box, whose wording depends on it', () => {
    expect(() => makeConsentProof('phone', true, allBoxes, now)).toThrow(/template/);
    const optIn = makeConsentProof('phone', true, allBoxes, now, standard);
    const callback = makeConsentProof('phone', true, allBoxes, now, banned);
    expect(optIn.text).toContain('pendant un an au plus');
    expect(callback.text).toContain('Je demande à être rappelé(e)');
    expect(optIn.version).not.toBe(callback.version);
  });

  it('builds the proofs of a lead and checks them back', () => {
    const consents = makeConsentProofs({ recontact: true, phone: false }, allBoxes, standard, now);
    expect(consents.recontact.granted).toBe(true);
    expect(consents.phone?.granted).toBe(false);
    expect(consents.newsletter?.granted).toBe(false);
    expect(Object.keys(makeConsentProofs({ recontact: true }, makeClient(), standard, now))).toEqual(['recontact']);
    expect(verifyConsentProof('recontact', consents.recontact, allBoxes)).toBe(true);
    expect(verifyConsentProof('phone', consents.phone!, allBoxes, standard)).toBe(true);
    expect(verifyConsentProof('phone', consents.phone!, allBoxes, banned)).toBe(false);
    expect(verifyConsentProof('recontact', { ...consents.recontact, text: `${consents.recontact.text}${NBSP}!` }, allBoxes)).toBe(false);
  });
});

describe('result display', () => {
  it('never depends on the phone or newsletter consent', () => {
    const states = [undefined, {}, { phone: true }, { phone: false }, { newsletter: true }, { recontact: true, phone: true, newsletter: true }];
    for (const showPriceBeforeContact of [true, false]) {
      const client = makeClient({ flags: { showPriceBeforeContact, phoneOptIn: true, newsletterOptIn: true } });
      for (const leadSubmitted of [true, false]) {
        const results = states.map((consents) => canDisplayResult(client, { leadSubmitted, consents }));
        expect(new Set(results)).toEqual(new Set([showPriceBeforeContact || leadSubmitted]));
      }
    }
  });

  it('lets a request go with the recontact box alone', () => {
    expect(canSubmitLead({ recontact: true })).toBe(true);
    expect(canSubmitLead({ recontact: true, phone: false, newsletter: false })).toBe(true);
    expect(canSubmitLead({ phone: true, newsletter: true })).toBe(false);
    expect(canSubmitLead(initialConsentState())).toBe(false);
  });
});
