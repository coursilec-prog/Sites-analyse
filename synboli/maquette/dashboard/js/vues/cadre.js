/* Synboli, tableau de bord : le vrai site dans un cadre
   Contenus.Cadre     une page du site en mode édition, à la largeur d'un ordinateur, d'une tablette ou d'un téléphone, avec le pont de messages
   Contenus.Extrait   un morceau du site (une actualité, un poste) dessiné avec les feuilles de style et le balisage des vraies pages */
(function () {
  'use strict';
  const T = window.Tableau, M = window.Magasin, C = window.Contenus;
  const APPAREILS = {
    ordinateur: { nom: 'Ordinateur', largeur: 1200, icone: 'ordinateur' },
    tablette: { nom: 'Tablette', largeur: 820, icone: 'tablette' },
    telephone: { nom: 'Téléphone', largeur: 390, icone: 'telephone' }
  };
  C.APPAREILS = APPAREILS;

  /* Adresse d'une page du site ; page : fiche d'amorce ou page créée */
  C.adressePage = function (page, langue, mode) {
    const base = '../' + (langue === 'fr' ? 'fr/' : '');
    const p = [];
    if (page.modele === 'application') p.push('p=' + encodeURIComponent(page.slug));
    if (mode) p.push(mode + '=1');
    return base + (page.modele === 'application' ? 'application.html' : page.chemin) + (p.length ? '?' + p.join('&') : '');
  };

  /* Commandes communes : largeur et thème de l'aperçu */
  C.commandesCadre = function (cadre, o) {
    o = o || {};
    const el = C.creer(`<div class="cd-commandes">
      <div class="segments cd-appareils" role="group" aria-label="Largeur de l’aperçu">${Object.keys(APPAREILS).map((k) => `<button type="button" data-appareil="${k}" aria-label="${APPAREILS[k].nom}" data-bulle="${APPAREILS[k].nom}">${C.icones[APPAREILS[k].icone]}</button>`).join('')}</div>
      <button type="button" class="bt bt--icone bt--nu cd-theme" aria-label="Voir la page en thème sombre"></button></div>`);
    const theme = el.querySelector('.cd-theme');
    const maj = () => {
      el.querySelectorAll('[data-appareil]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.appareil === cadre.appareil));
      const sombre = cadre.theme === 'sombre';
      theme.innerHTML = sombre ? C.icones.soleil : C.icones.lune;
      theme.setAttribute('aria-label', sombre ? 'Voir la page en thème clair' : 'Voir la page en thème sombre');
      theme.dataset.bulle = sombre ? 'Thème clair' : 'Thème sombre';
    };
    el.querySelectorAll('[data-appareil]').forEach((b) => b.addEventListener('click', () => { cadre.regler(b.dataset.appareil); maj(); if (o.sur) o.sur(); }));
    theme.addEventListener('click', () => { cadre.poserTheme(cadre.theme === 'sombre' ? 'clair' : 'sombre'); maj(); });
    maj();
    return el;
  };

  const themeSite = () => { const t = M.valeur('reglages.theme', 'travail'); return t === 'sombre' ? 'sombre' : 'clair'; };

  /* Boîte mise à l'échelle : la page garde sa vraie largeur, le cadre la réduit pour tenir dans la place disponible */
  function boite(o) {
    const el = C.creer(`<div class="cd"><div class="cd-regle" aria-hidden="true"><span class="cd-regle__trait"></span><span class="cd-regle__mesure"></span><span class="cd-regle__trait"></span></div>
      <div class="cd-scene"><div class="cd-boite"><iframe></iframe></div></div></div>`);
    const scene = el.querySelector('.cd-scene'), carton = el.querySelector('.cd-boite'), iframe = el.querySelector('iframe'), mesure = el.querySelector('.cd-regle__mesure'), regle = el.querySelector('.cd-regle');
    iframe.title = o.titre || 'Aperçu de la page';
    const b = { el: el, scene: scene, carton: carton, iframe: iframe, appareil: o.appareil || 'ordinateur', hauteur: null };
    b.ajuster = function () {
      const a = APPAREILS[b.appareil], place = scene.clientWidth, haut = scene.clientHeight;
      if (!place) return;
      const l = b.appareil === 'ordinateur' ? Math.max(a.largeur, place) : a.largeur;
      const e = Math.min(1, place / l);
      const h = o.souple ? (b.hauteur || 200) * e : b.appareil === 'telephone' ? Math.min(haut, 844 * e) : haut;
      el.dataset.appareil = b.appareil;
      iframe.style.width = l + 'px';
      iframe.style.height = Math.ceil(h / e) + 'px';
      iframe.style.transform = e < 1 ? `scale(${e})` : 'none';
      carton.style.width = Math.round(l * e) + 'px';
      carton.style.height = Math.round(h) + 'px';
      regle.style.width = Math.round(l * e) + 'px';
      mesure.textContent = l + ' px' + (e < 1 ? ', ' + Math.round(e * 100) + '\u00a0%' : '');
      b.echelle = e;
    };
    b.observateur = new ResizeObserver(() => b.ajuster());
    b.observateur.observe(scene);
    b.regler = function (nom) { b.appareil = nom; b.ajuster(); if (o.surLargeur) o.surLargeur(); };
    return b;
  }

  /* format d'ouverture : le téléphone quand la place ne permet pas de lire la page entière */
  C.appareilDepart = () => (innerWidth < 720 || (innerWidth > 959 && innerWidth < 1180) ? 'telephone' : 'ordinateur');

  /* o : { appareil, titre, sur(message), raccourcis: historique } */
  C.Cadre = function (o) {
    const b = boite(o);
    const attente = C.creer('<div class="cd-attente" role="status"><span class="chargement"></span><span>Ouverture de la page</span></div>');
    b.carton.appendChild(attente);
    let debrancher = null, secours = 0, recu = false, debut = 0;
    b.theme = themeSite();
    b.pret = false;
    b.charger = function (adresse) {
      b.pret = false; recu = false;
      attente.hidden = false; attente.classList.remove('est-finie');
      clearTimeout(secours);
      debut = Date.now();
      const u = adresse + (adresse.indexOf('?') === -1 ? '?' : '&') + 'theme=' + b.theme;
      /* remplacer l'adresse du cadre sans ajouter d'étape à l'historique du navigateur */
      try { b.iframe.contentWindow.location.replace(new URL(u, location.href).href); } catch (e) { b.iframe.src = u; }
    };
    b.envoyer = function (m) { if (b.iframe.contentWindow) b.iframe.contentWindow.postMessage(m, location.origin); };
    b.appliquer = function () { b.envoyer({ type: 'synboli:appliquer' }); };
    b.poserTheme = function (t) { b.theme = t; b.envoyer({ type: 'synboli:theme', theme: t }); };
    function message(e) {
      if (e.origin !== location.origin || e.source !== b.iframe.contentWindow || !e.data || String(e.data.type).indexOf('synboli:') !== 0) return;
      if (e.data.type === 'synboli:pret') {
        recu = true; b.pret = true;
        finir();
        if (debrancher) debrancher();
        if (o.raccourcis) { try { debrancher = C.raccourcis(b.iframe.contentWindow, o.raccourcis); } catch (x) { debrancher = null; } }
      }
      o.sur(e.data);
    }
    function finir() { attente.classList.add('est-finie'); setTimeout(() => { if (b.pret) attente.hidden = true; }, 260); }
    b.iframe.addEventListener('load', () => { clearTimeout(secours); secours = setTimeout(() => { if (!recu) { b.pret = true; finir(); if (o.sansReponse && b.iframe.src !== 'about:blank') o.sansReponse(); } }, 5000); });
    window.addEventListener('message', message);
    b.detruire = function () { window.removeEventListener('message', message); b.observateur.disconnect(); clearTimeout(secours); if (debrancher) { try { debrancher(); } catch (e) { /* cadre déjà fermé */ } } };
    b.nettoyerSelection = function () { try { const a = b.iframe.contentDocument.activeElement; if (a && a !== b.iframe.contentDocument.body) a.blur(); } catch (e) { /* cadre en cours de chargement */ } };
    return b;
  };

  /* Document d'une vraie page, gardé pour la session */
  const pages = {};
  C.documentPage = function (chemin) {
    if (!pages[chemin]) {
      pages[chemin] = fetch('../' + chemin).then((r) => { if (!r.ok) throw new Error(chemin); return r.text(); }).then((t) => new DOMParser().parseFromString(t, 'text/html'));
      pages[chemin].catch(() => { delete pages[chemin]; });
    }
    return pages[chemin];
  };

  /* o : { page: 'news.html', appareil, contenu(document, langue) -> chaîne HTML du corps, titre } */
  C.Extrait = function (o) {
    const b = boite({ titre: o.titre, appareil: o.appareil, souple: true, surLargeur: () => setTimeout(mesurer, 30) });
    b.el.classList.add('cd--extrait');
    b.theme = themeSite();
    b.langue = T.langue === 'en' ? 'en' : 'fr';
    let numero = 0, pose = '';
    function mesurer() {
      try {
        const d = b.iframe.contentDocument, corps = d && d.querySelector('[data-extrait]');
        if (!corps) return;
        b.hauteur = Math.ceil(corps.getBoundingClientRect().height);
        b.ajuster();
      } catch (e) { /* cadre en cours de chargement */ }
    }
    b.maj = function () {
      const n = ++numero, chemin = (b.langue === 'fr' ? 'fr/' : '') + o.page;
      return C.documentPage(chemin).then((doc) => {
        if (n !== numero) return;
        const cadre = b.langue + b.theme, corps = o.contenu(doc, b.langue, b);
        const d = b.iframe.contentDocument;
        if (pose === cadre && d && d.querySelector('[data-extrait]')) { d.querySelector('[data-extrait]').innerHTML = corps; b.iframe.contentWindow.scrollTo(0, 0); mesurer(); return; }
        pose = cadre;
        const feuilles = Array.prototype.map.call(doc.querySelectorAll('link[rel=stylesheet]'), (l) => `<link rel="stylesheet" href="${l.getAttribute('href')}">`).join('');
        const symboles = Array.prototype.map.call(doc.querySelectorAll('svg'), (s) => (s.querySelector('symbol') ? s.outerHTML : '')).join('');
        b.iframe.onload = () => { mesurer(); setTimeout(mesurer, 120); if (b.iframe.contentDocument.fonts) b.iframe.contentDocument.fonts.ready.then(mesurer); };
        b.iframe.srcdoc = `<!DOCTYPE html><html lang="${b.langue}" class="js capture" data-theme="${b.theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base href="${new URL('../' + (b.langue === 'fr' ? 'fr/' : ''), location.href).href}">${feuilles}<style>html,body{overflow:hidden;scrollbar-width:none}[data-extrait]{pointer-events:none;display:flow-root}[data-extrait] .actus-annee{padding-top:28px}[data-extrait] .actus-annee__tete{position:static}</style></head><body>${symboles}<div data-extrait>${corps}</div></body></html>`;
      }).catch(() => { b.el.classList.add('est-perdu'); });
    };
    b.poserTheme = function (t) { b.theme = t; b.maj(); };
    b.detruire = function () { numero++; b.observateur.disconnect(); };
    return b;
  };
})();
