// Étape 1 — Trouver les installateurs sur Google Maps (API Google Places "New").
//
// La clé API est ajoutée automatiquement par le proxy de l'environnement Claude
// (secret réseau sur places.googleapis.com, en-tête X-Goog-Api-Key).
// Hors de cet environnement, exporter GOOGLE_PLACES_API_KEY.
//
// Usage : node scripts/1-sourcing.js [--villes "Nîmes,Avignon"] [--max-villes 10]
const { chemins, lireJSON, ecrireJSON, config, pause, villeDepuisAdresse } = require('./lib/util');

const CHAMPS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.websiteUri',
  'places.nationalPhoneNumber', 'places.internationalPhoneNumber', 'places.rating',
  'places.userRatingCount', 'places.businessStatus', 'places.googleMapsUri', 'places.types',
  'nextPageToken',
].join(',');

const CHAMPS_DETAIL = ['id', 'reviews', 'photos', 'regularOpeningHours'].join(',');

function enTetes(champs) {
  return {
    'Content-Type': 'application/json',
    // Valeur factice remplacée par le proxy quand le secret réseau est configuré.
    'X-Goog-Api-Key': process.env.GOOGLE_PLACES_API_KEY || 'injecte-par-le-proxy',
    'X-Goog-FieldMask': champs,
  };
}

async function rechercheTexte(requete, pageToken) {
  const corps = { textQuery: requete, languageCode: 'fr', regionCode: 'FR', pageSize: 20 };
  if (pageToken) corps.pageToken = pageToken;
  const rep = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', headers: enTetes(CHAMPS), body: JSON.stringify(corps),
  });
  if (!rep.ok) {
    const txt = await rep.text();
    throw new Error(`Google Places ${rep.status} : ${txt.slice(0, 300)}`);
  }
  return rep.json();
}

// Avis et photos : appelé seulement pour les prospects retenus (coût plus élevé).
async function details(placeId) {
  const rep = await fetch(`https://places.googleapis.com/v1/places/${placeId}?languageCode=fr`, {
    headers: enTetes(CHAMPS_DETAIL),
  });
  if (!rep.ok) throw new Error(`Google Places détails ${rep.status} : ${(await rep.text()).slice(0, 200)}`);
  return rep.json();
}

// URL d'une photo Google (redirection vers l'image, sans exposer la clé côté client).
async function urlPhoto(nomPhoto, largeur = 1600) {
  const rep = await fetch(
    `https://places.googleapis.com/v1/${nomPhoto}/media?maxWidthPx=${largeur}&skipHttpRedirect=true`,
    { headers: enTetes('*') },
  );
  if (!rep.ok) return null;
  const j = await rep.json();
  return j.photoUri || null;
}

function estExclu(nom, cfg) {
  const n = String(nom || '').toLowerCase();
  return (cfg.filtres?.exclure_noms || []).some((x) => n.includes(x.toLowerCase()));
}

function normaliser(p, requete, villeRecherche) {
  return {
    id: p.id,
    nom: p.displayName?.text || '',
    adresse: p.formattedAddress || '',
    ville: villeDepuisAdresse(p.formattedAddress) || villeRecherche,
    ville_recherche: villeRecherche,
    site: p.websiteUri || null,
    telephone: p.nationalPhoneNumber || null,
    telephone_intl: p.internationalPhoneNumber || null,
    note: p.rating ?? null,
    nb_avis: p.userRatingCount ?? 0,
    statut: p.businessStatus || null,
    maps: p.googleMapsUri || null,
    types: p.types || [],
    requete,
    trouve_le: new Date().toISOString().slice(0, 10),
  };
}

function argument(nom) {
  const i = process.argv.indexOf(nom);
  return i > -1 ? process.argv[i + 1] : null;
}

async function main() {
  const cfg = config();
  let villes = argument('--villes') ? argument('--villes').split(',').map((s) => s.trim()) : cfg.villes;
  const max = Number(argument('--max-villes')) || villes.length;
  villes = villes.slice(0, max);

  const leads = lireJSON(chemins.leads, {});
  let nouveaux = 0;

  for (const ville of villes) {
    for (const base of cfg.requetes) {
      const requete = `${base} ${ville}`;
      let token = null;
      let pages = 0;
      do {
        const res = await rechercheTexte(requete, token);
        for (const p of res.places || []) {
          if (leads[p.id] || estExclu(p.displayName?.text, cfg)) continue;
          leads[p.id] = normaliser(p, base, ville);
          nouveaux++;
        }
        token = res.nextPageToken;
        pages++;
        await pause(300);
      } while (token && pages < 3);
      console.log(`✓ ${requete} — total ${Object.keys(leads).length} prospects`);
    }
    ecrireJSON(chemins.leads, leads);
  }

  console.log(`\n${nouveaux} nouveaux prospects. Base : ${Object.keys(leads).length}.`);
}

module.exports = { details, urlPhoto };

if (require.main === module) {
  main().catch((e) => { console.error('✗', e.message); process.exit(1); });
}
