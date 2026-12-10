/**
 * `pnpm --filter @e3d/site preview`: serves `dist/` (run `build` first) and the demonstrations,
 * like Pages would. Ctrl+C stops both servers.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { siteRoot } from '../tools/demos';
import { PORTS } from '../tools/ports';
import { startLocalServers } from '../tools/serve';
import { localDemos } from './serve-common';

const siteDir = join(siteRoot, 'dist');
if (!existsSync(join(siteDir, 'index.html'))) {
  console.error('[site] dist/ est vide : lancez d’abord pnpm --filter @e3d/site build');
  process.exit(1);
}
const servers = await startLocalServers({
  siteDir,
  sitePort: PORTS.dev,
  demoPort: PORTS.devDemos,
  demos: await localDemos(),
  onContact: (outcome) => console.log(`[site] formulaire (simulé, rien n’est envoyé) : ${outcome.accepted ? 'accepté' : `refusé (${outcome.errors.join(', ')})`}`),
});
console.log(`[site] ${servers.siteUrl}/`);
const stop = async (): Promise<void> => {
  await servers.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
