/* Synboli, pont d'édition entre une page du site et le tableau de bord
   Chargé par contenu.js, seulement avec ?edition=1, dans le cadre du tableau de bord (iframe de même origine, animations figées)

   1. Messages : page vers tableau (pret, choix, texte, image, liste, navigation), tableau vers page (appliquer, aller, theme)
   2. Repérage de ce qui est sous le pointeur : texte (data-e), image (data-ei), entrée d'une liste gérée, lien
   3. Cadre et étiquette
   4. Modification sur place : clic pour écrire, Échap pour sortir
   5. Liens internes : le tableau est prévenu, la page suit le lien elle même s'il ne l'a pas fait

   Les libellés de cet outil sont en français, comme le tableau de bord ; ils n'apparaissent jamais sur le site public */
(function () {
  'use strict';

  var api = window.SynboliContenu, M = window.Magasin, doc = document;
  if (!api || !M || !api.edition || window.SynboliEdition) return;
  window.SynboliEdition = true;
  function tous(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function un(s, r) { return (r || doc).querySelector(s); }

  /* hors du tableau de bord, rien ne garderait les textes : la page s'ouvre en aperçu */
  if (window.parent === window) {
    window.location.replace(window.location.href.replace(/([?&])edition=1/, '$1apercu=1'));
    return;
  }

  /* 1. Messages */

  function envoyer(m) { window.parent.postMessage(m, window.location.origin); }
  window.addEventListener('message', function (e) {
    if (e.origin !== window.location.origin || e.source !== window.parent || !e.data) return;
    var m = e.data;
    if (m.type === 'synboli:appliquer') appliquer();
    else if (m.type === 'synboli:aller' && m.cle) aller(String(m.cle));
    else if (m.type === 'synboli:theme' && (m.theme === 'clair' || m.theme === 'sombre')) {
      if (window.SynboliTheme) window.SynboliTheme.appliquer(m.theme, { sec: true });
      else doc.documentElement.setAttribute('data-theme', m.theme);
    }
  });

  /* textes de la page hors de toute section (sommaire d'une page) : la première zone de l'amorce, sous l'identifiant de main */
  function horsSection() { return tous('main [data-e], main [data-ei]').filter(function (x) { return !x.closest('section') && visible(x); })[0]; }
  function sections() {
    var libre = horsSection() ? [{ id: un('main').id, titre: 'Page' }] : [];
    return libre.concat(tous('main section').filter(function (s) { return !s.parentNode.closest('section') && !s.hidden; }).map(function (s, i) {
      var titre = tous('h1, h2, h3, h4', s).filter(function (t) { return t.textContent.trim(); })[0];
      return { id: s.id || s.getAttribute('aria-labelledby') || 's' + (tous('main section').filter(function (x) { return !x.parentNode.closest('section'); }).indexOf(s) + 1),
        titre: titre ? titre.textContent.replace(/\s+/g, ' ').trim() : s.getAttribute('aria-label') || '' };
    }));
  }

  /* 2. Repérage */

  var TEXTE = '[data-e], [data-e-copie]', IMAGE = '[data-ei], [data-ei-copie]';
  var LISTES = [['actualites', '.actu[data-actu-type], [data-liste="actualites"] > li'], ['postes', '[data-liste="postes"] > li']];
  function cleDe(el) { return el.getAttribute('data-e') || el.getAttribute('data-e-copie') || el.getAttribute('data-ei') || el.getAttribute('data-ei-copie'); }
  function pour(cle) { var c = window.CSS && CSS.escape ? CSS.escape(cle) : cle; return tous('[data-e="' + c + '"], [data-e-copie="' + c + '"], [data-ei="' + c + '"], [data-ei-copie="' + c + '"]'); }
  function visible(el) { return el.getClientRects().length > 0 && el.getBoundingClientRect().width > 1; }

  function reperer(cible, x, y) {
    if (!cible || !cible.closest || cible.closest('.ed-cadre, .ed-etiquette')) return null;
    for (var i = 0; i < LISTES.length; i++) {
      var li = cible.closest(LISTES[i][1]);
      if (li) return { nature: 'liste', liste: LISTES[i][0], el: li };
    }
    var t = cible.closest(TEXTE);
    if (t) return { nature: 'texte', el: t };
    var img = cible.closest(IMAGE);
    if (!img && x !== undefined) {
      img = doc.elementsFromPoint(x, y).filter(function (e) { return e.matches(IMAGE); })[0];
      /* une image recouverte par un bloc de texte ou un panneau n'est pas visée */
      if (img && !cible.contains(img) && !(img.closest('figure, a, .plaque, .photo') || img.parentNode).contains(cible)) img = null;
    }
    if (img) return { nature: 'image', el: img };
    var a = cible.closest('a[href]');
    return a ? { nature: 'lien', el: a } : null;
  }
  function interne(a) {
    var h = a && a.getAttribute('href');
    return h && !/^(https?:|mailto:|tel:|#|javascript:)/i.test(h) && !/dashboard\//.test(h) ? h : null;
  }

  function genre(el) {
    if (/^H[1-6]$/.test(el.tagName) || el.matches('.titre-page, .titre-section, .titre-l, .titre-m, .ind-app__nom')) return 'titre';
    if (el.closest('.bouton, .lien-fleche, button, .defi-bouton')) return 'bouton';
    return 'texte';
  }
  var NOMS = { titre: 'Titre', texte: 'Texte', bouton: 'Bouton', image: 'Image', actualites: 'Actualité, se modifie dans Actualités', postes: 'Poste, se modifie dans Postes' };

  /* 3. Cadre et étiquette : un pour le survol, un pour la sélection */

  function creerCadre(classe) {
    var c = doc.createElement('div'), e = doc.createElement('div');
    c.className = 'ed-cadre ' + classe; e.className = 'ed-etiquette ' + classe;
    c.hidden = e.hidden = true;
    doc.body.appendChild(c); doc.body.appendChild(e);
    return { cadre: c, etiquette: e, el: null };
  }
  var survol = creerCadre('ed-survol'), choix = creerCadre('ed-choix');

  function etiqueter(o, r) {
    o.etiquette.textContent = '';
    var nom = doc.createElement('span');
    nom.textContent = r.nature === 'liste' ? NOMS[r.liste] : r.nature === 'lien' ? 'Ouvrir la page' : NOMS[r.nature === 'image' ? 'image' : genre(r.el)];
    o.etiquette.appendChild(nom);
    if (o !== choix) return;
    var a = r.nature !== 'lien' && r.el.closest('a[href]') || (r.el.querySelector && r.nature === 'texte' && un('a[href]', r.el)), href = interne(a);
    if (r.nature === 'texte' && href) ajouterAction(o, 'Ouvrir la page', function () { suivre(href); });
    if (r.nature === 'image') ajouterAction(o, 'Remplacer', function () { envoyer({ type: 'synboli:image', cle: cleDe(r.el) }); });
  }
  function ajouterAction(o, texte, faire) {
    var b = doc.createElement('button');
    b.type = 'button'; b.textContent = texte;
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) { e.stopPropagation(); faire(); });
    o.etiquette.appendChild(b);
  }
  function montrer(o, r) {
    o.el = r ? r.el : null;
    o.cadre.hidden = o.etiquette.hidden = !r;
    if (r) { etiqueter(o, r); placer(o); }
  }
  /* une photo agrandie dans son masque : le cadre suit ce qui se voit */
  function partVisible(img) {
    var r = img.getBoundingClientRect(), z = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (var p = img.parentElement; p && p !== doc.body; p = p.parentElement) {
      if (!/hidden|clip/.test(getComputedStyle(p).overflow)) continue;
      var m = p.getBoundingClientRect();
      z = { left: Math.max(z.left, m.left), top: Math.max(z.top, m.top), right: Math.min(z.right, m.right), bottom: Math.min(z.bottom, m.bottom) };
    }
    z.width = Math.max(0, z.right - z.left); z.height = Math.max(0, z.bottom - z.top);
    return z;
  }
  function placer(o) {
    if (!o.el) return;
    if (!o.el.isConnected || !visible(o.el)) { o.cadre.hidden = o.etiquette.hidden = true; return; }
    var b = o.el.matches(IMAGE) ? partVisible(o.el) : o.el.getBoundingClientRect(), marge = o.el.matches(IMAGE) ? 0 : 5;
    o.cadre.hidden = o.etiquette.hidden = false;
    o.cadre.style.transform = 'translate(' + (b.left - marge) + 'px,' + (b.top - marge) + 'px)';
    o.cadre.style.width = b.width + 2 * marge + 'px';
    o.cadre.style.height = b.height + 2 * marge + 'px';
    var h = o.etiquette.offsetHeight, l = o.etiquette.offsetWidth, haut = b.top - marge - h;
    if (haut < 2) haut = Math.min(b.bottom + marge, window.innerHeight - h - 2);
    o.etiquette.style.transform = 'translate(' + Math.max(2, Math.min(b.left - marge, window.innerWidth - l - 2)) + 'px,' + Math.max(2, haut) + 'px)';
  }
  var attente = false;
  function replacer() { if (!attente) { attente = true; requestAnimationFrame(function () { attente = false; placer(survol); placer(choix); }); } }
  window.addEventListener('scroll', replacer, { passive: true, capture: true });
  window.addEventListener('resize', replacer);
  if (window.ResizeObserver) new ResizeObserver(replacer).observe(doc.body);

  doc.addEventListener('pointermove', function (e) {
    var r = reperer(e.target, e.clientX, e.clientY);
    if (r && (r.el === choix.el || (enCours && enCours.contains(r.el)))) r = null;
    if ((r && r.el) !== survol.el) montrer(survol, r);
  }, { passive: true });
  doc.addEventListener('pointerleave', function () { montrer(survol, null); });

  /* 4. Modification sur place */

  var enCours = null, frappe = 0;

  function lire(el) { return api.propre(el.innerHTML).replace(/(<br>\s*)+$/, ''); }
  function adresseCourte(img) { return String(img.getAttribute('src') || '').replace(/^(\.\.\/)+/, '').split('?')[0]; }

  function commencer(el) {
    if (enCours === el) return;
    if (enCours) finir(true);
    api.retenir(el);
    enCours = api.enCours = el;
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'true');
    el.classList.add('ed-actif');
    var a = el.closest('a, button, summary');
    if (a) a.setAttribute('draggable', 'false');
    montrer(survol, null);
    montrer(choix, { nature: 'texte', el: el });
    var lien = el.closest('a[href]');
    envoyer({ type: 'synboli:choix', nature: 'texte', cle: cleDe(el), html: lire(el), genre: genre(el), lien: lien ? lien.getAttribute('href') : null });
  }
  function finir(suite) {
    if (!enCours) return;
    var el = enCours;
    enCours = api.enCours = null;
    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');
    el.classList.remove('ed-actif');
    if (doc.activeElement === el) el.blur();
    /* un texte vidé puis quitté garde une ligne, pour rester cliquable */
    el.classList.toggle('ed-vide', !el.textContent.trim());
    if (!suite) { montrer(choix, null); envoyer({ type: 'synboli:choix', nature: 'texte', cle: null }); }
  }
  function ecrit() {
    if (!enCours) return;
    frappe = Date.now();
    var html = lire(enCours), cle = cleDe(enCours);
    pour(cle).forEach(function (x) { if (x !== enCours) { api.retenir(x); x.innerHTML = api.propre(html, x); } api.marquer(x); });
    envoyer({ type: 'synboli:texte', cle: cle, html: html });
    replacer();
  }

  function appliquer() {
    var el = enCours, avant = el && lire(el), cle = el && cleDe(el);
    /* pendant la frappe, le texte en cours n'est jamais réécrit ; plus tard (annuler, rétablir), il suit le magasin */
    api.enCours = el;
    if (el && Date.now() - frappe > 600) {
      var valeur = api.valeurDe(cle);
      if (valeur !== null && api.propre(valeur, el) !== avant) { el.innerHTML = api.propre(valeur, el); placerCurseur(el); }
    }
    api.appliquer();
    if (el && !el.isConnected) {
      enCours = api.enCours = null;
      var neuf = pour(cle).filter(visible)[0];
      if (neuf && doc.hasFocus()) { commencer(neuf); neuf.focus({ preventScroll: true }); placerCurseur(neuf); } else montrer(choix, null);
    }
    if (survol.el && !survol.el.isConnected) montrer(survol, null);
    if (choix.el && !choix.el.isConnected) montrer(choix, null);
    replacer();
  }
  function placerCurseur(el) {
    var s = window.getSelection(), r = doc.createRange();
    r.selectNodeContents(el); r.collapse(false);
    s.removeAllRanges(); s.addRange(r);
  }

  /* le texte devient modifiable dès l'appui : le navigateur place alors le curseur sous le pointeur */
  doc.addEventListener('mousedown', function (e) {
    if (e.button || (e.target.closest && e.target.closest('.ed-etiquette'))) return;
    var r = reperer(e.target, e.clientX, e.clientY);
    if (r && r.nature === 'texte') { commencer(r.el); return; }
    if (enCours && !(r && enCours.contains(r.el))) finir(!!r && r.nature === 'image');
    if (e.target.closest('a, img, label')) e.preventDefault();
  }, true);

  doc.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('.ed-etiquette')) return;
    var r = reperer(e.target, e.clientX, e.clientY), a = e.target.closest && e.target.closest('a[href]');
    if (a) e.preventDefault();
    if (r && r.nature === 'texte') {
      if (enCours !== r.el) commencer(r.el);
      if (doc.activeElement !== r.el) r.el.focus({ preventScroll: true });
      if (e.target.closest('label')) e.preventDefault();
      /* un accordéon ou un onglet s'ouvre quand même : on peut écrire dans son titre et voir son contenu */
      if (a) e.stopPropagation();
      return;
    }
    if (r && r.nature === 'liste') {
      montrer(choix, r);
      var id = un('details[id]', r.el), lien = un('a[href*="#"]', r.el);
      envoyer({ type: 'synboli:liste', liste: r.liste, id: r.el.id || (id && id.id) || (lien && lien.getAttribute('href').split('#')[1]) || null });
      if (a) e.stopPropagation();
      return;
    }
    if (r && r.nature === 'image') {
      e.preventDefault(); e.stopPropagation();
      montrer(choix, r);
      envoyer({ type: 'synboli:choix', nature: 'image', genre: 'image', cle: cleDe(r.el), src: adresseCourte(r.el), alt: r.el.alt || '' });
      return;
    }
    if (a) { e.stopPropagation(); if (interne(a)) suivre(interne(a)); else if (/^#./.test(a.getAttribute('href'))) allerAncre(a.getAttribute('href').slice(1)); }
  }, true);
  doc.addEventListener('dblclick', function (e) {
    var r = reperer(e.target, e.clientX, e.clientY);
    if (r && r.nature === 'image') envoyer({ type: 'synboli:image', cle: cleDe(r.el) });
  }, true);
  ['submit', 'dragstart', 'auxclick'].forEach(function (t) { doc.addEventListener(t, function (e) { e.preventDefault(); e.stopPropagation(); }, true); });

  doc.addEventListener('input', function (e) { if (enCours && enCours.contains(e.target)) { e.stopPropagation(); ecrit(); } }, true);
  doc.addEventListener('focusout', function (e) { if (enCours && e.target === enCours && !doc.hasFocus()) return; if (enCours && e.target === enCours && e.relatedTarget && !e.relatedTarget.closest('.ed-etiquette')) finir(); }, true);
  doc.addEventListener('paste', function (e) {
    if (!enCours) return;
    e.preventDefault();
    var t = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\s*[\r\n]+\s*/g, ' ');
    doc.execCommand('insertText', false, t);
  }, true);
  doc.addEventListener('keydown', function (e) {
    if (!enCours) { if (e.key === 'Escape') montrer(choix, null); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finir(); return; }
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      if (genre(enCours) === 'bouton' || enCours.closest('a, button, summary, dt, .pastille')) finir(); else doc.execCommand('insertLineBreak');
    } else if (e.key === ' ' && enCours.closest('button, summary')) {
      /* dans un bouton, la barre d'espace déclencherait le bouton */
      e.preventDefault();
      doc.execCommand('insertText', false, ' ');
    }
  }, true);
  doc.addEventListener('keyup', function (e) { if (enCours && (e.key === ' ' || e.key === 'Enter') && enCours.closest('button, summary')) e.preventDefault(); }, true);

  /* le tableau de bord montre un texte, une image ou une section */
  function devoiler(el) {
    var d = el.closest('details');
    if (d) d.open = true;
    var p = el.closest('[role="region"][id]'), b = p && un('[aria-controls="' + p.id + '"]');
    if (b && b.getAttribute('aria-expanded') === 'false') b.click();
  }
  function allerAncre(id) { var c = doc.getElementById(id); if (c) { devoiler(c); c.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }
  function aller(cle) {
    var liste = pour(cle), el = liste.filter(visible)[0] || liste[0];
    if (!el) {
      var i = /^s(\d+)$/.exec(cle), s = doc.getElementById(cle);
      s = s && s.closest('section') || (i && tous('main section').filter(function (x) { return !x.parentNode.closest('section'); })[i[1] - 1]) || un('section[aria-labelledby="' + cle.replace(/["\\]/g, '') + '"]');
      if (s) s.scrollIntoView({ block: 'start', behavior: 'smooth' });
      else if (cle === un('main').id && horsSection()) horsSection().scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    devoiler(el);
    if (!visible(el)) el = liste.filter(visible)[0] || el;
    if (!visible(el)) return;
    if (enCours && enCours !== el) finir(true);
    var r = el.getBoundingClientRect();
    if (r.top < 90 || r.bottom > window.innerHeight - 40) el.scrollIntoView({ block: r.height > window.innerHeight * .8 ? 'start' : 'center', behavior: 'smooth' });
    montrer(choix, { nature: el.matches(IMAGE) ? 'image' : 'texte', el: el });
    choix.cadre.classList.remove('ed-eclat'); void choix.cadre.offsetWidth; choix.cadre.classList.add('ed-eclat');
  }

  /* 5. Liens internes */

  function suivre(href) {
    var chemin = href.replace(/^(\.\.\/)+/, ''), versFrancais = api.langue === 'fr' ? href.indexOf('../') !== 0 : /^fr\//.test(href);
    var slug = /[?&]p=([^&#]+)/.exec(href), nom = chemin.split(/[?#]/)[0].split('/').pop().replace(/\.html$/, '') || 'index';
    if (slug) { slug = decodeURIComponent(slug[1]); var p = api.creees(api.contenu()).filter(function (x) { return x.slug === slug; })[0]; nom = p ? p.id || p.slug : slug; }
    finir();
    envoyer({ type: 'synboli:navigation', page: nom, langue: versFrancais ? 'fr' : 'en', chemin: (versFrancais && !/^fr\//.test(chemin) ? 'fr/' : '') + chemin });
    /* même page, autre partie : on défile, sans changer d'adresse */
    var cible = new URL(href, window.location.href);
    if (cible.pathname === window.location.pathname && cible.hash.length > 1 && cible.hash.indexOf('=') < 0) { allerAncre(cible.hash.slice(1)); return; }
    setTimeout(function () { window.location.href = api.garderMode(href); }, 600);
  }

  /* Prêt */
  function annoncer() { envoyer({ type: 'synboli:pret', page: api.creee || api.page, langue: api.langue, sections: sections() }); }
  if (doc.readyState === 'complete') annoncer(); else window.addEventListener('load', annoncer, { once: true });
})();
