import { describe, expect, it } from 'vitest';
import { LIMITS, validateLead, validateSubmission } from '../src/index';
import { makeLead, makeSubmission, PERSON } from './fixtures';

function failure(value: unknown): string {
  const result = validateLead(value);
  return result.ok ? 'ok' : `${result.path}:${result.rule}`;
}

describe('validateLead', () => {
  it('accepts the reference lead and returns it unchanged', () => {
    const lead = makeLead();
    const result = validateLead(lead);
    expect(result.ok && result.value).toEqual(lead);
  });

  it('accepts a lead without price (hidePrice) and without optional fields', () => {
    const lead = makeLead({
      estimate: null,
      identity: { firstName: 'Camille' },
      contact: { phone: PERSON.phone },
      source: { embed: true },
    });
    lead.project = { inputs: {}, summary: [] };
    expect(validateLead(lead).ok).toBe(true);
  });

  it('names the failing field and rule, never the value', () => {
    expect(failure(makeLead({ contact: {} }))).toBe('lead.contact:contact-required');
    expect(failure({ ...makeLead(), consents: {} })).toBe('lead.consents.recontact:object');
    expect(failure({ ...makeLead(), extra: 1 })).toBe('lead:unknown-field');
    expect(failure(makeLead({ contact: { email: 'x'.repeat(250) + '@prospect.example' } }))).toBe('lead.contact.email:too-long');
    expect(failure(makeLead({ contact: { phone: '12' } }))).toBe('lead.contact.phone:format');
    expect(failure(makeLead({ contact: { phone: 'appelez-moi' } }))).toBe('lead.contact.phone:format');
    expect(failure(makeLead({ createdAt: 'hier' }))).toBe('lead.createdAt:format');
    expect(failure(makeLead({ identity: { firstName: '   ' } }))).toBe('lead.identity.firstName:too-short');
    expect(failure(makeLead({ identity: { firstName: 'Ca\nmille' } }))).toBe('lead.identity.firstName:control-char');
    expect(failure({ ...makeLead(), estimate: { ...makeLead().estimate, lowTTC: Number.NaN } })).toBe('lead.estimate.lowTTC:number');
    expect(failure({ ...makeLead(), estimate: { ...makeLead().estimate, currency: 'USD' } })).toBe('lead.estimate.currency:enum');
    expect(failure({ ...makeLead(), score: { value: 50, priority: 'urgent', reasons: [] } })).toBe('lead.score.priority:enum');
    expect(failure(null)).toBe('lead:object');
    expect(failure([])).toBe('lead:object');
  });

  it('bounds lists and free-form inputs', () => {
    const summary = Array.from({ length: LIMITS.summaryItems + 1 }, (_, index) => ({ label: `Champ ${index}`, value: 'x' }));
    expect(failure({ ...makeLead(), project: { ...makeLead().project, summary } })).toBe('lead.project.summary:too-many');
    const inputs = { blob: 'x'.repeat(LIMITS.inputsJson) };
    expect(failure({ ...makeLead(), project: { ...makeLead().project, inputs } })).toBe('lead.project.inputs:too-long');
    const utm = { 'clé avec <balise>': 'x' };
    expect(failure({ ...makeLead(), source: { embed: false, utm } })).toBe('lead.source.utm:format');
  });

  it('drops unknown nested fields instead of delivering them', () => {
    const lead = makeLead();
    const result = validateLead({ ...lead, contact: { ...lead.contact, bcc: 'pirate@site-pirate.example' } });
    expect(result.ok && result.value.contact).toEqual(lead.contact);
  });

  it('trims single-line fields and treats blank optional fields as absent', () => {
    const result = validateLead(makeLead({ identity: { firstName: '  Camille ', lastName: '   ' }, contact: { email: ` ${PERSON.email} `, phone: '' } }));
    expect(result.ok && result.value.identity).toEqual({ firstName: 'Camille' });
    expect(result.ok && result.value.contact).toEqual({ email: PERSON.email });
  });
});

describe('validateSubmission', () => {
  it('accepts the reference submission', () => {
    expect(validateSubmission(makeSubmission()).ok).toBe(true);
  });

  it('rejects unknown first-level fields and a wrong envelope', () => {
    expect(validateSubmission({ ...makeSubmission(), to: 'x@y.example' })).toEqual({ ok: false, path: 'body', rule: 'unknown-field' });
    expect(validateSubmission({ ...makeSubmission(), hp: 'bot' })).toEqual({ ok: false, path: 'hp', rule: 'too-long' });
    expect(validateSubmission({ ...makeSubmission(), elapsedMs: '5000' })).toEqual({ ok: false, path: 'elapsedMs', rule: 'number' });
    expect(validateSubmission('texte')).toEqual({ ok: false, path: 'body', rule: 'object' });
  });
});
