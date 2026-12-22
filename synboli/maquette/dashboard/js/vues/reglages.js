/* Synboli, tableau de bord : réglages du site
   Chaque champ écrit dans reglages (ou seo) de l'étage de travail, avec les clés lues par assets/js/contenu.js et theme.js.
   L'aperçu est la vraie page du site, ouverte avec ?apercu=1 : elle suit les modifications à chaque frappe. */
(function () {
  'use strict';
  var T = window.Tableau, M = window.Magasin, h = T.h;
  var ONGLETS = [
    { id: 'theme', nom: 'Apparence', icone: 'palette', apercu: 'haut' },
    { id: 'coordonnees', nom: 'Coordonnées', icone: 'lieu', apercu: 'pied' },
    { id: 'annonce', nom: 'Bandeau d’annonce', icone: 'megaphone', apercu: 'haut' },
    { id: 'pages', nom: 'Pages visibles', icone: 'oeil', apercu: 'haut' },
    { id: 'referencement', nom: 'Référencement', icone: 'recherche' },
    { id: 'sauvegarde', nom: 'Sauvegarde', icone: 'sauvegarde' }
  ];
  var actif = 'theme', zone = null, volet = null, cadre = null, onglets = null;

  function reglage(c) { var v = M.valeur('reglages.' + c, 'travail'); return v === undefined || v === null ? T.origine('reglages.' + c) : v; }

  /* Aperçu : le site à sa vraie largeur, réduit pour tenir dans le cadre --------------------------------- */
  function Apercu() {
    var appareil = innerWidth < 720 ? 390 : 1280, pret = false, ou = 'haut', simule = null;
    var fenetre = h`<iframe class="apercu__page" title="Aperçu du site avec vos modifications" tabindex="-1"></iframe>`, boite = h`<div class="apercu__cadre">${fenetre}<div class="chargement"></div></div>`;
    var choix = h`<div class="segments" role="group" aria-label="Appareil">${[[1280, 'ordinateur', 'Ordinateur'], [390, 'mobile', 'Téléphone']].map(function (x) { return h`<button type="button" aria-label="${x[2]}" data-bulle="${x[2]}" aria-pressed="${String(x[0] === appareil)}" onclick=${function (ev) { appareil = x[0]; T.qq('button', choix).forEach(function (b) { b.setAttribute('aria-pressed', String(b === ev.currentTarget)); }); ajuster(); setTimeout(placer, 250); }}>${T.icone(x[1], 16)}</button>`; })}</div>`;
    var auto = h`<div class="segments" role="group" aria-label="Appareil du visiteur" hidden>${[['clair', 'soleil', 'Appareil en clair'], ['sombre', 'lune', 'Appareil en sombre']].map(function (x) { return h`<button type="button" data-t="${x[0]}" aria-label="${x[2]}" data-bulle="${x[2]}" onclick=${function () { simuler(x[0]); }}>${T.icone(x[1], 16)}</button>`; })}</div>`;
    var ouvrir = h`<a class="bt bt--mini bt--nu" target="_blank" rel="noopener">Ouvrir${T.icone('externe', 14)}</a>`;
    var el = h`<section class="fiche apercu" aria-label="Aperçu en direct"><header class="fiche__tete"><h2 class="fiche__titre">Aperçu en direct</h2><span class="fiche__num" data-taille></span><div class="fiche__outils">${auto}${choix}${ouvrir}</div></header>${boite}</section>`;
    function adresse() { return '../' + (T.langue === 'fr' ? 'fr/' : '') + 'index.html?apercu=1'; }
    function charger() { pret = false; boite.classList.add('charge'); fenetre.src = adresse() + '&capture=1'; ouvrir.href = adresse(); }
    function ajuster() {
      var l = boite.clientWidth; if (!l) return; var tel = appareil === 390, H = tel ? 780 : 900, e = tel ? Math.min(.78, l / 430) : l / appareil;
      fenetre.style.width = appareil + 'px'; fenetre.style.height = H + 'px'; fenetre.style.transform = 'scale(' + e + ')'; fenetre.style.left = tel ? (l - 390 * e) / 2 + 'px' : 0;
      boite.style.height = Math.round(H * e) + (tel ? 40 : 0) + 'px'; fenetre.style.top = tel ? '20px' : 0; boite.classList.toggle('apercu__cadre--tel', tel);
      T.q('[data-taille]', el).textContent = T.nombre(appareil) + ' px';
    }
    function placer() { try { var w = fenetre.contentWindow; w.scrollTo({ top: ou === 'pied' ? w.document.documentElement.scrollHeight : 0, behavior: 'instant' }); } catch (e) { /* page en cours de chargement */ } }
    function simuler(t) { simule = t; try { fenetre.contentWindow.SynboliTheme.appliquer(t, { sec: true }); } catch (e) { return; } marquerAuto(); }
    function marquerAuto() {
      var a = reglage('theme') === 'auto'; auto.hidden = !a; if (!a) { simule = null; return; }
      if (!simule) try { simule = fenetre.contentWindow.SynboliTheme.valeur; } catch (e) { simule = 'clair'; }
      T.qq('button', auto).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.t === simule)); });
    }
    fenetre.addEventListener('load', function () { pret = true; boite.classList.remove('charge'); ajuster(); setTimeout(placer, 120); marquerAuto(); });
    var ro = new ResizeObserver(ajuster); ro.observe(boite); T.surQuitter(function () { ro.disconnect(); });
    charger();
    return { el: el, langue: charger, montrer: function (o) { if (o !== ou) { ou = o; if (pret) placer(); } }, suivre: function () { setTimeout(function () { marquerAuto(); if (ou === 'pied') placer(); }, 420); }, ajuster: ajuster };
  }

  function bloc(titre, texte, contenu) { return h`<section class="reglage"><header><h2 class="t-m">${titre}</h2>${texte ? h`<p class="doux">${texte}</p>` : null}</header>${contenu}</section>`; }

  /* Apparence ---------------------------------------------------------------------------------------------- */
  function maquette(t) { return h`<span class="mini mini--${t}" aria-hidden="true"><span class="mini__barre"></span><span class="mini__titre"></span><span class="mini__titre mini__titre--court"></span><span class="mini__bouton"></span><span class="mini__nuage"></span></span>`; }
  function apparence() {
    var CHOIX = [['clair', 'Clair', 'Fond blanc, tel que livré'], ['sombre', 'Sombre', 'Bleu nuit de votre palette'], ['auto', 'Automatique', 'Suit l’appareil du visiteur']];
    var carte = h`<div class="themes" role="radiogroup" aria-label="Thème par défaut">${CHOIX.map(function (c) {
      return h`<label class="theme"><input type="radio" class="sr" name="theme-site" value="${c[0]}" ${reglage('theme') === c[0] ? 'checked' : ''} data-droit="reglages" onchange=${function () { T.poserValeur('reglages.theme', c[0], 'Thème par défaut : ' + c[1].toLowerCase()); }}>
        <span class="theme__dessin">${c[0] === 'auto' ? [maquette('clair'), maquette('sombre')] : maquette(c[0])}</span><span class="theme__nom"><strong>${c[1]}</strong><small>${c[2]}</small></span><span class="theme__signe" aria-hidden="true">${T.icone('coche', 14)}</span></label>`;
    })}</div>`;
    var choisi = null; try { choisi = localStorage.getItem('synboli.ambiance'); } catch (e) { choisi = null; }
    var rappel = choisi === 'sombre' || choisi === 'clair' ? h`<div class="note">${T.icone('info', 16)}<p>Sur ce navigateur, vous avez vous même choisi le thème ${choisi} depuis le site : comme pour vos visiteurs, ce choix passe avant le réglage</p><button type="button" class="bt bt--mini" onclick=${function (ev) { localStorage.removeItem('synboli.ambiance'); ev.currentTarget.closest('.note').remove(); T.message('Votre choix est oublié, le réglage du site s’applique'); }}>Oublier mon choix</button></div>` : null;
    return h`<div class="pile">${bloc('Thème par défaut', 'Celui que découvre un visiteur à sa première visite', h`<div class="pile">${carte}${rappel}</div>`)}
      ${bloc('Bouton de thème', '', T.champ({ libelle: 'Laisser le visiteur choisir', type: 'bascule', chemin: 'reglages.themeBouton', aide: 'Affiche le bouton clair ou sombre dans l’en tête et le menu du téléphone', action: 'Bouton de thème modifié' }))}
      ${bloc('Couleurs', 'Votre palette, chaque teinte en texte sur le fond où elle se lit', h`<ul class="palette-marque">${[['Nuit', '#272836', 'Sur blanc 14,5'], ['Anthracite', '#363537', 'Sur blanc 12,2'], ['Acier', '#759AAB', 'Sur nuit 4,8'], ['Cuivre', '#D49C6A', 'Sur nuit 6,1'], ['Sable', '#E4D7C5', 'Sur nuit 10,3'], ['Vert', '#005348', 'Sur blanc 9'], ['Carmin', '#9F2436', 'Sur blanc 7,5'], ['Gris clair', '#D6D5D7', 'Sur nuit 9,9']].map(function (c) { return h`<li><button type="button" style="--c:${c[1]}" aria-label="${c[0]}, copier ${c[1]}" onclick=${function () { T.copier(c[1], c[1] + ' copié'); }}><span class="palette-marque__c"></span><strong>${c[0]}</strong><span class="mono" data-brut>${c[1]}</span><small>${c[2]}</small></button></li>`; })}</ul>`)}</div>`;
  }

  /* Coordonnées -------------------------------------------------------------------------------------------- */
  function coordonnees() {
    function c(cle, libelle, type, aide, plus) { return T.champ(Object.assign({ libelle: libelle, type: type || 'texte', chemin: 'reglages.contact.' + cle, aide: aide, action: 'Coordonnées modifiées' }, plus || {})); }
    return h`<div class="pile">${bloc('Adresses e-mail', 'Remplacées partout : en tête, pied, page Contact, pages légales', h`<div class="pile">${c('email', 'Contact', 'email', '', { obligatoire: true })}${c('emploi', 'Candidatures', 'email', 'Affichée sur la page Carrières', { obligatoire: true })}</div>`)}
      ${bloc('Adresse', '', h`<div class="reglage__duo">${c('adresse', 'Rue', 'texte', '', { obligatoire: true, classe: 'large' })}${c('ville', 'Code postal et ville', 'texte', '', { obligatoire: true })}${c('pays', 'Pays')}</div>`)}
      ${bloc('Réseau', '', c('linkedin', 'Page LinkedIn', 'url', 'Tous les liens LinkedIn du site mènent à cette adresse', { controle: function (v) { return /^https:\/\/([a-z]+\.)?linkedin\.com\/.+/.test(v) ? '' : 'Collez l’adresse complète de votre page LinkedIn'; } }))}</div>`;
  }

  /* Bandeau ------------------------------------------------------------------------------------------------- */
  function bandeau() {
    var etat = h`<div></div>`, pages = T.contenus.pages().filter(function (p) { return p.id !== '404'; });
    function ch(c) { return function (l) { return 'reglages.annonce.' + l + '.' + c; }; }
    var texte = T.champ({ libelle: 'Message', bilingue: true, chemin: ch('texte'), max: 90, placeholder: 'Synboli sera à Slush, à Helsinki', action: 'Bandeau modifié', surChange: dire });
    var bouton = T.champ({ libelle: 'Texte du lien', bilingue: true, chemin: ch('lienTexte'), placeholder: 'Lire l’annonce', max: 30, action: 'Bandeau modifié' });
    var lien = reglage('annonce.lien') || '', interne = !lien || pages.some(function (p) { return p.chemin === lien; });
    var autre = T.champ({ libelle: 'Adresse du lien', type: 'url', valeur: interne ? '' : lien, droit: 'reglages', surChange: function (v, l, err) { if (!err) T.ecrire('reglages.annonce.lien', v, { action: 'Bandeau modifié' }); } }); autre.hidden = interne;
    var vers = T.champ({ libelle: 'Le lien mène à', type: 'choix', droit: 'reglages', valeur: interne ? lien : 'autre', options: [{ v: '', t: 'Aucun lien' }].concat(pages.map(function (p) { return { v: p.chemin, t: p.titre.fr }; }), [{ v: 'autre', t: 'Une autre adresse' }]), surChange: function (v) { autre.hidden = v !== 'autre'; if (v !== 'autre') T.poserValeur('reglages.annonce.lien', v, 'Bandeau modifié'); else autre.controle.focus(); } });
    var active = T.champ({ libelle: 'Afficher le bandeau', type: 'bascule', chemin: 'reglages.annonce.active', aide: 'En haut de toutes les pages, le visiteur peut le refermer', action: 'Affichage du bandeau modifié', surChange: dire });
    var fin = T.champ({ libelle: 'Retirer après le', type: 'date', chemin: 'reglages.annonce.fin', aide: 'Facultatif : le bandeau disparaît le lendemain', action: 'Bandeau modifié', surChange: dire });
    function dire() {
      setTimeout(function () {
        var v = texte.valeur(), oui = active.valeur(), f = fin.valeur(), t = !oui ? '' : !v.fr.trim() && !v.en.trim() ? 'Écrivez un message pour que le bandeau s’affiche' : !v.en.trim() ? 'Sans version anglaise, le bandeau n’apparaît que sur le site français' : !v.fr.trim() ? 'Sans version française, le bandeau n’apparaît que sur le site anglais' : f && new Date(f + 'T23:59:59') < new Date() ? 'La date de fin est passée, le bandeau ne s’affiche plus' : '';
        etat.replaceChildren(t ? h`<div class="note note--alerte">${T.icone('alerte', 16)}<p>${t}</p></div>` : '');
      }, 0);
    }
    dire();
    return h`<div class="pile">${bloc('Affichage', '', h`<div class="pile">${active}${etat}</div>`)}${bloc('Contenu', 'Dans les deux langues, une seule ligne courte', h`<div class="pile">${texte}${vers}${autre}${bouton}${fin}</div>`)}</div>`;
  }

  /* Pages visibles ------------------------------------------------------------------------------------------ */
  function visibles() {
    var masquees = (reglage('masquees') || []).slice(), g = {}, compte = h`<p class="doux petit" role="status"></p>`;
    T.contenus.amorce().pages.forEach(function (p) { if (p.id !== '404') (g[p.groupe] = g[p.groupe] || []).push(p); });
    function dire() { compte.textContent = masquees.length ? T.nombre(masquees.length) + (masquees.length > 1 ? ' pages masquées : leurs liens disparaissent des menus, leur adresse mène à la page introuvable' : ' page masquée : ses liens disparaissent des menus, son adresse mène à la page introuvable') : 'Toutes les pages sont visibles'; }
    dire();
    var creees = T.contenus.pages().filter(function (p) { return p.creee; });
    return h`<div class="pile">${bloc('Pages visibles', 'Masquer une page ne l’efface pas, elle revient telle quelle', h`<div class="pile pile--serree">${compte}${Object.keys(g).map(function (n) {
      return h`<fieldset class="visibles"><legend class="mono">${n}</legend>${g[n].map(function (p) {
        var fixe = p.id === 'index' ? 'Toujours visible' : /^(legal|privacy)$/.test(p.id) ? 'Obligatoire' : '';
        return h`<div class="visibles__ligne"><span><strong>${p.titre.fr}</strong><small class="mono" data-brut>/${p.chemin}</small></span>${fixe ? h`<span class="pale petit">${T.icone('cadenas', 14)}${fixe}</span>` : h`<button type="button" class="bascule" role="switch" aria-checked="${String(masquees.indexOf(p.id) < 0)}" aria-label="${p.titre.fr}, visible" data-droit="reglages" onclick=${function (ev) {
          var b = ev.currentTarget, voir = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(voir));
          masquees = masquees.filter(function (x) { return x !== p.id; }); if (!voir) masquees.push(p.id);
          T.poserValeur('reglages.masquees', masquees, (voir ? 'Page affichée : ' : 'Page masquée : ') + p.titre.fr); dire();
        }}><span></span></button>`}</div>`;
      })}</fieldset>`;
    })}</div>`)}${creees.length ? bloc('Pages Applications créées', 'Leur statut, brouillon ou publiée, se règle dans l’éditeur', h`<ul class="liste reglage__liste">${creees.map(function (p) { return h`<li><a class="liste__ligne" href="#/pages/${p.id}"><span class="liste__principal"><span class="liste__titre">${p.titre.fr}</span></span>${T.badge(p.statut === 'publie' ? 'Publiée' : 'Brouillon', p.statut === 'publie' ? 'vert' : 'attente')}</a></li>`; })}</ul>`) : null}</div>`;
  }

  /* Référencement ------------------------------------------------------------------------------------------- */
  function seoDe(p, l) { var o = (p.seo || {})[l] || {}, v = M.valeur(['seo', p.id, l], 'travail') || {}; return { titre: v.titre || o.titre || '', description: v.description || o.description || '' }; }
  function referencement() {
    var P = T.contenus.amorce().pages, accueil = P.filter(function (p) { return p.id === 'index'; })[0];
    if (!accueil) return T.vide({ icone: 'recherche', titre: 'Aucune page à décrire' });
    var google = h`<div class="google"></div>`, partage = h`<div class="partage"></div>`;
    function dessiner() {
      var l = titre.valeur, s = { titre: titre.valeur(T.langue), description: description.valeur(T.langue) }, adr = 'synboli.com' + (T.langue === 'fr' ? ' › fr' : '');
      google.replaceChildren(h`<div class="google__site"><img src="../assets/img/favicon.svg" width="26" height="26" alt=""><span><strong>Synboli</strong><small data-brut>${adr}</small></span></div>`, h`<p class="google__titre">${couper(s.titre, 60)}</p>`, h`<p class="google__texte">${couper(s.description, 158)}</p>`);
      partage.replaceChildren(h`<img src="../assets/img/partage.jpg" width="1200" height="630" alt="Image de partage du site">`, h`<div><small data-brut>synboli.com</small><strong>${s.titre}</strong><p>${couper(s.description, 110)}</p></div>`);
    }
    /* comme un moteur de recherche : coupé au mot, sans signe */
    function couper(t, n) { t = String(t); return t.length <= n ? t : t.slice(0, n + 1).replace(/\s+\S*$/, ''); }
    function ecrire(c) { return function (l) { return ['seo', 'index', l, c].join('.'); }; }
    function change() { setTimeout(dessiner, 0); clearTimeout(change.m); change.m = setTimeout(dessinerTable, 700); }
    var titre = T.champ({ libelle: 'Titre du site', bilingue: true, chemin: ecrire('titre'), max: 60, obligatoire: true, aide: 'Affiché dans l’onglet et dans les résultats de recherche', action: 'Référencement de l’accueil modifié', surChange: change });
    var description = T.champ({ libelle: 'Description', type: 'zone', lignes: 3, bilingue: true, chemin: ecrire('description'), max: 160, obligatoire: true, aide: 'Une phrase qui donne envie de cliquer', action: 'Référencement de l’accueil modifié', surChange: change });
    var table = h`<div></div>`;
    function mesure(n, min, max) { return h`<span class="mesure ${n < min || n > max ? 'mesure--alerte' : ''}"><span style="--l:${Math.min(100, n / max * 100)}%"></span>${T.nombre(n)}</span>`; }
    function dessinerTable() {
      table.replaceChildren(h`<div class="table-cadre"><table class="table table--cartes"><thead><tr><th scope="col">Page</th><th scope="col">Titre</th><th scope="col">Description</th><th scope="col"><span class="sr">Action</span></th></tr></thead><tbody>${P.filter(function (p) { return p.id !== '404'; }).map(function (p) {
        var s = seoDe(p, T.langue); return h`<tr><th scope="row">${p.titre.fr}</th><td data-nom="Titre">${mesure(s.titre.length, 15, 65)}</td><td data-nom="Description">${mesure(s.description.length, 50, 170)}</td><td class="table__fin"><a class="bt bt--mini bt--nu" href="#/pages/${p.id}?volet=seo" aria-label="Ouvrir ${p.titre.fr}">Ouvrir${T.icone('fleche-droite', 14)}</a></td></tr>`;
      })}</tbody></table></div>`);
    }
    referencement.redessiner = function () { dessiner(); dessinerTable(); };
    dessiner(); dessinerTable();
    return h`<div class="grille"><div class="c-6 pile">${bloc('Page d’accueil', 'Les autres pages se règlent dans leur éditeur', h`<div class="pile">${titre}${description}</div>`)}</div>
      <div class="c-6 pile"><section class="fiche"><header class="fiche__tete"><h2 class="fiche__titre">Dans un moteur de recherche</h2></header><div class="fiche__corps">${google}</div></section><section class="fiche"><header class="fiche__tete"><h2 class="fiche__titre">Partagé sur un réseau</h2></header><div class="fiche__corps">${partage}</div></section></div>
      <section class="fiche c-12"><header class="fiche__tete"><h2 class="fiche__titre">Toutes les pages</h2><span class="fiche__num">Nombre de caractères</span></header>${table}</section></div>`;
  }

  /* Sauvegarde ---------------------------------------------------------------------------------------------- */
  function sauvegarde() {
    var d = M.lire(), n = T.differences({}, d.travail).length, reel = { d: d.demandes.filter(function (x) { return !x.exemple; }).length, i: d.inscrits.filter(function (x) { return !x.exemple; }).length };
    var fichier = h`<input type="file" accept="application/json,.json" class="sr" aria-label="Choisir une sauvegarde" onchange=${function (ev) { lire(ev.currentTarget.files[0]); ev.currentTarget.value = ''; }}>`;
    var depot = h`<label class="depot" data-droit="reglages">${fichier}${T.icone('televerser', 22)}<strong>Déposez une sauvegarde ici</strong><span class="doux">ou choisissez un fichier sur votre ordinateur</span></label>`;
    ['dragover', 'dragleave', 'drop'].forEach(function (t) { depot.addEventListener(t, function (ev) { ev.preventDefault(); depot.classList.toggle('depot--vise', t === 'dragover'); if (t === 'drop' && ev.dataTransfer.files[0]) lire(ev.dataTransfer.files[0]); }); });
    function lire(f) {
      if (!f) return; if (!T.peut('reglages')) { T.message('Votre rôle ne permet pas cette action', { ton: 'alerte' }); return; }
      f.text().then(function (t) {
        var j; try { j = JSON.parse(t); if (!j || j.version !== 1 || !j.travail || typeof j.travail !== 'object') throw new Error('format'); } catch (e) { T.message('Ce fichier n’est pas une sauvegarde du tableau de bord', { ton: 'alerte' }); return; }
        var k = T.differences({}, j.travail).length;
        T.modale({ surtitre: 'Reprendre une sauvegarde', titre: j.sauvegarde ? 'Sauvegarde du ' + T.date(j.sauvegarde, 'complet') : 'Sauvegarde à reprendre', texte: 'Elle remplace tout le contenu actuel de ce tableau de bord', contenu: resume([['Modifications du site', k], ['Versions', (j.versions || []).length], ['Demandes', (j.demandes || []).length], ['Inscrits', (j.inscrits || []).length], ['Images', (j.medias || []).length]]),
          actions: [{ texte: 'Annuler' }, { texte: 'Reprendre cette sauvegarde', principal: true, faire: function () { T.reprendre(j).then(function (retour) { T.message('Sauvegarde reprise', { annuler: retour }); }, function () { T.message('Les images n’ont pas pu être reprises', { ton: 'alerte' }); }); } }] });
      });
    }
    return h`<div class="grille"><section class="fiche c-6"><header class="fiche__tete"><h2 class="fiche__titre">Télécharger une sauvegarde</h2></header><div class="fiche__corps pile">
        <p class="doux">Un seul fichier avec vos textes, réglages, versions, demandes, inscrits et images</p>${resume([['Modifications du site', n], ['Versions', d.versions.length], ['Demandes reçues', reel.d], ['Inscrits', reel.i], ['Images ajoutées', d.medias.length]])}
        <div class="rang"><button type="button" class="bt bt--plein" data-droit="exporter" onclick=${T.sauvegarder}>${T.icone('telecharger', 16)}Télécharger</button></div></div></section>
      <section class="fiche c-6"><header class="fiche__tete"><h2 class="fiche__titre">Reprendre une sauvegarde</h2></header><div class="fiche__corps pile"><p class="doux">Pour retrouver votre travail sur un autre ordinateur, ou revenir en arrière</p>${depot}</div></section>
      <section class="fiche c-12 zone-zero"><header class="fiche__tete"><h2 class="fiche__titre">Repartir de zéro</h2></header>
        ${[['Retirer les exemples', 'Demandes, inscrits, lettres, membres et visites marqués « Exemple »', 'Retirer', T.retirerExemples, !T.exemples()],
      ['Revenir au site d’origine', 'Textes, images, actualités et réglages tels que livrés, à vérifier puis à mettre en ligne', 'Revenir', function () { T.confirmer({ titre: 'Revenir au site d’origine ?', texte: 'Le contenu en cours est remplacé, le site en ligne ne change pas avant votre mise en ligne', action: 'Revenir', danger: true }).then(function (ok) { if (!ok) return; var avant = M.contenu('travail'); T.remanier(function (x) { x.travail = {}; }); T.rafraichir(); T.message('Le contenu d’origine est repris', { annuler: function () { T.remanier(function (x) { x.travail = avant; }); T.rafraichir(); } }); }); }, !n],
      ['Tout remettre à zéro', 'Efface tout ce que ce navigateur a gardé, puis recharge les exemples', 'Tout effacer', T.toutRemettre, false]].map(function (x) { return h`<div class="zone-zero__ligne"><div><strong>${x[0]}</strong><p class="doux petit">${x[1]}</p></div><button type="button" class="bt ${x[2] === 'Tout effacer' ? 'bt--danger' : ''}" data-droit="reglages" ${x[4] ? 'disabled' : ''} onclick=${x[3]}>${x[2]}</button></div>`; })}</section></div>`;
  }
  function resume(l) { return h`<dl class="resume">${l.map(function (x) { return h`<div><dt>${x[0]}</dt><dd>${T.nombre(x[1])}</dd></div>`; })}</dl>`; }

  /* Assemblage ---------------------------------------------------------------------------------------------- */
  var DESSIN = { theme: apparence, coordonnees: coordonnees, annonce: bandeau, pages: visibles, referencement: referencement, sauvegarde: sauvegarde };
  function ouvrir(id) {
    actif = DESSIN[id] ? id : 'theme'; var o = ONGLETS.filter(function (x) { return x.id === actif; })[0];
    T.qq('a', onglets).forEach(function (a) { if (a.dataset.id === actif) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else a.removeAttribute('aria-current'); });
    zone.classList.toggle('reglages--seul', !o.apercu); volet.replaceChildren(DESSIN[actif]());
    if (o.apercu) { if (!cadre) { cadre = Apercu(); zone.append(cadre.el); } cadre.el.hidden = false; cadre.montrer(o.apercu); cadre.ajuster(); } else if (cadre) cadre.el.hidden = true;
  }
  T.vue('reglages', {
    titre: 'Réglages du site',
    monter: function (el, params) {
      cadre = null; volet = h`<div class="reglages__volet"></div>`; zone = h`<div class="reglages">${volet}</div>`;
      onglets = h`<nav class="onglets" aria-label="Réglages">${ONGLETS.map(function (o) { return h`<a href="#/reglages/${o.id}" data-id="${o.id}">${T.icone(o.icone, 16)}${o.nom}</a>`; })}</nav>`;
      el.append(T.entete({ surtitre: 'Réglages', titre: 'Réglages du site', texte: 'Chaque changement se voit tout de suite dans l’aperçu, puis sur le site à la mise en ligne' }), onglets, zone);
      ouvrir(params[0] || 'theme');
      /* une valeur changée ailleurs (rétablie, annulée, reprise ou modifiée dans un autre onglet) se relit aussitôt dans les champs */
      var ici = false, minuteur = 0, geste = function (e) { ici = volet.contains(e.target); };
      ['pointerdown', 'keydown'].forEach(function (n) { document.addEventListener(n, geste, true); T.surQuitter(function () { document.removeEventListener(n, geste, true); }); });
      T.ecouter(function (m) {
        if (m.sujet !== 'travail' && m.sujet !== 'tout') return; if (cadre) cadre.suivre();
        if (ici && document.hasFocus()) return;
        clearTimeout(minuteur); minuteur = setTimeout(function () { if (volet.isConnected && !(volet.contains(document.activeElement) && document.hasFocus())) volet.replaceChildren(DESSIN[actif]()); }, 60);
      });
    },
    params: function (p) { T.vider(); ouvrir(p[0] || 'theme'); },
    langue: function () { if (cadre) cadre.langue(); if (actif === 'referencement') referencement.redessiner(); },
    quitter: function () { cadre = null; }
  });
  ONGLETS.forEach(function (o) { T.action({ id: 'reglage-' + o.id, titre: 'Réglages, ' + o.nom.charAt(0).toLowerCase() + o.nom.slice(1), icone: o.icone, mots: { theme: 'thème sombre clair couleurs', coordonnees: 'adresse email téléphone linkedin', annonce: 'bannière message', pages: 'masquer cacher', referencement: 'seo google titre description', sauvegarde: 'exporter importer fichier zéro' }[o.id], droit: 'reglages', faire: function () { T.aller('#/reglages/' + o.id); } }); });
})();
