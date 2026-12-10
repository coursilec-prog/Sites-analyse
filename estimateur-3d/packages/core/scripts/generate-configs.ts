/**
 * Écrit les templates de la famille Extérieur et leurs configs de démonstration.
 *   pnpm --filter @e3d/core configs:generate
 * Les fichiers JSON de `configs/` sont ceux que lit le runtime ; ce script en est la source,
 * et un test vérifie que les deux ne divergent pas (`tests/configs.test.ts`).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatedConfigs } from './templates/index';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../configs');

for (const [relativePath, content] of Object.entries(generatedConfigs())) {
  const target = resolve(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, 'utf8');
  console.log(`écrit : configs/${relativePath}`);
}
