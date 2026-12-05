// Étape 3 — Générer une maquette personnalisée par prospect.
//
// Copie le modèle (template/) dans maquettes/<slug>/ et écrit data.js avec les vraies
// infos du prospect : nom, ville, téléphone, note et avis Google, logo et photos de son site.
//
// Usage : node scripts/3-maquettes.js <id1> <id2> …   (ids de data/leads.json ou data/audits.json)
const fs = require('fs');
const path = require('path');
const { chemins, lireJSON, config, slug } = require('./lib/util');

const ACCENT_DEFAUT = '#b9875a';

// Garde la couleur du site si elle est assez soutenue pour un bouton, sinon accent bronze.
function choisirAccent(couleur) {
  const m = String(couleur || '').trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return ACCENT_DEFAUT;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  return lum > 0.18 && lum < 0.65 && sat > 0.2 ? `#${m[1]}` : ACCENT_DEFAUT;
}

function donneesProspect(lead, audit, details, cfg) {
  const exp = cfg.expediteur || {};
  const auteur = [exp.prenom, exp.nom].filter((x) => x && !/REMPLIR/.test(x)).join(' ') || exp.activite || 'votre webdesigner';
  const photosGoogle = details?.photos_urls || [];
  const photosSite = audit?.releve?.photos || [];
  const avis = (details?.reviews || [])
    .filter((r) => (r.rating || 0) >= 4 && (r.text?.text || r.originalText?.text))
    .map((r) => ({
      auteur: r.authorAttribution?.displayName || '',
      photo: r.authorAttribution?.photoUri || null,
      note: r.rating,
      texte: (r.originalText?.text || r.text?.text || '').replace(/\s+/g, ' ').trim(),
      quand: r.relativePublishTimeDescription ? `Avis Google · ${r.relativePublishTimeDescription}` : 'Avis Google',
    }))
    .sort((a, b) => b.texte.length - a.texte.length);

  return {
    nom: lead.nom,
    ville: lead.ville || lead.ville_recherche || '',
    adresse: lead.adresse || '',
    telephone: lead.telephone || '',
    telephone_intl: lead.telephone_intl || '',
    note: lead.note ?? null,
    nb_avis: lead.nb_avis || 0,
    maps: lead.maps || '',
    site_actuel: lead.site || '',
    logo: audit?.releve?.logo || null,
    photos: [...photosSite, ...photosGoogle].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 10),
    avis,
    accent: choisirAccent(audit?.releve?.couleur_theme),
    auteur,
  };
}

function genererMaquette(lead, audit, details) {
  const cfg = config();
  const dossier = path.join(chemins.maquettes, slug(`${lead.nom}-${lead.ville || ''}`));
  fs.mkdirSync(dossier, { recursive: true });
  for (const f of ['index.html', 'styles.css', 'app.js']) {
    fs.copyFileSync(path.join(chemins.template, f), path.join(dossier, f));
  }
  const data = donneesProspect(lead, audit, details, cfg);
  fs.writeFileSync(path.join(dossier, 'data.js'), `window.PROSPECT = ${JSON.stringify(data, null, 2)};\n`);
  const nomDossier = path.basename(dossier);
  const base = (cfg.maquettes?.url_base || '').replace(/\/$/, '');
  return { dossier, url: `${base}/${nomDossier}/` };
}

module.exports = { genererMaquette, donneesProspect };

if (require.main === module) {
  const leads = lireJSON(chemins.leads, {});
  const audits = lireJSON(chemins.audits, {});
  const ids = process.argv.slice(2);
  if (!ids.length) { console.log('Usage : node scripts/3-maquettes.js <id> [<id> …]'); process.exit(0); }
  for (const id of ids) {
    const lead = leads[id];
    if (!lead) { console.log(`✗ ${id} introuvable dans data/leads.json`); continue; }
    const { dossier, url } = genererMaquette(lead, audits[id], null);
    console.log(`✓ ${lead.nom} → ${path.relative(chemins.racine, dossier)} (${url})`);
  }
}
