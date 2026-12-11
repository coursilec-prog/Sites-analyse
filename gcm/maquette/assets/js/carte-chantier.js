/* Groupe GCM, carte de l'estimateur de chantier (estimer.html)

   Photo aérienne de l'IGN ou plan clair OpenFreeMap, calque du cadastre, recherche d'adresse (géocodage IGN),
   identification de la parcelle (API Carto cadastre) et du bâtiment (BD TOPO) sous le clic, tracé d'une surface
   ou d'une longueur, itinéraire en voiture depuis le siège de Bouxwiller

   window.GCMCarte.creer(bloc, rappels) renvoie l'objet que estimateur.js relie au calcul. Le module garde le lieu
   courant et les tracés, il n'interroge que les services publics de l'IGN et les tuiles de fond. Sans WebGL,
   hors ligne ou si un service ne répond pas, la recherche et la saisie à la main restent possibles
*/
(function () {
  'use strict';

  var script = document.currentScript || document.querySelector('script[src*="carte-chantier.js"]');
  var base = script && script.src ? script.src : location.href;
  function chemin(r) { return new URL(r, base).href; }

  var SIEGE = [7.496753, 48.832214];
  var VUE_DEPART = { center: [7.64, 48.79], zoom: 9.2 };
  var WMTS = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
  var IGN = {
    completion: 'https://data.geopf.fr/geocodage/completion',
    recherche: 'https://data.geopf.fr/geocodage/search',
    inverse: 'https://data.geopf.fr/geocodage/reverse',
    itineraire: 'https://data.geopf.fr/navigation/itineraire',
    wfs: 'https://data.geopf.fr/wfs/ows',
    parcelle: 'https://apicarto.ign.fr/api/cadastre/parcelle'
  };
  var PLAN = 'https://tiles.openfreemap.org/styles/positron';
  var ATTRIBUTION = [
    '<a href="https://www.ign.fr/" target="_blank" rel="noopener">© IGN</a>',
    '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a>',
    '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>',
    '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'
  ].join(' ');
  var LOCALE = {
    'AttributionControl.ToggleAttribution': 'Sources de la carte',
    'AttributionControl.MapFeedback': 'Signaler une erreur sur la carte',
    'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl et molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MacHelpText': '⌘ et molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MobileHelpText': 'Deux doigts pour déplacer la carte',
    'NavigationControl.ResetBearing': 'Remettre le nord en haut',
    'NavigationControl.ZoomIn': 'Zoomer',
    'NavigationControl.ZoomOut': 'Dézoomer',
    'ScaleControl.Meters': 'm',
    'ScaleControl.Kilometers': 'km',
    'Map.Title': 'Carte du chantier',
    'Marker.Title': 'Repère',
    'Popup.Close': 'Fermer'
  };
  var TEINTES = {
    photo: { trajetBord: 'rgba(20, 24, 27, .55)', trajet: '#8fd3b0', parcelle: '#ffffff', parcelleFond: 'rgba(255, 255, 255, .1)', batiment: '#8fd3b0', batimentFond: 'rgba(23, 116, 77, .45)', dessin: '#ffffff', dessinFond: 'rgba(255, 255, 255, .2)', dessinBord: 'rgba(20, 24, 27, .45)' },
    plan: { trajetBord: '#ffffff', trajet: '#17744d', parcelle: '#373c42', parcelleFond: 'rgba(55, 60, 66, .05)', batiment: '#115c3c', batimentFond: 'rgba(23, 116, 77, .3)', dessin: '#115c3c', dessinFond: 'rgba(23, 116, 77, .14)', dessinBord: 'rgba(255, 255, 255, .9)' }
  };

  var doc = document;
  var capture = doc.documentElement.classList.contains('capture');
  var NBSP = ' ';

  function G() { return window.GCM || {}; }
  function calme() { return capture || !!G().reduit; }
  function nombre(n, d) {
    if (G().nombre) return G().nombre(n, d);
    var s = Number(n).toFixed(d || 0).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    return d ? s[0] + ',' + s[1] : s[0];
  }
  function icone(nom, classe) {
    return '<svg class="icone' + (classe ? ' ' + classe : '') + '" aria-hidden="true"><use href="#i-' + nom + '"/></svg>';
  }
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  /* Les noms renvoyés par les services s'affichent sans tiret ni point, avec l'apostrophe typographique */
  function propre(t) {
    return String(t == null ? '' : t)
      .replace(/[-‐-―−]/g, ' ')
      .replace(/[.…•·]/g, ' ')
      .replace(/'/g, '’')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function duree(min) {
    min = Math.round(min);
    if (min < 60) return min + NBSP + 'min';
    var h = Math.floor(min / 60), m = min % 60;
    return h + NBSP + 'h' + (m ? NBSP + (m < 10 ? '0' + m : m) : '');
  }
  function kilometres(v) {
    if (v >= 100) return nombre(Math.round(v));
    var r = Math.round(v * 10) / 10;
    return nombre(r, r % 1 ? 1 : 0);
  }
  function numeroParcelle(n) { var v = parseInt(n, 10); return isNaN(v) ? String(n || '') : String(v); }

  /* Lecture d'un service avec délai de garde */
  function lire(url, delai) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var minuterie = setTimeout(function () { if (ctrl) ctrl.abort(); }, delai || 12000);
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) { clearTimeout(minuterie); return d; }, function (e) { clearTimeout(minuterie); throw e; });
  }

  /* Mesures sur l'ellipsoïde approché par la sphère de rayon équatorial, comme turf */

  var R = 6378137;
  function rad(d) { return d * Math.PI / 180; }
  function distance(a, b) {
    var dl = rad(b[1] - a[1]), dg = rad(b[0] - a[0]);
    var h = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dg / 2) * Math.sin(dg / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function longueur(c) {
    var l = 0;
    for (var i = 1; i < c.length; i++) l += distance(c[i - 1], c[i]);
    return l;
  }
  function aireAnneau(c) {
    var n = c.length, s = 0;
    if (n < 3) return 0;
    for (var i = 0; i < n; i++) {
      var a = c[i], b = c[(i + 1) % n];
      s += rad(b[0] - a[0]) * (2 + Math.sin(rad(a[1])) + Math.sin(rad(b[1])));
    }
    return Math.abs(s * R * R / 2);
  }
  function airePolygone(p) {
    var a = aireAnneau(p[0]);
    for (var i = 1; i < p.length; i++) a -= aireAnneau(p[i]);
    return Math.max(0, a);
  }
  function aire(g) {
    if (!g) return 0;
    if (g.type === 'Polygon') return airePolygone(g.coordinates);
    if (g.type === 'MultiPolygon') return g.coordinates.reduce(function (s, p) { return s + airePolygone(p); }, 0);
    return 0;
  }
  function dansAnneau(pt, c) {
    var x = pt[0], y = pt[1], dedans = false;
    for (var i = 0, j = c.length - 1; i < c.length; j = i++) {
      var xi = c[i][0], yi = c[i][1], xj = c[j][0], yj = c[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) dedans = !dedans;
    }
    return dedans;
  }
  function dansPolygone(pt, p) {
    if (!dansAnneau(pt, p[0])) return false;
    for (var i = 1; i < p.length; i++) if (dansAnneau(pt, p[i])) return false;
    return true;
  }
  function contient(g, pt) {
    if (!g) return false;
    if (g.type === 'Polygon') return dansPolygone(pt, g.coordinates);
    if (g.type === 'MultiPolygon') return g.coordinates.some(function (p) { return dansPolygone(pt, p); });
    return false;
  }
  function plat(g) {
    function f(c) { return typeof c[0] === 'number' ? [Math.round(c[0] * 1e7) / 1e7, Math.round(c[1] * 1e7) / 1e7] : c.map(f); }
    return g && g.coordinates ? { type: g.type, coordinates: f(g.coordinates) } : null;
  }
  function ferme(c) {
    if (!c.length) return c;
    var a = c[0], b = c[c.length - 1];
    return a[0] === b[0] && a[1] === b[1] ? c : c.concat([a]);
  }
  function centreAnneau(anneau) {
    var x0 = anneau[0][0], y0 = anneau[0][1], A = 0, cx = 0, cy = 0;
    var c = ferme(anneau);
    for (var i = 0; i < c.length - 1; i++) {
      var xa = c[i][0] - x0, ya = c[i][1] - y0, xb = c[i + 1][0] - x0, yb = c[i + 1][1] - y0;
      var f = xa * yb - xb * ya;
      A += f; cx += (xa + xb) * f; cy += (ya + yb) * f;
    }
    if (!A) return anneau[0];
    return [x0 + cx / (3 * A), y0 + cy / (3 * A)];
  }
  function centre(g) {
    if (!g) return null;
    var anneau = null, meilleur = -1;
    if (g.type === 'Polygon') anneau = g.coordinates[0];
    else if (g.type === 'MultiPolygon') {
      g.coordinates.forEach(function (p) { var a = aireAnneau(p[0]); if (a > meilleur) { meilleur = a; anneau = p[0]; } });
    }
    return anneau ? centreAnneau(anneau) : null;
  }
  function milieu(c) {
    var total = longueur(c), fait = 0;
    for (var i = 1; i < c.length; i++) {
      var d = distance(c[i - 1], c[i]);
      if (fait + d >= total / 2 && d > 0) {
        var t = (total / 2 - fait) / d;
        return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t];
      }
      fait += d;
    }
    return c[0];
  }
  function cadre(listes) {
    var b = null;
    function ajoute(c) {
      if (typeof c[0] === 'number') {
        if (!b) b = [[c[0], c[1]], [c[0], c[1]]];
        b[0][0] = Math.min(b[0][0], c[0]); b[0][1] = Math.min(b[0][1], c[1]);
        b[1][0] = Math.max(b[1][0], c[0]); b[1][1] = Math.max(b[1][1], c[1]);
      } else c.forEach(ajoute);
    }
    listes.forEach(function (l) { if (l) ajoute(l); });
    return b;
  }

  /* Décodage des matériaux de la BD TOPO (nomenclature des fichiers fonciers, un chiffre par matériau) */

  var MURS = { 1: 'Pierre', 2: 'Meulière', 3: 'Béton', 4: 'Briques', 5: 'Aggloméré', 6: 'Bois', 9: 'Autres' };
  var TOITURES = { 1: 'Tuiles', 2: 'Ardoises', 3: 'Zinc ou aluminium', 4: 'Béton', 9: 'Autres' };
  function materiaux(code, table) {
    var vus = [];
    String(code || '').split('').forEach(function (c) {
      var nom = table[c];
      if (nom && vus.indexOf(nom) < 0) vus.push(nom);
    });
    if (!vus.length) return '';
    return vus.length === 1 ? vus[0] : vus.slice(0, -1).join(', ') + ' et ' + vus[vus.length - 1].toLowerCase();
  }

  /* Services de l'IGN, utilisables sans la carte */

  var services = {
    completer: function (texte) {
      var t = texte.trim();
      var avecNumero = /\d/.test(t);
      var urlC = IGN.completion + '?text=' + encodeURIComponent(t) + '&type=StreetAddress,PositionOfInterest&maximumResponses=6&lonlat=' + SIEGE.join(',');
      var urlR = IGN.recherche + '?q=' + encodeURIComponent(t) + '&limit=5&index=address&lat=' + SIEGE[1] + '&lon=' + SIEGE[0];
      var erreurs = 0;
      var c = lire(urlC, 7000).then(function (d) {
        return (d.results || []).filter(function (r) { return r.x && r.y; }).map(function (r) {
          var commune = r.kind === 'municipality' || r.kind === 'administratif';
          var titre = commune ? (r.city || String(r.fulltext).split(',')[0]) : (r.street || String(r.fulltext).split(',')[0]);
          return {
            titre: propre(titre),
            sous: propre([r.zipcode, commune ? '' : r.city].filter(Boolean).join(' ')),
            commune: propre(r.city || ''),
            coord: [r.x, r.y],
            type: commune ? 'commune' : r.kind === 'street' ? 'voie' : 'lieu'
          };
        });
      }, function () { erreurs++; return []; });
      var s = avecNumero ? lire(urlR, 7000).then(function (d) {
        return (d.features || []).map(function (f) {
          var p = f.properties || {};
          var type = p.type === 'housenumber' ? 'adresse' : p.type === 'municipality' ? 'commune' : 'voie';
          return {
            titre: propre(p.name || p.label),
            sous: propre([p.postcode, p.city].filter(Boolean).join(' ')),
            commune: propre(p.city || ''),
            coord: f.geometry.coordinates,
            type: type
          };
        });
      }, function () { erreurs++; return []; }) : Promise.resolve([]);
      return Promise.all([c, s]).then(function (r) {
        if (erreurs === (avecNumero ? 2 : 1)) throw new Error('recherche');
        var tout = avecNumero ? r[1].concat(r[0]) : r[0];
        var vus = {};
        return tout.filter(function (p) {
          var cle = (p.titre + ' ' + p.sous).toLowerCase();
          if (!p.titre || vus[cle]) return false;
          vus[cle] = true;
          return true;
        }).slice(0, 6);
      });
    },
    chercher: function (texte) {
      return lire(IGN.recherche + '?q=' + encodeURIComponent(texte) + '&limit=1&lat=' + SIEGE[1] + '&lon=' + SIEGE[0], 8000).then(function (d) {
        var f = d.features && d.features[0];
        if (!f) return null;
        var p = f.properties || {};
        return {
          titre: propre(p.name || p.label), sous: propre([p.postcode, p.city].filter(Boolean).join(' ')),
          commune: propre(p.city || ''), coord: f.geometry.coordinates,
          type: p.type === 'housenumber' ? 'adresse' : p.type === 'municipality' ? 'commune' : 'voie'
        };
      });
    },
    inverse: function (point) {
      return lire(IGN.inverse + '?lon=' + point[0].toFixed(6) + '&lat=' + point[1].toFixed(6) + '&limit=1&index=address', 8000).then(function (d) {
        var f = d.features && d.features[0];
        if (!f) return null;
        var p = f.properties || {};
        var proche = distance(point, f.geometry.coordinates) < 250;
        return {
          libelle: propre(proche ? (p.name || p.label) : (p.street ? 'Près de ' + p.street : p.city || '')),
          commune: propre([p.postcode, p.city].filter(Boolean).join(' ')),
          ville: propre(p.city || '')
        };
      });
    },
    parcelle: function (point) {
      var geom = JSON.stringify({ type: 'Point', coordinates: [+point[0].toFixed(7), +point[1].toFixed(7)] });
      return lire(IGN.parcelle + '?geom=' + encodeURIComponent(geom), 15000).then(function (d) {
        var f = d && d.features && d.features[0];
        if (!f) return null;
        var p = f.properties || {};
        return {
          idu: p.idu || '', section: p.section || '', numero: p.numero || '', contenance: p.contenance || null,
          commune: propre(p.nom_com || ''), insee: p.code_insee || '', geometrie: plat(f.geometry)
        };
      });
    },
    batiment: function (point) {
      var d = 0.00008;
      var boite = [point[1] - d, point[0] - d, point[1] + d, point[0] + d].map(function (v) { return v.toFixed(7); }).join(',');
      var url = IGN.wfs + '?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:batiment&OUTPUTFORMAT=application/json&COUNT=20&BBOX=' + boite + ',urn:ogc:def:crs:EPSG::4326';
      return lire(url, 15000).then(function (r) {
        var dedans = (r.features || []).map(function (f) { return { f: f, g: plat(f.geometry) }; }).filter(function (o) { return contient(o.g, point); });
        if (!dedans.length) return null;
        dedans.sort(function (a, b) { return aire(a.g) - aire(b.g); });
        return batiment(dedans[0].f.properties || {}, dedans[0].g);
      });
    },
    trajet: function (point) {
      var url = IGN.itineraire + '?resource=bdtopo-osrm&profile=car&optimization=fastest&distanceUnit=kilometer&timeUnit=minute&getSteps=false&geometryFormat=geojson' +
        '&start=' + SIEGE.join(',') + '&end=' + point[0].toFixed(6) + ',' + point[1].toFixed(6);
      return lire(url, 12000).then(function (d) {
        if (!d || !d.geometry) throw new Error('trajet');
        return { km: Math.round(d.distance * 10) / 10, min: Math.round(d.duration), geometrie: d.geometry };
      });
    }
  };

  function batiment(p, g) {
    var annee = null;
    if (p.date_d_apparition) {
      var a = parseInt(String(p.date_d_apparition).slice(0, 4), 10);
      if (a > 1000) annee = a;
    }
    var etages = p.nombre_d_etages > 0 ? p.nombre_d_etages : null;
    var hauteur = p.hauteur > 0 ? Math.round(p.hauteur * 10) / 10 : null;
    return {
      id: p.cleabs || '', usage: propre(p.usage_1 || ''), usage2: propre(p.usage_2 || ''), nature: propre(p.nature || ''),
      annee: annee, etages: etages, hauteur: hauteur,
      murs: p.materiaux_des_murs || '', toiture: p.materiaux_de_la_toiture || '',
      emprise: Math.round(aire(g)), geometrie: g
    };
  }

  /* Zone de secours quand l'itinéraire ne répond pas : isochrones du site et distance à vol d'oiseau majorée */
  var isochrones = null;
  function trajetEstime(point) {
    var charge = isochrones ? Promise.resolve(isochrones) : lire(chemin('../data/isochrones.json'), 6000).then(function (d) { isochrones = d; return d; });
    return charge.catch(function () { return null; }).then(function (iso) {
      var km = Math.round(distance(SIEGE, point) / 1000 * 1.3 * 10) / 10;
      var min = Math.round(km);
      if (iso && iso.features) {
        var bandes = iso.features.map(function (f) { return { m: f.properties.minutes, g: f.geometry }; }).sort(function (a, b) { return a.m - b.m; });
        var dans = null;
        for (var i = 0; i < bandes.length; i++) if (contient(bandes[i].g, point)) { dans = bandes[i].m; break; }
        var bas = dans ? (dans === 30 ? 1 : dans - 29) : 91;
        min = Math.max(bas, Math.min(dans || 600, min));
      }
      return { km: km, min: min, estime: true };
    });
  }

  function vide() {
    return { point: null, libelle: '', commune: '', ville: '', precision: '', parcelle: null, batiment: null, trajet: null, etat: {} };
  }

  /* La carte */

  function creer(bloc, rappels) {
    rappels = rappels || {};
    function el(s) { return bloc.querySelector(s); }
    var fond = el('[data-carte-fond]');
    var formulaire = el('[data-carte-recherche]');
    var saisie = el('[data-carte-saisie]');
    var liste = el('[data-carte-propositions]');
    var boutonPosition = el('[data-carte-position]');
    var outils = el('[data-carte-outils]');
    var barreDessin = el('[data-carte-dessin]');
    var consigne = el('[data-carte-consigne]');
    var fonds = el('[data-carte-fonds]');
    var agrandir = el('[data-carte-agrandir]');
    var fiche = el('[data-carte-fiche]');
    var bandeau = el('[data-carte-message]');
    var secours = el('[data-carte-secours]');

    var carte = null, ml = null, pret = false, enAttente = [];
    var mode = 'identifier';
    var fondActif = 'photo', cadastre = false, planCharge = null;
    var lieu = vide();
    var jeton = 0;
    var dessins = { surface: null, longueur: null };
    var trace = null, curseur = null;
    var reperes = { siege: null, cible: null, etiquettes: {} };
    var geometries = { parcelle: null, batiment: null, trajet: null };
    var origineTrajet = null;
    var actions = { demolir: false, desamianter: false };
    var minuterieMessage = null, erreursTuiles = 0;

    function emettre(nom) {
      var args = Array.prototype.slice.call(arguments, 1);
      if (typeof rappels[nom] !== 'function') return;
      try { rappels[nom].apply(null, args); } catch (e) { if (window.console) console.error(e); }
    }

    /* Messages sobres au bas de la carte */
    function message(texte, genre, duree) {
      if (!bandeau) return;
      clearTimeout(minuterieMessage);
      if (!texte) { bandeau.classList.remove('est-visible'); return; }
      bandeau.innerHTML = (genre === 'attente' ? '<span class="estim-carte__roue" aria-hidden="true"></span>' : genre === 'erreur' ? icone('alerte') : icone('info')) + '<span>' + esc(texte) + '</span>';
      bandeau.setAttribute('data-genre', genre || 'info');
      bandeau.classList.add('est-visible');
      if (genre !== 'attente') minuterieMessage = setTimeout(function () { bandeau.classList.remove('est-visible'); }, duree || 4200);
    }

    /* Chargement de MapLibre */
    function webgl() {
      try {
        var c = doc.createElement('canvas');
        return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
      } catch (e) { return false; }
    }
    function feuille(href) {
      if (doc.querySelector('link[href="' + href + '"]')) return;
      var l = doc.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      doc.head.appendChild(l);
    }
    function sansCarte(texte) {
      bloc.classList.add('sans-carte');
      if (secours) secours.hidden = false;
      [outils, fonds, agrandir].forEach(function (e) { if (e) e.hidden = true; });
      if (texte) message(texte, 'info', 7000);
      enAttente = [];
    }
    function charger() {
      if (!webgl()) return sansCarte('');
      feuille(chemin('../vendor/maplibre/maplibre-gl.css'));
      var importer;
      try { importer = new Function('u', 'return import(u)'); } catch (e) { return sansCarte(''); }
      importer(chemin('../vendor/maplibre/maplibre-gl.mjs')).then(function (r) {
        ml = r && r.Map ? r : r.default;
        construire();
      }).catch(function () { sansCarte(''); });
    }

    function construire() {
      var style = {
        version: 8,
        glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
        sources: {
          ortho: { type: 'raster', tiles: [WMTS + '&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&FORMAT=image/jpeg'], tileSize: 256, maxzoom: 19 },
          cadastre: { type: 'raster', tiles: [WMTS + '&LAYER=CADASTRALPARCELS.PARCELLAIRE_EXPRESS&FORMAT=image/png'], tileSize: 256, maxzoom: 19 }
        },
        layers: [
          { id: 'fond', type: 'background', paint: { 'background-color': '#d9d7cf' } },
          { id: 'ortho', type: 'raster', source: 'ortho', paint: { 'raster-fade-duration': capture ? 0 : 200 } },
          { id: 'cadastre', type: 'raster', source: 'cadastre', minzoom: 14, layout: { visibility: 'none' }, paint: { 'raster-opacity': .85, 'raster-fade-duration': 0 } }
        ]
      };
      try {
        carte = new ml.Map({
          container: fond,
          style: style,
          center: VUE_DEPART.center,
          zoom: VUE_DEPART.zoom,
          minZoom: 5,
          maxZoom: 20,
          attributionControl: false,
          cooperativeGestures: true,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          locale: LOCALE,
          fadeDuration: capture ? 0 : 300
        });
      } catch (e) { return sansCarte(''); }
      carte.touchZoomRotate.disableRotation();
      if (carte.keyboard && carte.keyboard.disableRotation) carte.keyboard.disableRotation();
      carte.addControl(new ml.AttributionControl({ customAttribution: ATTRIBUTION }), 'bottom-right');
      carte.addControl(new ml.NavigationControl({ showCompass: false }), 'bottom-right');
      carte.addControl(new ml.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-right');

      carte.on('load', function () {
        ajouterCalques();
        var r = doc.createElement('div');
        r.className = 'repere-gcm';
        r.innerHTML = '<svg viewBox="0 0 253.65 100" aria-hidden="true"><use href="#logo-gcm"/></svg>';
        r.setAttribute('role', 'img');
        r.setAttribute('aria-label', 'Siège du Groupe GCM à Bouxwiller');
        reperes.siege = new ml.Marker({ element: r }).setLngLat(SIEGE).addTo(carte);
        pret = true;
        bloc.classList.add('est-chargee');
        [outils, fonds, agrandir].forEach(function (e) { if (e) e.hidden = false; });
        var file = enAttente;
        enAttente = [];
        file.forEach(function (f) { f(); });
        if (!lieu.point && !dessins.surface && !dessins.longueur && !capture) message('Cherchez une adresse ou cliquez sur un bâtiment pour l’identifier', 'info', 6000);
      });
      carte.on('error', function (e) {
        if (e && e.sourceId === 'ortho' && ++erreursTuiles === 6) message('Les images de l’IGN répondent mal, la saisie à la main reste possible', 'erreur', 7000);
      });
      carte.on('click', surClic);
      carte.on('dblclick', function (e) {
        if (!trace) return;
        e.preventDefault();
        retirerDoublon();
        terminer();
      });
      carte.on('mousemove', function (e) {
        if (!trace || !trace.coords.length) return;
        curseur = [e.lngLat.lng, e.lngLat.lat];
        majTrace();
      });
      carte.getCanvasContainer().addEventListener('mouseleave', function () { if (trace) { curseur = null; majTrace(); } });
    }

    function quand(f) { if (pret) f(); else if (!bloc.classList.contains('sans-carte')) enAttente.push(f); }

    function vider() { return { type: 'FeatureCollection', features: [] }; }
    function ajouterCalques() {
      ['trajet', 'parcelle', 'batiment', 'dessin', 'sommets'].forEach(function (s) { carte.addSource(s, { type: 'geojson', data: vider() }); });
      var t = TEINTES.photo;
      carte.addLayer({ id: 'trajet-bord', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': t.trajetBord, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 5, 16, 9] } });
      carte.addLayer({ id: 'trajet-ligne', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': t.trajet, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 16, 4.5] } });
      carte.addLayer({ id: 'parcelle-fond', type: 'fill', source: 'parcelle', paint: { 'fill-color': t.parcelleFond } });
      carte.addLayer({ id: 'parcelle-trait', type: 'line', source: 'parcelle', layout: { 'line-join': 'round' }, paint: { 'line-color': t.parcelle, 'line-width': 2, 'line-dasharray': [2, 1.5] } });
      carte.addLayer({ id: 'batiment-fond', type: 'fill', source: 'batiment', paint: { 'fill-color': t.batimentFond } });
      carte.addLayer({ id: 'batiment-trait', type: 'line', source: 'batiment', layout: { 'line-join': 'round' }, paint: { 'line-color': t.batiment, 'line-width': 2.5 } });
      carte.addLayer({ id: 'dessin-fond', type: 'fill', source: 'dessin', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': t.dessinFond } });
      carte.addLayer({ id: 'dessin-bord', type: 'line', source: 'dessin', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': t.dessinBord, 'line-width': 5 } });
      carte.addLayer({ id: 'dessin-trait', type: 'line', source: 'dessin', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': t.dessin, 'line-width': 2.5, 'line-dasharray': ['case', ['==', ['get', 'etat'], 'encours'], ['literal', [2, 1.2]], ['literal', [1, 0]]] } });
      carte.addLayer({ id: 'sommets', type: 'circle', source: 'sommets', paint: { 'circle-radius': ['case', ['get', 'premier'], 6, 4.5], 'circle-color': '#ffffff', 'circle-stroke-color': '#17744d', 'circle-stroke-width': 2 } });
    }

    function teinter() {
      if (!pret) return;
      var t = TEINTES[fondActif];
      var p = function (id, prop, val) { try { if (carte.getLayer(id)) carte.setPaintProperty(id, prop, val); } catch (e) {} };
      p('trajet-bord', 'line-color', t.trajetBord);
      p('trajet-ligne', 'line-color', t.trajet);
      p('parcelle-fond', 'fill-color', t.parcelleFond);
      p('parcelle-trait', 'line-color', t.parcelle);
      p('batiment-fond', 'fill-color', t.batimentFond);
      p('batiment-trait', 'line-color', t.batiment);
      p('dessin-fond', 'fill-color', t.dessinFond);
      p('dessin-trait', 'line-color', t.dessin);
      p('dessin-bord', 'line-color', t.dessinBord);
      p('fond', 'background-color', fondActif === 'plan' ? '#f2f2ee' : '#d9d7cf');
      bloc.setAttribute('data-fond', fondActif);
    }

    /* Plan clair OpenFreeMap, chargé à la première demande et glissé sous la photo */
    function remplacer(expr, cherche, par, fois, prefixe) {
      for (var i = 0; i < fois; i++) {
        var v = prefixe + 'v' + i, k = prefixe + 'k' + i;
        expr = ['let', v, expr, ['let', k, ['index-of', cherche, ['var', v]],
          ['case', ['>=', ['var', k], 0],
            ['concat', ['slice', ['var', v], 0, ['var', k]], par, ['slice', ['var', v], ['+', ['var', k], 1]]],
            ['var', v]]]];
      }
      return expr;
    }
    function chargerPlan() {
      if (planCharge) return planCharge;
      var nom = remplacer(remplacer(['to-string', ['coalesce', ['get', 'name:fr'], ['get', 'name:latin'], ['get', 'name'], '']], '-', ' ', 4, 't'), '\'', '’', 2, 'a');
      planCharge = lire(PLAN, 10000).then(function (style) {
        var source = style.sources && style.sources.openmaptiles;
        if (!source || !carte.getStyle()) throw new Error('plan');
        carte.addSource('openmaptiles', { type: 'vector', url: source.url });
        style.layers.forEach(function (l) {
          if (l.type === 'background' || l.source !== 'openmaptiles') return;
          if (/shield|airport/.test(l.id)) return;
          var c = JSON.parse(JSON.stringify(l));
          c.id = 'plan-' + l.id;
          c.layout = c.layout || {};
          c.layout.visibility = 'none';
          if (c.type === 'symbol') {
            delete c.layout['icon-image'];
            if (c.layout['text-field']) c.layout['text-field'] = nom;
            c.paint = c.paint || {};
            c.paint['text-color'] = '#6b7177';
          }
          try { carte.addLayer(c, 'ortho'); } catch (e) {}
        });
        var p = function (id, prop, val) { try { if (carte.getLayer(id)) carte.setPaintProperty(id, prop, val); } catch (e) {} };
        p('plan-water', 'fill-color', '#d4e0e4');
        p('plan-park', 'fill-color', '#e3eadf');
        p('plan-landcover_wood', 'fill-color', '#e6ebe1');
        p('plan-landuse_residential', 'fill-color', '#ebebe6');
        p('plan-building', 'fill-color', '#e1e0da');
        p('plan-boundary_2', 'line-color', '#9aa0a5');
      });
      planCharge.catch(function () { planCharge = null; });
      return planCharge;
    }
    function visibilitePlan(visible) {
      carte.getStyle().layers.forEach(function (l) {
        if (l.id.indexOf('plan-') === 0) carte.setLayoutProperty(l.id, 'visibility', visible ? 'visible' : 'none');
      });
      carte.setLayoutProperty('ortho', 'visibility', visible ? 'none' : 'visible');
    }
    function choisirFond(f) {
      if (!pret || f === fondActif) return;
      var boutons = fonds.querySelectorAll('[data-fond]');
      var appliquer = function () {
        fondActif = f;
        visibilitePlan(f === 'plan');
        boutons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-fond') === f)); });
        teinter();
      };
      if (f === 'photo') return appliquer();
      message('Chargement du plan', 'attente');
      chargerPlan().then(function () { message(''); appliquer(); }, function () {
        message('Plan indisponible pour le moment, la photo aérienne reste affichée', 'erreur', 5000);
      });
    }
    function basculerCadastre() {
      if (!pret) return;
      cadastre = !cadastre;
      carte.setLayoutProperty('cadastre', 'visibility', cadastre ? 'visible' : 'none');
      var b = fonds.querySelector('[data-calque="cadastre"]');
      if (b) b.setAttribute('aria-pressed', String(cadastre));
      if (cadastre && carte.getZoom() < 14) message('Zoomez sur le chantier pour lire le cadastre', 'info');
    }

    /* Repères et étiquettes de mesure */
    function poserCible(point) {
      quand(function () {
        if (!point) { if (reperes.cible) { reperes.cible.remove(); reperes.cible = null; } return; }
        if (!reperes.cible) {
          var e = doc.createElement('div');
          e.className = 'repere-cible';
          e.setAttribute('aria-hidden', 'true');
          reperes.cible = new ml.Marker({ element: e }).setLngLat(point).addTo(carte);
        } else reperes.cible.setLngLat(point);
      });
    }
    function etiquette(cle, point, titre, valeur) {
      quand(function () {
        var e = reperes.etiquettes[cle];
        if (!point) { if (e) { e.marqueur.remove(); delete reperes.etiquettes[cle]; } return; }
        var html = (titre ? '<small>' + esc(titre) + '</small>' : '') + '<span>' + esc(valeur) + '</span>';
        if (!e) {
          var div = doc.createElement('div');
          div.className = 'estim-mesure estim-mesure--' + cle;
          div.setAttribute('aria-hidden', 'true');
          e = reperes.etiquettes[cle] = { marqueur: new ml.Marker({ element: div, anchor: 'center' }).setLngLat(point).addTo(carte), el: div };
        }
        e.marqueur.setLngLat(point);
        e.el.innerHTML = html;
        e.titre = titre;
        e.valeur = valeur;
        e.point = point;
      });
    }
    function donnees(source, data) { quand(function () { var s = carte.getSource(source); if (s) s.setData(data || vider()); }); }
    function entite(g, props) { return g ? { type: 'Feature', properties: props || {}, geometry: g } : null; }

    function dessinerParcelle(g) {
      geometries.parcelle = g || null;
      donnees('parcelle', g ? entite(g) : null);
    }
    function dessinerBatiment(b) {
      var g = b && b.geometrie;
      geometries.batiment = g || null;
      donnees('batiment', g ? entite(g) : null);
      etiquette('batiment', g ? centre(g) : null, 'Emprise', b && b.emprise ? nombre(b.emprise) + NBSP + 'm²' : '');
    }
    function dessinerTrajet(g) {
      geometries.trajet = g || null;
      donnees('trajet', g ? entite(g) : null);
    }

    /* Tracé d'une surface ou d'une longueur */
    function majTrace() {
      var f = [];
      ['surface', 'longueur'].forEach(function (type) {
        var d = dessins[type];
        if (!d || (trace && trace.type === type)) return;
        f.push(entite(type === 'surface' ? { type: 'Polygon', coordinates: [ferme(d.coords)] } : { type: 'LineString', coordinates: d.coords }, { etat: 'fini' }));
      });
      var pts = [];
      if (trace && trace.coords.length) {
        var c = trace.coords.slice();
        if (curseur) c.push(curseur);
        if (trace.type === 'surface' && c.length >= 3) f.push(entite({ type: 'Polygon', coordinates: [ferme(c)] }, { etat: 'encours' }));
        else if (c.length >= 2) f.push(entite({ type: 'LineString', coordinates: c }, { etat: 'encours' }));
        pts = trace.coords.map(function (p, i) { return entite({ type: 'Point', coordinates: p }, { premier: i === 0 && trace.type === 'surface' }); });
        var v = trace.type === 'surface' ? (c.length >= 3 ? nombre(aireAnneau(ferme(c))) + NBSP + 'm²' : '') : (c.length >= 2 ? nombre(longueur(c)) + NBSP + 'm' : '');
        etiquette('encours', v ? (trace.type === 'surface' && c.length >= 3 ? centreAnneau(c) : c[c.length - 1]) : null, trace.type === 'surface' ? 'Surface' : 'Longueur', v);
      } else etiquette('encours', null);
      donnees('dessin', { type: 'FeatureCollection', features: f });
      donnees('sommets', { type: 'FeatureCollection', features: pts });
      var s = dessins.surface, l = dessins.longueur;
      etiquette('surface', s && !(trace && trace.type === 'surface') ? centreAnneau(s.coords) : null, 'Surface', s ? nombre(s.valeur) + NBSP + 'm²' : '');
      etiquette('longueur', l && !(trace && trace.type === 'longueur') ? milieu(l.coords) : null, 'Longueur', l ? nombre(l.valeur) + NBSP + 'm' : '');
      majBarreDessin();
    }
    function majBarreDessin() {
      if (!barreDessin) return;
      barreDessin.hidden = !trace;
      if (!trace) return;
      var n = trace.coords.length;
      var texte;
      if (trace.type === 'surface') texte = n < 3 ? 'Cliquez sur la carte pour poser les sommets de la surface' : 'Cliquez sur le premier sommet ou double cliquez pour fermer la surface';
      else texte = n < 2 ? 'Cliquez sur la carte pour poser les points du tracé' : 'Double cliquez ou appuyez sur Terminer pour finir le tracé';
      if (consigne) consigne.textContent = texte;
      var annuler = barreDessin.querySelector('[data-dessin="annuler"]');
      var finir = barreDessin.querySelector('[data-dessin="terminer"]');
      if (annuler) annuler.disabled = !n;
      if (finir) finir.disabled = trace.type === 'surface' ? n < 3 : n < 2;
    }
    function choisirMode(m) {
      if (m !== 'identifier' && !pret) return;
      if (trace && trace.type !== m) { trace = null; curseur = null; }
      mode = m;
      if (outils) outils.querySelectorAll('[data-outil]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-outil') === m)); });
      if (m === 'surface' || m === 'longueur') {
        if (!trace) trace = { type: m, coords: [] };
        if (pret) { carte.doubleClickZoom.disable(); carte.getCanvas().style.cursor = 'crosshair'; }
        bloc.classList.add('est-en-dessin');
      } else {
        trace = null;
        curseur = null;
        if (pret) { carte.doubleClickZoom.enable(); carte.getCanvas().style.cursor = ''; }
        bloc.classList.remove('est-en-dessin');
      }
      majTrace();
    }
    function pixel(p) { return carte.project({ lng: p[0], lat: p[1] }); }
    function ajouterSommet(p) {
      var c = trace.coords;
      if (trace.type === 'surface' && c.length >= 3) {
        var a = pixel(c[0]), b = pixel(p);
        if (Math.abs(a.x - b.x) < 12 && Math.abs(a.y - b.y) < 12) return terminer();
      }
      if (c.length) {
        var d = pixel(c[c.length - 1]), e = pixel(p);
        if (Math.abs(d.x - e.x) < 3 && Math.abs(d.y - e.y) < 3) return;
      }
      c.push([Math.round(p[0] * 1e7) / 1e7, Math.round(p[1] * 1e7) / 1e7]);
      majTrace();
    }
    function retirerDoublon() {
      var c = trace && trace.coords;
      if (!c || c.length < 2) return;
      var a = pixel(c[c.length - 2]), b = pixel(c[c.length - 1]);
      if (Math.abs(a.x - b.x) < 8 && Math.abs(a.y - b.y) < 8) c.pop();
    }
    function annulerPoint() {
      if (!trace || !trace.coords.length) return;
      trace.coords.pop();
      majTrace();
    }
    function terminer() {
      if (!trace) return;
      var t = trace;
      var assez = t.type === 'surface' ? t.coords.length >= 3 : t.coords.length >= 2;
      if (!assez) {
        message(t.type === 'surface' ? 'Posez au moins trois sommets pour fermer une surface' : 'Posez au moins deux points pour mesurer une longueur', 'info');
        return;
      }
      var valeur = t.type === 'surface' ? aireAnneau(ferme(t.coords)) : longueur(t.coords);
      dessins[t.type] = { coords: t.coords.slice(), valeur: Math.round(valeur) };
      trace = null;
      curseur = null;
      choisirMode('identifier');
      emettre('onDessin', copieDessins(), t.type);
      message(t.type === 'surface' ? 'Surface de ' + nombre(Math.round(valeur)) + NBSP + 'm² reportée dans les travaux' : 'Longueur de ' + nombre(Math.round(valeur)) + NBSP + 'm reportée dans les réseaux', 'info');
    }
    function effacerDessin(type) {
      if (trace && trace.type === type && trace.coords.length) { trace.coords = []; curseur = null; majTrace(); return; }
      if (!dessins[type]) return;
      dessins[type] = null;
      majTrace();
      emettre('onDessin', copieDessins(), type);
    }
    function copieDessins() {
      return {
        surface: dessins.surface ? { coords: dessins.surface.coords.slice(), valeur: dessins.surface.valeur } : null,
        longueur: dessins.longueur ? { coords: dessins.longueur.coords.slice(), valeur: dessins.longueur.valeur } : null
      };
    }

    /* Identification sous le clic */
    function surClic(e) {
      var p = [e.lngLat.lng, e.lngLat.lat];
      if (trace) return ajouterSommet(p);
      identifier(p, { origine: 'clic' });
    }
    function identifier(point, o) {
      o = o || {};
      var n = ++jeton;
      var garder = lieu.trajet && origineTrajet && distance(origineTrajet, point) < 250;
      lieu = {
        point: point, libelle: o.libelle || '', commune: o.commune || '', ville: o.ville || '', precision: o.origine || 'clic',
        parcelle: null, batiment: null, trajet: garder ? lieu.trajet : null,
        etat: { parcelle: 'attente', batiment: 'attente', adresse: o.libelle ? 'ok' : 'attente', trajet: garder ? 'ok' : 'attente' }
      };
      poserCible(point);
      dessinerParcelle(null);
      dessinerBatiment(null);
      majFiche();
      emettre('onLieu', lieu, 'nouveau');
      message('Lecture du cadastre et de la BD TOPO', 'attente');

      var pParcelle = services.parcelle(point).then(function (p) {
        if (n !== jeton) return;
        lieu.parcelle = p;
        lieu.etat.parcelle = p ? 'ok' : 'aucun';
        dessinerParcelle(p && p.geometrie);
        majFiche();
        emettre('onLieu', lieu, 'parcelle');
      }, function () {
        if (n !== jeton) return;
        lieu.etat.parcelle = 'erreur';
        majFiche();
        emettre('onLieu', lieu, 'parcelle');
      });
      var pBatiment = services.batiment(point).then(function (b) {
        if (n !== jeton) return;
        lieu.batiment = b;
        lieu.etat.batiment = b ? 'ok' : 'aucun';
        dessinerBatiment(b);
        majFiche();
        emettre('onLieu', lieu, 'batiment');
      }, function () {
        if (n !== jeton) return;
        lieu.etat.batiment = 'erreur';
        majFiche();
        emettre('onLieu', lieu, 'batiment');
      });
      if (!o.libelle) {
        services.inverse(point).then(function (a) {
          if (n !== jeton) return;
          if (a) { lieu.libelle = a.libelle; lieu.commune = a.commune; lieu.ville = a.ville; }
          lieu.etat.adresse = a ? 'ok' : 'aucun';
          emettre('onLieu', lieu, 'adresse');
        }, function () {
          if (n !== jeton) return;
          lieu.etat.adresse = 'erreur';
          emettre('onLieu', lieu, 'adresse');
        });
      }
      if (!garder) calculerTrajet(point, n);
      Promise.all([pParcelle, pBatiment]).then(function () {
        if (n !== jeton) return;
        var e = lieu.etat;
        if (e.parcelle === 'erreur' && e.batiment === 'erreur') message('Les services de l’IGN ne répondent pas, saisissez les quantités à la main', 'erreur', 7000);
        else if (e.batiment === 'erreur') message('La BD TOPO ne répond pas pour le moment, la parcelle est lue', 'erreur', 6000);
        else if (lieu.batiment) message('Bâtiment identifié, quantités préremplies', 'info', 3200);
        else if (lieu.parcelle) message('Aucun bâtiment sous ce point, la parcelle est retenue', 'info', 4200);
        else message('Aucune parcelle cadastrée sous ce point', 'info', 4200);
      });
    }
    function calculerTrajet(point, n) {
      lieu.etat.trajet = 'attente';
      services.trajet(point).then(function (t) {
        if (n !== jeton) return;
        lieu.trajet = { km: t.km, min: t.min, estime: false };
        lieu.etat.trajet = 'ok';
        origineTrajet = point;
        dessinerTrajet(t.geometrie);
        emettre('onLieu', lieu, 'trajet');
      }, function () {
        if (n !== jeton) return;
        dessinerTrajet(null);
        trajetEstime(point).then(function (t) {
          if (n !== jeton) return;
          lieu.trajet = t;
          lieu.etat.trajet = 'estime';
          origineTrajet = point;
          emettre('onLieu', lieu, 'trajet');
        });
      });
    }

    /* Fiche du bâtiment sur la carte (écrans larges) */
    function mesureFiche(titre, valeur) { return '<div><dt>' + titre + '</dt><dd>' + valeur + '</dd></div>'; }
    function majFiche() {
      if (!fiche) return;
      var b = lieu.batiment, p = lieu.parcelle, e = lieu.etat || {};
      if (!lieu.point || lieu.precision === 'commune' || lieu.precision === 'voie' || lieu.precision === 'lieu') { fiche.hidden = true; return; }
      var h = '<button type="button" class="estim-carte-fiche__fermer" data-fiche-fermer aria-label="Fermer la fiche">' + icone('croix') + '</button>';
      if (e.batiment === 'attente') {
        h += '<p class="estim-carte-fiche__surtitre">Identification en cours</p><div class="estim-carte-fiche__attente" aria-hidden="true"><span></span><span></span><span></span></div>';
      } else if (b) {
        var titre = [b.usage || 'Bâtiment', b.annee ? 'construit en ' + b.annee : ''].filter(Boolean).join(', ');
        var niveaux = b.etages || (b.hauteur ? Math.max(1, Math.round(b.hauteur / 3)) : null);
        h += '<p class="estim-carte-fiche__surtitre">Bâtiment identifié</p>' +
          '<p class="estim-carte-fiche__titre">' + esc(titre) + '</p>' +
          '<dl class="estim-carte-fiche__mesures">' +
            mesureFiche('Emprise', nombre(b.emprise) + NBSP + 'm²') +
            mesureFiche('Hauteur', b.hauteur ? nombre(b.hauteur, b.hauteur % 1 ? 1 : 0) + NBSP + 'm' : 'Inconnue') +
            mesureFiche('Niveaux', niveaux ? String(niveaux) + (b.etages ? '' : '<small>estimé</small>') : 'Inconnu') +
          '</dl>' +
          (!b.annee || b.annee <= 1997 ? '<p class="estim-carte-fiche__alerte">' + icone('alerte') + (!b.annee ? 'Année inconnue, amiante à rechercher' : b.annee < 1997 ? 'Antérieur à 1997, amiante à rechercher' : 'Construit en 1997, amiante possible') + '</p>' : '') +
          '<div class="estim-carte-fiche__actions">' +
            '<button type="button" class="bouton bouton--petit' + (actions.demolir ? '' : ' bouton--contour') + ' estim-carte-fiche__action" data-fiche-action="demolir" aria-pressed="' + actions.demolir + '">' + icone(actions.demolir ? 'coche' : 'plus') + 'Démolir ce bâtiment</button>' +
            '<button type="button" class="bouton bouton--petit' + (actions.desamianter ? '' : ' bouton--contour') + ' estim-carte-fiche__action" data-fiche-action="desamianter" aria-pressed="' + actions.desamianter + '">' + icone(actions.desamianter ? 'coche' : 'plus') + 'Désamianter</button>' +
          '</div>';
      } else if (p) {
        h += '<p class="estim-carte-fiche__surtitre">Parcelle identifiée</p>' +
          '<p class="estim-carte-fiche__titre">Section ' + esc(p.section) + ', n°' + NBSP + esc(numeroParcelle(p.numero)) + '</p>' +
          '<dl class="estim-carte-fiche__mesures">' + mesureFiche('Contenance', p.contenance ? nombre(p.contenance) + NBSP + 'm²' : 'Inconnue') + (p.commune ? mesureFiche('Commune', esc(p.commune)) : '') + '</dl>' +
          '<div class="estim-carte-fiche__actions"><button type="button" class="bouton bouton--petit bouton--contour estim-carte-fiche__action" data-fiche-action="surface">' + icone('polygone') + 'Tracer l’emprise des travaux</button></div>';
      } else if (e.batiment === 'erreur' && e.parcelle === 'erreur') {
        h += '<p class="estim-carte-fiche__surtitre">Services indisponibles</p><p class="estim-carte-fiche__texte">Les données de l’IGN ne répondent pas, les quantités se saisissent à la main</p>';
      } else if (e.parcelle !== 'attente') {
        h += '<p class="estim-carte-fiche__surtitre">Aucune donnée</p><p class="estim-carte-fiche__texte">Pas de bâtiment ni de parcelle sous ce point, tracez la surface des travaux</p>';
      } else {
        h += '<p class="estim-carte-fiche__surtitre">Identification en cours</p><div class="estim-carte-fiche__attente" aria-hidden="true"><span></span><span></span><span></span></div>';
      }
      if (fiche.__html !== h) {
        var actif = doc.activeElement && fiche.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-fiche-action') : null;
        fiche.innerHTML = h;
        fiche.__html = h;
        if (actif) { var b2 = fiche.querySelector('[data-fiche-action="' + actif + '"]'); if (b2) b2.focus(); }
      }
      if (fiche.hidden) {
        fiche.hidden = false;
        if (!capture && !calme()) {
          fiche.classList.add('est-neuve');
          setTimeout(function () { fiche.classList.remove('est-neuve'); }, 450);
        }
      }
    }

    /* Cadrage */
    function marges() {
      var large = bloc.clientWidth >= 760;
      var gauche = 40;
      if (large && fiche && !fiche.hidden) gauche = Math.min(fiche.getBoundingClientRect().width + 40, bloc.clientWidth * .45);
      return large ? { top: 90, bottom: 60, left: gauche, right: 50 } : { top: 130, bottom: 105, left: 30, right: 30 };
    }
    function cadrer(zoomPoint) {
      quand(function () {
        var b = cadre([geometries.parcelle && geometries.parcelle.coordinates, geometries.batiment && geometries.batiment.coordinates,
          dessins.surface && dessins.surface.coords, dessins.longueur && dessins.longueur.coords]);
        var options = { padding: marges(), maxZoom: 18.6, duration: calme() ? 0 : 900 };
        if (b && (b[1][0] - b[0][0] > 0.00002 || b[1][1] - b[0][1] > 0.00002)) carte.fitBounds(b, options);
        else if (lieu.point) carte.easeTo({ center: lieu.point, zoom: zoomPoint || 18, duration: options.duration, padding: options.padding });
      });
    }

    /* Recherche d'adresse : liste déroulante accessible au clavier */
    var propositions = [], choisie = -1, minuterie = null, requete = 0;
    function montrer() {
      liste.innerHTML = '';
      propositions.forEach(function (p, i) {
        var li = doc.createElement('li');
        li.setAttribute('role', 'option');
        li.id = 'carte-proposition-' + i;
        li.setAttribute('aria-selected', String(i === choisie));
        li.innerHTML = icone(p.type === 'commune' ? 'grille' : p.type === 'adresse' ? 'lieu' : 'route') + '<span><strong>' + esc(p.titre) + '</strong>' + (p.sous ? '<small>' + esc(p.sous) + '</small>' : '') + '</span>';
        li.addEventListener('mousedown', function (e) { e.preventDefault(); choisir(i); });
        liste.appendChild(li);
      });
      liste.hidden = !propositions.length;
      saisie.setAttribute('aria-expanded', String(!!propositions.length));
      if (choisie >= 0) saisie.setAttribute('aria-activedescendant', 'carte-proposition-' + choisie);
      else saisie.removeAttribute('aria-activedescendant');
    }
    function completer(texte) {
      var n = ++requete;
      services.completer(texte).then(function (r) {
        if (n !== requete) return;
        propositions = r;
        choisie = -1;
        montrer();
        if (!r.length) message('Aucune adresse trouvée, essayez avec le nom de la commune', 'info');
      }, function () {
        if (n !== requete) return;
        message(navigator.onLine === false ? 'Hors ligne, la recherche reviendra avec la connexion' : 'La recherche d’adresse ne répond pas, réessayez dans un instant', 'erreur');
      });
    }
    function choisir(i) {
      var p = propositions[i];
      if (!p) return;
      saisie.value = p.titre + (p.sous ? ' ' + p.sous : '');
      propositions = [];
      montrer();
      aller(p);
    }
    function aller(p) {
      if (trace) choisirMode('identifier');
      if (p.type === 'adresse') {
        identifier(p.coord, { origine: 'adresse', libelle: p.titre, commune: p.sous, ville: p.commune });
        quand(function () { carte.easeTo({ center: p.coord, zoom: 18.4, duration: calme() ? 0 : 1100, padding: marges() }); });
        return;
      }
      var n = ++jeton;
      lieu = { point: p.coord, libelle: p.titre, commune: p.sous, ville: p.commune, precision: p.type, parcelle: null, batiment: null, trajet: null, etat: { trajet: 'attente' } };
      poserCible(null);
      dessinerParcelle(null);
      dessinerBatiment(null);
      majFiche();
      emettre('onLieu', lieu, 'nouveau');
      calculerTrajet(p.coord, n);
      quand(function () { carte.easeTo({ center: p.coord, zoom: p.type === 'commune' ? 14 : 17.2, duration: calme() ? 0 : 1100 }); });
      message(pret ? 'Cliquez sur le bâtiment ou la parcelle du chantier' : 'Lieu retenu, saisissez les quantités dans le panneau', 'info', 5000);
    }

    if (formulaire && saisie && liste) {
      saisie.addEventListener('input', function () {
        clearTimeout(minuterie);
        var t = saisie.value.trim();
        if (t.length < 3) { requete++; propositions = []; montrer(); return; }
        minuterie = setTimeout(function () { completer(t); }, 220);
      });
      saisie.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && propositions.length) { e.stopPropagation(); propositions = []; montrer(); return; }
        if (!propositions.length) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); choisie = (choisie + 1) % propositions.length; montrer(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); choisie = (choisie - 1 + propositions.length) % propositions.length; montrer(); }
      });
      saisie.addEventListener('blur', function () { setTimeout(function () { propositions = []; montrer(); }, 160); });
      formulaire.addEventListener('submit', function (e) {
        e.preventDefault();
        if (choisie >= 0) return choisir(choisie);
        if (propositions.length) return choisir(0);
        var t = saisie.value.trim();
        if (t.length < 2) return;
        message('Recherche en cours', 'attente');
        services.chercher(t).then(function (p) {
          if (!p) return message('Adresse introuvable, essayez avec le nom de la commune', 'info');
          message('');
          aller(p);
        }, function () { message('La recherche d’adresse ne répond pas, réessayez dans un instant', 'erreur'); });
      });
    }

    /* Ma position, facultative */
    if (boutonPosition && 'geolocation' in navigator && window.isSecureContext !== false) {
      boutonPosition.hidden = false;
      boutonPosition.addEventListener('click', function () {
        message('Recherche de votre position', 'attente');
        navigator.geolocation.getCurrentPosition(function (pos) {
          var p = [pos.coords.longitude, pos.coords.latitude];
          if (trace) choisirMode('identifier');
          identifier(p, { origine: 'position' });
          quand(function () { carte.easeTo({ center: p, zoom: 18, duration: calme() ? 0 : 1100, padding: marges() }); });
        }, function () {
          message('Position indisponible, cherchez l’adresse du chantier', 'erreur');
        }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
      });
    }

    /* Outils, fonds, plein écran */
    if (outils) outils.addEventListener('click', function (e) {
      var b = e.target.closest('[data-outil]');
      if (b) choisirMode(b.getAttribute('data-outil'));
    });
    if (barreDessin) barreDessin.addEventListener('click', function (e) {
      var b = e.target.closest('[data-dessin]');
      if (!b) return;
      var a = b.getAttribute('data-dessin');
      if (a === 'annuler') annulerPoint();
      else if (a === 'terminer') terminer();
      else if (a === 'effacer' && trace) effacerDessin(trace.type);
      else if (a === 'quitter') choisirMode('identifier');
    });
    if (fonds) fonds.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-fond')) choisirFond(b.getAttribute('data-fond'));
      else if (b.getAttribute('data-calque') === 'cadastre') basculerCadastre();
    });
    function plein(actif) {
      bloc.classList.toggle('est-agrandie', actif);
      doc.body.classList.toggle('carte-agrandie', actif);
      doc.body.classList.toggle('sans-defilement', actif);
      if (agrandir) {
        agrandir.setAttribute('aria-pressed', String(actif));
        agrandir.setAttribute('aria-label', actif ? 'Réduire la carte' : 'Agrandir la carte');
        agrandir.innerHTML = icone(actif ? 'croix' : 'plein-ecran');
      }
      if (pret) {
        if (actif) carte.cooperativeGestures.disable(); else carte.cooperativeGestures.enable();
        setTimeout(function () { carte.resize(); }, 30);
      }
    }
    if (agrandir) agrandir.addEventListener('click', function () { plein(!bloc.classList.contains('est-agrandie')); });
    if (fiche) fiche.addEventListener('click', function (e) {
      if (e.target.closest('[data-fiche-fermer]')) { fiche.hidden = true; return; }
      var b = e.target.closest('[data-fiche-action]');
      if (!b) return;
      var a = b.getAttribute('data-fiche-action');
      if (a === 'surface') { choisirMode('surface'); return; }
      emettre('onAction', a, lieu);
    });
    bloc.addEventListener('keydown', function (e) {
      if (e.target === saisie) return;
      if (e.key === 'Escape') {
        if (trace) { e.stopPropagation(); if (trace.coords.length) effacerDessin(trace.type); else choisirMode('identifier'); return; }
        if (bloc.classList.contains('est-agrandie')) { e.stopPropagation(); plein(false); if (agrandir) agrandir.focus(); }
        return;
      }
      if (!trace) return;
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); terminer(); }
      else if (e.key === 'Backspace') { e.preventDefault(); annulerPoint(); }
    });
    window.addEventListener('offline', function () { message('Hors ligne, la saisie à la main reste possible', 'erreur', 6000); });
    window.addEventListener('resize', function () { if (pret && bloc.classList.contains('est-agrandie')) carte.resize(); });

    /* Instantané pour l'impression : photo, tracés et étiquettes de mesure */
    function instantane() {
      if (!pret) return null;
      try {
        carte.redraw();
        var gl = carte.getCanvas();
        var c = doc.createElement('canvas');
        c.width = gl.width;
        c.height = gl.height;
        var ctx = c.getContext('2d');
        ctx.drawImage(gl, 0, 0);
        var ratio = gl.width / (gl.clientWidth || gl.width);
        Object.keys(reperes.etiquettes).forEach(function (cle) {
          var e = reperes.etiquettes[cle];
          if (!e.point || !e.valeur) return;
          var p = carte.project({ lng: e.point[0], lat: e.point[1] });
          var x = p.x * ratio, y = p.y * ratio;
          var texte = String(e.valeur).replace(/ /g, ' ');
          ctx.font = '600 ' + Math.round(15 * ratio) + 'px Dosis, Arial, sans-serif';
          var l = ctx.measureText(texte).width + 16 * ratio, h = 24 * ratio;
          ctx.fillStyle = 'rgba(31, 35, 39, .88)';
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x - l / 2, y - h / 2, l, h, 4 * ratio); else ctx.rect(x - l / 2, y - h / 2, l, h);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(texte, x, y + ratio);
        });
        return c.toDataURL('image/jpeg', .88);
      } catch (e) { return null; }
    }

    /* Restitution d'un état (lien partagé ou exemple) sans rappel ; les géométries absentes sont relues en silence */
    function restaurer(l, d) {
      var n = ++jeton;
      lieu = vide();
      if (l && l.point) {
        lieu.point = l.point;
        lieu.libelle = l.libelle || '';
        lieu.commune = l.commune || '';
        lieu.ville = l.ville || '';
        lieu.precision = l.precision || 'clic';
        lieu.parcelle = l.parcelle || null;
        lieu.batiment = l.batiment || null;
        lieu.trajet = l.trajet ? { km: l.trajet.km, min: l.trajet.min, estime: !!l.trajet.estime } : null;
        lieu.etat = { parcelle: l.parcelle ? 'ok' : 'aucun', batiment: l.batiment ? 'ok' : 'aucun', adresse: 'ok', trajet: l.trajet ? (l.trajet.estime ? 'estime' : 'ok') : 'aucun' };
        origineTrajet = l.point;
      }
      dessins.surface = d && d.surface && d.surface.coords && d.surface.coords.length >= 3 ? { coords: d.surface.coords, valeur: Math.round(aireAnneau(ferme(d.surface.coords))) } : null;
      dessins.longueur = d && d.longueur && d.longueur.coords && d.longueur.coords.length >= 2 ? { coords: d.longueur.coords, valeur: Math.round(longueur(d.longueur.coords)) } : null;
      var ponctuel = lieu.point && ['commune', 'voie', 'lieu'].indexOf(lieu.precision) < 0;
      poserCible(ponctuel ? lieu.point : null);
      dessinerParcelle(lieu.parcelle && lieu.parcelle.geometrie);
      dessinerBatiment(lieu.batiment && lieu.batiment.geometrie ? lieu.batiment : null);
      dessinerTrajet(l && l.trajet && l.trajet.geometrie);
      majTrace();
      majFiche();
      if (lieu.point && ponctuel && lieu.parcelle && !lieu.parcelle.geometrie) {
        services.parcelle(lieu.point).then(function (p) { if (n === jeton && p) { dessinerParcelle(p.geometrie); cadrer(); } }, function () {});
      }
      if (lieu.point && ponctuel && lieu.batiment && !lieu.batiment.geometrie) {
        services.batiment(lieu.point).then(function (b) {
          if (n !== jeton || !b) return;
          b.emprise = lieu.batiment.emprise || b.emprise;
          dessinerBatiment(b);
          cadrer();
        }, function () {});
      }
      if (lieu.point && lieu.trajet && !lieu.trajet.estime && !(l.trajet && l.trajet.geometrie)) {
        services.trajet(lieu.point).then(function (t) { if (n === jeton) dessinerTrajet(t.geometrie); }, function () {});
      }
      if (lieu.point || dessins.surface || dessins.longueur) cadrer(ponctuel ? 18 : lieu.precision === 'commune' ? 14 : 17.2);
    }

    function effacerLieu() {
      jeton++;
      lieu = vide();
      origineTrajet = null;
      poserCible(null);
      dessinerParcelle(null);
      dessinerBatiment(null);
      dessinerTrajet(null);
      majFiche();
      if (saisie) saisie.value = '';
    }

    charger();

    return {
      restaurer: restaurer,
      identifier: function (p) { identifier(p, { origine: 'clic' }); cadrer(); },
      effacerLieu: effacerLieu,
      effacerDessin: effacerDessin,
      tracer: function (type) { choisirMode(type); if (agrandir && bloc.getBoundingClientRect().top < -40) bloc.scrollIntoView({ behavior: calme() ? 'auto' : 'smooth' }); },
      chercher: function () { if (saisie) { saisie.focus(); saisie.select(); } },
      actions: function (a) {
        if (a.demolir === actions.demolir && a.desamianter === actions.desamianter) return;
        actions = a;
        if (lieu.batiment) majFiche();
      },
      instantane: instantane,
      disponible: function () { return pret; },
      sortieParcelle: function () {
        var g = geometries.parcelle || (lieu.parcelle && lieu.parcelle.geometrie);
        if (!g) return false;
        var pts = [].concat(dessins.surface ? dessins.surface.coords : [], dessins.longueur ? dessins.longueur.coords : []);
        return pts.some(function (p) { return !contient(g, p); });
      },
      redimensionner: function () { if (pret) carte.resize(); }
    };
  }

  window.GCMCarte = {
    creer: creer,
    services: services,
    mesures: { aire: aire, aireAnneau: aireAnneau, longueur: longueur, distance: distance, contient: contient, materiaux: materiaux },
    MURS: MURS,
    TOITURES: TOITURES,
    propre: propre,
    duree: duree,
    kilometres: kilometres,
    numeroParcelle: numeroParcelle,
    SIEGE: SIEGE
  };
})();
