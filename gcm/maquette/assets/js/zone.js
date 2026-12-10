/* Groupe GCM, carte de la zone d'intervention (accueil et contact)

   La carte se charge quand la section approche de l'écran : MapLibre (assets/vendor/maplibre),
   fond clair OpenFreeMap, isochrones de 30 min, 1 h et 1 h 30 en voiture depuis le siège
   (assets/data/isochrones.json, calculées avec l'IGN) et villes repères avec leur temps de route

   Le champ de recherche interroge l'IGN Géoplateforme (autocomplétion puis itinéraire en voiture)
   et dessine le trajet depuis Bouxwiller. Sans WebGL ou en capture, l'aperçu fixe reste affiché
   et le calcul du trajet fonctionne quand même
*/
(function () {
  'use strict';

  var bloc = document.querySelector('[data-zone]');
  if (!bloc) return;

  var script = document.currentScript || document.querySelector('script[src*="zone.js"]');
  var base = script && script.src ? script.src : location.href;
  function chemin(r) { return new URL(r, base).href; }

  var SIEGE = [7.496753, 48.832214];
  var VILLES = [
    ['Saverne', 7.3627, 48.7415, 25], ['Haguenau', 7.7906, 48.8156, 41], ['Sarrebourg', 7.0532, 48.7343, 44],
    ['Strasbourg', 7.7521, 48.5734, 45], ['Molsheim', 7.4925, 48.5418, 53], ['Sarreguemines', 7.0686, 49.1097, 60],
    ['Sélestat', 7.4531, 48.2594, 67], ['Wissembourg', 7.9459, 49.0373, 69], ['Colmar', 7.3586, 48.0794, 84], ['Metz', 6.1757, 49.1193, 89]
  ];
  var IGN = {
    completion: 'https://data.geopf.fr/geocodage/completion',
    recherche: 'https://data.geopf.fr/geocodage/search',
    itineraire: 'https://data.geopf.fr/navigation/itineraire'
  };
  var LOCALE = {
    'AttributionControl.ToggleAttribution': 'Sources de la carte',
    'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl et molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MacHelpText': '⌘ et molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MobileHelpText': 'Deux doigts pour déplacer la carte',
    'NavigationControl.ResetBearing': 'Remettre le nord en haut',
    'NavigationControl.ZoomIn': 'Zoomer',
    'NavigationControl.ZoomOut': 'Dézoomer',
    'Map.Title': 'Carte de la zone d’intervention',
    'Marker.Title': 'Repère',
    'Popup.Close': 'Fermer'
  };
  var capture = document.documentElement.classList.contains('capture');
  var carte = null;
  var ml = null;
  var repereCible = null;

  function sansTiret(t) { return String(t).replace(/[\-‐-―−]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function duree(min) {
    min = Math.round(min);
    if (min < 60) return min + ' min';
    var h = Math.floor(min / 60), m = min % 60;
    return h + ' h' + (m ? ' ' + (m < 10 ? '0' + m : m) : '');
  }

  /* Chargement de MapLibre */

  function webgl() {
    try {
      var c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }
  function feuille(href) {
    if (document.querySelector('link[href="' + href + '"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    document.head.appendChild(l);
  }

  function charger() {
    if (carte || capture || !webgl()) return;
    feuille(chemin('../vendor/maplibre/maplibre-gl.css'));
    var importer;
    try { importer = new Function('u', 'return import(u)'); } catch (e) { return; }
    Promise.all([
      importer(chemin('../vendor/maplibre/maplibre-gl.mjs')),
      fetch(chemin('../data/isochrones.json')).then(function (r) { return r.json(); })
    ]).then(function (r) {
      ml = r[0] && r[0].Map ? r[0] : r[0].default;
      creer(r[1]);
    }).catch(function () {});
  }

  function marge() {
    var large = window.innerWidth > 860;
    var panneau = document.querySelector('.zone__panneau');
    var gauche = large && panneau ? panneau.getBoundingClientRect().right + 30 : 30;
    return { top: 50, bottom: 50, left: Math.min(gauche, window.innerWidth * .55), right: 40 };
  }

  function creer(isochrones) {
    var fond = document.createElement('div');
    fond.className = 'zone__fond';
    bloc.appendChild(fond);
    carte = new ml.Map({
      container: fond,
      style: 'https://tiles.openfreemap.org/styles/positron',
      bounds: [[6.2, 47.95], [8.25, 49.3]],
      fitBoundsOptions: { padding: marge() },
      attributionControl: false,
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
      locale: LOCALE,
      maxZoom: 14,
      minZoom: 5
    });
    carte.touchZoomRotate.disableRotation();
    carte.addControl(new ml.NavigationControl({ showCompass: false }), 'bottom-right');
    carte.addControl(new ml.AttributionControl({ compact: true, customAttribution: '<a href="https://www.ign.fr/" target="_blank" rel="noopener">© IGN</a>' }), 'bottom-right');

    carte.on('load', function () {
      teinter();
      carte.addSource('isochrones', { type: 'geojson', data: isochrones });
      var avant = premierLibelle();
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
      carte.addSource('trajet', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      carte.addLayer({ id: 'trajet-bord', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 7 } });
      carte.addLayer({ id: 'trajet-ligne', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#373c42', 'line-width': 3.5 } });
      carte.addSource('villes', { type: 'geojson', data: {
        type: 'FeatureCollection',
        features: VILLES.map(function (v) {
          return { type: 'Feature', properties: { nom: v[0], duree: duree(v[3]).replace(/\u00a0/g, ' ') }, geometry: { type: 'Point', coordinates: [v[1], v[2]] } };
        })
      } });
      carte.addLayer({ id: 'villes-point', type: 'circle', source: 'villes', paint: {
        'circle-radius': 4, 'circle-color': '#ffffff', 'circle-stroke-color': '#373c42', 'circle-stroke-width': 1.6
      } });
      carte.addLayer({ id: 'villes-nom', type: 'symbol', source: 'villes', layout: {
        'text-field': ['format', ['upcase', ['get', 'nom']], { 'font-scale': 1 }, '\n', {}, ['get', 'duree'], { 'text-color': '#115c3c', 'font-scale': 1.08 }],
        'text-max-width': 20, 'text-line-height': 1.25,
        'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-letter-spacing': .06,
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .75, 'text-justify': 'auto', 'text-padding': 4
      }, paint: { 'text-color': '#373c42', 'text-halo-color': 'rgba(255,255,255,.95)', 'text-halo-width': 1.6 } });

      var repere = document.createElement('div');
      repere.className = 'repere-gcm';
      repere.innerHTML = '<svg viewBox="0 0 253.65 100" aria-hidden="true"><use href="#logo-gcm"/></svg>';
      repere.setAttribute('aria-label', 'Siège du Groupe GCM à Bouxwiller');
      new ml.Marker({ element: repere }).setLngLat(SIEGE).addTo(carte);
      bloc.classList.add('est-chargee');
    });
    window.addEventListener('resize', function () {
      if (!carte || carte.__trajet) return;
      carte.fitBounds([[6.2, 47.95], [8.25, 49.3]], { padding: marge(), duration: 0 });
    });
  }

  function premierLibelle() {
    var calques = carte.getStyle().layers;
    for (var i = 0; i < calques.length; i++) if (calques[i].type === 'symbol') return calques[i].id;
    return undefined;
  }

  /* Fond plus doux, accordé au papier du site */
  function teinter() {
    var p = function (id, prop, val) { try { if (carte.getLayer(id)) carte.setPaintProperty(id, prop, val); } catch (e) {} };
    p('background', 'background-color', '#f2f2ee');
    p('water', 'fill-color', '#d4e0e4');
    p('park', 'fill-color', '#e3eadf');
    p('landcover_wood', 'fill-color', '#e6ebe1');
    p('landuse_residential', 'fill-color', '#ebebe6');
    p('boundary_2', 'line-color', '#9aa0a5');
    carte.getStyle().layers.forEach(function (l) {
      if (l.type === 'symbol' && /label|name/.test(l.id)) {
        p(l.id, 'text-color', '#6b7177');
      }
      /* noms du fond seulement de près : nos villes repères les remplacent en vue d'ensemble */
      if (/^label_(city|city_capital|town|village|other)$/.test(l.id) || /^highway/.test(l.id) && l.type === 'symbol') {
        try { carte.setLayerZoomRange(l.id, 9, 24); } catch (e) {}
      }
    });
  }

  /* Recherche et itinéraire depuis le siège */

  var formulaire = document.querySelector('[data-zone-recherche]');
  if (formulaire) {
    var saisie = formulaire.querySelector('[data-zone-saisie]');
    var liste = formulaire.querySelector('[data-zone-suggestions]');
    var resultat = formulaire.querySelector('[data-zone-resultat]');
    var propositions = [];
    var choisie = -1;
    var minuterie = null;
    var requete = 0;

    var montrer = function () {
      liste.innerHTML = '';
      propositions.forEach(function (p, i) {
        var li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.id = 'zone-proposition-' + i;
        li.setAttribute('aria-selected', String(i === choisie));
        li.textContent = p.libelle;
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
      var url = IGN.completion + '?text=' + encodeURIComponent(texte) + '&type=PositionOfInterest,StreetAddress&maximumResponses=5&lonlat=' + SIEGE.join(',');
      fetch(url).then(function (r) { return r.json(); }).then(function (d) {
        if (n !== requete) return;
        propositions = (d.results || []).filter(function (r) { return r.x && r.y; }).map(function (r) {
          return { libelle: sansTiret(r.fulltext), coord: [r.x, r.y] };
        });
        choisie = -1;
        montrer();
      }).catch(function () {});
    };

    var choisir = function (i) {
      var p = propositions[i];
      if (!p) return;
      saisie.value = p.libelle;
      propositions = [];
      montrer();
      trajet(p);
    };

    saisie.setAttribute('role', 'combobox');
    saisie.setAttribute('aria-autocomplete', 'list');
    saisie.setAttribute('aria-controls', liste.id || (liste.id = 'zone-suggestions'));
    saisie.setAttribute('aria-expanded', 'false');
    saisie.addEventListener('input', function () {
      clearTimeout(minuterie);
      var t = saisie.value.trim();
      if (t.length < 3) { propositions = []; montrer(); return; }
      minuterie = setTimeout(function () { completer(t); }, 220);
      charger();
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
      resultat.textContent = 'Recherche en cours';
      fetch(IGN.recherche + '?q=' + encodeURIComponent(t) + '&limit=1&lat=' + SIEGE[1] + '&lon=' + SIEGE[0])
        .then(function (r) { return r.json(); })
        .then(function (d) {
          var f = d.features && d.features[0];
          if (!f) { resultat.textContent = 'Adresse introuvable, essayez avec le nom de la commune'; return; }
          trajet({ libelle: sansTiret(f.properties.label), coord: f.geometry.coordinates });
        })
        .catch(erreur);
    });

    var erreur = function () {
      resultat.innerHTML = 'Calcul indisponible pour le moment, appelez nous au <a class="lien" href="tel:+33388707164">03&nbsp;88&nbsp;70&nbsp;71&nbsp;64</a>';
    };

    var trajet = function (lieu) {
      resultat.textContent = 'Calcul du trajet depuis Bouxwiller';
      var url = IGN.itineraire + '?resource=bdtopo-osrm&profile=car&optimization=fastest&distanceUnit=kilometer&timeUnit=minute&getSteps=false&geometryFormat=geojson' +
        '&start=' + SIEGE.join(',') + '&end=' + lieu.coord.join(',');
      fetch(url).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) {
        var km = Math.round(d.distance);
        var min = Math.round(d.duration);
        var secteur = min <= 30 ? 'Au cœur de notre secteur' : min <= 60 ? 'Dans notre secteur habituel' : min <= 90 ? 'Dans notre zone d’intervention' : 'Au delà de notre zone habituelle, parlons en au 03 88 70 71 64';
        resultat.innerHTML = '<strong>' + km + ' km</strong> et <strong>' + duree(min) + '</strong> de route depuis Bouxwiller<br>' + secteur;
        if (carte && carte.getSource('trajet')) {
          carte.__trajet = true;
          carte.getSource('trajet').setData({ type: 'Feature', properties: {}, geometry: d.geometry });
          if (repereCible) repereCible.remove();
          var el = document.createElement('div');
          el.className = 'repere-cible';
          repereCible = new ml.Marker({ element: el }).setLngLat(lieu.coord).addTo(carte);
          var b = new ml.LngLatBounds(SIEGE, SIEGE);
          (d.geometry.coordinates || []).forEach(function (c) { b.extend(c); });
          b.extend(lieu.coord);
          carte.fitBounds(b, { padding: marge(), maxZoom: 11, duration: window.GCM && window.GCM.reduit ? 0 : 1200 });
        }
      }).catch(erreur);
    };
  }

  if ('IntersectionObserver' in window) {
    var obs = new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) { obs.disconnect(); charger(); }
    }, { rootMargin: '400px 0px' });
    obs.observe(bloc);
  } else {
    charger();
  }
})();
