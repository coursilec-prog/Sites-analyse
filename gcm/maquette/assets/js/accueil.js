/* Groupe GCM, accueil

   0. Ouverture plein écran : léger décalage de la photo au défilement
   1. Boucle des matériaux : cinq fiches qui se redressent à l'arrivée, en relief sous la souris,
      et qui pivotent légèrement quand on fait glisser le rail sur téléphone et tablette
   2. Simulation express : fourchette, durée, tonnage et engins selon la surface

   Les prix sont une grille de démonstration, la même logique que l'estimateur complet (estimer.html)
*/
(function () {
  'use strict';

  function demarrer() {
    var G = window.GCM;

    /* 0. Ouverture : la photo défile un peu moins vite que la page, ce qui lui donne de la profondeur */

    var heros = document.querySelector('[data-heros]');
    var herosMedia = heros && heros.querySelector('[data-heros-media]');
    if (herosMedia && G && !G.capture && !G.reduit) {
      var demandeHeros = 0;
      function deplacerHeros() {
        demandeHeros = 0;
        var y = window.scrollY || window.pageYOffset || 0;
        var h = heros.offsetHeight;
        if (y > h) return;
        herosMedia.style.transform = 'translate3d(0,' + (y * .28).toFixed(1) + 'px,0)';
      }
      window.addEventListener('scroll', function () { if (!demandeHeros) demandeHeros = requestAnimationFrame(deplacerHeros); }, { passive: true });
      deplacerHeros();
    }

    /* 1. Boucle des matériaux */

    var fiches = document.querySelector('[data-fiches]');
    if (fiches) {
      var items = [].slice.call(fiches.children);
      var segments = [].slice.call(document.querySelectorAll('[data-fiches-segments] span'));
      var calme = !G || G.capture || G.reduit;
      var demandeRail = 0;

      /* Part cachée de chaque fiche dans le rail : 0 entière à l'écran, 1 hors de l'écran */
      function mesurerRail() {
        demandeRail = 0;
        var cadre = fiches.getBoundingClientRect();
        var centre = cadre.left + cadre.width / 2;
        items.forEach(function (item, k) {
          var r = item.getBoundingClientRect();
          var cache = (Math.max(0, cadre.left - r.left) + Math.max(0, r.right - cadre.right)) / Math.max(1, r.width);
          cache = cache < .02 ? 0 : Math.min(1, cache);
          if (segments[k]) segments[k].classList.toggle('est-vue', cache < .5);
          if (calme) return;
          item.style.setProperty('--cache', cache.toFixed(3));
          item.style.setProperty('--cote', r.left + r.width / 2 < centre ? '-1' : '1');
        });
      }
      function surRail() { if (!demandeRail) demandeRail = requestAnimationFrame(mesurerRail); }

      /* Entrée */
      if (calme || !('IntersectionObserver' in window)) {
        fiches.classList.add('est-entree', 'est-posee');
      } else {
        var obsFiches = new IntersectionObserver(function (entrees) {
          if (!entrees[0].isIntersecting) return;
          obsFiches.disconnect();
          fiches.classList.add('est-entree');
          setTimeout(function () { fiches.classList.add('est-posee'); mesurerRail(); }, 1900);
        }, { threshold: .15 });
        obsFiches.observe(fiches);
      }

      fiches.addEventListener('scroll', surRail, { passive: true });
      window.addEventListener('resize', surRail);
      mesurerRail();

      /* Relief sous la souris : la fiche s'incline vers le pointeur, un reflet suit le geste */
      var souris = window.matchMedia('(hover: hover) and (pointer: fine)');
      if (!calme) {
        items.forEach(function (item) {
          var fiche = item.querySelector('.fiche');
          var dedans = false, demande = 0, px = 0, py = 0;
          function incliner() {
            demande = 0;
            if (!dedans) return;
            var r = item.getBoundingClientRect();
            var x = Math.min(1, Math.max(0, (px - r.left) / r.width));
            var y = Math.min(1, Math.max(0, (py - r.top) / r.height));
            fiche.style.setProperty('--rx', ((.5 - y) * 9).toFixed(2) + 'deg');
            fiche.style.setProperty('--ry', ((x - .5) * 11).toFixed(2) + 'deg');
            fiche.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
            fiche.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
            fiche.style.setProperty('--mx', (x - .5).toFixed(3));
            fiche.style.setProperty('--my', (y - .5).toFixed(3));
          }
          fiche.addEventListener('pointerenter', function (e) {
            if (e.pointerType !== 'mouse' || !souris.matches) return;
            dedans = true;
            fiche.classList.add('est-survolee');
          });
          fiche.addEventListener('pointermove', function (e) {
            if (!dedans) return;
            px = e.clientX; py = e.clientY;
            if (!demande) demande = requestAnimationFrame(incliner);
          });
          fiche.addEventListener('pointerleave', function () {
            dedans = false;
            fiche.classList.remove('est-survolee');
            ['--rx', '--ry', '--mx', '--my'].forEach(function (v) { fiche.style.removeProperty(v); });
          });
        });
      }
    }

    /* 2. Simulation express */

    var sim = document.querySelector('[data-simulateur]');
    if (!sim || !G) return;

    var TYPES = {
      demolition: {
        libelle: 'Surface de plancher à démolir', min: 100, max: 8000, pas: 50, defaut: 1200,
        prix: function (s) { return [s * 45 + 4000, s * 75 + 6000]; },
        duree: function (s) { var w = Math.max(2, Math.round(s / 600) + 1); return [w, w + 1]; },
        tonnes: function (s) { return s * .95; }, libelleTonnes: 'Recyclable',
        engins: function (s) { return s < 1500 ? 'Pelle 30 t, cisaille, concasseur' : 'Pelles 30 et 45 t, grande hauteur, concasseur'; },
        note: 'Grille de démonstration hors désamiantage, à affiner sur la carte avec le bâtiment réel'
      },
      terrassement: {
        libelle: 'Surface à terrasser', min: 200, max: 20000, pas: 100, defaut: 3000,
        prix: function (s) { var v = s * .6; return [v * 16 + 2500, v * 28 + 4000]; },
        duree: function (s) { var w = Math.max(1, Math.ceil(s * .6 / 350 / 5)); return [w, w + 1]; },
        tonnes: function (s) { return s * .6 * 1.8; }, libelleTonnes: 'Déblais',
        engins: function (s) { return s < 3000 ? 'Pelle 20 t, camions, compacteur' : 'Pelles 25 t, tombereaux, bouteur, compacteur'; },
        note: 'Grille de démonstration pour 60 cm de déblai en moyenne, évacuation comprise'
      },
      voirie: {
        libelle: 'Surface de voirie à créer', min: 100, max: 10000, pas: 50, defaut: 1500,
        prix: function (s) { return [s * 55 + 3000, s * 90 + 5000]; },
        duree: function (s) { var w = Math.max(1, Math.ceil(s / 900)); return [w, w + 1]; },
        tonnes: function (s) { return s * .5; }, libelleTonnes: 'Granulats',
        engins: function () { return 'Pelle, niveleuse, finisseur, compacteurs'; },
        note: 'Grille de démonstration structure et enrobés compris, hors réseaux'
      }
    };

    var boutons = [].slice.call(sim.querySelectorAll('[data-sim-type]'));
    var curseur = sim.querySelector('[data-sim-curseur]');
    var valeur = sim.querySelector('[data-sim-valeur]');
    var libelle = sim.querySelector('[data-sim-libelle]');
    var bornes = sim.querySelectorAll('.simulateur__bornes span');
    var sortie = {
      min: sim.querySelector('[data-sim-min]'),
      max: sim.querySelector('[data-sim-max]'),
      duree: sim.querySelector('[data-sim-duree]'),
      tonnes: sim.querySelector('[data-sim-tonnes]'),
      engins: sim.querySelector('[data-sim-engins]'),
      note: sim.querySelector('[data-sim-note]'),
      lien: sim.querySelector('[data-sim-lien]')
    };
    var dtTonnes = sortie.tonnes && sortie.tonnes.previousElementSibling;
    var type = 'demolition';

    function arrondiTonnes(t) { return t < 100 ? Math.round(t / 5) * 5 : Math.round(t / 50) * 50; }

    function calculer() {
      var T = TYPES[type];
      var s = Number(curseur.value);
      var p = T.prix(s);
      var d = T.duree(s);
      valeur.textContent = G.nombre(s);
      curseur.style.setProperty('--p', ((s - T.min) / (T.max - T.min) * 100).toFixed(1) + '%');
      curseur.setAttribute('aria-valuetext', G.nombre(s) + ' mètres carrés');
      sortie.min.textContent = G.euros(G.arrondiCommercial(p[0]));
      sortie.max.textContent = G.euros(G.arrondiCommercial(p[1]));
      sortie.duree.textContent = d[0] + ' à ' + d[1] + ' semaines';
      sortie.tonnes.textContent = G.nombre(arrondiTonnes(T.tonnes(s))) + ' t';
      sortie.engins.textContent = T.engins(s);
      sortie.lien.href = 'estimer.html?travaux=' + type + '&surface=' + s;
    }

    function choisir(t) {
      type = t;
      var T = TYPES[t];
      boutons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-sim-type') === t)); });
      curseur.min = T.min;
      curseur.max = T.max;
      curseur.step = T.pas;
      curseur.value = T.defaut;
      libelle.textContent = T.libelle;
      if (bornes.length === 2) {
        bornes[0].textContent = G.nombre(T.min) + ' m²';
        bornes[1].textContent = G.nombre(T.max) + ' m²';
      }
      if (dtTonnes) dtTonnes.lastChild.textContent = T.libelleTonnes;
      sortie.note.textContent = T.note;
      calculer();
    }

    boutons.forEach(function (b) { b.addEventListener('click', function () { choisir(b.getAttribute('data-sim-type')); }); });
    curseur.addEventListener('input', calculer);
    choisir('demolition');
  }

  if (window.GCM) demarrer();
  else document.addEventListener('gcm:pret', demarrer, { once: true });
})();
