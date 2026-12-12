/**
 * Writes the JSON Schemas given to the model (`schemas/*.json`) from the valibot schemas that
 * validate its answers. A test checks that the committed files are up to date.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCHEMAS_DIR } from '../src/paths';
import { JSON_SCHEMAS } from '../src/llm/schemas';

for (const [name, schema] of Object.entries(JSON_SCHEMAS)) {
  writeFileSync(join(SCHEMAS_DIR, `${name}.json`), `${JSON.stringify(schema, null, 2)}\n`);
  console.log(`schemas/${name}.json`);
}
