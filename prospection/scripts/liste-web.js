// Fusionne des listes d'entreprises trouvées par recherche web (fichiers JSON), retire doublons,
// franchises et annuaires, vérifie que chaque site répond, puis lance l'audit automatique
// (score d'opportunité) avec plusieurs navigateurs en parallèle.
//
// Usage : node scripts/liste-web.js <dossier-des-json> [--sans-audit] [--paralleles 4]
// Sortie : data/liste-france.json et data/liste-france.csv (triés par score décroissant)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { chemins, ecrireJSON, config, slug } = require('./lib/util');
const { auditer } = require('./2-audit');

const DOMAINES_EXCLUS = [
  'akena', 'gustaverideau', 'verandarideau', 'vie-veranda', 'tryba', 'lapeyre', 'kpark', 'artetfenetres',
  'franciaflex', 'monsieurstore', 'abrisud', 'leroymerlin', 'castorama', 'bricomarche', 'pointp', 'truffaut',
  'renson', 'soliso', 'biossun', 'la-toulousaine', 'brustor', 'habitatpresto', 'obat', 'quelleenergie', 'effy',
  'pagesjaunes', '118712', 'hellopro', 'facebook', 'instagram', 'linkedin', 'google', 'societe.com', 'pappers',
  'houzz', 'travaux.com', 'starofservice', 'yelp', 'mappy', 'cylex', 'justacote', 'laprimeenergie', 'ootravaux',
];

function domaine(url) {
  try {
    const u = new URL(/^https?:\/\//.test(url) ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, '').toLowerCase();
  } catch { return null; }
}

function charger(dossier) {
  const tous = [];
  for (const f of fs.readdirSync(dossier).filter((x) => x.endsWith('.json'))) {
    let arr = [];
    try { arr = JSON.parse(fs.readFileSync(path.join(dossier, f), 'utf8')); } catch (e) {
      console.log(`✗ ${f} illisible : ${e.message}`); continue;
    }
    for (const e of arr) tous.push({ ...e, fichier: f });
  }
  return tous;
}

function filtrer(tous, cfg) {
  const noms = (cfg.filtres?.exclure_noms || []).map((n) => n.toLowerCase());
  const parDomaine = new Map();
  const ecartes = [];
  for (const e of tous) {
    const d = domaine(e.site || '');
    const nom = String(e.nom || '').toLowerCase();
    if (!d) { ecartes.push({ ...e, raison: 'URL invalide' }); continue; }
    if (DOMAINES_EXCLUS.some((x) => d.includes(x))) { ecartes.push({ ...e, raison: 'réseau, fabricant ou annuaire' }); continue; }
    if (noms.some((x) => nom.includes(x))) { ecartes.push({ ...e, raison: 'réseau ou enseigne' }); continue; }
    if (parDomaine.has(d)) continue; // doublon
    parDomaine.set(d, { ...e, domaine: d, site: `https://${d}` });
  }
  return { garde: [...parDomaine.values()], ecartes };
}

async function verifierHttp(e) {
  for (const url of [`https://www.${e.domaine}`, `https://${e.domaine}`, `http://${e.domaine}`]) {
    try {
      const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (r.status < 500) return { ok: true, statut: r.status, url_finale: r.url || url };
    } catch { /* essai suivant */ }
  }
  return { ok: false };
}

async function parLots(items, n, fn) {
  const res = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; res[k] = await fn(items[k], k); }
  }));
  return res;
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

async function main() {
  const dossier = process.argv[2];
  if (!dossier) { console.log('Usage : node scripts/liste-web.js <dossier-des-json>'); process.exit(1); }
  const sansAudit = process.argv.includes('--sans-audit');
  const iP = process.argv.indexOf('--paralleles');
  const paralleles = iP > -1 ? Number(process.argv[iP + 1]) : 4;

  const cfg = config();
  const tous = charger(dossier);
  const { garde, ecartes } = filtrer(tous, cfg);
  console.log(`${tous.length} entrées → ${garde.length} entreprises uniques (${ecartes.length} écartées)`);

  // 1. Le site répond-il ?
  const http = await parLots(garde, 8, (e) => verifierHttp(e));
  garde.forEach((e, k) => { e.site_repond = http[k].ok; e.statut_http = http[k].statut ?? null; if (http[k].ok) e.site = http[k].url_finale; });
  const enLigne = garde.filter((e) => e.site_repond);
  console.log(`${enLigne.length} sites en ligne, ${garde.length - enLigne.length} injoignables`);

  // 2. Audit automatique (score d'opportunité)
  if (!sansAudit) {
    const navigateur = await chromium.launch();
    let fait = 0;
    await parLots(enLigne, paralleles, async (e) => {
      const a = await auditer(navigateur, e.site, slug(e.domaine), { nb_avis: 0 });
      e.score = a.ok ? a.score : null;
      e.constats = (a.constats || []).map((c) => c.texte);
      e.emails = a.releve?.emails || [];
      e.plateforme = a.releve?.plateforme || '';
      e.tel_cliquable = a.releve?.tel_cliquable ?? null;
      e.formulaire = a.releve?.formulaire ?? null;
      e.nb_photos = a.releve?.nb_photos ?? null;
      e.audit_erreur = a.ok ? null : a.erreur;
      fait++;
      if (fait % 10 === 0) console.log(`  audit ${fait}/${enLigne.length}`);
    });
    await navigateur.close();
  }

  const liste = garde.sort((a, b) => (b.site_repond - a.site_repond) || ((b.score ?? -1) - (a.score ?? -1)));
  ecrireJSON(path.join(chemins.data, 'liste-france.json'), { genere_le: new Date().toISOString().slice(0, 10), entreprises: liste, ecartes });

  const entetes = ['nom', 'site', 'ville', 'departement', 'activites', 'score_opportunite', 'constats', 'email_trouve', 'plateforme', 'site_repond', 'url_a_verifier', 'source'];
  const lignes = liste.map((e) => [
    e.nom, e.site, e.ville, e.departement, e.activites, e.score ?? '', (e.constats || []).join(' · '),
    (e.emails || [])[0] || '', e.plateforme || '', e.site_repond ? 'oui' : 'non', e.url_incertaine ? 'oui' : '', e.source,
  ].map(csvCell).join(','));
  fs.writeFileSync(path.join(chemins.data, 'liste-france.csv'), '﻿' + [entetes.join(','), ...lignes].join('\n') + '\n');
  console.log(`\n✓ data/liste-france.csv : ${liste.length} entreprises (${enLigne.length} sites en ligne)`);
}

main().catch((e) => { console.error('✗', e.message); process.exit(1); });
