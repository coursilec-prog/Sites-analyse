/* Synboli, tableau de bord : aide et visites guidées
   Une visite montre les vrais écrans : un projecteur entoure l'élément en question, qui reste utilisable, et la visite avance avec vous.
   Repères : attributs data-guide posés par les vues ; si l'élément manque, la carte se place au centre et le texte suffit. */
(function () {
  'use strict';
  var T = window.Tableau, M = window.Magasin, h = T.h;
  /* une phrase par ligne */
  function phrases(t) { return t.split('. ').map(function (x) { return h`<p>${x}</p>`; }); }
  function surPage() { var r = T.route(); return r.vue === 'pages' && r.params[0] && r.params[0] !== 'nouvelle'; }
  function vers(v, p) { return function () { var r = T.route(); return r.vue === v && (!p || r.params[0] === p); }; }
  var PUBLIER = { cible: ['#publier'], titre: 'Mettez en ligne', texte: 'Vos visiteurs ne voient rien avant ce bouton. Il ouvre d’abord la liste de vos changements, avant et après, que vous pouvez rétablir un à un' };

  var VISITES = [
    { id: 'texte', titre: 'Modifier un texte', texte: 'Choisir une page, écrire dedans, mettre en ligne', icone: 'crayon', droit: 'modifier', etapes: [
      { route: '#/pages', cible: ['[data-guide=pages-liste]'], titre: 'Choisissez une page', texte: 'Toutes les pages du site sont ici. Ouvrez celle que vous voulez, ou continuez avec la page Énergie', fait: surPage, suite: '#/pages/energy' },
      { si: surPage, route: '#/pages/energy', cible: ['[data-guide=pages-editeur]'], titre: 'Cliquez un texte dans la page', texte: 'La page s’affiche comme pour vos visiteurs, et chaque texte s’écrit sur place' },
      { si: surPage, route: '#/pages/energy', cible: ['[data-guide=pages-champs]'], titre: 'Ou écrivez dans le volet', texte: 'Français et anglais, partie par partie. La page change pendant que vous écrivez' },
      { cible: ['#enregistre', '#publier'], titre: 'Rien à enregistrer', texte: 'Chaque frappe est gardée. Vous pouvez fermer le tableau de bord et reprendre plus tard' },
      PUBLIER,
      { route: '#/versions', cible: ['.versions__cote'], titre: 'Et si vous changez d’avis', texte: 'Chaque mise en ligne devient une version. Vous comparez, puis vous reprenez celle que vous voulez' }] },
    { id: 'actualite', titre: 'Publier une actualité', texte: 'Écrire, choisir la date, puis la rendre visible', icone: 'actualites', droit: 'modifier', etapes: [
      { route: '#/actualites', cible: ['[data-guide=actualites-nouvelle]'], titre: 'Ajoutez une actualité', texte: 'La liste reprend celles du site. Ce bouton en ouvre une nouvelle', fait: vers('actualites', 'nouvelle'), suite: '#/actualites/nouvelle' },
      { route: '#/actualites/nouvelle', cible: ['[data-guide=actualites-formulaire]'], titre: 'Remplissez la fiche', texte: 'Un titre, un texte court, une date et un lien, en français puis en anglais' },
      { route: '#/actualites/nouvelle', cible: ['[data-guide=actualites-statut]', '[data-guide=actualites-formulaire]'], titre: 'Choisissez son statut', texte: 'En brouillon, elle reste entre vous. Publiée, elle partira avec votre prochaine mise en ligne' },
      PUBLIER] },
    { id: 'application', titre: 'Créer une page Application', texte: 'Une page complète à partir du modèle du site', icone: 'molecule', droit: 'modifier', etapes: [
      { route: '#/pages', cible: ['[data-guide=pages-nouvelle]'], titre: 'Partez du modèle', texte: 'Un nouveau secteur reprend la mise en page des Applications existantes', fait: vers('pages', 'nouvelle'), suite: '#/pages/nouvelle' },
      { route: '#/pages/nouvelle', cible: ['[data-guide=pages-modele]'], titre: 'Décrivez le secteur', texte: 'Nom, accroche, usages, image : la page se construit avec vos réponses, sans une ligne de code' },
      { cible: ['#site', '#plus'], titre: 'Regardez avant de publier', texte: 'L’aperçu ouvre le site avec vos modifications, visibles de vous seul' },
      PUBLIER] }
  ];

  /* Visite guidée ------------------------------------------------------------------------------------------- */
  var enCours = null;
  function lancer(id) {
    if (enCours) enCours.finir();
    var v = VISITES.filter(function (x) { return x.id === id; })[0]; if (!v) return;
    if (!T.peut(v.droit)) { T.message('Cette visite demande un rôle qui peut modifier les contenus', { ton: 'alerte' }); return; }
    var i = -1, cible = null, depuis = 0, image = 0, retour = document.activeElement, dernier = '';
    var trou = h`<div class="guide__trou" aria-hidden="true"></div>`, carte = h`<section class="guide__carte" role="dialog" aria-label="Visite guidée, ${v.titre}" tabindex="-1"></section>`, boite = h`<div class="guide">${trou}${carte}</div>`;
    document.body.append(boite); document.documentElement.classList.add('en-visite');
    function trouver(e) { for (var k = 0; k < e.cible.length; k++) { var l = T.qq(e.cible[k]).filter(function (x) { var r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(x).visibility !== 'hidden'; }); if (l[0]) return l[0]; } return null; }
    function aller(n) {
      if (n >= v.etapes.length) { terminer(); return; }
      var e = v.etapes[n], bouge = false; i = n; cible = null; depuis = performance.now(); dernier = '';
      if (e.route && !(e.si && e.si()) && (location.hash || '#/accueil').split('?')[0] !== e.route) { bouge = true; T.aller(e.route); }
      carte.replaceChildren(h`<p class="mono guide__pas">${v.titre}<span>${T.nombre(n + 1)} sur ${T.nombre(v.etapes.length)}</span></p>`, h`<h2 class="t-m">${e.titre}</h2>`, h`<div class="guide__texte">${phrases(e.texte)}</div>`,
        h`<div class="guide__pied"><span class="guide__jauge" aria-hidden="true">${v.etapes.map(function (x, k) { return h`<i class="${k <= n ? 'plein' : ''}"></i>`; })}</span>${n ? h`<button type="button" class="bt bt--mini bt--nu" onclick=${function () { aller(n - 1); }}>Précédent</button>` : h`<button type="button" class="bt bt--mini bt--nu" onclick=${quitter}>Quitter</button>`}<button type="button" class="bt bt--mini bt--plein" data-suite onclick=${avancer}>${n + 1 < v.etapes.length ? 'Suivant' : 'Terminer'}</button></div>`,
        h`<button type="button" class="bt bt--icone bt--nu guide__fermer" aria-label="Quitter la visite" onclick=${quitter}>${T.icone('fermer', 16)}</button>`);
      T.annoncer(e.titre + '. ' + e.texte); setTimeout(function () { if (enCours) T.q('[data-suite]', carte).focus({ preventScroll: true }); }, bouge ? 420 : 60);
    }
    function avancer() { var e = v.etapes[i]; if (e.suite && !e.fait()) T.aller(e.suite); aller(i + 1); }
    /* le projecteur suit l'élément : défilement, redimensionnement, vue qui se charge */
    function suivre(t) {
      if (!enCours) return; image = requestAnimationFrame(suivre); var e = v.etapes[i]; if (!e) return;
      if (e.fait && t - depuis > 900 && e.fait()) { aller(i + 1); return; }
      if (!cible || !cible.isConnected) { cible = trouver(e); if (cible) { var r0 = cible.getBoundingClientRect(); if (r0.top < 70 || r0.bottom > innerHeight - 20) cible.scrollIntoView({ block: r0.height > innerHeight * .6 ? 'start' : 'center' }); } }
      var cl = carte.offsetWidth, ch = carte.offsetHeight, W = innerWidth, H = innerHeight, p, s;
      if (!cible) { if (t - depuis < 1600) { p = [-20, -20, 0, 0]; s = [(W - cl) / 2, (H - ch) / 2]; } else { p = [W / 2, H / 2, 0, 0]; s = [(W - cl) / 2, (H - ch) / 2]; } }
      else {
        var r = cible.getBoundingClientRect(), x1 = Math.max(6, r.left - 6), y1 = Math.max(6, r.top - 6), x2 = Math.min(W - 6, r.right + 6), y2 = Math.min(H - 6, r.bottom + 6);
        p = [x1, y1, Math.max(0, x2 - x1), Math.max(0, y2 - y1)];
        /* la carte prend le côté le plus libre, sinon elle se pose sur l'élément, en bas à droite */
        if (W < 720) s = [12, y1 > H / 2 ? 12 : H - ch - 12];
        else if (H - y2 > ch + 18) s = [x2 - cl > 12 && r.left > W / 2 ? x2 - cl : x1, y2 + 12];
        else if (x1 > cl + 24) s = [x1 - cl - 14, Math.min(Math.max(12, y1), H - ch - 12)];
        else if (W - x2 > cl + 24) s = [x2 + 14, Math.min(Math.max(12, y1), H - ch - 12)];
        else if (y1 > ch + 18) s = [x1, y1 - ch - 12];
        else s = [x2 - cl - 20, y2 - ch - 20];
      }
      var cle = p.concat(s).map(Math.round).join(); if (cle === dernier) return; dernier = cle;
      trou.style.cssText = 'left:' + p[0] + 'px;top:' + p[1] + 'px;width:' + p[2] + 'px;height:' + p[3] + 'px';
      carte.style.transform = 'translate(' + Math.round(Math.max(8, Math.min(s[0], W - cl - 8))) + 'px,' + Math.round(Math.max(8, s[1])) + 'px)'; boite.classList.add('prete');
    }
    function touches(ev) { if (ev.key === 'Escape' && !document.querySelector('dialog[open]')) { ev.stopPropagation(); quitter(); } }
    function finir() { if (!enCours) return; enCours = null; cancelAnimationFrame(image); document.removeEventListener('keydown', touches, true); document.documentElement.classList.remove('en-visite'); boite.remove(); }
    function quitter() { finir(); if (retour && retour.isConnected) retour.focus({ preventScroll: true }); T.message('Visite quittée, elle vous attend dans l’Aide', { ton: 'info' }); }
    function terminer() {
      finir(); var f = M.pref('visitesFaites') || []; if (f.indexOf(v.id) < 0) M.pref('visitesFaites', f.concat(v.id));
      var suite = VISITES.filter(function (x) { return f.indexOf(x.id) < 0 && x.id !== v.id; })[0];
      T.message('Visite terminée', suite ? { action: { texte: suite.titre, faire: function () { lancer(suite.id); } } } : {});
    }
    enCours = { finir: finir }; document.addEventListener('keydown', touches, true); aller(0); image = requestAnimationFrame(suivre);
  }
  T.visite = lancer;

  /* Réponses courtes ---------------------------------------------------------------------------------------- */
  var QUESTIONS = [
    { nom: 'Contenus', l: [
      ['Comment revenir sur une modification ?', 'Avant la mise en ligne, le bouton Mettre en ligne liste vos changements et chacun se rétablit. Après, ouvrez Versions et reprenez celle d’avant', '#/versions', 'Ouvrir Versions'],
      ['Faut il écrire en français et en anglais ?', 'Chaque texte a ses deux versions, côte à côte dans l’éditeur. Les boutons FR et EN de la barre haute changent la langue de l’aperçu', '#/pages', 'Ouvrir Pages'],
      ['Comment remplacer une image ?', 'Dans l’éditeur, cliquez l’image puis choisissez un fichier. Il est réduit pour rester rapide, et reste disponible dans Médias', '#/medias', 'Ouvrir Médias'],
      ['Comment masquer une page ?', 'Dans Réglages, partie Pages visibles. Ses liens disparaissent des menus, son contenu reste intact', '#/reglages/pages', 'Pages visibles'],
      ['Comment annoncer un salon ou une levée ?', 'Le bandeau d’annonce s’affiche en haut de toutes les pages, avec un lien et une date de fin si vous le souhaitez', '#/reglages/annonce', 'Bandeau d’annonce']] },
    { nom: 'Relations', l: [
      ['Où arrivent les défis matériau et les messages ?', 'Dans Demandes, triés par nature. Vous y répondez, ajoutez une note et suivez leur avancement', '#/demandes', 'Ouvrir Demandes'],
      ['Comment écrire aux inscrits ?', 'Newsletter réunit les inscrits et l’éditeur de lettres, en français et en anglais', '#/newsletter', 'Ouvrir Newsletter'],
      ['Comment donner accès à un collègue ?', 'Invitez le depuis Équipe et choisissez son rôle. Vous pouvez voir le tableau de bord comme lui avant de l’inviter', '#/equipe', 'Ouvrir Équipe']] },
    { nom: 'Démonstration', l: [
      ['Où vont mes essais ?', 'Dans ce navigateur, et nulle part ailleurs. Le site ouvert dans un autre onglet les affiche aussitôt', '', ''],
      ['Que veut dire « Exemple » ?', 'Ces demandes, inscrits et visites sont fictifs, pour montrer les écrans remplis. Un geste suffit à les retirer', '#/reglages/sauvegarde', 'Retirer les exemples'],
      ['Comment garder mon travail ?', 'Une sauvegarde réunit tout dans un seul fichier, que vous reprenez ici ou sur un autre ordinateur', '#/reglages/sauvegarde', 'Sauvegarde']] }
  ];

  var zone = null;
  function dessiner() {
    var faites = M.pref('visitesFaites') || [];
    zone.replaceChildren(h`<div class="visites">${VISITES.map(function (v, i) {
      var ok = faites.indexOf(v.id) >= 0;
      return h`<section class="fiche visite"><header><span class="visite__signe" aria-hidden="true">${T.icone(v.icone, 20)}</span><span class="mono pale">${T.nombre(v.etapes.length)} étapes</span>${ok ? T.badge('Suivie', 'vert') : null}</header><h2 class="t-m">${v.titre}</h2><p class="doux">${v.texte}</p>
        <ol class="visite__etapes">${v.etapes.map(function (e) { return h`<li>${e.titre}</li>`; })}</ol><button type="button" class="bt ${ok ? '' : 'bt--plein'}" data-droit="${v.droit}" onclick=${function () { lancer(v.id); }}>${T.icone('boussole', 16)}${ok ? 'Revoir la visite' : 'Commencer la visite'}</button></section>`;
    })}</div>`, h`<div class="grille aide__bas"><div class="c-8">${QUESTIONS.map(function (g) {
      return h`<section class="questions"><h2 class="mono">${g.nom}</h2>${g.l.map(function (x) { return h`<details><summary>${x[0]}${T.icone('chevron-bas', 16)}</summary><div>${phrases(x[1])}${x[2] ? h`<a class="bt bt--mini" href="${x[2]}">${x[3]}${T.icone('fleche-droite', 14)}</a>` : null}</div></details>`; })}</section>`;
    })}</div><section class="fiche c-4 aide__clavier"><header class="fiche__tete"><h2 class="fiche__titre">Au clavier</h2></header><div class="fiche__corps pile"><dl>${[['Rechercher, agir', ['Ctrl', 'K']], ['Mettre en ligne', ['Ctrl', 'Entrée']], ['Aller aux pages', ['G', 'P']], ['Aller aux demandes', ['G', 'D']], ['Changer de thème', ['T']]].map(function (x) { return h`<div><dt>${x[0]}</dt><dd>${x[1].map(function (k) { return h`<kbd class="touche">${k}</kbd>`; })}</dd></div>`; })}</dl><button type="button" class="bt bt--mini" onclick=${T.raccourcis}>${T.icone('clavier', 14)}Tous les raccourcis</button></div></section></div>`);
  }
  T.vue('aide', {
    titre: 'Aide',
    monter: function (el, params) {
      zone = h`<div></div>`; el.append(T.entete({ surtitre: 'Réglages', titre: 'Aide', texte: 'Trois visites sur les vrais écrans, puis les réponses aux questions courantes' }), zone); dessiner();
      if (params[0]) { T.aller('#/aide', true); setTimeout(function () { lancer(params[0]); }, 60); }
    },
    params: function (p) { if (p[0]) lancer(p[0]); }, langue: function () {}
  });
  VISITES.forEach(function (v) { T.action({ id: 'visite-' + v.id, titre: 'Visite guidée : ' + v.titre.charAt(0).toLowerCase() + v.titre.slice(1), icone: 'boussole', mots: 'aide apprendre tutoriel comment', droit: v.droit, faire: function () { lancer(v.id); } }); });
})();
