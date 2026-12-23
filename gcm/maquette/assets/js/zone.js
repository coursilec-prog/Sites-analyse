/* Groupe GCM, carte interactive de la zone d'intervention (accueil et contact)

   MapLibre (assets/vendor/maplibre) se charge quand la section approche de l'écran, fond clair OpenFreeMap,
   isochrones de 30 min, 1 h et 1 h 30 en voiture depuis le siège (assets/data/isochrones.json, IGN)

   Tout est interactif
   1. Un clic sur la carte, une ville repère ou une commune cherchée trace le trajet depuis Bouxwiller
      (itinéraire IGN) et ouvre une fiche : distance par la route, temps de route, distance à vol d'oiseau,
      secteur, lien vers l'estimateur avec le lieu déjà rempli
   2. Le repère se déplace à la souris ou au doigt, le trajet se recalcule
   3. Commandes : zoom, vue d'ensemble, position de l'appareil, plein écran, photo aérienne IGN
   4. Légende : chaque zone de temps de route s'affiche ou se masque
   5. Recherche : communes d'Alsace et de Lorraine en local (assets/data/communes.json), adresses par l'IGN

   Sans WebGL ou en capture, l'aperçu fixe reste affiché et la fiche fonctionne quand même
*/
(function () {
  'use strict';

  var bloc = document.querySelector('[data-zone]');
  if (!bloc) return;
  var section = bloc.closest('.zone') || bloc.parentNode;
  var panneau = section.querySelector('.zone__panneau');

  var script = document.currentScript || document.querySelector('script[src*="zone.js"]');
  var base = script && script.src ? script.src : location.href;
  function chemin(r) { return new URL(r, base).href; }

  var SIEGE = [7.496753, 48.832214];
  var VUE = [[6.2, 47.95], [8.25, 49.3]];
  var VILLES = [
    ['Saverne', 7.3627, 48.7415, 25], ['Haguenau', 7.7906, 48.8156, 41], ['Sarrebourg', 7.0532, 48.7343, 44],
    ['Strasbourg', 7.7521, 48.5734, 45], ['Molsheim', 7.4925, 48.5418, 53], ['Sarreguemines', 7.0686, 49.1097, 60],
    ['Sélestat', 7.4531, 48.2594, 67], ['Wissembourg', 7.9459, 49.0373, 69], ['Colmar', 7.3586, 48.0794, 84], ['Metz', 6.1757, 49.1193, 89]
  ];
  var IGN = {
    recherche: 'https://data.geopf.fr/geocodage/search',
    inverse: 'https://data.geopf.fr/geocodage/reverse',
    itineraire: 'https://data.geopf.fr/navigation/itineraire',
    ortho: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS' +
      '&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}'
  };
  var DEPARTEMENTS = {
    '67': 'Bas Rhin', '68': 'Haut Rhin', '57': 'Moselle', '54': 'Meurthe et Moselle', '88': 'Vosges', '55': 'Meuse',
    '90': 'Territoire de Belfort', '70': 'Haute Saône', '25': 'Doubs', '52': 'Haute Marne'
  };
  var SECTEURS = [
    { max: 30, cle: '30', titre: 'Cœur de secteur', texte: 'Moins de 30 min de route' },
    { max: 60, cle: '60', titre: 'Secteur habituel', texte: 'Moins d’1 h de route' },
    { max: 90, cle: '90', titre: 'Zone d’intervention', texte: 'Moins d’1 h 30 de route' },
    { max: Infinity, cle: 'loin', titre: 'Au delà de notre zone', texte: 'Plus d’1 h 30 de route, parlons en' }
  ];
  var LOCALE = {
    'AttributionControl.ToggleAttribution': 'Sources de la carte',
    'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl et molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MacHelpText': '⌘ et molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MobileHelpText': 'Deux doigts pour déplacer la carte',
    'Map.Title': 'Carte de la zone d’intervention',
    'Marker.Title': 'Repère',
    'Popup.Close': 'Fermer'
  };
  var NBSP = '\u00a0';
  var TEL = '03' + NBSP + '88' + NBSP + '70' + NBSP + '71' + NBSP + '64';

  var capture = document.documentElement.classList.contains('capture');
  var mouvementReduit = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var pointeurFin = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : { matches: true };
  var empilee = window.matchMedia ? window.matchMedia('(max-width: 1080px)') : { matches: false };
  var carte = null, ml = null, repere = null, lieu = null;
  var demande = 0, controleur = null, animation = 0, minuterieClic = 0;
  var satellite = false, pleinEcran = false, chargement = null;
  var bandes = { 30: true, 60: true, 90: true };
  var dom = {};

  /* Outils */

  function propre(t) { return String(t == null ? '' : t).replace(/[\-\u2010-\u2015\u2212]/g, ' ').replace(/[.·•…]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function normal(t) { return propre(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function duree(min) {
    min = Math.max(1, Math.round(min));
    if (min < 60) return min + NBSP + 'min';
    var h = Math.floor(min / 60), m = min % 60;
    return h + NBSP + 'h' + (m ? NBSP + (m < 10 ? '0' + m : m) : '');
  }
  function km(v) { return (v < 10 ? String(Math.round(v * 10) / 10).replace('.', ',') : String(Math.round(v))) + NBSP + 'km'; }
  function volOiseau(a, b) {
    var r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function secteurDe(min) { for (var i = 0; i < SECTEURS.length; i++) if (min <= SECTEURS[i].max) return SECTEURS[i]; return SECTEURS[SECTEURS.length - 1]; }
  function r6(c) { return [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6]; }
  function sansAnimation() { return mouvementReduit.matches; }
  function h(tag, attrs, enfants) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'texte') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    (enfants || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function icone(id) { return '<svg class="icone" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  var SVG_POSITION = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5l-6.8 17-2.6-7.6-7.6-2.6z"/></svg>';
  var SVG_REDUIRE = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';

  function json(url, signal, delai) {
    var c = new AbortController();
    var t = setTimeout(function () { c.abort(); }, delai || 10000);
    if (signal) {
      if (signal.aborted) c.abort();
      else signal.addEventListener('abort', function () { c.abort(); });
    }
    return fetch(url, { signal: c.signal, credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .finally(function () { clearTimeout(t); });
  }

  /* Services IGN */

  function itineraire(arrivee, signal) {
    if (volOiseau(SIEGE, arrivee) < .08) return Promise.resolve({ km: 0, min: 0, geometrie: null });
    var url = IGN.itineraire + '?resource=bdtopo-osrm&profile=car&optimization=fastest&distanceUnit=kilometer&timeUnit=minute' +
      '&getSteps=false&geometryFormat=geojson&start=' + SIEGE.join(',') + '&end=' + arrivee[0] + ',' + arrivee[1];
    return json(url, signal, 12000).then(function (d) {
      if (!d || typeof d.distance !== 'number') throw new Error('itineraire');
      return { km: d.distance, min: d.duration, geometrie: d.geometry || null };
    });
  }
  function inverser(coord, signal) {
    return json(IGN.inverse + '?lon=' + coord[0] + '&lat=' + coord[1] + '&index=address&limit=1', signal, 8000)
      .then(function (d) { var f = d && d.features && d.features[0]; return f ? f.properties : null; })
      .catch(function () { return null; });
  }

  /* Communes en local : réponse immédiate, même sur un début de nom */
  var communes = null;
  function chargerCommunes() {
    if (!communes) {
      communes = fetch(chemin('../data/communes.json')).then(function (r) { return r.json(); }).then(function (d) {
        return d.communes.map(function (c) { return { nom: c[0], cp: c[1], coord: [c[2], c[3]], pop: c[4], cle: normal(c[0]) }; });
      }).catch(function () { return []; });
    }
    return communes;
  }
  function chercherCommunes(liste, texte) {
    var q = normal(texte);
    if (!q) return [];
    var chiffres = /^\d{2,5}$/.test(q);
    var trouvees = [];
    for (var i = 0; i < liste.length && trouvees.length < 60; i++) {
      var c = liste[i], rang = -1;
      if (chiffres) { if (c.cp.indexOf(q) === 0) rang = 1; }
      else if (c.cle === q) rang = 0;
      else if (c.cle.indexOf(q) === 0) rang = 1;
      else if ((' ' + c.cle).indexOf(' ' + q) >= 0) rang = 2;
      if (rang >= 0) trouvees.push({ c: c, rang: rang });
    }
    trouvees.sort(function (a, b) { return a.rang - b.rang || b.c.pop - a.c.pop; });
    return trouvees.slice(0, 5).map(function (t) {
      return { titre: propre(t.c.nom), contexte: t.c.cp + (DEPARTEMENTS[t.c.cp.slice(0, 2)] ? ', ' + DEPARTEMENTS[t.c.cp.slice(0, 2)] : ''),
        coord: t.c.coord, type: 'Commune', commune: propre(t.c.nom), cp: t.c.cp, precision: 'commune' };
    });
  }
  function communeProche(liste, coord) {
    var meilleure = null, d = Infinity;
    for (var i = 0; i < liste.length; i++) {
      var x = volOiseau(coord, liste[i].coord);
      if (x < d) { d = x; meilleure = liste[i]; }
    }
    return meilleure && d < 15 ? { nom: propre(meilleure.nom), cp: meilleure.cp } : null;
  }
  function chercherAdresses(texte, signal) {
    var url = IGN.recherche + '?q=' + encodeURIComponent(texte) + '&autocomplete=1&index=address&limit=6&lat=' + SIEGE[1] + '&lon=' + SIEGE[0];
    return json(url, signal, 7000).then(function (d) {
      return (d.features || []).filter(function (f) {
        return f.geometry && volOiseau(SIEGE, f.geometry.coordinates) < 220;
      }).map(function (f) {
        var p = f.properties;
        var commune = p.type === 'municipality';
        return { titre: propre(commune ? p.city : p.name), contexte: (commune ? '' : propre(p.city) + ', ') + (p.postcode || ''),
          coord: f.geometry.coordinates, type: commune ? 'Commune' : 'Adresse', commune: propre(p.city), cp: p.postcode || '',
          rue: commune ? '' : propre(p.name), precision: commune ? 'commune' : (p.type === 'housenumber' ? 'adresse' : 'voie') };
      });
    }).catch(function () { return []; });
  }

  /* 1. Chargement de MapLibre */

  function webgl() {
    try {
      var c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }
  function feuille(href) {
    if (document.querySelector('link[href="' + href + '"]')) return;
    document.head.appendChild(h('link', { rel: 'stylesheet', href: href }));
  }
  function charger() {
    if (chargement || capture || !webgl()) return chargement;
    feuille(chemin('../vendor/maplibre/maplibre-gl.css'));
    var importer;
    try { importer = new Function('u', 'return import(u)'); } catch (e) { return null; }
    chargement = Promise.all([
      importer(chemin('../vendor/maplibre/maplibre-gl.mjs')),
      fetch(chemin('../data/isochrones.json')).then(function (r) { return r.json(); })
    ]).then(function (r) {
      ml = r[0] && r[0].Map ? r[0] : r[0].default;
      return creer(r[1]);
    }).catch(function () { bloc.classList.add('est-secours'); });
    return chargement;
  }

  /* Place prise par le panneau, les commandes et la fiche, pour cadrer le trajet dans la partie libre */
  function marges(pourLieu) {
    var r = bloc.getBoundingClientRect();
    var etroit = r.width < 600;
    /* avec un lieu, place pour la bulle du repère (au dessus du point) et pour le cercle du siège */
    var cote = pourLieu ? (etroit ? 44 : 64) : (etroit ? 14 : 40);
    var m = { top: pourLieu ? (etroit ? 66 : 76) : (etroit ? 52 : 48), bottom: etroit ? 20 : 40, left: cote, right: cote };
    if (!r.width) return m;
    if (panneau) {
      var p = panneau.getBoundingClientRect();
      var recouvre = p.left < r.right && p.right > r.left && p.top < r.bottom && p.bottom > r.top && p.width < r.width * .7;
      if (recouvre) m.left = Math.max(m.left, p.right - r.left + (pourLieu ? 72 : 36));
      else if (p.width >= r.width * .7 && p.top < r.top + r.height / 2 && p.bottom > r.top && p.bottom < r.bottom) m.top = Math.max(m.top, p.bottom - r.top + 20);
    }
    if (dom.outils) m.right = Math.max(m.right, r.right - dom.outils.getBoundingClientRect().left + (pourLieu ? 56 : etroit ? 34 : 14));
    if (dom.fiche && !dom.fiche.hidden) {
      var f = dom.fiche.getBoundingClientRect();
      if (f.width >= r.width * .6) m.bottom = Math.max(m.bottom, r.bottom - f.top + 28);
      else if (f.left - r.left < r.right - f.right) m.left = Math.max(m.left, f.right - r.left + 84);
      else m.right = Math.max(m.right, r.right - f.left + 84);
    }
    if (dom.recherche && dom.recherche.parentNode === bloc) m.top = Math.max(m.top, dom.recherche.getBoundingClientRect().bottom - r.top + 20);
    var lx = r.width - 80, ly = r.height - 80;
    if (m.left + m.right > lx) { var k = lx / (m.left + m.right); m.left *= k; m.right *= k; }
    if (m.top + m.bottom > ly) { var k2 = ly / (m.top + m.bottom); m.top *= k2; m.bottom *= k2; }
    return m;
  }
  function vueEnsemble(instant) {
    if (!carte) return;
    carte.fitBounds(VUE, { padding: marges(), duration: instant || sansAnimation() ? 0 : 900 });
  }

  function creer(isochrones) {
    var fond = h('div', { class: 'zone__fond' });
    bloc.appendChild(fond);
    construireOutils();
    carte = new ml.Map({
      container: fond,
      style: 'https://tiles.openfreemap.org/styles/positron',
      bounds: VUE,
      fitBoundsOptions: { padding: marges() },
      attributionControl: false,
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
      locale: LOCALE,
      maxZoom: 17.5,
      minZoom: 5
    });
    carte.touchZoomRotate.disableRotation();
    carte.keyboard.disableRotation();
    carte.addControl(new ml.AttributionControl({ compact: true, customAttribution: '<a href="https://www.ign.fr/" target="_blank" rel="noopener">© IGN</a>' }), 'bottom-right');
    /* sources de la carte en français (le fond fournit « Data from ») */
    var sources = fond.querySelector('.maplibregl-ctrl-attrib-inner');
    if (sources && window.MutationObserver) {
      new MutationObserver(function () {
        [].forEach.call(sources.childNodes, function (n) {
          if (n.nodeType === 3 && n.nodeValue.indexOf('Data from') >= 0) n.nodeValue = n.nodeValue.replace('Data from', 'données');
        });
      }).observe(sources, { childList: true });
    }

    return new Promise(function (resolve) {
      carte.on('load', function () {
        teinter();
        /* carte étroite : les sources restent derrière le bouton « i » pour laisser voir la carte */
        var mention = fond.querySelector('.maplibregl-ctrl-attrib');
        if (mention && bloc.clientWidth < 640) { mention.classList.remove('maplibregl-compact-show'); mention.removeAttribute('open'); }
        var avant = premierLibelle();
        carte.addSource('ortho', { type: 'raster', tiles: [IGN.ortho], tileSize: 256, maxzoom: 19, attribution: '© IGN' });
        carte.addLayer({ id: 'ortho', type: 'raster', source: 'ortho', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 250 } }, avant);
        carte.addSource('isochrones', { type: 'geojson', data: isochrones });
        carte.addLayer({ id: 'iso-fond', type: 'fill', source: 'isochrones', paint: {
          'fill-color': '#17744d',
          'fill-opacity': ['match', ['get', 'minutes'], 30, .24, 60, .13, .06]
        } }, avant);
        carte.addLayer({ id: 'iso-trait', type: 'line', source: 'isochrones', filter: ['<', ['get', 'minutes'], 90], paint: {
          'line-color': '#17744d', 'line-width': 1.4, 'line-opacity': .75
        } }, avant);
        carte.addLayer({ id: 'iso-trait-90', type: 'line', source: 'isochrones', filter: ['==', ['get', 'minutes'], 90], paint: {
          'line-color': '#17744d', 'line-width': 1.2, 'line-opacity': .6, 'line-dasharray': [3, 2]
        } }, avant);

        carte.addSource('vol', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        carte.addLayer({ id: 'vol', type: 'line', source: 'vol', paint: { 'line-color': '#373c42', 'line-width': 1.4, 'line-opacity': .55, 'line-dasharray': [2, 2.5] } });
        carte.addSource('trajet', { type: 'geojson', lineMetrics: true, data: { type: 'FeatureCollection', features: [] } });
        carte.addLayer({ id: 'trajet-bord', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 8, 'line-gradient': degrade('#ffffff', 1) } });
        carte.addLayer({ id: 'trajet-ligne', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 4, 'line-gradient': degrade('#1f2327', 1) } });

        carte.addSource('villes', { type: 'geojson', data: {
          type: 'FeatureCollection',
          features: VILLES.map(function (v, i) {
            return { type: 'Feature', id: i, properties: { nom: v[0], duree: duree(v[3]).replace(/\u00a0/g, ' ') }, geometry: { type: 'Point', coordinates: [v[1], v[2]] } };
          })
        } });
        carte.addLayer({ id: 'villes-point', type: 'circle', source: 'villes', paint: {
          'circle-radius': ['case', ['boolean', ['feature-state', 'survol'], false], 6.5, 4.5],
          'circle-color': ['case', ['boolean', ['feature-state', 'survol'], false], '#17744d', '#ffffff'],
          'circle-stroke-color': ['case', ['boolean', ['feature-state', 'survol'], false], '#ffffff', '#373c42'],
          'circle-stroke-width': 1.8
        } });
        carte.addLayer({ id: 'villes-nom', type: 'symbol', source: 'villes', layout: {
          'text-field': ['format', ['upcase', ['get', 'nom']], { 'font-scale': 1 }, '\n', {}, ['get', 'duree'], { 'text-color': '#115c3c', 'font-scale': 1.08 }],
          'text-max-width': 20, 'text-line-height': 1.25,
          'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-letter-spacing': .06,
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .75, 'text-justify': 'auto', 'text-padding': 4
        }, paint: { 'text-color': '#373c42', 'text-halo-color': 'rgba(255,255,255,.95)', 'text-halo-width': 1.6 } });

        var siege = h('div', { class: 'repere-gcm', role: 'img', 'aria-label': 'Siège du Groupe GCM, Route d’Obermodern à Bouxwiller', title: 'Siège du Groupe GCM, Route d’Obermodern à Bouxwiller',
          html: '<svg viewBox="0 0 253.65 100" aria-hidden="true"><use href="#logo-gcm"/></svg>' });
        new ml.Marker({ element: siege }).setLngLat(SIEGE).addTo(carte);

        interactions();
        majVignette();
        bloc.classList.add('est-chargee');
        appliquerBandes();
        if (lieu) afficherSurCarte(lieu, true);
        resolve(carte);
      });
      carte.on('moveend', majVignette);
    });
  }

  function premierLibelle() {
    var calques = carte.getStyle().layers;
    for (var i = 0; i < calques.length; i++) if (calques[i].type === 'symbol') return calques[i].id;
    return undefined;
  }

  /* Fond plus doux, accordé au papier du site ; les noms du fond suivent les règles d'écriture */
  function teinter() {
    var p = function (id, prop, val) { try { if (carte.getLayer(id)) carte.setPaintProperty(id, prop, val); } catch (e) {} };
    p('background', 'background-color', '#f2f2ee');
    p('water', 'fill-color', '#d4e0e4');
    p('park', 'fill-color', '#e3eadf');
    p('landcover_wood', 'fill-color', '#e6ebe1');
    p('landuse_residential', 'fill-color', '#ebebe6');
    p('boundary_2', 'line-color', '#9aa0a5');
    carte.getStyle().layers.forEach(function (l) {
      if (l.type !== 'symbol') return;
      if (/label|name/.test(l.id)) p(l.id, 'text-color', '#5f656b');
      try {
        var champ = carte.getLayoutProperty(l.id, 'text-field');
        if (champ && /name/.test(JSON.stringify(champ))) carte.setLayoutProperty(l.id, 'text-field', NOM);
      } catch (e) {}
      /* noms du fond seulement de près : nos villes repères les remplacent en vue d'ensemble */
      if (/^label_(city|city_capital|town|village|other)$/.test(l.id) || /^highway/.test(l.id)) {
        try { carte.setLayerZoomRange(l.id, 9, 24); } catch (e) {}
      }
    });
  }
  /* Noms de la carte : tirets remplacés par des espaces et points retirés (les expressions n'ont pas de « replace »,
     les remplacements sont donc déroulés) */
  var compteur = 0;
  function remplacer(expr, cherche, par, fois) {
    if (!fois) return expr;
    var v = 'gcm_v' + (++compteur), i = 'gcm_i' + compteur;
    return ['let', v, expr, ['let', i, ['index-of', cherche, ['var', v]],
      ['case', ['<', ['var', i], 0], ['var', v],
        ['concat', ['slice', ['var', v], 0, ['var', i]], par,
          remplacer(['slice', ['var', v], ['+', ['var', i], cherche.length]], cherche, par, fois - 1)]]]];
  }
  var NOM = remplacer(remplacer(remplacer(['coalesce', ['get', 'name:fr'], ['get', 'name'], ''], '\u2013', ' ', 1), '-', ' ', 5), '.', '', 2);

  /* Trajet dessiné progressivement : dégradé coupé à la progression voulue
     (toujours un « step » : MapLibre garde ainsi la même résolution de dégradé et recolore tout le trajet) */
  function degrade(couleur, progres) {
    var p = progres >= 1 ? 1.01 : Math.max(.0001, progres);
    return ['step', ['line-progress'], couleur, p, 'rgba(0,0,0,0)'];
  }
  function couleursTrajet() { return satellite ? ['#1f2327', '#8fd3b0'] : ['#ffffff', '#1f2327']; }
  function peindreTrajet(progres) {
    if (!carte || !carte.getLayer('trajet-ligne')) return;
    var c = couleursTrajet();
    carte.setPaintProperty('trajet-bord', 'line-gradient', degrade(c[0], progres));
    carte.setPaintProperty('trajet-ligne', 'line-gradient', degrade(c[1], progres));
  }
  function animerTrajet() {
    cancelAnimationFrame(animation);
    if (sansAnimation()) { peindreTrajet(1); return; }
    var debut = performance.now(), total = 1100;
    var pas = function (t) {
      var x = Math.min(1, (t - debut) / total);
      peindreTrajet(1 - Math.pow(1 - x, 3));
      if (x < 1) animation = requestAnimationFrame(pas);
    };
    peindreTrajet(0);
    animation = requestAnimationFrame(pas);
  }

  /* 2. Commandes posées sur la carte */

  function bouton(classe, libelle, contenu, action, presse) {
    var b = h('button', { type: 'button', class: 'zone__outil ' + classe, 'aria-label': libelle, 'data-infobulle': libelle,
      'aria-pressed': presse === undefined ? null : String(presse), html: contenu });
    b.addEventListener('click', action);
    return b;
  }
  function construireOutils() {
    if (dom.outils) return;
    var zoom = h('div', { class: 'zone__groupe' }, [
      bouton('zone__outil--plus', 'Zoomer', icone('i-plus'), function () { carte.zoomIn({ duration: sansAnimation() ? 0 : 250 }); }),
      bouton('zone__outil--moins', 'Dézoomer', icone('i-moins'), function () { carte.zoomOut({ duration: sansAnimation() ? 0 : 250 }); })
    ]);
    dom.ensemble = bouton('zone__outil--ensemble', 'Vue d’ensemble', icone('i-cible'), function () {
      if (lieu && lieu.coord) cadrer(lieu); else vueEnsemble();
    });
    var outils = h('div', { class: 'zone__groupe' }, [dom.ensemble]);
    if (navigator.geolocation) {
      dom.position = bouton('zone__outil--position', 'Ma position', SVG_POSITION, localiser);
      outils.appendChild(dom.position);
    }
    dom.plein = bouton('zone__outil--plein', 'Plein écran', icone('i-plein-ecran'), function () { basculerPleinEcran(); });
    outils.appendChild(dom.plein);
    dom.vignette = h('span', { class: 'zone__vue-image', 'aria-hidden': 'true' });
    dom.vueTexte = h('span', { class: 'zone__vue-texte', texte: 'Photo' });
    dom.vue = h('button', { type: 'button', class: 'zone__vue', 'aria-pressed': 'false', 'aria-label': 'Photo aérienne', 'data-infobulle': 'Photo aérienne' }, [dom.vignette, dom.vueTexte]);
    dom.vue.addEventListener('click', function () { appliquerSatellite(!satellite); });
    dom.outils = h('div', { class: 'zone__outils', role: 'group', 'aria-label': 'Commandes de la carte' }, [zoom, outils, dom.vue]);
    bloc.appendChild(dom.outils);
    dom.astuce = h('p', { class: 'zone__astuce', 'aria-live': 'polite', texte: pointeurFin.matches ? 'Cliquez sur la carte pour tracer un trajet' : 'Touchez la carte pour tracer un trajet' });
    bloc.appendChild(dom.astuce);
    dom.survol = h('p', { class: 'zone__survol', 'aria-hidden': 'true', hidden: true });
    bloc.appendChild(dom.survol);
  }

  function message(texte, duree_) {
    if (!dom.astuce) return;
    clearTimeout(message.t);
    dom.astuce.textContent = texte;
    dom.astuce.classList.add('est-visible');
    dom.astuce.classList.remove('est-cachee');
    if (duree_) message.t = setTimeout(function () { dom.astuce.classList.add('est-cachee'); }, duree_);
  }

  function majVignette() {
    if (!dom.vignette || !carte) return;
    if (satellite) { dom.vignette.style.backgroundImage = ''; return; }
    var c = carte.getCenter();
    var z = Math.max(6, Math.min(16, Math.round(carte.getZoom()) + 1));
    var n = Math.pow(2, z), rad = c.lat * Math.PI / 180;
    var x = Math.floor((c.lng + 180) / 360 * n);
    var y = Math.floor((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n);
    dom.vignette.style.backgroundImage = 'url("' + IGN.ortho.replace('{z}', z).replace('{y}', y).replace('{x}', x) + '")';
  }

  function appliquerSatellite(actif) {
    if (!carte || !carte.getLayer('ortho')) return;
    satellite = actif;
    carte.setLayoutProperty('ortho', 'visibility', actif ? 'visible' : 'none');
    carte.setPaintProperty('iso-fond', 'fill-opacity', actif ? ['match', ['get', 'minutes'], 30, .2, 60, .1, .04] : ['match', ['get', 'minutes'], 30, .24, 60, .13, .06]);
    carte.setPaintProperty('iso-trait', 'line-color', actif ? '#8fd3b0' : '#17744d');
    carte.setPaintProperty('iso-trait-90', 'line-color', actif ? '#8fd3b0' : '#17744d');
    carte.setPaintProperty('vol', 'line-color', actif ? '#ffffff' : '#373c42');
    carte.setPaintProperty('vol', 'line-opacity', actif ? .85 : .55);
    peindreTrajet(1);
    dom.vue.setAttribute('aria-pressed', String(actif));
    dom.vue.setAttribute('aria-label', actif ? 'Revenir au plan' : 'Photo aérienne');
    dom.vue.setAttribute('data-infobulle', actif ? 'Revenir au plan' : 'Photo aérienne');
    dom.vueTexte.textContent = actif ? 'Plan' : 'Photo';
    bloc.classList.toggle('est-satellite', actif);
    majVignette();
  }

  /* Plein écran : toute la section, carte et panneau ; sans API native, une couche fixe fait de même */
  function basculerPleinEcran(forcer) {
    var entrer = forcer === undefined ? !pleinEcran : forcer;
    var natif = section.requestFullscreen || section.webkitRequestFullscreen;
    var actuel = document.fullscreenElement || document.webkitFullscreenElement;
    var sortie = document.exitFullscreen || document.webkitExitFullscreen;
    if (entrer) {
      if (natif && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
        var r = natif.call(section);
        if (r && r.catch) r.catch(function () { pleinEcranCss(true); });
      } else pleinEcranCss(true);
    } else if (actuel === section && sortie) sortie.call(document);
    else pleinEcranCss(false);
  }
  function pleinEcranCss(actif) {
    pleinEcran = actif ? 'css' : false;
    document.documentElement.classList.toggle('zone-sans-defilement', actif);
    apresPleinEcran();
  }
  function surPleinEcran() {
    var actif = (document.fullscreenElement || document.webkitFullscreenElement) === section;
    if (!actif && pleinEcran !== 'natif') return;
    pleinEcran = actif ? 'natif' : false;
    apresPleinEcran();
  }
  function apresPleinEcran() {
    var actif = !!pleinEcran;
    section.classList.toggle('zone--plein-ecran', actif);
    if (dom.plein) {
      dom.plein.innerHTML = actif ? SVG_REDUIRE : icone('i-plein-ecran');
      dom.plein.setAttribute('aria-label', actif ? 'Quitter le plein écran' : 'Plein écran');
      dom.plein.setAttribute('data-infobulle', actif ? 'Quitter le plein écran' : 'Plein écran');
    }
    if (carte && carte.cooperativeGestures) { if (actif) carte.cooperativeGestures.disable(); else carte.cooperativeGestures.enable(); }
    setTimeout(function () {
      if (!carte) return;
      carte.resize();
      if (lieu && lieu.coord) cadrer(lieu, true); else vueEnsemble(true);
    }, 60);
  }
  document.addEventListener('fullscreenchange', surPleinEcran);
  document.addEventListener('webkitfullscreenchange', surPleinEcran);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pleinEcran === 'css') basculerPleinEcran(false); });

  function localiser() {
    if (!navigator.geolocation) return;
    if (dom.position) dom.position.classList.add('est-en-attente');
    message('Recherche de votre position');
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (dom.position) dom.position.classList.remove('est-en-attente');
      placer(r6([pos.coords.longitude, pos.coords.latitude]), { type: 'Votre position', precision: 'clic' });
    }, function (e) {
      if (dom.position) dom.position.classList.remove('est-en-attente');
      message(e && e.code === 1 ? 'Position refusée par le navigateur' : 'Position introuvable pour le moment', 3500);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }

  /* Légende : chaque zone s'affiche ou se masque */
  function appliquerBandes() {
    var actives = Object.keys(bandes).filter(function (k) { return bandes[k]; }).map(Number);
    if (carte && carte.getLayer('iso-fond')) {
      var dans = ['in', ['get', 'minutes'], ['literal', actives]];
      carte.setFilter('iso-fond', dans);
      carte.setFilter('iso-trait', ['all', ['<', ['get', 'minutes'], 90], dans]);
      carte.setFilter('iso-trait-90', ['all', ['==', ['get', 'minutes'], 90], dans]);
    }
    [].forEach.call(section.querySelectorAll('[data-zone-bande]'), function (b) {
      b.setAttribute('aria-pressed', String(!!bandes[b.getAttribute('data-zone-bande')]));
    });
  }
  [].forEach.call(section.querySelectorAll('[data-zone-bande]'), function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-zone-bande');
      bandes[k] = !bandes[k];
      appliquerBandes();
    });
  });

  /* 3. Interactions sur la carte */

  function interactions() {
    var survolee = null;
    carte.on('click', function (e) {
      var cible = e.originalEvent && e.originalEvent.target;
      if (cible && cible.closest && cible.closest('.maplibregl-marker, .zone__outils, .zone__fiche')) return;
      clearTimeout(minuterieClic);
      if (e.originalEvent && e.originalEvent.detail > 1) return;
      var ville = carte.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ['villes-point', 'villes-nom'] })[0];
      minuterieClic = setTimeout(function () {
        if (ville) { choisirVille(ville.properties.nom); return; }
        placer(r6([e.lngLat.lng, e.lngLat.lat]), { type: 'Point sur la carte', precision: 'clic' });
      }, 250);
    });
    carte.on('dblclick', function () { clearTimeout(minuterieClic); });
    var demandeSurvol = 0, dernier = null;
    carte.on('mousemove', function (e) {
      dernier = e;
      if (demandeSurvol) return;
      demandeSurvol = requestAnimationFrame(function () {
        demandeSurvol = 0;
        var p = dernier.point;
        var ville = carte.queryRenderedFeatures([[p.x - 8, p.y - 8], [p.x + 8, p.y + 8]], { layers: ['villes-point', 'villes-nom'] })[0];
        var id = ville ? ville.properties.nom : null;
        if (survolee !== id) {
          if (survolee !== null) carte.setFeatureState({ source: 'villes', id: idVille(survolee) }, { survol: false });
          if (id !== null) carte.setFeatureState({ source: 'villes', id: idVille(id) }, { survol: true });
          survolee = id;
        }
        carte.getCanvas().style.cursor = ville ? 'pointer' : 'crosshair';
        if (!pointeurFin.matches || !dom.survol) return;
        var zones = carte.queryRenderedFeatures(p, { layers: ['iso-fond'] });
        var min = zones.reduce(function (m, f) { return Math.min(m, f.properties.minutes); }, Infinity);
        var texte = ville ? propre(ville.properties.nom) + ', ' + ville.properties.duree.replace(/ /g, NBSP) + ' de route' :
          min < Infinity ? secteurDe(min).texte + ' depuis Bouxwiller' : '';
        dom.survol.hidden = !texte;
        if (texte) {
          dom.survol.textContent = texte;
          dom.survol.style.transform = 'translate(' + Math.round(p.x + 16) + 'px,' + Math.round(p.y + 18) + 'px)';
        }
      });
    });
    carte.getCanvas().addEventListener('mouseleave', function () { if (dom.survol) dom.survol.hidden = true; });
    carte.on('movestart', function () { if (dom.survol) dom.survol.hidden = true; });
  }
  /* identifiants des villes pour l'état de survol */
  function idVille(nom) { for (var i = 0; i < VILLES.length; i++) if (VILLES[i][0] === nom) return i; return -1; }

  function choisirVille(nom) {
    var v = VILLES[idVille(nom)];
    if (!v) return;
    placer([v[1], v[2]], { type: 'Ville repère', titre: v[0], commune: v[0], precision: 'commune' });
  }

  /* 4. Lieu choisi : repère, trajet, fiche */

  function placer(coord, connu) {
    connu = connu || {};
    var n = ++demande;
    if (controleur) controleur.abort();
    controleur = new AbortController();
    var signal = controleur.signal;
    if (dom.astuce) dom.astuce.classList.add('est-cachee');
    lieu = { coord: coord, type: connu.type || 'Point sur la carte', titre: connu.titre || '', sous: '', commune: connu.commune || '',
      cp: connu.cp || '', rue: connu.rue || '', precision: connu.precision || 'clic', enCours: true };
    afficherFiche(lieu);
    poserRepere(lieu);
    var adresse = connu.titre ? Promise.resolve(null) : inverser(coord, signal);
    var proche = connu.titre ? Promise.resolve(null) : chargerCommunes().then(function (l) { return communeProche(l, coord); });
    Promise.all([adresse, itineraire(coord, signal).catch(function () { return null; }), proche]).then(function (r) {
      if (n !== demande) return;
      var p = r[0], t = r[1], voisine = r[2];
      if (p) {
        lieu.commune = propre(p.city || '');
        lieu.cp = p.postcode || '';
        lieu.rue = p.type === 'housenumber' || p.type === 'street' ? propre(p.name) : '';
        if (p.distance > 600) lieu.rue = '';
        lieu.titre = lieu.commune || 'Point choisi';
        if (p.type === 'housenumber' && p.distance < 60 && lieu.type === 'Point sur la carte') lieu.type = 'Adresse';
      } else if (voisine) {
        lieu.commune = voisine.nom;
        lieu.cp = voisine.cp;
        lieu.titre = voisine.nom;
      }
      if (!lieu.titre) lieu.titre = 'Point choisi';
      var dep = DEPARTEMENTS[(lieu.cp || '').slice(0, 2)];
      lieu.sous = lieu.rue ? lieu.rue + ', ' + [lieu.cp, lieu.commune].filter(Boolean).join(' ') : [lieu.cp, dep].filter(Boolean).join(', ');
      if (!p && voisine) lieu.sous = 'Commune la plus proche, ' + lieu.sous;
      if (!p && !voisine && !connu.titre && !connu.commune) lieu.sous = 'Hors des adresses connues de l’IGN';
      lieu.vol = volOiseau(SIEGE, coord);
      lieu.trajet = t;
      lieu.enCours = false;
      afficherFiche(lieu);
      afficherSurCarte(lieu);
    });
  }

  function masquerVille(l) {
    if (!carte || !carte.getLayer('villes-nom')) return;
    var nom = null;
    if (l && l.coord) VILLES.forEach(function (v) { if (volOiseau([v[1], v[2]], l.coord) < 2.5) nom = v[0]; });
    var filtre = nom ? ['!=', ['get', 'nom'], nom] : null;
    carte.setFilter('villes-nom', filtre);
    carte.setFilter('villes-point', filtre);
  }
  function afficherSurCarte(l, instant) {
    if (!carte || !carte.getSource('trajet')) return;
    poserRepere(l);
    masquerVille(l);
    var geo = l.trajet && l.trajet.geometrie;
    carte.getSource('trajet').setData(geo ? { type: 'Feature', properties: {}, geometry: geo } : { type: 'FeatureCollection', features: [] });
    carte.getSource('vol').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [SIEGE, l.coord] } });
    if (geo && !instant) animerTrajet(); else peindreTrajet(1);
    cadrer(l, instant);
  }

  function cadrer(l, instant) {
    if (!carte || !l || !l.coord) return;
    var duree_ = instant || sansAnimation() ? 0 : 1000;
    if (volOiseau(SIEGE, l.coord) < .3) { carte.easeTo({ center: l.coord, zoom: 15, duration: duree_ }); return; }
    var b = new ml.LngLatBounds(SIEGE, SIEGE);
    b.extend(l.coord);
    var geo = l.trajet && l.trajet.geometrie;
    if (geo && geo.coordinates) geo.coordinates.forEach(function (c) { b.extend(c); });
    carte.fitBounds(b, { padding: marges(true), maxZoom: 13, duration: duree_, essential: true });
  }

  function poserRepere(l) {
    if (!carte || !ml) return;
    if (!repere) {
      var el = h('div', { class: 'repere-lieu', role: 'img', title: 'Faites glisser le repère pour ajuster le lieu' }, [
        h('span', { class: 'repere-lieu__bulle' }, [h('b', { class: 'repere-lieu__nom' }), h('span', { class: 'repere-lieu__temps' })]),
        h('span', { class: 'repere-lieu__tige' }),
        h('span', { class: 'repere-lieu__point' })
      ]);
      repere = new ml.Marker({ element: el, anchor: 'bottom', draggable: true }).setLngLat(l.coord).addTo(carte);
      repere.on('dragstart', function () {
        el.classList.add('est-deplace');
        section.classList.add('zone--glisse');
        if (dom.survol) dom.survol.hidden = true;
        /* relâché au dessus d'un élément posé sur la carte (fiche, panneau) ou hors de la carte :
           MapLibre ne reçoit pas le relâchement, on termine le déplacement nous mêmes */
        var fin = function () {
          document.removeEventListener('mouseup', fin, true);
          setTimeout(function () { if (el.classList.contains('est-deplace') && carte) carte.fire('mouseup'); }, 0);
        };
        document.addEventListener('mouseup', fin, true);
      });
      repere.on('dragend', function () {
        el.classList.remove('est-deplace');
        section.classList.remove('zone--glisse');
        var p = repere.getLngLat();
        placer(r6([p.lng, p.lat]), { type: 'Point sur la carte', precision: 'clic' });
      });
    } else repere.setLngLat(l.coord);
    var e = repere.getElement();
    e.classList.toggle('est-en-cours', !!l.enCours);
    e.querySelector('.repere-lieu__nom').textContent = l.enCours ? (l.titre || 'Calcul') : l.titre;
    e.querySelector('.repere-lieu__temps').textContent = l.enCours || !l.trajet ? '' : (l.trajet.km < .1 ? 'Sur place' : duree(l.trajet.min));
    e.setAttribute('aria-label', 'Lieu choisi' + (l.titre ? ', ' + l.titre : ''));
    if (!l.enCours && !sansAnimation()) { e.classList.remove('est-pose'); void e.offsetWidth; e.classList.add('est-pose'); }
  }

  function lienEstimateur(l) {
    /* même forme que la carte de l'estimateur : libellé, puis code postal et commune */
    var o = { v: 1, l: { p: r6(l.coord), n: l.rue || l.titre || 'Point choisi', c: [l.cp, l.commune].filter(Boolean).join(' '), v: l.commune || '', q: l.precision === 'commune' ? 'commune' : 'clic' } };
    if (l.trajet) o.l.r = { km: Math.round(l.trajet.km * 10) / 10, min: Math.round(l.trajet.min), e: 0 };
    var s = btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '~').replace(/\//g, '_').replace(/=+$/, '');
    return 'estimer.html#e=' + s;
  }

  function afficherFiche(l) {
    if (!dom.fiche) {
      dom.ficheCorps = h('div', { class: 'zone__fiche-corps' });
      var fermer = h('button', { type: 'button', class: 'zone__fiche-fermer', 'aria-label': 'Fermer la fiche', html: icone('i-croix') });
      fermer.addEventListener('click', effacer);
      dom.fiche = h('section', { class: 'zone__fiche', 'aria-label': 'Trajet depuis Bouxwiller', 'aria-live': 'polite', hidden: true }, [fermer, dom.ficheCorps]);
      bloc.appendChild(dom.fiche);
    }
    var c = dom.ficheCorps;
    c.innerHTML = '';
    c.appendChild(h('p', { class: 'zone__fiche-type', texte: l.type }));
    c.appendChild(h('p', { class: 'zone__fiche-titre', texte: l.titre || 'Point choisi' }));
    if (l.enCours) {
      c.appendChild(h('p', { class: 'zone__fiche-attente' }, [h('span', { texte: 'Calcul du trajet depuis Bouxwiller' }), h('span', { class: 'zone__fiche-barre' })]));
    } else {
      if (l.sous) c.appendChild(h('p', { class: 'zone__fiche-sous', texte: l.sous }));
      var t = l.trajet;
      var mesures = h('dl', { class: 'zone__mesures' });
      var mesure = function (titre, valeur, cle) { mesures.appendChild(h('div', { class: 'zone__mesure' + (cle ? ' zone__mesure--' + cle : '') }, [h('dt', { texte: titre }), h('dd', { texte: valeur })])); };
      if (t) {
        mesure('Par la route', t.km < .1 ? 'Sur place' : km(t.km), 'route');
        mesure('Temps de route', t.km < .1 ? '0' + NBSP + 'min' : duree(t.min), 'temps');
      }
      mesure('À vol d’oiseau', l.vol < .1 ? 'Sur place' : km(l.vol), 'vol');
      c.appendChild(mesures);
      if (t) {
        var s = secteurDe(t.min);
        c.appendChild(h('p', { class: 'zone__secteur zone__secteur--' + s.cle }, [h('i', { 'aria-hidden': 'true' }), h('b', { texte: s.titre }), h('span', { texte: s.texte })]));
      } else {
        c.appendChild(h('p', { class: 'zone__fiche-note zone__fiche-note--alerte', html: 'Trajet indisponible pour ce point, appelez nous au <a class="lien" href="tel:+33388707164">' + TEL + '</a>' }));
      }
      var actions = h('div', { class: 'zone__fiche-actions' });
      actions.appendChild(h('a', { class: 'bouton bouton--petit', href: lienEstimateur(l), html: 'Estimer ce chantier' + icone('i-fleche') }));
      actions.appendChild(h('a', { class: 'zone__lien', href: 'https://www.google.com/maps/dir/?api=1&origin=' + SIEGE[1] + ',' + SIEGE[0] + '&destination=' + l.coord[1] + ',' + l.coord[0] + '&travelmode=driving',
        target: '_blank', rel: 'noopener', html: 'Itinéraire<span class="zone__lien-plus"> détaillé</span>' + icone('i-externe') }));
      c.appendChild(actions);
      c.appendChild(h('p', { class: 'zone__fiche-note', texte: 'Depuis notre siège, Route d’Obermodern à Bouxwiller' }));
    }
    var nouvelle = dom.fiche.hidden;
    dom.fiche.hidden = false;
    bloc.classList.add('avec-fiche');
    if (nouvelle && !sansAnimation()) { dom.fiche.classList.remove('est-ouverte'); void dom.fiche.offsetWidth; }
    dom.fiche.classList.add('est-ouverte');
  }

  function effacer() {
    demande++;
    if (controleur) controleur.abort();
    lieu = null;
    if (dom.fiche) { dom.fiche.hidden = true; dom.fiche.classList.remove('est-ouverte'); }
    bloc.classList.remove('avec-fiche');
    if (repere) { repere.remove(); repere = null; }
    masquerVille(null);
    if (carte && carte.getSource('trajet')) {
      carte.getSource('trajet').setData({ type: 'FeatureCollection', features: [] });
      carte.getSource('vol').setData({ type: 'FeatureCollection', features: [] });
      vueEnsemble();
    }
    if (dom.saisie) dom.saisie.value = '';
  }

  /* 5. Recherche : communes en local puis adresses de l'IGN */

  var formulaire = section.querySelector('[data-zone-recherche]');
  if (formulaire) {
    var saisie = dom.saisie = formulaire.querySelector('[data-zone-saisie]');
    var liste = formulaire.querySelector('[data-zone-suggestions]');
    var annonce = formulaire.querySelector('[data-zone-resultat]');
    dom.recherche = formulaire;
    var propositions = [], choisie = -1, minuterie = null, requete = 0, ctrlRecherche = null;

    var montrer = function () {
      liste.innerHTML = '';
      propositions.forEach(function (p, i) {
        var li = h('li', { role: 'option', id: 'zone-proposition-' + i, 'aria-selected': String(i === choisie) }, [
          h('span', { class: 'zone__suggestion-titre', texte: p.titre }),
          h('span', { class: 'zone__suggestion-contexte', texte: p.contexte })
        ]);
        li.addEventListener('mousedown', function (e) { e.preventDefault(); choisir(i); });
        liste.appendChild(li);
      });
      liste.hidden = !propositions.length;
      saisie.setAttribute('aria-expanded', String(!!propositions.length));
      if (choisie >= 0) saisie.setAttribute('aria-activedescendant', 'zone-proposition-' + choisie);
      else saisie.removeAttribute('aria-activedescendant');
    };

    var completer = function (texte) {
      var n = ++requete;
      if (ctrlRecherche) ctrlRecherche.abort();
      ctrlRecherche = new AbortController();
      var adresse = /\d/.test(texte) && !/^\d{2,5}$/.test(texte.trim()) || /\b(rue|route|avenue|chemin|place|impasse|allee|allée|quai|boulevard|zone|lieu)\b/i.test(texte);
      chargerCommunes().then(function (liste_) {
        if (n !== requete) return;
        var locales = adresse ? [] : chercherCommunes(liste_, texte);
        propositions = locales;
        choisie = -1;
        montrer();
        if (locales.length >= 5 || texte.length < 3) return;
        chercherAdresses(texte, ctrlRecherche.signal).then(function (distantes) {
          if (n !== requete) return;
          var vues = {};
          propositions = locales.concat(distantes).filter(function (p) {
            var k = normal(p.titre + ' ' + p.contexte);
            if (vues[k]) return false;
            vues[k] = true;
            return !locales.some(function (l) { return p.type === 'Commune' && normal(l.titre) === normal(p.titre); }) || locales.indexOf(p) >= 0;
          }).slice(0, 6);
          montrer();
        });
      });
    };

    var choisir = function (i) {
      var p = propositions[i];
      if (!p) return;
      saisie.value = p.titre + (p.type === 'Adresse' && p.commune ? ', ' + p.commune : '');
      propositions = [];
      montrer();
      viser(p);
    };

    var viser = function (p) {
      var pret = charger();
      if (empilee.matches && (bloc.getBoundingClientRect().top < 0 || bloc.getBoundingClientRect().bottom > window.innerHeight)) {
        bloc.scrollIntoView({ behavior: sansAnimation() ? 'auto' : 'smooth', block: 'start' });
      }
      var lancer = function () { placer(p.coord, { type: p.type, titre: p.titre, commune: p.commune, cp: p.cp, rue: p.rue, precision: p.precision }); };
      if (pret && pret.then && !carte) pret.then(lancer); else lancer();
    };

    saisie.setAttribute('role', 'combobox');
    saisie.setAttribute('aria-autocomplete', 'list');
    saisie.setAttribute('aria-controls', liste.id || (liste.id = 'zone-suggestions'));
    saisie.setAttribute('aria-expanded', 'false');
    saisie.addEventListener('focus', function () { chargerCommunes(); charger(); });
    saisie.addEventListener('input', function () {
      clearTimeout(minuterie);
      var t = saisie.value.trim();
      if (t.length < 2) { propositions = []; montrer(); return; }
      minuterie = setTimeout(function () { completer(t); }, 140);
    });
    saisie.addEventListener('keydown', function (e) {
      if (!propositions.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); choisie = (choisie + 1) % propositions.length; montrer(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); choisie = (choisie - 1 + propositions.length) % propositions.length; montrer(); }
      else if (e.key === 'Escape') { propositions = []; montrer(); }
    });
    saisie.addEventListener('blur', function () { setTimeout(function () { propositions = []; montrer(); }, 150); });
    formulaire.addEventListener('submit', function (e) {
      e.preventDefault();
      if (choisie >= 0) return choisir(choisie);
      if (propositions.length) return choisir(0);
      var t = saisie.value.trim();
      if (t.length < 2) return;
      if (annonce) annonce.textContent = 'Recherche en cours';
      chargerCommunes().then(function (l) {
        var locales = chercherCommunes(l, t);
        if (locales.length) { if (annonce) annonce.textContent = ''; viser(locales[0]); return; }
        chercherAdresses(t).then(function (d) {
          if (annonce) annonce.textContent = d.length ? '' : 'Adresse introuvable, essayez avec le nom de la commune';
          if (d.length) viser(d[0]);
        });
      });
    });
  }

  /* Villes repères du panneau : un toucher trace le trajet */
  [].forEach.call(section.querySelectorAll('[data-zone-ville]'), function (b) {
    b.addEventListener('click', function () {
      var nom = b.getAttribute('data-zone-ville');
      var pret = charger();
      if (empilee.matches) bloc.scrollIntoView({ behavior: sansAnimation() ? 'auto' : 'smooth', block: 'start' });
      if (pret && pret.then && !carte) pret.then(function () { choisirVille(nom); }); else choisirVille(nom);
    });
  });

  var minuterieTaille = 0;
  window.addEventListener('resize', function () {
    if (!carte) return;
    clearTimeout(minuterieTaille);
    minuterieTaille = setTimeout(function () { if (lieu && lieu.coord && !lieu.enCours) cadrer(lieu, true); else if (!lieu) vueEnsemble(true); }, 200);
  });

  if ('IntersectionObserver' in window) {
    var obs = new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) { obs.disconnect(); charger(); }
    }, { rootMargin: '400px 0px' });
    obs.observe(bloc);
  } else {
    charger();
  }
})();
