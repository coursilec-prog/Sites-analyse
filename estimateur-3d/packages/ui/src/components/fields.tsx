/**
 * Generic field renderers: one per `FieldType` of the template schema.
 * Nothing here knows a trade: labels, options, bounds and units all come from the template.
 * (The `contact` type is rendered by the contact form.)
 */
import { formatNumber, formatQuantity, ralHex, resolveFieldOptions } from '@e3d/core';
import type { ClientConfig, FieldDef, FieldOption } from '@e3d/core';
import type { ComponentChildren, JSX, TargetedEvent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ADDRESS_DEBOUNCE_MS, addressSearchUrl, searchAddresses } from '../geocoding';
import type { AddressSuggestion } from '../geocoding';
import { ui } from '../strings';
import { safeImageSrc } from './Chrome';
import { Icon } from './icons';

export interface FieldProps {
  field: FieldDef;
  client: ClientConfig;
  value: unknown;
  error?: string | undefined;
  onChange(value: unknown): void;
  /** Address field: fills the postcode field of the same step with the postcode of a chosen suggestion. */
  onPostcode?: ((postcode: string) => void) | undefined;
  /** Address field: suggestions from the geocoding service (default). `false`: a plain text input, nothing sent. */
  addressSuggestions?: boolean | undefined;
}

/** DOM id derived from a field id of the config (which may hold any character). */
export function fieldDomId(fieldId: string): string {
  return `e3d-f-${fieldId.replace(/[^A-Za-z0-9_-]/g, '_')}`;
}

const cx = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');

function describedBy(id: string, field: FieldDef, error: string | undefined): string | undefined {
  const ids = [field.help ? `${id}-help` : '', error ? `${id}-error` : ''].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

function Optional({ field }: { field: FieldDef }): JSX.Element | null {
  return field.required ? null : <span class="field__optional"> ({ui.fields.optional})</span>;
}

function Help({ id, field, extra }: { id: string; field: FieldDef; extra?: string }): JSX.Element | null {
  if (!field.help && !extra) return null;
  return (
    <p class="field__help" id={`${id}-help`}>
      {field.help}
      {field.help && extra ? ' ' : ''}
      {extra}
    </p>
  );
}

function ErrorText({ id, error }: { id: string; error: string | undefined }): JSX.Element | null {
  if (!error) return null;
  return (
    <p class="field__error" id={`${id}-error`}>
      <Icon name="alert" size={16} />
      <span>{error}</span>
    </p>
  );
}

/** A group of controls under one question: `fieldset` + `legend`. */
function Group({
  id,
  field,
  error,
  helpExtra,
  children,
}: {
  id: string;
  field: FieldDef;
  error: string | undefined;
  helpExtra?: string;
  children: ComponentChildren;
}): JSX.Element {
  const described = [field.help || helpExtra ? `${id}-help` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  return (
    <fieldset class={cx('field', error && 'field--invalid')} id={id} aria-describedby={described || undefined}>
      <legend class="field__label">
        {field.label}
        <Optional field={field} />
      </legend>
      <Help id={id} field={field} {...(helpExtra ? { extra: helpExtra } : {})} />
      {children}
      <ErrorText id={id} error={error} />
    </fieldset>
  );
}

function CardBody({ option, swatch }: { option: FieldOption; swatch?: string }): JSX.Element {
  // Same check as the logo: a path of the page's own host, never another address.
  const image = safeImageSrc(option.image);
  return (
    <>
      {image ? <img class="card__image" src={image} alt="" loading="lazy" decoding="async" /> : null}
      {swatch ? <span class="card__swatch" style={{ backgroundColor: swatch }} aria-hidden="true" /> : null}
      <span class="card__text">
        <span class="card__label">{option.label}</span>
        {option.badge ? <span class="card__badge">{option.badge}</span> : null}
      </span>
      <span class="card__mark" aria-hidden="true">
        <Icon name="check" size={14} />
      </span>
    </>
  );
}

function CardsField({ field, client, value, error, onChange, variant }: FieldProps & { variant?: 'color' }): JSX.Element {
  const id = fieldDomId(field.id);
  const options = resolveFieldOptions(field, client);
  return (
    <Group id={id} field={field} error={error}>
      <div class={cx('cards', variant === 'color' && 'cards--color', options.length <= 3 && 'cards--few')}>
        {options.map((option) => (
          <label key={option.id} class={cx('card', value === option.id && 'is-selected')}>
            <input
              class="card__input"
              type="radio"
              name={id}
              value={option.id}
              checked={value === option.id}
              onChange={() => onChange(option.id)}
            />
            <CardBody option={option} {...(variant === 'color' ? { swatch: ralHex(option.id) } : {})} />
          </label>
        ))}
      </div>
    </Group>
  );
}

function CardsMultiField({ field, client, value, error, onChange }: FieldProps): JSX.Element {
  const id = fieldDomId(field.id);
  const options = resolveFieldOptions(field, client);
  const selected = new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
  const toggle = (optionId: string): void => {
    const next = new Set(selected);
    if (next.has(optionId)) next.delete(optionId);
    else next.add(optionId);
    // Template order, so that the same choices always give the same value.
    onChange(options.filter((option) => next.has(option.id)).map((option) => option.id));
  };
  return (
    <Group id={id} field={field} error={error} helpExtra={ui.fields.multiHint}>
      <div class={cx('cards', 'cards--multi', options.length <= 3 && 'cards--few')}>
        {options.map((option) => (
          <label key={option.id} class={cx('card', selected.has(option.id) && 'is-selected')}>
            <input
              class="card__input"
              type="checkbox"
              name={id}
              value={option.id}
              checked={selected.has(option.id)}
              onChange={() => toggle(option.id)}
            />
            <CardBody option={option} />
          </label>
        ))}
      </div>
    </Group>
  );
}

function ToggleField({ field, value, error, onChange }: FieldProps): JSX.Element {
  const id = fieldDomId(field.id);
  const choices: [boolean, string][] = [
    [true, ui.fields.yes],
    [false, ui.fields.no],
  ];
  return (
    <Group id={id} field={field} error={error}>
      <div class="cards cards--toggle">
        {choices.map(([choice, label]) => (
          <label key={label} class={cx('card', value === choice && 'is-selected')}>
            <input
              class="card__input"
              type="radio"
              name={id}
              value={String(choice)}
              checked={value === choice}
              onChange={() => onChange(choice)}
            />
            <span class="card__text">
              <span class="card__label">{label}</span>
            </span>
            <span class="card__mark" aria-hidden="true">
              <Icon name="check" size={14} />
            </span>
          </label>
        ))}
      </div>
    </Group>
  );
}

/* ----------------------------------------------------------------- numbers */

function decimalsOf(value: number): number {
  const text = String(value);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** Clamps to the bounds of the field and snaps to its step. */
export function snapToField(value: number, field: Pick<FieldDef, 'min' | 'max' | 'step' | 'type'>): number {
  const min = field.min ?? 0;
  const max = field.max ?? Number.MAX_SAFE_INTEGER;
  const step = field.step && field.step > 0 ? field.step : 1;
  const snapped = min + Math.round((value - min) / step) * step;
  const clamped = Math.min(max, Math.max(min, snapped));
  return Number(clamped.toFixed(Math.max(decimalsOf(step), decimalsOf(min))));
}

/** Reads a number typed the French way (« 3,5 », « 20 000 »). */
export function parseFrenchNumber(text: string): number | null {
  const cleaned = text.replace(/\s/g, '').replace(',', '.');
  if (cleaned === '' || !/^-?\d*\.?\d*$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function useNumericDraft(
  value: number | undefined,
  field: FieldDef,
  onChange: (value: unknown) => void,
): { text: string; onInput: (event: TargetedEvent<HTMLInputElement>) => void; commit: () => void } {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (): void => {
    if (draft === null) return;
    const parsed = parseFrenchNumber(draft);
    if (parsed !== null) onChange(snapToField(parsed, field));
    else if (draft.trim() === '' && !field.required) onChange(undefined);
    setDraft(null);
  };
  return {
    text: draft ?? (value === undefined ? '' : formatNumber(value)),
    onInput: (event) => setDraft(event.currentTarget.value),
    commit,
  };
}

function numberOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function SliderField({ field, value, error, onChange }: FieldProps): JSX.Element {
  const id = fieldDomId(field.id);
  const min = field.min ?? 0;
  const max = field.max ?? 100;
  const step = field.step ?? 1;
  const unit = field.unit ?? '';
  const current = numberOf(value);
  const draft = useNumericDraft(current, field, onChange);
  const shown = current ?? min;
  const fill = max > min ? ((shown - min) / (max - min)) * 100 : 0;
  return (
    <div class={cx('field', 'field--slider', error && 'field--invalid')} id={id}>
      <div class="field__row">
        <label class="field__label" for={`${id}-range`}>
          {field.label}
          <Optional field={field} />
        </label>
        <span class="numeric">
          <input
            class="numeric__input"
            type="text"
            inputMode="decimal"
            autocomplete="off"
            aria-label={ui.fields.exactValue(field.label)}
            aria-invalid={error ? 'true' : undefined}
            value={draft.text}
            placeholder="–"
            onInput={draft.onInput}
            onBlur={draft.commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                draft.commit();
              }
            }}
          />
          {unit ? (
            <span class="numeric__unit" aria-hidden="true">
              {unit}
            </span>
          ) : null}
        </span>
      </div>
      <Help id={id} field={field} />
      <input
        class={cx('slider', current === undefined && 'slider--unset')}
        id={`${id}-range`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        style={{ '--fill': `${fill}%` }}
        aria-valuetext={current === undefined ? undefined : formatQuantity(current, unit)}
        aria-describedby={describedBy(id, field, error)}
        onInput={(event) => onChange(snapToField(Number(event.currentTarget.value), field))}
      />
      <div class="slider__bounds" aria-hidden="true">
        <span>{formatQuantity(min, unit)}</span>
        <span>{formatQuantity(max, unit)}</span>
      </div>
      <ErrorText id={id} error={error} />
    </div>
  );
}

function StepperField({ field, value, error, onChange }: FieldProps): JSX.Element {
  const id = fieldDomId(field.id);
  const min = field.min ?? 0;
  const max = field.max ?? Number.MAX_SAFE_INTEGER;
  const step = field.step ?? 1;
  const unit = field.unit ?? '';
  const current = numberOf(value);
  const draft = useNumericDraft(current, field, onChange);
  const move = (direction: 1 | -1): void => onChange(snapToField((current ?? min) + direction * step, field));
  return (
    <div class={cx('field', 'field--stepper', error && 'field--invalid')} id={id}>
      <label class="field__label" for={`${id}-input`}>
        {field.label}
        <Optional field={field} />
      </label>
      <Help id={id} field={field} />
      <div class="stepper">
        <button
          class="stepper__button"
          type="button"
          aria-label={ui.fields.decrease}
          aria-controls={`${id}-input`}
          disabled={current !== undefined && current <= min}
          onClick={() => move(-1)}
        >
          <Icon name="minus" />
        </button>
        <span class="stepper__value">
          <input
            class="stepper__input"
            id={`${id}-input`}
            type="text"
            inputMode="numeric"
            autocomplete="off"
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy(id, field, error)}
            value={draft.text}
            onInput={draft.onInput}
            onBlur={draft.commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                draft.commit();
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                move(1);
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                move(-1);
              }
            }}
          />
          {unit ? (
            <span class="stepper__unit" aria-hidden="true">
              {unit}
            </span>
          ) : null}
        </span>
        <button
          class="stepper__button"
          type="button"
          aria-label={ui.fields.increase}
          aria-controls={`${id}-input`}
          disabled={current !== undefined && current >= max}
          onClick={() => move(1)}
        >
          <Icon name="plus" />
        </button>
      </div>
      <ErrorText id={id} error={error} />
    </div>
  );
}

/* ------------------------------------------------------------ text inputs */

function TextField({
  field,
  value,
  error,
  onChange,
  kind,
}: FieldProps & { kind: 'postcode' | 'address' }): JSX.Element {
  const id = fieldDomId(field.id);
  const postcode = kind === 'postcode';
  return (
    <div class={cx('field', error && 'field--invalid')} id={id}>
      <label class="field__label" for={`${id}-input`}>
        {field.label}
        <Optional field={field} />
      </label>
      <Help id={id} field={field} />
      <input
        class={cx('input', postcode && 'input--postcode')}
        id={`${id}-input`}
        type="text"
        inputMode={postcode ? 'numeric' : 'text'}
        autocomplete={postcode ? 'postal-code' : 'street-address'}
        maxLength={postcode ? 5 : 300}
        placeholder={postcode ? ui.fields.postcodeExample : undefined}
        required={field.required}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy(id, field, error)}
        value={typeof value === 'string' ? value : ''}
        onInput={(event) => {
          const raw = event.currentTarget.value;
          const next = postcode ? raw.replace(/\D/g, '').slice(0, 5) : raw;
          if (next !== raw) event.currentTarget.value = next;
          onChange(next === '' ? undefined : next);
        }}
      />
      <ErrorText id={id} error={error} />
    </div>
  );
}

/**
 * Address with suggestions (ARIA 1.2 combobox). The typed text goes to the geocoding service only,
 * after a short pause and from 3 characters; a chosen suggestion also fills the postcode.
 * Without suggestions (offline, blocked, no answer), the field stays a plain text input.
 */
function AddressField({ field, value, error, onChange, onPostcode, addressSuggestions = true }: FieldProps): JSX.Element {
  const id = fieldDomId(field.id);
  const listId = `${id}-listbox`;
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [announce, setAnnounce] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);

  const cancel = (): void => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    request.current?.abort();
    request.current = null;
  };
  useEffect(() => cancel, []);

  const close = (): void => {
    setOpen(false);
    setActive(-1);
  };

  const search = (query: string): void => {
    cancel();
    if (!addressSuggestions || !addressSearchUrl(query)) {
      setSuggestions([]);
      close();
      return;
    }
    timer.current = setTimeout(() => {
      const controller = new AbortController();
      request.current = controller;
      void searchAddresses(query, { signal: controller.signal }).then((found) => {
        if (controller.signal.aborted) return;
        setSuggestions(found);
        setActive(-1);
        setOpen(found.length > 0);
        setAnnounce(ui.fields.addressCount(found.length));
      });
    }, ADDRESS_DEBOUNCE_MS);
  };

  const pick = (suggestion: AddressSuggestion): void => {
    cancel();
    onChange(suggestion.label);
    if (suggestion.postcode) onPostcode?.(suggestion.postcode);
    setSuggestions([]);
    close();
    setAnnounce('');
  };

  const move = (delta: number): void => {
    if (suggestions.length === 0) return;
    setOpen(true);
    setActive((current) => (current + delta + suggestions.length) % suggestions.length);
  };

  return (
    <div class={cx('field', 'field--address', error && 'field--invalid')} id={id}>
      <label class="field__label" for={`${id}-input`}>
        {field.label}
        <Optional field={field} />
      </label>
      <Help id={id} field={field} extra={addressSuggestions ? ui.fields.addressService : undefined} />
      <div class="combobox">
        <input
          class="input"
          id={`${id}-input`}
          type="text"
          role="combobox"
          inputMode="text"
          autocomplete="off"
          spellcheck={false}
          maxLength={300}
          required={field.required}
          aria-autocomplete="list"
          aria-expanded={open ? 'true' : 'false'}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? `${id}-option-${active}` : undefined}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
          value={typeof value === 'string' ? value : ''}
          onInput={(event) => {
            const next = event.currentTarget.value;
            onChange(next === '' ? undefined : next);
            search(next);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              if (suggestions.length > 0) event.preventDefault();
              move(1);
            } else if (event.key === 'ArrowUp') {
              if (suggestions.length > 0) event.preventDefault();
              move(-1);
            } else if (event.key === 'Enter') {
              const chosen = open && active >= 0 ? suggestions[active] : undefined;
              if (chosen) {
                event.preventDefault();
                pick(chosen);
              }
            } else if (event.key === 'Escape' && open) {
              event.preventDefault();
              close();
            }
          }}
          onBlur={close}
        />
        <ul class="combobox__list" id={listId} role="listbox" aria-label={ui.fields.addressSuggestions} hidden={!open}>
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.label}
              id={`${id}-option-${index}`}
              class={cx('combobox__option', index === active && 'is-active')}
              role="option"
              aria-selected={index === active ? 'true' : 'false'}
              // The input keeps the focus: the choice is made before its blur closes the list.
              onMouseDown={(event) => {
                event.preventDefault();
                pick(suggestion);
              }}
            >
              {suggestion.label}
            </li>
          ))}
        </ul>
      </div>
      <p class="sr-only" aria-live="polite">
        {announce}
      </p>
      <ErrorText id={id} error={error} />
    </div>
  );
}

function SelectField({ field, client, value, error, onChange }: FieldProps): JSX.Element {
  const id = fieldDomId(field.id);
  const options = resolveFieldOptions(field, client);
  return (
    <div class={cx('field', error && 'field--invalid')} id={id}>
      <label class="field__label" for={`${id}-input`}>
        {field.label}
        <Optional field={field} />
      </label>
      <Help id={id} field={field} />
      <select
        class="input input--select"
        id={`${id}-input`}
        required={field.required}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy(id, field, error)}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onChange(event.currentTarget.value === '' ? undefined : event.currentTarget.value)}
      >
        <option value="" disabled={field.required}>
          {ui.fields.selectPlaceholder}
        </option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <ErrorText id={id} error={error} />
    </div>
  );
}

/* ------------------------------------------------------------------ lists */

interface ListColumn {
  key: string;
  label: string;
  kind: 'text' | 'number';
}

/**
 * Editable list (`lines`: designation and quantity ; `rooms`: name and surface).
 * No trade of the current templates uses these types yet: the row shape is the simplest
 * one that a pricing module can read, and may be refined when such a module exists.
 */
function ListField({
  field,
  value,
  error,
  onChange,
  columns,
  addLabel,
  rowLabel,
}: FieldProps & { columns: [ListColumn, ListColumn]; addLabel: string; rowLabel: (index: number) => string }): JSX.Element {
  const id = fieldDomId(field.id);
  const rows: Record<string, unknown>[] = Array.isArray(value)
    ? value.filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null)
    : [];
  const update = (index: number, key: string, next: unknown): void =>
    onChange(rows.map((row, position) => (position === index ? { ...row, [key]: next } : row)));
  return (
    <Group id={id} field={field} error={error}>
      {rows.length === 0 ? <p class="list__empty">{ui.fields.listEmpty}</p> : null}
      <ul class="list">
        {rows.map((row, index) => (
          <li class="list__row" key={index}>
            <fieldset class="list__fields">
              <legend class="sr-only">{rowLabel(index + 1)}</legend>
              {columns.map((column) => {
                const cell = row[column.key];
                return (
                  <label class="list__cell" key={column.key}>
                    <span class="list__cell-label">{column.label}</span>
                    <input
                      class="input"
                      type="text"
                      inputMode={column.kind === 'number' ? 'decimal' : 'text'}
                      maxLength={column.kind === 'number' ? 8 : 80}
                      value={typeof cell === 'number' ? formatNumber(cell) : typeof cell === 'string' ? cell : ''}
                      onChange={(event) => {
                        const text = event.currentTarget.value;
                        update(index, column.key, column.kind === 'number' ? Math.max(0, parseFrenchNumber(text) ?? 0) : text);
                      }}
                    />
                  </label>
                );
              })}
            </fieldset>
            <button
              class="icon-button"
              type="button"
              aria-label={ui.fields.remove(rowLabel(index + 1))}
              onClick={() => onChange(rows.filter((_, position) => position !== index))}
            >
              <Icon name="trash" />
            </button>
          </li>
        ))}
      </ul>
      {field.maxItems !== undefined && rows.length >= field.maxItems ? null : (
        <button
          class="button button--secondary button--small"
          type="button"
          // A new row starts at the smallest accepted value (a room of at least `min` m²).
          onClick={() => onChange([...rows, { [columns[0].key]: '', [columns[1].key]: columns[1].kind === 'number' ? (field.min ?? 1) : '' }])}
        >
          <Icon name="plus" size={18} />
          {addLabel}
        </button>
      )}
    </Group>
  );
}

/* ---------------------------------------------------------------- renderer */

/** Renders a field of the template. Returns null for the `contact` type (rendered by the contact form). */
export function Field(props: FieldProps): JSX.Element | null {
  switch (props.field.type) {
    case 'cards':
      return <CardsField {...props} />;
    case 'color':
      return <CardsField {...props} variant="color" />;
    case 'cards-multi':
      return <CardsMultiField {...props} />;
    case 'toggle':
      return <ToggleField {...props} />;
    case 'slider':
      return <SliderField {...props} />;
    case 'stepper':
      return <StepperField {...props} />;
    case 'select':
      return <SelectField {...props} />;
    case 'postcode':
      return <TextField {...props} kind="postcode" />;
    case 'address':
      return <AddressField {...props} />;
    case 'lines':
      return (
        <ListField
          {...props}
          columns={[
            { key: 'label', label: ui.fields.lineLabel, kind: 'text' },
            { key: 'quantity', label: ui.fields.lineQuantity, kind: 'number' },
          ]}
          addLabel={ui.fields.addLine}
          rowLabel={ui.fields.lineNumber}
        />
      );
    case 'rooms':
      return (
        <ListField
          {...props}
          columns={[
            { key: 'name', label: ui.fields.roomName, kind: 'text' },
            { key: 'area', label: ui.fields.roomArea, kind: 'number' },
          ]}
          addLabel={ui.fields.addRoom}
          rowLabel={ui.fields.roomNumber}
        />
      );
    case 'contact':
      return null;
  }
}
