/* Synboli, tableau de bord : versions du site
   Chaque mise en ligne garde une copie complète ; on compare deux états, puis on reprend celui que l'on veut. */
(function () {
  'use strict';
  var T = window.Tableau, M = window.Magasin, h = T.h;
  var zone = null, choisie = '', contre = 'avant', onglet = 'versions';

  function memes(a, b) { return JSON.stringify(a || {}) === JSON.stringify(b || {}); }
  /* états du plus récent au plus ancien : travail en cours, versions publiées, site d'origine */
  function etats() {
    var d = M.lire(), l = [], trouve = false;
    if (T.differences(d.enligne, d.travail).length) l.push({ id: 'travail', titre: 'Modifications en cours', note: 'Pas encore en ligne', contenu: d.travail, nature: 'travail' });
    d.versions.forEach(function (v, i) { var en = !trouve && memes(v.contenu, d.enligne); if (en) trouve = true; l.push({ id: v.id, titre: v.titre, date: v.date, contenu: v.contenu, enligne: en, nature: 'version', numero: d.versions.length - i }); });
    l.push({ id: 'origine', titre: 'Site d’origine', note: 'Tel que livré', contenu: {}, enligne: !trouve && memes(d.enligne, {}), nature: 'origine', numero: 0 });
    l.forEach(function (e, i) { e.precedent = l[i + 1] || null; e.n = e.precedent ? T.differences(e.precedent.contenu, e.contenu).length : 0; });
    return l;
  }

  /* la suite des versions dessinée comme un squelette de polymère : un maillon par version */
  function chaine(liste) {
    var trait = h('<svg class="maillons" aria-hidden="true"><path></path></svg>');
    function tracer() {
      var b = liste.getBoundingClientRect(), pts = T.qq('.maillon', liste).map(function (m) { var r = m.getBoundingClientRect(); return [r.left - b.left + r.width / 2, r.top - b.top + r.height / 2]; });
      trait.setAttribute('width', b.width); trait.setAttribute('height', b.height);
      trait.firstElementChild.setAttribute('d', pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(''));
    }
    var boite = h`<div class="versions__chaine">${trait}${liste}</div>`, ro = new ResizeObserver(tracer); ro.observe(liste); T.surQuitter(function () { ro.disconnect(); });
    return boite;
  }

  function reprendre(e) {
    var avant = M.contenu('travail'), n = T.differences(avant, e.contenu).length;
    T.confirmer({ surtitre: 'Reprendre une version', titre: 'Reprendre « ' + e.titre + ' » ?', texte: (n === 1 ? 'Un contenu change' : T.nombre(n) + ' contenus changent') + ' dans votre travail en cours, le site en ligne attend votre mise en ligne', action: 'Reprendre' }).then(function (ok) {
      if (!ok) return;
      if (e.nature === 'origine') { if (!T.peut('versions')) return; T.remanier(function (d) { d.travail = {}; }); M.noter('Version reprise : Site d’origine'); } else if (!M.restaurer(e.id)) return;
      T.aller('#/versions'); dessiner();
      T.message('Version reprise, à vérifier puis à mettre en ligne', { action: { texte: 'Mettre en ligne', faire: T.publier }, annuler: function () { T.remanier(function (d) { d.travail = avant; }); M.noter('Reprise de version annulée'); dessiner(); } });
    });
  }
  function renommer(e) {
    var c = T.champ({ libelle: 'Nom de la version', valeur: e.titre, max: 80, droit: null });
    T.modale({ surtitre: 'Version du ' + T.date(e.date), titre: 'Renommer cette version', contenu: c, classe: 'fenetre--courte', actions: [{ texte: 'Annuler' }, { texte: 'Renommer', principal: true, faire: function () {
      var t = c.valeur().trim(); if (!t) { c.erreur('À renseigner'); return false; }
      T.remanier(function (d) { d.versions.forEach(function (v) { if (v.id === e.id) v.titre = t; }); }); dessiner(); T.message('Version renommée');
    } }] });
  }

  function dessinerListe(l, e) {
    var liste = h`<ol class="versions__liste">${l.map(function (x) {
      return h`<li><a class="version ${x.nature === 'travail' ? 'version--travail' : ''}" href="#/versions/${x.id}" ${x.id === e.id ? 'aria-current="true"' : ''}>
        <span class="maillon ${x.enligne ? 'maillon--ligne' : ''}" aria-hidden="true"></span>
        <span class="version__noms"><strong>${x.titre}</strong><small>${x.date ? T.date(x.date, 'complet') : x.note}</small></span>
        ${x.enligne ? T.badge('En ligne', 'vert') : x.precedent && x.n ? h`<span class="version__n mono" aria-label="${T.nombre(x.n) + (x.n > 1 ? ' changements' : ' changement')}">${T.nombre(x.n)}</span>` : null}</a></li>`;
    })}</ol>`;
    return chaine(liste);
  }

  function dessinerVersions() {
    var l = etats(), d = M.lire(), e = l.filter(function (x) { return x.id === choisie; })[0] || l[0], ligne = d.enligne;
    var cibles = [];
    if (e.precedent) cibles.push({ v: 'avant', t: 'Version d’avant', contenu: e.precedent.contenu, nom: e.precedent.titre });
    if (!e.enligne && !(e.nature === 'travail' && e.precedent && e.precedent.enligne)) cibles.push({ v: 'ligne', t: 'Site en ligne', contenu: ligne, nom: 'le site en ligne' });
    if (e.nature !== 'travail' && l[0].nature === 'travail') cibles.push({ v: 'travail', t: 'Travail en cours', contenu: d.travail, nom: 'le travail en cours' });
    var c = cibles.filter(function (x) { return x.v === contre; })[0] || cibles[0] || null;
    /* on lit toujours du plus ancien au plus récent */
    var inverse = c && c.v !== 'avant' && e.nature !== 'travail', dif = !c ? [] : inverse ? T.differences(e.contenu, c.contenu) : T.differences(c.contenu, e.contenu);
    var choix = cibles.length > 1 ? h`<div class="segments" role="group" aria-label="Comparer avec">${cibles.map(function (x) { return h`<button type="button" aria-pressed="${String(x === c)}" onclick=${function () { contre = x.v; dessiner(); }}>${x.t}</button>`; })}</div>` : null;
    var egalTravail = memes(e.contenu, d.travail);
    var actions = [];
    if (e.nature === 'travail') actions.push(h`<button type="button" class="bt bt--cuivre" data-droit="publier" onclick=${T.publier}>${T.icone('publier', 16)}Vérifier et publier</button>`, h`<button type="button" class="bt" onclick=${function () { T.voirSite(true); }}>${T.icone('oeil', 16)}Aperçu</button>`);
    else if (!egalTravail) actions.push(h`<button type="button" class="bt bt--plein" data-droit="versions" onclick=${function () { reprendre(e); }}>${T.icone('retablir', 16)}Reprendre cette version</button>`);
    if (e.enligne) actions.push(h`<button type="button" class="bt" onclick=${function () { T.voirSite(); }}>${T.icone('externe', 16)}Voir le site</button>`);
    if (e.nature === 'version') actions.push(h`<button type="button" class="bt bt--icone bt--nu" aria-label="Renommer cette version" data-bulle="Renommer" data-droit="versions" onclick=${function () { renommer(e); }}>${T.icone('crayon', 16)}</button>`);
    zone.replaceChildren(h`<div class="versions">
      <aside class="versions__cote" aria-label="Versions">${dessinerListe(l, e)}</aside>
      <section class="fiche versions__detail" aria-label="Détail de la version">
        <header class="versions__tete"><div><p class="mono">${e.nature === 'version' ? 'Version ' + String(e.numero).padStart(2, '0') : e.nature === 'travail' ? 'En cours' : 'Départ'}</p><h2 class="t-l">${e.titre}</h2><p class="doux">${e.date ? T.date(e.date, 'long') + ' à ' + T.date(e.date, 'heure') : e.note}</p></div><div class="rang">${actions}</div></header>
        ${c ? h`<div class="versions__contre"><p>${dif.length ? h`<strong>${T.nombre(dif.length)}</strong> ${dif.length > 1 ? 'changements' : 'changement'} ${inverse ? 'entre cette version et ' + c.nom : 'depuis ' + (c.v === 'avant' ? '« ' + c.nom + ' »' : c.nom)}` : 'Aucune différence avec ' + (c.v === 'avant' ? '« ' + c.nom + ' »' : c.nom)}</p>${choix}</div>` : null}
        <div class="fiche__corps">${e.nature === 'origine' && !dif.length ? T.vide({ icone: 'drapeau', titre: 'Le site tel que livré', texte: l.length > 1 ? 'Les versions suivantes partent de cet état, vous pouvez y revenir à tout moment' : 'Votre première mise en ligne ajoutera un maillon à cette chaîne', action: l.length > 1 ? null : h`<a class="bt" href="#/pages">${T.icone('crayon', 16)}Modifier un texte</a>` })
        : dif.length ? T.listeDifferences(dif) : T.vide({ icone: 'comparer', titre: 'Les deux états sont identiques' })}</div>
      </section></div>`);
  }

  function dessinerJournal() {
    var j = M.liste('journal'), jours = {}, ordre = [];
    j.forEach(function (x) { var k = String(new Date(x.date).toDateString()); if (!jours[k]) { jours[k] = []; ordre.push(k); } jours[k].push(x); });
    function signe(t) { return /^Mise en ligne/.test(t) ? 'publier' : /^Version/.test(t) ? 'versions' : /annul/i.test(t) ? 'annuler' : /supprim|retir/i.test(t) ? 'corbeille' : /édia|mage/.test(t) ? 'image' : /embre|rôle|nvit|roits/i.test(t) ? 'equipe' : /emande|éponse|andidature/.test(t) ? 'demandes' : /ewsletter|ettre|nscri/.test(t) ? 'newsletter' : 'crayon'; }
    zone.replaceChildren(!j.length ? h`<section class="fiche">${T.vide({ icone: 'horloge', titre: 'Aucun geste pour l’instant', texte: 'Modifications, mises en ligne et changements d’équipe s’inscrivent ici' })}</section>` : h`<div class="journal">${ordre.map(function (k) {
      return h`<section class="journal__jour"><h2 class="mono">${T.date(jours[k][0].date, 'long')}</h2><ul class="liste fiche">${jours[k].map(function (x) { return h`<li class="liste__ligne"><span class="journal__signe" aria-hidden="true">${T.icone(signe(x.texte), 16)}</span><span class="liste__principal journal__texte">${x.texte}</span><span class="liste__fin">${T.date(x.date, 'heure')}</span></li>`; })}</ul></section>`;
    })}</div>`);
  }

  function dessiner() { if (onglet === 'journal') dessinerJournal(); else dessinerVersions(); T.qq('.onglets a').forEach(function (a) { if (a.dataset.o === onglet) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  function lire(p) { onglet = p[0] === 'journal' ? 'journal' : 'versions'; choisie = onglet === 'versions' ? p[0] || '' : choisie; }

  T.vue('versions', {
    titre: 'Versions',
    monter: function (el, params) {
      lire(params); contre = 'avant'; zone = h`<div></div>`;
      el.append(T.entete({ surtitre: 'Pilotage', titre: 'Versions', texte: 'Chaque mise en ligne garde une copie complète du site, comparable et réversible' }),
        h`<nav class="onglets" aria-label="Versions"><a href="#/versions" data-o="versions">${T.icone('versions', 16)}Versions</a><a href="#/versions/journal" data-o="journal">${T.icone('horloge', 16)}Journal</a></nav>`, zone);
      dessiner();
      var m = null; T.ecouter(function (x) { if (/^(travail|enligne|journal|tout)$/.test(x.sujet)) { clearTimeout(m); m = setTimeout(function () { if (zone.isConnected) dessiner(); }, 80); } });
    },
    params: function (p) { lire(p); dessiner(); var a = T.q('.version[aria-current]'); if (a) a.focus({ preventScroll: true }); if (innerWidth < 960 && p[0] && onglet === 'versions') T.q('.versions__detail').scrollIntoView({ block: 'start', behavior: T.calme ? 'instant' : 'smooth' }); },
    langue: function () {}
  });
  T.action({ id: 'journal', titre: 'Journal des modifications', icone: 'horloge', mots: 'historique activité', faire: function () { T.aller('#/versions/journal'); } });
})();
