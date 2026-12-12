/**
 * Builds the demonstrations (real estimator builds, cached) and a draft of the site whose demos
 * come from the local demonstration server, then serves both for the whole suite.
 * `E3D_E2E_SKIP_BUILD=1` reuses the last build of the site.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import siteConfig from '../site.config';
import { buildSite, writeSite } from '../src/build';
import { buildDemos } from '../tools/demos';
import { localParentOrigins, PORTS } from '../tools/ports';
import { startLocalServers } from '../tools/serve';
import { e2eDist } from './helpers';

export default async function setup(): Promise<() => Promise<void>> {
  const ids = siteConfig.trades.flatMap((trade) => (trade.demo ? [trade.demo] : []));
  const demos = await buildDemos({ clientIds: ids, parentOrigins: localParentOrigins(), log: () => undefined });
  if (!(process.env.E3D_E2E_SKIP_BUILD === '1' && existsSync(join(e2eDist, 'index.html')))) {
    writeSite(await buildSite(siteConfig, { mode: 'draft', demos: { kind: 'local', port: PORTS.e2eDemos } }), e2eDist);
  }
  const servers = await startLocalServers({ siteDir: e2eDist, sitePort: PORTS.e2e, demoPort: PORTS.e2eDemos, demos });
  return () => servers.stop();
}
