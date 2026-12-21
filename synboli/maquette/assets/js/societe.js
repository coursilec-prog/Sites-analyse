/* Synboli, pages Technologie (technology.html) et Société (company.html)
   1. Sommaire de technology : état collé et progression de lecture (main.js marque déjà la partie lue)
   2. Méthode de technology : survoler, toucher ou parcourir au clavier une étape allume son nœud dans la boucle
   3. Frise chronologique de company : boutons, glisser à la souris, curseur de progression, bords estompés
   Aucun texte visible n'est écrit ici. */
(function () {
  'use strict';

  function demarrer() {
    var S = window.Synboli || {};
    var doc = document;
    var reduit = !!S.reduit;

    /* 1. Sommaire collant */
    var sommaire = doc.querySelector('[data-tec-sommaire]');
    if (sommaire) {
      var barre = sommaire.querySelector('[data-tec-progression]');
      var cibles = Array.prototype.map.call(sommaire.querySelectorAll('a[href^="#"]'), function (a) {
        return doc.getElementById(a.getAttribute('href').slice(1));
      }).filter(Boolean);
      var premiere = cibles[0];
      var derniere = cibles[cibles.length - 1];
      var attente = false;
      var mesurer = function () {
        attente = false;
        var style = getComputedStyle(sommaire);
        var haut = parseFloat(style.top);
        var colle = style.position === 'sticky' && !isNaN(haut) && sommaire.getBoundingClientRect().top <= haut + .5;
        sommaire.classList.toggle('est-colle', colle);
        if (!barre || !premiere || !derniere) return;
        var y = window.scrollY;
        var debut = premiere.getBoundingClientRect().top + y - window.innerHeight * .32;
        var fin = derniere.getBoundingClientRect().bottom + y - window.innerHeight;
        var p = Math.min(1, Math.max(0, (y - debut) / Math.max(1, fin - debut)));
        barre.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      };
      window.addEventListener('scroll', function () {
        if (!attente) { attente = true; requestAnimationFrame(mesurer); }
      }, { passive: true });
      window.addEventListener('resize', mesurer);
      mesurer();
    }

    /* 2. Étapes de la méthode : l'étape survolée ou touchée s'allume, ainsi que son nœud dans la boucle */
    var grille = doc.querySelector('[data-tec-boucle]');
    if (grille) {
      var etapes = Array.prototype.slice.call(grille.querySelectorAll('[data-tec-etape]'));
      var visuel = grille.querySelector('[data-polymere="boucle"]');
      var courant = 1;
      var allumer = function (n) {
        if (n === courant) return;
        courant = n;
        etapes.forEach(function (e) { e.classList.toggle('est-actif', Number(e.getAttribute('data-tec-etape')) === n); });
        var instance = window.Polymere && visuel ? window.Polymere.monter(visuel) : null;
        if (instance && instance.noeuds && typeof instance.activer === 'function') instance.activer(n);
      };
      etapes.forEach(function (e) {
        var n = Number(e.getAttribute('data-tec-etape'));
        e.addEventListener('pointerenter', function (ev) { if (ev.pointerType === 'mouse') allumer(n); });
        e.addEventListener('click', function () { allumer(n); });
      });
    }

    /* 3. Frise chronologique (défilement horizontal dès 900 px, liste verticale en dessous) */
    doc.querySelectorAll('[data-soc-frise]').forEach(function (frise) {
      var fenetre = frise.querySelector('[data-soc-fenetre]');
      if (!fenetre) return;
      var curseur = frise.querySelector('[data-soc-progression]');
      var boutons = Array.prototype.slice.call(frise.querySelectorAll('[data-soc-sens]'));
      var premierJalon = fenetre.querySelector('li');

      var etat = function () {
        var max = fenetre.scrollWidth - fenetre.clientWidth;
        var defilable = max > 2;
        var x = fenetre.scrollLeft;
        frise.classList.toggle('est-defilable', defilable);
        frise.setAttribute('data-fin', defilable && x < max - 2 ? 'non' : 'oui');
        frise.setAttribute('data-debut', defilable && x > 2 ? 'non' : 'oui');
        boutons.forEach(function (b) {
          var sens = Number(b.getAttribute('data-soc-sens'));
          var bloque = !defilable || (sens < 0 ? x <= 2 : x >= max - 2);
          if (bloque && doc.activeElement === b) {
            var autre = boutons.filter(function (o) { return o !== b; })[0];
            b.disabled = true;
            if (autre && !autre.disabled) autre.focus();
          } else {
            b.disabled = bloque;
          }
        });
        if (curseur) {
          curseur.style.setProperty('--taille', (fenetre.clientWidth / Math.max(1, fenetre.scrollWidth)).toFixed(4));
          curseur.style.setProperty('--position', defilable ? (x / max).toFixed(4) : '0');
        }
      };

      var pas = function () {
        var largeur = premierJalon ? premierJalon.getBoundingClientRect().width : fenetre.clientWidth / 3;
        return largeur * Math.max(1, Math.floor(fenetre.clientWidth * .8 / largeur));
      };
      boutons.forEach(function (b) {
        b.addEventListener('click', function () {
          fenetre.scrollBy({ left: Number(b.getAttribute('data-soc-sens')) * pas(), behavior: reduit ? 'auto' : 'smooth' });
        });
      });

      /* glisser à la souris ; le toucher et le pavé tactile défilent nativement */
      var glisse = null;
      fenetre.addEventListener('pointerdown', function (ev) {
        if (ev.pointerType !== 'mouse' || ev.button !== 0 || !frise.classList.contains('est-defilable')) return;
        glisse = { x: ev.clientX, depart: fenetre.scrollLeft, bouge: false, id: ev.pointerId };
      });
      fenetre.addEventListener('pointermove', function (ev) {
        if (!glisse || ev.pointerId !== glisse.id) return;
        var dx = ev.clientX - glisse.x;
        if (!glisse.bouge && Math.abs(dx) > 4) {
          glisse.bouge = true;
          frise.classList.add('est-glisse');
          try { fenetre.setPointerCapture(ev.pointerId); } catch (e) { /* rien */ }
        }
        if (glisse.bouge) fenetre.scrollLeft = glisse.depart - dx;
      });
      var finir = function (ev) {
        if (!glisse || (ev && ev.pointerId !== glisse.id)) return;
        var bouge = glisse.bouge;
        glisse = null;
        frise.classList.remove('est-glisse');
        if (bouge) {
          /* un glisser ne doit pas valoir un clic sur un lien de la frise */
          var bloquer = function (e) { e.preventDefault(); e.stopPropagation(); };
          fenetre.addEventListener('click', bloquer, { capture: true, once: true });
          setTimeout(function () { fenetre.removeEventListener('click', bloquer, { capture: true }); }, 60);
        }
      };
      fenetre.addEventListener('pointerup', finir);
      fenetre.addEventListener('pointercancel', finir);
      fenetre.addEventListener('lostpointercapture', finir);

      var attenteFrise = false;
      fenetre.addEventListener('scroll', function () {
        if (!attenteFrise) { attenteFrise = true; requestAnimationFrame(function () { attenteFrise = false; etat(); }); }
      }, { passive: true });
      window.addEventListener('resize', etat);
      if ('ResizeObserver' in window) new ResizeObserver(etat).observe(fenetre);
      etat();
    });
  }

  if (window.Synboli) demarrer();
  else document.addEventListener('synboli:pret', demarrer, { once: true });
})();
