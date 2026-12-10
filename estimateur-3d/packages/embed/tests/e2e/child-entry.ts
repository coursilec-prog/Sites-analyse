/** Entry of the test estimator page: the real child code, bundled for the browser by the e2e test. */
import { emitEmbedEvent, initEmbedChild } from '../../src/index';

declare global {
  interface Window {
    __ALLOWED__?: string[];
    __embed?: { handle: ReturnType<typeof initEmbedChild>; emitEmbedEvent: typeof emitEmbedEvent };
  }
}

const handle = initEmbedChild({ allowedParentOrigins: window.__ALLOWED__ ?? [] });
window.__embed = { handle, emitEmbedEvent };
