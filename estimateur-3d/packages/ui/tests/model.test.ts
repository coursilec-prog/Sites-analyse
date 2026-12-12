import { buildShareHash, computeEstimate, createJourneyState, isHouseholdOnlyField, toPublicEstimate, visibleSteps } from '@e3d/core';
import type { PublicEstimate } from '@e3d/core';
import { describe, expect, it } from 'vitest';
import { contactFieldOf, contactTexts, firstInvalidStepIndex, formatDetailEuro, initialJourney, isContactStep, KNOWN_RESULT_BLOCKS, resultSections } from '../src/model';
import { completeAnswers, demos } from './fixtures';

describe('journey start', () => {
  for (const { id, template, client } of demos) {
    describe(id, () => {
      const defaults = createJourneyState(template, client);

      it('starts on the first step with the defaults when there is no link', () => {
        for (const hash of [undefined, '', '#', '#autre', '#e=']) {
          const start = initialJourney(template, client, hash);
          expect(start.shared, String(hash)).toBe(false);
          expect(start.journey).toEqual(defaults);
        }
      });

      // A link never carries the household answers of the energy aids (energy.test.ts).
      const householdAnswers = Object.values(template.fields).some((field) => field.required && isHouseholdOnlyField(field));
      it.skipIf(householdAnswers)('restores a complete shared configuration on the result step', () => {
        const input = { ...defaults.input, ...completeAnswers(template) };
        const start = initialJourney(template, client, buildShareHash(template, input, client));
        expect(start.shared).toBe(true);
        const steps = visibleSteps(template, start.journey.input);
        const landing = steps.find((step) => step.id === start.journey.stepId);
        expect(isContactStep(template, landing)).toBe(true);
        expect(start.journey.input).toMatchObject(completeAnswers(template));
        expect(start.journey.completedSteps).toEqual(steps.slice(0, -1).map((step) => step.id));
      });

      it('restores an incomplete shared configuration on the first step, answers filled in', () => {
        const start = initialJourney(template, client, buildShareHash(template, defaults.input, client));
        expect(start.shared).toBe(true);
        expect(start.journey.stepId).toBe(visibleSteps(template, start.journey.input)[0]?.id);
        expect(firstInvalidStepIndex(template, client, start.journey.input, 99)).toBeGreaterThanOrEqual(0);
      });

      it('ignores a tampered link as a whole', () => {
        const good = buildShareHash(template, { ...defaults.input, ...completeAnswers(template) }, client);
        const tampered = [
          `${good.slice(0, -4)}AAAA`,
          `${good}x`,
          good.replace('#e=', '#e=..%2F'),
          `#e=${Buffer.from(JSON.stringify({ v: 1, i: { cp: '<script>alert(1)</script>' } })).toString('base64url')}`,
          `#e=${Buffer.from(JSON.stringify({ v: 1, i: { __proto__: { polluted: true }, contact: { email: 'a@b.example' } } })).toString('base64url')}`,
          `#e=${'A'.repeat(5000)}`,
          '#e=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E',
        ];
        for (const hash of tampered) {
          const start = initialJourney(template, client, hash);
          const serialized = JSON.stringify(start.journey);
          expect(serialized, hash.slice(0, 40)).not.toContain('<');
          expect(serialized).not.toContain('polluted');
          expect(serialized).not.toContain('a@b.example');
          if (!start.shared) expect(start.journey).toEqual(defaults);
        }
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      });

      it('finds the contact field on the last step only', () => {
        const steps = visibleSteps(template, defaults.input);
        expect(steps.filter((step) => isContactStep(template, step)).map((step) => step.id)).toEqual([steps[steps.length - 1]?.id]);
        expect(contactFieldOf(template, steps[0])).toBeNull();
      });
    });
  }
});

describe('result sections', () => {
  for (const { id, template, client } of demos) {
    const estimate = toPublicEstimate(computeEstimate(template, client, { ...createJourneyState(template, client).input, ...completeAnswers(template) }));

    it(`${id}: follows the order of the template and knows every block`, () => {
      for (const block of template.outputs) expect(KNOWN_RESULT_BLOCKS).toContain(block);
      const kinds = resultSections(template, client, estimate).map((section) => section.kind);
      expect(kinds[0]).toBe('price-range');
      const order = template.outputs.map((block) => (block === 'taxe-amenagement' ? 'separate' : block)).filter((kind) => kinds.includes(kind as never));
      expect(kinds.filter((kind, index) => kinds.indexOf(kind) === index).slice(0, order.length)).toEqual(order);
    });

    it(`${id}: drops no notice and no separate item, whatever the template lists`, () => {
      const bare = resultSections({ outputs: ['price-range'] }, client, estimate);
      const shown = bare.flatMap((section) => ('notices' in section ? section.notices : 'vatNotices' in section ? section.vatNotices : []));
      const expected = estimate.notices.filter((notice) => notice.code !== 'estimation-indicative');
      expect(shown.map((notice) => notice.code).sort()).toEqual(expected.map((notice) => notice.code).sort());
      const separate = bare.flatMap((section) => (section.kind === 'separate' ? section.items : []));
      expect(separate).toEqual(estimate.separate);
    });

    it(`${id}: shows no amount at all when the client hides its prices`, () => {
      const hidden = { ...client, flags: { ...client.flags, hidePrice: true } };
      const sections = resultSections(template, hidden, estimate);
      const kinds = sections.map((section) => section.kind);
      expect(kinds).not.toContain('price-range');
      expect(kinds).not.toContain('breakdown');
      expect(kinds).not.toContain('offers');
      expect(kinds).not.toContain('separate');
      expect(JSON.stringify(sections)).not.toMatch(/TVA retenue/);
      if (estimate.notices.some((notice) => notice.kind === 'urbanism')) expect(kinds).toContain('urbanism');
    });
  }

  it('shows no line detail for a project priced on quote only', () => {
    const { template, client } = demos[0]!;
    const estimate = toPublicEstimate(computeEstimate(template, client, createJourneyState(template, client).input));
    const quoteOnly: PublicEstimate = { ...estimate, status: 'quote-only' };
    const kinds = resultSections(template, client, quoteOnly).map((section) => section.kind);
    expect(kinds).toContain('price-range');
    expect(kinds).not.toContain('breakdown');
  });

  it('offers a booking link only when the client has one', () => {
    const { template, client } = demos[0]!;
    const estimate = toPublicEstimate(computeEstimate(template, client, createJourneyState(template, client).input));
    expect(resultSections(template, client, estimate).map((section) => section.kind)).not.toContain('booking');
    const withBooking = { ...client, booking: { url: 'https://rendez-vous.example/demo', provider: 'autre' as const } };
    expect(resultSections(template, withBooking, estimate)).toContainEqual({ kind: 'booking', url: 'https://rendez-vous.example/demo' });
  });

  it('ignores an unknown or repeated block', () => {
    const { client, template } = demos[0]!;
    const estimate = toPublicEstimate(computeEstimate(template, client, createJourneyState(template, client).input));
    const kinds = resultSections({ outputs: ['price-range', 'price-range', 'inconnu' as never, 'breakdown'] }, client, estimate).map((section) => section.kind);
    expect(kinds.filter((kind) => kind === 'price-range')).toHaveLength(1);
  });
});

describe('texts around the contact form', () => {
  it('promise an email only when the confirmation to the prospect is on', () => {
    for (const { id, client } of demos) {
      const off = contactTexts({ ...client, leads: { ...client.leads, confirmationToProspect: false } });
      expect(off.toContact, id).toBe('Être recontacté');
      expect(off.gatedText, id).not.toMatch(/recevoir|e-?mail/i);
      const on = contactTexts({ ...client, leads: { ...client.leads, confirmationToProspect: true } });
      expect(on.toContact, id).toBe('Recevoir cette estimation');
      expect(on.gatedText, id).toContain('la recevoir');
      // The demonstrations send no confirmation.
      expect(contactTexts(client), id).toEqual(off);
    }
  });
});

describe('amounts of the detail', () => {
  const shown = (amount: number): string => formatDetailEuro(amount).replace(/\s/gu, ' ');

  it('are shown to the euro, like the range: no cents, no « -0 € »', () => {
    expect(shown(22968.91)).toBe('22 969 €');
    expect(shown(1234.5)).toBe('1 235 €');
    expect(shown(1.005)).toBe('1 €');
    expect(shown(0.5)).toBe('1 €');
    expect(shown(-0.4)).toBe('0 €');
    expect(shown(0)).toBe('0 €');
  });

  it('leave the computed amounts as they are: the engine keeps its cents', () => {
    for (const { template, client } of demos) {
      const estimate = toPublicEstimate(computeEstimate(template, client, createJourneyState(template, client).input));
      for (const line of estimate.lines) {
        expect(Math.round(line.totalTTC * 100) / 100, line.id).toBe(line.totalTTC);
        expect(formatDetailEuro(line.totalTTC)).not.toMatch(/,/);
      }
    }
    const cents = demos.flatMap(({ template, client }) => toPublicEstimate(computeEstimate(template, client, createJourneyState(template, client).input)).lines);
    expect(cents.some((line) => !Number.isInteger(line.totalTTC))).toBe(true);
  });
});
