/* Groupe GCM, pages métiers : GCM TP, GCM Démolition, GCM Environnement

   1. Outils communs : nombres animés, réglages liés, segments
   2. Sommaire qui suit la lecture
   3. Calculateur de terrassement et de voirie, coupe de chaussée
   4. Mes obligations avant travaux et calendrier type
   5. Frise des étapes
   6. Film du chantier de Schiltigheim
   7. Matériaux recyclés : échantillons et calculateur de quantités
   8. Location d'engins : filtres, fiche et demande de réservation

   Règle de rédaction : aucun texte produit ici ne contient de point ni de tiret
*/
(function () {
  'use strict';

  function demarrer() {
    var G = window.GCM;
    var doc = document;
    var NBSP = '\u00a0';
    var calme = G.capture || G.reduit;
    var tableau = function (liste) { return Array.prototype.slice.call(liste); };

    /* 1. Outils communs */

    function unite(texte, u) { return texte + NBSP + u; }
    function decimal(n) { return String(n).replace('.', ','); }
    function entier(n) { return G.nombre(Math.round(n)); }
    function arrondiTonnes(t) {
      if (t < 10) return Math.round(t * 10) / 10;
      if (t < 100) return Math.round(t);
      if (t < 1000) return Math.round(t / 5) * 5;
      return Math.round(t / 10) * 10;
    }
    function arrondiVolume(v) { return v < 100 ? Math.round(v * 10) / 10 : Math.round(v); }
    function texteTonnes(t) { var r = arrondiTonnes(t); return unite(G.nombre(r, r % 1 ? 1 : 0), 't'); }
    function texteVolume(v) { var r = arrondiVolume(v); return unite(G.nombre(r, r % 1 ? 1 : 0), 'm³'); }
    function texteSurface(s) { var r = s < 100 ? Math.round(s * 10) / 10 : Math.round(s); return unite(G.nombre(r, r % 1 ? 1 : 0), 'm²'); }
    function rejoue(el, classe) {
      if (calme || !el) return;
      el.classList.remove(classe);
      void el.offsetWidth;
      el.classList.add(classe);
    }

    /* Un nombre qui glisse doucement vers sa nouvelle valeur */
    var animations = new WeakMap();
    function anime(el, valeur, format) {
      if (!el) return;
      var etat = animations.get(el);
      if (!etat) { etat = { courant: null, raf: 0 }; animations.set(el, etat); }
      cancelAnimationFrame(etat.raf);
      var depart = etat.courant;
      if (calme || depart === null || depart === valeur) {
        etat.courant = valeur;
        el.textContent = format(valeur);
        return;
      }
      var t0 = 0;
      function pas(t) {
        if (!t0) t0 = t;
        var k = Math.min(1, (t - t0) / 460);
        var e = 1 - Math.pow(1 - k, 3);
        etat.courant = depart + (valeur - depart) * e;
        el.textContent = format(k < 1 ? etat.courant : valeur);
        if (k < 1) etat.raf = requestAnimationFrame(pas);
        else etat.courant = valeur;
      }
      etat.raf = requestAnimationFrame(pas);
    }

    function lireNombre(texte) {
      var n = parseFloat(String(texte).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
      return isFinite(n) ? n : null;
    }

    /* Réglage : une valeur saisissable et un curseur qui restent d'accord */
    function reglage(bloc, auChangement) {
      var saisie = bloc.querySelector('[data-reglage-saisie]');
      var curseur = bloc.querySelector('[data-reglage-curseur]');
      var decimales = parseInt(bloc.getAttribute('data-decimales') || '0', 10);
      var fixe = bloc.hasAttribute('data-fixe');
      var brut = bloc.hasAttribute('data-brut');
      var texte = bloc.getAttribute('data-texte') || '';
      var min = parseFloat(curseur.min);
      var max = parseFloat(curseur.max);
      var pas = parseFloat(curseur.step) || 1;
      var valeur = parseFloat(curseur.value);

      function format(v) {
        if (brut) return String(Math.round(v));
        var d = decimales;
        if (!fixe && d && Math.abs(v - Math.round(v)) < 1e-9) d = 0;
        return G.nombre(v, d);
      }
      function cale(v) {
        var f = Math.pow(10, decimales);
        return Math.min(max, Math.max(min, Math.round(v * f) / f));
      }
      function taille() { saisie.style.width = Math.max(2, saisie.value.length + 0.6) + 'ch'; }
      function regle(v, source, silencieux) {
        valeur = cale(v);
        curseur.value = String(valeur);
        curseur.style.setProperty('--p', ((valeur - min) / (max - min) * 100) + '%');
        curseur.setAttribute('aria-valuetext', format(valeur) + (texte ? ' ' + texte : ''));
        if (source !== 'saisie') saisie.value = format(valeur);
        taille();
        if (!silencieux) auChangement(valeur, source);
      }
      function valide() {
        var n = lireNombre(saisie.value);
        regle(n === null ? valeur : n, 'valide');
      }
      curseur.addEventListener('input', function () { regle(parseFloat(curseur.value), 'curseur'); });
      saisie.addEventListener('focus', function () { saisie.select(); });
      saisie.addEventListener('input', function () {
        var n = lireNombre(saisie.value);
        taille();
        if (n !== null && n >= min && n <= max) regle(n, 'saisie');
      });
      saisie.addEventListener('change', valide);
      saisie.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); valide(); saisie.select(); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          regle(valeur + (e.key === 'ArrowUp' ? pas : -pas) * (e.shiftKey ? 10 : 1), 'fleche');
          saisie.select();
        }
      });
      regle(valeur, 'depart', true);
      return { bloc: bloc, valeur: function () { return valeur; }, regle: regle };
    }

    /* Boutons segmentés à choix unique */
    function segments(groupe, attribut, auChoix) {
      var boutons = groupe ? tableau(groupe.querySelectorAll('[' + attribut + ']')) : [];
      function valeur() {
        for (var i = 0; i < boutons.length; i++) {
          if (boutons[i].getAttribute('aria-pressed') === 'true') return boutons[i].getAttribute(attribut);
        }
        return null;
      }
      function choisit(v) {
        boutons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute(attribut) === v)); });
      }
      boutons.forEach(function (b) {
        b.addEventListener('click', function () {
          var avant = valeur();
          var v = b.getAttribute(attribut);
          choisit(v);
          if (auChoix) auChoix(v, avant);
        });
      });
      return { valeur: valeur, choisit: choisit };
    }

    function quandVisible(el, rappel, seuil) {
      if (!('IntersectionObserver' in window)) { rappel(true); return; }
      new IntersectionObserver(function (entrees) {
        entrees.forEach(function (e) { rappel(e.isIntersecting); });
      }, { threshold: seuil || 0 }).observe(el);
    }

    /* 2. Sommaire qui suit la lecture */

    function sommaire() {
      var nav = doc.querySelector('[data-sommaire]');
      if (!nav) return;
      var liste = nav.querySelector('.sommaire__liste');
      var liens = tableau(liste.querySelectorAll('a[href^="#"]'));
      var cibles = liens.map(function (a) { return doc.getElementById(a.getAttribute('href').slice(1)); });
      var actif = null;
      var prevu = false;

      function montre(lien) {
        if (liste.scrollWidth <= liste.clientWidth + 2) return;
        var l = lien.getBoundingClientRect();
        var r = liste.getBoundingClientRect();
        if (l.left >= r.left + 8 && l.right <= r.right - 48) return;
        var gauche = liste.scrollLeft + (l.left - r.left) - (r.width - l.width) / 2;
        liste.scrollTo({ left: gauche, behavior: calme ? 'auto' : 'smooth' });
      }
      function maj() {
        prevu = false;
        var repere = window.innerHeight * 0.35;
        var index = -1;
        cibles.forEach(function (c, i) { if (c && c.getBoundingClientRect().top <= repere) index = i; });
        var racine = doc.documentElement;
        if (window.scrollY + window.innerHeight >= racine.scrollHeight - 4) {
          var derniere = cibles[cibles.length - 1];
          if (derniere && derniere.getBoundingClientRect().top < window.innerHeight) index = cibles.length - 1;
        }
        var lien = index >= 0 ? liens[index] : null;
        if (lien === actif) return;
        if (actif) actif.removeAttribute('aria-current');
        actif = lien;
        if (lien) { lien.setAttribute('aria-current', 'true'); montre(lien); }
      }
      function demande() { if (!prevu) { prevu = true; requestAnimationFrame(maj); } }
      window.addEventListener('scroll', demande, { passive: true });
      window.addEventListener('resize', demande);
      maj();
    }

    /* 3. Calculateur de terrassement et de voirie */

    var USAGES = {
      allee: { enrobe: 5, fondation: 20, forme: 0 },
      parking: { enrobe: 6, fondation: 25, forme: 30 },
      desserte: { enrobe: 8, fondation: 30, forme: 40 },
      lourd: { enrobe: 12, fondation: 35, forme: 50 }
    };
    var DENSITES = { deblai: 1.8, enrobe: 2.4, fondation: 2.1, forme: 2 };
    var SOLS = {
      vegetale: { libelle: 'Terre végétale', texte: 'de terre végétale', densite: 1.5, foisonnement: 1.2, motif: 'motif-vegetale' },
      limon: { libelle: 'Limon, argile', texte: 'de limon ou d’argile', densite: 1.85, foisonnement: 1.3, motif: 'motif-limon' },
      grave: { libelle: 'Sable, grave', texte: 'de sable ou de grave', densite: 1.9, foisonnement: 1.15, motif: 'motif-grave-sol' },
      roche: { libelle: 'Roche tendre', texte: 'de roche tendre', densite: 2.3, foisonnement: 1.45, motif: 'motif-roche' }
    };
    var COUCHES = [
      { cle: 'enrobe', nom: 'Enrobé', sous: 'Couche de roulement', motif: 'motif-enrobe', texte: 'enrobé' },
      { cle: 'fondation', nom: 'Fondation', sous: 'Grave 0/31,5 compactée', motif: 'motif-fondation', texte: 'fondation en grave' },
      { cle: 'forme', nom: 'Couche de forme', sous: 'Grave 0/80 compactée', motif: 'motif-forme', texte: 'couche de forme' }
    ];

    /* Coupe en perspective cavalière : face avant, flanc droit et dessus */
    var X0 = 190, LARG = 290, DX = 110, DY = -58, Y0 = 122, BAS = 400, K = 1.75, KT = 70;

    function point(x, y) { return x.toFixed(1) + ',' + y.toFixed(1); }
    function poly(points, remplissage, classe) {
      return '<polygon points="' + points.map(function (p) { return point(p[0], p[1]); }).join(' ') + '"' +
        (remplissage ? ' fill="' + remplissage + '"' : '') + (classe ? ' class="' + classe + '"' : '') + '/>';
    }
    function trait(x1, y1, x2, y2, classe) {
      return '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" class="' + classe + '"/>';
    }
    function repartit(positions, ecart, min, max) {
      var p = positions.slice();
      for (var i = 0; i < p.length; i++) p[i] = i ? Math.max(p[i], p[i - 1] + ecart) : Math.max(p[i], min);
      var depasse = p.length ? p[p.length - 1] - max : 0;
      if (depasse > 0) {
        p[p.length - 1] -= depasse;
        for (var j = p.length - 2; j >= 0; j--) p[j] = Math.min(p[j], p[j + 1] - ecart);
      }
      return p;
    }

    function dessineCoupe(scene, fondu, etat, etroit) {
      var droite = X0 + LARG;
      var couches = [];
      var y = Y0;
      var sol;
      var h = '';
      if (etat.mode === 'voirie') {
        COUCHES.forEach(function (c) {
          var ep = etat[c.cle] * K;
          if (ep > 0.2) couches.push({ c: c, haut: y, bas: y + ep, cm: etat[c.cle] });
          y += ep;
        });
        sol = { haut: y, motif: 'motif-sol', nom: 'Sol support', sous: 'Terrain en place' };
      } else {
        sol = { haut: Y0 + etat.profondeur * KT, motif: SOLS[etat.sol].motif, nom: 'Sol en place', sous: SOLS[etat.sol].libelle };
      }

      /* Sol, fondu vers le bas */
      var fin = BAS + 70;
      var cote = [[droite, sol.haut], [droite + DX, sol.haut + DY], [droite + DX, fin + DY], [droite, fin]];
      h += '<g mask="url(#coupe-masque)">';
      h += '<rect x="' + X0 + '" y="' + sol.haut.toFixed(1) + '" width="' + LARG + '" height="' + (fin - sol.haut).toFixed(1) + '" fill="url(#' + sol.motif + ')"/>';
      h += poly(cote, 'url(#' + sol.motif + ')') + poly(cote, 'rgba(0,0,0,.34)');
      if (!couches.length) {
        var fond = [[X0, sol.haut], [X0 + DX, sol.haut + DY], [droite + DX, sol.haut + DY], [droite, sol.haut]];
        h += poly(fond, 'url(#' + sol.motif + ')') + poly(fond, 'rgba(255,255,255,.08)');
      }
      h += '</g>';
      fondu.setAttribute('y1', Math.min(sol.haut + 26, 360).toFixed(0));

      /* Couches de la chaussée */
      couches.forEach(function (k) {
        var motif = 'url(#' + k.c.motif + ')';
        var flanc = [[droite, k.haut], [droite + DX, k.haut + DY], [droite + DX, k.bas + DY], [droite, k.bas]];
        h += '<rect x="' + X0 + '" y="' + k.haut.toFixed(1) + '" width="' + LARG + '" height="' + (k.bas - k.haut).toFixed(1) + '" fill="' + motif + '"/>';
        h += poly(flanc, motif) + poly(flanc, 'rgba(0,0,0,.32)');
        h += trait(X0, k.bas, droite, k.bas, 'chaussee__arete') + trait(droite, k.bas, droite + DX, k.bas + DY, 'chaussee__arete');
      });
      if (couches.length) {
        var haut = couches[0];
        var dessus = [[X0, Y0], [X0 + DX, Y0 + DY], [droite + DX, Y0 + DY], [droite, Y0]];
        h += poly(dessus, 'url(#' + haut.c.motif + ')') + poly(dessus, 'rgba(255,255,255,.09)');
        if (haut.c.cle === 'enrobe') h += trait(X0 + DX / 2 + 16, Y0 + DY / 2, droite + DX / 2 - 16, Y0 + DY / 2, 'chaussee__axe');
        h += trait(X0, Y0, droite, Y0, 'chaussee__lumiere') + trait(droite, Y0, droite + DX, Y0 + DY, 'chaussee__lumiere');
      }

      /* Terrassement : le volume à extraire, en verre pointillé */
      if (etat.mode !== 'voirie') {
        var f = sol.haut;
        var avant = [[X0, Y0], [droite, Y0], [droite, f], [X0, f]];
        var flancF = [[droite, Y0], [droite + DX, Y0 + DY], [droite + DX, f + DY], [droite, f]];
        var dessusF = [[X0, Y0], [X0 + DX, Y0 + DY], [droite + DX, Y0 + DY], [droite, Y0]];
        h += trait(X0 + DX, Y0 + DY, X0 + DX, f + DY, 'chaussee__arriere');
        h += poly(dessusF, '', 'chaussee__fantome') + poly(flancF, '', 'chaussee__fantome') + poly(avant, '', 'chaussee__fantome');
        h += '<text class="chaussee__volume" x="' + (X0 + LARG / 2 + DX / 2) + '" y="' + (Y0 + DY / 2 + 8) + '">' + etat.volume + '</text>';
      }

      /* Étiquettes à gauche */
      var etiquettes = couches.map(function (k) { return { nom: k.c.nom, sous: k.c.sous, y: (k.haut + k.bas) / 2 }; });
      if (etat.mode !== 'voirie') etiquettes.push({ nom: 'Déblai', sous: 'Volume à extraire', y: (Y0 + sol.haut) / 2 });
      etiquettes.push({ nom: sol.nom, sous: sol.sous, y: Math.min(sol.haut + 30, 372) });
      var places = repartit(etiquettes.map(function (e) { return e.y; }), 36, 76, 378);
      h += '<g class="chaussee__gauche">';
      etiquettes.forEach(function (e, i) {
        var ly = places[i];
        h += '<path class="chaussee__trait" d="M' + (X0 - 24) + ' ' + (ly + 1).toFixed(1) + 'L' + (X0 - 10) + ' ' + e.y.toFixed(1) + 'H' + (X0 + 12) + '"/>';
        h += '<circle class="chaussee__point" cx="' + (X0 + 12) + '" cy="' + e.y.toFixed(1) + '" r="2.6"/>';
        h += '<text class="chaussee__nom" x="' + (X0 - 30) + '" y="' + (ly - 2).toFixed(1) + '" text-anchor="end">' + e.nom + '</text>';
        h += '<text class="chaussee__sous" x="' + (X0 - 30) + '" y="' + (ly + 13).toFixed(1) + '" text-anchor="end">' + e.sous + '</text>';
      });
      h += '</g>';

      /* Cotes à droite, le long de l'arête arrière */
      var xr = droite + DX + 12;
      var cotes = [];
      if (etat.mode === 'voirie') {
        couches.forEach(function (k) { cotes.push({ haut: k.haut + DY, bas: k.bas + DY, texte: unite(String(Math.round(k.cm)), 'cm') }); });
      } else {
        cotes.push({ haut: Y0 + DY, bas: sol.haut + DY, texte: unite(G.nombre(etat.profondeur, 2), 'm') });
      }
      cotes.forEach(function (c) {
        h += trait(xr, c.haut, xr, c.bas, 'chaussee__cote') + trait(xr - 4, c.haut, xr + 4, c.haut, 'chaussee__cote') + trait(xr - 4, c.bas, xr + 4, c.bas, 'chaussee__cote');
      });
      var milieux = repartit(cotes.map(function (c) { return (c.haut + c.bas) / 2; }), etroit ? 30 : 20, 34, 392);
      cotes.forEach(function (c, i) {
        var m = (c.haut + c.bas) / 2;
        var ty = milieux[i];
        if (Math.abs(ty - m) > 2) h += '<path class="chaussee__trait" d="M' + (xr + 4) + ' ' + m.toFixed(1) + 'L' + (xr + 10) + ' ' + ty.toFixed(1) + '"/>';
        h += '<text class="chaussee__valeur" x="' + (xr + 13) + '" y="' + (ty + (etroit ? 9 : 5.5)).toFixed(1) + '">' + c.texte + '</text>';
      });

      scene.innerHTML = h;
    }

    function calculateur() {
      var outil = doc.querySelector('[data-calcul]');
      if (!outil) return;
      var svg = outil.querySelector('[data-coupe]');
      var cadre = outil.querySelector('[data-coupe-cadre]');
      var fondu = outil.querySelector('[data-coupe-fondu]');
      var legende = outil.querySelector('[data-coupe-legende]');
      var note = outil.querySelector('[data-calcul-note]');
      var lien = outil.querySelector('[data-calcul-lien]');
      var groupes = tableau(outil.querySelectorAll('[data-calcul-pour]'));
      var resultats = tableau(outil.querySelectorAll('[data-calcul-resultats]'));
      var scene = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
      svg.appendChild(scene);
      var mode = 'voirie';
      var etroit = false;
      var R = {};
      function sortie(nom) { return outil.querySelector('[data-sortie="' + nom + '"]'); }

      tableau(outil.querySelectorAll('[data-reglage]')).forEach(function (bloc) {
        var cle = bloc.getAttribute('data-reglage');
        R[cle] = reglage(bloc, function () {
          if (USAGES.allee[cle] !== undefined) accordeUsage();
          calcule();
        });
      });
      segments(outil.querySelector('.outil__tete .segments'), 'data-calcul-mode', function (v, avant) {
        if (v === avant) return;
        mode = v;
        groupes.forEach(function (g) { g.hidden = g.getAttribute('data-calcul-pour') !== mode; });
        resultats.forEach(function (r) { r.hidden = r.getAttribute('data-calcul-resultats') !== mode; });
        calcule(true);
      });
      var usages = segments(outil.querySelector('.calcul__usages'), 'data-usage', function (v) {
        COUCHES.forEach(function (c) { R[c.cle].regle(USAGES[v][c.cle], 'usage', true); });
        calcule();
      });
      var sols = segments(outil.querySelector('.calcul__sols'), 'data-sol', function () { calcule(); });
      var camions = segments(outil.querySelector('.calcul__camions'), 'data-camion', function () { calcule(); });

      function accordeUsage() {
        var trouve = null;
        Object.keys(USAGES).forEach(function (u) {
          if (COUCHES.every(function (c) { return R[c.cle].valeur() === USAGES[u][c.cle]; })) trouve = u;
        });
        usages.choisit(trouve);
      }

      /* La coupe suit les réglages en glissant */
      var vu = null;
      var cible = null;
      var raf = 0;
      function rend() { dessineCoupe(scene, fondu, vu, etroit); }
      function coupe(etat, instantane) {
        cible = etat;
        cancelAnimationFrame(raf);
        if (!vu || instantane || calme || vu.mode !== etat.mode || vu.sol !== etat.sol) {
          vu = Object.assign({}, etat);
          rend();
          return;
        }
        var depart = Object.assign({}, vu);
        vu.volume = etat.volume;
        var t0 = 0;
        function pas(t) {
          if (!t0) t0 = t;
          var k = Math.min(1, (t - t0) / 520);
          var e = 1 - Math.pow(1 - k, 3);
          ['enrobe', 'fondation', 'forme', 'profondeur'].forEach(function (c) { vu[c] = depart[c] + (cible[c] - depart[c]) * e; });
          rend();
          if (k < 1) raf = requestAnimationFrame(pas);
        }
        raf = requestAnimationFrame(pas);
      }

      function liste(morceaux) {
        if (morceaux.length < 2) return morceaux.join('');
        return morceaux.slice(0, -1).join(', ') + ' et ' + morceaux[morceaux.length - 1];
      }

      function calcule(instantane) {
        var S = R.surface.valeur();
        var charge = parseFloat(camions.valeur() || '18');
        var nomCamion = charge >= 28 ? 'semi remorques de 28' + NBSP + 't' : 'porteurs de 18' + NBSP + 't';
        var etat = {
          mode: mode,
          enrobe: R.enrobe.valeur(), fondation: R.fondation.valeur(), forme: R.forme.valeur(),
          profondeur: R.profondeur.valeur(), sol: sols.valeur() || 'limon', volume: ''
        };
        if (mode === 'voirie') {
          var prof = (etat.enrobe + etat.fondation + etat.forme) / 100;
          var vDeblai = S * prof;
          var tDeblai = vDeblai * DENSITES.deblai;
          var evacuation = Math.ceil(tDeblai / charge - 1e-9);
          var apport = 0;
          var tonnes = {};
          var morceaux = [];
          COUCHES.forEach(function (c) {
            var v = S * etat[c.cle] / 100;
            var t = v * DENSITES[c.cle];
            tonnes[c.cle] = t;
            apport += Math.ceil(t / charge - 1e-9);
            anime(sortie(c.cle + '-tonnes'), t, texteTonnes);
            anime(sortie(c.cle + '-volume'), v, function (x) { return texteVolume(x) + ' en place'; });
            var tuile = sortie(c.cle + '-tonnes').closest('.resultat');
            if (tuile) tuile.classList.toggle('est-vide', t <= 0);
            if (etat[c.cle] > 0) morceaux.push(c.texte + ' de ' + unite(String(etat[c.cle]), 'cm'));
          });
          anime(sortie('rotations'), evacuation + apport, entier);
          sortie('rotations-detail').textContent = evacuation + ' pour évacuer les déblais' + (apport ? ', ' + apport + ' pour livrer les matériaux' : '') + ', en ' + nomCamion;
          anime(sortie('deblai-volume'), vDeblai, texteVolume);
          anime(sortie('deblai-tonnes'), tDeblai, function (x) { return texteTonnes(x) + ' de déblais sur ' + unite(String(Math.round(prof * 100)), 'cm'); });
          anime(sortie('recycle'), tonnes.forme + tonnes.fondation, texteTonnes);
          svg.setAttribute('aria-label', 'Coupe de la chaussée : ' + liste(morceaux) + ' sur le sol support');
          legende.textContent = 'Coupe à l’échelle des épaisseurs, mise à jour à chaque réglage';
          note.textContent = 'Densités indicatives à valider : déblais 1,8' + NBSP + 't/m³ en place, couche de forme 2' + NBSP + 't/m³, grave 2,1' + NBSP + 't/m³ et enrobé 2,4' + NBSP + 't/m³ ; les épaisseurs réelles se dimensionnent selon le sol et le trafic';
          lien.href = 'estimer.html?travaux=voirie&surface=' + Math.round(S);
        } else {
          var sol = SOLS[etat.sol];
          var v = S * etat.profondeur;
          var vf = v * sol.foisonnement;
          var t = v * sol.densite;
          anime(sortie('t-rotations'), Math.ceil(t / charge - 1e-9), entier);
          sortie('t-rotations-detail').textContent = nomCamion + ' pour évacuer tous les déblais';
          anime(sortie('t-volume'), v, texteVolume);
          anime(sortie('t-foisonne'), vf, texteVolume);
          sortie('t-coefficient').textContent = 'coefficient de foisonnement de ' + decimal(sol.foisonnement);
          anime(sortie('t-tonnes'), t, texteTonnes);
          sortie('t-densite').textContent = 'densité en place de ' + unite(decimal(sol.densite), 't/m³');
          sortie('t-barre-place').style.setProperty('--v', (1 / sol.foisonnement).toFixed(3));
          etat.volume = texteVolume(v);
          svg.setAttribute('aria-label', 'Coupe du terrassement : ' + unite(G.nombre(etat.profondeur, 2), 'm') + ' de déblai dans un sol ' + sol.texte + ', soit ' + texteVolume(v) + ' en place');
          legende.textContent = 'Volume à extraire en pointillés, sol en place dessous';
          note.textContent = 'Densités et foisonnements indicatifs à valider : ils varient avec l’humidité et la nature exacte du sol, que nos conducteurs de travaux vérifient sur place';
          lien.href = 'estimer.html?travaux=terrassement&surface=' + Math.round(S);
        }
        coupe(etat, instantane);
      }

      function mesure() {
        var e = cadre.getBoundingClientRect().width < 520;
        if (e === etroit && svg.getAttribute('data-vue')) return;
        etroit = e;
        cadre.classList.toggle('est-etroite', etroit);
        svg.setAttribute('viewBox', etroit ? '150 22 548 378' : '0 0 680 400');
        svg.setAttribute('data-vue', etroit ? 'etroite' : 'large');
        if (vu) rend();
      }
      if ('ResizeObserver' in window) new ResizeObserver(mesure).observe(cadre);
      else window.addEventListener('resize', mesure);
      mesure();
      accordeUsage();
      calcule(true);
    }

    /* 4. Mes obligations avant travaux */

    var ETATS = {
      obligatoire: 'Obligatoire',
      verifier: 'À vérifier',
      commune: 'Selon la commune',
      conseille: 'Conseillé',
      non: 'Non exigé'
    };
    var LIGNES = [
      ['rat', 'Repérage amiante', 'etude'],
      ['pemd', 'Diagnostic PEMD', 'etude'],
      ['permis', 'Permis de démolir', 'option'],
      ['dict', 'DT et DICT', 'delai'],
      ['branchements', 'Coupure des branchements', 'etude'],
      ['retrait', 'Délai du plan de retrait', 'delai'],
      ['curage', 'Curage', 'travaux'],
      ['desamiantage', 'Désamiantage', 'travaux'],
      ['demolition', 'Démolition', 'travaux'],
      ['tri', 'Tri et évacuation', 'travaux'],
      ['depollution', 'Dépollution', 'travaux'],
      ['remise', 'Remise en état', 'travaux']
    ];

    /* Calendrier type : [semaine de début comptée depuis zéro, durée en semaines] */
    function planifie(p) {
      var r = {};
      var amiante = p.rat !== 'non';
      var ratN = p.surface <= 500 ? 2 : p.surface <= 3000 ? 3 : 4;
      if (amiante) r.rat = [0, ratN];
      if (p.pemd !== 'non') r.pemd = [0, p.surface > 3000 ? 3 : 2];
      r.permis = [0, 9];
      r.dict = [1, 3];
      r.branchements = [1, 4];
      var ratFin = amiante ? ratN : 0;
      var diagFin = Math.max(ratFin, r.pemd ? r.pemd[1] : 0);
      if (amiante) r.retrait = [ratFin, 5];
      var curageDebut = Math.max(diagFin, 5);
      r.curage = [curageDebut, Math.ceil(p.surface / 1500)];
      var demolDebut = curageDebut + r.curage[1];
      if (amiante) {
        var desDebut = Math.max(demolDebut, ratFin + 5);
        r.desamiantage = [desDebut, Math.ceil(p.surface / 700)];
        demolDebut = desDebut + r.desamiantage[1];
      }
      var demolN = Math.ceil(p.surface / 1000);
      r.demolition = [demolDebut, demolN];
      r.tri = [demolDebut, demolN + 1];
      var fin = demolDebut + demolN + 1;
      if (p.usage === 'industriel') {
        r.depollution = [demolDebut + demolN, 2];
        fin = Math.max(fin, demolDebut + demolN + 2);
      }
      r.remise = [fin, p.surface > 3000 ? 2 : 1];
      return { lignes: r, total: fin + r.remise[1] };
    }

    function verificateur() {
      var outil = doc.querySelector('[data-amiante]');
      if (!outil) return;
      var form = outil.querySelector('[data-amiante-form]');
      var inconnu = outil.querySelector('[data-amiante-inconnu]');
      var mitoyen = outil.querySelector('[data-amiante-mitoyen]');
      var verdict = outil.querySelector('[data-amiante-verdict]');
      var verdictIcone = verdict.querySelector('use');
      var verdictTitre = outil.querySelector('[data-amiante-verdict-titre]');
      var verdictTexte = outil.querySelector('[data-amiante-verdict-texte]');
      var grille = outil.querySelector('[data-planning-grille]');
      var total = outil.querySelector('[data-planning-total]');
      var totalTexte = outil.querySelector('[data-planning-total-texte]');
      var lien = outil.querySelector('[data-amiante-lien]');
      var demarches = {};
      tableau(outil.querySelectorAll('[data-demarche]')).forEach(function (li) {
        var raison = doc.createElement('p');
        raison.className = 'demarche__raison';
        li.querySelector('.demarche__texte').appendChild(raison);
        demarches[li.getAttribute('data-demarche')] = { li: li, etat: li.querySelector('[data-demarche-etat]'), raison: raison };
      });
      form.addEventListener('submit', function (e) { e.preventDefault(); });

      var annee = reglage(outil.querySelector('[data-reglage="annee"]'), function () {
        if (inconnu.checked) inconnu.checked = false;
        maj();
      });
      var plancher = reglage(outil.querySelector('[data-reglage="plancher"]'), function () { maj(); });
      var usages = segments(outil.querySelector('[data-amiante-usage]').parentNode, 'data-amiante-usage', function () { maj(); });
      inconnu.addEventListener('change', function () { maj(); });
      mitoyen.addEventListener('change', function () { maj(); });

      /* Le calendrier : une ligne par étape, des barres qui glissent d'un réglage à l'autre */
      var entete = doc.createElement('div');
      entete.className = 'planning__ligne';
      grille.appendChild(entete);
      var rangees = {};
      LIGNES.forEach(function (l) {
        var ligne = doc.createElement('div');
        ligne.className = 'planning__ligne';
        ligne.innerHTML = '<div class="planning__nom">' + l[1] + '</div><div class="planning__rail"><span class="planning__barre planning__barre--' + l[2] + '"></span></div>';
        grille.appendChild(ligne);
        rangees[l[0]] = { ligne: ligne, barre: ligne.querySelector('.planning__barre'), nom: l[1] };
      });
      var semainesAffichees = 0;
      var premiere = true;

      function etat(cle, valeur, texte, raison) {
        var d = demarches[cle];
        if (!d) return;
        var change = d.li.getAttribute('data-etat') !== valeur || d.li.hidden;
        d.li.hidden = false;
        d.li.setAttribute('data-etat', valeur);
        d.etat.textContent = texte || ETATS[valeur];
        d.raison.textContent = raison || '';
        d.raison.hidden = !raison;
        if (change && !premiere) rejoue(d.li, 'est-apparue');
      }
      function cache(cle) { if (demarches[cle]) demarches[cle].li.hidden = true; }

      function maj() {
        var a = Math.round(annee.valeur());
        var inc = inconnu.checked;
        var S = plancher.valeur();
        var usage = usages.valeur() || 'logement';
        annee.bloc.classList.toggle('est-inactif', inc);

        var rat = inc || a < 1997 ? 'obligatoire' : a === 1997 ? 'verifier' : 'non';
        var titre, texte, ton, icone;
        if (rat === 'obligatoire') {
          ton = 'alerte'; icone = 'alerte';
          titre = 'Repérage amiante obligatoire';
          texte = inc
            ? 'Sans date de permis connue, le bâtiment est traité comme antérieur au 1er juillet 1997 : le repérage avant travaux s’impose'
            : 'Permis de ' + a + ', antérieur au 1er juillet 1997 : l’amiante doit être recherché avant tout travaux, et retiré par une entreprise certifiée s’il est présent';
        } else if (rat === 'verifier') {
          ton = 'ambre'; icone = 'info';
          titre = 'Date exacte du permis à vérifier';
          texte = 'Un permis délivré avant le 1er juillet 1997 impose le repérage amiante avant travaux, un permis plus récent en dispense en principe';
        } else {
          ton = 'ok'; icone = 'coche';
          titre = 'Repérage amiante en principe non exigé';
          texte = 'Permis de ' + a + ', postérieur au 1er juillet 1997 : gardez une copie du permis au dossier de consultation des entreprises';
        }
        var tonAvant = verdict.getAttribute('data-etat');
        verdict.setAttribute('data-etat', ton);
        verdictIcone.setAttribute('href', '#i-' + icone);
        verdictTitre.textContent = titre;
        verdictTexte.textContent = texte;
        if (tonAvant !== ton && !premiere) rejoue(verdict, 'est-change');

        etat('rat', rat, null, inc ? 'Date inconnue : prudence, le repérage s’impose'
          : rat === 'verifier' ? 'Permis de 1997 : tout dépend du jour de délivrance'
          : rat === 'obligatoire' ? 'Permis de ' + a + ', avant le 1er juillet 1997'
          : 'Permis de ' + a + ', après le 1er juillet 1997');
        if (rat === 'non') etat('retrait', 'non', null, 'Seulement si de l’amiante était découvert');
        else etat('retrait', 'condition', 'Si amiante', 'Seulement si le repérage trouve de l’amiante');

        var pemd;
        if (S > 1000) { pemd = 'obligatoire'; etat('pemd', 'obligatoire', null, texteSurface(S) + ', au delà du seuil de 1' + NBSP + '000' + NBSP + 'm²'); }
        else if (usage === 'industriel') { pemd = 'condition'; etat('pemd', 'condition', 'Selon l’activité', 'Exigé aussi si le bâtiment a accueilli des substances dangereuses'); }
        else { pemd = 'non'; etat('pemd', 'non', null, texteSurface(S) + ', sous le seuil de 1' + NBSP + '000' + NBSP + 'm²'); }

        etat('permis', 'commune', null, 'La mairie vous indique si votre secteur est concerné');
        etat('dict', 'obligatoire', null, 'Avant tout chantier, même sans réseau apparent');
        etat('branchements', 'obligatoire', null, 'Avant le curage, auprès de chaque concessionnaire');
        if (usage === 'industriel') etat('pollution', 'conseille', null, 'Usage industriel ou agricole'); else cache('pollution');
        if (inc || a < 1949) etat('plomb', 'conseille', null, inc ? 'Date inconnue : les peintures anciennes sont à surveiller' : 'Permis de ' + a + ', antérieur à 1949'); else cache('plomb');
        if (mitoyen.checked) etat('voisins', 'conseille', null, 'Bâtiment mitoyen'); else cache('voisins');

        var comptes = { obligatoire: 0, condition: 0, conseille: 0 };
        Object.keys(demarches).forEach(function (cle) {
          var li = demarches[cle].li;
          if (li.hidden) return;
          var e = li.getAttribute('data-etat');
          if (e === 'obligatoire') comptes.obligatoire++;
          else if (e === 'conseille') comptes.conseille++;
          else if (e !== 'non') comptes.condition++;
        });
        Object.keys(comptes).forEach(function (cle) {
          anime(outil.querySelector('[data-compte="' + cle + '"]'), comptes[cle], entier);
        });

        planning(planifie({ rat: rat, pemd: pemd, surface: S, usage: usage }), rat !== 'non');
        lien.href = 'estimer.html?travaux=demolition&surface=' + Math.round(S);
        premiere = false;
      }

      function planning(plan, amiante) {
        var n = Math.max(plan.total, 9);
        if (n !== semainesAffichees) {
          var h = '<div class="planning__entete">Semaine</div>';
          for (var i = 1; i <= n; i++) h += '<div class="planning__entete">' + i + '</div>';
          entete.innerHTML = h;
          grille.style.setProperty('--semaines', n);
          grille.toggleAttribute('data-long', n > 16);
          semainesAffichees = n;
        }
        var resume = [];
        LIGNES.forEach(function (l) {
          var r = rangees[l[0]];
          var p = plan.lignes[l[0]];
          r.ligne.hidden = !p;
          if (!p) return;
          r.barre.style.setProperty('--s', p[0]);
          r.barre.style.setProperty('--n', p[1]);
          resume.push(r.nom + (p[1] > 1 ? ' semaines ' + (p[0] + 1) + ' à ' + (p[0] + p[1]) : ' semaine ' + (p[0] + 1)));
        });
        anime(total, plan.total, entier);
        totalTexte.textContent = (amiante ? 'semaines du premier diagnostic au terrain libre, désamiantage compris' : 'semaines des premières démarches au terrain libre');
        grille.setAttribute('aria-label', 'Calendrier type de ' + plan.total + ' semaines : ' + resume.join(', '));
      }

      maj();
      if (!calme) {
        var vue = false;
        quandVisible(grille, function (visible) {
          if (!visible || vue) return;
          vue = true;
          tableau(grille.querySelectorAll('.planning__barre')).forEach(function (b, i) {
            b.style.setProperty('--d', (i * 0.06) + 's');
            b.classList.add('est-anime');
          });
        }, 0.3);
      }
    }

    /* 5. Frise des étapes */

    function frise() {
      var bloc = doc.querySelector('[data-frise]');
      if (!bloc) return;
      var onglets = tableau(bloc.querySelectorAll('[data-frise-onglet]'));
      var panneaux = tableau(bloc.querySelectorAll('[data-frise-panneau]'));
      var progres = bloc.querySelector('[data-frise-progres]');
      var lecture = bloc.querySelector('[data-frise-lecture]');
      var n = onglets.length;
      var actif = 0;
      var enLecture = !calme;
      var visible = false;
      var minuteur = 0;

      function montre(i, focus) {
        actif = (i + n) % n;
        onglets.forEach(function (o, k) {
          o.setAttribute('aria-selected', String(k === actif));
          o.tabIndex = k === actif ? 0 : -1;
          o.classList.toggle('est-passe', k < actif);
        });
        panneaux.forEach(function (p, k) { p.hidden = k !== actif; });
        rejoue(panneaux[actif], 'est-entrant');
        progres.style.width = (actif / (n - 1) * 100) + '%';
        if (focus) onglets[actif].focus();
        programme();
      }
      function programme() {
        clearTimeout(minuteur);
        if (enLecture && visible && !doc.hidden) minuteur = setTimeout(function () { montre(actif + 1); }, 6500);
      }
      function bouton() {
        lecture.querySelector('use').setAttribute('href', enLecture ? '#i-pause' : '#i-lecture');
        lecture.querySelector('span').textContent = enLecture ? 'Pause' : 'Lecture';
        lecture.setAttribute('aria-label', enLecture ? 'Mettre en pause le défilement des étapes' : 'Faire défiler les étapes');
      }
      function arrete() { enLecture = false; bouton(); programme(); }

      onglets.forEach(function (o, k) {
        o.addEventListener('click', function () { arrete(); montre(k); });
        o.addEventListener('keydown', function (e) {
          var cible = { ArrowRight: actif + 1, ArrowLeft: actif - 1, Home: 0, End: n - 1 }[e.key];
          if (cible === undefined) return;
          e.preventDefault();
          arrete();
          montre(cible, true);
        });
      });
      bloc.querySelector('[data-frise-prec]').addEventListener('click', function () { arrete(); montre(actif - 1); });
      bloc.querySelector('[data-frise-suiv]').addEventListener('click', function () { arrete(); montre(actif + 1); });
      lecture.addEventListener('click', function () {
        enLecture = !enLecture;
        bouton();
        if (enLecture) montre(actif + 1); else programme();
      });
      bloc.addEventListener('focusin', function (e) {
        if (e.target !== lecture && enLecture) { clearTimeout(minuteur); }
      });
      doc.addEventListener('visibilitychange', programme);
      quandVisible(bloc, function (v) { visible = v; programme(); }, 0.35);

      bloc.classList.add('est-prete');
      bouton();
      montre(0);
    }

    /* 6. Film du chantier */

    function film() {
      tableau(doc.querySelectorAll('[data-film]')).forEach(function (bloc) {
        var video = bloc.querySelector('[data-film-video]');
        var bouton = bloc.querySelector('[data-film-lecture]');
        if (!video || !bouton) return;
        bouton.addEventListener('click', function () {
          video.controls = true;
          bloc.classList.add('est-lance');
          var essai = video.play();
          if (essai && essai.catch) essai.catch(function () {});
          video.focus();
        });
      });
    }

    /* 7. Matériaux recyclés */

    var PALETTES = {
      beton: ['#cbc7be', '#b7b2a8', '#a49f95', '#918c83', '#dad6cd', '#7e7a72', '#bfb5a5'],
      mixte: ['#c4bfb5', '#aaa59a', '#918c82', '#a85b4b', '#bb725e', '#8e4d40', '#d0c9bb', '#78746c'],
      sable: ['#d8d1c1', '#c8c0ae', '#b9b1a0', '#e5dfd2', '#aaa293'],
      enrobe: ['#2f3134', '#3b3e42', '#484b50', '#25272b', '#56595e', '#8c8981', '#6e6b65']
    };
    var FONDS = { beton: '#8d887f', mixte: '#86786c', sable: '#b3ab9a', enrobe: '#1f2124' };
    function hache(s) {
      var h = 2166136261;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    }
    function hasard(graine) {
      return function () {
        graine = graine + 0x6D2B79F5 | 0;
        var t = Math.imul(graine ^ graine >>> 15, 1 | graine);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    function echantillon(li) {
      var cadre = li.querySelector('.materiau__echantillon');
      if (!cadre) return;
      var min = parseFloat(li.getAttribute('data-min')) || 0;
      var max = parseFloat(li.getAttribute('data-max')) || 20;
      var teinte = li.getAttribute('data-teinte');
      var couleurs = PALETTES[teinte] || PALETTES.beton;
      var r = hasard(hache(li.getAttribute('data-materiau') || 'gcm'));
      var W = 160, H = 100;
      var grains = [];
      var aire = 0;
      while (aire < W * H * 2.4 && grains.length < 1800) {
        var u = r();
        var mm = min === 0 ? max * Math.pow(u, 2.4) : min + (max - min) * u;
        var d = 1 + Math.pow(Math.max(mm, 0.3), 0.62) * 1.9;
        grains.push({ x: r() * (W + d) - d / 2, y: r() * (H + d) - d / 2, d: d, c: couleurs[Math.floor(r() * couleurs.length)], a: r() * Math.PI * 2, k: 5 + Math.floor(r() * 4), e: 0.72 + r() * 0.3 });
        aire += d * d * 0.62;
      }
      grains.sort(function (a, b) { return a.d - b.d; });
      var h = '<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
        '<rect width="160" height="100" fill="' + (FONDS[teinte] || FONDS.beton) + '"/>';
      grains.forEach(function (g) {
        if (g.d < 3.2) {
          h += '<circle cx="' + g.x.toFixed(1) + '" cy="' + g.y.toFixed(1) + '" r="' + (g.d / 2).toFixed(2) + '" fill="' + g.c + '"/>';
          return;
        }
        var pts = [];
        for (var i = 0; i < g.k; i++) {
          var angle = g.a + i / g.k * Math.PI * 2 + (r() - 0.5) * 0.7;
          var rayon = g.d / 2 * (0.55 + r() * 0.45);
          pts.push((g.x + Math.cos(angle) * rayon).toFixed(1) + ',' + (g.y + Math.sin(angle) * rayon * g.e).toFixed(1));
        }
        var p = pts.join(' ');
        h += '<polygon points="' + p + '" fill="rgba(0,0,0,.26)" transform="translate(.8 1.3)"/>';
        h += '<polygon points="' + p + '" fill="' + g.c + '" stroke="rgba(0,0,0,.16)" stroke-width=".5"/>';
      });
      cadre.innerHTML = h + '</svg>';
    }

    function materiaux() {
      var grille = doc.querySelector('[data-materiaux]');
      var outil = doc.querySelector('[data-quantites]');
      if (grille) tableau(grille.querySelectorAll('.materiau')).forEach(echantillon);
      if (!outil) return;
      var cartes = grille ? tableau(grille.querySelectorAll('.materiau')) : [];
      var choix = outil.querySelector('[data-quantites-materiau]');
      var flotte = outil.querySelector('[data-quantites-flotte]');
      var courriel = outil.querySelector('[data-quantites-courriel]');
      var catalogue = {};
      cartes.forEach(function (li) {
        catalogue[li.getAttribute('data-materiau')] = {
          li: li,
          nom: li.querySelector('.materiau__nom').textContent + ' ' + li.querySelector('.materiau__coupure').textContent,
          densite: parseFloat(li.getAttribute('data-densite')),
          epaisseur: parseFloat(li.getAttribute('data-epaisseur'))
        };
      });
      var R = {};
      var mode = 'dimensions';
      tableau(outil.querySelectorAll('[data-reglage]')).forEach(function (bloc) {
        R[bloc.getAttribute('data-reglage')] = reglage(bloc, function () { calcule(); });
      });
      var pour = tableau(outil.querySelectorAll('[data-quantites-pour]'));
      segments(outil.querySelector('.outil__tete .segments'), 'data-quantites-mode', function (v, avant) {
        if (v === avant) return;
        if (v === 'surface') R.surface.regle(R.longueur.valeur() * R.largeur.valeur(), 'mode', true);
        mode = v;
        pour.forEach(function (b) { b.hidden = b.getAttribute('data-quantites-pour') !== mode; });
        calcule();
      });

      function marque(cle) {
        cartes.forEach(function (li) { li.classList.toggle('est-choisi', li.getAttribute('data-materiau') === cle); });
      }
      choix.addEventListener('change', function () { marque(choix.value); calcule(); });
      if (grille) {
        cartes.forEach(function (li) {
          var b = li.querySelector('[data-materiau-choisir]');
          var m = catalogue[li.getAttribute('data-materiau')];
          if (b && m) b.setAttribute('aria-label', 'Calculer les quantités de ' + m.nom.toLowerCase());
        });
        grille.addEventListener('click', function (e) {
          var b = e.target.closest('[data-materiau-choisir]');
          if (!b) return;
          var cle = b.closest('.materiau').getAttribute('data-materiau');
          var m = catalogue[cle];
          choix.value = cle;
          marque(cle);
          if (m && m.epaisseur) R.epaisseur.regle(m.epaisseur, 'materiau', true);
          calcule();
          outil.scrollIntoView({ behavior: calme ? 'auto' : 'smooth', block: 'start' });
          choix.focus({ preventScroll: true });
        });
      }

      var nbCamions = 0;
      function camions(n, partiel) {
        var visibles = Math.min(n, 24);
        var icones = tableau(flotte.querySelectorAll('.icone'));
        var reste = flotte.querySelector('.quantites__reste');
        if (reste) reste.remove();
        for (var i = icones.length - 1; i >= visibles; i--) icones[i].remove();
        for (var j = icones.length; j < visibles; j++) {
          flotte.insertAdjacentHTML('beforeend', G.icone('camion'));
          var nouveau = flotte.lastElementChild;
          if (!calme && nbCamions) {
            nouveau.classList.add('est-nouveau');
            nouveau.style.setProperty('--d', ((j - icones.length) * 0.04) + 's');
          }
        }
        tableau(flotte.querySelectorAll('.icone')).forEach(function (ic, k) {
          ic.style.opacity = (partiel && k === n - 1 && n <= 24) ? '.45' : '';
        });
        if (n > 24) flotte.insertAdjacentHTML('beforeend', '<span class="quantites__reste">et ' + (n - 24) + ' de plus</span>');
        nbCamions = n;
      }

      function calcule() {
        var m = catalogue[choix.value] || catalogue[Object.keys(catalogue)[0]];
        var L = R.longueur.valeur();
        var l = R.largeur.valeur();
        var surface = mode === 'dimensions' ? L * l : R.surface.valeur();
        var e = R.epaisseur.valeur();
        var V = surface * e / 100;
        var T = arrondiTonnes(V * m.densite);
        var n = Math.max(1, Math.ceil(T / 28 - 1e-9));
        var dernier = T - (n - 1) * 28;
        var partiel = dernier < 27.5;
        anime(outil.querySelector('[data-sortie="q-volume"]'), V, texteVolume);
        anime(outil.querySelector('[data-sortie="q-tonnes"]'), T, texteTonnes);
        anime(outil.querySelector('[data-sortie="q-camions"]'), n, entier);
        var detail = n > 1 ? 'semi remorques de 28' + NBSP + 't' : 'semi remorque de 28' + NBSP + 't';
        if (partiel) detail += n > 1 ? ', la dernière chargée à ' + texteTonnes(dernier) : ', chargée à ' + texteTonnes(dernier);
        outil.querySelector('[data-sortie="q-camions-texte"]').textContent = detail;
        camions(n, partiel);
        var co2 = T * 5;
        anime(outil.querySelector('[data-sortie="q-co2"]'), co2, function (x) {
          return x < 1000 ? unite(G.nombre(x < 100 ? Math.round(x) : Math.round(x / 10) * 10), 'kg') : unite(G.nombre(x / 1000, x < 10000 ? 1 : 0), 't');
        });
        anime(outil.querySelector('[data-sortie="q-voiture"]'), co2 / 0.2, function (x) {
          var km = x < 1000 ? Math.round(x / 10) * 10 : Math.round(x / 100) * 100;
          return 'l’équivalent de ' + unite(G.nombre(km), 'km') + ' en voiture';
        });
        anime(outil.querySelector('[data-sortie="q-preserve"]'), T, texteTonnes);

        var espace = function (t) { return t.replace(/\u00a0/g, ' '); };
        var lignes = [
          'Bonjour,',
          '',
          'Je souhaite un prix pour : ' + m.nom,
          'Quantité estimée : ' + espace(texteTonnes(T)) + ', soit ' + espace(texteVolume(V)) + ' en place',
          'Surface : ' + espace(texteSurface(surface)) + (mode === 'dimensions' ? ' (' + G.nombre(L, L % 1 ? 1 : 0) + ' m sur ' + G.nombre(l, l % 1 ? 1 : 0) + ' m)' : '') + ', épaisseur compactée de ' + e + ' cm',
          'Enlèvement à la plateforme ou livraison : ',
          'Commune du chantier : ',
          'Date souhaitée : ',
          '',
          'Merci de me recontacter'
        ];
        courriel.href = 'mailto:gcmtp@gcmtp.fr?subject=' + encodeURIComponent('Demande de prix : ' + m.nom) + '&body=' + encodeURIComponent(lignes.join('\r\n'));
      }
      marque(choix.value);
      calcule();
    }

    /* 8. Location d'engins */

    var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    function deux(n) { return (n < 10 ? '0' : '') + n; }
    function iso(d) { return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
    function lireDate(v) {
      var m = /^(\d{4})\D(\d{2})\D(\d{2})$/.exec(v || '');
      return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    }
    function quantieme(d) { return d.getDate() === 1 ? '1er' : String(d.getDate()); }
    function periode(a, b, annee) {
      var fin = JOURS[b.getDay()] + ' ' + quantieme(b) + ' ' + MOIS[b.getMonth()] + (annee ? ' ' + b.getFullYear() : '');
      if (a.getTime() === b.getTime()) return 'le ' + fin;
      var memeMois = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
      var debut = JOURS[a.getDay()] + ' ' + quantieme(a) + (memeMois ? '' : ' ' + MOIS[a.getMonth()] + (annee || a.getFullYear() !== b.getFullYear() ? ' ' + a.getFullYear() : ''));
      return 'du ' + debut + ' au ' + fin;
    }
    function joursOuvres(a, b) {
      var n = 0;
      var d = new Date(a.getTime());
      while (d <= b && n < 400) {
        var j = d.getDay();
        if (j !== 0 && j !== 6) n++;
        d.setDate(d.getDate() + 1);
      }
      return n;
    }

    function location() {
      var grille = doc.querySelector('[data-location-grille]');
      if (!grille) return;
      var engins = tableau(grille.querySelectorAll('.engin:not([data-location-sur-mesure])'));
      var surMesure = grille.querySelector('[data-location-sur-mesure]');
      var barre = doc.querySelector('.location__barre');
      var statut = doc.createElement('p');
      statut.className = 'sr';
      statut.setAttribute('aria-live', 'polite');
      if (barre) barre.appendChild(statut);

      /* La carte sur mesure comble toujours la dernière rangée, quel que soit le filtre */
      function ajusteSurMesure() {
        if (!surMesure) return;
        var colonnes = getComputedStyle(grille).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
        var visibles = engins.filter(function (e) { return !e.hidden; }).length;
        var reste = visibles % colonnes;
        var largeur = reste ? colonnes - reste : colonnes;
        surMesure.style.gridColumn = 'span ' + largeur;
        surMesure.setAttribute('data-largeur', largeur === 1 ? 'etroite' : largeur === colonnes && colonnes > 2 ? 'pleine' : 'double');
      }
      ajusteSurMesure();
      var attente = 0;
      window.addEventListener('resize', function () {
        clearTimeout(attente);
        attente = setTimeout(ajusteSurMesure, 120);
      });

      segments(doc.querySelector('[data-location-filtres]'), 'data-famille', function (f, avant) {
        if (f === avant) return;
        var k = 0;
        engins.forEach(function (e) {
          var garde = f === 'tous' || e.getAttribute('data-famille') === f;
          e.hidden = !garde;
          if (garde && !calme) {
            e.style.setProperty('--d', (k * 0.045) + 's');
            rejoue(e, 'est-entrant');
          }
          if (garde) k++;
        });
        ajusteSurMesure();
        if (surMesure && !calme) {
          surMesure.style.setProperty('--d', (k * 0.045) + 's');
          rejoue(surMesure, 'est-entrant');
        }
        statut.textContent = k + (k > 1 ? ' engins affichés' : ' engin affiché');
      });

      var fenetre = null;
      grille.addEventListener('click', function (e) {
        var b = e.target.closest('[data-engin-ouvrir]');
        if (b) ouvreFiche(b.closest('.engin'));
      });

      function ouvreFiche(engin) {
        var nom = engin.querySelector('.engin__nom').textContent;
        var classe = engin.querySelector('.engin__classe').textContent;
        var dessin = engin.querySelector('.engin__dessin use').getAttribute('href');
        var fiche = engin.querySelector('[data-engin-fiche]');
        var impose = engin.getAttribute('data-conducteur') === 'impose';
        var caces = '';
        tableau(fiche.querySelectorAll('dt')).forEach(function (dt) {
          if (/^Sans conducteur/.test(dt.textContent) && dt.nextElementSibling) caces = dt.nextElementSibling.textContent;
        });
        var lundi = new Date();
        lundi.setHours(0, 0, 0, 0);
        var aujourdhui = new Date(lundi.getTime());
        lundi.setDate(lundi.getDate() + ((8 - lundi.getDay()) % 7 || 7));
        var vendredi = new Date(lundi.getTime());
        vendredi.setDate(vendredi.getDate() + 4);

        var contenu =
          '<div class="fiche__haut">' +
            '<div class="fiche__visuel"><svg class="engin__dessin" viewBox="0 0 120 72" aria-hidden="true"><use href="' + dessin + '"/></svg><span class="fiche__classe">' + classe + '</span></div>' +
            '<div class="fiche__infos">' + fiche.innerHTML + '</div>' +
          '</div>' +
          '<form class="fiche__resa formulaire" novalidate>' +
            '<p class="fiche__resa-titre">Demande de réservation</p>' +
            '<div class="formulaire__ligne">' +
              '<div class="champ"><label class="champ__label" for="resa-debut">Premier jour</label><input id="resa-debut" type="date" required min="' + iso(aujourdhui) + '" value="' + iso(lundi) + '"></div>' +
              '<div class="champ"><label class="champ__label" for="resa-fin">Dernier jour</label><input id="resa-fin" type="date" required min="' + iso(lundi) + '" value="' + iso(vendredi) + '"></div>' +
            '</div>' +
            '<p class="fiche__duree" data-resa-duree aria-live="polite"></p>' +
            '<fieldset class="fiche__choix">' +
              '<legend class="champ__label">Conduite</legend>' +
              '<label class="choix"><input type="radio" name="resa-conducteur" value="avec" checked><span class="choix__boite">Avec conducteur</span></label>' +
              '<label class="choix"><input type="radio" name="resa-conducteur" value="sans"' + (impose ? ' disabled' : '') + '><span class="choix__boite">Sans conducteur</span></label>' +
            '</fieldset>' +
            (impose ? '<p class="fiche__note">Cet engin se loue avec son conducteur ou son opérateur</p>' : '') +
            '<div class="formulaire__ligne">' +
              '<div class="champ"><label class="champ__label" for="resa-commune">Commune du chantier</label><input id="resa-commune" type="text" autocomplete="address-level2" required></div>' +
              '<div class="champ"><label class="champ__label" for="resa-telephone">Téléphone</label><input id="resa-telephone" type="tel" autocomplete="tel" required></div>' +
            '</div>' +
            '<div class="formulaire__ligne">' +
              '<div class="champ"><label class="champ__label" for="resa-nom">Nom</label><input id="resa-nom" type="text" autocomplete="name" required></div>' +
              '<div class="champ"><label class="champ__label" for="resa-societe">Société<span>facultatif</span></label><input id="resa-societe" type="text" autocomplete="organization"></div>' +
            '</div>' +
            '<div class="champ"><label class="champ__label" for="resa-message">Précisions<span>facultatif</span></label><textarea id="resa-message" rows="3"></textarea></div>' +
            '<p class="fiche__erreur" id="resa-erreur" data-resa-erreur role="alert" hidden></p>' +
            '<div class="fiche__ok" data-resa-ok hidden>' + G.icone('coche') + '<p>Votre demande est prête dans votre messagerie : il ne reste qu’à l’envoyer, nous vous rappelons pour confirmer la disponibilité et le prix</p></div>' +
            '<div class="boutons"><button class="bouton" type="submit">Préparer ma demande' + G.icone('fleche', 'icone--fleche') + '</button></div>' +
            '<p class="fiche__note">Votre messagerie s’ouvre avec la demande prête, il ne reste qu’à l’envoyer</p>' +
          '</form>';

        if (fenetre) fenetre.remove();
        fenetre = G.fenetre('location-fiche', nom, contenu, 'location-fenetre');
        var form = fenetre.querySelector('form');
        var debut = form.querySelector('#resa-debut');
        var fin = form.querySelector('#resa-fin');
        var duree = form.querySelector('[data-resa-duree]');
        var erreur = form.querySelector('[data-resa-erreur]');
        var ok = form.querySelector('[data-resa-ok]');

        function dates() {
          var a = lireDate(debut.value);
          var b = lireDate(fin.value);
          if (a) fin.min = iso(a);
          if (!a || !b) { duree.textContent = 'Choisissez le premier et le dernier jour de location'; return null; }
          if (b < a) { duree.textContent = 'Le dernier jour précède le premier'; return null; }
          var j = joursOuvres(a, b);
          duree.innerHTML = '<strong>' + (j ? j + (j > 1 ? ' jours ouvrés' : ' jour ouvré') : 'Aucun jour ouvré') + '</strong>, ' + periode(a, b);
          return { a: a, b: b, jours: j };
        }
        debut.addEventListener('change', function () {
          var a = lireDate(debut.value);
          var b = lireDate(fin.value);
          if (a && b && b < a) fin.value = debut.value;
          dates();
        });
        fin.addEventListener('change', dates);
        dates();

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var d = dates();
          var champ = function (id) { return form.querySelector('#' + id).value.trim(); };
          var message = '';
          var cible = '';
          if (!d) { message = 'Indiquez le premier et le dernier jour, dans l’ordre'; cible = 'resa-debut'; }
          else if (!champ('resa-commune')) { message = 'Indiquez la commune du chantier'; cible = 'resa-commune'; }
          else if (!champ('resa-nom') || !champ('resa-telephone')) {
            message = 'Indiquez votre nom et un téléphone pour être rappelé';
            cible = champ('resa-nom') ? 'resa-telephone' : 'resa-nom';
          }
          tableau(form.querySelectorAll('[aria-invalid]')).forEach(function (c) { c.removeAttribute('aria-invalid'); });
          erreur.textContent = message;
          erreur.hidden = !message;
          if (message) {
            ok.hidden = true;
            var champFaux = form.querySelector('#' + cible);
            if (champFaux) {
              champFaux.setAttribute('aria-invalid', 'true');
              champFaux.setAttribute('aria-describedby', 'resa-erreur');
              champFaux.focus();
            }
            return;
          }
          var sans = form.querySelector('input[name="resa-conducteur"]:checked').value === 'sans';
          var lignes = [
            'Bonjour,',
            '',
            'Je souhaite louer l’engin suivant : ' + nom + ' (' + classe + ')',
            'Période : ' + periode(d.a, d.b, true) + ', soit ' + d.jours + (d.jours > 1 ? ' jours ouvrés' : ' jour ouvré'),
            'Conduite : ' + (sans ? 'sans conducteur' + (caces ? ', ' + caces : '') : 'avec conducteur'),
            'Chantier : ' + champ('resa-commune'),
            'Nom : ' + champ('resa-nom')
          ];
          if (champ('resa-societe')) lignes.push('Société : ' + champ('resa-societe'));
          lignes.push('Téléphone : ' + champ('resa-telephone'));
          if (champ('resa-message')) lignes.push('Précisions : ' + champ('resa-message'));
          lignes.push('', 'Merci de me confirmer la disponibilité et le prix');
          ok.hidden = false;
          window.location.href = 'mailto:gcmtp@gcmtp.fr?subject=' + encodeURIComponent('Demande de location : ' + nom) + '&body=' + encodeURIComponent(lignes.join('\r\n'));
        });

        void fenetre.offsetWidth;
        G.ouvrir(fenetre);
      }
    }

    sommaire();
    calculateur();
    verificateur();
    frise();
    film();
    materiaux();
    location();
  }

  if (window.GCM) demarrer();
  else document.addEventListener('gcm:pret', demarrer, { once: true });
})();
