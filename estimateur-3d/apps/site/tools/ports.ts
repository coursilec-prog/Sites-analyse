/**
 * Local ports of the sales site: 5360 to 5369, shifted by `E3D_PORT_OFFSET` so that several
 * checkouts can run side by side. Every demonstration is served by ONE server, one host name
 * per demonstration (`demo-pergola.localhost`), so that the list of trades can grow without
 * taking more ports: `embed.js` needs one origin per demonstration.
 */
export const PORT_OFFSET = Number(process.env.E3D_PORT_OFFSET ?? 0);

export const PORTS = {
  /** Site, `pnpm dev` and `pnpm preview`. */
  dev: 5360 + PORT_OFFSET,
  /** Demonstrations of `pnpm dev` and `pnpm preview`. */
  devDemos: 5361 + PORT_OFFSET,
  /** Site built for the end-to-end tests. */
  e2e: 5364 + PORT_OFFSET,
  /** Demonstrations of the end-to-end tests. */
  e2eDemos: 5365 + PORT_OFFSET,
} as const;

/** Origins a local page of the site may be opened from. */
export function siteOrigins(port: number): string[] {
  return [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
}

/** Origin of a demonstration on the local demonstration server. Chromium resolves `*.localhost` to the loopback. */
export function localDemoOrigin(clientId: string, port: number): string {
  return `http://${clientId}.localhost:${port}`;
}

/** Every local page origin a demonstration must accept as parent (`domain.embedOrigins`). */
export function localParentOrigins(): string[] {
  return [...siteOrigins(PORTS.dev), ...siteOrigins(PORTS.e2e)];
}
