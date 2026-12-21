/* Synboli, accueil (chargé après main.js et polymere.js, avec defer)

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

    lignes.forEach(function (ligne) {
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
