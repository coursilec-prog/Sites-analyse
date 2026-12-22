/* Synboli, accueil (chargé après main.js, motion.js et polymere.js, avec defer)

   0. Ouverture : choix entre la scène 3D (scene3d.js) et le champ 2D (polymere.js), entrée chorégraphiée
      après SynboliMotion.surPret, sortie du texte au défilement (GSAP et ScrollTrigger s'ils sont là)
      Contrat avec scene3d.js : window.SynboliOuverture = { entree, defile, scene, repli() }
   1. Boucle en quatre étapes : repli si polymere.js n'est pas là
      Contrat avec polymere.js : quand window.Polymere existe, c'est lui qui pose la classe est-actif
      sur l'étape [data-boucle-etape] la plus proche du centre de l'écran, et data-actif="n" sur [data-boucle-bloc]
      Sinon ce script fait exactement la même chose
   2. Industries : la photo de l'industrie survolée suit doucement le pointeur (ordinateur seulement)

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
    var champ = ouverture.querySelector('[data-polymere-repli]');
    var hote3d = ouverture.querySelector('[data-scene3d]');
    var visuel = ouverture.querySelector('.ouverture__visuel');
    var un = function (s) { return ouverture.querySelector(s); };
    var tous = function (s) { return Array.prototype.slice.call(ouverture.querySelectorAll(s)); };

    /* 0.1 Scène 3D ou champ 2D
       Le champ 2D n'est pas monté d'office (data-polymere-repli) : il ne l'est que sans WebGL 2, sans modules,
       ou si scene3d.js signale un échec (import, montage, contexte perdu) ou ne répond pas à temps */
    var monte2d = false;
    O.repli = function () {
      if (monte2d) return;
      monte2d = true;
      O.scene = '2d';
      ouverture.classList.remove('ouverture--3d');
      ouverture.classList.add('ouverture--2d');
      if (champ) {
        champ.setAttribute('data-polymere', 'champ');
        if (window.Polymere) window.Polymere.monter(champ);
      }
    };
    var peut3d = !!(hote3d && window.WebGL2RenderingContext && 'noModule' in HTMLScriptElement.prototype);
    if (!peut3d || O.scene === '2d') O.repli();
    else {
      ouverture.classList.add('ouverture--3d');
      setTimeout(function () { if (O.scene !== '3d') O.repli(); }, 9000);
    }

    /* 0.2 Entrée : lignes du titre qui montent sous masque, étiquette mono qui se décode, chapo ligne à ligne,
       boutons, légende, puis la rangée des applications en cascade. La scène 3D suit le même signal
       (la galaxie se dévoile du cœur vers le bord). Image fixe : tout est en place, rien ne bouge */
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
      var notes = tous('.ouverture__phases, .ouverture__explorer, .ouverture__figure .legende');
      var rangee = un('.ouverture__rangee');
      var entrees = tous('.ouverture__rangee-titre, .ouverture__industries li, .ouverture__origine');
      var grille = un('.ouverture__grille');

      /* états de départ, posés avant de retirer le masque d'attente de la feuille de style */
      gsap.set(lignes, { yPercent: 112 });
      gsap.set([chapo].concat(boutons, notes, entrees), { opacity: 0 });
      gsap.set(decodes, { opacity: 0 });
      if (filet) gsap.set(filet, { scaleX: 0, scaleY: 0 });
      if (rangee) gsap.set(rangee, { '--trait': 0 });
      if (grille) gsap.set(grille, { opacity: 0 });
      ouverture.classList.add('est-lancee');

      var tl = gsap.timeline({ defaults: { ease: courbe } });
      if (grille) tl.to(grille, { opacity: 1, duration: 1.8, ease: 'power1.out' }, 0);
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
      tl.fromTo(notes, { y: 8 }, { y: 0, opacity: 1, duration: .9, stagger: .08, clearProps: 'transform' }, 1.0);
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

    /* 0.3 Sortie au défilement : la progression est publiée pour scene3d.js (le nuage se resserre en une longue chaîne),
       et le texte part vers le haut, ligne après ligne. Rien de tout cela en image fixe */
    if (figee) return;
    var gs = window.gsap, ST = window.ScrollTrigger;
    if (gs && ST) {
      gs.registerPlugin(ST);
      var noter = function (self) { O.defile = self.progress; };
      gs.matchMedia().add({ large: '(min-width: 900px)', etroit: '(max-width: 899px)' }, function (contexte) {
        var large = contexte.conditions.large;
        /* ordinateur : pendant que l'ouverture sort de l'écran ; téléphone : pendant que la figure le quitte */
        ST.create({
          trigger: large ? ouverture : visuel, start: large ? 'top top' : 'center 46%', end: large ? 'bottom top' : 'bottom 8%',
          scrub: large ? .6 : .35, onUpdate: noter, onRefresh: noter
        });
        var blocs = tous('.ouverture__titre .ligne');
        if (!large) {
          /* téléphone : le texte défile naturellement, les lignes du titre se dissolvent en passant sous l'en-tête */
          var fonte = gs.timeline({ defaults: { ease: 'none' },
            scrollTrigger: { trigger: un('.ouverture__titre'), start: 'top 84px', end: 'bottom 44px', scrub: true } });
          blocs.forEach(function (bloc, i) {
            fonte.fromTo(bloc, { opacity: 1, y: 0 }, { opacity: 0, y: -10, duration: .5, immediateRender: false }, i * .25);
          });
          return function () { O.defile = 0; };
        }
        /* ordinateur : le texte part du bas vers le haut, boutons et chapo d'abord (la chaîne passera là), le titre en dernier */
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
        vers(un('.ouverture__etiquette'), { y: 0, autoAlpha: 1 }, { y: -30, autoAlpha: 0, duration: .5 }, .4);
        return function () { O.defile = 0; };
      });
    } else {
      /* sans ScrollTrigger : la progression est mesurée à la main, le texte reste en place */
      var attente = false;
      var mesurer = function () {
        attente = false;
        var r = ouverture.getBoundingClientRect();
        O.defile = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height)));
      };
      window.addEventListener('scroll', function () { if (!attente) { attente = true; requestAnimationFrame(mesurer); } }, { passive: true });
    }
  })();

  /* 1. Boucle : étape active au centre de l'écran */

  function activerEtape(bloc, etapes, n) {
    if (bloc.getAttribute('data-actif') === String(n) && bloc.querySelector('.est-actif')) return;
    bloc.setAttribute('data-actif', String(n));
    etapes.forEach(function (etape) {
      etape.classList.toggle('est-actif', etape.getAttribute('data-boucle-etape') === String(n));
    });
  }

  function repliBoucle() {
    var bloc = doc.querySelector('[data-boucle-bloc]');
    if (!bloc || window.Polymere) return;
    var etapes = Array.prototype.slice.call(bloc.querySelectorAll('[data-boucle-etape]'));
    if (!etapes.length) return;

    /* En capture, la première étape est active et rien ne bouge */
    if (capture) { activerEtape(bloc, etapes, etapes[0].getAttribute('data-boucle-etape')); return; }

    var attente = false;
    function mesurer() {
      attente = false;
      var milieu = window.innerHeight / 2;
      var meilleure = etapes[0];
      var ecart = Infinity;
      etapes.forEach(function (etape) {
        var r = etape.getBoundingClientRect();
        var d = Math.abs(r.top + r.height / 2 - milieu);
        if (d < ecart) { ecart = d; meilleure = etape; }
      });
      activerEtape(bloc, etapes, meilleure.getAttribute('data-boucle-etape'));
    }
    function demander() {
      if (!attente) { attente = true; requestAnimationFrame(mesurer); }
    }
    window.addEventListener('scroll', demander, { passive: true });
    window.addEventListener('resize', demander);
    mesurer();
  }

  /* polymere.js s'annonce peut être au chargement du document : on attend ce moment pour décider */
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', repliBoucle);
  else repliBoucle();

  /* 2. Industries : photo qui suit le pointeur, ou se place près de la ligne qui reçoit le focus clavier */

  var blocIndustries = doc.querySelector('[data-industries]');
  var survolFin = window.matchMedia('(hover: hover) and (pointer: fine)');
  var largeur = window.matchMedia('(min-width: 900px)');

  if (blocIndustries && !capture) {
    var suiveur = blocIndustries.querySelector('[data-industries-suiveur]');
    var photos = suiveur ? Array.prototype.slice.call(suiveur.querySelectorAll('[data-industrie-photo]')) : [];
    var lignes = Array.prototype.slice.call(blocIndustries.querySelectorAll('[data-industrie]'));
    var cible = { x: 0, y: 0 };
    var position = { x: 0, y: 0 };
    var animation = null;
    var visible = false;

    function actif() { return survolFin.matches && largeur.matches && suiveur; }
    function miseEnPlace() { blocIndustries.classList.toggle('avec-suiveur', !!actif()); }
    miseEnPlace();
    if (survolFin.addEventListener) {
      survolFin.addEventListener('change', miseEnPlace);
      largeur.addEventListener('change', miseEnPlace);
    }

    function choisir(n) {
      photos.forEach(function (p) { p.classList.toggle('est-actif', p.getAttribute('data-industrie-photo') === String(n)); });
    }
    function poser() {
      suiveur.style.setProperty('--x', position.x.toFixed(1) + 'px');
      suiveur.style.setProperty('--y', position.y.toFixed(1) + 'px');
    }
    /* Interpolation douce vers le pointeur, arrêtée dès que la photo a rejoint sa cible */
    function avancer() {
      var f = reduit ? 1 : .16;
      position.x += (cible.x - position.x) * f;
      position.y += (cible.y - position.y) * f;
      poser();
      if (Math.abs(cible.x - position.x) > .3 || Math.abs(cible.y - position.y) > .3) animation = requestAnimationFrame(avancer);
      else animation = null;
    }
    function relancer() { if (!animation) animation = requestAnimationFrame(avancer); }

    /* La photo se place à droite du pointeur, centrée verticalement, sans sortir du bloc */
    function viser(x, y) {
      var l = suiveur.offsetWidth;
      var h = suiveur.offsetHeight;
      var max = blocIndustries.clientWidth - l;
      cible.x = Math.max(0, Math.min(max, x + 32));
      cible.y = y - h / 2;
    }
    function montrer(n, x, y, saut) {
      if (!actif()) return;
      choisir(n);
      viser(x, y);
      if (saut || !visible) { position.x = cible.x; position.y = cible.y; poser(); }
      visible = true;
      suiveur.classList.add('est-visible');
      relancer();
    }
    function cacher() {
      visible = false;
      suiveur.classList.remove('est-visible');
    }

    function suivreLigne(ligne) {
      var n = ligne.getAttribute('data-industrie');
      ligne.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse') return;
        var r = blocIndustries.getBoundingClientRect();
        montrer(n, e.clientX - r.left, e.clientY - r.top);
      });
      ligne.addEventListener('focus', function () {
        var nom = ligne.querySelector('.industrie__nom');
        var x = nom ? nom.offsetLeft + nom.scrollWidth : ligne.offsetWidth / 2;
        montrer(n, x, ligne.offsetTop + ligne.offsetHeight / 2, true);
      });
      ligne.addEventListener('blur', cacher);
    }
    lignes.forEach(suivreLigne);
    /* application ajoutée ou retirée en direct depuis le tableau de bord */
    doc.addEventListener('synboli:contenu', function () {
      photos = suiveur ? Array.prototype.slice.call(suiveur.querySelectorAll('[data-industrie-photo]')) : [];
      Array.prototype.forEach.call(blocIndustries.querySelectorAll('[data-industrie]'), function (l) {
        if (lignes.indexOf(l) < 0) { lignes.push(l); suivreLigne(l); }
      });
    });
    blocIndustries.addEventListener('pointermove', function (e) {
      if (!visible || e.pointerType !== 'mouse') return;
      var r = blocIndustries.getBoundingClientRect();
      viser(e.clientX - r.left, e.clientY - r.top);
      relancer();
    });
    blocIndustries.querySelector('.industries__liste').addEventListener('pointerleave', cacher);
  }
})();
