/**
 * Energy trades in the interface: aid wording checked with the rules of `@e3d/legal` over many
 * situations, dated mention, household answers kept out of the share link, result blocks.
 */
import { buildShareHash, computeEstimate, createJourneyState, frEnergie, parseShareHash, RFR_BRACKETS, RFR_UNKNOWN, toPublicEstimate } from '@e3d/core';
import type { EnergyOutcome, Estimate, EstimatorInput } from '@e3d/core';
import { findForbiddenWording, requiredMentions } from '@e3d/legal';
import { describe, expect, it } from 'vitest';
import { chartHorizon, chartStep } from '../src/components/EnergyBlocks';
import { initialJourney, resultSections } from '../src/model';
import { COMPLETE_ANSWERS, loadDemo } from './fixtures';

const pac = loadDemo('demo-pac');
const TODAY = '2026-12-10';
const base: EstimatorInput = { ...createJourneyState(pac.template, pac.client).input, ...COMPLETE_ANSWERS, residencePrincipale: true };

function estimate(patch: EstimatorInput = {}): Estimate {
  return computeEstimate(pac.template, pac.client, { ...base, ...patch }, { today: TODAY });
}

/** Every text of the energy blocks as the visitor reads it, the chart included. */
function visibleTexts(energy: EnergyOutcome): string[] {
  const t = frEnergie;
  const texts = [
    energy.sizingNote,
    ...(energy.sizing?.assumptions ?? []),
    ...energy.aids.flatMap((aid) => [aid.label, aid.text, ...aid.conditions, aid.source?.label ?? null]),
    ...energy.aidNotes,
    energy.netCostNote,
    energy.savingsNote,
    ...(energy.savings?.assumptions ?? []),
  ];
  if (energy.aidsTotal !== null) texts.push(`${t.ui.aidsTotal} ${energy.aidsTotal} €`);
  if (energy.netCost) texts.push(`${t.ui.netCost} ${t.ui.range(energy.netCost.low, energy.netCost.high)}`);
  if (energy.payback && energy.paybackBasis && energy.savings) {
    const { payback, paybackBasis: basis, savings } = energy;
    texts.push(t.savings.payback(payback.low, payback.high, basis.kind, basis.partial));
    const years = chartHorizon(payback.high);
    texts.push(t.ui.chartTitle(years), t.ui.chartBasis(basis.kind), t.ui.chartCaveat);
    texts.push(t.ui.chartSummary(years, savings.low * years, savings.high * years, basis.kind, basis.low, basis.high));
  }
  return texts.filter((text): text is string => typeof text === 'string' && text.length > 0);
}

/** Situations that move every branch of the aids: incomes, household, place, heating, status. */
function situations(): EstimatorInput[] {
  const list: EstimatorInput[] = [];
  for (const rfr of [...Object.keys(RFR_BRACKETS), RFR_UNKNOWN]) {
    for (const foyer of [1, 3, 10]) list.push({ rfr, foyer });
  }
  for (const chauffageActuel of ['fioul', 'gaz', 'electrique', 'bois', 'charbon']) {
    for (const cp of ['69003', '75011', '20000', '97400', '99999']) list.push({ chauffageActuel, cp, rfr: 'rfr-moins-15000', foyer: 1 });
  }
  list.push({ residencePrincipale: false }, { logementPlus2Ans: false }, { logement: 'appartement' }, { factureChauffage: 300 }, { factureChauffage: 6000 });
  list.push({ surface: 300, isolation: 'faible', altitude: 'plus-800', cp: '05000' }, { surface: 40, isolation: 'bonne', cp: '06000' });
  return list;
}

describe('energy wording', () => {
  it('never promises an aid, a zero cost or a share of aids, in any situation', () => {
    let checked = 0;
    for (const patch of situations()) {
      const result = estimate(patch);
      const energy = result.energy!;
      for (const text of visibleTexts(energy)) {
        expect(findForbiddenWording(text), `${JSON.stringify(patch)} → ${text}`).toEqual([]);
        checked += 1;
      }
      // The net cost is shown only when it is positive; the aids never exceed the estimate.
      if (energy.netCost) expect(energy.netCost.low).toBeGreaterThan(0);
      if (energy.aidsTotal !== null && result.status !== 'quote-only') expect(energy.aidsTotal).toBeLessThan(result.range.lowTTC);
      // An amount always comes with the date of its schedule.
      for (const aid of energy.aids) if (aid.amount !== null) expect(aid.scheduleDate, aid.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('dates the aid mention with the schedule of the displayed amounts', () => {
    const energy = estimate({ rfr: 'rfr-moins-15000' }).energy!;
    expect(energy.aidsScheduleDate).toBe('2026-12-10');
    const mentions = requiredMentions(pac.template, pac.client, { aidsScheduleDate: energy.aidsScheduleDate! });
    const aids = mentions.find((mention) => mention.id === 'aides');
    expect(aids?.text.replace(/[  ]/g, ' ')).toBe(
      "Aides estimées selon le barème en vigueur au 10/12/2026, sous réserve d'éligibilité. Entreprise RGE requise.",
    );
    expect(mentions.map((mention) => mention.id)).toEqual(expect.arrayContaining(['france-renov', 'aides']));
  });
});

describe('energy share link', () => {
  it('leaves the household answers out of the link: the recipient gives their own', () => {
    const input: EstimatorInput = { ...base, foyer: 4, rfr: 'rfr-20000-25000', factureChauffage: 2500 };
    const hash = buildShareHash(pac.template, input, pac.client);
    const decoded = parseShareHash(pac.template, hash, pac.client);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    for (const id of ['foyer', 'rfr', 'factureChauffage', 'residencePrincipale']) expect(decoded.input, id).not.toHaveProperty(id);
    expect(decoded.input).toMatchObject({ surface: input.surface, chauffageActuel: input.chauffageActuel, cp: '69003' });
    // The project is restored; the visitor starts again from the first step to answer for their household.
    const start = initialJourney(pac.template, pac.client, hash);
    expect(start.shared).toBe(true);
    expect(start.journey.stepId).toBe(pac.template.steps[0]?.id);
    expect(start.journey.input.rfr).toBeUndefined();
  });
});

describe('energy result blocks', () => {
  const result = toPublicEstimate(estimate({ rfr: 'rfr-moins-15000' }));

  it('lists the sizing, the aids and the savings, in the order of the template', () => {
    const kinds = resultSections(pac.template, pac.client, result).map((section) => section.kind);
    expect(kinds.filter((kind) => ['sizing', 'aids', 'savings'].includes(kind))).toEqual(['sizing', 'aids', 'savings']);
  });

  it('shows no aid nor saving amount when the client hides its prices', () => {
    const hidden = { ...pac.client, flags: { ...pac.client.flags, hidePrice: true } };
    const kinds = resultSections(pac.template, hidden, result).map((section) => section.kind);
    expect(kinds).not.toContain('aids');
    expect(kinds).not.toContain('savings');
  });

  it('draws the chart over the payback range, on round ticks', () => {
    expect([chartHorizon(3), chartHorizon(7), chartHorizon(9), chartHorizon(14), chartHorizon(40)]).toEqual([10, 10, 15, 20, 20]);
    expect([chartStep(8200), chartStep(19_350), chartStep(4000), chartStep(120_000)]).toEqual([2000, 5000, 1000, 25_000]);
    for (const max of [900, 4300, 19_350, 61_000]) expect(Math.ceil(max / chartStep(max))).toBeLessThanOrEqual(5);
  });
});
