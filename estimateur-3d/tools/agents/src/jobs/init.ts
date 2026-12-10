import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { assertPrivateDir, resolveLocations } from '../paths';
import type { JobDefinition } from './types';

/** Creates the data layout and the database, and says where the local settings go. */
export const initJob: JobDefinition = {
  name: 'init',
  summary: 'Crée l’arborescence de données et la base locale, et indique où placer la configuration locale.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const { configDir } = resolveLocations(ctx.mode);
    assertPrivateDir(configDir);
    mkdirSync(configDir, { recursive: true });
    const missing = ['agents', 'sender'].filter((name) => !existsSync(join(configDir, `${name}.json`)));
    ctx.log(`Données : ${ctx.store.root}`);
    ctx.log(`Base : ${ctx.store.databaseFile}`);
    ctx.log(`Configuration locale : ${configDir}`);
    for (const name of missing) {
      ctx.log(`  ${name}.json absent : copiez tools/agents/config/${name}.example.json et remplacez les valeurs fictives (requis en mode réel).`);
    }
    return { status: 'ok', summary: missing.length === 0 ? 'Configuration locale présente.' : `${missing.length} fichier(s) de configuration à créer.` };
  },
};
