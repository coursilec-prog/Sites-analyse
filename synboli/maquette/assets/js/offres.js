/* Synboli, visuels des pages Perform et Discover (chargé après le pied, avec defer)

   1. Outils
   2. Perform : plan d'essais (data-plan). Une petite régression par processus gaussien, calculée ici, apprend les essais déjà connus,
      prédit tous les autres, puis choisit un par un ceux qui promettent un bon résultat ou qui apprennent le plus
      Choisir un essai le mène : son résultat rejoint les données et le plan est recalculé
      Le plan se montre en trois dimensions (offres3d.js, qui lit racine.synboliPlan) ; la grille de boutons reste pour le clavier,
      et redevient visible quand WebGL manque

   Les essais et leurs résultats sont inventés : le visuel montre un principe, jamais une performance
   Aucun texte visible n'est écrit ici : tout vient du HTML. Avec ?capture=1 ou en mouvement réduit, l'état final est posé tout de suite */
(function () {
  'use strict';

  /* 1. Outils */

  var doc = document;
  var S = window.Synboli || {};
  var calme = doc.documentElement.classList.contains('capture') || !!S.capture || !!S.reduit ||
    !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function tous(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function remplir(modele, v) { return String(modele || '').replace(/\{(\w+)\}/g, function (m, c) { return v[c] != null ? v[c] : ''; }); }

  /* appelle fn une fois, quand l'élément est à l'écran et que l'entrée de la page est finie */
  function quandVisible(el, fn) {
    function armer() {
      if (!('IntersectionObserver' in window)) { fn(); return; }
      var io = new IntersectionObserver(function (e) {
        if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); fn(); }
      }, { threshold: .3 });
      io.observe(el);
    }
    var M = window.SynboliMotion;
    if (M && typeof M.surPret === 'function') M.surPret(armer); else armer();
  }

  /* 2. Plan d'essais */

  function plan(racine) {
    var COLS = 12, LIGNES = 8, N = COLS * LIGNES, MAX = 24;
    var DEPART = [2, 9, 19, 24, 33, 42, 50, 59, 64, 77, 82, 91];
    var grille = racine.querySelector('[data-plan-grille]');
    var budget = racine.querySelector('[data-plan-budget]');
    var valeur = racine.querySelector('[data-plan-valeur]');
    var lecture = racine.querySelector('[data-plan-lecture]');
    var reprise = racine.querySelector('[data-plan-reprise]');
    if (!grille || !budget) return;
    var comptes = {}, textes = {};
    tous('[data-plan-compte]', racine).forEach(function (e) { comptes[e.getAttribute('data-plan-compte')] = e; });
    tous('[data-plan-textes] > [data-cas]', racine).forEach(function (e) { textes[e.getAttribute('data-cas')] = e.textContent.trim(); });

    function pos(i) { return [(i % COLS) / (COLS - 1), (LIGNES - 1 - Math.floor(i / COLS)) / (LIGNES - 1) * .66]; }
    function cloche(p, x, y, l) { var dx = p[0] - x, dy = p[1] - y; return Math.exp(-(dx * dx + dy * dy) / (2 * l * l)); }
    /* le « vrai » résultat de chaque essai, que le modèle ne connaît pas */
    function resultat(i) { var p = pos(i); return .12 + .8 * cloche(p, .7, .47, .16) + .5 * cloche(p, .2, .16, .13) - .12 * cloche(p, .45, .3, .1); }
    function noyau(a, b) { return cloche(pos(a), pos(b)[0], pos(b)[1], .165); }

    var connus, resultats, moyenne, doute, ordre, joues = 0;

    /* Apprentissage : ajoute les essais connus un à un (mise à jour du rang un), donne une moyenne et un doute par case */
    function apprendre() {
      var i, j, k, cov = [], m = [], base = .3;
      for (i = 0; i < N; i++) { cov[i] = []; m[i] = base; for (j = 0; j < N; j++) cov[i][j] = noyau(i, j); }
      function observer(c, y) {
        var v = cov[c][c] + .003, e = y - m[c], col = cov.map(function (l) { return l[c]; });
        for (i = 0; i < N; i++) { m[i] += col[i] * e / v; for (j = 0; j < N; j++) cov[i][j] -= col[i] * col[j] / v; }
      }
      connus.forEach(function (c) { observer(c, resultats[c]); });
      moyenne = m.slice();
      doute = moyenne.map(function (_, n) { return Math.sqrt(Math.max(0, cov[n][n])); });
      /* choix successifs : chaque essai retenu est supposé conforme à la prédiction, ce qui éloigne le suivant */
      ordre = [];
      while (ordre.length < MAX) {
        var mieux = -1, score = -Infinity;
        for (k = 0; k < N; k++) {
          if (connus.indexOf(k) >= 0 || ordre.indexOf(k) >= 0) continue;
          var s = m[k] + .62 * Math.sqrt(Math.max(0, cov[k][k]));
          if (s > score) { score = s; mieux = k; }
        }
        if (mieux < 0) break;
        ordre.push(mieux);
        observer(mieux, m[mieux]);
      }
    }

    /* Cases : boutons dans un groupe, une seule dans l'ordre de tabulation, flèches pour se déplacer */
    var cases = [], active = 0, i;
    var fragment = doc.createDocumentFragment();
    for (i = 0; i < N; i++) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'per-case';
      b.tabIndex = -1;
      fragment.appendChild(b);
      cases.push(b);
    }
    grille.appendChild(fragment);

    function cas(i) {
      if (connus.indexOf(i) >= 0) return 'connu';
      var rang = ordre.indexOf(i);
      if (rang >= 0 && rang < +budget.value) return moyenne[i] >= .5 ? 'prometteur' : 'instructif';
      if (moyenne[i] < .3 && doute[i] < .75) return 'faible';
      if (doute[i] < .5) return 'proche';
      return 'attente';
    }

    function dessiner(origine) {
      var k = +budget.value, min = Math.min.apply(null, moyenne), max = Math.max.apply(null, moyenne);
      cases.forEach(function (c, i) {
        var connu = connus.indexOf(i) >= 0, rang = ordre.indexOf(i);
        c.classList.toggle('est-connu', connu);
        c.classList.toggle('est-lance', !connu && rang >= 0 && rang < k);
        c.style.setProperty('--p', ((moyenne[i] - min) / (max - min || 1)).toFixed(2));
        var retard = 0;
        if (origine != null && !calme) {
          var dx = i % COLS - origine % COLS, dy = Math.floor(i / COLS) - Math.floor(origine / COLS);
          retard = Math.sqrt(dx * dx + dy * dy) * .035;
        }
        c.style.setProperty('--t', retard.toFixed(3) + 's');
        c.setAttribute('aria-label', remplir(grille.getAttribute('data-modele'), { n: i + 1, texte: textes[cas(i)] }));
        if (connu) c.setAttribute('aria-disabled', 'true'); else c.removeAttribute('aria-disabled');
      });
      var passer = N - connus.length - k;
      comptes.lancer.textContent = k;
      comptes.passer.textContent = passer;
      comptes.connu.textContent = connus.length;
      valeur.textContent = k;
      budget.setAttribute('aria-valuetext', remplir(budget.getAttribute('data-modele'), { n: k, m: passer }));
      budget.style.setProperty('--rempli', (k - budget.min) / (budget.max - budget.min) * 100 + '%');
    }

    /* ce que lit la scène en trois dimensions : 0 à écarter, 1 à mener, 2 déjà connu ; force de 0 à 1 selon le résultat attendu */
    var abonnes = [], lue = null;
    function prevenir(quoi, i) { abonnes.forEach(function (f) { f(quoi, i); }); }
    racine.synboliPlan = {
      etat: function () {
        var k = +budget.value, choisis = ordre.slice(0, k).map(function (n) { return moyenne[n]; });
        var min = Math.min.apply(null, choisis), max = Math.max.apply(null, choisis);
        return {
          etats: cases.map(function (_, n) { var r = ordre.indexOf(n); return connus.indexOf(n) >= 0 ? 2 : r >= 0 && r < k ? 1 : 0; }),
          forces: moyenne.map(function (m) { return Math.max(0, Math.min(1, (m - min) / (max - min || 1))); })
        };
      },
      rang: function (n) { return ordre.indexOf(n); },
      lire: lire,
      lancer: function (n) { focaliser(n, false); lancer(n); },
      ecouter: function (f) { abonnes.push(f); return function () { abonnes = abonnes.filter(function (x) { return x !== f; }); }; }
    };

    function dire(nom) { lecture.textContent = textes[nom]; }
    function lire(i) {
      if (i === lue) return;
      lue = i;
      cases.forEach(function (c, n) { c.classList.toggle('est-lue', n === i); });
      dire(i == null ? 'repos' : cas(i));
      prevenir('lue', i);
    }
    function focaliser(i, bouger) {
      cases[active].tabIndex = -1;
      active = i;
      cases[active].tabIndex = 0;
      if (bouger) cases[active].focus();
    }

    function lancer(i) {
      if (connus.indexOf(i) >= 0) return;
      finir();
      connus.push(i);
      resultats[i] = resultat(i);
      joues += 1;
      apprendre();
      dessiner(i);
      lire(null);
      dire('ajoute');
      reprise.hidden = false;
      /* il reste toujours assez d'essais possibles pour le curseur */
      if (N - connus.length <= MAX) reprendre(); else prevenir('lance', i);
    }
    function reprendre() {
      connus = DEPART.slice();
      resultats = {};
      connus.forEach(function (c) { resultats[c] = resultat(c); });
      joues = 0;
      apprendre();
      dessiner(null);
      lire(null);
      dire('repos');
      reprise.hidden = true;
      prevenir('budget');
    }

    grille.addEventListener('click', function (e) {
      var i = cases.indexOf(e.target);
      if (i < 0) return;
      focaliser(i, false);
      lancer(i);
    });
    grille.addEventListener('pointerover', function (e) {
      var i = cases.indexOf(e.target);
      if (i >= 0 && e.pointerType === 'mouse') lire(i);
    });
    grille.addEventListener('pointerleave', function () { if (!grille.contains(doc.activeElement) || !doc.activeElement.matches(':focus-visible')) lire(null); });
    grille.addEventListener('focusin', function (e) { var i = cases.indexOf(e.target); if (i >= 0 && e.target.matches(':focus-visible')) lire(i); });
    grille.addEventListener('focusout', function (e) { if (!grille.contains(e.relatedTarget)) lire(null); });
    grille.addEventListener('keydown', function (e) {
      var c = active % COLS, l = Math.floor(active / COLS);
      if (e.key === 'ArrowRight') c = Math.min(COLS - 1, c + 1);
      else if (e.key === 'ArrowLeft') c = Math.max(0, c - 1);
      else if (e.key === 'ArrowDown') l = Math.min(LIGNES - 1, l + 1);
      else if (e.key === 'ArrowUp') l = Math.max(0, l - 1);
      else if (e.key === 'Home') c = 0;
      else if (e.key === 'End') c = COLS - 1;
      else return;
      e.preventDefault();
      focaliser(l * COLS + c, true);
    });
    budget.addEventListener('input', function () { finir(); dessiner(null); prevenir('budget'); });
    reprise.addEventListener('click', function () { reprendre(); budget.focus({ preventScroll: true }); });

    /* Entrée : les données seules, puis la prédiction qui se propage, puis la décision */
    var minuteries = [];
    function finir() {
      minuteries.forEach(clearTimeout);
      minuteries = [];
      grille.setAttribute('data-phase', '2');
    }
    grille.setAttribute('data-phase', calme ? '2' : '0');
    budget.value = budget.defaultValue;
    reprendre();
    focaliser(ordre[0], false);
    if (calme) return;
    quandVisible(racine, function () {
      if (grille.getAttribute('data-phase') !== '0') return;
      dessiner(DEPART[4]);
      minuteries.push(setTimeout(function () { grille.setAttribute('data-phase', '1'); }, 500));
      minuteries.push(setTimeout(function () {
        ordre.forEach(function (n, r) { cases[n].style.setProperty('--t', (r * .045).toFixed(3) + 's'); });
        grille.setAttribute('data-phase', '2');
      }, 1900));
    });
  }

  tous('[data-plan]').forEach(plan);
})();
