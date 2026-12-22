/* Synboli, accueil (chargé après main.js, motion.js et polymere.js, avec defer)

   0. Ouverture : entrée chorégraphiée après SynboliMotion.surPret, sortie du texte au défilement (GSAP et ScrollTrigger s'ils sont là)
      Contrat avec scene3d.js : window.SynboliOuverture = { entree, defile } et l'évènement ouverture:entree

   Aucun texte visible n'est écrit ici
*/
(function () {
  'use strict';

  var doc = document;
  var capture = doc.documentElement.classList.contains('capture');
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 0. Ouverture */

  var ouverture = doc.querySelector('[data-ouverture]');
  var O = window.SynboliOuverture || (window.SynboliOuverture = {});
  O.defile = 0;

  if (ouverture) (function () {
    var M = window.SynboliMotion;
    var figee = capture || reduit || !!(M && M.actif === false);
    var plongee = doc.querySelector('[data-plongee]');
    var passage = doc.querySelector('[data-chaine-passage]');
    var un = function (s) { return ouverture.querySelector(s); };
    var tous = function (s) { return Array.prototype.slice.call(ouverture.querySelectorAll(s)); };

    /* 0.1 Entrée : lignes du titre qui montent sous masque, étiquette qui se décode, chapo ligne à ligne,
       boutons, légende, puis la rangée des applications en cascade. La scène 3D suit le même signal
       (la galaxie se déroule du cœur vers le bord). Image fixe : tout est en place, rien ne bouge */
    function lancer() {
      if (O.entree) return;
      O.entree = true;
      doc.dispatchEvent(new CustomEvent('ouverture:entree'));
      var gsap = window.gsap;
      if (figee) { ouverture.classList.add('est-lancee'); return; }
      if (!gsap) { ouverture.classList.add('est-lancee', 'sans-gsap'); return; }

      var greffons = [window.ScrollTrigger, window.SplitText, window.ScrambleTextPlugin, window.CustomEase].filter(Boolean);
      if (greffons.length) gsap.registerPlugin.apply(gsap, greffons);
      var courbe = window.CustomEase ? window.CustomEase.create('synboli-ouverture', 'M0,0 C0.2,0.7 0.2,1 1,1') : 'power3.out';

      var lignes = tous('.ouverture__titre .ligne > span');
      var decodes = tous('.ouverture__etiquette [data-decode]');
      var filet = un('.ouverture__filet');
      var chapo = un('.ouverture__chapo');
      var boutons = tous('.ouverture__boutons .bouton');
      var notes = tous('.ouverture__explorer, .familles3d li, .ouverture__figure .legende');
      var rangee = un('.ouverture__rangee');
      var entrees = tous('.ouverture__rangee-titre, .ouverture__industries li, .ouverture__origine');

      /* états de départ, posés avant de retirer le masque d'attente de la feuille de style */
      gsap.set(lignes, { yPercent: 112 });
      gsap.set([chapo].concat(boutons, notes, entrees), { opacity: 0 });
      gsap.set(decodes, { opacity: 0 });
      if (filet) gsap.set(filet, { scaleX: 0, scaleY: 0 });
      if (rangee) gsap.set(rangee, { '--trait': 0 });
      ouverture.classList.add('est-lancee');

      var tl = gsap.timeline({ defaults: { ease: courbe } });
      tl.to(lignes, { yPercent: 0, duration: 1.3, stagger: .11, ease: 'expo.out' }, .05);
      decodes.forEach(function (el, i) {
        var debut = .2 + i * .32;
        tl.set(el, { opacity: 1 }, debut);
        if (window.ScrambleTextPlugin) {
          tl.to(el, { duration: .95, ease: 'none', scrambleText: { text: el.textContent, chars: 'upperCase', speed: .55, tweenLength: false } }, debut);
        } else tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: .6 }, debut);
      });
      if (filet) tl.to(filet, { scaleX: 1, scaleY: 1, duration: .7 }, .42);

      /* chapo : chaque ligne monte sous son masque, puis le texte retrouve son balisage d'origine */
      if (chapo && window.SplitText) {
        tl.add(function () {
          var decoupe;
          try { decoupe = window.SplitText.create(chapo, { type: 'lines', mask: 'lines' }); } catch (e) { decoupe = null; }
          gsap.set(chapo, { opacity: 1 });
          if (!decoupe || !decoupe.lines || !decoupe.lines.length) return;
          gsap.from(decoupe.lines, { yPercent: 105, duration: 1.05, stagger: .075, ease: courbe, onComplete: function () { decoupe.revert(); } });
        }, .5);
      } else if (chapo) tl.fromTo(chapo, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: .95 }, .5);

      tl.fromTo(boutons, { y: 18 }, { y: 0, opacity: 1, duration: .9, stagger: .09, clearProps: 'transform' }, .78);
      tl.fromTo(notes, { y: 8 }, { y: 0, opacity: 1, duration: .8, stagger: .05, clearProps: 'transform' }, 1.5);
      if (rangee) tl.to(rangee, { '--trait': 1, duration: 1.3, ease: 'power3.inOut' }, .85);
      tl.fromTo(entrees, { y: 12 }, { y: 0, opacity: 1, duration: .75, stagger: .055, clearProps: 'transform' }, 1.15);
    }

    /* dernier filet : si le signal n'arrive jamais (moteur bloqué), l'ouverture entre seule */
    setTimeout(lancer, 6500);
    if (M && typeof M.surPret === 'function') M.surPret(lancer);
    else {
      /* sans moteur de mouvement : on part quand la police du titre est là, au plus tard après 900 ms */
      doc.addEventListener('motion:pret', lancer, { once: true });
      var pret = doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve();
      Promise.race([pret, new Promise(function (r) { setTimeout(r, 900); })]).then(function () { setTimeout(lancer, 80); });
    }

    /* 0.2 Sortie au défilement : la progression est publiée pour scene3d.js (la caméra plonge, puis la chaîne se pose dans le passage),
       et le texte part vers le haut, ligne après ligne. Rien de tout cela en image fixe */
    if (figee) return;
    var gs = window.gsap, ST = window.ScrollTrigger;
    if (gs && ST) {
      gs.registerPlugin(ST);
      var noter = function (self) { O.defile = self.progress; };
      /* du haut de la page jusqu'à la chaîne au milieu de l'écran */
      if (plongee && passage) ST.create({ trigger: plongee, start: 'top top', endTrigger: passage, end: 'center center', onUpdate: noter, onRefresh: noter });
      gs.matchMedia().add({ large: '(min-width: 900px)', etroit: '(max-width: 899px)' }, function (contexte) {
        var large = contexte.conditions.large;
        var blocs = tous('.ouverture__titre .ligne');
        if (!large) {
          /* téléphone : le texte défile naturellement, les lignes du titre se dissolvent en passant sous l'en-tête */
          var fonte = gs.timeline({ defaults: { ease: 'none' },
            scrollTrigger: { trigger: un('.ouverture__titre'), start: 'top 84px', end: 'bottom 44px', scrub: true } });
          blocs.forEach(function (bloc, i) {
            fonte.fromTo(bloc, { opacity: 1, y: 0 }, { opacity: 0, y: -10, duration: .5, immediateRender: false }, i * .25);
          });
          return;
        }
        /* ordinateur : le texte part du bas vers le haut, boutons et chapo d'abord, le titre en dernier */
        var depart = gs.timeline({ defaults: { ease: 'none' },
          scrollTrigger: { trigger: ouverture, start: 'top top', end: '+=46%', scrub: .4 } });
        /* départ et arrivée explicites, rendus seulement au défilement : l'entrée peut encore être en cours */
        var vers = function (cible, de, a, position) {
          a.immediateRender = false;
          if (cible) depart.fromTo(cible, de, a, position);
        };
        vers(un('.ouverture__boutons'), { y: 0, autoAlpha: 1 }, { y: -26, autoAlpha: 0, duration: .42 }, 0);
        vers(un('.ouverture__chapo'), { y: 0, opacity: 1 }, { y: -40, opacity: 0, duration: .5 }, .06);
        blocs.forEach(function (bloc, i) {
          var rang = blocs.length - 1 - i;
          vers(bloc, { y: 0 }, { y: -52 - rang * 22, duration: 1 }, 0);
          vers(bloc, { opacity: 1 }, { opacity: 0, duration: .5 }, .22 + rang * .12);
        });
        vers(un('.ouverture__commandes'), { autoAlpha: 1 }, { autoAlpha: 0, duration: .34 }, 0);
        vers(un('.ouverture__figure .legende'), { autoAlpha: 1 }, { autoAlpha: 0, duration: .3 }, 0);
        vers(un('.ouverture__pied'), { autoAlpha: 1 }, { autoAlpha: 0, duration: .4 }, .12);
        vers(un('.ouverture__etiquette'), { y: 0, autoAlpha: 1 }, { y: -30, autoAlpha: 0, duration: .5 }, .4);
      });
    } else {
      /* sans ScrollTrigger : la progression est mesurée à la main, le texte reste en place */
      var attente = false;
      var mesurer = function () {
        attente = false;
        var haut = plongee.getBoundingClientRect().top, bas = passage.getBoundingClientRect();
        O.defile = Math.max(0, Math.min(1, -haut / Math.max(1, bas.top + bas.height / 2 - haut - window.innerHeight / 2)));
      };
      window.addEventListener('scroll', function () { if (!attente) { attente = true; requestAnimationFrame(mesurer); } }, { passive: true });
    }
  })();
})();
