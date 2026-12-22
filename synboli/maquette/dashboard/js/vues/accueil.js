/* Synboli, tableau de bord : vue d'ensemble
   Le site en molécule, raccourcis, chiffres clés sur la période choisie, courbe des visites, demandes, modifications, activité, état du site.
   Les chiffres d'exemple et les visites réelles de ce navigateur ne sont jamais additionnés : l'un ou l'autre, avec sa mention. */
(function () {
  'use strict';
  var T = window.Tableau, M = window.Magasin, h = T.h;
  var ORDRE = ['Accueil', 'Offres', 'Technologie', 'Applications', 'Entreprise', 'Pages légales'];
  var molecule = null, zones = {}, jours = 30, precedents = {};

  /* Une bille par page, avec ce qui attend d'être publié ------------------------------------------------- */
  function pagesDuSite() {
    var a = M.contenu('enligne'), b = M.contenu('travail'), enligne = JSON.stringify(a.pages || []);
    function changes(o, p) { var x = (a[o] || {})[p] || {}, y = (b[o] || {})[p] || {}, n = 0; Object.keys(Object.assign({}, x, y)).forEach(function (k) { if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) n++; }); return n; }
    var l = T.contenus.amorce().pages.map(function (p) {
      var t = 0, i = 0; (p.sections || []).forEach(function (s) { (s.champs || []).forEach(function (c) { if (c.type === 'image') i++; else t++; }); });
      return { id: p.id, nom: p.titre.fr, rubrique: p.groupe, textes: t, images: i, attente: changes('textes', p.id) + changes('images', p.id) + changes('seo', p.id) };
    });
    (b.pages || []).forEach(function (p) {
      var f = p.fr || {}, t = [f.nom, f.accroche, f.titre, f.chapo].filter(Boolean).length; (f.usages || []).forEach(function (u) { t += 2 + 2 * (u.proprietes || []).length; });
      l.push({ id: p.id, nom: f.nom || 'Page créée', rubrique: 'Applications', textes: t, images: 0, brouillon: p.statut !== 'publie', attente: enligne.indexOf(JSON.stringify(p)) < 0 ? 1 : 0 });
    });
    return l.sort(function (x, y) { return ORDRE.indexOf(x.rubrique) - ORDRE.indexOf(y.rubrique); });
  }
  function etatPage(p) { return p.brouillon ? ['cuivre', 'Brouillon'] : p.attente ? ['cuivre', p.attente > 1 ? T.nombre(p.attente) + ' changements à publier' : 'Un changement à publier'] : ['vert', 'En ligne']; }
  function contenuPage(p) { return T.nombre(p.textes) + (p.textes > 1 ? ' textes' : ' texte') + (p.images ? ', ' + T.nombre(p.images) + (p.images > 1 ? ' images' : ' image') : ''); }

  /* étiquette de la bille visée, à la souris comme au clavier */
  function etiqueter(p, x, y, rayon) {
    var z = zones.info; if (!p) { z.hidden = true; z.dataset.page = ''; return; }
    if (z.dataset.page !== p.id) {
      var e = etatPage(p); z.dataset.page = p.id; z.href = '#/pages/' + p.id; z.hidden = false;
      z.replaceChildren(h`<strong>${p.nom}</strong><span>${contenuPage(p)}</span><span class="molecule__etat"><i class="pastille pastille--${e[0]}"></i>${e[1]}</span>`);
    }
    var l = z.offsetWidth, H = z.offsetHeight, W = zones.molecule.clientWidth, droite = x + rayon + 14 + l < W;
    z.style.transform = 'translate(' + (droite ? x + rayon + 12 : Math.max(4, x - rayon - 12 - l)).toFixed(1) + 'px,' + borner(y - H / 2, 4, zones.molecule.clientHeight - H - 4).toFixed(1) + 'px)';
  }
  function borner(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dessinerRubriques(l) {
    var n = {}, attente = l.filter(function (p) { return p.attente; }).length; l.forEach(function (p) { n[p.rubrique] = (n[p.rubrique] || 0) + 1; });
    var fixe = null;
    zones.rubriques.replaceChildren.apply(zones.rubriques, ORDRE.filter(function (r) { return n[r]; }).map(function (r) {
      var b = h`<button type="button" class="rubrique rubrique--${Matiere.teintes[r]}" aria-pressed="false"><i aria-hidden="true"></i>${r}<span>${n[r]}</span></button>`;
      b.addEventListener('pointerenter', function (ev) { if (ev.pointerType !== 'touch') molecule.rubrique(r); });
      b.addEventListener('pointerleave', function () { molecule.rubrique(fixe); });
      b.addEventListener('click', function () { fixe = fixe === r ? null : r; T.qq('.rubrique', zones.rubriques).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b && !!fixe)); }); molecule.rubrique(fixe); });
      return b;
    }).concat(attente ? [h`<span class="rubrique rubrique--attente"><i aria-hidden="true"></i>${attente > 1 ? T.nombre(attente) + ' pages à publier' : 'Une page à publier'}</span>`] : []));
    zones.pages.replaceChildren.apply(zones.pages, l.map(function (p) {
      var a = h`<a href="#/pages/${p.id}">${p.nom}, ${contenuPage(p)}, ${etatPage(p)[1].toLowerCase()}</a>`;
      a.addEventListener('focus', function () { molecule.viser(p.id); zones.info.classList.add('au-clavier'); }); a.addEventListener('blur', function () { molecule.viser(null); zones.info.classList.remove('au-clavier'); });
      return h`<li>${a}</li>`;
    }));
  }

  /* Chiffres sur la période ------------------------------------------------------------------------------- */
  function jour(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function reelles(n) {
    var r = [], k = {}, d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n + 1);
    for (var i = 0; i < n; i++) { var c = jour(d); r.push(k[c] = { date: c, visites: 0, defis: 0, demandes: 0, inscriptions: 0 }); d.setDate(d.getDate() + 1); }
    M.visites().forEach(function (v) { var x = k[jour(new Date(v.t))]; if (!x) return; if (v.evenement === 'vue' || !v.evenement) x.visites++; else if (v.evenement === 'defi') x.defis++; });
    return r;
  }
  function mesures(n) {
    var ex = T.avecExemples() && window.TableauExemples, l = ex ? TableauExemples.visites(n * 2, n) : reelles(n * 2);
    return { exemple: !!ex, avant: l.slice(0, n), apres: l.slice(n) };
  }
  function somme(l, k) { return l.reduce(function (a, x) { return a + (x[k] || 0); }, 0); }
  function evolution(a, b) { return a ? Math.round((b - a) / a * 100) : null; }
  function parJour(l, n, garder) {
    var r = new Array(n).fill(0), z = new Date(); z.setHours(0, 0, 0, 0);
    l.forEach(function (x) { if (garder && !garder(x)) return; var d = new Date(x.date); d.setHours(0, 0, 0, 0); var i = n - 1 - Math.round((z - d) / 864e5); if (i >= 0 && i < n) r[i]++; });
    return r;
  }
  /* regroupe une longue série pour une étincelle lisible */
  function resserrer(l, n) { if (l.length <= n) return l; var p = l.length / n, r = []; for (var i = 0; i < n; i++) r.push(l.slice(Math.floor(i * p), Math.floor((i + 1) * p)).reduce(function (a, x) { return a + x; }, 0)); return r; }

  function dessinerChiffres() {
    var m = mesures(jours), dem = M.liste('demandes'), ins = M.liste('inscrits').filter(function (x) { return x.statut !== 'desinscrit'; });
    var double = parJour(dem, jours * 2), avant = double.slice(0, jours).reduce(function (a, x) { return a + x; }, 0), apres = double.slice(jours), nDem = apres.reduce(function (a, x) { return a + x; }, 0);
    var neufs = parJour(ins, jours), base = ins.length - neufs.reduce(function (a, x) { return a + x; }, 0), cumul = neufs.map(function (x) { return (base += x); }), nNeufs = neufs.reduce(function (a, x) { return a + x; }, 0);
    var v = somme(m.apres, 'visites'), d = somme(m.apres, 'defis'), points = Math.min(jours, 14);
    zones.source.replaceChildren(m.exemple ? h`<span class="rang">${T.badge('Exemple', 'exemple')}<span class="doux petit">Chiffres fictifs pour la démonstration</span></span>` : h`<span class="doux petit">Visites réelles de ce navigateur</span>`);
    var cartes = [
      T.chiffre({ libelle: m.exemple ? 'Visites' : 'Pages vues', valeur: v, evolution: evolution(somme(m.avant, 'visites'), v), note: 'sur la période précédente', serie: resserrer(m.apres.map(function (x) { return x.visites; }), points), lien: T.peut('statistiques') ? '#/statistiques' : '' }),
      T.peut('demandes') ? T.chiffre({ libelle: 'Demandes reçues', valeur: nDem, evolution: avant >= 5 ? evolution(avant, nDem) : null, note: 'Contact, défis, candidatures', serie: resserrer(apres, points), lien: '#/demandes' }) : null,
      T.chiffre({ libelle: 'Défis commencés', valeur: d, evolution: evolution(somme(m.avant, 'defis'), d), note: v ? T.nombre(d / v * 100, 1) + ' % des visites' : 'Constructeur de défi', serie: resserrer(m.apres.map(function (x) { return x.defis; }), points), lien: T.peut('statistiques') ? '#/statistiques' : '' }),
      T.peut('newsletter') ? T.chiffre({ libelle: 'Inscrits newsletter', valeur: ins.length, note: nNeufs ? T.nombre(nNeufs) + (nNeufs > 1 ? ' nouveaux' : ' nouveau') + ' sur la période' : 'Aucun nouveau sur la période', serie: resserrer2(cumul, points), lien: '#/newsletter' }) : null
    ].filter(Boolean);
    zones.chiffres.replaceChildren.apply(zones.chiffres, cartes); zones.chiffres.style.setProperty('--n', cartes.length);

    var noms = m.apres.map(function (x) { return T.date(x.date, 'jour'); });
    var don = { etiquettes: noms, titres: m.apres.map(function (x) { return T.date(x.date, 'long'); }), series: [{ nom: m.exemple ? 'Visites' : 'Pages vues', valeurs: m.apres.map(function (x) { return x.visites; }) }, { nom: 'Période précédente', valeurs: m.avant.map(function (x) { return x.visites; }), couleur: 'var(--serie-4)' }] };
    zones.courbe.replaceChildren(); T.graphe.courbe(zones.courbe, don, { titre: 'Visites par jour, ' + jours + ' derniers jours', hauteur: 262, axe: 'Jour' });
    zones.exempleCourbe.hidden = !m.exemple;
  }
  function resserrer2(l, n) { if (l.length <= n) return l; var r = []; for (var i = 0; i < n; i++) r.push(l[Math.round(i * (l.length - 1) / (n - 1))]); return r; }

  /* Demandes ----------------------------------------------------------------------------------------------- */
  var SOURCES = { defi: ['Défi', 'cuivre'], contact: ['Contact', 'acier'], candidature: ['Candidature', 'vert'] };
  function dessinerDemandes() {
    if (!T.peut('demandes')) { zones.demandes.replaceChildren(T.vide({ icone: 'cadenas', titre: 'Accès réservé', texte: 'Ce rôle ne lit pas les demandes' })); return; }
    var l = M.liste('demandes').filter(function (x) { return x.statut !== 'archivee'; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }), n = l.filter(function (x) { return !x.lue; }).length;
    zones.nbDemandes.textContent = n ? T.nombre(n) + (n > 1 ? ' à lire' : ' à lire') : ''; zones.nbDemandes.hidden = !n;
    if (!l.length) { zones.demandes.replaceChildren(T.vide({ icone: 'demandes', titre: 'Aucune demande', texte: 'Les messages du formulaire, les défis et les candidatures arriveront ici', action: h`<button type="button" class="bt bt--mini" onclick=${function () { window.open('../fr/contact.html', '_blank'); }}>Essayer le formulaire</button>` })); return; }
    zones.demandes.replaceChildren(h`<ul class="liste">${l.slice(0, 5).map(function (x) {
      var s = SOURCES[x.source] || ['Message', 'neutre'];
      return h`<li><a class="liste__ligne" href="#/demandes/${x.id}"><span class="pastille ${x.lue ? 'accueil__lu' : 'pastille--carmin'}" ${x.lue ? 'aria-hidden=true' : 'role=img aria-label="Non lue"'}></span><span class="liste__principal"><span class="liste__titre">${x.societe || x.nom}</span><span class="liste__detail">${x.sujet || T.texteDe(x.message)}</span></span><span class="liste__fin">${T.badge(s[0], s[1])}<time datetime="${x.date}" title="${T.date(x.date, 'complet')}">${T.date(x.date, 'relatif')}</time></span></a></li>`;
    })}</ul>`);
  }

  /* Modifications, activité, état -------------------------------------------------------------------------- */
  function dessinerModifs() {
    var l = T.differences(M.contenu('enligne'), M.contenu('travail')), v = M.liste('versions')[0];
    zones.nbModifs.textContent = l.length ? T.nombre(l.length) : ''; zones.nbModifs.hidden = !l.length;
    if (!l.length) {
      zones.modifs.replaceChildren(h`<div class="accueil__calme"><span class="accueil__calme-signe">${T.icone('coche', 20)}</span><div><p class="t-s">Le site est à jour</p><p class="doux petit">${v ? 'Dernière mise en ligne ' + T.date(v.date, 'relatif') : 'Aucune mise en ligne depuis ce navigateur'}</p></div></div><ol class="chaine">${[['Modifier', 'Rien ne change pour vos visiteurs', 'crayon'], ['Vérifier', 'Avant et après, côte à côte', 'comparer'], ['Mettre en ligne', 'En un geste, réversible', 'publier']].map(function (x) { return h`<li><span aria-hidden="true">${T.icone(x[2], 14)}</span><span><strong>${x[0]}</strong><small>${x[1]}</small></span></li>`; })}</ol>`);
      return;
    }
    var g = {}; l.forEach(function (d) { (g[d.groupe] = g[d.groupe] || []).push(d); });
    zones.modifs.replaceChildren(h`<ul class="liste accueil__modifs">${Object.keys(g).slice(0, 4).map(function (n) {
      return h`<li><a class="liste__ligne" href="${g[n][0].lien}"><span class="pastille pastille--cuivre" aria-hidden="true"></span><span class="liste__principal"><span class="liste__titre">${n}</span><span class="liste__detail">${g[n].slice(0, 3).map(function (d) { return d.titre; }).filter(function (t, i, z) { return z.indexOf(t) === i; }).join(', ')}</span></span><span class="compte">${g[n].length}</span></a></li>`;
    })}</ul>`, h`<div class="rang accueil__publier"><button type="button" class="bt bt--cuivre bt--mini" data-droit="publier" onclick=${T.publier}>${T.icone('publier', 14)}Vérifier et publier</button><button type="button" class="bt bt--mini bt--nu" data-droit="modifier" onclick=${toutAnnuler}>Tout annuler</button></div>`);
  }
  function toutAnnuler() {
    T.confirmer({ titre: 'Annuler toutes les modifications ?', texte: 'Le contenu en cours revient à ce que voient vos visiteurs', action: 'Tout annuler', danger: true }).then(function (ok) {
      if (!ok) return; var avant = M.contenu('travail'); M.annuler();
      T.message('Modifications annulées', { annuler: function () { var d = M.lire(); d.travail = avant; M.importer(JSON.stringify(d)); T.rafraichir(); } });
    });
  }
  function dessinerActivite() {
    var l = M.liste('journal').map(function (x) { return { date: x.date, texte: x.texte, icone: /^Mise en ligne/.test(x.texte) ? 'publier' : /^Version/.test(x.texte) ? 'versions' : /^Média/.test(x.texte) ? 'medias' : 'crayon' }; });
    if (T.peut('demandes')) M.liste('demandes').forEach(function (x) { l.push({ date: x.date, texte: { defi: 'Défi reçu', candidature: 'Candidature reçue', contact: 'Message reçu' }[x.source] + (x.societe || x.nom ? ', ' + (x.societe || x.nom) : ''), icone: 'demandes', lien: '#/demandes/' + x.id, exemple: x.exemple }); });
    if (T.peut('newsletter')) M.liste('inscrits').forEach(function (x) { l.push({ date: x.date, texte: 'Inscription à la newsletter', icone: 'newsletter', lien: '#/newsletter', exemple: x.exemple }); });
    l.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (!l.length) { zones.activite.replaceChildren(T.vide({ icone: 'horloge', titre: 'Rien pour le moment', texte: 'Vos gestes et ceux des visiteurs s’afficheront ici' })); return; }
    zones.activite.replaceChildren(h`<ol class="fil-activite">${l.slice(0, 7).map(function (x) {
      var i = h`<span class="fil-activite__signe" aria-hidden="true">${T.icone(x.icone, 14)}</span>`;
      return h`<li>${i}<span class="fil-activite__texte coupe">${x.lien ? h`<a href="${x.lien}">${x.texte}</a>` : x.texte}</span><time datetime="${x.date}">${T.date(x.date, 'relatif')}</time></li>`;
    })}</ol>`);
  }

  function dessinerEtat() {
    var A = T.contenus.amorce(), manque = 0, total = 0, sansAlt = 0, images = 0, seoFaible = 0;
    A.pages.forEach(function (p) {
      (p.sections || []).forEach(function (s) { (s.champs || []).forEach(function (c) {
        if (c.type === 'image') { images++; if (!c.fr && !c.en) sansAlt++; return; }
        total++; if (!T.texteDe(T.contenus.texte(p.id, c.cle, 'fr')) !== !T.texteDe(T.contenus.texte(p.id, c.cle, 'en'))) manque++;
      }); });
      if (p.id !== '404') ['fr', 'en'].forEach(function (l) { var s = Object.assign({}, (p.seo || {})[l], M.valeur(['seo', p.id, l], 'travail')); if (!s.titre || !s.description || s.description.length < 50) seoFaible++; });
    });
    var r = Object.assign({}, A.reglages, M.valeur('reglages', 'enligne')), masq = (r.masquees || []).length, v = M.liste('versions')[0], poids = 0;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^synboli/.test(k)) poids += localStorage.getItem(k).length * 2; } } catch (e) { poids = 0; }
    var part = Math.min(100, poids / 5242880 * 100);
    var lignes = [
      [manque ? 'alerte' : 'ok', 'Français et anglais', manque ? T.nombre(manque) + ' textes sans traduction' : T.nombre(total) + ' textes traduits', '#/pages'],
      [seoFaible ? 'alerte' : 'ok', 'Référencement', seoFaible ? T.nombre(seoFaible) + (seoFaible > 1 ? ' fiches à compléter' : ' fiche à compléter') : 'Toutes les fiches remplies', '#/reglages/referencement'],
      ['ok', 'Images', sansAlt ? T.nombre(images - sansAlt) + ' décrites, ' + T.nombre(sansAlt) + ' décoratives' : T.nombre(images) + ' images décrites', '#/medias'],
      [masq ? 'info' : 'ok', 'Pages visibles', masq ? T.nombre(masq) + (masq > 1 ? ' pages masquées' : ' page masquée') : 'Les ' + T.nombre(T.contenus.pages().filter(function (p) { return p.id !== '404' && p.statut !== 'brouillon'; }).length) + ' pages sont en ligne', '#/reglages/pages'],
      ['info', 'Thème par défaut', { sombre: 'Sombre', auto: 'Automatique, selon l’appareil' }[r.theme] || 'Clair', '#/reglages/theme'],
      ['info', 'Dernière version', v ? v.titre + ', ' + T.date(v.date, 'relatif') : 'Site d’origine', '#/versions'],
      [part > 80 ? 'alerte' : 'ok', 'Espace du navigateur', T.octets(poids) + ' sur 5 Mo', '#/reglages/sauvegarde']
    ];
    zones.etat.replaceChildren(h`<ul class="etat-site">${lignes.map(function (x) {
      var i = h`<span class="etat-site__signe etat-site__signe--${x[0]}">${T.icone(x[0] === 'ok' ? 'coche' : x[0] === 'alerte' ? 'alerte' : 'info', 14)}<span class="sr">${x[0] === 'ok' ? 'En ordre' : x[0] === 'alerte' ? 'À voir' : 'Information'}</span></span>`;
      return h`<li><a href="${x[3]}">${i}<span class="etat-site__nom">${x[1]}</span><span class="etat-site__valeur">${x[2]}</span></a></li>`;
    })}</ul>`);
  }

  /* Ouverture ---------------------------------------------------------------------------------------------- */
  function dessinerTitre() {
    var n = T.peut('demandes') ? M.liste('demandes').filter(function (x) { return !x.lue && x.statut !== 'archivee'; }).length : 0, m = T.differences(M.contenu('enligne'), M.contenu('travail')).length;
    var voit = T.peut('demandes'), un = n ? T.nombre(n) + (n > 1 ? ' demandes à lire' : ' demande à lire') : voit ? 'Tout est lu' : 'Bonjour', deux = m ? T.nombre(m) + (m > 1 ? ' modifications à publier' : ' modification à publier') : 'site à jour';
    zones.titre.replaceChildren(document.createTextNode(un + ','), document.createElement('br'), h`<em>${deux}</em>`);
    zones.boutons.replaceChildren(m ? h`<button type="button" class="bt bt--cuivre" data-droit="publier" onclick=${T.publier}>${T.icone('publier', 16)}Vérifier et publier</button>` : n ? h`<a class="bt bt--plein" href="#/demandes">Lire les demandes${T.icone('fleche-droite', 16)}</a>` : h`<a class="bt bt--plein" href="#/pages">${T.peut('modifier') ? 'Modifier le site' : 'Parcourir les pages'}${T.icone('fleche-droite', 16)}</a>`, h`<a class="bt" href="#/pages/index">Ouvrir l'accueil du site</a>`);
  }
  var RACCOURCIS = [
    { nom: 'Modifier un texte', texte: 'Dans la page même', icone: 'crayon', lien: '#/pages', droit: 'modifier' },
    { nom: 'Écrire une actualité', texte: 'Avec une date et un lien', icone: 'actualites', lien: '#/actualites/nouvelle', droit: 'modifier' },
    { nom: 'Ajouter un poste', texte: 'Sur la page Carrières', icone: 'postes', lien: '#/postes/nouveau', droit: 'modifier' },
    { nom: 'Créer une application', texte: 'À partir du modèle', icone: 'molecule', lien: '#/pages/nouvelle', droit: 'modifier' },
    { nom: 'Préparer une newsletter', texte: 'En français et en anglais', icone: 'newsletter', lien: '#/newsletter/nouvelle', droit: 'newsletter' }
  ];

  T.vue('accueil', {
    titre: 'Vue d’ensemble',
    monter: function (el) {
      jours = T.route().requete.jours ? Math.max(7, +T.route().requete.jours || 30) : (M.pref('accueil.jours') || 30);
      zones = {
        titre: h`<h1 class="poste__titre"></h1>`, boutons: h`<div class="rang"></div>`, molecule: h`<div class="molecule"></div>`, info: h`<a class="molecule__info" href="#/pages" tabindex="-1" aria-hidden="true" hidden></a>`,
        rubriques: h`<div class="poste__rubriques" role="group" aria-label="Mettre une rubrique du site en avant"></div>`, pages: h`<ul class="sr" aria-label="Ouvrir une page du site"></ul>`,
        source: h`<div></div>`, chiffres: h`<div class="accueil__chiffres"></div>`, courbe: h`<div></div>`, exempleCourbe: h`<span>${T.badge('Exemple', 'exemple')}</span>`,
        demandes: h`<div></div>`, nbDemandes: h`<span class="badge badge--carmin"></span>`, modifs: h`<div class="fiche__corps accueil__bloc"></div>`, nbModifs: h`<span class="compte"></span>`, activite: h`<div class="fiche__corps"></div>`, etat: h`<div></div>`
      };
      var l = pagesDuSite();
      var periode = h`<div class="segments" role="group" aria-label="Période">${[7, 30, 90].map(function (n) { return h`<button type="button" aria-pressed="${String(n === jours)}" onclick=${function (ev) { jours = n; M.pref('accueil.jours', n); T.qq('button', periode).forEach(function (b) { b.setAttribute('aria-pressed', String(b === ev.currentTarget)); }); dessinerChiffres(); }}>${n} jours</button>`; })}</div>`;
      el.append(h`
        <section class="poste" aria-label="Aujourd’hui">
          <div class="poste__mots"><p class="poste__date">${T.date(new Date().toISOString(), 'long')}</p>${zones.titre}${zones.boutons}</div>
          ${zones.molecule}${zones.rubriques}${zones.pages}
        </section>
        <nav class="raccourcis-ligne" aria-label="Raccourcis">${RACCOURCIS.map(function (r) { return h`<a href="${r.lien}" ${r.droit ? 'data-droit=' + r.droit : ''}>${T.icone(r.icone, 20)}<span><strong>${r.nom}</strong><small>${r.texte}</small></span></a>`; })}</nav>
        <div class="accueil__periode"><h2 class="t-l">Audience et demandes</h2>${zones.source}${periode}</div>
        ${zones.chiffres}
        <div class="grille accueil__grille">
          <section class="fiche c-8"><header class="fiche__tete"><h2 class="fiche__titre">Visites par jour</h2>${zones.exempleCourbe}<div class="fiche__outils"><a class="bt bt--mini bt--nu" href="#/statistiques" data-droit="statistiques">Statistiques${T.icone('fleche-droite', 14)}</a></div></header><div class="fiche__corps">${zones.courbe}</div></section>
          <section class="fiche c-4"><header class="fiche__tete"><h2 class="fiche__titre">Dernières demandes</h2>${zones.nbDemandes}<div class="fiche__outils"><a class="bt bt--mini bt--nu" href="#/demandes" data-droit="demandes">Tout voir</a></div></header>${zones.demandes}</section>
          <section class="fiche c-4"><header class="fiche__tete"><h2 class="fiche__titre">Modifications en attente</h2>${zones.nbModifs}</header>${zones.modifs}</section>
          <section class="fiche c-4"><header class="fiche__tete"><h2 class="fiche__titre">Activité</h2><div class="fiche__outils"><a class="bt bt--mini bt--nu" href="#/versions">Historique</a></div></header>${zones.activite}</section>
          <section class="fiche c-4"><header class="fiche__tete"><h2 class="fiche__titre">État du site</h2></header>${zones.etat}</section>
        </div>`);
      dessinerTitre(); dessinerChiffres(); dessinerDemandes(); dessinerModifs(); dessinerActivite(); dessinerEtat();

      molecule = Matiere.molecule(zones.molecule, { pages: l, surVue: etiqueter, surChoix: function (p) { T.aller('#/pages/' + p.id); } });
      zones.molecule.append(zones.info); dessinerRubriques(l);
      T.surQuitter(function () { if (molecule) molecule.detruire(); molecule = null; });

      var min = null;
      T.ecouter(function (m) {
        if (m.sujet === 'visites') { molecule && molecule.pulser((M.visites().slice(-1)[0] || {}).page); if (T.avecExemples()) return; }
        clearTimeout(min); min = setTimeout(function () {
          if (!el.isConnected) return; dessinerTitre(); dessinerDemandes(); dessinerModifs(); dessinerActivite(); dessinerEtat();
          if (/^(tout|demandes|inscrits|visites)$/.test(m.sujet)) dessinerChiffres();
          if (/^(tout|travail|enligne)$/.test(m.sujet) && molecule) { var n = pagesDuSite(); molecule.maj(n); dessinerRubriques(n); }
        }, 120);
      });
    },
    langue: function () {}
  });
})();
