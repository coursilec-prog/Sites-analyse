/**
 * `pnpm --filter @e3d/site dev`: builds a draft into `node_modules/.cache/e3d-site-dev`, serves it
 * with the demonstrations, and starts again on every change (`tsx watch`).
 */
import { join } from 'node:path';
import config from '../site.config';
import { buildSite, writeSite } from '../src/build';
import { siteRoot } from '../tools/demos';
import { PORTS } from '../tools/ports';
import { startLocalServers } from '../tools/serve';
import { localDemos } from './serve-common';

const siteDir = join(siteRoot, 'node_modules/.cache/e3d-site-dev');
const demos = await localDemos();
writeSite(await buildSite(config, { mode: 'draft', demos: { kind: 'local', port: PORTS.devDemos } }), siteDir);
const servers = await startLocalServers({
  siteDir,
  sitePort: PORTS.dev,
  demoPort: PORTS.devDemos,
  demos,
  onContact: (outcome) => console.log(`[site] formulaire (simulé, rien n’est envoyé) : ${outcome.accepted ? 'accepté' : `refusé (${outcome.errors.join(', ')})`}`),
});
console.log(`[site] ${servers.siteUrl}/ (reconstruit à chaque modification)`);
const stop = async (): Promise<void> => {
  await servers.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
