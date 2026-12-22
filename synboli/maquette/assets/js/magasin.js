/* Synboli, magasin de contenus partagé par le site et le tableau de bord (window.Magasin)

   Démonstration : tout est gardé dans le navigateur du visiteur, rien ne part sur un serveur.
   À la livraison, seules les fonctions lire, ecrire, ajouterMedia et urlMedia changent (base de données),
   le reste du site et du tableau de bord garde les mêmes appels.

   contenu (travail et enligne ont la même forme ; clé absente = le HTML d'origine s'applique)
     textes      { page: { cle: { fr: html, en: html } } }          page sans extension : index, energy…
     images      { page: { cle: { media: id } ou { src: chemin }, alt: { fr, en } } }
     seo         { page: { fr: { titre, description }, en: {…} } }
     pages       [ page créée depuis un modèle ]                    voir application.html
     actualites  [ { id, date: 'AAAA-MM-JJ', type, lien, fr: { titre, texte }, en: {…}, statut } ]
     postes      [ { id, equipe, contrat, lieu, debut, fr: { titre, texte, missions: [] }, en: {…}, statut } ]
     reglages    { theme: 'clair' | 'sombre' | 'auto', themeBouton: bool, contact: {}, annonce: {}, masquees: [] }
   Le tableau de bord écrit dans travail ; publier() copie travail vers enligne et garde une version. */
(function () {
  'use strict';
  if (window.Magasin) return;

  var CLE = 'synboli.magasin.v1';
  var VISITES = 'synboli.visites.v1';
  var MAX_VERSIONS = 15, MAX_VISITES = 1500, MAX_JOURNAL = 120;
  var abonnes = [];
  var canal = null;
  try { canal = new BroadcastChannel('synboli'); } catch (e) { canal = null; }

  function copie(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function vide() {
    return { version: 1, travail: {}, enligne: {}, versions: [], demandes: [], inscrits: [], campagnes: [], equipe: [], medias: [], journal: [], prefs: {}, amorce: false };
  }
  var memoire = null; /* repli si le stockage est refusé */
  function lire() {
    try {
      var t = localStorage.getItem(CLE);
      var d = t ? JSON.parse(t) : (memoire || {});
      var v = vide();
      Object.keys(v).forEach(function (k) { if (d[k] === undefined || d[k] === null) d[k] = v[k]; });
      return d;
    } catch (e) { return memoire || vide(); }
  }
  function ecrire(d) {
    memoire = d;
    try { localStorage.setItem(CLE, JSON.stringify(d)); return true; } catch (e) { return false; }
  }
  function prevenir(sujet, detail) {
    var m = { sujet: sujet, detail: detail === undefined ? null : detail };
    abonnes.slice().forEach(function (f) { try { f(m); } catch (e) { setTimeout(function () { throw e; }); } });
    if (canal) canal.postMessage(m);
  }
  if (canal) canal.onmessage = function (e) { abonnes.slice().forEach(function (f) { f(e.data || {}); }); };
  else window.addEventListener('storage', function (e) { if (e.key === CLE) abonnes.slice().forEach(function (f) { f({ sujet: 'tout', detail: null }); }); });

  function id(prefixe) { return (prefixe || 'x') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function maintenant() { return new Date().toISOString(); }
  function slug(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'page';
  }

  /* chemin pointé : 'textes.index.k12.fr' */
  function aller(o, chemin, creer) {
    var p = Array.isArray(chemin) ? chemin.slice() : String(chemin).split('.');
    var fin = p.pop();
    for (var i = 0; i < p.length; i++) {
      if (o[p[i]] === undefined || o[p[i]] === null) { if (!creer) return null; o[p[i]] = {}; }
      o = o[p[i]];
    }
    return { objet: o, cle: fin };
  }

  /* HTML autorisé dans un texte : quelques balises en ligne, aucun attribut hors lien et classe */
  var BALISES = { EM: 1, STRONG: 1, B: 1, I: 1, BR: 1, SPAN: 1, A: 1, SUP: 1, SUB: 1 };
  function nettoyer(html) {
    var boite = new DOMParser().parseFromString('<body>' + String(html == null ? '' : html) + '</body>', 'text/html').body;
    (function passer(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (e) {
        if (e.nodeType === 3) return;
        if (e.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|OBJECT|TEMPLATE|SVG|MATH)$/i.test(e.nodeName)) { e.remove(); return; }
        passer(e);
        if (!BALISES[e.nodeName]) { while (e.firstChild) n.insertBefore(e.firstChild, e); e.remove(); return; }
        Array.prototype.slice.call(e.attributes).forEach(function (a) {
          var bon = a.name === 'class' || a.name === 'lang' || (e.nodeName === 'A' && (a.name === 'target' || a.name === 'rel' || (a.name === 'href' && /^(https?:|mailto:|tel:|#|\.{0,2}\/|[a-z0-9_-]+(\.html)?([?#]|$))/i.test(a.value.trim()))));
          if (!bon) e.removeAttribute(a.name);
        });
      });
    })(boite);
    return boite.innerHTML;
  }
  function echapper(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* Contenus */
  function contenu(etage) { return lire()[etage === 'travail' ? 'travail' : 'enligne']; }
  function valeur(chemin, etage) {
    var r = aller(contenu(etage || 'travail'), chemin, false);
    return r ? copie(r.objet[r.cle]) : undefined;
  }
  function definir(chemin, v, action) {
    var d = lire(), r = aller(d.travail, chemin, true);
    if (v === undefined || v === null) delete r.objet[r.cle]; else r.objet[r.cle] = copie(v);
    if (action) noter(d, action);
    var ok = ecrire(d);
    prevenir('travail', chemin);
    return ok;
  }
  function modifie() { var d = lire(); return JSON.stringify(d.travail) !== JSON.stringify(d.enligne); }
  function noter(d, texte) { d.journal.unshift({ id: id('j'), date: maintenant(), texte: texte }); d.journal = d.journal.slice(0, MAX_JOURNAL); }
  function publier(titre) {
    var d = lire();
    d.versions.unshift({ id: id('v'), date: maintenant(), titre: titre || 'Publication', contenu: copie(d.travail) });
    d.versions = d.versions.slice(0, MAX_VERSIONS);
    d.enligne = copie(d.travail);
    noter(d, 'Mise en ligne : ' + (titre || 'Publication'));
    var ok = ecrire(d);
    prevenir('enligne');
    return ok;
  }
  function annuler() { var d = lire(); d.travail = copie(d.enligne); noter(d, 'Modifications non publiées annulées'); ecrire(d); prevenir('travail'); }
  function restaurer(idVersion) {
    var d = lire(), v = d.versions.filter(function (x) { return x.id === idVersion; })[0];
    if (!v) return false;
    d.travail = copie(v.contenu); noter(d, 'Version reprise : ' + v.titre); ecrire(d); prevenir('travail'); return true;
  }

  /* Listes hors publication : demandes, inscrits, campagnes, equipe, journal */
  function liste(nom) { return copie(lire()[nom] || []); }
  function ajouter(nom, o, action) {
    var d = lire(); o = copie(o); o.id = o.id || id(nom.slice(0, 2)); o.date = o.date || maintenant();
    d[nom].unshift(o); if (action) noter(d, action); ecrire(d); prevenir(nom, o.id); return o;
  }
  function changer(nom, ident, champs, action) {
    var d = lire(), o = d[nom].filter(function (x) { return x.id === ident; })[0];
    if (!o) return null;
    Object.keys(champs).forEach(function (k) { o[k] = copie(champs[k]); });
    if (action) noter(d, action); ecrire(d); prevenir(nom, ident); return copie(o);
  }
  function retirer(nom, ident, action) {
    var d = lire(); d[nom] = d[nom].filter(function (x) { return x.id !== ident; });
    if (action) noter(d, action); ecrire(d); prevenir(nom, ident);
  }
  function pref(k, v) { var d = lire(); if (arguments.length > 1) { d.prefs[k] = copie(v); ecrire(d); prevenir('prefs', k); } return copie(d.prefs[k]); }

  /* Visites de ce navigateur, sans cookie */
  function visites() { try { return JSON.parse(localStorage.getItem(VISITES) || '[]'); } catch (e) { return []; } }
  function visite(o) {
    var v = visites(); o.t = Date.now(); v.push(o);
    try { localStorage.setItem(VISITES, JSON.stringify(v.slice(-MAX_VISITES))); } catch (e) { return; }
    prevenir('visites');
  }

  /* Médias : fichiers dans IndexedDB, fiches dans le magasin */
  function base() {
    return new Promise(function (ok, non) {
      var r = indexedDB.open('synboli', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('medias'); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { non(r.error); };
    });
  }
  function operation(mode, faire) {
    return base().then(function (b) {
      return new Promise(function (ok, non) {
        var t = b.transaction('medias', mode), q = faire(t.objectStore('medias'));
        t.oncomplete = function () { b.close(); ok(q && q.result); }; t.onerror = t.onabort = function () { b.close(); non(t.error); };
      });
    });
  }
  /* image réduite à 2400 px et passée en WebP ; les autres fichiers sont gardés tels quels */
  function reduire(f) {
    if (!/^image\/(png|jpe?g|webp|avif)$/.test(f.type)) return Promise.resolve({ blob: f, l: 0, h: 0 });
    return createImageBitmap(f).then(function (im) {
      var k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return new Promise(function (ok) { c.toBlob(function (b) { ok({ blob: b && b.size < f.size ? b : (k < 1 && b ? b : f), l: c.width, h: c.height }); }, 'image/webp', .86); });
    });
  }
  var adresses = {};
  function ajouterMedia(f, alt) {
    return reduire(f).then(function (r) {
      var m = { id: id('m'), nom: f.name || 'image', type: r.blob.type, taille: r.blob.size, l: r.l, h: r.h, alt: alt || { fr: '', en: '' } };
      return operation('readwrite', function (s) { return s.put(r.blob, m.id); }).then(function () { return ajouter('medias', m, 'Média ajouté : ' + m.nom); });
    });
  }
  function urlMedia(ident) {
    if (adresses[ident]) return Promise.resolve(adresses[ident]);
    return operation('readonly', function (s) { return s.get(ident); }).then(function (b) { return b ? (adresses[ident] = URL.createObjectURL(b)) : null; }).catch(function () { return null; });
  }
  function retirerMedia(ident) {
    return operation('readwrite', function (s) { return s.delete(ident); }).catch(function () {}).then(function () { retirer('medias', ident, 'Média supprimé'); });
  }

  /* Sauvegarde et remise à zéro */
  function exporter() { return JSON.stringify(lire(), null, 2); }
  function importer(texte) {
    var d = JSON.parse(texte);
    if (!d || d.version !== 1 || typeof d.travail !== 'object') throw new Error('format');
    ecrire(d); prevenir('tout');
  }
  function remettre() {
    try { localStorage.removeItem(CLE); localStorage.removeItem(VISITES); } catch (e) { /* stockage refusé */ }
    memoire = null; adresses = {};
    return operation('readwrite', function (s) { return s.clear(); }).catch(function () {}).then(function () { prevenir('tout'); });
  }

  window.Magasin = {
    lire: lire, contenu: contenu, valeur: valeur, definir: definir, modifie: modifie, publier: publier, annuler: annuler, restaurer: restaurer,
    liste: liste, ajouter: ajouter, changer: changer, retirer: retirer, pref: pref,
    noter: function (t) { var d = lire(); noter(d, t); ecrire(d); prevenir('journal'); },
    amorcer: function (exemples) { var d = lire(); if (d.amorce) return false; Object.keys(exemples).forEach(function (k) { if (Array.isArray(d[k])) d[k] = d[k].concat(copie(exemples[k])); }); d.amorce = true; ecrire(d); prevenir('tout'); return true; },
    visites: visites, visite: visite,
    ajouterMedia: ajouterMedia, urlMedia: urlMedia, retirerMedia: retirerMedia,
    exporter: exporter, importer: importer, remettre: remettre,
    ecouter: function (f) { abonnes.push(f); return function () { abonnes = abonnes.filter(function (x) { return x !== f; }); }; },
    id: id, slug: slug, nettoyer: nettoyer, echapper: echapper
  };
})();
