declare module 'virtual:e3d-client' {
  import type { ClientConfig, TradeTemplate } from '@e3d/core';

  /** Trade template of the client, validated at build time. */
  export const template: TradeTemplate;
  /** Client configuration, without what only the server needs. */
  export const client: ClientConfig;
  /** Public site key of the anti-robot widget. */
  export const turnstileSiteKey: string;
}

declare module '*.css';
