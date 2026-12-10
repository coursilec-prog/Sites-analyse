#!/usr/bin/env node
// Échoue si une chaîne interdite (banned-claims.txt) apparaît dans un fichier servi.
// Usage : node tools/lint/banned-claims.mjs [chemins...]
// Sans argument : apps/, packages/*/src, configs/ et tools/ (sauf tools/lint) du monorepo.
// Les outils écrivent des emails, des fiches de remise et des démos : ils sont lus aussi.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const LIST = join(HERE, 'banned-claims.txt');
const IGNORE_PRAGMA = 'banned-claims: ignore-file';
const TEXT_EXT = new Set([
  '.html', '.htm', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.css', '.json',
  '.md', '.txt', '.svg', '.xml', '.webmanifest',
]);
const SKIP_DIRS = new Set(['node_modules', '.git', 'coverage', '.wrangler', '.vite', '.cache', 'shots']);
const ENTITIES = { '&nbsp;': ' ', '&#160;': ' ', '&#8239;': ' ', '&rsquo;': "'", '&#39;': "'", '&#x27;': "'", '&apos;': "'", '&amp;': '&', '&times;': '×', '&plus;': '+', '&euro;': '€', '&middot;': '·' };

/** Met un texte sous une forme comparable : casse, espaces, apostrophes, entités HTML. */
export function normalize(text) {
  return text
    .replace(/&[a-z#0-9]+;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m)
    .replace(/[    ]/g, ' ')
    .replace(/[’‘ʼ]/g, "'")
    .replace(/[ \t]+/g, ' ')
    .toLowerCase();
}

/** Lit la liste et renvoie des motifs prêts à tester sur un texte normalisé. */
export function loadPatterns(listText) {
  const patterns = [];
  for (const raw of listText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('re:')) {
      patterns.push({ label: line, regex: new RegExp(normalize(line.slice(3)), 'iu') });
    } else {
      const needle = normalize(line);
      patterns.push({ label: line, test: (t) => t.indexOf(needle) });
    }
  }
  return patterns;
}

/** Renvoie les occurrences interdites d'un texte : [{ label, line, excerpt }]. */
export function scanText(text, patterns) {
  const head = text.split(/\r?\n/, 5).join('\n');
  if (head.includes(IGNORE_PRAGMA)) return [];
  const hits = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((rawLine, i) => {
    const line = normalize(rawLine);
    for (const p of patterns) {
      const at = p.regex ? line.search(p.regex) : p.test(line);
      if (at >= 0) {
        hits.push({ label: p.label, line: i + 1, excerpt: rawLine.trim().slice(Math.max(0, at - 30), at + 90) });
      }
    }
  });
  return hits;
}

function* walk(path) {
  const st = statSync(path);
  if (st.isFile()) { yield path; return; }
  for (const name of readdirSync(path)) {
    if (SKIP_DIRS.has(name)) continue;
    yield* walk(join(path, name));
  }
}

function isScannable(file) {
  if (!TEXT_EXT.has(extname(file))) return false;
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(file)) return false;
  if (file.split(/[\\/]/).includes('tests')) return false;
  if (resolve(file) === LIST) return false;
  return true;
}

function defaultTargets() {
  const targets = ['apps', 'configs'].map((d) => join(ROOT, d));
  const pk = join(ROOT, 'packages');
  if (existsSync(pk)) for (const name of readdirSync(pk)) targets.push(join(pk, name, 'src'));
  const tools = join(ROOT, 'tools');
  if (existsSync(tools)) {
    for (const name of readdirSync(tools)) if (name !== 'lint') targets.push(join(tools, name));
  }
  return targets.filter(existsSync);
}

export function run(argv) {
  const patterns = loadPatterns(readFileSync(LIST, 'utf8'));
  const targets = argv.length ? argv.map((a) => resolve(a)) : defaultTargets();
  let files = 0;
  let total = 0;
  for (const target of targets) {
    if (!existsSync(target)) { console.error(`Chemin introuvable : ${target}`); return 2; }
    for (const file of walk(target)) {
      if (!isScannable(file)) continue;
      files += 1;
      const hits = scanText(readFileSync(file, 'utf8'), patterns);
      for (const h of hits) {
        total += 1;
        console.log(`${relative(process.cwd(), file)}:${h.line}  [${h.label}]  ${h.excerpt}`);
      }
    }
  }
  console.log(total === 0
    ? `banned-claims : ${files} fichiers lus, aucune chaîne interdite.`
    : `banned-claims : ${total} occurrence(s) interdite(s) dans ${files} fichiers lus.`);
  return total === 0 ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(run(process.argv.slice(2)));
}
