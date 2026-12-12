/**
 * Contact form and success screen. The contact details stay in the memory of this component:
 * they are handed to `onSubmit` and to nothing else (no storage, no URL, no event, no console).
 * In a demonstration (`demo`), the form is checked as usual but sends nothing: no anti-robot widget,
 * no request, a notice says so before and after the click.
 */
import { validateContact } from '@e3d/core';
import type { ClientConfig, ContactValue, StepDef } from '@e3d/core';
import { canSubmitLead } from '@e3d/legal';
import type { ConsentKind, ConsentRequest, ConsentState, Mention } from '@e3d/legal';
import type { ComponentChildren, InputHTMLAttributes, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { FailureReason, SubmissionState, SubmitArgs } from '../state';
import { ui } from '../strings';
import { mountTurnstile } from '../turnstile';
import type { TurnstileStatus, TurnstileWidget } from '../turnstile';
import { cx, MentionText, safeHref } from './common';
import { Icon } from './icons';

type ContactKey = 'firstName' | 'lastName' | 'email' | 'phone' | 'message';
type Errors = Partial<Record<ContactKey | 'reach' | 'consent', string>>;

const EMPTY: Record<ContactKey, string> = { firstName: '', lastName: '', email: '', phone: '', message: '' };
const LONG_SEND_MS = 8_000;

export interface ContactFormProps {
  step: StepDef;
  client: ClientConfig;
  consents: ConsentRequest[];
  mentions: Mention[];
  submission: SubmissionState;
  turnstileSiteKey: string;
  onSubmit: (args: SubmitArgs) => Promise<SubmissionState>;
  /** Demonstration: nothing is sent, nothing is loaded. */
  demo?: boolean | undefined;
}

function toContact(values: Record<ContactKey, string>): ContactValue {
  const contact: ContactValue = { firstName: values.firstName.trim() };
  for (const key of ['lastName', 'email', 'phone', 'message'] as const) {
    const value = values[key].trim();
    if (value) contact[key] = value;
  }
  return contact;
}

interface TextInputProps {
  name: ContactKey;
  label: string;
  value: string;
  error: string | undefined;
  required?: boolean;
  /** One of several fields of which a single one is needed: neither required nor optional. */
  either?: boolean;
  type?: 'text' | 'email' | 'tel';
  autocomplete: string;
  inputMode?: 'text' | 'email' | 'tel';
  maxLength: number;
  describedBy?: string | undefined;
  onInput: (name: ContactKey, value: string) => void;
}

function TextInput(props: TextInputProps): JSX.Element {
  const id = `e3d-contact-${props.name}`;
  const described = [props.error ? `${id}-error` : '', props.describedBy ?? ''].filter(Boolean).join(' ');
  return (
    <div class={cx('field', props.error && 'field--invalid')}>
      <label class="field__label" for={id}>
        {props.label}
        {props.required || props.either ? null : <span class="field__optional"> ({ui.fields.optional})</span>}
      </label>
      <input
        class="input"
        id={id}
        name={props.name}
        {...({ type: props.type ?? 'text' } as InputHTMLAttributes<HTMLInputElement>)}
        inputMode={props.inputMode}
        autocomplete={props.autocomplete}
        maxLength={props.maxLength}
        required={props.required}
        aria-invalid={props.error ? 'true' : undefined}
        aria-describedby={described || undefined}
        value={props.value}
        onInput={(event) => props.onInput(props.name, event.currentTarget.value)}
      />
      {props.error ? (
        <p class="field__error" id={`${id}-error`}>
          <Icon name="alert" size={16} />
          <span>{props.error}</span>
        </p>
      ) : null}
    </div>
  );
}

/** Phone and email of the company, as links. Shown when the request could not be sent. */
export function DirectContact({ client }: { client: ClientConfig }): JSX.Element | null {
  const phone = client.contact.phone?.trim();
  const email = client.contact.email.trim();
  const tel = phone ? safeHref(`tel:${phone.replace(/[^\d+]/g, '')}`) : undefined;
  const mailto = email ? safeHref(`mailto:${email}`) : undefined;
  if (!tel && !mailto) return null;
  return (
    <ul class="direct">
      {tel ? (
        <li>
          <a class="direct__link" href={tel}>
            <Icon name="phone" size={18} />
            <span>{phone}</span>
          </a>
        </li>
      ) : null}
      {mailto ? (
        <li>
          <a class="direct__link" href={mailto}>
            <Icon name="mail" size={18} />
            <span>{email}</span>
          </a>
        </li>
      ) : null}
    </ul>
  );
}

function Failure({ reason, client, anchor }: { reason: FailureReason; client: ClientConfig; anchor: { current: HTMLDivElement | null } }): JSX.Element {
  return (
    <div class="failure" role="alert" tabIndex={-1} ref={anchor} data-testid="lead-failure">
      <p class="failure__title">
        <Icon name="alert" size={20} />
        <span>{ui.failure.title}</span>
      </p>
      <p>{ui.failure.reasons[reason]}</p>
      <p>{ui.failure.kept}</p>
      <p>{ui.failure.direct(client.brand.name)}</p>
      <DirectContact client={client} />
    </div>
  );
}

export function ContactForm(props: ContactFormProps): JSX.Element {
  const { step, client, consents, mentions, submission, turnstileSiteKey, onSubmit, demo = false } = props;
  const [values, setValues] = useState(EMPTY);
  const [checked, setChecked] = useState<ConsentState>({});
  const [hp, setHp] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [robot, setRobot] = useState<TurnstileStatus>('loading');
  const [widgetKey, setWidgetKey] = useState(0);
  const [slow, setSlow] = useState(false);
  const [demoDone, setDemoDone] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const widget = useRef<TurnstileWidget | null>(null);
  const failure = useRef<HTMLDivElement | null>(null);
  const sending = submission.status === 'sending';
  const failed = submission.status === 'failed' ? submission.reason : null;

  // The anti-robot script is requested only now, when the form is on screen.
  useEffect(() => {
    if (demo || !slot.current) return;
    const mounted = mountTurnstile(slot.current, turnstileSiteKey, setRobot);
    widget.current = mounted;
    return () => {
      widget.current = null;
      mounted.destroy();
    };
  }, [turnstileSiteKey, widgetKey, demo]);

  useEffect(() => {
    if (!sending) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), LONG_SEND_MS);
    return () => clearTimeout(timer);
  }, [sending]);

  // A refused request: the alert takes the focus, and a new anti-robot token is asked for
  // (a token is accepted only once by the server).
  useEffect(() => {
    if (!failed) return;
    failure.current?.focus({ preventScroll: true });
    failure.current?.scrollIntoView({ block: 'center' });
    widget.current?.reset();
  }, [submission]);

  const setValue = (name: ContactKey, value: string): void => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name] && !current.reach) return current;
      const { [name]: _removed, reach: _reach, ...rest } = current;
      return rest;
    });
  };

  const toggle = (kind: ConsentKind, value: boolean): void => {
    setChecked((current) => ({ ...current, [kind]: value }));
    if (value) setErrors(({ consent: _consent, ...rest }) => rest);
  };

  const submit = (event: Event): void => {
    event.preventDefault();
    if (sending) return;
    const contact = toContact(values);
    const found: Errors = { ...validateContact(contact) };
    if (!canSubmitLead(checked)) found.consent = ui.contact.consentRequired;
    setErrors(found);
    const first = (['firstName', 'lastName', 'email', 'phone', 'message'] as const).find((key) => found[key]);
    if (first ?? found.reach ?? found.consent) {
      const target = first ? `#e3d-contact-${first}` : found.reach ? '#e3d-contact-email' : 'input[aria-invalid="true"][type="checkbox"]';
      // Focus once the error texts are rendered, so that they are announced with the field.
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(target)?.focus());
      return;
    }
    if (demo) {
      // The journey ends here: nothing leaves the page.
      setDemoDone(true);
      return;
    }
    // The script could not be loaded earlier: try again from scratch with this attempt.
    const remount = robot === 'error';
    if (remount) setWidgetKey((key) => key + 1);
    void onSubmit({
      contact,
      consents: checked,
      hp,
      token: async () => {
        // Leaves the time for a remounted widget to be registered.
        if (remount) await new Promise((resolve) => setTimeout(resolve, 150));
        const current = widget.current;
        if (!current) throw new Error('turnstile: not mounted');
        return current.token();
      },
    });
  };

  const hasError = Object.keys(errors).length > 0;

  return (
    <form ref={form} class="contact" noValidate onSubmit={submit} aria-labelledby="e3d-contact-title">
      <h3 class="contact__title" id="e3d-contact-title">
        {step.title}
      </h3>
      {demo ? (
        <p class="notice notice--info" data-testid="demo-form-notice">
          <Icon name="info" size={18} />
          <span>{ui.demo.formNotice}</span>
        </p>
      ) : null}
      <div role="alert">
        {hasError ? (
          <p class="notice notice--danger">
            <Icon name="alert" size={18} />
            <span>{ui.contact.errorSummary}</span>
          </p>
        ) : null}
      </div>
      <div class="contact__grid">
        <TextInput name="firstName" label={ui.contact.firstName} value={values.firstName} error={errors.firstName} required autocomplete="given-name" maxLength={80} onInput={setValue} />
        <TextInput name="lastName" label={ui.contact.lastName} value={values.lastName} error={errors.lastName} autocomplete="family-name" maxLength={80} onInput={setValue} />
        <TextInput
          name="email"
          label={ui.contact.email}
          value={values.email}
          error={errors.email ?? errors.reach}
          either
          type="email"
          inputMode="email"
          autocomplete="email"
          maxLength={254}
          describedBy="e3d-contact-reach"
          onInput={setValue}
        />
        <TextInput
          name="phone"
          label={ui.contact.phone}
          value={values.phone}
          error={errors.phone}
          either
          type="tel"
          inputMode="tel"
          autocomplete="tel"
          maxLength={30}
          describedBy="e3d-contact-reach"
          onInput={setValue}
        />
      </div>
      <p class="field__help" id="e3d-contact-reach">
        {ui.contact.reachHint}
      </p>
      <div class={cx('field', errors.message && 'field--invalid')}>
        <label class="field__label" for="e3d-contact-message">
          {ui.contact.message}
          <span class="field__optional"> ({ui.fields.optional})</span>
        </label>
        <p class="field__help" id="e3d-contact-message-help">
          {client.trade === 'immobilier' ? ui.contact.messageHintProperty : ui.contact.messageHint}
        </p>
        <textarea
          class="input input--area"
          id="e3d-contact-message"
          name="message"
          rows={3}
          maxLength={2000}
          aria-invalid={errors.message ? 'true' : undefined}
          aria-describedby={cx('e3d-contact-message-help', errors.message && 'e3d-contact-message-error')}
          value={values.message}
          onInput={(event) => setValue('message', event.currentTarget.value)}
        />
        {errors.message ? (
          <p class="field__error" id="e3d-contact-message-error">
            <Icon name="alert" size={16} />
            <span>{errors.message}</span>
          </p>
        ) : null}
      </div>

      {/* Trap for robots: invisible, out of the tab order, ignored by screen readers. */}
      <div class="contact__trap" aria-hidden="true">
        <label for="e3d-contact-website">{ui.contact.honeypot}</label>
        <input id="e3d-contact-website" name="website" type="text" tabIndex={-1} autocomplete="off" value={hp} onInput={(event) => setHp(event.currentTarget.value)} />
      </div>

      <fieldset class="consents">
        <legend class="field__label">{ui.contact.consents}</legend>
        {consents.map((consent) => {
          const id = `e3d-consent-${consent.kind}`;
          const invalid = consent.requiredToSubmit && Boolean(errors.consent);
          return (
            <div key={consent.kind} class={cx('consent', invalid && 'consent--invalid')}>
              <input
                class="consent__input"
                id={id}
                type="checkbox"
                checked={checked[consent.kind] === true}
                required={consent.requiredToSubmit}
                aria-invalid={invalid ? 'true' : undefined}
                aria-describedby={invalid ? `${id}-error` : undefined}
                onChange={(event) => toggle(consent.kind, event.currentTarget.checked)}
              />
              <label class="consent__label" for={id}>
                {consent.text}
                {consent.requiredToSubmit ? <span class="field__optional"> ({ui.contact.requiredMark})</span> : null}
              </label>
              {invalid ? (
                <p class="field__error" id={`${id}-error`}>
                  <Icon name="alert" size={16} />
                  <span>{errors.consent}</span>
                </p>
              ) : null}
            </div>
          );
        })}
      </fieldset>

      {demo ? null : (
        <div class="robot" data-status={robot}>
          <div key={widgetKey} ref={slot} class="robot__slot" />
          <p class="robot__status" role="status">
            {robot === 'loading' ? ui.contact.antiRobotLoading : null}
            {robot === 'error' ? ui.contact.antiRobotError : null}
          </p>
          {robot === 'error' ? (
            <button class="button button--secondary button--small" type="button" onClick={() => setWidgetKey((key) => key + 1)}>
              {ui.contact.antiRobotRetry}
            </button>
          ) : null}
        </div>
      )}

      {failed ? <Failure reason={failed} client={client} anchor={failure} /> : null}

      <button class="button button--primary button--block" type="submit" disabled={sending} aria-busy={sending ? 'true' : undefined} data-testid="lead-submit">
        {sending ? (
          <>
            <span class="spinner spinner--inline" aria-hidden="true" />
            <span>{ui.contact.sending}</span>
          </>
        ) : (
          <span>{failed ? ui.failure.retry : step.cta}</span>
        )}
      </button>
      <p class="contact__wait" role="status">
        {sending && slow ? ui.contact.sendingLong : null}
      </p>
      {demo ? (
        <div role="status" class="demo-done">
          {demoDone ? (
            <p class="notice notice--info" data-testid="demo-form-done">
              <Icon name="check" size={18} />
              <span>{ui.demo.formDone}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {/* A demonstration collects nothing: no notice on the processing of data that never leaves the page. */}
      {mentions.length > 0 && !demo ? (
        <div class="mentions mentions--form">
          {mentions.map((mention) => (
            <p key={mention.id} class="mentions__item">
              <MentionText mention={mention} />
            </p>
          ))}
        </div>
      ) : null}
    </form>
  );
}

export interface SuccessProps {
  client: ClientConfig;
  reference: string | null;
  children?: ComponentChildren;
}

/** Shown only once the server has confirmed the request. */
export function Success({ client, reference, children }: SuccessProps): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    // The whole confirmation comes into view, clear of the sticky 3D view (see `scroll-margin-top`).
    title.current?.closest('.success')?.scrollIntoView({ block: 'start' });
  }, []);
  return (
    <section class="success" aria-labelledby="e3d-success-title" data-testid="lead-success">
      <span class="success__icon" aria-hidden="true">
        <Icon name="check" size={28} />
      </span>
      <h2 class="success__title" id="e3d-success-title" tabIndex={-1} ref={title}>
        {ui.success.title}
      </h2>
      <p class="success__text">{ui.success.text(client.brand.name)}</p>
      {reference ? (
        <div class="success__reference">
          <p class="success__reference-label">{ui.success.reference}</p>
          <p class="success__reference-value" data-testid="lead-reference">
            {reference}
          </p>
          <p class="success__reference-hint">{ui.success.referenceHint}</p>
        </div>
      ) : null}
      {children ? <div class="success__actions">{children}</div> : null}
    </section>
  );
}
