/**
 * Child-side API for the estimator app, plus the shared protocol.
 * The loader for host sites is not exported from here: it is built to `dist/embed.js` (`pnpm build`).
 */
export { initEmbedChild, emitEmbedEvent, isEmbedded } from './child';
export type { EmbedChildOptions, EmbedChildHandle } from './child';
export {
  RESIZE_MESSAGE,
  HELLO_MESSAGE,
  EMBED_EVENTS,
  DEFAULT_MIN_HEIGHT,
  MAX_HEIGHT,
  matchOrigin,
  readResizeHeight,
  readEmbedEvent,
  sanitizeDetail,
  scrubDetail,
  parseMinHeight,
} from './protocol';
export type { EmbedEventName, EmbedEventDetail, ResizeMessage, EmbedEventMessage } from './protocol';
