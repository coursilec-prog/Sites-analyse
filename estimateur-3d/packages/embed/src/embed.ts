/**
 * `embed.js`: loader for host sites (Wix, WordPress, Webflow, Shopify…). Standalone, no dependency.
 *
 *   <div id="estimateur"></div>
 *   <script src="https://estimation.client.fr/embed.js" data-target="#estimateur" async></script>
 *
 * It injects an iframe pointing to the origin this script was loaded from, and resizes it on
 * `{ type: 'e3d:resize', height }` messages that come from that exact origin AND from that iframe.
 * Any other message is ignored. A problem here must never break the host page.
 */
import { HELLO_MESSAGE, parseMinHeight, readEmbedEvent, readResizeHeight } from './protocol';

const MARK = 'data-e3d-embed';
const DEFAULT_TARGET = '#estimateur';
const DEFAULT_TITLE = 'Estimateur de prix en ligne';
/** The child may start listening after the iframe `load` event: the hello is repeated for a few seconds. */
const HELLO_RETRIES = 12;
const HELLO_INTERVAL_MS = 500;

function mount(script: HTMLScriptElement, origin: string, target: Element): void {
  // Included twice for the same target: the first inclusion wins.
  if (target.hasAttribute(MARK)) return;
  target.setAttribute(MARK, '1');

  const minHeight = parseMinHeight(script.getAttribute('data-min-height'));
  const iframe = document.createElement('iframe');
  iframe.src = `${origin}/?embed=1`;
  iframe.title = script.getAttribute('data-title') || DEFAULT_TITLE;
  iframe.setAttribute('loading', 'lazy');
  iframe.style.cssText = `display:block;width:100%;border:0;min-height:${minHeight}px;height:${minHeight}px`;

  let answered = false;
  window.addEventListener('message', (event: MessageEvent) => {
    // Strict: same origin as the script, and the very window of the iframe injected here.
    if (event.origin !== origin || event.source !== iframe.contentWindow) return;
    const height = readResizeHeight(event.data, minHeight);
    if (height !== null) {
      answered = true;
      iframe.style.height = `${height}px`;
      return;
    }
    const custom = readEmbedEvent(event.data);
    if (custom) {
      answered = true;
      target.dispatchEvent(new CustomEvent(custom.type, { detail: custom.detail, bubbles: true }));
    }
  });

  iframe.addEventListener('load', () => {
    let attempts = 0;
    const hello = (): void => {
      if (answered || attempts++ >= HELLO_RETRIES || !iframe.contentWindow) return;
      // Exact target origin: if the iframe was navigated elsewhere, the browser drops the message.
      iframe.contentWindow.postMessage({ type: HELLO_MESSAGE }, origin);
      setTimeout(hello, HELLO_INTERVAL_MS);
    };
    answered = false;
    hello();
  });

  target.appendChild(iframe);
}

function boot(): void {
  // Only valid while the script runs, also for `async`; null in a module, where this loader is not meant to be.
  const script = document.currentScript as HTMLScriptElement | null;
  if (!script || !script.src) return;
  const origin = new URL(script.src, location.href).origin;
  const selector = script.getAttribute('data-target') || DEFAULT_TARGET;

  const tryMount = (): boolean => {
    const target = document.querySelector(selector);
    if (target) mount(script, origin, target);
    return target !== null;
  };
  const giveUp = (): void => {
    console.warn(`[e3d] Estimateur non affiché : élément « ${selector} » introuvable sur cette page.`);
  };

  if (tryMount()) return;
  if (document.readyState === 'loading') {
    // An `async` script can run before its target is parsed.
    document.addEventListener('DOMContentLoaded', () => {
      try {
        if (!tryMount()) giveUp();
      } catch {
        giveUp();
      }
    });
  } else {
    giveUp();
  }
}

try {
  boot();
} catch {
  // Invalid selector, exotic environment: stay silent rather than break the host page.
  console.warn('[e3d] Estimateur non affiché : intégration invalide.');
}
