declare module 'virtual:e3d-client' {
  import type { ClientConfig, TradeTemplate } from '@e3d/core';

  /** Trade template of the client, validated at build time. */
  export const template: TradeTemplate;
  /** Client configuration, without what only the server needs. */
  export const client: ClientConfig;
  /** Public site key of the anti-robot widget (empty in a prospect demonstration). */
  export const turnstileSiteKey: string;
  /** Prospect demonstration (build/prospect-demo.ts), or null for a client. */
  export const demo: { banner: string; priceLabel: string; expiresAt: string; editor: string | null } | null;
}

declare module '*.css';
