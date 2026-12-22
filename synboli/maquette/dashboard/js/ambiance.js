/* Synboli, tableau de bord : ambiance et fenêtre « maquette », communes au tableau de bord et à l'écran de connexion (window.Ambiance)

   Le script en ligne de l'en tête a déjà posé <html data-theme> avant le premier rendu : clair, sauf choix contraire déjà fait dans ce navigateur
   [data-theme-bascule]           bouton de la barre : passe d'une ambiance à l'autre, aria-pressed vrai en sombre
   [data-theme-choix="sombre"]    vignettes de la fenêtre
   [data-maquette-ouvrir]         rouvre la fenêtre « maquette »

   À chaque changement, document émet « tableau:theme » et « synboli:theme » : graphiques et scènes 3D relisent leurs couleurs */
(function () {
  'use strict';
  var D = document, R = D.documentElement, CLE = 'synboli.tableau.ambiance', VUE = 'synboli-tableau-maquette-vue';
  var FONDS = { clair: '#f4f7f8', sombre: '#1e1f2a' }, enCours = null, fenetre = null;

  function calme() { return R.classList.contains('capture') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function valeur() { return R.dataset.theme === 'sombre' ? 'sombre' : 'clair'; }

  function boutons() {
    var t = valeur();
    D.querySelectorAll('[data-theme-bascule]').forEach(function (b) { b.setAttribute('aria-pressed', String(t === 'sombre')); });
    D.querySelectorAll('[data-theme-choix]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-choix') === t)); });
    var m = D.querySelector('meta[name=theme-color]'); if (m) m.content = FONDS[t];
  }
  function poser(t) {
    R.dataset.theme = t; boutons();
    D.dispatchEvent(new CustomEvent('tableau:theme', { detail: t })); D.dispatchEvent(new CustomEvent('synboli:theme', { detail: t }));
  }
  /* la nouvelle ambiance s'ouvre en disque depuis le bouton ; sans View Transitions, un court fondu des couleurs */
  function appliquer(t, origine) {
    try { localStorage.setItem(CLE, t); } catch (e) { /* refusé : le choix vaut pour cette page */ }
    if (t === valeur()) { boutons(); return; }
    if (calme() || D.hidden) { poser(t); return; }
    if (!D.startViewTransition) {
      R.classList.add('theme-fondu'); poser(t); clearTimeout(enCours);
      enCours = setTimeout(function () { R.classList.remove('theme-fondu'); }, 380); return;
    }
    var b = origine && origine.getBoundingClientRect && origine.getBoundingClientRect();
    if (!b || !b.width) { b = D.querySelector('[data-theme-bascule]'); b = b && b.getBoundingClientRect(); }
    var x = b && b.width ? b.left + b.width / 2 : innerWidth, y = b && b.width ? b.top + b.height / 2 : 0;
    R.style.setProperty('--theme-x', x + 'px'); R.style.setProperty('--theme-y', y + 'px');
    R.style.setProperty('--theme-r', Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 'px');
    R.classList.add('theme-passage');
    var v = enCours = D.startViewTransition(function () { poser(t); }), fin = function () { if (enCours === v) R.classList.remove('theme-passage'); };
    v.finished.then(fin, fin); v.ready.catch(function () { /* remplacée par une autre : l'ambiance est tout de même posée */ });
  }
  function basculer(origine) { appliquer(valeur() === 'sombre' ? 'clair' : 'sombre', origine); }

  /* Fenêtre « maquette » : une fois par visite, tableau de bord et connexion confondus */
  var MOTS = {
    fr: {
      titre: 'Ce tableau de bord est une maquette', chapo: 'Une proposition préparée pour Synboli\u00a0: toutes les actions fonctionnent, et ce que vous faites reste dans ce navigateur',
      choix: 'Choisissez l’ambiance, le bouton en haut à droite en change à tout moment', clair: 'Clair', sombre: 'Sombre',
      notes: ['Rien n’est envoyé ni publié sur synboli.com', 'Les chiffres, les demandes et les inscrits sont des exemples', 'Essayez sans crainte, tout se remet à zéro en un geste'],
      entrer: 'Découvrir le tableau de bord', site: 'Voir le site', signature: 'Maquette conçue par Levan Olhesashvili', fermer: 'Fermer', langue: 'Langue de cette fenêtre', page: '../fr/index.html'
    },
    en: {
      titre: 'This dashboard is a mockup', chapo: 'A proposal prepared for Synboli: every action works, and whatever you do stays in this browser',
      choix: 'Choose the look, the button at the top right switches at any time', clair: 'Light', sombre: 'Dark',
      notes: ['Nothing is sent or published on synboli.com', 'Figures, requests and subscribers are examples', 'Try anything, one click resets it all', 'The dashboard itself is in French, the content it manages in both languages'],
      entrer: 'Explore the dashboard', site: 'View the site', signature: 'Mockup designed by Levan Olhesashvili', fermer: 'Close', langue: 'Language of this window', page: '../index.html'
    }
  };
  function vignette(t, nom) {
    return '<button class="maquette__carte maquette__carte--' + t + '" type="button" data-theme-choix="' + t + '" aria-pressed="false"><span class="maquette__vue" aria-hidden="true"><span class="maquette__cote"><i></i><i></i><i></i><i></i></span><span class="maquette__page"><i></i><i></i><span><b></b><b></b><b></b><b></b></span></span></span><span class="maquette__nom">' + nom + '</span></button>';
  }
  function maquette() {
    if (fenetre) return;
    var retour = D.activeElement, d = fenetre = D.createElement('dialog'), langue = 'fr';
    try { sessionStorage.setItem(VUE, '1'); langue = localStorage.getItem('synboli.tableau.langue') === 'en' ? 'en' : 'fr'; } catch (e) { /* refusé */ }
    d.className = 'maquette'; d.setAttribute('aria-labelledby', 'maquette-titre');
    function ecrire(cible) {
      var m = MOTS[langue]; d.lang = langue;
      d.innerHTML = '<div class="maquette__boite"><div class="maquette__tete"><img src="../assets/img/symbole-synboli.svg" width="34" height="34" alt="">' +
        '<div class="maquette__langue" role="group" aria-label="' + m.langue + '"><button type="button" data-l="fr" lang="fr" aria-label="Français" aria-pressed="' + (langue === 'fr') + '">FR</button><button type="button" data-l="en" lang="en" aria-label="English" aria-pressed="' + (langue === 'en') + '">EN</button></div>' +
        '<button type="button" class="bt bt--icone bt--nu" data-fermer aria-label="' + m.fermer + '"><svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>' +
        '<h2 id="maquette-titre">' + m.titre + '</h2><p class="maquette__chapo">' + m.chapo + '</p>' +
        '<div role="group" aria-labelledby="maquette-choix"><p class="maquette__choix" id="maquette-choix">' + m.choix + '</p><div class="maquette__cartes">' + vignette('clair', m.clair) + vignette('sombre', m.sombre) + '</div></div>' +
        '<ul class="maquette__notes">' + m.notes.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
        '<div class="maquette__actions"><button type="button" class="bt bt--plein" data-fermer data-entree>' + m.entrer + '</button><a class="bt" href="' + m.page + '">' + m.site + '</a></div>' +
        '<p class="maquette__signature">' + m.signature + '</p></div>';
      boutons(); var f = cible && d.querySelector(cible); if (f && d.open) f.focus({ preventScroll: true });
    }
    function fermer() {
      if (fenetre !== d) return; fenetre = null; d.classList.add('sort');
      setTimeout(function () { if (d.open) d.close(); d.remove(); }, calme() ? 0 : 200);
      if (retour && retour.isConnected && retour !== D.body) retour.focus({ preventScroll: true });
    }
    ecrire(''); D.body.append(d); d.showModal(); ecrire('[data-entree]');
    d.addEventListener('cancel', function (ev) { ev.preventDefault(); fermer(); });
    var appui = null; d.addEventListener('pointerdown', function (ev) { appui = ev.target; });
    d.addEventListener('click', function (ev) {
      var l = ev.target.closest('[data-l]');
      if (l) { langue = l.dataset.l; ecrire('[data-l="' + langue + '"]'); }
      else if (ev.target.closest('[data-fermer]') || (ev.target === d && appui === d)) fermer();
    });
  }
  function premiere() {
    var vue = null; try { vue = sessionStorage.getItem(VUE); } catch (e) { vue = null; }
    if (!vue && !/[?&]capture=1/.test(location.search)) maquette();
  }

  D.addEventListener('click', function (ev) {
    var c = ev.target.closest && ev.target; if (!c) return;
    var b = c.closest('[data-theme-bascule]'), v = c.closest('[data-theme-choix]');
    if (b) basculer(b); else if (v) appliquer(v.getAttribute('data-theme-choix'), v); else if (c.closest('[data-maquette-ouvrir]')) maquette();
  });
  /* choix fait dans un autre onglet du tableau de bord */
  addEventListener('storage', function (ev) { if (ev.key === CLE && /^(clair|sombre)$/.test(ev.newValue) && ev.newValue !== valeur()) poser(ev.newValue); });
  /* l'impression se fait toujours sur papier blanc */
  var rendre = null;
  addEventListener('beforeprint', function () { if (valeur() === 'sombre') { rendre = 'sombre'; poser('clair'); } });
  addEventListener('afterprint', function () { if (rendre) { poser(rendre); rendre = null; } });
  try { localStorage.removeItem('synboli.tableau.theme'); } catch (e) { /* refusé */ }
  boutons();

  window.Ambiance = { valeur: valeur, appliquer: appliquer, basculer: basculer, calme: calme, maquette: maquette, premiere: premiere };
})();
