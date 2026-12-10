/**
 * Cloudflare Turnstile, loaded on demand: the script is requested only when the contact form
 * is displayed. It is the only third party the estimator ever calls.
 */

export const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileRenderOptions {
  sitekey: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
  language: string;
  size: 'flexible';
  theme: 'light';
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string | null | undefined;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadScript(doc: Document): Promise<TurnstileApi> {
  const win = doc.defaultView;
  if (!win) return Promise.reject(new Error('turnstile: no window'));
  if (win.turnstile) return Promise.resolve(win.turnstile);
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (win.turnstile) resolve(win.turnstile);
      else reject(new Error('turnstile: script loaded without API'));
    };
    script.onerror = () => reject(new Error('turnstile: script blocked or unreachable'));
    doc.head.append(script);
  });
  // A failed load can be retried: the next call starts again from scratch.
  scriptPromise.catch(() => {
    scriptPromise = null;
  });
  return scriptPromise;
}

export type TurnstileStatus = 'loading' | 'ready' | 'verified' | 'error';

export interface TurnstileWidget {
  /** Resolves with a token, waiting for the challenge if needed. Rejects after `timeoutMs` or on error. */
  token(timeoutMs?: number): Promise<string>;
  /** Asks for a fresh token: a token can only be verified once by the server. */
  reset(): void;
  destroy(): void;
}

/**
 * Renders the widget in `container`. `onStatus` follows the life of the widget
 * (`error`: script blocked, or challenge failed).
 */
export function mountTurnstile(
  container: HTMLElement,
  siteKey: string,
  onStatus: (status: TurnstileStatus) => void,
): TurnstileWidget {
  let api: TurnstileApi | null = null;
  let widgetId: string | null = null;
  let current: string | null = null;
  let destroyed = false;
  let failed = false;
  let waiters: { resolve: (token: string) => void; reject: (error: Error) => void }[] = [];

  const settle = (token: string | null, error?: Error): void => {
    const pending = waiters;
    waiters = [];
    for (const waiter of pending) {
      if (token !== null) waiter.resolve(token);
      else waiter.reject(error ?? new Error('turnstile: no token'));
    }
  };

  onStatus('loading');
  loadScript(container.ownerDocument)
    .then((loaded) => {
      if (destroyed) return;
      api = loaded;
      const id = loaded.render(container, {
        sitekey: siteKey,
        language: 'fr',
        size: 'flexible',
        theme: 'light',
        callback: (token) => {
          current = token;
          failed = false;
          onStatus('verified');
          settle(token);
        },
        'expired-callback': () => {
          current = null;
          onStatus('ready');
        },
        'error-callback': () => {
          current = null;
          failed = true;
          onStatus('error');
          settle(null, new Error('turnstile: challenge failed'));
        },
      });
      widgetId = typeof id === 'string' ? id : null;
      if (current === null && !failed) onStatus('ready');
    })
    .catch((error: unknown) => {
      if (destroyed) return;
      failed = true;
      onStatus('error');
      settle(null, error instanceof Error ? error : new Error('turnstile: unavailable'));
    });

  return {
    token(timeoutMs = 15_000) {
      if (current !== null) return Promise.resolve(current);
      if (failed) return Promise.reject(new Error('turnstile: unavailable'));
      return new Promise<string>((resolve, reject) => {
        const waiter = { resolve, reject };
        waiters.push(waiter);
        setTimeout(() => {
          const index = waiters.indexOf(waiter);
          if (index >= 0) {
            waiters.splice(index, 1);
            reject(new Error('turnstile: timeout'));
          }
        }, timeoutMs);
      });
    },
    reset() {
      current = null;
      if (api && widgetId !== null) {
        failed = false;
        onStatus('ready');
        api.reset(widgetId);
      }
    },
    destroy() {
      destroyed = true;
      settle(null, new Error('turnstile: destroyed'));
      if (api && widgetId !== null) {
        try {
          api.remove(widgetId);
        } catch {
          // The widget may already be gone with its container.
        }
      }
    },
  };
}
