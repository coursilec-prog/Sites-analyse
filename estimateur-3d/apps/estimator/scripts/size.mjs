#!/usr/bin/env node
// Measures the gzip weight of a built estimator and fails when a budget is exceeded.
// Usage: node scripts/size.mjs [dist folder]   (default: ./dist, after `pnpm build`)
// "Initial" is what index.html asks for (scripts and module preloads); every other script is
// loaded on demand, the 3D view among them.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const KB = 1024;
const INITIAL_JS_BUDGET = 80 * KB;
const LAZY_JS_BUDGET = 250 * KB;

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(process.argv[2] ?? join(here, '../dist'));
const indexPath = join(dist, 'index.html');
if (!existsSync(indexPath)) {
  console.error(`No build found in ${dist}: run "pnpm build" first.`);
  process.exit(2);
}

const html = readFileSync(indexPath, 'utf8');
const gzip = (file) => gzipSync(readFileSync(join(dist, file)), { level: 9 }).length;
const raw = (file) => readFileSync(join(dist, file)).length;
const kb = (bytes) => `${(bytes / KB).toFixed(1)} KB`;

const referenced = new Set([...html.matchAll(/(?:src|href)="\/?(assets\/[^"]+)"/g)].map((match) => match[1]));
const assets = readdirSync(join(dist, 'assets')).map((name) => `assets/${name}`);
const scripts = assets.filter((file) => file.endsWith('.js'));
const initial = scripts.filter((file) => referenced.has(file));
const lazy = scripts.filter((file) => !referenced.has(file));
const styles = assets.filter((file) => file.endsWith('.css'));

const rows = [];
const add = (kind, file) => rows.push({ kind, file, raw: raw(file), gzip: gzip(file) });
initial.forEach((file) => add('initial js', file));
lazy.forEach((file) => add('on demand js', file));
styles.forEach((file) => add('css', file));
add('html', 'index.html');
if (existsSync(join(dist, 'embed.js'))) add('embed script', 'embed.js');

const width = Math.max(...rows.map((row) => row.file.length));
for (const row of rows) {
  console.log(`${row.kind.padEnd(13)} ${row.file.padEnd(width)}  ${kb(row.raw).padStart(9)}  gzip ${kb(row.gzip).padStart(9)}`);
}

const sum = (kind) => rows.filter((row) => row.kind === kind).reduce((total, row) => total + row.gzip, 0);
const initialTotal = sum('initial js');
const lazyMax = Math.max(0, ...rows.filter((row) => row.kind === 'on demand js').map((row) => row.gzip));
console.log('');
console.log(`initial js, gzip        ${kb(initialTotal)} of ${kb(INITIAL_JS_BUDGET)}`);
console.log(`largest on demand, gzip ${kb(lazyMax)} of ${kb(LAZY_JS_BUDGET)}`);

if (initialTotal > INITIAL_JS_BUDGET || lazyMax > LAZY_JS_BUDGET) {
  console.error('Budget exceeded.');
  process.exit(1);
}
