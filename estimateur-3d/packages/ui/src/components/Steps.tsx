/** Step indicator and the form of one configuration step. Driven by the template only. */
import type { ClientConfig, FieldDef, StepDef } from '@e3d/core';
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { ui } from '../strings';
import { cx } from './common';
import { Field, fieldDomId } from './fields';
import { Icon } from './icons';

export interface StepIndicatorProps {
  steps: StepDef[];
  index: number;
  /** Steps the visitor may jump to. */
  completed: readonly string[];
  locked: boolean;
  onGoTo: (index: number) => void;
}

export function StepIndicator({ steps, index, completed, locked, onGoTo }: StepIndicatorProps): JSX.Element {
  return (
    <nav class="steps" aria-label={ui.steps.navLabel}>
      <ol class="steps__list">
        {steps.map((step, position) => {
          const number = position + 1;
          const current = position === index;
          const reachable = !locked && !current && (position < index || completed.includes(step.id));
          const state = current ? 'current' : position < index ? 'done' : 'todo';
          const dot =
            state === 'done' ? (
              <Icon name="check" size={14} />
            ) : (
              <span aria-hidden="true">{number}</span>
            );
          return (
            <li key={step.id} class={cx('steps__item', `steps__item--${state}`)} aria-current={current ? 'step' : undefined}>
              {reachable ? (
                <button class="steps__dot" type="button" onClick={() => onGoTo(position)} aria-label={ui.steps.goTo(number, step.title)}>
                  {dot}
                </button>
              ) : (
                <span class="steps__dot">
                  {dot}
                  <span class="sr-only">{current ? ui.steps.current(number, step.title) : ui.steps.upcoming(number, step.title)}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p class="steps__position">{ui.steps.position(index + 1, steps.length)}</p>
    </nav>
  );
}

export interface StepFormProps {
  step: StepDef;
  fields: FieldDef[];
  client: ClientConfig;
  values: Record<string, unknown>;
  errors: Record<string, string>;
  errorTick: number;
  canGoBack: boolean;
  /** Address fields ask the geocoding service for suggestions (default). Off in a demonstration. */
  addressSuggestions?: boolean | undefined;
  onChange: (fieldId: string, value: unknown) => void;
  onNext: () => void;
  onBack: () => void;
}

/** Moves the focus to the first control of a field (or to its group when it has none). */
export function focusField(root: ParentNode, fieldId: string): void {
  const group = root.querySelector<HTMLElement>(`#${CSS.escape(fieldDomId(fieldId))}`);
  if (!group) return;
  const control = group.matches('input, select, textarea, button')
    ? group
    : (group.querySelector<HTMLElement>('input:checked, input[type="range"]') ??
      group.querySelector<HTMLElement>('input, select, textarea, button'));
  (control ?? group).focus({ preventScroll: true });
  (control ?? group).scrollIntoView({ block: 'center', behavior: 'auto' });
}

export function StepForm(props: StepFormProps): JSX.Element {
  const { step, fields, client, values, errors, errorTick, canGoBack, onChange, onNext, onBack } = props;
  const form = useRef<HTMLFormElement>(null);
  const invalid = fields.filter((field) => errors[field.id]);
  // An address suggestion fills the postcode asked on the same step.
  const postcodeField = fields.find((field) => field.type === 'postcode');

  // After a refused validation, the focus goes to the first field to correct.
  useEffect(() => {
    if (errorTick === 0 || !form.current) return;
    const first = fields.find((field) => errors[field.id]);
    if (first) focusField(form.current, first.id);
  }, [errorTick]);

  return (
    <form
      ref={form}
      class="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onNext();
      }}
    >
      <div class="step__alert" role="alert">
        {invalid.length > 0 ? (
          <p class="notice notice--danger">
            <Icon name="alert" size={18} />
            <span>{ui.steps.errorSummary(invalid.length)}</span>
          </p>
        ) : null}
      </div>
      <div class="step__fields">
        {fields.map((field) => (
          <Field
            key={field.id}
            field={field}
            client={client}
            value={values[field.id]}
            error={errors[field.id]}
            onChange={(value) => onChange(field.id, value)}
            onPostcode={field.type === 'address' && postcodeField ? (postcode) => onChange(postcodeField.id, postcode) : undefined}
            addressSuggestions={props.addressSuggestions}
          />
        ))}
      </div>
      <div class="step__nav">
        {canGoBack ? (
          <button class="button button--ghost" type="button" onClick={onBack}>
            <Icon name="arrow-left" size={18} />
            <span>{ui.steps.back}</span>
          </button>
        ) : null}
        <button class="button button--primary" type="submit">
          <span>{step.cta}</span>
          <Icon name="arrow-right" size={18} />
        </button>
      </div>
    </form>
  );
}
