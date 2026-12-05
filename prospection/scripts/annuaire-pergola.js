// Parcourt l'annuaire public pergola-france.fr (pages département et pages ville) pour lister les
// installateurs de toute la France avec leur note Google, leur nombre d'avis, leur téléphone et leur site.
// Le site n'a pas de robots.txt : on reste poli (2 requêtes à la fois, une pause entre chaque).
//
// Usage : node scripts/annuaire-pergola.js <dossier-sortie> [--max-pages 1500] [--reprendre]
//         --reprendre : continue là où le passage précédent s'est arrêté (data/annuaire-etat.json)
// Sortie : <dossier>/annuaire.json (fiches avec site, note et nombre d'avis suffisants, au format de liste-web.js)
//          data/annuaire-brut.json (toutes les fiches) et data/a-appeler-annuaire.csv (bien notés, sans site)
const fs = require('fs');
const path = require('path');
const { chemins, ecrireJSON, config, pause } = require('./lib/util');

const BASE = 'https://www.pergola-france.fr';
// Départements absents de la page /departement/ : on tente leur adresse probable
const DEPS_EN_PLUS = ['ain-01', 'aisne-02', 'allier-03', 'alpes-de-haute-provence-04', 'hautes-alpes-05', 'alpes-maritimes-06',
  'ardeche-07', 'ardennes-08', 'ariege-09', 'corse-du-sud-2a', 'haute-corse-2b', 'paris-75'];

const decoder = (s) => String(s || '')
  .replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  .replace(/&eacute;/g, 'é').replace(/&egrave;/g, 'è').replace(/&agrave;/g, 'à').replace(/&ccedil;/g, 'ç')
  .replace(/&ocirc;/g, 'ô').replace(/&ecirc;/g, 'ê').replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

function lireFiches(html) {
  const fiches = [];
  for (const bloc of html.split("<div class='business' data-id='").slice(1)) {
    const id = bloc.slice(0, bloc.indexOf("'"));
    const nom = decoder((bloc.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1]);
    const note = Number(((bloc.match(/class='rating'>([\d.,]+)\/5/) || [])[1] || '').replace(',', '.')) || null;
    const nbAvis = Number((bloc.match(/class="nb_rating">\((\d+) avis/) || [])[1]) || 0;
    const adresse = decoder((bloc.match(/<p class='city'>([\s\S]*?)<\/p>/) || [])[1]);
    const tel = (bloc.match(/href="tel:([^"]+)"/) || [])[1] || '';
    const siteM = bloc.match(/<a href="(https?:\/\/[^"]+)"[^>]*>\s*Site internet/);
    const description = decoder((bloc.match(/<strong>Description<\/strong>\s*:([\s\S]*?)<\/p>/) || [])[1]);
    const cp = (adresse.match(/\b(\d{5})\b/) || [])[1] || '';
    const ville = cp ? adresse.slice(adresse.indexOf(cp) + 6).trim() : '';
    let departement = cp.slice(0, 2);
    if (departement === '20') departement = Number(cp) < 20200 ? '2A' : '2B';
    if (nom) fiches.push({ id, nom, note, nb_avis: nbAvis, adresse, cp, ville, departement, telephone: tel, site: siteM ? siteM[1] : '', description });
  }
  return fiches;
}

async function charger(url) {
  for (let essai = 0; essai < 3; essai++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(25000) });
      if (r.status === 404) return null;
      if (r.ok) return await r.text();
    } catch { /* nouvel essai */ }
    await pause(3000 * (essai + 1));
  }
  return null;
}

async function main() {
  const sortie = process.argv[2];
  if (!sortie) { console.log('Usage : node scripts/annuaire-pergola.js <dossier-sortie> [--max-pages 1500]'); process.exit(1); }
  const iM = process.argv.indexOf('--max-pages');
  const maxPages = iM > -1 ? Number(process.argv[iM + 1]) : 1500;
  const cfg = config();

  const fichierEtat = path.join(chemins.data, 'annuaire-etat.json');
  let file; let vues; let fiches;
  if (process.argv.includes('--reprendre') && fs.existsSync(fichierEtat)) {
    const etat = JSON.parse(fs.readFileSync(fichierEtat, 'utf8'));
    file = etat.file; vues = new Set(etat.vues); fiches = new Map(etat.fiches.map((f) => [f.id, f]));
    console.log(`Reprise : ${fiches.size} fiches déjà connues, ${file.length} pages en attente`);
  } else {
    const listeDeps = await charger(`${BASE}/departement/`);
    const deps = new Set([...(listeDeps || '').matchAll(/href="\/departement\/([^"/]+)\/"/g)].map((m) => m[1]));
    DEPS_EN_PLUS.forEach((d) => deps.add(d));
    file = [...deps].map((d) => `/departement/${d}/`);
    vues = new Set(file);
    fiches = new Map();
  }
  let pages = 0; let sansNouveau = 0;

  async function travailleur() {
    while (file.length && pages < maxPages && sansNouveau < 400) {
      const chemin = file.shift();
      pages++;
      const html = await charger(BASE + chemin);
      await pause(700);
      if (!html) continue;
      let nouveaux = 0;
      for (const f of lireFiches(html)) {
        if (!fiches.has(f.id)) { fiches.set(f.id, { ...f, source: BASE + chemin }); nouveaux++; }
      }
      sansNouveau = nouveaux ? 0 : sansNouveau + 1;
      for (const m of html.matchAll(/href="(\/installation-pergola\/[^"]+\/)"/g)) {
        if (!vues.has(m[1])) { vues.add(m[1]); file.push(m[1]); }
      }
      if (pages % 50 === 0) console.log(`  ${pages} pages lues, ${fiches.size} fiches, ${file.length} pages en attente`);
      if (pages % 250 === 0) ecrireJSON(fichierEtat, { file, vues: [...vues], fiches: [...fiches.values()] });
    }
  }
  await Promise.all([travailleur(), travailleur()]);
  console.log(`${pages} pages lues → ${fiches.size} fiches distinctes`);

  const toutes = [...fiches.values()];
  ecrireJSON(fichierEtat, { file, vues: [...vues], fiches: toutes });
  ecrireJSON(path.join(chemins.data, 'annuaire-brut.json'), { genere_le: new Date().toISOString().slice(0, 10), pages_lues: pages, fiches: toutes });

  const noteMin = cfg.filtres?.note_min ?? 4;
  const avisMin = cfg.filtres?.avis_min ?? 8;
  const bienNotees = toutes.filter((f) => (f.note ?? 0) >= noteMin && f.nb_avis >= avisMin);
  const avecSite = bienNotees.filter((f) => f.site);
  const sansSite = bienNotees.filter((f) => !f.site);

  fs.mkdirSync(sortie, { recursive: true });
  ecrireJSON(path.join(sortie, 'annuaire.json'), avecSite.map((f) => ({
    nom: f.nom, site: f.site, ville: f.ville, departement: f.departement, activites: f.description,
    note_google: f.note, nb_avis: f.nb_avis, telephone: f.telephone, adresse: f.adresse, source: f.source, url_incertaine: false,
  })));

  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lignes = sansSite.sort((a, b) => b.nb_avis - a.nb_avis)
    .map((f) => [f.nom, f.telephone, f.adresse, f.departement, f.note, f.nb_avis, f.description].map(cell).join(','));
  fs.writeFileSync(path.join(chemins.data, 'a-appeler-annuaire.csv'),
    '﻿' + ['nom,telephone,adresse,departement,note_google,nb_avis,activites', ...lignes].join('\n') + '\n');

  console.log(`✓ ${bienNotees.length} fiches avec note ≥ ${noteMin} et ≥ ${avisMin} avis : ${avecSite.length} avec site, ${sansSite.length} sans site (à appeler)`);
}

main().catch((e) => { console.error('✗', e.message); process.exit(1); });
