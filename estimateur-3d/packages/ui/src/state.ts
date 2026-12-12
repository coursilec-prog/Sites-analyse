/**
 * State of the estimator: journey, estimate, result sections and lead submission.
 * Contact details live only in the memory of the contact form: they never enter the journey
 * state, the share link, the URL, a storage API, an analytics event or the console.
 */
import {
  buildLead,
  computeEstimate,
  generateOffers,
  goToNextStep,
  goToPreviousStep,
  setFieldValue,
  toPublicEstimate,
  validateContact,
  validateStep,
  visibleFields,
  visibleSteps,
} from '@e3d/core';
import type {
  ClientConfig,
  ContactValue,
  Estimate,
  EstimateRange,
  EstimateStatus,
  EstimatorInput,
  FieldDef,
  JourneyState,
  LeadSubmission,
  OfferTierId,
  PublicEstimate,
  StepDef,
  TradeTemplate,
} from '@e3d/core';
import { canDisplayResult, canSubmitLead, consentRequests, makeConsentProofs, mentionsAt, requiredMentions } from '@e3d/legal';
import type { ConsentRequest, ConsentState, Mention } from '@e3d/legal';
import type { SceneParams, ScenePreset } from '@e3d/scene3d';
import { useCallback, useMemo, useRef, useState } from 'preact/hooks';
import { usesAddressSuggestions } from './geocoding';
import { LEAD_MIN_ELAPSED_MS, submitLead } from './lead-client';
import type { LeadFailureReason, LeadOutcome } from './lead-client';
import { contactFieldOf, firstInvalidStepIndex, initialJourney, isContactStep, resultSections } from './model';
import type { ResultSection } from './model';
import { scenePresetOf, toSceneParams } from './scene-adapter';

export interface LeadSource {
  utm?: Record<string, string>;
  referrer?: string;
  page?: string;
  embed: boolean;
}

export interface EstimatorOptions {
  template: TradeTemplate;
  client: ClientConfig;
  /** `location.hash` at load: a share link, or anything else (ignored). */
  initialHash?: string;
  /** Where the visitor comes from. Read once at load, kept in memory only. */
  source: LeadSource;
  /** Defaults to `/api/lead`. */
  endpoint?: string;
  /** `performance.now()` when the page became usable: start of the typing-time measure. */
  startedAt: number;
  /** Analytics hooks. Never called with personal data. */
  onStep?: (detail: { step: string; index: number }) => void;
  onLeadSent?: (detail: { trade: string }) => void;
  /** Seams for the tests. */
  fetch?: typeof fetch;
  now?: () => number;
}

export interface OfferView {
  tier: OfferTierId;
  label: string;
  /** Label of the option in the template (the client may have renamed it). */
  optionLabel: string;
  selected: boolean;
  status: EstimateStatus;
  range: EstimateRange;
  input: EstimatorInput;
}

export type FailureReason = LeadFailureReason | 'turnstile' | 'build';

export type SubmissionState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'failed'; reason: FailureReason }
  | { status: 'sent'; reference: string | null };

export interface SubmitArgs {
  contact: ContactValue;
  consents: ConsentState;
  /** Honeypot value: sent as is, the server decides. */
  hp: string;
  /** Gives an anti-robot token, waiting for the widget if needed. */
  token: () => Promise<string>;
}

export interface Estimator {
  template: TradeTemplate;
  client: ClientConfig;
  journey: JourneyState;
  steps: StepDef[];
  stepIndex: number;
  step: StepDef | undefined;
  /** Visible fields of the current step, contact field excluded. */
  fields: FieldDef[];
  contactField: FieldDef | null;
  /** True on the step that carries the contact form: the result is shown from there on. */
  atResult: boolean;
  /** True when the result may be displayed (client setting, or request sent). */
  resultVisible: boolean;
  errors: Record<string, string>;
  /** Bumped at every failed validation, to move the focus to the first error again. */
  errorTick: number;
  estimate: PublicEstimate | null;
  sections: ResultSection[];
  offers: OfferView[];
  mentions: { top: Mention[]; underPrice: Mention[]; result: Mention[]; form: Mention[]; print: Mention[] };
  consents: ConsentRequest[];
  preset: ScenePreset | null;
  sceneParams: SceneParams | null;
  submission: SubmissionState;
  restoredFromShare: boolean;
  setValue(fieldId: string, value: unknown): void;
  chooseOffer(offer: OfferView): void;
  next(): void;
  back(): void;
  goTo(index: number): void;
  submit(args: SubmitArgs): Promise<SubmissionState>;
}

function safeEstimate(template: TradeTemplate, client: ClientConfig, input: EstimatorInput): Estimate | null {
  try {
    return computeEstimate(template, client, input);
  } catch {
    // An incomplete or inconsistent answer set: the panel says the estimate is unavailable.
    return null;
  }
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export function useEstimator(options: EstimatorOptions): Estimator {
  const { template, client } = options;
  const initial = useMemo(() => initialJourney(template, client, options.initialHash), [template, client, options.initialHash]);
  const [journey, setJourney] = useState<JourneyState>(initial.journey);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [errorTick, setErrorTick] = useState(0);
  const [submission, setSubmission] = useState<SubmissionState>({ status: 'idle' });
  const sending = useRef(false);
  const latest = useRef({ journey, options });
  latest.current = { journey, options };

  const steps = useMemo(() => visibleSteps(template, journey.input), [template, journey.input]);
  const stepIndex = Math.max(0, steps.findIndex((step) => step.id === journey.stepId));
  const step = steps[stepIndex];
  const contactField = contactFieldOf(template, step);
  const atResult = contactField !== null;
  const fields = useMemo(
    () => (step ? visibleFields(template, step, journey.input).filter((field) => field.type !== 'contact') : []),
    [template, step, journey.input],
  );

  const fullEstimate = useMemo(() => safeEstimate(template, client, journey.input), [template, client, journey.input]);
  const estimate = useMemo(() => (fullEstimate ? toPublicEstimate(fullEstimate) : null), [fullEstimate]);
  const sent = submission.status === 'sent';
  const resultVisible = atResult && canDisplayResult(client, { leadSubmitted: sent });

  const sections = useMemo(
    () => (resultVisible && estimate ? resultSections(template, client, estimate) : []),
    [resultVisible, estimate, template, client],
  );

  const offers = useMemo<OfferView[]>(() => {
    if (!sections.some((section) => section.kind === 'offers')) return [];
    try {
      return generateOffers(template, client, journey.input).map((offer) => ({
        tier: offer.tier,
        label: offer.label,
        optionLabel: template.fields[offer.fieldId]?.options?.find((option) => option.id === offer.optionId)?.label ?? offer.label,
        selected: offer.selected,
        status: offer.estimate.status,
        range: offer.estimate.range,
        input: offer.input,
      }));
    } catch {
      return [];
    }
  }, [sections, template, client, journey.input]);

  // Dated aids: the mention carries the date of the schedule behind the amounts shown, and no aid
  // mention is due when no amount is displayed.
  const aidsScheduleDate = client.flags.hidePrice ? null : (estimate?.energy?.aidsScheduleDate ?? null);
  const mentions = useMemo(() => {
    const all = requiredMentions(template, client, {
      ...(aidsScheduleDate ? { aidsScheduleDate } : { aidsDisplayed: false }),
      dvfUpdatedAt: client.market?.source.updatedAt,
      addressSuggestions: usesAddressSuggestions(template),
    });
    return {
      top: mentionsAt(all, 'banner-top'),
      underPrice: mentionsAt(all, 'under-price'),
      result: mentionsAt(all, 'result'),
      form: mentionsAt(all, 'form'),
      print: mentionsAt(all, 'pdf-footer'),
    };
  }, [template, client, aidsScheduleDate]);

  const consents = useMemo(() => consentRequests(template, client), [template, client]);
  const preset = useMemo(() => scenePresetOf(template), [template]);
  const sceneParams = useMemo(() => toSceneParams(template, journey.input), [template, journey.input]);

  const announceStep = useCallback(
    (state: JourneyState) => {
      const visible = visibleSteps(template, state.input);
      const index = visible.findIndex((candidate) => candidate.id === state.stepId);
      if (index >= 0) latest.current.options.onStep?.({ step: state.stepId, index: index + 1 });
    },
    [template],
  );

  const setValue = useCallback((fieldId: string, value: unknown) => {
    setJourney((current) => setFieldValue(current, fieldId, value));
    setErrors((current) => {
      if (!(fieldId in current)) return current;
      const { [fieldId]: _removed, ...rest } = current;
      return rest;
    });
  }, []);

  const chooseOffer = useCallback((offer: OfferView) => {
    setJourney((current) => ({ ...current, input: { ...current.input, ...offer.input } }));
  }, []);

  const next = useCallback(() => {
    const current = latest.current.journey;
    const transition = goToNextStep(template, current, client);
    if (!transition.validation.valid) {
      setErrors(transition.validation.errors);
      setErrorTick((tick) => tick + 1);
      return;
    }
    setErrors({});
    setJourney(transition.state);
    if (transition.state.stepId !== current.stepId) announceStep(transition.state);
  }, [template, client, announceStep]);

  const back = useCallback(() => {
    const current = latest.current.journey;
    const previous = goToPreviousStep(template, current);
    if (previous === current) return;
    setErrors({});
    setJourney(previous);
    announceStep(previous);
  }, [template, announceStep]);

  const goTo = useCallback(
    (index: number) => {
      const current = latest.current.journey;
      const visible = visibleSteps(template, current.input);
      const target = visible[index];
      const from = visible.findIndex((candidate) => candidate.id === current.stepId);
      if (!target || index === from) return;
      // Going forward is allowed up to the first step that is not complete.
      const invalid = index > from ? firstInvalidStepIndex(template, client, current.input, index) : -1;
      const landing = invalid >= 0 ? visible[invalid] : target;
      if (!landing) return;
      const validation = invalid >= 0 ? validateStep(template, landing.id, current.input, client) : null;
      setErrors(validation ? validation.errors : {});
      if (validation) setErrorTick((tick) => tick + 1);
      const completed = new Set(current.completedSteps);
      for (const done of visible.slice(0, visible.indexOf(landing))) if (!isContactStep(template, done)) completed.add(done.id);
      const state = { ...current, stepId: landing.id, completedSteps: [...completed] };
      setJourney(state);
      if (landing.id !== current.stepId) announceStep(state);
    },
    [template, client, announceStep],
  );

  const submit = useCallback(
    async (args: SubmitArgs): Promise<SubmissionState> => {
      // One request at a time: a double send would create a duplicate for the company.
      if (sending.current) return { status: 'sending' };
      const finish = (state: SubmissionState): SubmissionState => {
        sending.current = false;
        setSubmission(state);
        return state;
      };
      const contactErrors = validateContact(args.contact);
      if (Object.keys(contactErrors).length > 0 || !canSubmitLead(args.consents)) return { status: 'idle' };

      sending.current = true;
      setSubmission({ status: 'sending' });
      const { journey: current, options: live } = latest.current;
      const clock = live.now ?? (() => performance.now());

      let turnstileToken: string;
      try {
        turnstileToken = await args.token();
      } catch {
        return finish({ status: 'failed', reason: 'turnstile' });
      }

      let payload: LeadSubmission;
      try {
        const now = new Date();
        const lead = buildLead({
          template,
          client,
          input: current.input,
          estimate: safeEstimate(template, client, current.input),
          contact: args.contact,
          consents: makeConsentProofs(args.consents, client, template, now),
          source: live.source,
          now,
        });
        // The server refuses a form sent in less than 3 s: wait for the remainder rather than fail.
        const elapsed = clock() - live.startedAt;
        if (elapsed < LEAD_MIN_ELAPSED_MS) await wait(LEAD_MIN_ELAPSED_MS - elapsed + 50);
        payload = { lead, turnstileToken, hp: args.hp, elapsedMs: Math.round(clock() - live.startedAt) };
      } catch {
        return finish({ status: 'failed', reason: 'build' });
      }

      let outcome: LeadOutcome;
      try {
        outcome = await submitLead(payload, { endpoint: live.endpoint, fetch: live.fetch });
      } catch {
        outcome = { ok: false, reason: 'network', status: null };
      }
      if (!outcome.ok) return finish({ status: 'failed', reason: outcome.reason });
      live.onLeadSent?.({ trade: template.id });
      return finish({ status: 'sent', reference: outcome.reference });
    },
    [template, client],
  );

  return {
    template,
    client,
    journey,
    steps,
    stepIndex,
    step,
    fields,
    contactField,
    atResult,
    resultVisible,
    errors,
    errorTick,
    estimate,
    sections,
    offers,
    mentions,
    consents,
    preset,
    sceneParams,
    submission,
    restoredFromShare: initial.shared,
    setValue,
    chooseOffer,
    next,
    back,
    goTo,
    submit,
  };
}
