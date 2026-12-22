/* Synboli, thème clair ou sombre (window.SynboliTheme), chargé par le fragment tete.html sur toutes les pages

   Le script en ligne de l'en tête du document a déjà posé <html data-theme="clair|sombre"> avant le premier rendu, dans cet ordre :
   paramètre ?theme=, choix du visiteur (localStorage synboli.ambiance), réglage du site (reglages.theme du magasin), sinon clair
   Ce fichier s'occupe de la suite : boutons, transition, et changement de réglage pendant que la page est ouverte

   [data-theme-bascule]           bouton de l'en tête : passe d'un thème à l'autre, aria-pressed vrai en sombre
   [data-theme-choix="sombre"]    boutons du menu mobile : un par thème, aria-pressed vrai sur le thème en cours

   SynboliTheme.valeur                      'clair' ou 'sombre'
   SynboliTheme.appliquer(theme, options)   options : garder (mémorise le choix du visiteur), origine (élément d'où part la transition), sec (sans transition)
   SynboliTheme.basculer(origine)

   À chaque changement, document émet « synboli:theme » (detail : 'clair' ou 'sombre'), après la pose de l'attribut :
   les visuels dessinés en JavaScript relisent alors leurs couleurs et se repeignent dans la même image */
(function () {
  'use strict';
  if (window.SynboliTheme) return;

  var doc = document, racine = doc.documentElement;
  var CLE = 'synboli.ambiance';
  var FONDS = { clair: '#ffffff', sombre: '#272836' };
  var brouillon = /[?&](apercu|edition)=1/.test(location.search);
  var enCours = null;

  var T = window.SynboliTheme = {
    valeur: racine.getAttribute('data-theme') === 'sombre' ? 'sombre' : 'clair',
    appliquer: appliquer,
    basculer: function (origine) { appliquer(T.valeur === 'sombre' ? 'clair' : 'sombre', { garder: true, origine: origine }); }
  };

  function calme() {
    return racine.classList.contains('capture') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function boutons() {
    var sombre = T.valeur === 'sombre';
    doc.querySelectorAll('[data-theme-bascule]').forEach(function (b) { b.setAttribute('aria-pressed', String(sombre)); });
    doc.querySelectorAll('[data-theme-choix]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-choix') === T.valeur)); });
  }

  function poser(theme) {
    T.valeur = theme;
    racine.setAttribute('data-theme', theme);
    var barre = doc.querySelector('meta[name="theme-color"]'), schema = doc.querySelector('meta[name="color-scheme"]');
    if (barre) barre.content = FONDS[theme];
    if (schema) schema.content = theme === 'sombre' ? 'dark' : 'light';
    boutons();
    doc.dispatchEvent(new CustomEvent('synboli:theme', { detail: theme }));
  }

  /* Le nouveau thème s'ouvre en disque depuis le bouton, comme le symbole de la marque ; sans View Transitions, un court fondu des couleurs */
  function appliquer(theme, options) {
    options = options || {};
    theme = theme === 'sombre' ? 'sombre' : 'clair';
    if (options.garder) { try { localStorage.setItem(CLE, theme); } catch (e) { /* stockage refusé : le choix vaut pour cette page */ } }
    if (theme === T.valeur) { boutons(); return; }
    if (options.sec || calme() || doc.hidden) { poser(theme); return; }

    if (!doc.startViewTransition) {
      racine.classList.add('theme-fondu');
      poser(theme);
      clearTimeout(enCours);
      enCours = setTimeout(function () { racine.classList.remove('theme-fondu'); }, 380);
      return;
    }
    var boite = options.origine && options.origine.getBoundingClientRect();
    var x = boite && boite.width ? boite.left + boite.width / 2 : window.innerWidth;
    var y = boite && boite.width ? boite.top + boite.height / 2 : 0;
    var rayon = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    racine.style.setProperty('--theme-x', x + 'px');
    racine.style.setProperty('--theme-y', y + 'px');
    racine.style.setProperty('--theme-r', Math.ceil(rayon) + 'px');
    racine.classList.add('theme-passage');
    var vue = doc.startViewTransition(function () { poser(theme); });
    enCours = vue;
    var fin = function () { if (enCours === vue) racine.classList.remove('theme-passage'); };
    vue.finished.then(fin, fin);
    vue.ready.catch(function () { /* transition remplacée par une autre : le thème est tout de même posé */ });
  }

  doc.addEventListener('click', function (e) {
    var bascule = e.target.closest && e.target.closest('[data-theme-bascule]');
    if (bascule) { T.basculer(bascule); return; }
    var choix = e.target.closest && e.target.closest('[data-theme-choix]');
    if (choix) appliquer(choix.getAttribute('data-theme-choix'), { garder: true, origine: choix });
  });

  /* Choix fait dans un autre onglet du site */
  window.addEventListener('storage', function (e) {
    if (e.key === CLE && !brouillon && !racine.hasAttribute('data-theme-fixe') && (e.newValue === 'sombre' || e.newValue === 'clair')) appliquer(e.newValue, { sec: true });
  });

  /* Réglages du site : thème par défaut et bouton visible ou non, y compris quand ils changent pendant la visite */
  function suivreReglages() {
    var M = window.Magasin;
    if (!M || !M.valeur) return;
    var r = M.valeur('reglages', brouillon ? 'travail' : 'enligne') || {};
    racine.toggleAttribute('data-theme-fixe', r.themeBouton === false);
    var choisi = null;
    if (/[?&]theme=(sombre|clair)(&|$)/.test(location.search)) return;
    if (!brouillon && r.themeBouton !== false) { try { choisi = localStorage.getItem(CLE); } catch (e) { choisi = null; } }
    if (choisi === 'sombre' || choisi === 'clair') return;
    var theme = r.theme === 'auto' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair') : r.theme;
    appliquer(theme, {});
  }
  boutons();
  doc.addEventListener('DOMContentLoaded', function () {
    if (window.Magasin) window.Magasin.ecouter(function (m) { if (/^(enligne|travail|tout)$/.test(m.sujet)) suivreReglages(); });
  });
})();
