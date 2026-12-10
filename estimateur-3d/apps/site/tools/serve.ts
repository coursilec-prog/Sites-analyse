/**
 * Local servers of the site: one for the site itself (with the stand-in contact endpoint), one
 * for every demonstration, each on its own host name (`demo-pergola.localhost`), as `embed.js`
 * needs one origin per demonstration.
 */
import type { Server } from 'node:http';
import { createContactApi, type ContactOutcome } from './contact-api';
import { siteOrigins } from './ports';
import { startStaticServer, stopServer } from './static-server';

export interface LocalServers {
  siteUrl: string;
  stop(): Promise<void>;
}

export async function startLocalServers(options: {
  siteDir: string;
  sitePort: number;
  demoPort: number;
  demos: ReadonlyMap<string, string>;
  onContact?: (outcome: ContactOutcome) => void;
}): Promise<LocalServers> {
  const servers: Server[] = [];
  try {
    servers.push(
      await startStaticServer({
        port: options.demoPort,
        rootFor: (hostname) => {
          const match = /^([a-z0-9-]+)\.localhost$/.exec(hostname);
          return match ? (options.demos.get(match[1]!) ?? null) : null;
        },
      }),
    );
    servers.push(
      await startStaticServer({
        port: options.sitePort,
        rootFor: (hostname) => (hostname === '127.0.0.1' || hostname === 'localhost' ? options.siteDir : null),
        api: { '/api/contact': createContactApi(options.onContact) },
      }),
    );
  } catch (error) {
    await Promise.all(servers.map(stopServer));
    throw error;
  }
  return {
    siteUrl: siteOrigins(options.sitePort)[0]!,
    stop: async () => {
      await Promise.all(servers.map(stopServer));
    },
  };
}
