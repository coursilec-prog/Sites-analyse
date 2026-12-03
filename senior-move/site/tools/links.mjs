// Vérifie les liens internes, les ancres et les fichiers référencés dans la sortie
// node tools/links.mjs [dossier]
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { redirects } from '../src/vercel.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || process.env.SM_OUT || join(root, 'dist');

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(out);
const html = files.filter((f) => f.endsWith('.html'));
const ids = new Map();
const route = (f) => {
  const r = '/' + f.slice(out.length + 1).replace(/\\/g, '/').replace(/\.html$/, '');
  return r === '/index' ? '/' : r;
};
for (const f of html) {
  const s = readFileSync(f, 'utf8');
  ids.set(route(f), new Set([...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
}
const redirected = (p) => redirects.some(([src]) => src === p || (src.includes(':') && p.startsWith(src.split(':')[0])));

let bad = 0, n = 0;
for (const f of html) {
  const s = readFileSync(f, 'utf8');
  const from = route(f);
  const refs = new Set();
  for (const m of s.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)) refs.add(m[1]);
  for (const m of s.matchAll(/\ssrcset="([^"]+)"/g)) for (const part of m[1].split(',')) refs.add(part.trim().split(/\s+/)[0]);
  for (const ref of refs) {
    if (/^(https?:|mailto:|tel:|data:|sms:)/.test(ref)) continue;
    n++;
    let [path, hash] = ref.split('#');
    path = path.split('?')[0];
    if (path === '') path = from;
    if (!path.startsWith('/')) { console.log(`${from} : lien relatif ${ref}`); bad++; continue; }
    if (ids.has(path)) {
      if (hash && !ids.get(path).has(hash)) { console.log(`${from} : ancre absente ${ref}`); bad++; }
      continue;
    }
    if (existsSync(join(out, decodeURI(path))) && statSync(join(out, decodeURI(path))).isFile()) continue;
    if (redirected(path)) continue;
    console.log(`${from} : cible absente ${ref}`);
    bad++;
  }
}
console.log(`${html.length} pages, ${n} références internes, ${bad} problème(s)`);
process.exit(bad ? 1 : 0);
