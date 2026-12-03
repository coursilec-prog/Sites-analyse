// Prépare les fichiers d'un déploiement Vercel qui construit le site depuis un commit public du dépôt
// node tools/deploy.mjs <sha du commit>   → écrit .cache/deploy.json (vercel.json + build.sh)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vercelConfig } from '../src/vercel.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sha = process.argv[2];
if (!/^[0-9a-f]{40}$/.test(sha || '')) { console.error('usage : node tools/deploy.mjs <sha complet>'); process.exit(1); }
const repo = 'coursilec-prog/Sites-analyse';

const sh = `set -e
curl -fsSL https://codeload.github.com/${repo}/tar.gz/${sha} | tar xz
cd Sites-analyse-${sha}/senior-move/site
SM_STRICT=1 SM_OUT="$OLDPWD/out" node build.mjs
`;
const files = [
  { file: 'vercel.json', data: JSON.stringify(vercelConfig({ framework: null, installCommand: '', buildCommand: 'sh build.sh', outputDirectory: 'out' }), null, 1), encoding: 'utf-8' },
  { file: 'build.sh', data: sh, encoding: 'utf-8' },
];
mkdirSync(join(root, '.cache'), { recursive: true });
writeFileSync(join(root, '.cache', 'deploy.json'), JSON.stringify(files, null, 1));
console.log(`.cache/deploy.json prêt pour ${sha.slice(0, 7)}`);
