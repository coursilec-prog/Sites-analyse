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

// Anciennes URL du site Wix → nouvelles URL
const redirects = [
  ['/séance-découverte', '/seance-decouverte'],
  ['/s%C3%A9ance-d%C3%A9couverte', '/seance-decouverte'],
  ['/mentions-légales', '/mentions-legales'],
  ['/mentions-l%C3%A9gales', '/mentions-legales'],
  ['/post/sport-après-50-ans-comment-rester-en-forme-sans-se-blesser', '/blog/sport-apres-50-ans'],
  ['/post/sport-apr%C3%A8s-50-ans-comment-rester-en-forme-sans-se-blesser', '/blog/sport-apres-50-ans'],
  ['/post/:slug*', '/blog'],
  ['/blog-feed.xml', '/blog'],
];

const pages = [];
const dir = join(root, 'src', 'pages');
for (const f of readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort()) {
  const mod = await import(pathToFileURL(join(dir, f)).href);
  for (const p of await mod.pages()) pages.push(p);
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
writeFileSync(
  join(out, 'vercel.json'),
  JSON.stringify(
    {
      cleanUrls: true,
      trailingSlash: false,
      redirects: redirects.map(([source, destination]) => ({ source, destination, permanent: true })),
      headers: [
        { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
        { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      ],
    },
    null,
    1,
  ),
);

console.log(`${pages.length} pages en ${Date.now() - t0} ms → ${out}`);
if (issues.length) {
  console.log('\nPoints ou tirets à retirer :');
  for (const i of issues) console.log('  ' + i);
  if (process.env.SM_STRICT) process.exit(1);
}
if (!existsSync(join(out, '404.html'))) console.log('Attention : pas de page 404');
