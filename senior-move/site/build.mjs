// Générateur statique sans dépendance
// node build.mjs            → construit tout dans dist/ (ou dans SM_OUT)
import { mkdirSync, writeFileSync, rmSync, cpSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { layout } from './src/lib.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.SM_OUT || join(root, 'dist');
const t0 = Date.now();

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true });

const pages = [];
const dir = join(root, 'src', 'pages');
for (const f of readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort()) {
  try {
    const mod = await import(pathToFileURL(join(dir, f)).href);
    for (const p of await mod.pages()) pages.push(p);
  } catch (e) {
    console.log(`Module ignoré (erreur) : ${f} → ${e.message}`);
  }
}

// Contrôle éditorial : aucun point ni tiret dans les textes affichés
// (hors pages juridiques reprises telles quelles, et hors adresse mail)
const visible = (html) =>
  html
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/contact@seniormove\.fr/g, ' ');
const issues = [];

for (const p of pages) {
  const html = layout(p);
  const file = p.path === '/' ? 'index.html' : p.path === '/404' ? '404.html' : `${p.path.slice(1)}.html`;
  mkdirSync(dirname(join(out, file)), { recursive: true });
  writeFileSync(join(out, file), html);
  if (!p.legal) {
    const txt = visible(html);
    const bad = txt.match(/[^\s]*[.\-–—…][^\s]*/g);
    if (bad) issues.push(`${p.path} : ${[...new Set(bad)].slice(0, 12).join('  ')}`);
  }
}

writeFileSync(join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log(`${pages.length} pages en ${Date.now() - t0} ms → ${out}`);
if (issues.length) {
  console.log('\nPoints ou tirets à retirer :');
  for (const i of issues) console.log('  ' + i);
  if (process.env.SM_STRICT) process.exit(1);
}
if (!existsSync(join(out, '404.html'))) console.log('Attention : pas de page 404');
