/**
 * Child side, imported by the estimator app. In embed mode (`?embed=1` inside a frame) it reports
 * the height of the document to the parent page, only towards an allowed origin and never to `'*'`.
 */
import {
  type EmbedEventDetail,
  type EmbedEventName,
  EMBED_EVENTS,
  HELLO_MESSAGE,
  matchOrigin,
  originOf,
  pickParentOrigin,
  RESIZE_MESSAGE,
  scrubDetail,
} from './protocol';

export interface EmbedChildOptions {
  /**
   * Origins allowed to embed the estimator: `ClientConfig.domain.embedOrigins`.
   * Exact origins (`https://www.client.fr`) or host wildcards (`https://*.filesusr.com`).
   */
  allowedParentOrigins: readonly string[];
  /** Height to report, in CSS pixels. Default: height of the root element. */
  measure?: () => number;
  /** Window to run in. Default: the global `window`. */
  win?: Window;
}

export interface EmbedChildHandle {
  /** True when the page runs in embed mode. */
  readonly embedded: boolean;
  /** Origin of the parent once it is known and allowed, else null: nothing is sent before that. */
  parentOrigin(): string | null;
  /** Measures and reports the height now (after a change `ResizeObserver` cannot see). */
  refresh(): void;
  /** Stops observing and listening. */
  destroy(): void;
}

interface ChildState {
  win: Window;
  parentOrigin: string | null;
  queue: { type: EmbedEventName; detail: EmbedEventDetail }[];
}

const MAX_QUEUED_EVENTS = 20;
const INERT: EmbedChildHandle = { embedded: false, parentOrigin: () => null, refresh: () => undefined, destroy: () => undefined };

let state: ChildState | null = null;

/** Embed mode: `?embed=1` in the URL, inside a frame. */
export function isEmbedded(win: Window = window): boolean {
  try {
    return win.parent !== win && new URLSearchParams(win.location.search).get('embed') === '1';
  } catch {
    return false;
  }
}

/**
 * Call once, early in the app entry. Outside embed mode it does nothing.
 *
 * In embed mode it sets `data-embed="1"` on `<html>`, forces `height: auto` on `<html>` and `<body>`
 * (a `100vh` layout can never shrink inside an auto-sized iframe), then reports the height on every
 * change. The parent origin comes from `location.ancestorOrigins`, the referrer, or the hello sent by
 * `embed.js`; it is used only if it is in `allowedParentOrigins`.
 */
export function initEmbedChild(options: EmbedChildOptions): EmbedChildHandle {
  const win = options.win ?? window;
  if (!isEmbedded(win)) return INERT;

  const doc = win.document;
  const root = doc.documentElement;
  const allowed = options.allowedParentOrigins;
  const current: ChildState = {
    win,
    parentOrigin: pickParentOrigin([win.location.ancestorOrigins?.[0], originOf(doc.referrer)], allowed),
    queue: state?.win === win ? state.queue : [],
  };
  state = current;

  const autoHeight = (element: HTMLElement | null): void => {
    element?.style.setProperty('height', 'auto', 'important');
    element?.style.setProperty('min-height', '0', 'important');
  };
  root.setAttribute('data-embed', '1');
  autoHeight(root);
  autoHeight(doc.body);

  const measure = options.measure ?? ((): number => root.getBoundingClientRect().height);
  let lastHeight = -1;
  let frame = 0;

  const report = (force: boolean): void => {
    if (!current.parentOrigin) return;
    const height = Math.ceil(measure());
    if (!Number.isFinite(height) || height <= 0 || (!force && height === lastHeight)) return;
    lastHeight = height;
    win.parent.postMessage({ type: RESIZE_MESSAGE, height }, current.parentOrigin);
  };
  const flush = (): void => {
    if (!current.parentOrigin) return;
    for (const event of current.queue.splice(0)) win.parent.postMessage(event, current.parentOrigin);
  };
  const schedule = (): void => {
    if (frame) return;
    frame = win.requestAnimationFrame(() => {
      frame = 0;
      report(false);
    });
  };

  const onMessage = (event: MessageEvent): void => {
    const data: unknown = event.data;
    if (event.source !== win.parent || typeof data !== 'object' || data === null) return;
    if ((data as { type?: unknown }).type !== HELLO_MESSAGE || !matchOrigin(event.origin, allowed)) return;
    // `embed.js` is listening on the other side: its origin is authoritative.
    current.parentOrigin = event.origin;
    // The iframe now follows the content: an inner scrollbar would only flicker on every change.
    root.style.setProperty('overflow-y', 'hidden');
    report(true);
    flush();
  };
  const onReady = (): void => {
    autoHeight(doc.body);
    if (doc.body) observer?.observe(doc.body);
    schedule();
  };

  const Observer = (win as Window & typeof globalThis).ResizeObserver;
  const observer = typeof Observer === 'function' ? new Observer(schedule) : null;
  observer?.observe(root);
  if (doc.body) observer?.observe(doc.body);
  win.addEventListener('message', onMessage);
  win.addEventListener('load', onReady);
  doc.addEventListener('DOMContentLoaded', onReady);
  report(true);

  return {
    embedded: true,
    parentOrigin: () => current.parentOrigin,
    refresh: () => report(true),
    destroy: () => {
      observer?.disconnect();
      if (frame) win.cancelAnimationFrame(frame);
      win.removeEventListener('message', onMessage);
      win.removeEventListener('load', onReady);
      doc.removeEventListener('DOMContentLoaded', onReady);
      if (state === current) state = null;
    },
  };
}

/**
 * Optional analytics event for the host site, relayed by `embed.js` as a `CustomEvent` on the target
 * element. `detail` must not hold personal data: only flat primitive values are kept, and any string
 * that looks like an email address or a phone number is dropped.
 * Returns true when the event was sent or queued until the parent is known.
 */
export function emitEmbedEvent(name: EmbedEventName, detail: EmbedEventDetail = {}): boolean {
  if (!state || !EMBED_EVENTS.includes(name)) return false;
  const message = { type: name, detail: scrubDetail(detail) };
  if (state.parentOrigin) {
    state.win.parent.postMessage(message, state.parentOrigin);
    return true;
  }
  if (state.queue.length >= MAX_QUEUED_EVENTS) return false;
  state.queue.push(message);
  return true;
}
