// Fusionne des listes d'entreprises trouvées par recherche web (fichiers JSON), retire doublons,
// franchises et annuaires, vérifie que chaque site répond, puis lance l'audit automatique
// (score d'opportunité) avec plusieurs navigateurs en parallèle.
//
// Usage : node scripts/liste-web.js <dossier-des-json> [--sans-audit] [--paralleles 4] [--sans-pagespeed]
//         node scripts/liste-web.js --sorties   → réécrit seulement le CSV depuis data/liste-france.json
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
  'komilfo', 'renoval-veranda', 'concept-alu', 'caseo', 'veranco', 'mistermenuiserie', 'azenco', 'pergola-france',
  'pro-pergola', 'veranda-pergola-pro', 'votre-veranda', 'bilik', 'creavis', 'daniel-moquet', 'danielmoquet',
  'eurobaie', 'homnia', 'profileo', 'clairdebaie', 'decostory', 'solembra', 'soleyade', 'lorenove', 'godstore',
  'wondercode',
];
// Enseignes nationales, franchises et réseaux reconnaissables au nom (en plus de config.filtres.exclure_noms)
const NOMS_EXCLUS = ['komilfo', 'akena', 'gustave rideau', 'monsieur store', 'tryba', 'caséo', 'caseo', 'veranco',
  'mister menuiserie', 'azenco', 'daniel moquet', 'eurobaie', 'homnia', 'profileo', 'clair de baie', 'décostory',
  'decostory', 'solembra', 'soleyade', 'lorenove', 'art & fenêtres', 'art et fenêtres', 'franciaflex', 'k par k',
  'kpark', 'grosfillex', 'leroy merlin', 'castorama', 'brico', 'point p', 'lapeyre', 'vie & véranda', 'vie et véranda'];

// Région à partir du numéro de département
const REGIONS = {
  'Hauts-de-France': ['02', '59', '60', '62', '80'],
  'Grand Est': ['08', '10', '51', '52', '54', '55', '57', '67', '68', '88'],
  'Île-de-France': ['75', '77', '78', '91', '92', '93', '94', '95'],
  'Normandie': ['14', '27', '50', '61', '76'],
  'Bretagne': ['22', '29', '35', '56'],
  'Pays de la Loire': ['44', '49', '53', '72', '85'],
  'Centre-Val de Loire': ['18', '28', '36', '37', '41', '45'],
  'Bourgogne-Franche-Comté': ['21', '25', '39', '58', '70', '71', '89', '90'],
  'Nouvelle-Aquitaine': ['16', '17', '19', '23', '24', '33', '40', '47', '64', '79', '86', '87'],
  'Occitanie': ['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82'],
  'Auvergne-Rhône-Alpes': ['01', '03', '07', '15', '26', '38', '42', '43', '63', '69', '73', '74'],
  "Provence-Alpes-Côte d'Azur": ['04', '05', '06', '13', '83', '84'],
  'Corse': ['2A', '2B', '20'],
};
const region = (dep) => {
  const d = String(dep || '').trim().toUpperCase().padStart(2, '0');
  return Object.keys(REGIONS).find((r) => REGIONS[r].includes(d)) || '';
};
// Mentions d'un réseau ou d'une taille à vérifier avant de contacter
const RESEAUX = /komilfo|rénoval|renoval|akena|concept alu|caséo|caseo|univerture|calibaie|4tro|réseau|reseau|concessionnaire|agences|plus de 50|groupe régional/i;

// « obat » écarte obat.fr mais pas inobat-design.fr : on compare les morceaux du domaine, pas une sous-chaîne
function domaineExclu(d) {
  const morceaux = d.split(/[.-]/);
  return DOMAINES_EXCLUS.some((x) => (/[.-]/.test(x) ? d.includes(x) : morceaux.includes(x)));
}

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
  const noms = [...NOMS_EXCLUS, ...(cfg.filtres?.exclure_noms || []).map((n) => n.toLowerCase())];
  const parDomaine = new Map();
  const ecartes = [];
  for (const e of tous) {
    const d = domaine(e.site || '');
    // Comparaison mot à mot : « point p » n'écarte pas « Le Point Pergola »
    const nom = ` ${String(e.nom || '').toLowerCase().replace(/[^a-z0-9à-ÿ&]+/g, ' ').trim()} `;
    if (!d) { ecartes.push({ ...e, raison: 'URL invalide' }); continue; }
    if (domaineExclu(d)) { ecartes.push({ ...e, raison: 'réseau, fabricant ou annuaire' }); continue; }
    if (noms.some((x) => nom.includes(` ${x.replace(/[^a-z0-9à-ÿ&]+/g, ' ').trim()} `))) { ecartes.push({ ...e, raison: 'réseau ou enseigne' }); continue; }
    if (parDomaine.has(d)) { // doublon : on complète la fiche existante
      const x = parDomaine.get(d);
      for (const [k, v] of Object.entries(e)) if ((x[k] === undefined || x[k] === '' || x[k] === null) && v) x[k] = v;
      if (e.fichier !== x.fichier) x.trouve_par = [...new Set([...(x.trouve_par || [x.fichier]), e.fichier])];
      continue;
    }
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
  if (process.argv.includes('--sorties')) { // réécrit seulement le CSV (tri, e-mails) depuis la liste existante
    const d = JSON.parse(fs.readFileSync(path.join(chemins.data, 'liste-france.json'), 'utf8'));
    ecrireSorties(d.entreprises, d.ecartes || []);
    return;
  }
  const dossier = process.argv[2];
  if (!dossier) { console.log('Usage : node scripts/liste-web.js <dossier-des-json>'); process.exit(1); }
  const sansAudit = process.argv.includes('--sans-audit');
  if (process.argv.includes('--sans-pagespeed')) process.env.AUDIT_SANS_PAGESPEED = '1';
  // --refaire-score-min 50 : refait l'audit des sites déjà notés au moins 50 (après une amélioration de l'audit)
  const iR = process.argv.indexOf('--refaire-score-min');
  const refaireScoreMin = iR > -1 ? Number(process.argv[iR + 1]) : null;
  const iP = process.argv.indexOf('--paralleles');
  const paralleles = iP > -1 ? Number(process.argv[iP + 1]) : 4;

  const cfg = config();
  const tous = charger(dossier);
  const { garde, ecartes } = filtrer(tous, cfg);
  console.log(`${tous.length} entrées → ${garde.length} entreprises uniques (${ecartes.length} écartées)`);

  // Réutilise les sites déjà vérifiés et audités lors d'un passage précédent
  const fichierListe = path.join(chemins.data, 'liste-france.json');
  // Sauvegarde intermédiaire (non versionnée) : reprise après un arrêt en cours d'audit
  const fichierPartiel = path.join(chemins.data, 'liste-france.partiel.json');
  const avant = new Map();
  for (const f of [fichierListe, fichierPartiel]) {
    if (!fs.existsSync(f)) continue;
    for (const e of JSON.parse(fs.readFileSync(f, 'utf8')).entreprises || []) {
      if (e.site_repond && e.score != null) avant.set(e.domaine, e);
    }
  }
  const CHAMPS_AUDIT = ['site_repond', 'statut_http', 'site', 'score', 'constats', 'emails', 'plateforme', 'tel_cliquable', 'formulaire', 'nb_photos', 'audit_erreur', 'audit_v', 'site_perdu'];
  const nouveaux = garde.filter((e) => {
    const a = avant.get(e.domaine);
    // 0 photo : souvent une page d'erreur prise pour le site (avant la détection des pages en échec) → on refait
    // Score élevé d'un audit antérieur à la détection des pages en échec : peut venir d'une page d'erreur → on refait
    if (!a || (!a.audit_v && (a.nb_photos === 0 || (a.statut_http ?? 200) >= 400 || a.score >= 40))) return true;
    if (refaireScoreMin != null && a.score >= refaireScoreMin && a.score < 100) return true;
    for (const c of CHAMPS_AUDIT) e[c] = a[c];
    return false;
  });
  if (avant.size) console.log(`${garde.length - nouveaux.length} déjà audités (réutilisés), ${nouveaux.length} à traiter`);

  // 1. Le site répond-il ?
  const http = await parLots(nouveaux, 8, (e) => verifierHttp(e));
  nouveaux.forEach((e, k) => { e.site_repond = http[k].ok; e.statut_http = http[k].statut ?? null; if (http[k].ok) e.site = http[k].url_finale; });
  const enLigne = nouveaux.filter((e) => e.site_repond);
  console.log(`${enLigne.length} sites en ligne, ${nouveaux.length - enLigne.length} injoignables`);

  // 2. Audit automatique (score d'opportunité)
  if (!sansAudit) {
    const navigateur = await chromium.launch();
    let fait = 0;
    await parLots(enLigne, paralleles, async (e) => {
      // Note et nombre d'avis Google quand on les connaît (annuaire) : l'audit vérifie s'ils sont mis en avant
      const a = await auditer(navigateur, e.site, slug(e.domaine), { nb_avis: e.nb_avis || 0, note: e.note_google });
      e.score = a.ok ? a.score : null;
      e.constats = (a.constats || []).map((c) => c.texte);
      e.emails = a.releve?.emails || [];
      e.plateforme = a.releve?.plateforme || '';
      e.tel_cliquable = a.releve?.tel_cliquable ?? null;
      e.formulaire = a.releve?.formulaire ?? null;
      e.nb_photos = a.releve?.nb_photos ?? null;
      e.audit_erreur = a.ok ? null : a.erreur;
      e.audit_v = 2;
      if (/domaine expiré ou en vente/.test(a.erreur || '')) { // bien noté mais plus de site : meilleur prospect
        e.score = 100; e.constats = ['Site hors service : le nom de domaine a expiré ou est en vente']; e.site_perdu = true;
      }
      fait++;
      if (fait % 10 === 0) console.log(`  audit ${fait}/${enLigne.length}`);
      // Sauvegarde régulière : un arrêt en cours de route ne fait pas perdre les audits déjà faits
      if (fait % 100 === 0) ecrireJSON(fichierPartiel, { genere_le: new Date().toISOString().slice(0, 10), partiel: true, entreprises: garde, ecartes });
    });
    await navigateur.close();
  }

  ecrireSorties(garde, ecartes);
}

// Adresse la plus utile : celle du domaine du site ou d'une messagerie grand public,
// pas celle de l'agence web qui a fait le site (linkeo, solocal…)
const MESSAGERIES = /@(gmail|orange|wanadoo|free|sfr|neuf|hotmail|outlook|live|yahoo|laposte|aol|icloud|bbox|numericable)\./i;
function meilleurEmail(e) {
  const emails = (e.emails || []).filter((m) => typeof m === 'string' && m.includes('@'));
  const racine = (e.domaine || '').split('.').slice(-2, -1)[0] || '';
  return emails.find((m) => racine && m.split('@')[1]?.includes(racine)) || emails.find((m) => MESSAGERIES.test(m)) || '';
}

// Cœur de cible d'abord (pergola, véranda, store), puis menuiseries, puis activités à vérifier ; dans chaque groupe,
// les sites les plus faibles (meilleurs prospects) en premier
const NIVEAU = (e) => (!e.pertinence ? 0 : e.pertinence.startsWith('menuiserie') ? 1 : e.pertinence.startsWith('activité') ? 2 : 0);

function ecrireSorties(garde, ecartes) {
  const liste = garde.sort((a, b) => (b.site_repond - a.site_repond) || (NIVEAU(a) - NIVEAU(b)) || ((b.score ?? -1) - (a.score ?? -1)));

  for (const e of liste) {
    e.region = region(e.departement);
    const indices = [e.remarque, e.activites].filter(Boolean).join(' ; ');
    e.a_verifier = RESEAUX.test(indices) ? (e.remarque || 'réseau ou taille à vérifier (voir activités)') : (e.remarque || '');
    e.email_trouve = meilleurEmail(e);
    if (e.site_perdu) e.a_verifier = [e.a_verifier, 'plus de site en ligne : à appeler'].filter(Boolean).join(' ; ');
  }
  ecrireJSON(path.join(chemins.data, 'liste-france.json'), { genere_le: new Date().toISOString().slice(0, 10), entreprises: liste, ecartes });

  const entetes = ['nom', 'site', 'ville', 'departement', 'region', 'activites', 'pertinence', 'note_google', 'nb_avis', 'telephone', 'score_opportunite', 'constats', 'email_trouve', 'plateforme', 'site_repond', 'a_verifier', 'url_a_verifier', 'source'];
  const lignes = liste.map((e) => [
    e.nom, e.site, e.ville, e.departement, e.region, e.activites, e.pertinence || 'pergola / véranda (recherche)', e.note_google ?? '', e.nb_avis ?? '', e.telephone || '',
    e.score ?? '', (e.constats || []).join(' · '),
    e.email_trouve, e.plateforme || '', e.site_repond ? 'oui' : 'non', e.a_verifier, e.url_incertaine ? 'oui' : '', e.source,
  ].map(csvCell).join(','));
  fs.writeFileSync(path.join(chemins.data, 'liste-france.csv'), '\uFEFF' + [entetes.join(','), ...lignes].join('\n') + '\n');

  // Les meilleurs prospects pour commencer : cœur de cible (pergola, véranda, store), site faible (score ≥ 40) ou perdu
  const top = liste.map((e, k) => [e, lignes[k]])
    .filter(([e]) => e.site_repond && NIVEAU(e) === 0 && (e.score ?? 0) >= 40)
    .sort(([a], [b]) => b.score - a.score);
  fs.writeFileSync(path.join(chemins.data, 'liste-france-top.csv'), '\uFEFF' + [entetes.join(','), ...top.map(([, l]) => l)].join('\n') + '\n');
  console.log(`✓ data/liste-france-top.csv : ${top.length} meilleurs prospects (cœur de cible, score ≥ 40)`);
  console.log(`\n✓ data/liste-france.csv : ${liste.length} entreprises (${liste.filter((e) => e.site_repond).length} sites en ligne)`);
}

main().catch((e) => { console.error('✗', e.message); process.exit(1); });
