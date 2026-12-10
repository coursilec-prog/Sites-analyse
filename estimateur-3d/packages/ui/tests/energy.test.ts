/**
 * Energy trades in the interface: aid wording checked with the rules of `@e3d/legal` over many
 * situations, dated mention, household answers kept out of the share link, result blocks.
 */
import { buildShareHash, computeEstimate, createJourneyState, frEnergie, parseShareHash, RFR_BRACKETS, RFR_UNKNOWN, toPublicEstimate } from '@e3d/core';
import type { AidTable, ClientConfig, EnergyOutcome, Estimate, EstimatorInput } from '@e3d/core';
import { findForbiddenWording, requiredMentions } from '@e3d/legal';
import { describeScene } from '@e3d/scene3d';
import { describe, expect, it } from 'vitest';
import { chartHorizon, chartStep } from '../src/components/EnergyBlocks';
import { initialJourney, resultSections } from '../src/model';
import { scenePresetOf, toSceneParams } from '../src/scene-adapter';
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

describe('air conditioning in the interface', () => {
  const clim = loadDemo('demo-climatisation');
  const climBase: EstimatorInput = { ...createJourneyState(clim.template, clim.client).input, ...COMPLETE_ANSWERS };
  /** A schedule of the company, for the test only: fictitious amounts. */
  const table: AidTable = {
    id: 'cee-bar-th-129',
    label: 'Prime CEE de test',
    authority: 'Fournisseur de test',
    amounts: { H1: 600, H2: 500, H3: 400 },
    conditions: ['Barème de test.'],
    validFrom: '2026-01-01',
    validUntil: '2026-12-31',
    source: { label: 'Barème de test', date: '2026-11-02' },
  };
  const withTable: ClientConfig = { ...clim.client, aids: [table] };
  const room = (area: number, index: number) => ({ name: `Pièce test ${index + 1}`, area });
  const roomSets = [[], [25], [30, 12, 11], [30, 12, 11, 14, 9], [40, 40, 40, 40], [10, 10, 10, 10, 10, 10, 10, 10, 10]].map((areas) => areas.map(room));

  function climSituations(): EstimatorInput[] {
    const list: EstimatorInput[] = [];
    for (const pieces of roomSets) {
      for (const typeUnite of ['mural', 'console', 'cassette', 'gainable']) list.push({ pieces, typeUnite, comblesAccessibles: false });
    }
    for (const besoin of ['reversible', 'rafraichir']) {
      for (const logementPlus2Ans of [true, false]) {
        for (const cp of ['69003', '13001', '06000', '20000', '97400']) list.push({ besoin, logementPlus2Ans, cp });
      }
    }
    list.push(
      { logement: 'appartement', emplacementExterieur: 'balcon' },
      { emplacementExterieur: 'toit', distanceLiaisons: 30, finition: 'encastrees' },
      { gamme: 'design', emplacementExterieur: 'mur' },
      { typeUnite: 'gainable', comblesAccessibles: true, pieces: roomSets[3] },
    );
    return list;
  }

  it('never promises an aid nor a zero cost, with or without the schedule of the company', () => {
    let checked = 0;
    for (const client of [clim.client, withTable]) {
      for (const patch of climSituations()) {
        const result = computeEstimate(clim.template, client, { ...climBase, ...patch }, { today: TODAY });
        const energy = result.energy!;
        const texts = [...visibleTexts(energy), ...result.notices.map((notice) => notice.text), ...result.lines.map((line) => line.label)];
        if (result.leadTime) texts.push(result.leadTime.text);
        for (const text of texts) {
          expect(findForbiddenWording(text), `${JSON.stringify(patch)} → ${text}`).toEqual([]);
          checked += 1;
        }
        if (energy.netCost) expect(energy.netCost.low).toBeGreaterThan(0);
        for (const aid of energy.aids) if (aid.amount !== null) expect(aid.scheduleDate, aid.id).toBe('2026-11-02');
        // Only the company's schedule gives an amount; MaPrimeRénov' is never offered for air conditioning.
        if (client === clim.client) expect(energy.aidsTotal).toBeNull();
        expect(energy.aids.map((aid) => aid.id)).toEqual(['cee-bar-th-129']);
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('keeps the room areas in the share link, never their names: the recipient gets the same range', () => {
    const pieces = [{ name: 'Chambre de Test', area: 30 }, { name: 'Bureau', area: 12 }];
    const input: EstimatorInput = { ...climBase, pieces, typeUnite: 'console' };
    const hash = buildShareHash(clim.template, input, clim.client);
    expect(Buffer.from(hash.slice(3), 'base64url').toString('utf8')).not.toMatch(/Chambre de Test|Bureau|name/);
    const start = initialJourney(clim.template, clim.client, hash);
    expect(start.shared).toBe(true);
    expect(start.journey.input['pieces']).toEqual([{ area: 30 }, { area: 12 }]);
    const shared = computeEstimate(clim.template, clim.client, start.journey.input, { today: TODAY });
    const original = computeEstimate(clim.template, clim.client, input, { today: TODAY });
    expect(shared.range).toEqual(original.range);
    expect(shared.status).toBe(original.status);
  });

  it('lists the sizing, the aids and the notices, without a savings block', () => {
    const result = toPublicEstimate(computeEstimate(clim.template, clim.client, climBase, { today: TODAY }));
    const kinds = resultSections(clim.template, clim.client, result).map((section) => section.kind);
    expect(kinds).toEqual(expect.arrayContaining(['price-range', 'breakdown', 'sizing', 'aids', 'notices', 'lead-time']));
    expect(kinds).not.toContain('savings');
    expect(kinds.indexOf('sizing')).toBeLessThan(kinds.indexOf('aids'));
  });
});

describe('photovoltaics in the interface', () => {
  const pv = loadDemo('demo-photovoltaique');
  const pvBase: EstimatorInput = { ...createJourneyState(pv.template, pv.client).input, ...COMPLETE_ANSWERS, presenceJournee: 'parfois' };
  const run = (patch: EstimatorInput = {}): Estimate => computeEstimate(pv.template, pv.client, { ...pvBase, ...patch }, { today: TODAY });

  it('draws exactly the modules that the estimate prices, on every roof', () => {
    const preset = scenePresetOf(pv.template)!;
    let checked = 0;
    for (const formeToit of ['deux-pans', 'quatre-pans', 'plat', 'appentis']) {
      for (let surfacePan = 10; surfacePan <= 80; surfacePan += 1) {
        for (let inclinaison = 0; inclinaison <= 45; inclinaison += 5) {
          const input: EstimatorInput = { ...pvBase, formeToit, surfacePan, inclinaison };
          const priced = computeEstimate(pv.template, pv.client, input, { today: TODAY }).derived['panneaux']?.value ?? 0;
          const text = describeScene(preset, toSceneParams(pv.template, input)!).replace(/\u00a0/g, ' ');
          const drawn = Number(/(\d+) panneaux? de 425 Wc/.exec(text)?.[1] ?? 0);
          expect(drawn, `${formeToit} ${surfacePan} m² ${inclinaison}°`).toBe(priced);
          checked += 1;
        }
      }
    }
    expect(checked).toBe(4 * 71 * 10);
  });

  function pvSituations(): EstimatorInput[] {
    const list: EstimatorInput[] = [];
    for (const formeToit of ['deux-pans', 'quatre-pans', 'plat', 'appentis']) {
      for (const surfacePan of [10, 30, 80]) {
        for (const batterie of ['oui', 'non', 'ne-sait-pas']) {
          for (const gamme of ['standard', 'premium']) list.push({ formeToit, surfacePan, batterie, gamme });
        }
      }
    }
    for (const orientation of ['sud', 'sud-est-ouest', 'est-ouest']) {
      for (const cp of ['69003', '13001', '59000', '20000', '97400', '04000']) {
        for (const facture of [30, 120, 400]) list.push({ orientation, cp, facture, inclinaison: 0 });
      }
    }
    for (const presenceJournee of ['souvent', 'parfois', 'rarement']) list.push({ presenceJournee, pilotables: ['vehicule', 'piscine'] });
    return list;
  }

  it('never promises an aid, a zero cost nor a payback without its assumptions', () => {
    let checked = 0;
    for (const patch of pvSituations()) {
      const result = run(patch);
      const energy = result.energy!;
      const texts = [...visibleTexts(energy), ...result.notices.map((notice) => notice.text), ...result.lines.map((line) => line.label)];
      for (const text of texts) {
        expect(findForbiddenWording(text), `${JSON.stringify(patch)} → ${text}`).toEqual([]);
        checked += 1;
      }
      // No aid is computed for a photovoltaic installation: the buy-back premium is gone.
      expect(energy.aids).toEqual([]);
      expect(energy.aidsTotal).toBeNull();
      expect(energy.netCost).toBeNull();
      if (energy.payback) {
        expect(energy.savings!.assumptions.length).toBeGreaterThan(3);
        expect(energy.payback.low).toBeGreaterThan(0);
      }
      // The rate stays the normal one, whatever the range: the reduced rate is for the company to establish.
      for (const line of result.lines) expect(line.vatRate, line.id).toBe(0.2);
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('lists the production, the savings and the aid notes, in the order of the template', () => {
    const result = toPublicEstimate(run());
    const kinds = resultSections(pv.template, pv.client, result).map((section) => section.kind);
    expect(kinds).toEqual(expect.arrayContaining(['price-range', 'breakdown', 'sizing', 'savings', 'aids', 'notices']));
    expect(kinds.indexOf('sizing')).toBeLessThan(kinds.indexOf('savings'));
    expect(kinds.indexOf('savings')).toBeLessThan(kinds.indexOf('aids'));
  });

  it('leaves the bill and the household habits out of the share link', () => {
    const input: EstimatorInput = { ...pvBase, facture: 260, presenceJournee: 'rarement', pilotables: ['vehicule'], surfacePan: 50 };
    const start = initialJourney(pv.template, pv.client, buildShareHash(pv.template, input, pv.client));
    expect(start.shared).toBe(true);
    expect(start.journey.input['surfacePan']).toBe(50);
    expect(start.journey.input['facture']).not.toBe(260);
    expect(start.journey.input['presenceJournee']).toBeUndefined();
    expect(start.journey.input['pilotables']).toEqual([]);
  });
});
