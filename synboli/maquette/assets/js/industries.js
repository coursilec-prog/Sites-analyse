/* Synboli, pages d'industrie : applications en accordéon (téléphone) ou en liste et détail (dès 900 px)
   Balisage : <div class="ind-apps" data-ind-apps> puis, pour chaque application,
   <h3 class="ind-app__tete"><button class="ind-app__bouton" aria-expanded aria-controls="app-ID"> et <div class="ind-app__panneau" id="app-ID" role="region">
   Sans script, toutes les fiches restent ouvertes. Une seule fiche ouverte à la fois ; sur ordinateur, il y en a toujours une.
   Clavier : flèches haut et bas, Début, Fin passent d'une application à l'autre (et l'ouvrent sur ordinateur).
   L'adresse garde l'application ouverte (#app-ID), ce qui permet de la partager. Aucun texte visible ici.
   À chaque choix, document émet « synboli:usage » (detail : l'identifiant de la fiche, vide si tout est replié) : la scène 3D suit (matiere3d.js) */
(function () {
  'use strict';

  function demarrer() {
    var S = window.Synboli || {};
    var large = window.matchMedia('(min-width: 900px)');
    var blocs = [];

    Array.prototype.forEach.call(document.querySelectorAll('[data-ind-apps]'), function (bloc) {
      var b = monter(bloc);
      if (b) blocs.push(b);
    });

    function monter(bloc) {
      var boutons = Array.prototype.slice.call(bloc.querySelectorAll('.ind-app__bouton'));
      var panneaux = boutons.map(function (b) { return document.getElementById(b.getAttribute('aria-controls')); });
      if (!boutons.length || panneaux.indexOf(null) !== -1) return null;
      var n = boutons.length;
      var courant = -1;

      function animer(p) {
        if (S.capture || S.reduit) return;
        p.classList.remove('est-entre');
        void p.offsetWidth;
        p.classList.add('est-entre');
      }

      function majAdresse() {
        if (!window.history || !history.replaceState) return;
        var cible = courant >= 0 ? '#' + panneaux[courant].id : location.pathname + location.search;
        if (courant >= 0 && location.hash === cible) return;
        if (courant < 0 && !/^#app-/.test(location.hash)) return;
        history.replaceState(history.state, '', cible);
      }

      function regler(i, opts) {
        opts = opts || {};
        var ancien = courant;
        courant = i;
        boutons.forEach(function (b, k) {
          var ouvert = k === i;
          b.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
          panneaux[k].classList.toggle('est-ouvert', ouvert);
          if (!ouvert) panneaux[k].classList.remove('est-entre');
        });
        if (i >= 0 && i !== ancien && !opts.sansAnimation) animer(panneaux[i]);
        if (opts.adresse !== false) majAdresse();
        if (i !== ancien) document.dispatchEvent(new CustomEvent('synboli:usage', { detail: i >= 0 ? panneaux[i].id : '' }));
      }

      /* sur téléphone, le titre touché garde sa place à l'écran quand la fiche précédente se replie */
      function garderEnPlace(bouton, action) {
        var avant = bouton.getBoundingClientRect().top;
        action();
        if (large.matches) return;
        var ecart = bouton.getBoundingClientRect().top - avant;
        if (Math.abs(ecart) > 1) window.scrollBy(0, ecart);
      }

      boutons.forEach(function (b, k) {
        b.addEventListener('click', function () {
          if (courant === k) {
            if (!large.matches) regler(-1);
            return;
          }
          garderEnPlace(b, function () { regler(k); });
        });
        b.addEventListener('keydown', function (e) {
          var cible = null;
          if (e.key === 'ArrowDown') cible = (k + 1) % n;
          else if (e.key === 'ArrowUp') cible = (k - 1 + n) % n;
          else if (e.key === 'Home') cible = 0;
          else if (e.key === 'End') cible = n - 1;
          if (cible === null) return;
          e.preventDefault();
          boutons[cible].focus();
          if (large.matches) regler(cible);
        });
      });

      function indexDepuisAdresse() {
        var h = location.hash.slice(1);
        if (!h) return -1;
        for (var k = 0; k < n; k++) {
          if (panneaux[k].id === h || boutons[k].id === h) return k;
        }
        return -1;
      }

      function suivreAdresse(defiler) {
        var i = indexDepuisAdresse();
        if (i < 0) return false;
        regler(i, { adresse: false, sansAnimation: !defiler });
        if (defiler) {
          var cible = large.matches ? bloc : boutons[i];
          requestAnimationFrame(function () {
            cible.scrollIntoView({ block: 'start', behavior: S.reduit || S.capture ? 'auto' : 'smooth' });
          });
        }
        return true;
      }

      bloc.classList.add('est-pret');
      if (!suivreAdresse(false)) regler(0, { adresse: false, sansAnimation: true });
      else {
        var i = indexDepuisAdresse();
        requestAnimationFrame(function () { (large.matches ? bloc : boutons[i]).scrollIntoView({ block: 'start' }); });
      }

      return {
        adresse: function () { suivreAdresse(true); },
        largeur: function () { if (large.matches && courant < 0) regler(0, { adresse: false, sansAnimation: true }); }
      };
    }

    /* fiches refaites en direct par le tableau de bord (application.js) : la liste est remontée */
    document.addEventListener('synboli:contenu', function () {
      Array.prototype.forEach.call(document.querySelectorAll('[data-ind-apps]:not(.est-pret)'), function (bloc) {
        var b = monter(bloc);
        blocs = b ? [b] : [];
      });
    });
    window.addEventListener('hashchange', function () { blocs.forEach(function (b) { b.adresse(); }); });
    var surLargeur = function () { blocs.forEach(function (b) { b.largeur(); }); };
    if (large.addEventListener) large.addEventListener('change', surLargeur);
    else if (large.addListener) large.addListener(surLargeur);
  }

  if (window.Synboli) demarrer();
  else document.addEventListener('synboli:pret', demarrer, { once: true });
})();
