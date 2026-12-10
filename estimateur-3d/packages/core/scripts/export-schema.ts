/**
 * Exporte le JSON Schema de `ClientConfig` pour l'agent de génération de config.
 *   pnpm --filter @e3d/core schema:export
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clientConfigJsonSchema } from '../src/validate';

const target = resolve(dirname(fileURLToPath(import.meta.url)), '../../../configs/schema/client-config.schema.json');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(clientConfigJsonSchema(), null, 2)}\n`, 'utf8');
console.log('écrit : configs/schema/client-config.schema.json');
