/**
 * `pnpm --filter @e3d/site build`: draft of the site in `dist/`, demonstrations taken from the
 * local demonstration server (`pnpm --filter @e3d/site preview` serves both).
 * `pnpm --filter @e3d/site build:production`: the site to publish, demonstrations at their public
 * addresses (`demos.urls`). Refused while anything is undecided: the list is printed.
 */
import { join } from 'node:path';
import config from '../site.config';
import { buildSite, ProductionBlockedError, sizeReport, writeSite } from '../src/build';
import { PORTS } from '../tools/ports';
import { siteRoot } from '../tools/demos';

const production = process.argv.includes('--production');
const outDir = join(siteRoot, 'dist');

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
}

try {
  const site = await buildSite(config, {
    mode: production ? 'production' : 'draft',
    demos: production ? { kind: 'config' } : { kind: 'local', port: PORTS.devDemos },
  });
  writeSite(site, outDir);
  console.log(`[site] ${production ? 'production' : 'brouillon'} : ${site.pages.length} pages dans ${outDir}`);
  for (const row of sizeReport(site)) {
    console.log(`  ${row.path.padEnd(28)} HTML ${kb(row.html).padStart(9)}, compressé ${kb(row.htmlGzip).padStart(8)} + fichiers ${kb(row.assetsGzip)}`);
  }
  for (const note of site.notes) console.log(`  métier ${note}`);
  if (!production && site.blockers.length > 0) {
    console.log(`[site] ${site.blockers.length} point(s) bloquent encore le build de production :`);
    for (const blocker of site.blockers) console.log(`  - ${blocker}`);
  }
} catch (error) {
  if (error instanceof ProductionBlockedError) {
    console.error(`[site] ${error.message}`);
    process.exit(1);
  }
  throw error;
}
