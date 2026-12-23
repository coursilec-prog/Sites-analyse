/*
 * SKL Security, module carte « plan » (version 1.0.0)
 *
 * Seule dépendance : MapLibre GL JS 6.21 (assets/vendor/maplibre), chargée à la demande, une seule fois,
 * avec assets/css/plan.css quand une carte approche de l’écran. Aucun CDN, aucune clé, aucun cookie.
 * Services : OpenFreeMap (fond vectoriel, données OpenStreetMap) et IGN Géoplateforme (recherche
 * d’adresses et de lieux, géocodage inverse, itinéraire voiture, photographies aériennes).
 * Données locales : assets/data/plan-lieux.json (lieux d’événements de la région),
 * assets/data/plan-isochrones.json (zones de trajet), assets/fonts/plan-montserrat-500 et 600.woff2.
 *
 * ---------------------------------------------------------------------------------------------
 * 1. Intégration sans JavaScript : initialisation automatique
 * ---------------------------------------------------------------------------------------------
 *   <div class="plan" data-plan="zones" data-theme="sombre" aria-label="Carte de nos zones d’intervention"></div>
 *   <div class="plan" data-plan="adresse" data-theme="clair" aria-label="Plan d’accès à l’agence"></div>
 *   <div class="plan" data-plan="lieu" data-theme="clair"></div>
 *
 *   Le script (defer) prépare chaque [data-plan], y compris ceux ajoutés plus tard au document, et ne
 *   charge la carte qu’à 400 px de l’écran. Le contenu HTML placé dans l’élément reste affiché jusqu’au
 *   démarrage du module (la page peut donc y mettre son propre repli) ; detruire() le rétablit. Si la carte ne peut pas s’afficher
 *   (WebGL absent, fond ou services injoignables), le module dessine son propre repli : adresse et
 *   repère (adresse), zones en dessin statique (zones), recherche seule qui appelle toujours onLieu (lieu).
 *
 *   Attributs facultatifs, « true » ou « false » sauf mention :
 *     data-theme="clair|sombre"   data-recherche   data-itineraire   data-satellite   data-relief3d
 *     data-geolocalisation   data-plein-ecran   data-fiche   data-legende   data-saisie-libre
 *     data-libelle="texte"   data-placeholder="texte"
 *   Hauteur : l’élément garde la hauteur que lui donne la page (par exemple position absolue et inset 0) ;
 *   sinon la carte mesure var(--plan-hauteur, 30rem). Les classes plan--chargement, plan--prete et
 *   plan--secours suivent l’état ; les classes utiles commencent toutes par plan (jamais carte).
 *
 * ---------------------------------------------------------------------------------------------
 * 2. Intégration en JavaScript
 * ---------------------------------------------------------------------------------------------
 *   SKLPlan.creer(conteneur, options) : conteneur est un élément ou un sélecteur. Renvoie une promesse
 *   résolue avec l’instance, y compris en repli (instance.carteDisponible vaut alors false). Appelé sur un
 *   élément déjà préparé par l’initialisation automatique, il le reprend avec ces options.
 *   Les options l’emportent sur les attributs data, qui l’emportent sur les défauts du mode :
 *
 *     option           valeurs                                  défaut
 *     mode             'lieu' | 'zones' | 'adresse'            data-plan, sinon 'lieu'
 *     theme            'clair' | 'sombre'                      'sombre' en zones, sinon 'clair'
 *     recherche        champ de recherche (lieu)               true en lieu
 *     itineraire       trajet routier depuis la base           true en lieu
 *     satellite        bouton vue satellite                    true en lieu et adresse
 *     relief3d         bouton 3D, bâtiments en volume          true en lieu et adresse
 *     geolocalisation  bouton Ma position                      true en lieu
 *     pleinEcran       bouton plein écran                      true
 *     fiche            fiche du lieu (lieu), panneau (adresse)  true ; false si la page affiche le lieu elle même
 *     legende          légende des zones (zones)               true
 *     saisieLibre      proposer de garder un texte introuvable true
 *     libelle          nom accessible du champ                 'Lieu de l’événement'
 *     placeholder      texte indicatif du champ                'Adresse, ville ou nom du lieu'
 *     valeurInitiale   objet lieu affiché au démarrage, sans appel à onLieu
 *     onLieu(lieu)     à chaque lieu retenu ; null quand le lieu est retiré
 *     onEtat(etat)     'chargement' | 'prete' | 'secours'
 *
 *   L’élément émet aussi, en bouillonnant, « plan:lieu » (event.detail.lieu) et « plan:etat »
 *   (event.detail.etat).
 *
 *   Exemple, estimateur :
 *     SKLPlan.creer(document.querySelector('[data-plan-conteneur]'), {
 *       mode: 'lieu', theme: 'clair', valeurInitiale: lieuDejaChoisi,
 *       onLieu: function (lieu) { ... }, onEtat: function (etat) { ... }
 *     }).then(function (instance) { ... });
 *
 * ---------------------------------------------------------------------------------------------
 * 3. Instance
 * ---------------------------------------------------------------------------------------------
 *   element, mode, etat, carteDisponible, carte (objet MapLibre, ou null en repli), lieu (lieu courant)
 *   definirLieu(lieu, { notifier })   affiche un lieu connu ; onLieu seulement avec notifier: true
 *   effacer({ notifier })             retire le lieu ; onLieu(null) si un lieu était affiché
 *   centrer()                         revient au cadrage de départ
 *   redimensionner()                  après un changement de taille du conteneur (onglet, étape masquée)
 *   detruire()                        libère la carte, les requêtes et les écouteurs, restaure le HTML d’origine
 *
 * ---------------------------------------------------------------------------------------------
 * 4. Objet lieu, transmis à onLieu
 * ---------------------------------------------------------------------------------------------
 *   { libelle: 'Halle Tony Garnier',
 *     adresse: '20 Place des Docteurs Charles et Christophe Mérieux, 69007 Lyon',
 *     ville: 'Lyon', codePostal: '69007', codeInsee: '69387', departement: '69',
 *     coord: [4.825013, 45.729885],               longitude, latitude ; null pour une saisie libre
 *     type: 'lieu',                               'lieu' (lieu nommé) ou 'adresse' (adresse, commune, point)
 *     categorie: 'salle de spectacle', exterieurProbable: false,
 *     distanceKm: 5.1, dureeMin: 15,             par la route depuis la base ; null si indisponible
 *     zone: 'lyon', libelleZone: 'Lyon et Métropole',
 *     precision: 'lieu',                          'lieu' | 'numero' | 'rue' | 'lieu dit' | 'commune' | 'point' | 'saisie'
 *     source: 'repertoire' }                      'repertoire' | 'ign' | 'carte' | 'deplacement' | 'geolocalisation' | 'saisie'
 *
 * ---------------------------------------------------------------------------------------------
 * 5. Fonctions globales
 * ---------------------------------------------------------------------------------------------
 *   SKLPlan.charger()                             précharge MapLibre et les feuilles de style (promesse)
 *   SKLPlan.zoneDepuis({ codeInsee, codePostal })  'lyon' | 'rhone' | 'aura' | 'france'
 *       lyon : communes de la Métropole de Lyon (INSEE, arrondissements 69381 à 69389 compris),
 *       rhone : reste du département 69, aura : 01 03 07 15 26 38 42 43 63 69 73 74, france : ailleurs
 *   SKLPlan.initialiser(racine)                   prépare les [data-plan] d’un fragment
 *   SKLPlan.instance(element ou sélecteur)        instance existante, ou null
 *   SKLPlan.rechercher(texte)                     suggestions de lieux et d’adresses (promesse), sans carte
 *   SKLPlan.BASE, SKLPlan.ZONES                   base de Lyon (nom, adresse, coord) et libellés des zones
 */
(function () {
  'use strict';

  if (window.SKLPlan && window.SKLPlan.version) return;

  /* ==========================================================================
     1. Chemins et constantes
     ========================================================================== */

  var scriptCourant = document.currentScript || (function () {
    var s = document.querySelectorAll('script[src*="plan.js"]');
    return s[s.length - 1];
  })();
  var urlScript = scriptCourant && scriptCourant.src ? scriptCourant.src : location.href;
  function chemin(relatif) { return new URL(relatif, urlScript).href; }

  var FICHIERS = {
    maplibre: chemin('../vendor/maplibre/maplibre-gl.mjs'),
    maplibreCss: chemin('../vendor/maplibre/maplibre-gl.css'),
    css: chemin('../css/plan.css'),
    lieux: chemin('../data/plan-lieux.json'),
    isochrones: chemin('../data/plan-isochrones.json'),
    police: chemin('../fonts/plan-montserrat-500.woff2'),
    policeGrasse: chemin('../fonts/plan-montserrat-600.woff2'),
    embleme: chemin('../img/embleme-skl.webp')
  };

  var SERVICES = {
    tuiles: 'https://tiles.openfreemap.org/planet',
    glyphes: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    completion: 'https://data.geopf.fr/geocodage/completion',
    recherche: 'https://data.geopf.fr/geocodage/search',
    inverse: 'https://data.geopf.fr/geocodage/reverse',
    itineraire: 'https://data.geopf.fr/navigation/itineraire',
    ortho: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS' +
      '&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}'
  };

  var ATTRIBUTION = {
    osm: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
      '<a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> ' +
      '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© contributeurs OpenStreetMap</a>',
    ign: '<a href="https://www.ign.fr/" target="_blank" rel="noopener">© IGN</a>',
    maplibre: '<a href="https://maplibre.org/" target="_blank" rel="noopener">MapLibre</a>'
  };

  var BASE = Object.freeze({
    nom: 'SKL Security',
    adresse: '254 rue Vendôme, 69003 Lyon',
    rue: '254 rue Vendôme',
    codePostal: '69003',
    ville: 'Lyon',
    codeInsee: '69383',
    departement: '69',
    coord: Object.freeze([4.847126, 45.757263]),
    telephone: '07 44 53 92 50',
    telephoneLien: 'tel:+33744539250'
  });

  /* Zones de déplacement
     Métropole de Lyon : 58 communes au COG 2025 (59 jusqu’à la fusion d’Oullins et de Pierre Bénite
     le 1er janvier 2024), relevées dans ADMIN EXPRESS COG (IGN, WFS data.geopf.fr, EPCI 200046977),
     plus les 9 arrondissements de Lyon et l’ancien code de Pierre Bénite (69152) pour les données anciennes. */
  var COMMUNES_METROPOLE = ('69003 69029 69033 69034 69040 69044 69046 69063 69068 69069 69071 69072 69081 ' +
    '69085 69087 69088 69089 69091 69096 69100 69116 69117 69123 69127 69142 69143 69149 69153 69163 69168 ' +
    '69191 69194 69199 69202 69204 69205 69207 69233 69244 69250 69256 69259 69260 69266 69271 69273 69275 ' +
    '69276 69278 69279 69282 69283 69284 69286 69290 69292 69293 69296 ' +
    '69381 69382 69383 69384 69385 69386 69387 69388 69389 69152').split(' ');
  /* Codes postaux dont la population est majoritairement dans la Métropole (repli quand le code INSEE manque) */
  var CODES_POSTAUX_METROPOLE = ('69001 69002 69003 69004 69005 69006 69007 69008 69009 69100 69110 69120 69130 ' +
    '69140 69150 69160 69190 69200 69230 69250 69260 69270 69280 69290 69300 69310 69320 69330 69340 69350 ' +
    '69370 69390 69410 69450 69500 69520 69540 69570 69580 69600 69650 69660 69680 69700 69730 69760 69780 ' +
    '69800 69890 69960').split(' ');
  var DEPARTEMENTS_AURA = ['01', '03', '07', '15', '26', '38', '42', '43', '63', '69', '73', '74'];
  var LIBELLES_ZONES = {
    lyon: 'Lyon et Métropole',
    rhone: 'Rhône hors Métropole',
    aura: 'Auvergne Rhône Alpes',
    france: 'Reste de la France'
  };

  /* Villes vérifiées dans les isochrones IGN (voiture, départ de la base) */
  var ANNEAUX = [
    { minutes: 30, libelle: 'Moins de 30 min', villes: 'Lyon, Villeurbanne, Vénissieux, Givors' },
    { minutes: 60, libelle: 'Moins d’1 h', villes: 'Vienne, Villefranche, Bourgoin, Mâcon' },
    { minutes: 120, libelle: 'Moins de 2 h', villes: 'Saint Étienne, Grenoble, Annecy, Valence' }
  ];

  var LOCALE = {
    'AttributionControl.ToggleAttribution': 'Sources de la carte',
    'AttributionControl.MapFeedback': 'Signaler une erreur de carte',
    'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl et molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MacHelpText': '⌘ et molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MobileHelpText': 'Deux doigts pour déplacer la carte',
    'FullscreenControl.Enter': 'Plein écran',
    'FullscreenControl.Exit': 'Quitter le plein écran',
    'GeolocateControl.FindMyLocation': 'Ma position',
    'GeolocateControl.LocationNotAvailable': 'Position indisponible',
    'LogoControl.Title': 'MapLibre',
    'Map.Title': 'Carte interactive',
    'Marker.Title': 'Repère',
    'NavigationControl.ResetBearing': 'Remettre le nord en haut',
    'NavigationControl.ZoomIn': 'Zoomer',
    'NavigationControl.ZoomOut': 'Dézoomer',
    'Popup.Close': 'Fermer',
    'ScaleControl.Kilometers': 'km',
    'ScaleControl.Meters': 'm'
  };

  var DEFAUTS = {
    commun: {
      theme: 'clair', recherche: false, itineraire: false, satellite: false, relief3d: false,
      geolocalisation: false, pleinEcran: true, fiche: true, legende: true, valeurInitiale: null,
      libelle: 'Lieu de l’événement', placeholder: 'Adresse, ville ou nom du lieu',
      saisieLibre: true, onLieu: null, onEtat: null
    },
    lieu: { recherche: true, itineraire: true, satellite: true, relief3d: true, geolocalisation: true },
    zones: { theme: 'sombre' },
    adresse: { satellite: true, relief3d: true }
  };

  var reduireMouvements = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function sansAnimation() { return !!reduireMouvements.matches; }

  /* ==========================================================================
     2. Utilitaires
     ========================================================================== */

  function erreur(code, detail) {
    var e = new Error(code + (detail ? ' ' + detail : ''));
    e.code = code;
    return e;
  }

  function h(balise, attributs, enfants) {
    var el = document.createElement(balise);
    if (attributs) {
      Object.keys(attributs).forEach(function (cle) {
        var v = attributs[cle];
        if (v === null || v === undefined || v === false) return;
        if (cle === 'class') el.className = v;
        else if (cle === 'texte') el.textContent = v;
        else if (cle === 'svg') el.innerHTML = v; /* constantes internes uniquement */
        else el.setAttribute(cle, v === true ? '' : v);
      });
    }
    (enfants || []).forEach(function (e) {
      if (e === null || e === undefined || e === false) return;
      el.appendChild(typeof e === 'string' ? document.createTextNode(e) : e);
    });
    return el;
  }

  function vider(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

  /* Texte visible conforme aux règles de rédaction : pas de point, pas de tiret, pas de point médian */
  function texteAffiche(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/[‐-―−]/g, ' ')
      .replace(/-/g, ' ')
      .replace(/…/g, ' ')
      .replace(/[·•∙]/g, ' ')
      .replace(/\./g, '')
      .replace(/'/g, '’')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function villeCourte(v) {
    if (!v) return '';
    var m = /^(Paris|Lyon|Marseille)\s+(\d+)(?:er|e|ème)?\s+Arrondissement$/i.exec(v);
    if (m) return m[1] + ' ' + m[2] + (m[2] === '1' ? 'er' : 'e');
    return v;
  }
  function villeSansArrondissement(v) {
    if (!v) return v;
    var m = /^(Paris|Lyon|Marseille)\s+\d+/i.exec(v);
    return m ? m[1] : v;
  }

  var formatUn = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var formatZero = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  function formaterKm(km) {
    if (km === null || km === undefined || isNaN(km)) return '';
    if (km < 0.1) return 'Sur place';
    return (km < 10 ? formatUn.format(km) : formatZero.format(km)) + ' km';
  }
  function formaterDuree(min) {
    if (min === null || min === undefined || isNaN(min)) return '';
    if (min < 1) return '1 min';
    if (min < 60) return Math.round(min) + ' min';
    var h = Math.floor(min / 60), m = Math.round(min - h * 60);
    if (m === 60) { h += 1; m = 0; }
    return h + ' h' + (m ? ' ' + (m < 10 ? '0' + m : m) : '');
  }

  function normaliser(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function jetons(s) { var n = normaliser(s); return n ? n.split(' ') : []; }

  function arrondir(n, d) { var f = Math.pow(10, d); return Math.round(n * f) / f; }

  function distanceMetres(a, b) {
    var R = 6371008.8, rad = Math.PI / 180;
    var dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  }

  function booleen(v, defaut) {
    if (v === undefined || v === null || v === '') return defaut;
    return !/^(false|0|non|no|off)$/i.test(String(v));
  }

  function departementDepuis(codeInsee, codePostal) {
    var c = codeInsee ? String(codeInsee).toUpperCase() : '';
    if (/^\d[\dAB]\d{3}$/.test(c)) return /^9[78]/.test(c) ? c.slice(0, 3) : c.slice(0, 2);
    var p = codePostal ? String(codePostal) : '';
    if (/^\d{5}$/.test(p)) {
      if (/^9[78]/.test(p)) return p.slice(0, 3);
      if (p.slice(0, 2) === '20') return parseInt(p, 10) < 20200 ? '2A' : '2B';
      return p.slice(0, 2);
    }
    return null;
  }

  /* ==========================================================================
     3. Zones
     ========================================================================== */

  function zoneDepuis(o) {
    o = o || {};
    var insee = Array.isArray(o.codeInsee) ? o.codeInsee[0] : o.codeInsee;
    var cp = Array.isArray(o.codePostal) ? o.codePostal[0] : o.codePostal;
    insee = insee ? String(insee).trim().toUpperCase() : '';
    cp = cp ? String(cp).trim() : '';
    var dep = null;
    if (/^\d[\dAB]\d{3}$/.test(insee)) {
      if (COMMUNES_METROPOLE.indexOf(insee) >= 0) return 'lyon';
      dep = departementDepuis(insee, null);
    } else if (/^\d{5}$/.test(cp)) {
      if (CODES_POSTAUX_METROPOLE.indexOf(cp) >= 0) return 'lyon';
      dep = departementDepuis(null, cp);
    } else {
      return null;
    }
    if (dep === '69') return 'rhone';
    return DEPARTEMENTS_AURA.indexOf(dep) >= 0 ? 'aura' : 'france';
  }

  /* ==========================================================================
     4. Réseau
     ========================================================================== */

  function urlAvec(base, params) {
    var u = new URL(base);
    Object.keys(params).forEach(function (k) {
      if (params[k] !== null && params[k] !== undefined) u.searchParams.set(k, params[k]);
    });
    return u.href;
  }

  function obtenirJSON(url, options) {
    options = options || {};
    var controleur = new AbortController();
    var externe = options.signal;
    var relais = function () { controleur.abort(); };
    if (externe) {
      if (externe.aborted) controleur.abort();
      else externe.addEventListener('abort', relais);
    }
    var minuterie = setTimeout(function () { controleur.abort(); }, options.delai || 10000);
    return fetch(url, { signal: controleur.signal, credentials: 'omit' })
      .then(function (r) {
        if (!r.ok) throw erreur('http', r.status);
        return r.json();
      })
      .catch(function (e) {
        if (externe && externe.aborted) throw erreur('abandon');
        if (e && e.code) throw e;
        throw erreur(e && e.name === 'AbortError' ? 'delai' : 'reseau');
      })
      .finally(function () {
        clearTimeout(minuterie);
        if (externe) externe.removeEventListener('abort', relais);
      });
  }

  function calculerItineraire(depart, arrivee, signal) {
    if (distanceMetres(depart, arrivee) < 30) {
      return Promise.resolve({ distanceKm: 0, dureeMin: 0, geometrie: null });
    }
    var url = urlAvec(SERVICES.itineraire, {
      resource: 'bdtopo-osrm', profile: 'car', optimization: 'fastest',
      start: depart[0] + ',' + depart[1], end: arrivee[0] + ',' + arrivee[1],
      geometryFormat: 'geojson', getSteps: 'false', getBbox: 'true'
    });
    return obtenirJSON(url, { signal: signal, delai: 12000 }).then(function (d) {
      if (!d || typeof d.distance !== 'number') throw erreur('itineraire');
      return {
        distanceKm: arrondir(d.distance / 1000, 1),
        dureeMin: Math.max(1, Math.round(d.duration / 60)),
        geometrie: d.geometry || null,
        bbox: d.bbox || null
      };
    });
  }

  function inverser(coord, signal, avecPoi) {
    var adresse = obtenirJSON(urlAvec(SERVICES.inverse, {
      lon: coord[0], lat: coord[1], index: 'address', limit: 1
    }), { signal: signal, delai: 7000 }).then(function (d) {
      return d && d.features && d.features[0] ? d.features[0].properties : null;
    });
    var poi = !avecPoi ? Promise.resolve(null) : obtenirJSON(urlAvec(SERVICES.inverse, {
      lon: coord[0], lat: coord[1], index: 'poi', limit: 6
    }), { signal: signal, delai: 7000 }).then(function (d) {
      var liste = (d && d.features) || [];
      for (var i = 0; i < liste.length; i++) {
        var p = liste[i].properties, cat = (p.category || [])[0];
        var info = CATEGORIES_IGN[cat];
        var nomPoi = p.toponym || (p.name || [])[0] || '';
        if (info && info[2] && info[0] !== 'monument' && p.distance <= 50 && jetons(nomPoi).length >= 2) {
          return { nom: nomPoi, categorie: info[0], exterieur: info[1], nature: cat,
            codeInsee: (p.citycode || [])[0], codePostal: (p.postcode || [])[0], ville: villeSansArrondissement((p.city || [])[0]),
            coord: liste[i].geometry.coordinates };
        }
      }
      return null;
    }).catch(function () { return null; });
    return Promise.all([adresse, poi]).then(function (r) { return { adresse: r[0], poi: r[1] }; });
  }

  /* Code INSEE d’une commune proposée par la complétion (qui ne le donne pas) */
  function chercherCommune(s, signal) {
    return obtenirJSON(urlAvec(SERVICES.recherche, {
      q: s.villeOfficielle || s.nom, index: 'address', type: 'municipality', postcode: s.codePostal || null, limit: 1
    }), { signal: signal, delai: 6000 }).then(function (d) {
      var f = d && d.features && d.features[0];
      if (!f || !f.properties || !f.properties.citycode) return null;
      return { adresse: Object.assign({}, f.properties, { distance: 0 }), poi: null };
    });
  }

  /* ==========================================================================
     5. Recherche (IGN Géoplateforme + répertoire local de lieux d’événements)
     ========================================================================== */

  /* nature IGN : [catégorie affichée, plein air probable, lieu d’événement] */
  var CATEGORIES_IGN = {
    'stade': ['stade', true, true],
    'complexe sportif couvert': ['complexe sportif', false, true],
    'parc des expositions': ['parc des expositions', false, true],
    'château': ['château', false, true],
    'parc de loisirs': ['parc de loisirs', true, true],
    'parc zoologique': ['parc zoologique', true, true],
    'musée': ['musée', false, true],
    'ecomusée': ['musée', false, true],
    'monument': ['monument', false, true],
    'hippodrome': ['hippodrome', true, true],
    'golf': ['golf', true, true],
    'camping': ['camping', true, true],
    'plage': ['plage', true, true],
    'baignade surveillée': ['plage', true, false],
    'patinoire': ['patinoire', false, true],
    'piscine': ['piscine', false, false],
    'centre équestre': ['centre équestre', true, true],
    'haras': ['centre équestre', true, true],
    'mairie': ['mairie', false, true],
    'hôtel de département': ['bâtiment public', false, true],
    'hôtel de région': ['bâtiment public', false, true],
    'hôtel de collectivité': ['bâtiment public', false, true],
    'préfecture': ['bâtiment public', false, false],
    'préfecture de région': ['bâtiment public', false, false],
    'enseignement supérieur': ['enseignement supérieur', false, false],
    'université': ['université', false, true],
    'lycée': ['établissement scolaire', false, false],
    'collège': ['établissement scolaire', false, false],
    'enseignement primaire': ['établissement scolaire', false, false],
    'culte chrétien': ['lieu de culte', false, true],
    'culte musulman': ['lieu de culte', false, false],
    'culte israélite': ['lieu de culte', false, false],
    'culte divers': ['lieu de culte', false, false],
    'office de tourisme': ['office de tourisme', false, false],
    'marché': ['marché', false, true],
    'divers commercial': ['commerce', false, false],
    'divers public ou administratif': ['bâtiment public', false, false],
    'zone d’activité ou d’intérêt': ['lieu', false, false],
    "zone d'activité ou d'intérêt": ['lieu', false, false],
    'hôpital': ['établissement de santé', false, false],
    'etablissement hospitalier': ['établissement de santé', false, false],
    'port': ['port', true, true],
    'aérogare': ['aéroport', false, false],
    'aérodrome': ['aéroport', true, false],
    'gare voyageurs uniquement': ['gare', false, false],
    'gare voyageurs et fret': ['gare', false, false],
    'gare routière': ['gare routière', false, false],
    'station de tramway': ['station de tramway', false, false],
    'station de métro': ['station de métro', false, false],
    'arrêt voyageurs': ['arrêt', false, false],
    'parking': ['parking', true, false],
    'quartier': ['quartier', false, false],
    'lieu-dit habité': ['lieu dit', false, false],
    'lieu-dit non habité': ['lieu dit', true, false],
    'bois': ['site naturel', true, false],
    'lac': ['site naturel', true, false],
    "plan d'eau": ['site naturel', true, false],
    'sommet': ['site naturel', true, false],
    'col': ['site naturel', true, false],
    'ruines': ['site historique', true, false]
  };
  var NATURES_SECONDAIRES = ['station de tramway', 'station de métro', 'arrêt voyageurs', 'gare routière', 'parking',
    'poste de transformation', "château d'eau", 'réservoir', 'construction', 'pont', 'croix', 'calvaire',
    'bassin de natation', 'police', 'gendarmerie', 'caserne de pompiers', 'déchèterie', 'office de tourisme',
    'ecluse', 'passerelle', 'construction ponctuelle', 'construction surfacique', 'héliport', 'aérodrome',
    "autre service déconcentré de l'etat", "administration centrale de l'etat", 'divers public ou administratif',
    'établissement pénitentiaire', 'caserne', "station d'épuration", 'poste', 'bureau ou hôtel des postes',
    'centre de documentation', 'tribunal', 'préfecture', 'sous préfecture', 'sous-préfecture', 'établissement hospitalier',
    'hôpital', 'maison de retraite', 'divers commercial', 'divers industriel', 'usine', 'zone industrielle'];
  var MOTS_TRANSPORT = ['gare', 'station', 'arret', 'parking', 'metro', 'tram', 'tramway', 'aeroport', 'aerogare', 'pont', 'parc relais'];
  var MOTS_VIDES = ('le la les l de du des d un une et en au aux a sur sous rue avenue av bd boulevard place ' +
    'chemin route allee impasse quai cours lieu dit').split(' ');

  /* catégories OpenStreetMap (couche poi du fond) : [catégorie, plein air probable] */
  var CATEGORIES_OSM = {
    hotel: ['hôtel', false], stadium: ['stade', true], theatre: ['salle de spectacle', false],
    arts_centre: ['salle de spectacle', false], music_venue: ['salle de spectacle', false],
    concert_hall: ['salle de spectacle', false], events_venue: ['lieu de réception', false],
    conference_centre: ['centre de congrès', false], convention_centre: ['centre de congrès', false],
    exhibition_centre: ['parc des expositions', false], community_centre: ['salle des fêtes', false],
    cinema: ['cinéma', false], museum: ['musée', false], castle: ['château', false],
    townhall: ['mairie', false], park: ['parc', true], zoo: ['parc zoologique', true],
    theme_park: ['parc de loisirs', true], nightclub: ['discothèque', false], sports_centre: ['complexe sportif', false],
    attraction: ['lieu touristique', true], golf_course: ['golf', true]
  };

  function levenshtein(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var precedente = [], j;
    for (j = 0; j <= b.length; j++) precedente[j] = j;
    for (var i = 1; i <= a.length; i++) {
      var courante = [i], minimum = i;
      for (j = 1; j <= b.length; j++) {
        var c = Math.min(precedente[j] + 1, courante[j - 1] + 1, precedente[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        courante[j] = c;
        if (c < minimum) minimum = c;
      }
      if (minimum > max) return max + 1;
      precedente = courante;
    }
    return precedente[b.length];
  }

  function similarite(q, candidats) {
    var meilleur = 0;
    for (var i = 0; i < candidats.length; i++) {
      var c = candidats[i];
      if (c === q) return 1;
      if (q.length >= 2 && c.indexOf(q) === 0) { meilleur = Math.max(meilleur, 0.9); continue; }
      if (q.length >= 4 && c.length >= 3) {
        var seuil = q.length >= 8 ? 2 : 1;
        var d = levenshtein(q, c, seuil);
        if (d <= seuil) meilleur = Math.max(meilleur, d === 1 ? 0.75 : 0.55);
        else if (q.length >= 5 && c.indexOf(q.slice(0, q.length - 1)) === 0) meilleur = Math.max(meilleur, 0.6);
      }
    }
    return meilleur;
  }

  function analyserRequete(texte) {
    var tous = jetons(texte);
    var utiles = tous.filter(function (j) { return MOTS_VIDES.indexOf(j) < 0; });
    if (!utiles.length) utiles = tous;
    var numero = /^\s*(\d+)/.exec(texte);
    return {
      texte: texte, tous: tous, utiles: utiles,
      transport: tous.some(function (j) { return MOTS_TRANSPORT.indexOf(j) >= 0; }),
      numero: numero ? numero[1] : null
    };
  }

  function pertinence(q, texte, complement) {
    if (!q.utiles.length) return 0;
    var c = jetons(texte), v = complement ? jetons(complement) : [], s = 0;
    q.utiles.forEach(function (j) { s += Math.max(similarite(j, c), v.length ? 0.45 * similarite(j, v) : 0); });
    return s / q.utiles.length;
  }

  var promesseRepertoire = null;
  function chargerRepertoire() {
    if (!promesseRepertoire) {
      promesseRepertoire = obtenirJSON(FICHIERS.lieux, { delai: 8000 }).then(function (d) {
        return (d.lieux || []).map(function (l, i) {
          return {
            id: 'r' + i, source: 'repertoire', type: 'lieu', precision: 'lieu',
            nom: l[0], categorie: l[2], exterieur: !!l[3], coord: [l[4], l[5]], rue: l[6] || null,
            codePostal: l[7] || null, ville: l[8] || null, villeOfficielle: l[8] || null, codeInsee: l[9] || null,
            nature: l[2], jetonsNom: jetons(l[0] + ' ' + String(l[1] || '').replace(/\|/g, ' ')), jetonsVille: jetons(l[8])
          };
        });
      }).catch(function () { promesseRepertoire = null; return []; });
    }
    return promesseRepertoire;
  }

  function chercherRepertoire(liste, q) {
    var sortie = [];
    liste.forEach(function (l) {
      var reste = q.utiles.filter(function (j) { return similarite(j, l.jetonsVille) < 0.9 || similarite(j, l.jetonsNom) >= 0.9; });
      if (!reste.length) return;
      var s = 0;
      reste.forEach(function (j) { s += similarite(j, l.jetonsNom); });
      var p = s / reste.length;
      if (p >= 0.6) sortie.push(Object.assign({}, l, { p: p, rangs: {} }));
    });
    return sortie;
  }

  function depuisCompletion(r, rang, liste) {
    var poi = r.country === 'PositionOfInterest';
    var kind = r.kind || '';
    var nom, type, precision, categorie = null, exterieur = false;
    var premiereLigne = String(r.fulltext || '').split(',')[0];
    if (poi) {
      if (kind === 'administratif') {
        var natures = r.poiType || [];
        if (natures.indexOf('commune') < 0 && natures.indexOf('arrondissement municipal') < 0) return null;
        type = 'adresse'; precision = 'commune';
        nom = (r.names && r.names[0]) || r.city || premiereLigne;
      } else {
        type = 'lieu'; precision = 'lieu';
        nom = (r.names && r.names[0]) || r.street || premiereLigne;
        var info = CATEGORIES_IGN[kind];
        categorie = info ? info[0] : kind;
        exterieur = info ? info[1] : false;
      }
    } else {
      type = 'adresse';
      precision = { housenumber: 'numero', street: 'rue', locality: 'lieu dit', municipality: 'commune' }[kind] || 'rue';
      nom = precision === 'commune' ? (r.city || premiereLigne) : premiereLigne;
    }
    if (!nom || typeof r.x !== 'number') return null;
    var ville = r.city || (precision === 'commune' ? nom : '');
    var rangs = {};
    rangs[liste] = rang;
    return {
      source: 'ign', type: type, precision: precision, nom: nom, categorie: categorie, exterieur: exterieur,
      nature: kind, classification: r.classification || 9, coord: [r.x, r.y],
      codePostal: r.zipcode || (r.zipcodes && r.zipcodes[0]) || null, codeInsee: null,
      ville: villeSansArrondissement(ville), villeOfficielle: ville, rue: null, rangs: rangs
    };
  }

  function noter(s, q) {
    var p = s.source === 'repertoire' ? s.p : pertinence(q, s.nom, (s.villeOfficielle || '') + ' ' + (s.codePostal || ''));
    var rn = s.rangs.n !== undefined ? s.rangs.n : 9;
    var rb = s.rangs.b !== undefined ? s.rangs.b + 0.5 : 9;
    var r = s.source === 'repertoire' ? 1 : Math.max(0, 1 - 0.08 * Math.min(rn, rb));
    var bonus = 0;
    if (s.source === 'repertoire') bonus += 0.12;
    if (s.type === 'lieu' && s.classification <= 4) bonus += 0.05;
    var dep = departementDepuis(s.codeInsee, s.codePostal);
    if (dep === '69') bonus += 0.04;
    else if (DEPARTEMENTS_AURA.indexOf(dep) >= 0) bonus += 0.02;
    if (NATURES_SECONDAIRES.indexOf(s.nature) >= 0 && !q.transport) bonus -= 0.25;
    if (q.numero && s.precision === 'numero' && normaliser(s.nom).indexOf(q.numero + ' ') === 0) bonus += 0.05;
    s.p = p;
    s.score = 0.55 * p + 0.3 * r + bonus;
    return s;
  }

  function doublon(a, b) {
    var d = distanceMetres(a.coord, b.coord);
    var na = normaliser(a.nom), nb = normaliser(b.nom);
    if (na === nb && d < (a.precision === 'commune' || b.precision === 'commune' ? 3000 : 600)) return true;
    if (d < 250 && a.type === 'lieu' && b.type === 'lieu') {
      var qa = analyserRequete(a.nom), qb = analyserRequete(b.nom);
      return pertinence(qa, b.nom) >= 0.85 || pertinence(qb, a.nom) >= 0.85;
    }
    return false;
  }

  /* Deux suggestions qui s’afficheraient à l’identique (mairies annexes d’une même ville) n’en font qu’une */
  function cleAffichage(s) {
    var titre = s.precision === 'commune' ? (s.villeOfficielle || s.nom) : s.nom;
    var type = s.type === 'lieu' ? (s.categorie || 'lieu') : s.precision;
    var ville = s.precision === 'commune' ? s.codePostal : [s.codePostal, villeCourte(s.villeOfficielle)].join(' ');
    return normaliser([titre, type, ville].join(' | '));
  }

  var cacheRecherche = new Map();
  function rechercher(texte, signal) {
    var cle = normaliser(texte);
    if (cacheRecherche.has(cle)) return Promise.resolve(cacheRecherche.get(cle));
    var q = analyserRequete(texte);
    var parametres = { text: texte, type: 'StreetAddress,PositionOfInterest', maximumResponses: 8 };
    var neutre = obtenirJSON(urlAvec(SERVICES.completion, parametres), { signal: signal, delai: 7000 });
    var proche = obtenirJSON(urlAvec(SERVICES.completion, Object.assign({}, parametres, {
      maximumResponses: 6, lonlat: BASE.coord[0] + ',' + BASE.coord[1]
    })), { signal: signal, delai: 7000 });
    return Promise.all([
      chargerRepertoire().then(function (l) { return chercherRepertoire(l, q); }),
      neutre.then(function (d) { return d; }, function (e) { return e; }),
      proche.then(function (d) { return d; }, function (e) { return e; })
    ]).then(function (r) {
      if (signal && signal.aborted) throw erreur('abandon');
      var locaux = r[0], echecs = 0, candidats = [];
      [['n', r[1]], ['b', r[2]]].forEach(function (paire) {
        var d = paire[1];
        if (d instanceof Error || !d || d.status !== 'OK') { echecs += 1; return; }
        (d.results || []).forEach(function (x, i) {
          var s = depuisCompletion(x, i, paire[0]);
          if (!s) return;
          var meme = candidats.filter(function (c) { return normaliser(c.nom) === normaliser(s.nom) && distanceMetres(c.coord, s.coord) < 5; })[0];
          if (meme) meme.rangs[paire[0]] = i;
          else candidats.push(s);
        });
      });
      var tous = locaux.concat(candidats).map(function (s) { return noter(s, q); });
      tous.sort(function (a, b) { return b.score - a.score; });
      var retenus = [];
      tous.forEach(function (s) {
        for (var i = 0; i < retenus.length; i++) {
          if (doublon(retenus[i], s)) {
            if (s.source === 'repertoire' && retenus[i].source !== 'repertoire') retenus[i] = s;
            else if (s.precision === 'commune' && retenus[i].precision === 'commune' && s.nature === 'municipality') {
              retenus[i].coord = s.coord;
              retenus[i].nature = 'municipality';
            }
            return;
          }
        }
        retenus.push(s);
      });
      var meilleurP = retenus.reduce(function (m, s) { return Math.max(m, s.p); }, 0);
      var seuil = Math.max(0.5, meilleurP - 0.3);
      var netPrincipal = retenus.some(function (s) { return s.p >= 0.9 && NATURES_SECONDAIRES.indexOf(s.nature) < 0; });
      var pertinents = retenus.filter(function (s) {
        if (s.p < seuil) return false;
        return !(netPrincipal && !q.transport && NATURES_SECONDAIRES.indexOf(s.nature) >= 0);
      });
      if (!pertinents.length) pertinents = retenus.slice(0, 3);
      var affiches = {};
      pertinents = pertinents.filter(function (s) {
        var k = cleAffichage(s);
        if (affiches[k]) return false;
        affiches[k] = true;
        return true;
      });
      var lieux = pertinents.filter(function (s) { return s.type === 'lieu'; }).slice(0, 5);
      var adresses = pertinents.filter(function (s) { return s.type === 'adresse'; }).slice(0, 5);
      var groupes = [
        { cle: 'lieux', titre: 'Lieux', elements: lieux },
        { cle: 'adresses', titre: 'Adresses', elements: adresses }
      ].filter(function (g) { return g.elements.length; });
      groupes.sort(function (a, b) { return b.elements[0].score - a.elements[0].score; });
      var total = 0;
      groupes.forEach(function (g) {
        g.elements = g.elements.slice(0, Math.max(2, 8 - total));
        total += g.elements.length;
      });
      var resultat = { groupes: groupes, horsLigne: echecs === 2 };
      if (echecs === 0) {
        cacheRecherche.set(cle, resultat);
        if (cacheRecherche.size > 60) cacheRecherche.delete(cacheRecherche.keys().next().value);
      }
      return resultat;
    });
  }

  /* Construit l’objet lieu public à partir d’une suggestion et des enrichissements */
  function composerLieu(s, inversion, trajet, source) {
    var adr = inversion && inversion.adresse;
    var poi = inversion && inversion.poi;
    var type = s.type, categorie = s.categorie || null, exterieur = !!s.exterieur, precision = s.precision;
    var nom = s.nom, nature = s.nature || null;
    if (precision === 'point' && poi) {
      type = 'lieu'; precision = 'lieu'; nom = poi.nom; categorie = poi.categorie; exterieur = poi.exterieur; nature = poi.nature;
    }
    var codeInsee = s.codeInsee || (adr && adr.citycode) || (poi && poi.codeInsee) || null;
    var codePostal = s.codePostal || (adr && adr.postcode) || (poi && poi.codePostal) || null;
    var villeOff = villeSansArrondissement(s.villeOfficielle || (adr && adr.city) || (poi && poi.ville) || null);
    var finAdresse = [codePostal, villeOff].filter(Boolean).join(' ');
    var libelleOff, adresseOff;
    if (type === 'lieu') {
      var rue = s.rue || (adr && adr.distance <= 120 ? adr.name : null);
      libelleOff = nom;
      adresseOff = (rue ? rue + ', ' : '') + finAdresse;
    } else if (precision === 'commune') {
      libelleOff = villeOff || nom;
      adresseOff = finAdresse;
    } else if (precision === 'point') {
      if (adr && adr.name && adr.distance <= 60) {
        libelleOff = adr.name; adresseOff = adr.name + ', ' + finAdresse;
        precision = adr.type === 'housenumber' ? 'numero' : 'rue';
      } else if (adr && adr.name) {
        libelleOff = 'Point placé sur la carte'; adresseOff = 'Près de ' + adr.name + ', ' + finAdresse;
      } else {
        libelleOff = 'Point placé sur la carte'; adresseOff = finAdresse;
      }
    } else {
      libelleOff = nom;
      adresseOff = nom + (finAdresse ? ', ' + finAdresse : '');
    }
    if (type === 'adresse' && precision === 'rue' && /^(place|esplanade|parc|jardin|square|quai|parvis|plaine|champ)\b/i.test(nom || '')) exterieur = true;
    var zone = zoneDepuis({ codeInsee: codeInsee, codePostal: codePostal });
    var coord = s.coord ? [arrondir(s.coord[0], 6), arrondir(s.coord[1], 6)] : null;
    return {
      libelle: texteAffiche(libelleOff),
      adresse: texteAffiche(adresseOff),
      ville: texteAffiche(villeOff),
      codePostal: codePostal,
      codeInsee: codeInsee,
      departement: departementDepuis(codeInsee, codePostal),
      coord: coord,
      type: type,
      categorie: categorie,
      exterieurProbable: exterieur,
      distanceKm: trajet ? trajet.distanceKm : null,
      dureeMin: trajet ? trajet.dureeMin : null,
      zone: zone,
      libelleZone: zone ? LIBELLES_ZONES[zone] : null,
      precision: precision,
      nature: nature,
      source: source || s.source || 'recherche',
      officiel: { libelle: libelleOff, adresse: adresseOff, ville: villeOff }
    };
  }

  /* ==========================================================================
     6. Chargement de MapLibre et des feuilles de style
     ========================================================================== */

  function feuilleChargee(href) {
    var liens = document.querySelectorAll('link[rel~="stylesheet"]');
    for (var i = 0; i < liens.length; i++) if (liens[i].href === href) return liens[i];
    return null;
  }
  function chargerFeuille(href, avant) {
    return new Promise(function (ok) {
      if (feuilleChargee(href)) return ok();
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      l.onload = function () { ok(); };
      l.onerror = function () { ok(); };
      if (avant && avant.parentNode) avant.parentNode.insertBefore(l, avant);
      else document.head.appendChild(l);
    });
  }

  var promesseCss = null;
  function chargerCss() {
    if (!promesseCss) promesseCss = chargerFeuille(FICHIERS.css);
    return promesseCss;
  }

  function webglDisponible() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return false;
      var ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
      return true;
    } catch (e) {
      return false;
    }
  }

  /* Charge en parallèle plan.css, la feuille de MapLibre et le module MapLibre (une seule fois) */
  var promesseChargement = null;
  function charger() {
    if (promesseChargement) return promesseChargement;
    var css = chargerCss();
    promesseChargement = new Promise(function (ok, ko) {
      if (!webglDisponible()) { ko(erreur('webgl')); return; }
      var importer;
      try { importer = new Function('u', 'return import(u)'); } catch (e) { ko(erreur('module')); return; }
      Promise.all([
        css,
        chargerFeuille(FICHIERS.maplibreCss, feuilleChargee(FICHIERS.css)),
        importer(FICHIERS.maplibre)
      ]).then(function (r) {
        var ml = r[2] && r[2].Map ? r[2] : (r[2] && r[2].default);
        if (!ml || !ml.Map) throw erreur('module');
        ok(ml);
      }).catch(function (e) { ko(e && e.code ? e : erreur('module')); });
    });
    promesseChargement.catch(function () { promesseChargement = null; });
    return promesseChargement;
  }

  var promesseIsochrones = null;
  function chargerIsochrones() {
    if (!promesseIsochrones) {
      promesseIsochrones = obtenirJSON(FICHIERS.isochrones, { delai: 8000 })
        .catch(function (e) { promesseIsochrones = null; throw e; });
    }
    return promesseIsochrones;
  }

  /* ==========================================================================
     7. Style de carte aux couleurs SKL (fond OpenFreeMap, schéma OpenMapTiles)
     ========================================================================== */

  function palette(theme) {
    if (theme === 'sombre') {
      return {
        fond: '#151515', eau: '#030303', eauLigne: '#0b0b0b', parc: '#1a1c19', bois: '#191b18', residentiel: '#181818',
        aero: '#1d1d1d', bati: '#202020', batiContour: '#292929', bati3d: '#2a2a2a',
        mineure: '#262626', mineureBord: '#151515', majeure: '#333333', majeureBord: '#1c1c1c',
        autoroute: '#464646', autorouteBord: '#232323', rail: '#2b2b2b', frontiere: '#575757',
        texteLieu: '#cfcfcf', texteVille: '#f2f2f2', texteRue: '#8e8e8e', texteEau: '#5f6a72', texteNumero: '#6b6b6b',
        halo: '#000000', poi: '#d3a148', poiTexte: '#c9a35b', poiHalo: '#000000'
      };
    }
    return {
      fond: '#f2f2f0', eau: '#d4dce2', eauLigne: '#c5d0d8', parc: '#e4e8e0', bois: '#dee4da', residentiel: '#eeeeeb',
      aero: '#e9e9e5', bati: '#e5e5e1', batiContour: '#d7d7d1', bati3d: '#e0e0db',
      mineure: '#ffffff', mineureBord: '#dededa', majeure: '#ffffff', majeureBord: '#d0d0ca',
      autoroute: '#ffffff', autorouteBord: '#bdbdb6', rail: '#cbcbc5', frontiere: '#a9a9a2',
      texteLieu: '#30353b', texteVille: '#1d2125', texteRue: '#5d6268', texteEau: '#61798a', texteNumero: '#8d8d87',
      halo: '#ffffff', poi: '#d3a148', poiTexte: '#8a6421', poiHalo: '#ffffff'
    };
  }

  function interpoler(paires, base) {
    var e = ['interpolate', ['exponential', base || 1.4], ['zoom']];
    for (var i = 0; i < paires.length; i++) e.push(paires[i][0], paires[i][1]);
    return e;
  }
  /* Les noms de la carte suivent aussi les règles de rédaction : tirets remplacés par des espaces,
     points retirés, apostrophes typographiques (remplacements déroulés, les expressions n’ayant pas de « replace ») */
  var compteurVariables = 0;
  function remplacer(expr, cherche, par, fois) {
    if (!fois) return expr;
    var v = 'plan_v' + (++compteurVariables), i = 'plan_i' + compteurVariables;
    return ['let', v, expr, ['let', i, ['index-of', cherche, ['var', v]],
      ['case', ['<', ['var', i], 0], ['var', v],
        ['concat', ['slice', ['var', v], 0, ['var', i]], par,
          remplacer(['slice', ['var', v], ['+', ['var', i], cherche.length]], cherche, par, fois - 1)]]]];
  }
  var NOM_BRUT = ['coalesce', ['get', 'name:fr'], ['get', 'name'], ''];
  var NOM = remplacer(remplacer(remplacer(remplacer(remplacer(remplacer(NOM_BRUT,
    ' \u2013 ', ' ', 2), '\u2013', ' ', 1), ' \u2014 ', ' ', 1), '-', ' ', 5), '.', '', 2), "'", '\u2019', 2);
  var POLICE = ['Noto Sans Regular'];
  var POLICE_GRASSE = ['Noto Sans Bold'];
  var LIGNES = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
  var SURFACES = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
  var POINTS = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false];
  var SOUS_CLASSES_POI = ['hotel', 'stadium', 'theatre', 'arts_centre', 'music_venue', 'concert_hall', 'events_venue',
    'conference_centre', 'convention_centre', 'exhibition_centre', 'community_centre', 'cinema', 'museum', 'castle',
    'townhall', 'zoo', 'theme_park', 'nightclub'];
  var PREMIER_LIBELLE = 'plan-libelle-eau';

  /* Chaque couche porte dans metadata["plan:satellite"] son comportement en vue satellite :
     "masquer", ou un objet de propriétés de peinture à appliquer */
  function couches(P) {
    var sat = function (v) { return { 'plan:satellite': v }; };
    var texteSat = { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.85)', 'text-halo-width': 1.4 };
    var roads = function (classes) { return ['all', LIGNES, ['match', ['get', 'class'], classes, true, false]]; };
    /* Largeurs des voies et de leur liseré (le liseré ajoute un peu de largeur à chaque palier) */
    var pairesMineure = [[12, 0.4], [14, 1.6], [16, 5], [18, 12], [20, 28]];
    var pairesMajeure = [[8, 0.4], [10, 1], [12, 2.2], [14, 4.5], [16, 9], [18, 18], [20, 36]];
    var pairesAutoroute = [[5, 0.6], [8, 1.1], [10, 2], [12, 3.4], [14, 6], [16, 10], [18, 20], [20, 40]];
    var largeurMineure = interpoler(pairesMineure);
    var largeurMajeure = interpoler(pairesMajeure);
    var largeurAutoroute = interpoler(pairesAutoroute);
    var bord = function (paires) {
      return interpoler(paires.map(function (p) { return [p[0], p[1] + (p[0] <= 10 ? 0.6 : p[0] <= 14 ? 1.4 : 2.6)]; }));
    };
    return [
      { id: 'plan-fond', type: 'background', paint: { 'background-color': P.fond }, metadata: sat({ 'background-color': '#1b1b1b' }) },
      {
        id: 'plan-ortho', type: 'raster', source: 'ign', layout: { visibility: 'none' },
        paint: { 'raster-fade-duration': 150 }
      },
      {
        id: 'plan-bois', type: 'fill', source: 'omt', 'source-layer': 'landcover',
        filter: ['all', SURFACES, ['match', ['get', 'class'], ['wood', 'grass'], true, false]],
        paint: { 'fill-color': P.bois, 'fill-opacity': interpoler([[5, 0.5], [10, 1]], 1) }, metadata: sat('masquer')
      },
      {
        id: 'plan-residentiel', type: 'fill', source: 'omt', 'source-layer': 'landuse', maxzoom: 16,
        filter: ['all', SURFACES, ['match', ['get', 'class'], ['residential', 'suburb', 'neighbourhood'], true, false]],
        paint: { 'fill-color': P.residentiel }, metadata: sat('masquer')
      },
      {
        id: 'plan-parc', type: 'fill', source: 'omt', 'source-layer': 'park', filter: SURFACES,
        paint: { 'fill-color': P.parc }, metadata: sat('masquer')
      },
      {
        id: 'plan-eau', type: 'fill', source: 'omt', 'source-layer': 'water',
        filter: ['all', SURFACES, ['!=', ['get', 'brunnel'], 'tunnel']],
        paint: { 'fill-color': P.eau }, metadata: sat('masquer')
      },
      {
        id: 'plan-cours-eau', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 8,
        filter: ['all', LIGNES, ['!=', ['get', 'brunnel'], 'tunnel']],
        paint: { 'line-color': P.eauLigne, 'line-width': interpoler([[8, 0.5], [13, 1.2], [18, 4]]) }, metadata: sat('masquer')
      },
      {
        id: 'plan-aero', type: 'fill', source: 'omt', 'source-layer': 'aeroway', minzoom: 10, filter: SURFACES,
        paint: { 'fill-color': P.aero }, metadata: sat('masquer')
      },
      {
        id: 'plan-bati', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 13,
        paint: { 'fill-color': P.bati, 'fill-outline-color': P.batiContour, 'fill-opacity': interpoler([[13, 0], [14, 1]], 1) },
        metadata: sat('masquer')
      },
      {
        id: 'plan-mineure-bord', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13,
        filter: roads(['minor', 'service']),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': P.mineureBord, 'line-width': bord(pairesMineure) }, metadata: sat('masquer')
      },
      {
        id: 'plan-majeure-bord', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10,
        filter: roads(['trunk', 'primary', 'secondary', 'tertiary']),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': P.majeureBord, 'line-width': bord(pairesMajeure) }, metadata: sat('masquer')
      },
      {
        id: 'plan-autoroute-bord', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 7,
        filter: roads(['motorway']),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': P.autorouteBord, 'line-width': bord(pairesAutoroute) }, metadata: sat('masquer')
      },
      {
        id: 'plan-mineure', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
        filter: roads(['minor', 'service']),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': P.mineure, 'line-width': largeurMineure },
        metadata: sat({ 'line-color': 'rgba(255,255,255,0.28)' })
      },
      {
        id: 'plan-majeure', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 7,
        filter: roads(['trunk', 'primary', 'secondary', 'tertiary']),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': P.majeure, 'line-width': largeurMajeure },
        metadata: sat({ 'line-color': 'rgba(255,255,255,0.5)' })
      },
      {
        id: 'plan-autoroute', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 5,
        filter: roads(['motorway']),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': P.autoroute, 'line-width': largeurAutoroute },
        metadata: sat({ 'line-color': 'rgba(211,161,72,0.8)' })
      },
      {
        id: 'plan-rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11,
        filter: ['all', LIGNES, ['match', ['get', 'class'], ['rail', 'transit'], true, false], ['!=', ['get', 'brunnel'], 'tunnel']],
        paint: { 'line-color': P.rail, 'line-width': interpoler([[11, 0.6], [16, 1.6]]) }, metadata: sat('masquer')
      },
      {
        id: 'plan-frontiere', type: 'line', source: 'omt', 'source-layer': 'boundary',
        filter: ['all', ['match', ['get', 'admin_level'], [2, 4, 6], true, false], ['!=', ['get', 'maritime'], 1]],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': P.frontiere,
          'line-width': ['match', ['get', 'admin_level'], 2, 1.2, 4, 0.9, 0.6],
          'line-dasharray': [3, 2],
          'line-opacity': interpoler([[4, 0.7], [12, 0.45]], 1)
        },
        metadata: sat({ 'line-color': 'rgba(255,255,255,0.6)' })
      },
      {
        id: 'plan-bati-3d', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 14,
        filter: ['!', ['has', 'hide_3d']], layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': P.bati3d,
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.92
        },
        metadata: sat('masquer')
      },
      {
        id: PREMIER_LIBELLE, type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 9,
        filter: POINTS,
        layout: { 'text-field': NOM, 'text-font': POLICE, 'text-size': 12, 'text-letter-spacing': 0.08, 'text-max-width': 8 },
        paint: { 'text-color': P.texteEau, 'text-halo-color': P.halo, 'text-halo-width': 1 }, metadata: sat(texteSat)
      },
      {
        id: 'plan-libelle-riviere', type: 'symbol', source: 'omt', 'source-layer': 'waterway', minzoom: 12,
        filter: ['all', LIGNES, ['has', 'name']],
        layout: {
          'text-field': NOM, 'text-font': POLICE, 'text-size': 11.5, 'text-letter-spacing': 0.1,
          'symbol-placement': 'line', 'symbol-spacing': 400
        },
        paint: { 'text-color': P.texteEau, 'text-halo-color': P.halo, 'text-halo-width': 1 }, metadata: sat(texteSat)
      },
      {
        id: 'plan-numeros', type: 'symbol', source: 'omt', 'source-layer': 'housenumber', minzoom: 17.5,
        layout: { 'text-field': ['get', 'housenumber'], 'text-font': POLICE, 'text-size': 10 },
        paint: { 'text-color': P.texteNumero, 'text-halo-color': P.halo, 'text-halo-width': 1 }, metadata: sat(texteSat)
      },
      {
        id: 'plan-libelle-rue', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 13,
        filter: ['all', LIGNES, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'pedestrian'], true, false]],
        layout: {
          'text-field': NOM, 'text-font': POLICE, 'symbol-placement': 'line', 'text-rotation-alignment': 'map',
          'text-size': interpoler([[13, 10], [16, 12], [18, 13.5]], 1.2), 'text-max-angle': 30, 'symbol-spacing': 350,
          'text-padding': 4
        },
        paint: { 'text-color': P.texteRue, 'text-halo-color': P.halo, 'text-halo-width': 1.3 },
        metadata: sat({ 'text-color': '#f4f4f4', 'text-halo-color': 'rgba(0,0,0,0.85)', 'text-halo-width': 1.3 })
      },
      {
        id: 'plan-poi-point', type: 'circle', source: 'omt', 'source-layer': 'poi', minzoom: 15,
        filter: ['all', POINTS, ['has', 'name'], ['match', ['get', 'subclass'], SOUS_CLASSES_POI, true, false],
          ['<=', ['get', 'rank'], ['step', ['zoom'], 6, 16, 20, 17, 99]]],
        paint: {
          'circle-radius': interpoler([[15, 3], [18, 4.5]], 1), 'circle-color': P.poi,
          'circle-stroke-color': P.poiHalo, 'circle-stroke-width': 1.2
        },
        metadata: sat({ 'circle-stroke-color': '#000000' })
      },
      {
        id: 'plan-poi-libelle', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 15,
        filter: ['all', POINTS, ['has', 'name'], ['match', ['get', 'subclass'], SOUS_CLASSES_POI, true, false],
          ['<=', ['get', 'rank'], ['step', ['zoom'], 6, 16, 20, 17, 99]]],
        layout: {
          'text-field': NOM, 'text-font': POLICE, 'text-size': 11.5, 'text-anchor': 'left', 'text-offset': [0.75, 0],
          'text-max-width': 9, 'symbol-sort-key': ['get', 'rank'], 'text-optional': true
        },
        paint: { 'text-color': P.poiTexte, 'text-halo-color': P.poiHalo, 'text-halo-width': 1.3 },
        metadata: sat({ 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.85)' })
      },
      {
        id: 'plan-libelle-quartier', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 12, maxzoom: 16,
        filter: ['match', ['get', 'class'], ['suburb', 'quarter', 'neighbourhood'], true, false],
        layout: {
          'text-field': NOM, 'text-font': POLICE, 'text-size': interpoler([[12, 10.5], [15, 12.5]], 1),
          'text-transform': 'uppercase', 'text-letter-spacing': 0.12, 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank']
        },
        paint: { 'text-color': P.texteRue, 'text-halo-color': P.halo, 'text-halo-width': 1.2 }, metadata: sat(texteSat)
      },
      {
        id: 'plan-libelle-village', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 10, maxzoom: 16,
        filter: ['match', ['get', 'class'], ['village', 'hamlet'], true, false],
        layout: {
          'text-field': NOM, 'text-font': POLICE, 'text-size': interpoler([[10, 10.5], [14, 13]], 1),
          'text-max-width': 8, 'symbol-sort-key': ['get', 'rank']
        },
        paint: { 'text-color': P.texteLieu, 'text-halo-color': P.halo, 'text-halo-width': 1.3 }, metadata: sat(texteSat)
      },
      {
        id: 'plan-libelle-ville', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 6, maxzoom: 16,
        filter: ['==', ['get', 'class'], 'town'],
        layout: {
          'text-field': NOM, 'text-font': POLICE_GRASSE, 'text-size': interpoler([[6, 10], [10, 12.5], [14, 15]], 1),
          'text-max-width': 8, 'symbol-sort-key': ['get', 'rank']
        },
        paint: { 'text-color': P.texteLieu, 'text-halo-color': P.halo, 'text-halo-width': 1.4 }, metadata: sat(texteSat)
      },
      {
        id: 'plan-libelle-metropole', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 3, maxzoom: 14,
        filter: ['==', ['get', 'class'], 'city'],
        layout: {
          'text-field': NOM, 'text-font': POLICE_GRASSE, 'text-transform': 'uppercase', 'text-letter-spacing': 0.14,
          'text-size': interpoler([[4, 10.5], [8, 13], [12, 16]], 1), 'text-max-width': 9, 'symbol-sort-key': ['get', 'rank'],
          'text-anchor': 'top', 'text-offset': [0, 0.5]
        },
        paint: { 'text-color': P.texteVille, 'text-halo-color': P.halo, 'text-halo-width': 1.5 }, metadata: sat(texteSat)
      },
      {
        id: 'plan-libelle-pays', type: 'symbol', source: 'omt', 'source-layer': 'place', maxzoom: 6,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': NOM, 'text-font': POLICE_GRASSE, 'text-transform': 'uppercase', 'text-letter-spacing': 0.2,
          'text-size': 11, 'text-max-width': 8
        },
        paint: { 'text-color': P.texteRue, 'text-halo-color': P.halo, 'text-halo-width': 1.2 }, metadata: sat(texteSat)
      }
    ];
  }

  /* Villes de repère du mode zones aux petites échelles, à la place des noms du fond (qui montraient
     des villes lointaines coupées par les bords). Noms écrits selon les règles de rédaction. « cote » dit
     où le texte peut se poser, toujours vers l’intérieur de la carte ; le rang fixe l’échelle d’apparition */
  var VILLES_ZONES = [
    ['Lyon', 4.832011, 45.757814, 0, 'base'],
    ['Saint Étienne', 4.387, 45.4397, 1, 'ouest'],
    ['Grenoble', 5.7243, 45.1828, 1, 'sud'],
    ['Genève', 6.1432, 46.2044, 1, 'ouest'],
    ['Clermont Ferrand', 3.1071, 45.7867, 1, 'est seul'],
    ['Annecy', 6.1253, 45.9016, 2, 'ouest'],
    ['Chambéry', 5.9093, 45.5832, 2, 'ouest'],
    ['Valence', 4.9218, 44.9226, 2, 'est'],
    ['Mâcon', 4.811, 46.3259, 2, 'ouest'],
    ['Bourg en Bresse', 5.2411, 46.2049, 3, 'est'],
    ['Villefranche', 4.7244, 45.9851, 3, 'est'],
    ['Vienne', 4.8837, 45.5265, 3, 'ouest'],
    ['Bourgoin', 5.2674, 45.5989, 3, 'est'],
    ['Roanne', 4.072, 46.0434, 3, 'ouest']
  ];
  var IMAGE_VILLE = 'plan-point-ville';
  function villesZones() {
    return {
      type: 'FeatureCollection',
      features: VILLES_ZONES.map(function (v) {
        return { type: 'Feature', properties: { nom: v[0], rang: v[3], cote: v[4] },
          geometry: { type: 'Point', coordinates: [v[1], v[2]] } };
      })
    };
  }
  function couchesVillesZones(P) {
    var E = ['left', [0.8, 0]], O = ['right', [-0.8, 0]], S = ['top', [0, 0.6]], N = ['bottom', [0, -0.6]];
    var ancres = ['match', ['get', 'cote'],
      'est', ['literal', E.concat(S, N)],
      'ouest', ['literal', O.concat(S, N)],
      'sud', ['literal', S.concat(O, N)],
      'est seul', ['literal', E],
      ['literal', ['top', [0, 0.5], 'right', [-2.3, -3.1], 'left', [2.3, -3.1]]]];
    var texteSat = { 'plan:satellite': { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.85)' } };
    var couche = function (id, filtre, minzoom, base) {
      var l = {
        id: id, type: 'symbol', source: 'plan-villes', maxzoom: 8, filter: filtre,
        layout: {
          'text-field': ['get', 'nom'], 'text-font': POLICE_GRASSE, 'text-size': base ? 12.5 : 11.5,
          'text-letter-spacing': base ? 0.14 : 0.02, 'text-variable-anchor-offset': ancres, 'text-justify': 'auto',
          'text-padding': 3, 'text-max-width': 14
        },
        paint: { 'text-color': base ? P.texteVille : P.texteLieu, 'text-halo-color': P.halo, 'text-halo-width': base ? 1.5 : 1.4 },
        metadata: texteSat
      };
      if (minzoom) l.minzoom = minzoom;
      if (base) l.layout['text-transform'] = 'uppercase';
      else { l.layout['icon-image'] = IMAGE_VILLE; l.layout['icon-padding'] = 1; }
      return l;
    };
    /* La dernière couche passe en premier au placement : Lyon, puis les grandes villes */
    return [
      couche('plan-villes-3', ['==', ['get', 'rang'], 3], 5.85),
      couche('plan-villes-2', ['==', ['get', 'rang'], 2], 5.45),
      couche('plan-villes-1', ['==', ['get', 'rang'], 1], 0),
      couche('plan-villes-lyon', ['==', ['get', 'rang'], 0], 0, true)
    ];
  }
  /* Petit carré plein avec liseré, dessiné octet par octet (aucune lecture de canevas) */
  function imageCarre(remplissage, contour, ratio) {
    var cote = 7 * ratio, bord = ratio, data = new Uint8Array(cote * cote * 4);
    var rvb = function (hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    var f = rvb(remplissage), k = rvb(contour);
    for (var y = 0; y < cote; y++) {
      for (var x = 0; x < cote; x++) {
        var dedans = x >= bord && y >= bord && x < cote - bord && y < cote - bord;
        var c = dedans ? f : k, i = (y * cote + x) * 4;
        data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
      }
    }
    return { width: cote, height: cote, data: data };
  }

  function construireStyle(theme, mode) {
    var P = palette(theme);
    var sources = {
      omt: { type: 'vector', url: SERVICES.tuiles, attribution: ATTRIBUTION.osm },
      ign: { type: 'raster', tiles: [SERVICES.ortho], tileSize: 256, maxzoom: 19, attribution: ATTRIBUTION.ign }
    };
    var calques = couches(P);
    if (mode === 'zones') {
      /* Vue d’ensemble : les noms du fond n’apparaissent qu’en zoomant, les villes de repère les remplacent avant */
      calques = calques.filter(function (l) { return l.id !== 'plan-libelle-pays'; }).map(function (l) {
        if (l.id !== 'plan-libelle-ville' && l.id !== 'plan-libelle-metropole') return l;
        var copie = {};
        Object.keys(l).forEach(function (k) { copie[k] = l[k]; });
        copie.minzoom = 8;
        return copie;
      }).concat(couchesVillesZones(P));
      sources['plan-villes'] = { type: 'geojson', data: villesZones() };
    }
    var plages = ['U+0020-007E', 'U+00A0-00FF', 'U+0131', 'U+0152-0153', 'U+02BC', 'U+02C6', 'U+02DA', 'U+02DC',
      'U+2013-2014', 'U+2018-201A', 'U+201C-201E', 'U+2022', 'U+2026', 'U+2039-203A', 'U+20AC', 'U+2122', 'U+2212'];
    return {
      version: 8,
      name: 'SKL Security ' + theme,
      glyphs: SERVICES.glyphes,
      'font-faces': {
        'Noto Sans Regular': [{ url: FICHIERS.police, 'unicode-range': plages }],
        'Noto Sans Bold': [{ url: FICHIERS.policeGrasse, 'unicode-range': plages }]
      },
      sources: sources,
      light: { anchor: 'viewport', color: '#ffffff', intensity: theme === 'sombre' ? 0.2 : 0.28, position: [1.15, 210, 30] },
      layers: calques
    };
  }

  /* ==========================================================================
     8. Pictogrammes (constantes internes)
     ========================================================================== */

  function svg(chemin, taille) {
    taille = taille || 20;
    return '<svg width="' + taille + '" height="' + taille + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false">' + chemin + '</svg>';
  }
  var ICONES = {
    plus: svg('<path d="M5 12h14M12 5v14"/>'),
    moins: svg('<path d="M5 12h14"/>'),
    viser: svg('<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><rect x="11" y="11" width="2" height="2" fill="currentColor" stroke="none"/>'),
    position: svg('<path d="M20.5 3.5l-6.8 17-2.6-7.6-7.6-2.6z"/>'),
    agrandir: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
    reduire: svg('<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>'),
    loupe: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5"/>', 20),
    croix: svg('<path d="M6 6l12 12M18 6L6 18"/>', 18),
    fleche: svg('<path d="M7 17L17 7M9 7h8v8"/>', 16),
    trajet: svg('<path d="M6 19a2 2 0 1 0 0-.01M18 7a2 2 0 1 0 0-.01M6 17V11a4 4 0 0 1 4-4h6"/>', 18),
    lieu: svg('<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><rect x="10.5" y="8.5" width="3" height="3" fill="currentColor" stroke="none"/>', 18),
    rue: svg('<path d="M4 20L9 4M20 20L15 4M12 6v2M12 11v2M12 16v2"/>', 18)
  };

  /* ==========================================================================
     9. Instance de carte
     ========================================================================== */

  var REGISTRE = new Map();
  var compteur = 0;

  function lireDonnees(el) {
    var d = el.dataset || {}, o = {};
    if (d.theme) o.theme = d.theme;
    ['recherche', 'itineraire', 'satellite', 'relief3d', 'geolocalisation', 'pleinEcran', 'fiche', 'legende', 'saisieLibre']
      .forEach(function (k) { if (d[k] !== undefined) o[k] = booleen(d[k], undefined); });
    if (d.libelle) o.libelle = d.libelle;
    if (d.placeholder) o.placeholder = d.placeholder;
    return o;
  }

  function Plan(el, options) {
    options = options || {};
    var mode = options.mode || (el.dataset && el.dataset.plan) || 'lieu';
    if (['lieu', 'zones', 'adresse'].indexOf(mode) < 0) mode = 'lieu';
    this.id = 'plan' + (++compteur);
    this.el = el;
    this.mode = mode;
    this.options = Object.assign({}, DEFAUTS.commun, DEFAUTS[mode], lireDonnees(el), options, { mode: mode });
    if (this.options.theme !== 'sombre') this.options.theme = 'clair';
    this.carte = null;
    this.ml = null;
    this.lieu = null;
    this.dom = null;
    this.rech = null;
    this.etat = 'attente';
    this._nettoyages = [];
    this._controleurs = {};
    this._jeton = 0;
    this._satellite = false;
    this._relief = false;
    this._pleinEcran = false;
    this._suggestions = [];
    this._actif = -1;
    this._origine = Array.prototype.slice.call(el.childNodes);
    this._classesOrigine = el.className;
    var self = this;
    this.api = {
      element: el,
      mode: mode,
      get etat() { return self.etat; },
      get carteDisponible() { return self.etat === 'prete'; },
      get carte() { return self.carte; },
      get lieu() { return self.lieu; },
      definirLieu: function (lieu, opts) { return self.definirLieu(lieu, opts); },
      effacer: function () { self.effacer(); },
      centrer: function () { self.centrer(); },
      redimensionner: function () { self.redimensionner(); },
      detruire: function () { self.detruire(); }
    };
  }

  Plan.prototype._ecouter = function (cible, type, fn, opts) {
    cible.addEventListener(type, fn, opts);
    this._nettoyages.push(function () { cible.removeEventListener(type, fn, opts); });
  };

  Plan.prototype._controleur = function (cle) {
    if (this._controleurs[cle]) this._controleurs[cle].abort();
    this._controleurs[cle] = new AbortController();
    return this._controleurs[cle].signal;
  };

  Plan.prototype._changerEtat = function (etat, detail) {
    this.etat = etat;
    var el = this.el;
    ['chargement', 'prete', 'secours'].forEach(function (e) { el.classList.toggle('plan--' + e, e === etat); });
    if (etat === 'detruite') return;
    if (typeof this.options.onEtat === 'function') {
      try { this.options.onEtat(etat, detail || null); } catch (e) { console.error(e); }
    }
    this.el.dispatchEvent(new CustomEvent('plan:etat', { bubbles: true, detail: { etat: etat, detail: detail || null } }));
  };

  /* ---------- 9.1 Coque HTML (visible avant la carte et en repli) ---------- */

  Plan.prototype._construireCoque = function () {
    var o = this.options, el = this.el, self = this;
    vider(el);
    el.classList.add('plan', 'plan--' + this.mode, 'plan--' + o.theme);
    this.dom = {};

    if (this.mode === 'lieu' && o.recherche) {
      el.classList.add('plan--avec-recherche');
      el.appendChild(this._construireRecherche());
    }

    var scene = h('div', { class: 'plan__scene' });
    var carte = h('div', { class: 'plan__carte' });
    var attente = h('div', { class: 'plan__attente', 'aria-hidden': 'true' }, [
      h('span', { class: 'plan__attente-texte', texte: 'Chargement de la carte' }),
      h('span', { class: 'plan__attente-barre' })
    ]);
    var message = h('p', { class: 'plan__message', role: 'status', 'aria-live': 'polite', hidden: true });
    scene.appendChild(carte);
    scene.appendChild(attente);
    scene.appendChild(message);
    el.appendChild(scene);
    this.dom.scene = scene;
    this.dom.carte = carte;
    this.dom.attente = attente;
    this.dom.message = message;

    if (this.mode === 'lieu' && o.fiche) el.appendChild(this._construireFicheLieu());
    if (this.mode === 'zones' && o.legende) el.appendChild(this._construireLegende());
    if (this.mode === 'adresse' && o.fiche) el.appendChild(this._construireFicheAdresse());

    var annonce = h('p', { class: 'plan__masque', role: 'status', 'aria-live': 'polite' });
    el.appendChild(annonce);
    this.dom.annonce = annonce;

    if (typeof ResizeObserver !== 'undefined') {
      var attenteRedim = 0;
      var ro = new ResizeObserver(function () {
        cancelAnimationFrame(attenteRedim);
        attenteRedim = requestAnimationFrame(function () { self.redimensionner(); });
      });
      ro.observe(el);
      this._nettoyages.push(function () { ro.disconnect(); cancelAnimationFrame(attenteRedim); });
    } else {
      this._ecouter(window, 'resize', function () { self.redimensionner(); });
    }
    if (o.valeurInitiale) this.definirLieu(o.valeurInitiale, { notifier: false });
  };

  Plan.prototype._annoncer = function (texte) {
    var a = this.dom.annonce;
    if (!a) return;
    a.textContent = '';
    setTimeout(function () { a.textContent = texte; }, 30);
  };

  Plan.prototype._afficherMessage = function (texte, duree) {
    var m = this.dom.message;
    if (!m) return;
    clearTimeout(this._minuterieMessage);
    if (!texte) { m.hidden = true; m.textContent = ''; return; }
    m.textContent = texte;
    m.hidden = false;
    if (duree !== 0) {
      this._minuterieMessage = setTimeout(function () { m.hidden = true; }, duree || 5000);
    }
  };

  /* ---------- 9.2 Recherche (combobox ARIA 1.2) ---------- */

  Plan.prototype._construireRecherche = function () {
    var o = this.options, self = this, id = this.id;
    var champ = h('input', {
      id: id + '-champ', class: 'plan__saisie', type: 'text', role: 'combobox',
      'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': id + '-liste',
      autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search',
      placeholder: o.placeholder
    });
    var vide = h('button', { type: 'button', class: 'plan__vider', 'aria-label': 'Effacer la recherche', hidden: true, svg: ICONES.croix });
    var liste = h('div', { id: id + '-liste', class: 'plan__liste', role: 'listbox', 'aria-label': 'Suggestions' });
    var etat = h('p', { class: 'plan__etat-recherche', hidden: true });
    var panneau = h('div', { class: 'plan__suggestions', hidden: true }, [liste, etat]);
    var bloc = h('div', { class: 'plan__recherche' }, [
      h('label', { class: 'plan__libelle', for: id + '-champ', texte: o.libelle }),
      h('div', { class: 'plan__champ' }, [h('span', { class: 'plan__loupe', svg: ICONES.loupe }), champ, vide]),
      panneau
    ]);
    this.dom = this.dom || {};
    this.rech = { bloc: bloc, champ: champ, vide: vide, liste: liste, etat: etat, panneau: panneau };

    var minuterie = 0;
    this._ecouter(champ, 'input', function () {
      vide.hidden = !champ.value;
      clearTimeout(minuterie);
      var texte = champ.value.trim();
      if (texte.length < 3) {
        self._abandonnerRecherche();
        if (!texte.length && document.activeElement === champ) self._suggestionsInitiales();
        else self._fermerListe();
        return;
      }
      self._etatRecherche('Recherche en cours', 'chargement');
      minuterie = setTimeout(function () { self._lancerRecherche(texte); }, 200);
    });
    this._ecouter(champ, 'focus', function () {
      if (!champ.value.trim()) self._suggestionsInitiales();
      else if (self._suggestions.length) self._ouvrirListe();
      chargerRepertoire();
    });
    this._ecouter(champ, 'keydown', function (e) { self._clavier(e); });
    this._ecouter(champ, 'blur', function () {
      setTimeout(function () { if (!bloc.contains(document.activeElement)) self._fermerListe(); }, 120);
    });
    this._ecouter(vide, 'click', function () {
      champ.value = '';
      vide.hidden = true;
      self._fermerListe();
      champ.focus();
      if (self.lieu) self.effacer();
    });
    this._ecouter(liste, 'mousedown', function (e) { e.preventDefault(); });
    this._ecouter(liste, 'click', function (e) {
      var opt = e.target.closest('[role="option"]');
      if (opt) self._valider(parseInt(opt.getAttribute('data-index'), 10));
    });
    this._ecouter(liste, 'mousemove', function (e) {
      var opt = e.target.closest('[role="option"]');
      if (opt) self._activer(parseInt(opt.getAttribute('data-index'), 10), false);
    });
    return bloc;
  };

  Plan.prototype._abandonnerRecherche = function () {
    if (this._controleurs.recherche) this._controleurs.recherche.abort();
  };

  Plan.prototype._etatRecherche = function (texte, type, aide) {
    var r = this.rech;
    if (!r) return;
    vider(r.etat);
    if (texte) {
      r.etat.appendChild(h('span', { texte: texte }));
      if (type === 'chargement') r.etat.appendChild(h('span', { class: 'plan__attente-barre' }));
      if (aide) r.etat.appendChild(h('span', { class: 'plan__etat-aide', texte: aide }));
    }
    r.etat.hidden = !texte;
    r.etat.className = 'plan__etat-recherche' + (type ? ' plan__etat-recherche--' + type : '');
    if (texte) this._ouvrirListe();
  };

  Plan.prototype._suggestionsInitiales = function () {
    var options = [];
    if (this.options.geolocalisation && navigator.geolocation) {
      options.push({ special: 'position', nom: 'Utiliser ma position', detail: 'Localisation de cet appareil' });
    }
    this._afficherSuggestions(options.length ? [{ cle: 'actions', titre: null, elements: options }] : [], '');
  };

  Plan.prototype._lancerRecherche = function (texte) {
    var self = this;
    var signal = this._controleur('recherche');
    rechercher(texte, signal).then(function (res) {
      if (signal.aborted || self.rech.champ.value.trim() !== texte) return;
      var groupes = res.groupes.slice();
      var n = groupes.reduce(function (t, g) { return t + g.elements.length; }, 0);
      if (!n && res.horsLigne) {
        self._recherchePerdue(texte);
        return;
      }
      if (!n) {
        self._afficherSuggestions([], texte);
        self._etatRecherche('Aucun résultat pour « ' + texteAffiche(texte) + ' »', 'vide',
          'Vérifiez l’orthographe ou précisez la ville');
        self._annoncer('Aucun résultat');
        return;
      }
      if (res.horsLigne && self.options.saisieLibre) {
        groupes.push({ cle: 'saisie', titre: null, elements: [{ special: 'saisie', nom: 'Garder l’adresse saisie', detail: texte }] });
      }
      self._afficherSuggestions(groupes, texte);
      self._etatRecherche(res.horsLigne ? 'Recherche d’adresses indisponible pour le moment' : '', res.horsLigne ? 'erreur' : '');
      self._annoncer(n + (n > 1 ? ' suggestions' : ' suggestion') + ', flèches haut et bas pour parcourir');
    }).catch(function (e) {
      if (e && e.code === 'abandon') return;
      self._recherchePerdue(texte);
    });
  };

  Plan.prototype._recherchePerdue = function (texte) {
    var groupes = [];
    if (this.options.saisieLibre) {
      groupes.push({ cle: 'saisie', titre: null, elements: [{ special: 'saisie', nom: 'Garder l’adresse saisie', detail: texte }] });
    }
    this._afficherSuggestions(groupes, texte);
    this._etatRecherche('Recherche indisponible pour le moment', 'erreur');
    this._annoncer('Recherche indisponible pour le moment');
  };

  Plan.prototype._afficherSuggestions = function (groupes, texte) {
    var r = this.rech, self = this, index = 0, id = this.id;
    vider(r.liste);
    this._suggestions = [];
    this._actif = -1;
    r.champ.removeAttribute('aria-activedescendant');
    var q = texte ? analyserRequete(texte) : null;
    groupes.forEach(function (g, gi) {
      var conteneur = r.liste;
      if (g.titre) {
        var idTitre = id + '-groupe-' + gi;
        conteneur = h('div', { role: 'group', class: 'plan__groupe', 'aria-labelledby': idTitre }, [
          h('div', { class: 'plan__groupe-titre', id: idTitre, role: 'presentation', texte: g.titre })
        ]);
        r.liste.appendChild(conteneur);
      }
      g.elements.forEach(function (s) {
        var i = index++;
        self._suggestions.push(s);
        conteneur.appendChild(self._option(s, i, q));
      });
    });
    r.etat.hidden = true;
    if (this._suggestions.length) this._ouvrirListe();
    else if (!texte) this._fermerListe();
  };

  Plan.prototype._option = function (s, i, q) {
    var id = this.id + '-option-' + i;
    var titre = h('span', { class: 'plan__option-titre' });
    var meta = h('span', { class: 'plan__option-meta' });
    var icone = 'rue';
    if (s.special === 'position') icone = 'position';
    else if (s.special === 'saisie') icone = 'loupe';
    else if (s.type === 'lieu') icone = 'lieu';
    if (s.special) {
      titre.textContent = s.nom;
      meta.appendChild(h('span', { class: 'plan__option-ville', texte: texteAffiche(s.detail) }));
    } else {
      surligner(titre, texteAffiche(s.precision === 'commune' ? (s.villeOfficielle || s.nom) : s.nom), q);
      var typeTexte = s.type === 'lieu' ? (s.categorie || 'lieu') :
        ({ numero: 'adresse', rue: 'voie', 'lieu dit': 'lieu dit', commune: 'commune' }[s.precision] || 'adresse');
      meta.appendChild(h('span', { class: 'plan__option-type', texte: texteAffiche(typeTexte) }));
      var ville = s.precision === 'commune' ? s.codePostal : [s.codePostal, villeCourte(s.villeOfficielle)].filter(Boolean).join(' ');
      if (ville) meta.appendChild(h('span', { class: 'plan__option-ville', texte: texteAffiche(ville) }));
    }
    return h('div', {
      id: id, role: 'option', class: 'plan__option' + (s.special ? ' plan__option--action' : ''),
      'aria-selected': 'false', 'data-index': String(i)
    }, [h('span', { class: 'plan__option-icone', svg: ICONES[icone] }), h('span', { class: 'plan__option-textes' }, [titre, meta])]);
  };

  function surligner(el, texte, q) {
    if (!q || !q.tous.length) { el.textContent = texte; return; }
    var mots = texte.split(/(\s+)/);
    mots.forEach(function (m) {
      var n = normaliser(m);
      var trouve = n && q.tous.some(function (j) { return j.length >= 2 && (n === j || n.indexOf(j) === 0); });
      if (trouve) el.appendChild(h('b', { texte: m }));
      else el.appendChild(document.createTextNode(m));
    });
  }

  Plan.prototype._ouvrirListe = function () {
    var r = this.rech;
    if (!r) return;
    if (!this._suggestions.length && r.etat.hidden) { this._fermerListe(); return; }
    r.panneau.hidden = false;
    r.champ.setAttribute('aria-expanded', this._suggestions.length ? 'true' : 'false');
    this.el.classList.add('plan--liste-ouverte');
    /* La liste reste dans la hauteur de la carte quand c’est possible */
    var scene = this.dom && this.dom.scene && this.dom.scene.getBoundingClientRect();
    var haut = r.panneau.getBoundingClientRect().top;
    var dispo = scene && scene.height > 0 && !this.el.classList.contains('plan--secours') ? scene.bottom - haut - 12 : 0;
    r.panneau.style.maxHeight = dispo > 0 ? Math.max(232, Math.min(dispo, 448)) + 'px' : '';
  };

  Plan.prototype._fermerListe = function () {
    var r = this.rech;
    if (!r) return;
    r.panneau.hidden = true;
    r.champ.setAttribute('aria-expanded', 'false');
    r.champ.removeAttribute('aria-activedescendant');
    this._actif = -1;
    this.el.classList.remove('plan--liste-ouverte');
  };

  Plan.prototype._activer = function (i, defiler) {
    var r = this.rech;
    var options = r.liste.querySelectorAll('[role="option"]');
    if (!options.length) return;
    if (i < 0) i = options.length - 1;
    if (i >= options.length) i = 0;
    for (var k = 0; k < options.length; k++) options[k].setAttribute('aria-selected', k === i ? 'true' : 'false');
    this._actif = i;
    r.champ.setAttribute('aria-activedescendant', options[i].id);
    if (defiler !== false) options[i].scrollIntoView({ block: 'nearest' });
  };

  Plan.prototype._clavier = function (e) {
    var r = this.rech, ouvert = !r.panneau.hidden && this._suggestions.length;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!ouvert) { if (this._suggestions.length) { this._ouvrirListe(); this._activer(0); } else if (!r.champ.value.trim()) this._suggestionsInitiales(); return; }
        this._activer(this._actif + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!ouvert) { if (this._suggestions.length) { this._ouvrirListe(); this._activer(this._suggestions.length - 1); } return; }
        this._activer(this._actif - 1);
        break;
      case 'Enter':
        e.preventDefault();
        if (ouvert) this._valider(this._actif >= 0 ? this._actif : 0);
        break;
      case 'Escape':
        if (!r.panneau.hidden) { e.preventDefault(); this._fermerListe(); }
        else if (r.champ.value) { e.preventDefault(); r.champ.value = ''; r.vide.hidden = true; }
        break;
      case 'Tab':
        this._fermerListe();
        break;
    }
  };

  Plan.prototype._valider = function (i) {
    var s = this._suggestions[i];
    if (!s) return;
    var r = this.rech;
    this._fermerListe();
    if (s.special === 'position') { r.champ.value = ''; this._localiser(); return; }
    if (s.special === 'saisie') { this._saisieLibre(s.detail); return; }
    r.champ.value = texteAffiche(s.precision === 'commune' ? (s.villeOfficielle || s.nom) : s.nom) +
      (s.precision !== 'commune' && s.villeOfficielle ? ', ' + texteAffiche(villeCourte(s.villeOfficielle)) : '');
    r.vide.hidden = false;
    this._choisir(s, s.source === 'repertoire' ? 'repertoire' : 'recherche');
  };

  Plan.prototype._saisieLibre = function (texte) {
    var cp = /\b(\d{5})\b/.exec(texte);
    var lieu = {
      libelle: texteAffiche(texte), adresse: texteAffiche(texte), ville: null,
      codePostal: cp ? cp[1] : null, codeInsee: null, departement: cp ? departementDepuis(null, cp[1]) : null,
      coord: null, type: 'adresse', categorie: null, exterieurProbable: false, distanceKm: null, dureeMin: null,
      zone: cp ? zoneDepuis({ codePostal: cp[1] }) : null, libelleZone: null, precision: 'saisie', nature: null,
      source: 'saisie', officiel: { libelle: texte, adresse: texte, ville: null }
    };
    lieu.libelleZone = lieu.zone ? LIBELLES_ZONES[lieu.zone] : null;
    this._jeton++;
    if (this._controleurs.choix) this._controleurs.choix.abort();
    if (this._repere) { this._repere.remove(); this._repere = null; }
    this._trajet = null;
    this._tracerTrajet(null);
    this.lieu = lieu;
    this._afficherLieu(lieu);
    this._notifier(lieu);
  };

  /* ---------- 9.3 Choix d’un lieu, enrichissement, itinéraire ---------- */

  Plan.prototype._choisir = function (s, source) {
    var self = this, jeton = ++this._jeton;
    var signal = this._controleur('choix');
    var provisoire = {
      libelle: texteAffiche(s.nom || 'Point placé sur la carte'), adresse: '', type: s.type, categorie: s.categorie,
      coord: s.coord, exterieurProbable: !!s.exterieur
    };
    this._poserRepere(s.coord, provisoire.libelle);
    this._afficherLieu(provisoire, { enCours: true });
    this._cadrer(s.coord, null);
    var inversion;
    if (s.codeInsee && s.precision !== 'point') inversion = Promise.resolve(null);
    else if (s.precision === 'commune') {
      inversion = chercherCommune(s, signal).then(function (r) { return r || inverser(s.coord, signal, false); });
    } else inversion = inverser(s.coord, signal, s.precision === 'point' && source !== 'geolocalisation');
    var trajet = calculerItineraire(BASE.coord, s.coord, signal);
    Promise.all([
      inversion.catch(function () { return null; }),
      trajet.catch(function () { return null; })
    ]).then(function (r) {
      if (jeton !== self._jeton || self.etat === 'detruite') return;
      var lieu = composerLieu(s, r[0], r[1], source);
      self.lieu = lieu;
      self._trajet = r[1];
      self._poserRepere(lieu.coord, lieu.libelle);
      self._afficherLieu(lieu);
      self._tracerTrajet(r[1]);
      if (r[1] && r[1].geometrie) self._cadrer(lieu.coord, r[1]);
      self._notifier(lieu);
      self._annoncer(lieu.libelle + (lieu.distanceKm !== null ? ', ' + formaterKm(lieu.distanceKm) + ', ' + formaterDuree(lieu.dureeMin) + ' en voiture' : ''));
    });
  };

  Plan.prototype._placer = function (coord, source, poiCarte) {
    var s;
    if (poiCarte) {
      s = { type: 'lieu', precision: 'lieu', nom: poiCarte.nom, categorie: poiCarte.categorie, exterieur: poiCarte.exterieur,
        nature: poiCarte.nature, coord: coord, codeInsee: null, codePostal: null, source: source };
    } else {
      s = { type: 'adresse', precision: 'point', nom: null, coord: coord, codeInsee: null, codePostal: null, source: source };
    }
    if (this.rech) { this.rech.champ.value = ''; this.rech.vide.hidden = true; this._fermerListe(); }
    this._choisir(s, source);
  };

  function texteChamp(lieu) {
    if (!lieu) return '';
    if (lieu.precision === 'point' || lieu.precision === 'saisie') return lieu.adresse || lieu.libelle || '';
    if (lieu.precision === 'commune') return lieu.libelle || '';
    return (lieu.libelle || '') + (lieu.ville && lieu.ville !== lieu.libelle ? ', ' + lieu.ville : '');
  }

  Plan.prototype._notifier = function (lieu) {
    if (this.rech && lieu && lieu.source !== 'saisie') {
      this.rech.champ.value = texteChamp(lieu);
      this.rech.vide.hidden = !this.rech.champ.value;
    }
    if (typeof this.options.onLieu === 'function') {
      try { this.options.onLieu(lieu); } catch (e) { console.error(e); }
    }
    this.el.dispatchEvent(new CustomEvent('plan:lieu', { bubbles: true, detail: { lieu: lieu } }));
  };

  /* Affiche un lieu fourni par la page (lieu déjà choisi, brouillon restauré)
     Sans { notifier: true }, onLieu n’est pas appelé */
  Plan.prototype.definirLieu = function (lieu, opts) {
    opts = opts || {};
    var self = this;
    if (!this.dom) {
      this.options.valeurInitiale = lieu || null;
      return Promise.resolve(lieu || null);
    }
    if (!lieu) {
      this.effacer({ silencieux: !opts.notifier });
      return Promise.resolve(null);
    }
    var lieuCopie = Object.assign({}, lieu);
    if (lieuCopie.coord) lieuCopie.coord = [Number(lieuCopie.coord[0]), Number(lieuCopie.coord[1])];
    if (lieuCopie.coord && (isNaN(lieuCopie.coord[0]) || isNaN(lieuCopie.coord[1]))) lieuCopie.coord = null;
    if (!lieuCopie.zone) lieuCopie.zone = zoneDepuis(lieuCopie);
    if (lieuCopie.zone && !lieuCopie.libelleZone) lieuCopie.libelleZone = LIBELLES_ZONES[lieuCopie.zone];
    var jeton = ++this._jeton;
    if (this._controleurs.choix) this._controleurs.choix.abort();
    this.lieu = lieuCopie;
    this._trajet = null;
    if (this.rech) {
      this.rech.champ.value = texteChamp(lieuCopie);
      this.rech.vide.hidden = !this.rech.champ.value;
    }
    if (!lieuCopie.coord) {
      if (this._repere) { this._repere.remove(); this._repere = null; }
      this._tracerTrajet(null);
      this._afficherLieu(lieuCopie);
      if (opts.notifier) this._notifier(lieuCopie);
      return Promise.resolve(lieuCopie);
    }
    var connu = typeof lieuCopie.distanceKm === 'number';
    this._poserRepere(lieuCopie.coord, lieuCopie.libelle);
    this._afficherLieu(lieuCopie, { enCours: !connu && this.options.itineraire });
    this._cadrer(lieuCopie.coord, null, true);
    var signal = this._controleur('choix');
    var trajet = this.options.itineraire || !connu ? calculerItineraire(BASE.coord, lieuCopie.coord, signal) : Promise.resolve(null);
    return trajet.catch(function () { return null; }).then(function (t) {
      if (jeton !== self._jeton || self.etat === 'detruite') return self.lieu;
      self._trajet = t;
      if (t) { lieuCopie.distanceKm = t.distanceKm; lieuCopie.dureeMin = t.dureeMin; }
      self._afficherLieu(lieuCopie);
      self._tracerTrajet(t);
      if (t) self._cadrer(lieuCopie.coord, t, true);
      if (opts.notifier) self._notifier(lieuCopie);
      return lieuCopie;
    });
  };

  /* Retire le lieu ; onLieu(null) seulement s’il y avait un lieu, pour éviter les boucles */
  Plan.prototype.effacer = function (opts) {
    if (!this.dom) { this.options.valeurInitiale = null; return; }
    var avait = !!this.lieu || !!this._repere;
    this._jeton++;
    if (this._controleurs.choix) this._controleurs.choix.abort();
    this.lieu = null;
    this._trajet = null;
    if (this._repere) { this._repere.remove(); this._repere = null; }
    this._tracerTrajet(null);
    if (this.dom.fiche && this.mode === 'lieu') { this.dom.fiche.hidden = true; vider(this.dom.ficheCorps); }
    this.el.classList.remove('plan--avec-lieu');
    if (this.rech) { this.rech.champ.value = ''; this.rech.vide.hidden = true; this._fermerListe(); }
    this._ajusterMarges();
    if (avait && !(opts && opts.silencieux)) {
      this._annoncer('Lieu retiré');
      this._notifier(null);
    }
  };

  /* ---------- 9.4 Fiches ---------- */

  Plan.prototype._construireFicheLieu = function () {
    var corps = h('div', { class: 'plan__fiche-corps' });
    var fiche = h('section', { class: 'plan__fiche plan__fiche--lieu', 'aria-label': 'Lieu choisi', hidden: true }, [corps]);
    this.dom.fiche = fiche;
    this.dom.ficheCorps = corps;
    return fiche;
  };

  Plan.prototype._afficherLieu = function (lieu, opts) {
    if (!this.dom || !this.dom.ficheCorps) return;
    opts = opts || {};
    var self = this, c = this.dom.ficheCorps;
    vider(c);
    this.el.classList.add('plan--avec-lieu');
    var type = lieu.type === 'lieu' ? (lieu.categorie || 'lieu') :
      ({ commune: 'commune', numero: 'adresse', rue: 'voie', 'lieu dit': 'lieu dit', saisie: 'adresse saisie', point: 'point sur la carte' }[lieu.precision] || 'adresse');
    c.appendChild(h('p', { class: 'plan__fiche-type', texte: texteAffiche(type) }));
    c.appendChild(h('p', { class: 'plan__fiche-titre', texte: lieu.libelle || '' }));
    var adresseVue = lieu.adresse || '';
    if (lieu.libelle && adresseVue.indexOf(lieu.libelle + ', ') === 0) adresseVue = adresseVue.slice(lieu.libelle.length + 2);
    if (adresseVue && adresseVue !== lieu.libelle) c.appendChild(h('p', { class: 'plan__fiche-adresse', texte: adresseVue }));
    if (lieu.exterieurProbable) c.appendChild(h('p', { class: 'plan__fiche-note', texte: 'Lieu probablement en plein air' }));
    var connu = typeof lieu.distanceKm === 'number';
    if (opts.enCours) {
      c.appendChild(h('p', { class: 'plan__fiche-chargement' }, [h('span', { texte: 'Calcul du trajet' }), h('span', { class: 'plan__attente-barre' })]));
    } else {
      var mesures = h('dl', { class: 'plan__mesures' });
      if (this.options.itineraire && connu) {
        mesures.appendChild(h('div', { class: 'plan__mesure' }, [h('dt', { texte: 'Distance' }), h('dd', { texte: formaterKm(lieu.distanceKm) })]));
        mesures.appendChild(h('div', { class: 'plan__mesure' }, [h('dt', { texte: 'En voiture' }), h('dd', { texte: lieu.distanceKm < 0.1 ? 'Sur place' : formaterDuree(lieu.dureeMin) })]));
      }
      if (lieu.zone) mesures.appendChild(h('div', { class: 'plan__mesure plan__mesure--zone' }, [h('dt', { texte: 'Zone' }), h('dd', { texte: LIBELLES_ZONES[lieu.zone] })]));
      if (mesures.childNodes.length) c.appendChild(mesures);
      if (this.options.itineraire && lieu.coord) {
        c.appendChild(h('p', { class: 'plan__fiche-source', texte: connu ? 'Depuis notre base, 254 rue Vendôme, Lyon 3e' : 'Temps de trajet indisponible pour le moment' }));
      }
    }
    var retirer = h('button', { type: 'button', class: 'plan__lien-action', 'aria-label': 'Retirer ce lieu', 'data-infobulle': 'Retirer ce lieu', svg: ICONES.croix });
    retirer.addEventListener('click', function () {
      self.effacer();
      if (self.rech) self.rech.champ.focus();
    });
    c.appendChild(h('div', { class: 'plan__fiche-actions' }, [retirer]));
    this.dom.fiche.hidden = false;
    if (this.dom.scene && this.dom.scene.clientWidth < 640) this._replierAttribution();
    this._ajusterMarges();
  };

  /* Sur petite carte, les sources se replient derrière leur bouton i (comme après un premier geste) */
  Plan.prototype._replierAttribution = function () {
    var a = this.carte && this.carte.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show');
    if (!a) return;
    a.classList.remove('maplibregl-compact-show');
    a.removeAttribute('open');
  };

  Plan.prototype._construireLegende = function () {
    var liste = h('ul', { class: 'plan__legende-liste' });
    ANNEAUX.forEach(function (a) {
      liste.appendChild(h('li', { class: 'plan__legende-ligne plan__legende-ligne--' + a.minutes }, [
        h('span', { class: 'plan__pastille', 'aria-hidden': 'true' }),
        h('span', { class: 'plan__legende-textes' }, [
          h('span', { class: 'plan__legende-libelle', texte: a.libelle }),
          h('span', { class: 'plan__legende-villes', texte: a.villes })
        ])
      ]));
    });
    liste.appendChild(h('li', { class: 'plan__legende-ligne plan__legende-ligne--france' }, [
      h('span', { class: 'plan__pastille', 'aria-hidden': 'true' }),
      h('span', { class: 'plan__legende-textes' }, [
        h('span', { class: 'plan__legende-libelle', texte: 'Plus loin' }),
        h('span', { class: 'plan__legende-villes', texte: 'Toute la France' })
      ])
    ]));
    var fiche = h('section', { class: 'plan__fiche plan__fiche--legende', 'aria-label': 'Temps de trajet depuis notre base' }, [
      h('p', { class: 'plan__fiche-type', texte: 'Temps de trajet en voiture' }),
      h('p', { class: 'plan__legende-base', texte: 'Depuis notre base, Lyon 3e' }),
      liste
    ]);
    this.dom.fiche = fiche;
    return fiche;
  };

  Plan.prototype._construireFicheAdresse = function () {
    var dest = encodeURIComponent(BASE.adresse);
    var lat = BASE.coord[1], lon = BASE.coord[0];
    var lien = function (texte, url) {
      return h('li', {}, [h('a', { class: 'plan__lien-externe', href: url, target: '_blank', rel: 'noopener' }, [
        h('span', { texte: texte }), h('span', { class: 'plan__lien-icone', svg: ICONES.fleche })
      ])]);
    };
    var fiche = h('section', { class: 'plan__fiche plan__fiche--adresse', 'aria-label': 'Adresse de SKL Security' }, [
      h('p', { class: 'plan__fiche-nom', texte: 'SKL SECURITY' }),
      h('p', { class: 'plan__fiche-adresse plan__fiche-adresse--postale' }, [
        h('span', { texte: BASE.rue }), h('span', { texte: BASE.codePostal + ' ' + BASE.ville })
      ]),
      h('a', { class: 'plan__telephone', href: BASE.telephoneLien, texte: BASE.telephone }),
      h('p', { class: 'plan__fiche-type plan__fiche-type--itineraire', texte: 'Itinéraire avec' }),
      h('ul', { class: 'plan__liens' }, [
        lien('Google Maps', 'https://www.google.com/maps/dir/?api=1&destination=' + dest),
        lien('Apple Plans', 'https://maps.apple.com/?daddr=' + dest + '&dirflg=d'),
        lien('Waze', 'https://www.waze.com/ul?ll=' + lat + '%2C' + lon + '&navigate=yes')
      ])
    ]);
    this.dom.fiche = fiche;
    return fiche;
  };

  /* ---------- 9.5 Construction de la carte ---------- */

  /* Construit la coque dès que plan.css est là (sans flash de contenu brut), pendant que MapLibre arrive */
  Plan.prototype.demarrer = function () {
    var self = this;
    if (this._promesse) return this._promesse;
    var module = charger();
    module.catch(function () { /* traité plus bas */ });
    this._promesse = chargerCss().then(function () {
      if (self.etat === 'detruite') return null;
      self._construireCoque();
      self._changerEtat('chargement');
      return module;
    }).then(function (ml) {
      if (!ml || self.etat === 'detruite') return self.api;
      return self._construireCarte(ml).then(function () {
        if (self.etat === 'detruite') return self.api;
        self._changerEtat('prete');
        return self.api;
      });
    }).catch(function (e) {
      if (self.etat === 'detruite') return self.api;
      if (!self.dom) self._construireCoque();
      self._secours(e);
      return self.api;
    });
    return this._promesse;
  };

  Plan.prototype._secours = function (e) {
    if (this.carte) {
      try { this.carte.remove(); } catch (x) { /* rien */ }
      this.carte = null;
    }
    this._repere = this._repereBase = this._reperePosition = null;
    if (this.dom.controles) { this.dom.controles.remove(); this.dom.controles = null; }
    this.el.style.removeProperty('--plan-marge-bas');
    this._changerEtat('secours', e && e.code ? e.code : 'erreur');
    vider(this.dom.attente);
    this.dom.attente.removeAttribute('aria-hidden');
    var texte = this.mode === 'lieu' && this.options.recherche ? 'Carte indisponible pour le moment, saisissez votre adresse' : 'Carte indisponible pour le moment';
    this.dom.attente.appendChild(h('span', { class: 'plan__attente-texte', texte: texte }));
    if (this.mode !== 'lieu') this._dessinerSecours();
    if (window.console && e) console.warn('SKLPlan : carte remplacée par sa version simple', e.code || e.message || e);
  };

  /* Version dessinée sans réseau : les zones de trajet ou le repère de la base */
  Plan.prototype._dessinerSecours = function () {
    var self = this, scene = this.dom.scene;
    if (this.mode === 'adresse') {
      var repere = h('div', { class: 'plan__dessin-repere plan-repere plan-repere--base plan-repere--nomme', 'aria-hidden': 'true' }, [
        h('span', { class: 'plan-repere__tete' }, [
          h('span', { class: 'plan-repere__badge' }, [h('img', { src: FICHIERS.embleme, alt: '', width: '26', height: '19' })]),
          h('span', { class: 'plan-repere__nom', texte: 'SKL SECURITY' })
        ]),
        h('span', { class: 'plan-repere__tige' }), h('span', { class: 'plan-repere__point' })
      ]);
      scene.appendChild(repere);
      return;
    }
    chargerIsochrones().then(function (fc) {
      if (self.etat !== 'secours' || !fc || !fc.bbox) return;
      var b = fc.bbox, k = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180);
      var X = function (lon) { return ((lon - b[0]) * k * 1000).toFixed(1); };
      var Y = function (lat) { return ((b[3] - lat) * 1000).toFixed(1); };
      var largeur = (b[2] - b[0]) * k * 1000, hauteur = (b[3] - b[1]) * 1000, marge = 120;
      var NS = 'http://www.w3.org/2000/svg';
      var dessin = document.createElementNS(NS, 'svg');
      dessin.setAttribute('class', 'plan__dessin');
      dessin.setAttribute('viewBox', (-marge) + ' ' + (-marge) + ' ' + (largeur + 2 * marge).toFixed(0) + ' ' + (hauteur + 2 * marge).toFixed(0));
      dessin.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      dessin.setAttribute('aria-hidden', 'true');
      fc.features.forEach(function (f) {
        var polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
        var d = '';
        polys.forEach(function (poly) {
          poly.forEach(function (anneau) {
            d += anneau.map(function (c, i) { return (i ? 'L' : 'M') + X(c[0]) + ' ' + Y(c[1]); }).join('') + 'Z';
          });
        });
        var chemin = document.createElementNS(NS, 'path');
        chemin.setAttribute('d', d);
        chemin.setAttribute('class', 'plan__dessin-zone');
        chemin.setAttribute('fill-rule', 'evenodd');
        dessin.appendChild(chemin);
      });
      var point = document.createElementNS(NS, 'rect');
      var px = parseFloat(X(BASE.coord[0])), py = parseFloat(Y(BASE.coord[1]));
      point.setAttribute('x', (px - 22).toFixed(1));
      point.setAttribute('y', (py - 22).toFixed(1));
      point.setAttribute('width', '44');
      point.setAttribute('height', '44');
      point.setAttribute('fill', '#d3a148');
      dessin.appendChild(point);
      scene.insertBefore(dessin, scene.firstChild);
    }).catch(function () { /* la légende suffit */ });
  };

  Plan.prototype._vueInitiale = function () {
    if (this.mode === 'zones') return { bounds: [[2.93, 44.38], [6.44, 47.19]] };
    if (this.mode === 'adresse') return { center: BASE.coord.slice(), zoom: 15.6 };
    if (this.lieu && this.lieu.coord) return { center: this.lieu.coord.slice(), zoom: 13 };
    return { center: [4.85, 45.755], zoom: 10.6 };
  };

  Plan.prototype._construireCarte = function (ml) {
    var self = this, o = this.options;
    this.ml = ml;
    var vue = this._vueInitiale();
    var parametres = {
      container: this.dom.carte,
      style: construireStyle(o.theme, this.mode),
      minZoom: 4,
      maxZoom: 19,
      maxPitch: 65,
      attributionControl: false,
      cooperativeGestures: true,
      locale: LOCALE,
      fadeDuration: sansAnimation() ? 0 : 200,
      dragRotate: !!o.relief3d,
      pitchWithRotate: !!o.relief3d,
      touchPitch: !!o.relief3d,
      renderWorldCopies: false,
      maxBounds: [[-12, 38], [16, 54]]
    };
    if (vue.bounds) { parametres.bounds = vue.bounds; parametres.fitBoundsOptions = { padding: 24 }; }
    else { parametres.center = vue.center; parametres.zoom = vue.zoom; }
    var carte;
    try {
      carte = new ml.Map(parametres);
    } catch (e) {
      return Promise.reject(erreur('webgl'));
    }
    this.carte = carte;
    /* Les petits carrés des villes de repère sont fournis à la demande de la carte */
    var couleurs = palette(o.theme);
    var fournirImage = function (id) {
      if (id === IMAGE_VILLE && !carte.hasImage(IMAGE_VILLE)) {
        carte.addImage(IMAGE_VILLE, imageCarre(couleurs.texteLieu, couleurs.halo, 2), { pixelRatio: 2 });
      }
    };
    if (typeof carte.setMissingStyleImageResolver === 'function') carte.setMissingStyleImageResolver(fournirImage);
    else carte.on('styleimagemissing', function (ev) { fournirImage(ev.id); });
    var attribution = [ATTRIBUTION.maplibre];
    if (this.mode !== 'adresse') attribution.unshift(ATTRIBUTION.ign);
    carte.addControl(new ml.AttributionControl({ customAttribution: attribution }), 'bottom-right');

    return new Promise(function (ok, ko) {
      var fini = false;
      var tuilesRecues = 0, erreursTuiles = 0;
      var delai = setTimeout(function () { if (!fini) { fini = true; ko(erreur('delai')); } }, 20000);
      var signalees = 0;
      carte.on('error', function (ev) {
        var e = ev && ev.error;
        var source = ev && ev.sourceId;
        if (signalees++ < 4 && window.console) console.warn('SKLPlan', source || '', e && e.message ? e.message : e);
        if (!fini && !source && e && /^(layers|sources|glyphs|font-faces|version|style)/.test(String(e.message))) {
          fini = true; clearTimeout(delai); ko(erreur('style', e.message)); return;
        }
        if (!fini && (source === 'omt' || (e && /webgl|context/i.test(String(e.message))))) {
          erreursTuiles += 1;
          if (erreursTuiles >= 3 || !tuilesRecues) { fini = true; clearTimeout(delai); ko(erreur('tuiles')); }
        }
      });
      carte.on('sourcedata', function (ev) {
        if (ev.sourceId === 'omt' && ev.tile) tuilesRecues += 1;
      });
      carte.once('load', function () {
        if (fini) return;
        if (!carte.getSource('omt') || (erreursTuiles && !tuilesRecues)) { fini = true; clearTimeout(delai); ko(erreur('tuiles')); return; }
        fini = true;
        clearTimeout(delai);
        try {
          self._apresChargement();
          ok();
        } catch (e) {
          ko(e);
        }
      });
    });
  };

  Plan.prototype._apresChargement = function () {
    var self = this, carte = this.carte, o = this.options;
    this.el.classList.add('plan--prete');
    this.dom.attente.setAttribute('aria-hidden', 'true');
    this._construireControles();
    this._ajusterMarges();
    this._poserBase();
    if (this.mode === 'adresse') this._ajusterMarges();

    carte.addSource('plan-trajet', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    var P = o.theme === 'sombre';
    carte.addLayer({
      id: 'plan-trajet-bord', type: 'line', source: 'plan-trajet',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': P ? '#000000' : '#6f4f17', 'line-width': interpoler([[5, 4.5], [12, 7], [16, 10]], 1.3), 'line-opacity': 0.9 }
    }, PREMIER_LIBELLE);
    carte.addLayer({
      id: 'plan-trajet', type: 'line', source: 'plan-trajet',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#d3a148', 'line-width': interpoler([[5, 2.5], [12, 4.2], [16, 6.5]], 1.3) }
    }, PREMIER_LIBELLE);

    if (this.mode === 'zones') this._ajouterIsochrones();
    if (this.mode === 'lieu') this._interactionsLieu();

    if (this.lieu && this.lieu.coord) {
      this._poserRepere(this.lieu.coord, this.lieu.libelle);
      if (this._trajet) { this._tracerTrajet(this._trajet); this._cadrer(this.lieu.coord, this._trajet, true); }
      else this._cadrer(this.lieu.coord, null, true);
    } else if (this.mode === 'adresse') {
      carte.jumpTo({ center: BASE.coord.slice(), zoom: 15.6 });
    }

    if (!o.relief3d && carte.touchZoomRotate) carte.touchZoomRotate.disableRotation();
    if (!o.relief3d && carte.keyboard) carte.keyboard.disableRotation();

    carte.on('zoomend', function () { self._majControles(); });
    carte.on('pitchend', function () {
      var incline = carte.getPitch() > 8;
      if (incline !== self._relief) self._appliquerRelief(incline, false);
    });
    carte.on('moveend', function () { self._majVignette(); self._placerEtiquette(); });
    /* Tant que la personne n’a pas bougé la carte, un redimensionnement recadre la vue */
    carte.on('movestart', function (e) { if (e && e.originalEvent) self._bougee = true; });
    var dernierAvis = 0;
    carte.on('error', function (ev) {
      if (ev && ev.sourceId === 'ign' && self._satellite && Date.now() - dernierAvis > 8000) {
        dernierAvis = Date.now();
        self._afficherMessage('Vue satellite indisponible pour le moment');
      }
    });
    this._ecouter(document, 'fullscreenchange', function () { self._surPleinEcran(); });
    this._ecouter(document, 'webkitfullscreenchange', function () { self._surPleinEcran(); });
    this._ecouter(document, 'keydown', function (e) {
      if (e.key === 'Escape' && self._pleinEcran === 'css') self._basculerPleinEcran(false);
    });
    this._majControles();
    this._majVignette();
  };

  /* ---------- 9.6 Repères ---------- */

  function elementRepere(classe, badge, nom) {
    var etiquette = h('span', { class: 'plan-repere__nom', texte: nom || '' });
    var el = h('div', { class: 'plan-repere ' + classe, role: 'img' }, [
      h('span', { class: 'plan-repere__tete' }, [badge, etiquette]),
      h('span', { class: 'plan-repere__tige' }),
      h('span', { class: 'plan-repere__point' })
    ]);
    el._nom = etiquette;
    return el;
  }

  Plan.prototype._poserBase = function () {
    var badge = h('span', { class: 'plan-repere__badge' }, [h('img', { src: FICHIERS.embleme, alt: '', width: '26', height: '19', decoding: 'async' })]);
    var el = elementRepere('plan-repere--base', badge, this.mode === 'adresse' ? 'SKL SECURITY' : '');
    el.setAttribute('aria-label', 'SKL Security, 254 rue Vendôme, 69003 Lyon');
    el.title = 'SKL Security, 254 rue Vendôme, 69003 Lyon';
    this._repereBase = new this.ml.Marker({ element: el, anchor: 'bottom' }).setLngLat(BASE.coord.slice()).addTo(this.carte);
    this._reserverRepereBase(el);
  };

  /* Le repère de la base est un élément HTML posé sur la carte : un symbole invisible de même emprise
     écarte les noms de rues et de villes qui passeraient dessous */
  Plan.prototype._reserverRepereBase = function (el) {
    var carte = this.carte;
    if (!carte || carte.getLayer('plan-base-emprise')) return;
    var r = el.getBoundingClientRect();
    var gauche = -22, droite = 22, haut = 62;
    if (r.width && r.height) {
      var ax = r.left + r.width / 2, ay = r.bottom;
      var parties = [el.querySelector('.plan-repere__badge'), el._nom];
      gauche = 0; droite = 0; haut = 0;
      parties.forEach(function (p) {
        if (!p || !p.offsetWidth) return;
        var b = p.getBoundingClientRect();
        gauche = Math.min(gauche, b.left - ax);
        droite = Math.max(droite, b.right - ax);
        haut = Math.max(haut, ay - b.top);
      });
    }
    var l = Math.ceil(droite - gauche) + 6, hauteur = Math.ceil(haut) + 3;
    carte.addImage('plan-base-emprise', { width: l, height: hauteur, data: new Uint8Array(l * hauteur * 4) });
    carte.addSource('plan-base', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: BASE.coord.slice() } } });
    carte.addLayer({
      id: 'plan-base-emprise', type: 'symbol', source: 'plan-base',
      layout: {
        'icon-image': 'plan-base-emprise', 'icon-anchor': 'bottom-left', 'icon-offset': [Math.floor(gauche) - 3, 0],
        'icon-allow-overlap': true, 'icon-ignore-placement': false
      },
      paint: { 'icon-opacity': 0 }
    });
  };

  Plan.prototype._poserRepere = function (coord, libelle) {
    if (!this.carte || !coord) return;
    var self = this;
    if (!this._repere) {
      var el = elementRepere('plan-repere--lieu', h('span', { class: 'plan-repere__badge', svg: ICONES.lieu }), '');
      this._repere = new this.ml.Marker({ element: el, anchor: 'bottom', draggable: this.mode === 'lieu' })
        .setLngLat(coord.slice()).addTo(this.carte);
      if (this.mode === 'lieu') {
        el.title = 'Faites glisser le repère pour ajuster le lieu';
        this._repere.on('dragstart', function () { el.classList.add('plan-repere--deplace'); });
        this._repere.on('dragend', function () {
          el.classList.remove('plan-repere--deplace');
          var p = self._repere.getLngLat();
          self._placer([arrondir(p.lng, 6), arrondir(p.lat, 6)], 'deplacement');
        });
      }
    } else {
      this._repere.setLngLat(coord.slice());
    }
    var element = this._repere.getElement();
    element._nom.textContent = libelle || '';
    this._placerEtiquette();
    element.setAttribute('aria-label', 'Lieu choisi' + (libelle ? ', ' + libelle : ''));
  };

  Plan.prototype._placerEtiquette = function () {
    if (!this._repere || !this.dom || !this.dom.scene) return;
    var el = this._repere.getElement(), nom = el._nom;
    if (!nom || !nom.textContent) return;
    var s = this.dom.scene.getBoundingClientRect();
    var badge = el.querySelector('.plan-repere__badge').getBoundingClientRect();
    var limite = s.right - 8;
    if (this.dom.controles) {
      var c = this.dom.controles.getBoundingClientRect();
      if (badge.top < c.bottom + 8) limite = Math.min(limite, c.left - 8);
    }
    /* Le nom part du côté qui a le plus de place, et se raccourcit s’il ne tient pas entre le repère et les commandes */
    nom.style.maxWidth = '';
    var largeur = nom.offsetWidth;
    var droite = limite - badge.right, gauche = badge.left - (s.left + 8);
    var aGauche = largeur > droite && gauche > droite;
    var place = Math.floor(aGauche ? gauche : droite);
    el.classList.toggle('plan-repere--etiquette-gauche', aGauche);
    el.classList.toggle('plan-repere--sans-nom', place < 64);
    el.classList.toggle('plan-repere--nom-coupe', largeur > place && place >= 64);
    if (largeur > place && place >= 64) nom.style.maxWidth = place + 'px';
  };

  Plan.prototype._tracerTrajet = function (trajet) {
    if (!this.carte || !this.carte.getSource('plan-trajet')) return;
    var visible = this.options.itineraire && trajet && trajet.geometrie;
    this.carte.getSource('plan-trajet').setData(visible ?
      { type: 'Feature', properties: {}, geometry: trajet.geometrie } : { type: 'FeatureCollection', features: [] });
  };

  Plan.prototype._cadrer = function (coord, trajet, immediat) {
    var carte = this.carte;
    if (!carte || !coord) return;
    this._bougee = false;
    var duree = immediat || sansAnimation() ? 0 : 900;
    if (this.options.itineraire) {
      var ouest = Math.min(BASE.coord[0], coord[0]), est = Math.max(BASE.coord[0], coord[0]);
      var sud = Math.min(BASE.coord[1], coord[1]), nord = Math.max(BASE.coord[1], coord[1]);
      if (trajet && trajet.bbox) {
        ouest = Math.min(ouest, trajet.bbox[0]); sud = Math.min(sud, trajet.bbox[1]);
        est = Math.max(est, trajet.bbox[2]); nord = Math.max(nord, trajet.bbox[3]);
      }
      if (distanceMetres(BASE.coord, coord) < 150) {
        carte.easeTo({ center: coord.slice(), zoom: 16, duration: duree });
        return;
      }
      var etroit = this.dom.scene.clientWidth < 640;
      var marge = etroit ? { top: 66, right: 28, bottom: 24, left: 28 } : { top: 92, right: 56, bottom: 40, left: 56 };
      carte.fitBounds([[ouest, sud], [est, nord]], { padding: marge, maxZoom: 16, duration: duree, essential: true });
    } else {
      carte.easeTo({ center: coord.slice(), zoom: Math.max(carte.getZoom(), 15), duration: duree });
    }
  };

  /* ---------- 9.7 Contrôles ---------- */

  Plan.prototype._bouton = function (classe, libelle, icone, action, presse) {
    var b = h('button', {
      type: 'button', class: 'plan__bouton ' + classe, 'aria-label': libelle, 'data-infobulle': libelle,
      'aria-pressed': presse === undefined ? null : String(presse), svg: icone
    });
    this._ecouter(b, 'click', action);
    return b;
  };

  Plan.prototype._construireControles = function () {
    var self = this, o = this.options, carte = this.carte;
    var pile = h('div', { class: 'plan__controles' });
    var zoom = h('div', { class: 'plan__groupe-boutons' });
    this.dom.zoomPlus = this._bouton('plan__bouton--plus', 'Zoomer', ICONES.plus, function () { self._bougee = true; carte.zoomIn({ duration: sansAnimation() ? 0 : 250 }); });
    this.dom.zoomMoins = this._bouton('plan__bouton--moins', 'Dézoomer', ICONES.moins, function () { self._bougee = true; carte.zoomOut({ duration: sansAnimation() ? 0 : 250 }); });
    zoom.appendChild(this.dom.zoomPlus);
    zoom.appendChild(this.dom.zoomMoins);
    pile.appendChild(zoom);
    var outils = h('div', { class: 'plan__groupe-boutons' });
    this.dom.centrer = this._bouton('plan__bouton--centrer', this.mode === 'lieu' ? 'Recentrer la carte' : 'Revenir à la vue d’ensemble', ICONES.viser, function () { self.centrer(); });
    outils.appendChild(this.dom.centrer);
    if (o.relief3d) {
      this.dom.relief = this._bouton('plan__bouton--relief', 'Vue en relief', '<span class="plan__bouton-texte" aria-hidden="true">3D</span>', function () {
        self._appliquerRelief(!self._relief, true);
      }, false);
      outils.appendChild(this.dom.relief);
    }
    if (o.geolocalisation && navigator.geolocation) {
      this.dom.position = this._bouton('plan__bouton--position', 'Ma position', ICONES.position, function () { self._localiser(); });
      outils.appendChild(this.dom.position);
    }
    if (o.pleinEcran) {
      this.dom.plein = this._bouton('plan__bouton--plein', 'Plein écran', ICONES.agrandir, function () { self._basculerPleinEcran(); });
      outils.appendChild(this.dom.plein);
    }
    pile.appendChild(outils);
    if (o.satellite) {
      var vignette = h('span', { class: 'plan__fond-image', 'aria-hidden': 'true' });
      var fond = h('button', {
        type: 'button', class: 'plan__fond', 'aria-pressed': 'false', 'aria-label': 'Vue satellite', 'data-infobulle': 'Vue satellite'
      }, [vignette]);
      this._ecouter(fond, 'click', function () { self._appliquerSatellite(!self._satellite); });
      pile.appendChild(fond);
      this.dom.fond = fond;
      this.dom.fondImage = vignette;
    }
    this.dom.scene.appendChild(pile);
    this.dom.controles = pile;
  };

  Plan.prototype._majControles = function () {
    var carte = this.carte;
    if (!carte || !this.dom.zoomPlus) return;
    this.dom.zoomPlus.disabled = carte.getZoom() >= carte.getMaxZoom() - 0.01;
    this.dom.zoomMoins.disabled = carte.getZoom() <= carte.getMinZoom() + 0.01;
  };

  Plan.prototype._majVignette = function () {
    if (!this.dom.fondImage || !this.carte) return;
    var img = this.dom.fondImage;
    if (this._satellite) {
      img.style.backgroundImage = '';
      img.classList.add('plan__fond-image--plan');
      return;
    }
    img.classList.remove('plan__fond-image--plan');
    var c = this.carte.getCenter();
    var z = Math.max(6, Math.min(17, Math.round(this.carte.getZoom()) - 1));
    var n = Math.pow(2, z), rad = c.lat * Math.PI / 180;
    var x = Math.floor((c.lng + 180) / 360 * n);
    var y = Math.floor((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n);
    var url = SERVICES.ortho.replace('{z}', z).replace('{y}', y).replace('{x}', x);
    if (this._urlVignette !== url) {
      this._urlVignette = url;
      img.style.backgroundImage = 'url("' + url + '")';
    }
  };

  /* Place occupée par les panneaux posés sur la scène : bandeau (haut, bas) ou colonne (gauche, droite) */
  Plan.prototype._recouvrements = function (avecControles) {
    var m = { top: 0, right: 0, bottom: 0, left: 0 };
    if (!this.dom || !this.dom.scene || this.el.classList.contains('plan--secours')) return m;
    var s = this.dom.scene.getBoundingClientRect();
    if (!s.width || !s.height) return m;
    var elements = [];
    if (this.rech) elements.push(this.rech.bloc.querySelector('.plan__champ'));
    if (this.dom.fiche && !this.dom.fiche.hidden) elements.push(this.dom.fiche);
    if (avecControles !== false && this.dom.controles) elements.push(this.dom.controles);
    elements.forEach(function (el) {
      if (!el) return;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom <= s.top || r.top >= s.bottom || r.right <= s.left || r.left >= s.right) return;
      if (r.width >= s.width * 0.6) {
        if ((r.top + r.bottom) / 2 < s.top + s.height / 2) m.top = Math.max(m.top, r.bottom - s.top);
        else m.bottom = Math.max(m.bottom, s.bottom - r.top);
      } else if ((r.left + r.right) / 2 < s.left + s.width / 2) {
        m.left = Math.max(m.left, r.right - s.left);
      } else {
        m.right = Math.max(m.right, s.right - r.left);
      }
    });
    m.top = Math.round(Math.min(m.top, s.height * 0.45));
    m.bottom = Math.round(Math.min(m.bottom, s.height * 0.5));
    m.left = Math.round(Math.min(m.left, s.width * 0.55));
    m.right = Math.round(Math.min(m.right, s.width * 0.3));
    /* En mode adresse, l’étiquette « SKL SECURITY » part vers la droite du repère : elle compte dans la marge
       de droite, pour que le repère et son nom tiennent entre la fiche et les commandes, même sur une carte étroite */
    if (this.mode === 'adresse' && avecControles !== false) {
      var deport = this._deportRepereBase();
      if (deport > 0) m.right = Math.round(Math.min(m.right + deport, s.width * 0.45));
    }
    return m;
  };

  /* Débord horizontal du repère de l’agence et de son nom par rapport à sa pointe, en pixels */
  Plan.prototype._deportRepereBase = function () {
    var el = this._repereBase && this._repereBase.getElement();
    if (!el || !el._nom || !el._nom.offsetWidth) return 0;
    var r = el.getBoundingClientRect(), ax = r.left + r.width / 2, gauche = 0, droite = 0;
    [el.querySelector('.plan-repere__badge'), el._nom].forEach(function (p) {
      if (!p || !p.offsetWidth) return;
      var b = p.getBoundingClientRect();
      gauche = Math.min(gauche, b.left - ax);
      droite = Math.max(droite, b.right - ax);
    });
    return Math.max(0, Math.round(droite + gauche));
  };

  /* Sur une petite carte, les commandes secondaires s’effacent pour ne pas passer sous les panneaux */
  Plan.prototype._adapterControles = function () {
    var pile = this.dom && this.dom.controles;
    if (!pile) return;
    var optionnels = [this.dom.relief, this.dom.position, this.dom.centrer, this.dom.fond].filter(Boolean);
    optionnels.forEach(function (b) { b.hidden = false; });
    var groupes = pile.querySelectorAll('.plan__groupe-boutons');
    var majGroupes = function () {
      Array.prototype.forEach.call(groupes, function (g) {
        g.hidden = !g.querySelector('.plan__bouton:not([hidden])');
      });
    };
    majGroupes();
    var s = this.dom.scene.getBoundingClientRect();
    if (!s.height) return;
    var bas = this._recouvrements(false).bottom;
    var limite = s.bottom - bas - 8;
    for (var i = 0; i < optionnels.length && pile.getBoundingClientRect().bottom > limite; i++) {
      if (document.activeElement === optionnels[i]) continue;
      optionnels[i].hidden = true;
      majGroupes();
    }
  };

  Plan.prototype._ajusterMarges = function () {
    if (!this.dom || !this.dom.scene) return;
    this._adapterControles();
    var m = this._recouvrements();
    this.el.style.setProperty('--plan-marge-bas', m.bottom + 'px');
    var carte = this.carte;
    if (!carte) return;
    var a = carte.getPadding();
    if (a.top !== m.top || a.right !== m.right || a.bottom !== m.bottom || a.left !== m.left) carte.setPadding(m);
  };

  /* ---------- 9.8 Vues : relief, satellite, plein écran, position ---------- */

  Plan.prototype._appliquerRelief = function (actif, deplacer) {
    var carte = this.carte;
    if (!carte) return;
    this._relief = actif;
    if (carte.getLayer('plan-bati-3d')) {
      carte.setLayoutProperty('plan-bati-3d', 'visibility', actif && !this._satellite ? 'visible' : 'none');
      carte.setLayoutProperty('plan-bati', 'visibility', actif && !this._satellite ? 'none' : (this._satellite ? 'none' : 'visible'));
    }
    if (this.dom.relief) this.dom.relief.setAttribute('aria-pressed', String(actif));
    this.el.classList.toggle('plan--relief', actif);
    if (deplacer) {
      var duree = sansAnimation() ? 0 : 700;
      if (actif) {
        /* La vue en relief se pose sur le lieu choisi, ou sur l’agence en mode adresse */
        var cible = this.mode === 'adresse' ? BASE.coord : (this.lieu && this.lieu.coord);
        var vue = { pitch: 55, bearing: carte.getBearing() || -18, zoom: Math.max(carte.getZoom(), 15.5), duration: duree };
        if (cible) vue.center = cible.slice();
        carte.easeTo(vue);
      }
      else carte.easeTo({ pitch: 0, bearing: 0, duration: duree });
    }
  };

  Plan.prototype._appliquerSatellite = function (actif) {
    var carte = this.carte;
    if (!carte) return;
    this._satellite = actif;
    var style = carte.getStyle();
    var originales = construireStyle(this.options.theme, this.mode).layers;
    var parId = {};
    originales.forEach(function (l) { parId[l.id] = l; });
    style.layers.forEach(function (l) {
      var def = parId[l.id];
      if (!def) return;
      var regle = def.metadata && def.metadata['plan:satellite'];
      if (l.id === 'plan-ortho') { carte.setLayoutProperty(l.id, 'visibility', actif ? 'visible' : 'none'); return; }
      if (regle === 'masquer') {
        var visibleParDefaut = !(def.layout && def.layout.visibility === 'none');
        if (l.id === 'plan-bati-3d') visibleParDefaut = false;
        carte.setLayoutProperty(l.id, 'visibility', actif ? 'none' : (visibleParDefaut ? 'visible' : 'none'));
      } else if (regle && typeof regle === 'object') {
        Object.keys(regle).forEach(function (prop) {
          carte.setPaintProperty(l.id, prop, actif ? regle[prop] : (def.paint ? def.paint[prop] : undefined));
        });
      }
    });
    this._appliquerRelief(this._relief, false);
    if (this.dom.fond) {
      this.dom.fond.setAttribute('aria-label', 'Vue satellite');
      this.dom.fond.setAttribute('aria-pressed', String(actif));
      this.dom.fond.setAttribute('data-infobulle', actif ? 'Revenir au plan' : 'Vue satellite');
    }
    this.el.classList.toggle('plan--satellite', actif);
    this._majVignette();
  };

  Plan.prototype._basculerPleinEcran = function (forcer) {
    var el = this.el;
    var entrer = forcer === undefined ? !this._pleinEcran : forcer;
    var natif = el.requestFullscreen || el.webkitRequestFullscreen;
    var sortieNative = document.exitFullscreen || document.webkitExitFullscreen;
    var actuel = document.fullscreenElement || document.webkitFullscreenElement;
    if (entrer) {
      if (natif && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
        var r = natif.call(el);
        if (r && r.catch) r.catch(this._pleinEcranCss.bind(this, true));
      } else {
        this._pleinEcranCss(true);
      }
    } else if (actuel === el && sortieNative) {
      sortieNative.call(document);
    } else {
      this._pleinEcranCss(false);
    }
  };

  Plan.prototype._pleinEcranCss = function (actif) {
    this._pleinEcran = actif ? 'css' : false;
    this.el.classList.toggle('plan--plein-ecran', actif);
    document.documentElement.classList.toggle('plan-sans-defilement', actif);
    this._apresPleinEcran();
  };

  Plan.prototype._surPleinEcran = function () {
    var actuel = document.fullscreenElement || document.webkitFullscreenElement;
    var actif = actuel === this.el;
    if (!actif && this._pleinEcran !== 'natif') return;
    this._pleinEcran = actif ? 'natif' : false;
    this.el.classList.toggle('plan--plein-ecran', actif);
    this._apresPleinEcran();
  };

  Plan.prototype._apresPleinEcran = function () {
    var actif = !!this._pleinEcran;
    if (this.dom.plein) {
      this.dom.plein.innerHTML = actif ? ICONES.reduire : ICONES.agrandir;
      this.dom.plein.setAttribute('aria-label', actif ? 'Quitter le plein écran' : 'Plein écran');
      this.dom.plein.setAttribute('data-infobulle', actif ? 'Quitter le plein écran' : 'Plein écran');
    }
    if (this.carte && this.carte.cooperativeGestures) {
      if (actif) this.carte.cooperativeGestures.disable();
      else this.carte.cooperativeGestures.enable();
    }
    this.redimensionner();
  };

  Plan.prototype._localiser = function () {
    var self = this;
    if (!navigator.geolocation) { this._afficherMessage('Localisation indisponible sur cet appareil'); return; }
    if (this.dom.position) this.dom.position.classList.add('plan__bouton--attente');
    this._afficherMessage('Recherche de votre position', 0);
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (self.etat === 'detruite') return;
      if (self.dom.position) self.dom.position.classList.remove('plan__bouton--attente');
      self._afficherMessage('');
      var coord = [arrondir(pos.coords.longitude, 6), arrondir(pos.coords.latitude, 6)];
      if (self.mode === 'lieu') { self._placer(coord, 'geolocalisation'); return; }
      if (!self.carte) return;
      if (!self._reperePosition) {
        self._reperePosition = new self.ml.Marker({ element: h('div', { class: 'plan-position', role: 'img', 'aria-label': 'Votre position' }) })
          .setLngLat(coord).addTo(self.carte);
      } else self._reperePosition.setLngLat(coord);
      self.carte.fitBounds([[Math.min(coord[0], BASE.coord[0]), Math.min(coord[1], BASE.coord[1])],
        [Math.max(coord[0], BASE.coord[0]), Math.max(coord[1], BASE.coord[1])]], { padding: 80, maxZoom: 15, duration: sansAnimation() ? 0 : 900 });
    }, function (e) {
      if (self.dom.position) self.dom.position.classList.remove('plan__bouton--attente');
      self._afficherMessage(e && e.code === 1 ? 'Localisation refusée par le navigateur' : 'Position introuvable pour le moment');
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  };

  /* ---------- 9.9 Interactions du mode lieu ---------- */

  Plan.prototype._interactionsLieu = function () {
    var self = this, carte = this.carte, attente = 0;
    var poiSous = function (point) {
      var f = carte.queryRenderedFeatures([[point.x - 6, point.y - 6], [point.x + 6, point.y + 6]], { layers: ['plan-poi-point', 'plan-poi-libelle'] })[0];
      if (!f || !f.properties) return null;
      var info = CATEGORIES_OSM[f.properties.subclass] || CATEGORIES_OSM[f.properties.class] || ['lieu', false];
      return {
        nom: f.properties['name:fr'] || f.properties.name, categorie: info[0], exterieur: info[1], nature: f.properties.subclass,
        coord: f.geometry && f.geometry.type === 'Point' ? f.geometry.coordinates : null
      };
    };
    carte.on('click', function (e) {
      clearTimeout(attente);
      if (e.originalEvent && e.originalEvent.detail > 1) return;
      var poi = poiSous(e.point);
      attente = self._minuterieClic = setTimeout(function () {
        var coord = poi && poi.coord ? poi.coord : [e.lngLat.lng, e.lngLat.lat];
        self._placer([arrondir(coord[0], 6), arrondir(coord[1], 6)], 'carte', poi);
      }, 260);
    });
    carte.on('dblclick', function () { clearTimeout(attente); });
    carte.on('mousemove', function (e) {
      carte.getCanvas().style.cursor = poiSous(e.point) ? 'pointer' : '';
    });
  };

  /* ---------- 9.10 Isochrones (mode zones) ---------- */

  Plan.prototype._ajouterIsochrones = function () {
    var self = this, carte = this.carte;
    var sombre = this.options.theme === 'sombre';
    chargerIsochrones().then(function (fc) {
      if (!self.carte || self.etat === 'detruite') return;
      carte.addSource('plan-isochrones', { type: 'geojson', data: fc });
      carte.addLayer({
        id: 'plan-iso-surface', type: 'fill', source: 'plan-isochrones',
        paint: { 'fill-color': '#d3a148', 'fill-opacity': sombre ? 0.085 : 0.11 }
      }, PREMIER_LIBELLE);
      carte.addLayer({
        id: 'plan-iso-contour', type: 'line', source: 'plan-isochrones',
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': sombre ? '#d3a148' : '#b0832f',
          'line-width': ['match', ['get', 'minutes'], 30, 1.8, 60, 1.4, 1.1],
          'line-opacity': ['match', ['get', 'minutes'], 30, 1, 60, 0.85, 0.7]
        }
      }, PREMIER_LIBELLE);
      /* Libellés posés sur le contour de chaque zone, au sud de la base, comme des cotes de courbes de niveau */
      carte.addSource('plan-isochrones-libelles', { type: 'geojson', data: pointsLibellesZones(fc) });
      var libelle = ['upcase', ['get', 'libelle']];
      carte.addLayer({
        id: 'plan-iso-libelle', type: 'symbol', source: 'plan-isochrones-libelles',
        layout: {
          'text-field': ['step', ['zoom'], ['case', ['==', ['get', 'minutes'], 30], '', libelle], 7.4, libelle],
          'text-font': POLICE_GRASSE, 'text-size': 10.5, 'text-letter-spacing': 0.16,
          'text-anchor': 'center', 'text-padding': 1
        },
        paint: { 'text-color': sombre ? '#d3a148' : '#8a6421', 'text-halo-color': sombre ? '#000000' : '#ffffff', 'text-halo-width': 2.4 }
      }, carte.getLayer('plan-base-emprise') ? 'plan-base-emprise' : undefined);
      self._isochrones = fc;
      self._ajusterMarges();
      self._cadrerZones(fc, 0);
    }).catch(function () {
      self._afficherMessage('Zones de trajet indisponibles pour le moment', 0);
    });
  };

  function pointsLibellesZones(fc) {
    var lon0 = BASE.coord[0], lat0 = BASE.coord[1], points = [];
    (fc.features || []).forEach(function (f) {
      var g = f.geometry;
      var anneau = g.type === 'Polygon' ? g.coordinates[0] : g.coordinates[0][0];
      var sud = null;
      for (var i = 0; i < anneau.length - 1; i++) {
        var a = anneau[i], b = anneau[i + 1];
        if (a[0] === b[0] || (a[0] - lon0) * (b[0] - lon0) > 0) continue;
        var lat = a[1] + (lon0 - a[0]) / (b[0] - a[0]) * (b[1] - a[1]);
        if (lat < lat0 && (sud === null || lat > sud)) sud = lat;
      }
      if (sud !== null) {
        points.push({ type: 'Feature', properties: { minutes: f.properties.minutes, libelle: f.properties.libelle },
          geometry: { type: 'Point', coordinates: [lon0, sud] } });
      }
    });
    return { type: 'FeatureCollection', features: points };
  }

  Plan.prototype._cadrerZones = function (fc, duree) {
    if (!this.carte || !fc || !fc.bbox) return;
    this._bougee = false;
    this.carte.fitBounds([[fc.bbox[0], fc.bbox[1]], [fc.bbox[2], fc.bbox[3]]], { padding: this._margesZones(), duration: duree || 0, essential: true });
  };

  /* Les libellés du bas des zones ne doivent pas passer sous la ligne des sources quand elle est dépliée */
  Plan.prototype._margesZones = function () {
    var a = this.carte && this.carte.getContainer().querySelector('.maplibregl-ctrl-attrib');
    var replie = a && a.classList.contains('maplibregl-compact') && !a.classList.contains('maplibregl-compact-show');
    var hauteur = replie ? 0 : ((a && a.offsetHeight) || (this.dom.scene.clientWidth < 640 ? 36 : 22));
    return { top: 20, right: 20, bottom: 24 + Math.min(hauteur, 48), left: 20 };
  };

  /* ---------- 9.11 API publique de l’instance ---------- */

  Plan.prototype.centrer = function () {
    var carte = this.carte;
    if (!carte) return;
    this._bougee = false;
    var duree = sansAnimation() ? 0 : 700;
    if (this.mode === 'zones') {
      if (this._isochrones) this._cadrerZones(this._isochrones, duree);
      else carte.fitBounds([[2.93, 44.38], [6.44, 47.19]], { padding: this._margesZones(), duration: duree });
      return;
    }
    if (this.mode === 'adresse') {
      carte.easeTo({ center: BASE.coord.slice(), zoom: 15.6, pitch: this._relief ? 55 : 0, duration: duree });
      return;
    }
    if (this.lieu && this.lieu.coord) this._cadrer(this.lieu.coord, this._trajet);
    else carte.easeTo({ center: [4.85, 45.755], zoom: 10.6, pitch: 0, bearing: 0, duration: duree });
  };

  Plan.prototype.redimensionner = function () {
    if (!this.dom) return;
    if (!this.carte) { this._ajusterMarges(); return; }
    this.carte.resize();
    this._ajusterMarges();
    if (this._bougee) return;
    if (this.mode === 'zones' && this._isochrones) this._cadrerZones(this._isochrones, 0);
    else if (this.mode === 'lieu' && this.lieu && this.lieu.coord) this._cadrer(this.lieu.coord, this._trajet, true);
    else if (this.mode === 'adresse') this.carte.jumpTo({ center: BASE.coord.slice() });
  };

  Plan.prototype.detruire = function () {
    if (this.etat === 'detruite') return;
    var el = this.el;
    this._changerEtat('detruite');
    Object.keys(this._controleurs).forEach(function (k) { this._controleurs[k].abort(); }, this);
    clearTimeout(this._minuterieMessage);
    clearTimeout(this._minuterieClic);
    this._nettoyages.forEach(function (f) { try { f(); } catch (e) { /* rien */ } });
    this._nettoyages = [];
    if (this._pleinEcran === 'css') document.documentElement.classList.remove('plan-sans-defilement');
    var plein = document.fullscreenElement || document.webkitFullscreenElement;
    if (plein === el) {
      var sortir = document.exitFullscreen || document.webkitExitFullscreen;
      try { var r = sortir.call(document); if (r && r.catch) r.catch(function () {}); } catch (e) { /* rien */ }
    }
    if (this.carte) {
      try { this.carte.remove(); } catch (e) { /* rien */ }
    }
    this.carte = null;
    this._repere = this._repereBase = this._reperePosition = null;
    if (this.dom) {
      vider(el);
      this._origine.forEach(function (n) { el.appendChild(n); });
      el.className = this._classesOrigine;
      el.style.removeProperty('--plan-marge-bas');
    }
    this.dom = null;
    this.rech = null;
    this.options.onLieu = this.options.onEtat = null;
    REGISTRE.delete(el);
    if (observateur) observateur.unobserve(el);
  };

  /* ==========================================================================
     10. API globale et initialisation automatique
     ========================================================================== */

  var MODES = ['lieu', 'zones', 'adresse'];
  var observateur = null;

  function creer(conteneur, options) {
    var el = typeof conteneur === 'string' ? document.querySelector(conteneur) : conteneur;
    if (!el || el.nodeType !== 1) return Promise.reject(erreur('conteneur'));
    var existant = REGISTRE.get(el);
    if (existant) {
      if (!existant._promesse) {
        existant.detruire();
      } else {
        if (options) {
          if (typeof options.onLieu === 'function') existant.options.onLieu = options.onLieu;
          if (typeof options.onEtat === 'function') existant.options.onEtat = options.onEtat;
          if (options.valeurInitiale) existant.definirLieu(options.valeurInitiale, { notifier: false });
        }
        return existant.demarrer();
      }
    }
    var plan = new Plan(el, options || {});
    REGISTRE.set(el, plan);
    if (observateur) observateur.unobserve(el);
    return plan.demarrer();
  }

  function preparer(el) {
    if (REGISTRE.has(el)) return;
    var plan = new Plan(el, {});
    REGISTRE.set(el, plan);
    if (observateur) observateur.observe(el);
    else plan.demarrer();
  }

  /* Prépare chaque élément [data-plan] ; la carte et sa feuille de style ne se chargent qu’à l’approche de l’écran */
  function initialiser(racine) {
    racine = racine || document;
    var elements = racine.querySelectorAll ? Array.prototype.slice.call(racine.querySelectorAll('[data-plan]')) : [];
    if (racine.matches && racine.matches('[data-plan]')) elements.unshift(racine);
    elements = elements.filter(function (el) { return MODES.indexOf(el.getAttribute('data-plan')) >= 0; });
    if (!elements.length) return;
    if (!observateur && 'IntersectionObserver' in window) {
      observateur = new IntersectionObserver(function (entrees) {
        entrees.forEach(function (e) {
          if (!e.isIntersecting) return;
          observateur.unobserve(e.target);
          var plan = REGISTRE.get(e.target);
          if (plan) plan.demarrer();
        });
      }, { rootMargin: '400px 0px' });
    }
    elements.forEach(preparer);
  }

  function surveillerAjouts() {
    if (!('MutationObserver' in window) || !document.body) return;
    var mo = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n.nodeType === 1 && (n.hasAttribute('data-plan') || (n.querySelector && n.querySelector('[data-plan]')))) initialiser(n);
        });
        Array.prototype.forEach.call(m.removedNodes, function (n) {
          if (n.nodeType !== 1 || !REGISTRE.size) return;
          REGISTRE.forEach(function (plan, el) {
            if (el === n || n.contains(el)) {
              setTimeout(function () { if (!el.isConnected) plan.detruire(); }, 0);
            }
          });
        });
      });
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  window.SKLPlan = {
    version: '1.0.0',
    BASE: BASE,
    ZONES: LIBELLES_ZONES,
    charger: charger,
    creer: creer,
    zoneDepuis: zoneDepuis,
    initialiser: initialiser,
    instance: function (el) {
      var p = REGISTRE.get(typeof el === 'string' ? document.querySelector(el) : el);
      return p ? p.api : null;
    },
    rechercher: function (texte) { return rechercher(texte); }
  };

  function lancer() {
    initialiser(document);
    surveillerAjouts();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancer);
  else lancer();
})();
