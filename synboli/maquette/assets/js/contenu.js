/* Synboli, contenus du tableau de bord appliqués au site (window.SynboliContenu)
   Chargé par le pied avec defer, juste après magasin.js, avant main.js et motion.js : tout est en place avant la première animation

   1. Adresse, langue, étage lu (en ligne, ou travail avec ?apercu=1 et ?edition=1)
   2. Textes (data-e) et images (data-ei), référencement
   3. Coordonnées et bandeau d'annonce
   4. Actualités : registre de news.html, trois dernières entrées sur l'accueil et la page société
   5. Postes : tableau de careers.html, extrait sur l'accueil, choix du poste dans le formulaire de candidature
   6. Pages Applications créées : panneau, menu mobile, pied, liste de l'accueil
   7. Pages masquées
   8. Application, mise à jour en direct à la publication, aperçu
   9. Demandes, inscriptions et visites enregistrées dans le magasin

   Sans contenu local, la page reste le HTML d'origine : rien n'est lu ni réécrit au delà de la première vérification
   Tout ce qui est remplacé garde son original en mémoire et le retrouve quand le contenu local disparaît
   Aucun texte visible n'est écrit ici : les libellés viennent du HTML (modèle data-modeles du pied, éléments d'origine des listes) */
(function () {
  'use strict';

  var doc = document, racine = doc.documentElement, M = window.Magasin;

  /* 1. Adresse, langue, étage */

  var recherche = window.location.search;
  function demande1(nom) { return new RegExp('[?&]' + nom + '=1(&|$)').test(recherche); }
  var EDITION = demande1('edition'), APERCU = !EDITION && demande1('apercu'), CAPTURE = demande1('capture');
  var langue = racine.lang === 'fr' ? 'fr' : 'en';
  var base = langue === 'fr' ? '../' : '';
  var reference = doc.querySelector('link[rel="alternate"][hreflang="x-default"]');
  var page = nomPage(reference ? reference.getAttribute('href') : window.location.pathname);
  var etage = EDITION || APERCU ? 'travail' : 'enligne';

  function tous(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function un(s, r) { return (r || doc).querySelector(s); }
  function nomPage(chemin) { return String(chemin || '').split(/[?#]/)[0].split('/').pop().replace(/\.html$/, '') || 'index'; }
  function decouvrir() { racine.classList.remove('contenu-attente'); }

  var api = window.SynboliContenu = {
    page: page, langue: langue, base: base, etage: etage, edition: EDITION, apercu: APERCU, enCours: null,
    contenu: function () { return M ? M.contenu(etage) || {} : {}; },
    appliquer: function () {}, compter: function () {}, demander: function () { return null; }, inscrire: function () { return null; }
  };
  if (!M) { decouvrir(); return; }

  /* 2. Textes, images, référencement */

  var origines = new Map();      /* texte réécrit : son HTML d'origine */
  var imagesOrigine = new Map(); /* image remplacée : ses attributs d'origine */

  function propre(html, el) {
    var net = M.nettoyer(html);
    /* pas de lien dans un lien ni dans un bouton */
    if (el && /<a[\s>]/i.test(net) && el.closest('a, button, summary, label')) net = net.replace(/<\/?a(\s[^>]*)?>/gi, '');
    return net;
  }
  function ecrire(el, html) {
    if (!el) return;
    if (el !== api.enCours && el.innerHTML !== html && !(EDITION && M.nettoyer(el.innerHTML) === html)) el.innerHTML = html;
    marquer(el);
  }
  /* un texte différent de l'original peut passer à la ligne là où la mise en page d'origine tient sur une seule (architecture.css, data-modifie) */
  function marquer(el) {
    var change = origines.has(el) ? el.innerHTML !== origines.get(el) : !!window.SynboliApplication;
    if (change !== el.hasAttribute('data-modifie')) { if (change) el.setAttribute('data-modifie', ''); else el.removeAttribute('data-modifie'); }
  }
  function selecteur(attribut, cle) { return '[' + attribut + '="' + cle + '"], [' + attribut + '-copie="' + cle + '"]'; }

  function poserTextes(textes) {
    var voulus = new Map();
    Object.keys(textes || {}).forEach(function (cle) {
      var v = textes[cle] && textes[cle][langue];
      if (typeof v !== 'string' || !/^k\d+$/.test(cle)) return;
      tous(selecteur('data-e', cle)).forEach(function (el) { voulus.set(el, v); });
    });
    origines.forEach(function (html, el) { if (!voulus.has(el) && el !== api.enCours) { ecrire(el, html); origines.delete(el); } });
    voulus.forEach(function (v, el) {
      if (!origines.has(el)) origines.set(el, el.innerHTML);
      ecrire(el, propre(v, el));
    });
  }

  /* une image du site (assets/…), une adresse web, ou un média déposé dans le tableau de bord */
  function adresseImage(v) {
    if (!v) return Promise.resolve(null);
    if (v.media) return M.urlMedia(v.media);
    var src = String(v.src || '').replace(/^(\.\.?\/)+/, '');
    if (/^https?:\/\//i.test(src)) return Promise.resolve(src);
    return Promise.resolve(/^assets\/[\w./-]+$/.test(src) ? base + src : null);
  }
  function altDe(v) {
    var alt = v.alt && v.alt[langue];
    if (!alt && v.media) {
      var fiche = M.liste('medias').filter(function (m) { return m.id === v.media; })[0];
      alt = fiche && fiche.alt && fiche.alt[langue];
    }
    return alt || '';
  }
  var ATTRIBUTS_IMAGE = ['src', 'srcset', 'sizes', 'width', 'height', 'alt'];
  function remplacerImage(img, v) {
    if (!imagesOrigine.has(img)) {
      var avant = {};
      ATTRIBUTS_IMAGE.forEach(function (a) { avant[a] = img.getAttribute(a); });
      imagesOrigine.set(img, avant);
    }
    var origine = imagesOrigine.get(img), signature = JSON.stringify(v), decoratif = origine.alt === '';
    if (img.getAttribute('data-remplacee') !== signature) {
      img.setAttribute('data-remplacee', signature);
      img.style.visibility = 'hidden';
      adresseImage(v).then(function (url) {
        if (img.getAttribute('data-remplacee') !== signature) return;
        if (!url) { rendreImage(img); return; }
        ['srcset', 'sizes'].forEach(function (a) { img.removeAttribute(a); });
        img.loading = 'eager';
        img.onload = function () {
          img.onload = null;
          if (img.naturalWidth) { img.setAttribute('width', img.naturalWidth); img.setAttribute('height', img.naturalHeight); }
          img.style.visibility = '';
        };
        img.onerror = function () { img.onerror = null; rendreImage(img); };
        img.src = url;
      });
    }
    if (!decoratif) img.alt = altDe(v);
  }
  function rendreImage(img) {
    var o = imagesOrigine.get(img);
    if (!o) return;
    imagesOrigine.delete(img);
    img.onload = img.onerror = null;
    img.removeAttribute('data-remplacee');
    ATTRIBUTS_IMAGE.forEach(function (a) { if (o[a] === null) img.removeAttribute(a); else img.setAttribute(a, o[a]); });
    img.style.visibility = '';
  }
  function poserImages(images) {
    var voulues = new Map();
    Object.keys(images || {}).forEach(function (cle) {
      var v = images[cle];
      if (!v || !(v.media || v.src) || !/^i\d+$/.test(cle)) return;
      tous(selecteur('data-ei', cle)).forEach(function (img) { voulues.set(img, v); });
    });
    Array.from(imagesOrigine.keys()).forEach(function (img) { if (!voulues.has(img) && !img.closest('[data-creee]')) rendreImage(img); });
    voulues.forEach(function (v, img) { remplacerImage(img, v); });
  }

  var seoOrigine = null;
  function poserReferencement(seo) {
    var s = (seo && seo[langue]) || {};
    if (!s.titre && !s.description && !seoOrigine) return;
    var metas = { titre: ['meta[property="og:title"]'], description: ['meta[name="description"]', 'meta[property="og:description"]'] };
    if (!seoOrigine) {
      seoOrigine = { title: doc.title, metas: [] };
      Object.keys(metas).forEach(function (k) { metas[k].forEach(function (sel) { var m = un(sel); if (m) seoOrigine.metas.push({ m: m, k: k, v: m.content }); }); });
    }
    doc.title = s.titre || seoOrigine.title;
    seoOrigine.metas.forEach(function (x) { x.m.content = s[x.k] || x.v; });
  }

  /* 3. Coordonnées et bandeau d'annonce */

  /* valeurs d'origine lues dans le pied de page ; les valeurs réglées les remplacent partout, texte, liens et modèles de courriel */
  var coordonnees = (function () {
    var zone = un('.pied__contact');
    if (!zone) return null;
    var courriels = tous('a[href^="mailto:"]', zone).map(function (a) { return a.getAttribute('href').slice(7); });
    var lignes = un('address', zone).innerHTML.split(/<br\s*\/?>/i).map(function (l) { return l.replace(/&nbsp;/g, ' ').trim(); });
    var fin = (lignes[1] || '').split(/,\s*/), linkedin = un('a[href*="linkedin.com"]', zone);
    return { email: courriels[0], emploi: courriels[1], adresse: lignes[0], ville: fin[0], pays: fin[1] || '', linkedin: linkedin ? linkedin.getAttribute('href') : '' };
  })();
  var posees = null;
  function motif(t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ \u00a0]+/g, '[ \\u00a0]+'); }
  function coordonnee(cle) { return (posees && posees[cle]) || (coordonnees && coordonnees[cle]) || ''; }

  function poserCoordonnees(contact) {
    if (!coordonnees) return;
    var neuves = {}, change = false;
    Object.keys(coordonnees).forEach(function (k) {
      var v = contact && contact[k];
      if (v && typeof v === 'object') v = v[langue];
      v = String(v == null ? '' : v).trim();
      if (k === 'linkedin' && !/^https?:\/\//i.test(v)) v = '';
      if ((k === 'email' || k === 'emploi') && !/^[^\s@<>"']+@[^\s@<>"']+$/.test(v)) v = '';
      neuves[k] = v || coordonnees[k];
      if (neuves[k] !== (posees || coordonnees)[k]) change = true;
    });
    if (!change && !posees) return;
    /* on cherche l'original et la dernière valeur posée : un texte remis à neuf entre temps est repris aussi */
    var regles = [];
    Object.keys(neuves).forEach(function (k) {
      [coordonnees[k], posees && posees[k]].forEach(function (avant) {
        if (avant && avant !== neuves[k] && k !== 'pays') regles.push([new RegExp(motif(avant), 'g'), function () { return neuves[k]; }]);
      });
    });
    [coordonnees, posees].forEach(function (avant) {
      if (avant && avant.pays && avant.pays !== neuves.pays) regles.push([new RegExp('(' + motif(neuves.ville) + ',\\s*)' + motif(avant.pays), 'g'), function (m, debut) { return debut + neuves.pays; }]);
    });
    posees = neuves;
    if (!regles.length) return;
    function passer(t) { regles.forEach(function (r) { t = t.replace(r[0], r[1]); }); return t; }
    var marche = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT), n;
    while ((n = marche.nextNode())) {
      if (n.nodeValue.length < 5 || (n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName))) continue;
      var t = passer(n.nodeValue);
      if (t !== n.nodeValue) n.nodeValue = t;
    }
    tous('a[href^="mailto:"], a[href*="linkedin.com/company"], [data-destinataire], a[href*="openstreetmap.org/search"]').forEach(function (el) {
      ['href', 'data-destinataire'].forEach(function (a) {
        var v = el.getAttribute(a);
        if (!v) return;
        var w = /openstreetmap/.test(v) ? 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(neuves.adresse + ' ' + neuves.ville.replace(/^\d+\s*/, '')) : passer(v);
        if (w !== v) el.setAttribute(a, w);
      });
    });
  }

  function modele(nom) {
    var t = un('template[data-modeles]');
    var m = t && t.content.querySelector('[data-modele="' + nom + '"]');
    return m ? m.cloneNode(true) : null;
  }
  function libelle(groupe, cle) {
    var m = modele(groupe), l = m && un('[data-cle="' + cle + '"]', m);
    return l ? l.textContent.trim() : '';
  }

  /* un lien saisi à la main : page du site, ancre, adresse web, courriel ; tout autre schéma est refusé */
  function lienSur(v) {
    v = String(v || '').trim();
    if (!v) return '';
    if (/^(https?:\/\/|mailto:|tel:|#)/i.test(v)) return v;
    if (/^[\w./-]+(\?[^\s"'<>]*)?(#[^\s"'<>]*)?$/.test(v)) return v.replace(/^(\.\.?\/)*(fr\/)?/, '');
    return '';
  }
  function externe(href) { return /^https?:/i.test(href); }

  /* hauteur visible du bandeau, pour la pastille fixée dans l'en tête */
  function mesurerAnnonce() {
    var bande = un('[data-annonce-site]');
    racine.style.setProperty('--annonce-h', (bande ? Math.max(0, Math.round(bande.getBoundingClientRect().bottom)) : 0) + 'px');
  }
  function poserAnnonce(a) {
    var place = un('[data-annonce-site]'), t = (a && a[langue]) || {}, texte = String(t.texte || '').trim();
    var fini = a && a.fin && new Date(String(a.fin).length === 10 ? a.fin + 'T23:59:59' : a.fin).getTime() < Date.now();
    var signature = texte + '|' + (a && a.lien ? a.lien : '');
    var fermee = false;
    try { fermee = window.sessionStorage.getItem('synboli.annonce') === signature; } catch (e) { fermee = false; }
    if (!a || !a.active || !texte || fini || (fermee && !EDITION)) { if (place) { place.remove(); mesurerAnnonce(); } return; }
    var bande = place || modele('annonce');
    if (!bande) return;
    var lien = un('a', bande), href = lienSur(a.lien);
    un('[data-annonce-texte]', bande).innerHTML = propre(texte).replace(/<\/?a(\s[^>]*)?>/gi, '');
    lien.hidden = !href;
    if (href) {
      lien.setAttribute('href', href);
      if (externe(href)) lien.rel = 'noopener'; else lien.removeAttribute('rel');
      un('[data-annonce-lien]', lien).textContent = String(t.lienTexte || '').trim() || un('[data-annonce-lien]', modele('annonce')).textContent;
    }
    if (place) { place.setAttribute('data-annonce-site', signature); mesurerAnnonce(); return; }
    bande.removeAttribute('data-modele');
    bande.setAttribute('data-annonce-site', signature);
    un('button', bande).addEventListener('click', function () {
      try { window.sessionStorage.setItem('synboli.annonce', bande.getAttribute('data-annonce-site')); } catch (e) { /* stockage refusé : le bandeau reviendra */ }
      bande.remove();
      mesurerAnnonce();
    });
    var entete = un('.entete');
    if (!entete) return;
    entete.parentNode.insertBefore(bande, entete);
    mesurerAnnonce();
    if (!poserAnnonce.suivi) {
      poserAnnonce.suivi = true;
      window.addEventListener('scroll', mesurerAnnonce, { passive: true });
      window.addEventListener('resize', mesurerAnnonce);
    }
  }

  /* 4. Actualités */

  function champ(o, nom) {
    var v = o[langue] && o[langue][nom];
    if (v === undefined || v === null || v === '') v = o[nom];
    if (v && typeof v === 'object' && !Array.isArray(v)) v = v[langue];
    return v === undefined || v === null ? '' : v;
  }
  function dateDe(texte) {
    var m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(String(texte || ''));
    if (!m) return '';
    if (!m[2]) return m[1];
    var d = new Date(+m[1], +m[2] - 1, +(m[3] || 1));
    var t = new Intl.DateTimeFormat(langue === 'fr' ? 'fr-FR' : 'en-GB', m[3] ? { day: 'numeric', month: 'long', year: 'numeric' } : { month: 'long', year: 'numeric' }).format(d);
    return langue === 'fr' ? t.replace(/^1 /, '1er ').replace(/^\D/, function (x) { return x.toUpperCase(); }) : t;
  }
  /* titres français : pas de petit mot seul en fin de ligne dans un vrai titre, espaces simples ailleurs (même règle que outils/traduire.py) */
  var PETITS_MOTS = /(^|[^\wÀ-ÿ’])(de|du|des|la|le|les|un|une|à|et|en|ou|au|aux|par|sur|sa|ses|qui|ne|se)(?: |\u00a0|&nbsp;)(?=\S)/gi;
  function poserTitre(el, html) {
    if (langue === 'fr') {
      var lien = '$1$2' + (/^H\d$/.test(el.tagName) ? '\u00a0' : ' ');
      html = html.replace(PETITS_MOTS, lien).replace(PETITS_MOTS, lien);
    }
    el.innerHTML = html;
  }
  function rangDate(a) { var d = String(a.date || ''); return d.length === 4 ? d + '-06-30' : d.length === 7 ? d + '-31' : d.slice(0, 10); }
  function enLigne(a) {
    var s = a.statut || 'publie';
    return s === 'publie' || (s === 'programme' && !!a.publication && new Date(a.publication).getTime() <= Date.now());
  }
  function actualites(c) {
    return c.actualites.filter(function (a) { return a && enLigne(a) && champ(a, 'titre'); }).map(function (a, i) { return { a: a, i: i, d: rangDate(a) }; })
      .sort(function (x, y) { return x.d === y.d ? x.i - y.i : x.d < y.d ? 1 : -1; }).map(function (x) { return x.a; });
  }
  function ancre(id) { return String(id || '').replace(/[^\w-]/g, '-'); }
  function etiquette(a) { return champ(a, 'etiquette') || libelle('types', a.type); }
  function sansLien(html) { return propre(html).replace(/<\/?a(\s[^>]*)?>/gi, ''); }
  function vraiLien(a) {
    var href = lienSur(a.lien);
    return href && !externe(href) && masquee(nomPage(href)) ? '' : href;
  }

  var gardes = new Map();   /* liste d'origine d'un conteneur, rendue si le contenu local disparaît */
  function garder(el) { if (!gardes.has(el)) gardes.set(el, Array.prototype.slice.call(el.children)); return gardes.get(el); }
  function rendreListe(el) {
    if (!gardes.has(el)) return;
    var o = gardes.get(el);
    gardes.delete(el);
    el.replaceChildren.apply(el, o);
  }

  function ligneActu(modeles, a) {
    var li = modeles[0].cloneNode(true), href = vraiLien(a), lien = un('.actu__source', li);
    li.id = ancre(a.id);
    li.hidden = false;
    li.setAttribute('data-actu-type', a.type || 'company');
    li.classList.toggle('actu--forte', !!a.forte);
    var temps = un('time', li);
    temps.setAttribute('datetime', a.date || '');
    temps.textContent = dateDe(a.date);
    un('.actu__type', li).textContent = etiquette(a);
    poserTitre(un('.actu__titre', li), sansLien(champ(a, 'titre')));
    var texte = un('.actu__texte', li);
    texte.innerHTML = propre(champ(a, 'texte'));
    texte.hidden = !texte.textContent.trim();
    if (!href) { lien.remove(); return li; }
    var fleche = modeles.filter(function (m) { var l = un('.actu__source', m); return l && externe(l.getAttribute('href')) === externe(href); })[0];
    if (fleche) { var neuf = un('.actu__source', fleche).cloneNode(true); lien.replaceWith(neuf); lien = neuf; }
    lien.setAttribute('href', href);
    if (externe(href)) lien.rel = 'noopener'; else lien.removeAttribute('rel');
    var icone = un('svg', lien);
    lien.textContent = champ(a, 'lienTexte') || (externe(href) ? href.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0] : libelle('mots', 'lire'));
    if (icone) lien.appendChild(icone);
    return li;
  }

  function poserRegistre(c) {
    var zone = un('[data-actus]');
    if (!zone) return;
    if (!Array.isArray(c.actualites)) {
      if (!gardes.has(zone)) return;
      rendreListe(zone);
      poserFaits(null);
      return;
    }
    var o = garder(zone), annees = o.filter(function (e) { return e.hasAttribute('data-actus-annee'); });
    if (!annees.length) return;
    var modeles = [];
    annees.forEach(function (s) { modeles = modeles.concat(tous('.actu', s)); });
    var liste = actualites(c), groupes = {}, ordre = [];
    liste.forEach(function (a) { var an = String(a.date || '').slice(0, 4); if (!groupes[an]) { groupes[an] = []; ordre.push(an); } groupes[an].push(a); });
    var sections = ordre.map(function (an) {
      var s = annees[0].cloneNode(true), titre = un('.actus-annee__titre', s);
      s.hidden = false;
      s.setAttribute('aria-labelledby', 'actus-' + an);
      titre.id = 'actus-' + an;
      titre.textContent = an;
      un('.actus-liste', s).replaceChildren.apply(un('.actus-liste', s), groupes[an].map(function (a) { return ligneActu(modeles, a); }));
      return s;
    });
    var avant = o.slice(0, o.indexOf(annees[0])), apres = o.slice(o.indexOf(annees[annees.length - 1]) + 1);
    zone.replaceChildren.apply(zone, avant.concat(sections, apres));
    /* un type sans bouton (ajouté plus tard) reçoit le sien */
    var barre = un('.actus-filtre', zone);
    tous('[data-actus-filtre][data-ajoute]', barre).forEach(function (b) { b.remove(); });
    liste.forEach(function (a) {
      var type = a.type || 'company';
      if (un('[data-actus-filtre="' + ancre(type) + '"]', barre)) return;
      var b = un('[data-actus-filtre="all"]', barre).cloneNode(true);
      b.setAttribute('data-actus-filtre', ancre(type));
      b.setAttribute('data-ajoute', '');
      b.setAttribute('aria-pressed', 'false');
      b.firstElementChild.textContent = etiquette(a) || type;
      tous('[data-e]', b).forEach(function (x) { x.removeAttribute('data-e'); });
      barre.appendChild(b);
    });
    poserFaits(liste);
  }

  /* repères de l'ouverture : nombre d'entrées, première et dernière dates */
  function poserFaits(liste) {
    var ecrits = liste && liste.length ? {
      total: String(liste.length).padStart(2, '0'),
      depuis: dateDe(String(liste[liste.length - 1].date || '').slice(0, 7)),
      derniere: dateDe(liste[0].date)
    } : null;
    tous('[data-actus-fait]').forEach(function (el) {
      if (!el.hasAttribute('data-origine')) el.setAttribute('data-origine', el.textContent);
      var v = ecrits && ecrits[el.getAttribute('data-actus-fait')];
      el.textContent = v ? v.replace(/^./, function (x) { return x.toUpperCase(); }) : el.getAttribute('data-origine');
    });
  }

  function section(el) { return el.closest('section') || el; }
  function poserBandeauxActus(c) {
    tous('[data-liste="actualites"]').forEach(function (ul) {
      if (!Array.isArray(c.actualites)) { if (gardes.has(ul)) { rendreListe(ul); section(ul).hidden = false; } return; }
      var o = garder(ul), liste = actualites(c).slice(0, o.length), extraits = {};
      o.forEach(function (li) { extraits[(un('a', li).getAttribute('href') || '').split('#')[1]] = un('.actu__texte', li).textContent.trim(); });
      ul.replaceChildren.apply(ul, liste.map(function (a, i) {
        var li = o[i].cloneNode(true), carte = un('.actu-carte', li);
        carte.setAttribute('href', 'news.html#' + ancre(a.id));
        un('.actu__date', li).textContent = dateDe(a.date);
        un('.actu__type', li).textContent = etiquette(a);
        poserTitre(un('.actu__titre', li), sansLien(champ(a, 'titre')));
        /* une carte qui ne reprend que le début du texte garde son extrait tant que ce début n'a pas changé */
        var extrait = extraits[ancre(a.id)];
        if (extrait && brut(champ(a, 'texte')).indexOf(extrait) === 0) un('.actu__texte', li).textContent = extrait;
        else un('.actu__texte', li).innerHTML = sansLien(champ(a, 'texte'));
        return li;
      }));
      section(ul).hidden = !liste.length;
    });
  }

  /* 5. Postes */

  function postes(c) { return c.postes.filter(function (p) { return p && (p.statut || 'ouvert') === 'ouvert' && champ(p, 'titre'); }); }
  function apresLibelle(span, texte) {
    var titre = un('.visuellement-cache', span);
    span.textContent = '';
    if (titre) span.appendChild(titre);
    span.appendChild(doc.createTextNode(texte));
  }
  function sansLibelle(span) { return Array.prototype.map.call(span.childNodes, function (n) { return n.nodeType === 1 && n.classList.contains('visuellement-cache') ? '' : n.textContent; }).join('').trim(); }
  function lignePoste(modeles, p) {
    var debut = champ(p, 'debut'), lieu = champ(p, 'lieu'), avecDebut = !!debut && !lieu;
    var li = ((avecDebut ? modeles.debut : modeles.lieu) || modeles.lieu || modeles.debut).cloneNode(true);
    var id = ancre(p.id), d = un('details', li), equipe = libelle('equipes', p.equipe) || String(p.equipe || '');
    li.hidden = false;
    li.setAttribute('data-equipe', p.equipe || '');
    if (d) { d.id = id; d.open = false; }
    un('.poste__titre', li).innerHTML = sansLien(champ(p, 'titre'));
    var valeurs = [equipe, champ(p, 'contrat'), avecDebut ? debut : lieu];
    Array.prototype.slice.call(un('.poste__infos', li).children).forEach(function (s, i) { apresLibelle(s, valeurs[i] || ''); });
    var corps = un('.car-poste__texte', li);
    if (corps) {
      tous(':scope > *:not(.car-poste__etiquette)', corps).forEach(function (x) { x.remove(); });
      var texte = propre(champ(p, 'texte')), missions = champ(p, 'missions');
      missions = (Array.isArray(missions) ? missions : []).map(function (m) { return propre(m); }).filter(function (m) { return m.replace(/<[^>]*>/g, '').trim(); });
      if (texte) corps.appendChild(bloc('p', '', texte));
      if (missions.length === 1) corps.appendChild(bloc('p', 'doux', missions[0]));
      else if (missions.length) {
        var ul = bloc('ul', 'liste-reperes doux', '');
        missions.forEach(function (m) { ul.appendChild(bloc('li', '', m)); });
        corps.appendChild(ul);
      }
      un('.car-poste__etiquette', corps).hidden = corps.children.length < 2;
      tous('dl dd', li).forEach(function (dd, i) { dd.textContent = modeles.fiche[i + '|' + valeurs[i]] || valeurs[i] || ''; });
      if (debut && lieu && modeles.debut) {
        var ligne = tous('.specs__ligne', modeles.debut).pop().cloneNode(true);
        un('dd', ligne).textContent = debut;
        un('dl', li).appendChild(ligne);
      }
      tous('.specs__ligne', li).forEach(function (l) { l.hidden = !un('dd', l).textContent.trim(); });
      tous('[data-postuler]', li).forEach(function (a) { a.setAttribute('data-postuler', id); });
    } else un('a.poste', li).setAttribute('href', 'careers.html#' + id);
    return li;
  }
  function bloc(balise, classe, html) { var e = doc.createElement(balise); if (classe) e.className = classe; e.innerHTML = html; return e; }

  function poserPostes(c) {
    tous('[data-liste="postes"]').forEach(function (ul) {
      var complet = ul.hasAttribute('data-postes'), vide = complet && un('[data-postes-vide]');
      if (!Array.isArray(c.postes)) {
        if (gardes.has(ul)) { rendreListe(ul); if (complet) { if (vide) vide.hidden = true; ul.parentNode.hidden = false; } else section(ul).hidden = false; }
        return;
      }
      var o = garder(ul), liste = postes(c), ouverts = {};
      if (complet) tous('details[open]', ul).forEach(function (d) { ouverts[d.id] = 1; });
      var modeles = { debut: o.filter(function (li) { return li.hasAttribute('data-debut'); })[0], lieu: o.filter(function (li) { return !li.hasAttribute('data-debut'); })[0] };
      /* la fiche dépliée précise parfois la ligne (« Lab and offices, Mérignac » pour « Mérignac ») : la même valeur garde sa précision */
      modeles.fiche = {};
      if (complet) o.forEach(function (li) {
        var dd = tous('dl dd', li);
        Array.prototype.slice.call(un('.poste__infos', li).children).forEach(function (s, i) { if (dd[i]) modeles.fiche[i + '|' + sansLibelle(s)] = dd[i].textContent.trim(); });
      });
      /* l'accueil montre les premiers postes de la liste, autant que la page d'origine */
      if (!complet) liste = liste.slice(0, o.length);
      ul.replaceChildren.apply(ul, liste.map(function (p) { return lignePoste(modeles, p); }));
      if (complet) {
        tous('details', ul).forEach(function (d) { if (ouverts[d.id]) d.open = true; });
        ul.parentNode.hidden = !liste.length;
        if (vide) vide.hidden = !!liste.length;
      } else section(ul).hidden = !liste.length;
    });
  }

  /* 6. Pages Applications créées depuis le tableau de bord */

  function creees(c) {
    return (Array.isArray(c.pages) ? c.pages : []).filter(function (p) {
      return p && p.slug && (p.modele || 'application') === 'application' && ((p.statut || 'publie') === 'publie' || etage === 'travail') && p[langue] && p[langue].nom;
    }).map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) { return (a.p.ordre || 0) - (b.p.ordre || 0) || a.i - b.i; }).map(function (x) { return x.p; });
  }
  function adressePage(p) { return 'application.html?p=' + encodeURIComponent(p.slug); }
  function premierTexte(el, t) {
    var n = Array.prototype.filter.call(el.childNodes, function (x) { return x.nodeType === 3 && x.nodeValue.trim(); })[0];
    if (n) n.nodeValue = t; else el.insertBefore(doc.createTextNode(t), el.firstChild);
  }
  function brut(t) { return String(M.nettoyer(t == null ? '' : t)).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, '\u00a0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim(); }
  function image(li, p) {
    var img = un('img', li);
    if (!img) return;
    ['data-ei', 'data-ei-copie', 'data-remplacee'].forEach(function (a) { img.removeAttribute(a); });
    img.style.visibility = '';
    imagesOrigine.delete(img);
    if (p.image && (p.image.media || p.image.src)) remplacerImage(img, p.image);
    else { img.removeAttribute('srcset'); img.src = base + 'assets/img/presse/labo-tubes-800.webp'; }
  }
  function cloner(li, p) {
    var n = li.cloneNode(true);
    n.setAttribute('data-creee', p.id || p.slug);
    tous('[data-e], [data-e-copie]', n).forEach(function (x) { x.removeAttribute('data-e'); x.removeAttribute('data-e-copie'); });
    var a = un('a', n);
    if (a) { a.setAttribute('href', adressePage(p)); a.removeAttribute('aria-current'); }
    n.hidden = false;
    n.classList.remove('est-masque');
    li.parentNode.insertBefore(n, null);
    return n;
  }
  function dernier(ul) { return tous(':scope > li:not([data-creee])', ul).pop(); }

  function poserPagesCreees(c) {
    tous('[data-creee]').forEach(function (n) { n.remove(); });
    var liste = creees(c);
    if (!liste.length) return;
    var mega = un('#panneau-applications .mega__liste'), mobile = un('.menu-mobile__industries');
    var ancreePied = un('.pied__nav a[href^="cosmetics"]'), pied = ancreePied && ancreePied.closest('ul');
    var accueil = un('.industries__liste'), suiveur = un('[data-industries-suiveur]');
    liste.forEach(function (p) {
      var t = p[langue], courante = page === 'application' && api.creee === (p.id || p.slug), n;
      if (mega) {
        n = cloner(dernier(mega), p);
        premierTexte(un('.mega__nom', n), brut(t.nom));
        un('.mega__resume', n).textContent = brut(t.accroche);
        image(n, p);
        if (courante) un('a', n).setAttribute('aria-current', 'page');
      }
      [mobile, pied].forEach(function (ul) {
        if (!ul) return;
        n = cloner(dernier(ul), p);
        un('a', n).textContent = brut(t.nom);
        if (courante) un('a', n).setAttribute('aria-current', 'page');
      });
      if (accueil) {
        var rang = tous(':scope > li', accueil).length;
        n = cloner(dernier(accueil), p);
        un('a', n).setAttribute('data-industrie', rang);
        un('.industrie__num', n).textContent = String(rang + 1).padStart(2, '0');
        un('.industrie__nom', n).textContent = brut(t.nom);
        var apps = un('.industrie__apps', n), noms = (t.usages || []).map(function (u) { return brut(u.titre); }).filter(Boolean).slice(0, 3);
        if (!noms.length) noms = (p.familles || t.familles || []).slice(0, 3);
        apps.replaceChildren.apply(apps, noms.map(function (x) { var s = doc.createElement('span'); s.textContent = x; return s; }));
        image(n, p);
        if (suiveur) {
          var figures = tous(':scope > [data-industrie-photo]:not([data-creee])', suiveur), f = figures[figures.length - 1].cloneNode(true);
          f.setAttribute('data-creee', p.id || p.slug);
          f.setAttribute('data-industrie-photo', rang);
          f.classList.remove('est-actif');
          var l = tous('figcaption > *', f);
          l.forEach(function (x, i) { x.removeAttribute('data-e'); x.removeAttribute('data-e-copie'); x.textContent = i ? noms[0] || '' : brut(t.nom); });
          image(f, p);
          suiveur.appendChild(f);
        }
      }
    });
  }

  /* 7. Pages masquées */

  var cachees = [];
  var defaits = new Map();
  function masquee(nom) { return cachees.indexOf(nom) >= 0; }
  function poserMasquees(liste) {
    var avant = cachees.length;
    cachees = (Array.isArray(liste) ? liste : []).map(nomPage).filter(function (n) { return n !== 'index' && n !== '404'; });
    if (!avant && !cachees.length) return;
    tous('.est-masque').forEach(function (e) { e.classList.remove('est-masque'); });
    defaits.forEach(function (href, a) { a.setAttribute('href', href); a.classList.remove('est-delie'); });
    defaits.clear();
    if (masquee(page) && etage === 'enligne') { window.location.replace('404.html'); return; }
    tous('a[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (/^(https?:|mailto:|tel:|#)/i.test(href) || a.closest('.langues') || !masquee(nomPage(href)) || /dashboard\//.test(href)) return;
      var ligne = a.closest('li');
      if (ligne && ligne.querySelectorAll('a[href]').length === 1 && !a.closest('.fil, p') && (a.childElementCount || ligne.textContent.trim().length < a.textContent.trim().length + 4)) { ligne.classList.add('est-masque'); return; }
      if (a.matches('.bouton, .lien-fleche, .suite__lien, [class*="carte"], [class*="offre"]')) { a.classList.add('est-masque'); return; }
      defaits.set(a, href);
      a.removeAttribute('href');
      a.classList.add('est-delie');
    });
    /* une liste vidée par le masquage emporte sa colonne ou sa section */
    tous('.pied__liste, .actus-bandeau, .postes').forEach(function (ul) {
      var lignes = tous(':scope > li', ul);
      if (lignes.length && lignes.every(function (li) { return li.classList.contains('est-masque'); })) (ul.closest('.pied__nav > div, main section') || ul).classList.add('est-masque');
    });
  }

  /* 8. Application, direct, aperçu */

  var applique = false;
  function utile(c) {
    return Object.keys(c).some(function (k) {
      var v = c[k];
      if (k === 'reglages') return !!v && !!(v.contact || v.annonce || (v.masquees && v.masquees.length));
      return Array.isArray(v) ? k !== 'pages' || v.length > 0 : !!v && Object.keys(v).length > 0;
    });
  }
  function appliquer() {
    var c = api.contenu(), r = c.reglages || {}, modele = window.SynboliApplication;
    if (!applique && !modele && !utile(c)) return;
    applique = true;
    var cle = page;
    if (modele) { api.creee = null; var p = modele.rendre(c, api); cle = p ? p.id || p.slug : page; api.creee = p ? cle : null; }
    poserRegistre(c);
    poserBandeauxActus(c);
    poserPostes(c);
    poserPagesCreees(c);
    if (!modele) { poserTextes((c.textes || {})[page]); poserImages((c.images || {})[page]); }
    else modele.suite(api);
    poserReferencement((c.seo || {})[cle]);
    poserMasquees(r.masquees);
    poserCoordonnees(r.contact);
    poserAnnonce(r.annonce);
  }
  function tranquille(f) { try { f(); } catch (e) { setTimeout(function () { throw e; }); } }

  /* à la publication depuis un autre onglet, les animations en attente sont posées puis la page se met à jour sur place */
  var minuterie = 0;
  function enDirect() {
    clearTimeout(minuterie);
    minuterie = setTimeout(function () {
      var mouvement = window.SynboliMotion, y = window.scrollY;
      if (mouvement && mouvement.actif && mouvement.poserTout) mouvement.poserTout();
      tranquille(appliquer);
      tous('[data-revele]:not(.est-visible)').forEach(function (el) { el.classList.add('est-visible'); });
      doc.dispatchEvent(new CustomEvent('synboli:contenu'));
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y, behavior: 'instant' });
      if (window.ScrollTrigger && window.ScrollTrigger.refresh) window.ScrollTrigger.refresh();
      var main = un('main');
      if (main && !CAPTURE && !EDITION) { main.classList.remove('contenu-maj'); void main.offsetWidth; main.classList.add('contenu-maj'); }
    }, 80);
  }

  /* pour edition.js : original gardé avant la première frappe, et valeur attendue d'une clé dans la langue de la page */
  api.retenir = function (el) { if (!window.SynboliApplication && !origines.has(el)) origines.set(el, el.innerHTML); };
  api.valeurDe = function (cle) {
    var c = api.contenu(), v;
    if (window.SynboliApplication) {
      var p = window.SynboliApplication.trouver(c);
      v = String(cle).split('.').reduce(function (o, k) { return o === undefined || o === null ? undefined : o[k]; }, p && p[langue]);
      return typeof v === 'string' ? v : null;
    }
    v = c.textes && c.textes[page] && c.textes[page][cle] && c.textes[page][cle][langue];
    if (typeof v === 'string') return v;
    var el = un('[data-e="' + cle + '"]');
    return el && origines.has(el) ? origines.get(el) : null;
  };
  api.appliquer = function () { tranquille(appliquer); doc.dispatchEvent(new CustomEvent('synboli:contenu')); };
  api.poserTexte = ecrire; api.marquer = marquer; api.propre = propre; api.brut = brut; api.brutHtml = sansLien; api.champ = champ; api.remplacerImage = remplacerImage; api.rendreImage = rendreImage; api.creees = creees;
  api.adressePage = adressePage; api.coordonnee = coordonnee; api.lienSur = lienSur;

  /* en aperçu et en édition, les liens internes gardent le mode */
  function garderMode(href) {
    if (!href || etage !== 'travail' || /^(https?:|mailto:|tel:|#|blob:|data:)/i.test(href) || /dashboard\//.test(href) || /[?&](apercu|edition)=1/.test(href)) return href;
    var morceaux = href.split('#'), adresse = morceaux[0];
    return adresse + (adresse.indexOf('?') >= 0 ? '&' : '?') + (EDITION ? 'edition=1' : 'apercu=1') + (morceaux[1] !== undefined ? '#' + morceaux[1] : '');
  }
  api.garderMode = garderMode;

  tranquille(appliquer);
  decouvrir();

  if (APERCU) {
    var suivre = function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (a && !a.hasAttribute('data-quitter-apercu')) a.setAttribute('href', garderMode(a.getAttribute('href')));
    };
    ['pointerdown', 'focusin', 'click'].forEach(function (t) { doc.addEventListener(t, suivre, true); });
    if (window.top === window) {
      var bande = modele('apercu');
      if (bande) {
        bande.removeAttribute('data-modele');
        un('a', bande).setAttribute('href', (window.location.pathname.split('/').pop() || 'index.html') + (recherche.replace(/([?&])apercu=1&?/, '$1').replace(/[?&]$/, '')));
        doc.body.appendChild(bande);
      }
    }
  }
  if (EDITION) {
    var moi = un('script[data-edition-js]');
    if (moi) {
      var feuille = doc.createElement('link'), pont = doc.createElement('script');
      feuille.rel = 'stylesheet'; feuille.href = moi.getAttribute('data-edition-css');
      pont.src = moi.getAttribute('data-edition-js');
      doc.head.appendChild(feuille);
      doc.body.appendChild(pont);
    }
  } else {
    M.ecouter(function (m) {
      if (m.sujet === 'tout' || (m.sujet === 'enligne') || (etage === 'travail' && m.sujet === 'travail')) enDirect();
    });
  }

  /* 9. Demandes, inscriptions, visites */

  function stocke(id) {
    try { return (window.localStorage.getItem('synboli.magasin.v1') || '').indexOf(id) >= 0; } catch (e) { return false; }
  }
  function theme() { return racine.getAttribute('data-theme') === 'sombre' ? 'sombre' : 'clair'; }
  function appareil() {
    var petit = Math.min(window.screen.width, window.screen.height), doigt = window.matchMedia('(pointer: coarse)').matches;
    return petit < 600 && (doigt || window.innerWidth < 600) ? 'telephone' : doigt && petit < 1100 ? 'tablette' : 'ordinateur';
  }
  /* provenance de la session : lien balisé, moteur de recherche, réseau, autre site, ou accès direct ; gardée le temps de l'onglet */
  function source() {
    var s = null;
    try { s = window.sessionStorage.getItem('synboli.source'); } catch (e) { s = null; }
    if (s) return s;
    var balise = /[?&]utm_source=([^&]+)/.exec(recherche), hote = '';
    try { hote = doc.referrer ? new URL(doc.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) { hote = ''; }
    if (balise) { try { s = decodeURIComponent(balise[1].replace(/\+/g, ' ')); } catch (e) { s = balise[1]; } s = s.slice(0, 40).toLowerCase(); }
    else if (!hote || hote === window.location.hostname.replace(/^www\./, '')) s = 'direct';
    else if (/(^|\.)(google|bing|duckduckgo|qwant|ecosia|yahoo|yandex|startpage)\./.test(hote + '.')) s = 'recherche';
    else if (/(linkedin\.com|lnkd\.in)$/.test(hote)) s = 'linkedin';
    else s = hote;
    try { window.sessionStorage.setItem('synboli.source', s); } catch (e) { /* stockage refusé */ }
    return s;
  }
  var muet = EDITION || APERCU || CAPTURE;
  function compter(evenement, duree) {
    if (muet) return;
    M.visite({ page: api.creee || page, langue: langue, theme: theme(), appareil: appareil(), source: source(), duree: duree || 0, evenement: evenement });
  }
  api.compter = compter;

  /* renvoie { id, garde } : garde est faux si le navigateur refuse le stockage ; avec un id connu, la demande est mise à jour */
  api.demander = function (o) {
    if (EDITION) return null;
    if (o.id && M.liste('demandes').some(function (x) { return x.id === o.id; })) {
      M.changer('demandes', o.id, { nom: o.nom || '', societe: o.societe || '', email: o.email || '', sujet: o.sujet || '', message: o.message || '', details: o.details || {}, langue: langue, lue: false });
      return { id: o.id, garde: stocke(o.id) };
    }
    var d = { source: o.source, langue: langue, nom: o.nom || '', societe: o.societe || '', email: o.email || '', sujet: o.sujet || '', message: o.message || '', details: o.details || {},
      statut: 'nouvelle', lue: false, assignee: null, note: '', exemple: false };
    d = M.ajouter('demandes', d);
    compter('demande');
    return { id: d.id, garde: stocke(d.id) };
  };
  api.inscrire = function (email, ou) {
    if (EDITION) return null;
    email = String(email).trim().toLowerCase();
    var deja = M.liste('inscrits').filter(function (x) { return String(x.email).toLowerCase() === email; })[0], id = deja && deja.id;
    if (!deja) { id = M.ajouter('inscrits', { email: email, langue: langue, source: ou, statut: 'actif', exemple: false }).id; compter('inscription'); }
    else if (deja.statut !== 'actif') M.changer('inscrits', id, { statut: 'actif', langue: langue });
    return { id: id, garde: stocke(id) };
  };

  if (!muet) {
    var debut = Date.now(), cumul = 0, compte = false;
    source();
    var clore = function () {
      if (compte) return;
      compte = true;
      if (debut) cumul += Date.now() - debut;
      compter('vue', Math.round(cumul / 1000));
    };
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') clore(); });
    window.addEventListener('pagehide', clore);
    if (doc.visibilityState === 'hidden') debut = 0;
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible' && !debut) debut = Date.now(); });
  }
})();
