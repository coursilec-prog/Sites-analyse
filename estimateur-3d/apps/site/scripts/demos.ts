/** `pnpm --filter @e3d/site demos [--force]`: builds the demonstrations used by `dev`, `preview` and the tests. */
import config from '../site.config';
import { buildDemos } from '../tools/demos';
import { localParentOrigins } from '../tools/ports';

const ids = config.trades.flatMap((trade) => (trade.demo ? [trade.demo] : []));
const outputs = await buildDemos({ clientIds: ids, parentOrigins: localParentOrigins(), force: process.argv.includes('--force') });
for (const [id, dir] of outputs) console.log(`[site] ${id} : ${dir}`);
