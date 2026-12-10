/* Groupe GCM, accueil

   1. Boucle des matériaux : le schéma circulaire suit les étapes au défilement
   2. Simulation express : fourchette, durée, tonnage et engins selon la surface

   Les prix sont une grille de démonstration, la même logique que l'estimateur complet (estimer.html)
*/
(function () {
  'use strict';

  function demarrer() {
    var G = window.GCM;

    /* 1. Boucle des matériaux */

    var boucle = document.querySelector('[data-boucle]');
    if (boucle) {
      var etapes = [].slice.call(boucle.querySelectorAll('[data-boucle-etape]'));
      var noeuds = [].slice.call(boucle.querySelectorAll('[data-boucle-noeud]'));
      var etiquettes = [].slice.call(boucle.querySelectorAll('.boucle__etiquette'));
      var progres = boucle.querySelector('[data-boucle-progres]');
      var numero = boucle.querySelector('[data-boucle-numero]');
      var societe = boucle.querySelector('[data-boucle-societe]');
      var actif = -1;
      var demande = false;

      function poser(i, part) {
        if (progres) progres.style.strokeDashoffset = String(Math.max(0, 100 - part * 100));
        if (i === actif) return;
        actif = i;
        etapes.forEach(function (e, k) { e.classList.toggle('est-active', k === i); });
        noeuds.forEach(function (n, k) {
          n.classList.toggle('est-actif', k === i);
          n.classList.toggle('est-passe', k < i);
        });
        etiquettes.forEach(function (e, k) { e.classList.toggle('est-active', k === i); });
        if (numero) numero.textContent = String(i + 1);
        if (societe) societe.textContent = etapes[i].getAttribute('data-societe');
      }

      function mesurer() {
        demande = false;
        var milieu = window.innerHeight * .55;
        var i = 0;
        etapes.forEach(function (e, k) { if (e.getBoundingClientRect().top < milieu) i = k; });
        var premier = etapes[0].getBoundingClientRect();
        var dernier = etapes[etapes.length - 1].getBoundingClientRect();
        var part = (milieu - premier.top) / Math.max(1, dernier.top + dernier.height * .5 - premier.top);
        part = Math.min(1, Math.max(.06, part));
        poser(i, Math.max(part, (i + .5) / etapes.length * .98));
      }
      function surDefilement() {
        if (demande) return;
        demande = true;
        requestAnimationFrame(mesurer);
      }
      if (G && G.capture) {
        poser(0, .2);
      } else {
        window.addEventListener('scroll', surDefilement, { passive: true });
        window.addEventListener('resize', surDefilement);
        mesurer();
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
