// Measures the gzip size of the on-demand 3D chunk and of the light entry.
// 1. Builds the bench (a real app build: the 3D code must come out as a separate chunk).
// 2. Builds src/index.ts alone as a library, to weigh the light entry without the bench UI.
// Usage: node scripts/size.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { packageDir } from './bench-server.mjs';
import { squeezeGlsl } from './squeeze-glsl.mjs';

const BUDGET_3D = 250 * 1024;
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} Ko`;

function chunks(dir) {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.js'))
    .map((name) => {
      const code = readFileSync(resolve(dir, name));
      return { name, raw: code.length, gzip: gzipSync(code, { level: 9 }).length, three: code.includes('WebGLRenderer') };
    });
}

await build({ configFile: resolve(packageDir, 'vite.config.ts'), root: resolve(packageDir, 'dev'), logLevel: 'warn' });
await build({
  configFile: false,
  root: packageDir,
  logLevel: 'warn',
  plugins: [squeezeGlsl()],
  build: {
    outDir: 'dist/lib',
    emptyOutDir: true,
    target: 'es2022',
    lib: { entry: resolve(packageDir, 'src/index.ts'), formats: ['es'], fileName: 'index' },
  },
});

let failed = false;
for (const [label, dir] of [['Banc (application)', 'dist/bench/assets'], ['Bibliothèque (src/index.ts)', 'dist/lib']]) {
  console.log(`\n${label}`);
  const list = chunks(resolve(packageDir, dir));
  for (const c of list) console.log(`  ${c.three ? '3D    ' : 'léger '} ${c.name.padEnd(28)} ${kb(c.raw).padStart(10)} brut  ${kb(c.gzip).padStart(9)} gzip`);
  const heavy = list.filter((c) => c.three).reduce((sum, c) => sum + c.gzip, 0);
  const light = list.filter((c) => !c.three).reduce((sum, c) => sum + c.gzip, 0);
  console.log(`  → chunk 3D : ${kb(heavy)} gzip (budget 250 Ko) ; reste : ${kb(light)} gzip`);
  if (heavy > BUDGET_3D || list.filter((c) => c.three).length === 0) failed = true;
  if (list.filter((c) => !c.three).length === 0) failed = true; // three must not leak into the entry
}
process.exit(failed ? 1 : 0);
