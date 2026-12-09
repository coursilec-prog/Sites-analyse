/* PUR Maison de beauté
   Maquette de refonte conçue par Levan Olhesashvili

   Plan des deux maisons, page maisons.html
   Fond OpenFreeMap (données OpenStreetMap, schéma OpenMapTiles) dessiné par MapLibre GL,
   sans clé ni cookie, chargé seulement quand le plan approche de l'écran

   Le bloc [data-plan] contient déjà les deux adresses et leurs liens : la carte s'y ajoute
   Si elle ne peut pas s'afficher, sa vue est retirée et les adresses occupent toute la largeur

   1. Maisons lues dans la page
   2. Fond de carte en niveaux de gris
   3. Carte, repères et fiche
   4. Molette et glisser au doigt
   5. Chargement à la demande et repli */

(function () {
  'use strict';

  var plan = document.querySelector('[data-plan]');
  var vue = plan && plan.querySelector('.plan__vue');
  if (!vue || !('IntersectionObserver' in window)) return;

  var scene = vue.querySelector('.plan__scene');
  var toile = vue.querySelector('.plan__carte');
  var aide = vue.querySelector('.plan__aide');
  var DOSSIER = new URL('../vendor/maplibre/', document.currentScript.src).href;
  var TUILES = 'https://tiles.openfreemap.org/';
  var tactile = window.matchMedia('(pointer: coarse)').matches;
  var carte = null;
  var cadre = null;
  var fiche = null;
  var delai = 0;

  function cree(balise, classe, html) {
    var el = document.createElement(balise);
    if (classe) el.className = classe;
    if (html) el.innerHTML = html;
    return el;
  }

  /* 1. Maisons lues dans la page : chaque entrée de la liste porte ses coordonnées */

  var maisons = [].map.call(plan.querySelectorAll('[data-plan-maison]'), function (el) {
    var titre = el.querySelector('.plan__nom');
    return {
      titre: titre,
      nom: titre.textContent.trim(),
      adresse: el.querySelector('.plan__adresse').textContent.trim(),
      itineraire: el.querySelector('a[href]').href,
      position: [Number(el.getAttribute('data-lng')), Number(el.getAttribute('data-lat'))],
      cote: el.getAttribute('data-cote') || 'droite'
    };
  });

  /* 2. Fond de carte en niveaux de gris : parcs, eau, rues et noms, rien d'autre */

  var GRIS = { fond: '#f8f8f8', parc: '#f0f0f0', eau: '#e3e3e3', rue: '#d9d9d9', axe: '#c6c6c6', nom: '#8a8a8a', quartier: '#979797' };

  /* Les noms du fond suivent la rédaction du site : pas de trait d'union, apostrophe typographique */
  var rang = 0;
  function remplacer(expr, cherche, par, fois) {
    if (!fois) return expr;
    var v = 'v' + (++rang);
    var i = 'i' + rang;
    return ['let', v, expr, ['let', i, ['index-of', cherche, ['var', v]],
      ['case', ['<', ['var', i], 0], ['var', v],
        ['concat', ['slice', ['var', v], 0, ['var', i]], par,
          remplacer(['slice', ['var', v], ['+', ['var', i], 1]], cherche, par, fois - 1)]]]];
  }
  var NOM = remplacer(remplacer(['coalesce', ['get', 'name:fr'], ['get', 'name'], ''], '-', ' ', 5), "'", '’', 2);

  function parmi(champ, valeurs) {
    return ['match', ['get', champ], valeurs, true, false];
  }

  function surface(id, couche, couleur, options) {
    var l = { id: id, type: 'fill', source: 'fond', 'source-layer': couche, paint: { 'fill-color': couleur } };
    return Object.assign(l, options);
  }

  function voies(id, classes, couleur, minzoom, paliers) {
    return {
      id: id, type: 'line', source: 'fond', 'source-layer': 'transportation', minzoom: minzoom,
      filter: ['all', ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
        parmi('class', classes), ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': couleur, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom']].concat(paliers) }
    };
  }

  function noms(id, couche, couleur, options, layout) {
    var l = {
      id: id, type: 'symbol', source: 'fond', 'source-layer': couche,
      layout: Object.assign({ 'text-field': NOM, 'text-font': ['Noto Sans Regular'], 'text-size': 11 }, layout),
      paint: { 'text-color': couleur, 'text-halo-color': GRIS.fond, 'text-halo-width': 1.4 }
    };
    return Object.assign(l, options);
  }

  function style() {
    var capitales = { 'text-transform': 'uppercase', 'text-letter-spacing': 0.14, 'text-max-width': 8 };
    return {
      version: 8,
      glyphs: TUILES + 'fonts/{fontstack}/{range}.pbf',
      sources: { fond: { type: 'vector', url: TUILES + 'planet' } },
      layers: [
        { id: 'fond', type: 'background', paint: { 'background-color': GRIS.fond } },
        surface('bois', 'landcover', GRIS.parc, { filter: parmi('class', ['wood', 'grass']) }),
        surface('parc', 'park', GRIS.parc),
        surface('eau', 'water', GRIS.eau, { filter: ['!=', ['get', 'brunnel'], 'tunnel'] }),
        voies('rues', ['minor', 'service'], GRIS.rue, 13, [13, 0.5, 15, 2.5, 17, 8, 18, 13]),
        voies('axes', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], GRIS.axe, 10, [10, 0.6, 13, 2, 15, 5, 17, 12, 18, 18]),
        noms('noms-rues', 'transportation_name', GRIS.nom, { minzoom: 13.5 },
          { 'symbol-placement': 'line', 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 17, 12.5], 'text-max-angle': 30, 'symbol-spacing': 320 }),
        noms('noms-quartiers', 'place', GRIS.quartier,
          { minzoom: 12, maxzoom: 16, filter: ['all', parmi('class', ['suburb', 'quarter', 'neighbourhood']),
            ['!', ['in', 'Arrondissement', ['coalesce', ['get', 'name'], '']]]] }, capitales),
        noms('noms-villes', 'place', GRIS.quartier,
          { maxzoom: 12, filter: parmi('class', ['city', 'town']) }, capitales)
      ]
    };
  }

  /* 3. Carte, repères et fiche */

  function marges() {
    return scene.clientWidth < 520 ? { top: 70, bottom: 60, left: 44, right: 44 } : { top: 90, bottom: 80, left: 90, right: 90 };
  }

  function choisir(maison) {
    maisons.forEach(function (m) {
      var etat = m === maison ? 'true' : 'false';
      m.repere.setAttribute('aria-pressed', etat);
      m.bouton.setAttribute('aria-pressed', etat);
    });
    if (!maison) {
      fiche.hidden = true;
      carte.fitBounds(cadre, { padding: marges() });
      return;
    }
    fiche.querySelector('.plan__fiche-nom').textContent = maison.nom;
    fiche.querySelector('.plan__fiche-adresse').textContent = maison.adresse;
    fiche.querySelector('a').href = maison.itineraire;
    fiche.hidden = false;
    /* Sur un petit écran la fiche occupe le bas du plan : le repère se place au dessus */
    var decalage = scene.clientWidth < 520 ? [0, -fiche.offsetHeight / 2] : [0, 0];
    carte.flyTo({ center: maison.position, zoom: 15.5, offset: decalage, speed: 1.3 });
  }

  function equiper(ml) {
    maisons.forEach(function (m) {
      m.repere = cree('button', 'plan__repere', '<span class="plan__etiquette"></span>');
      m.repere.type = 'button';
      m.repere.setAttribute('data-cote', m.cote);
      m.repere.setAttribute('aria-label', m.nom + ', ' + m.adresse);
      m.repere.firstChild.textContent = m.nom;
      m.repere.addEventListener('click', function () { choisir(m); });
      new ml.Marker({ element: m.repere }).setLngLat(m.position).addTo(carte);

      /* Dans la liste, le nom de la maison devient un bouton qui recentre la carte */
      m.bouton = cree('button');
      m.bouton.type = 'button';
      m.bouton.textContent = m.nom;
      m.bouton.addEventListener('click', function () { choisir(m); });
      m.titre.textContent = '';
      m.titre.appendChild(m.bouton);
    });

    fiche = cree('div', 'plan__fiche',
      '<p class="titre-s plan__fiche-nom"></p>' +
      '<p class="petit discret plan__fiche-adresse"></p>' +
      '<a class="lien" target="_blank" rel="noopener">Itinéraire</a>' +
      '<button type="button" class="fenetre__fermer" aria-label="Fermer la fiche et revoir les deux maisons"></button>');
    fiche.hidden = true;
    fiche.setAttribute('aria-live', 'polite');
    fiche.querySelector('button').addEventListener('click', function () { choisir(null); });
    scene.appendChild(fiche);

    var zoom = cree('div', 'plan__zoom',
      '<button type="button" data-zoom="1" aria-label="Zoomer"></button>' +
      '<button type="button" data-zoom="-1" aria-label="Dézoomer"></button>');
    zoom.addEventListener('click', function (e) {
      var bouton = e.target.closest('[data-zoom]');
      if (bouton) carte.zoomTo(carte.getZoom() + Number(bouton.getAttribute('data-zoom')));
    });
    scene.appendChild(zoom);
  }

  /* 4. Molette et glisser au doigt : inactifs tant que le plan n'a pas été cliqué,
     pour que la page continue de défiler quand on passe dessus */

  function activer(actif) {
    if (!carte) return;
    carte.scrollZoom[actif ? 'enable' : 'disable']();
    if (tactile) carte.dragPan[actif ? 'enable' : 'disable']();
    if (aide) aide.hidden = actif;
  }

  /* 5. Chargement à la demande et repli */

  function repli(erreur) {
    if (erreur && window.console) console.warn('Plan PUR indisponible, adresses seules :', erreur.message || erreur);
    clearTimeout(delai);
    if (carte) { try { carte.remove(); } catch (e) {} }
    carte = null;
    vue.hidden = true;
    plan.setAttribute('data-etat', 'repli');
  }

  function construire(ml) {
    cadre = new ml.LngLatBounds();
    maisons.forEach(function (m) { cadre.extend(m.position); });
    carte = new ml.Map({
      container: toile,
      style: style(),
      bounds: cadre,
      fitBoundsOptions: { padding: marges() },
      minZoom: 10,
      maxZoom: 18,
      maxBounds: [[1.9, 48.6], [2.8, 49.1]],
      attributionControl: false,
      scrollZoom: false,
      dragPan: !tactile,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      locale: { 'Map.Title': 'Plan des deux maisons PUR à Paris' }
    });
    carte.touchZoomRotate.disableRotation();
    carte.keyboard.disableRotation();

    /* Avant le premier affichage, toute erreur (WebGL, fond injoignable) renvoie aux adresses seules */
    carte.on('error', function (e) {
      if (plan.getAttribute('data-etat') !== 'pret') repli(e.error || 'fond de carte injoignable');
    });
    carte.once('load', function () {
      clearTimeout(delai);
      equiper(ml);
      plan.setAttribute('data-etat', 'pret');
      if (aide) aide.textContent = tactile ? 'Touchez le plan pour le déplacer' : 'Cliquez sur le plan pour zoomer à la molette';
      scene.addEventListener('click', function () { activer(true); });
      scene.addEventListener('pointerleave', function (e) {
        if (e.pointerType === 'mouse') activer(false);
      });
      document.addEventListener('pointerdown', function (e) {
        if (!scene.contains(e.target)) activer(false);
      });
    });
  }

  function charger() {
    plan.setAttribute('data-etat', 'chargement');
    delai = setTimeout(function () { repli('délai dépassé'); }, 20000);
    /* La feuille de MapLibre passe avant celles du site, qui gardent ainsi le dernier mot */
    var feuille = cree('link');
    feuille.rel = 'stylesheet';
    feuille.href = DOSSIER + 'maplibre-gl.css';
    document.head.insertBefore(feuille, document.head.querySelector('link[rel="stylesheet"]'));
    import(DOSSIER + 'maplibre-gl.mjs').then(function (module) {
      construire(module.Map ? module : module.default);
    }).catch(repli);
  }

  if (maisons.length) {
    vue.hidden = false;
    plan.setAttribute('data-etat', 'attente');
    var observateur = new IntersectionObserver(function (entrees) {
      if (!entrees.some(function (e) { return e.isIntersecting; })) return;
      observateur.disconnect();
      charger();
    }, { rootMargin: '400px 0px' });
    observateur.observe(plan);
  }
})();
