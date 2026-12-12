/**
 * Pieces of a prospect demonstration: a mock-up of the estimator for a company that did not ask for
 * it. A permanent banner says so above everything, the prices carry their label, the form sends
 * nothing, the footer replaces the legal facts of a client, and past its date the page only says
 * that the demonstration has expired. Never reached through a client configuration: the page turns
 * it on with the `demo` property of `EstimatorApp`.
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { ui } from '../strings';
import { Icon } from './icons';

export interface DemoMode {
  /** Text of the permanent banner: a mock-up made without the company, with example prices. */
  banner: string;
  /** Label of every price shown (« prix d'exemple »). */
  priceLabel: string;
  /** Who made the mock-up (identity and address), shown in the footer. */
  editor?: string | undefined;
}

/** First letter in upper case: « prix d'exemple » becomes « Prix d'exemple ». */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The banner stays at the top of the screen while the page scrolls, and nothing closes it. Its
 * height is given to the page (`--e3d-demo-banner`) so that the sticky 3D view sits below it.
 */
export function DemoBanner({ text }: { text: string }): JSX.Element {
  const banner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = banner.current;
    const app = element?.closest<HTMLElement>('.app');
    if (!element || !app) return undefined;
    const update = (): void => app.style.setProperty('--e3d-demo-banner', `${element.offsetHeight}px`);
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div class="demo-banner" ref={banner} role="note" aria-label={ui.demo.bannerLabel} data-testid="demo-banner">
      <Icon name="info" size={18} />
      <p>{text}</p>
    </div>
  );
}

export function PriceTag({ label }: { label: string | undefined }): JSX.Element | null {
  if (!label) return null;
  return (
    <span class="price-tag" data-testid="price-tag">
      {capitalize(label)}
    </span>
  );
}

export function DemoFooter({ editor }: { editor?: string | undefined }): JSX.Element {
  return (
    <footer class="footer footer--demo">
      <p>{ui.demo.footer}</p>
      {editor ? <p>{ui.demo.editor(editor)}</p> : null}
    </footer>
  );
}

/** Shown instead of the estimator once the demonstration has expired. */
export function DemoExpired(): JSX.Element {
  return (
    <main class="demo-expired" data-testid="demo-expired">
      <h1 class="demo-expired__title">{ui.demo.expiredTitle}</h1>
      <p>{ui.demo.expiredText}</p>
    </main>
  );
}
