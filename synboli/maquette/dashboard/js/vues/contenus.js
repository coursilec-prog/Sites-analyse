/* Synboli, tableau de bord : outils communs aux vues de contenu (window.Contenus)
   1. Données d'amorce (textes d'origine, images du site, vocabulaire des applications)
   2. Écriture dans l'étage de travail, historique annuler et rétablir
   3. Suivi des traductions : repère la langue qui n'a pas suivi
   4. Champs de saisie : texte mis en forme, ligne simple, deux langues côte à côte, puces
   5. Images : adresse, usages, choix dans la médiathèque
   6. Liste à réordonner, à la souris, au doigt et au clavier
   Tout s'écrit dans travail par Magasin ; « Mettre en ligne » publie. */
(function () {
  'use strict';
  const M = window.Magasin, T = window.Tableau;
  const LANGUES = ['fr', 'en'];
  const NOMS_LANGUES = { fr: 'français', en: 'anglais' };
  const ech = M.echapper;

  /* Un élément à partir d'une chaîne ; T.h corrige la typographie du texte visible */
  const creer = (html) => T.h(String(html).trim());
  const copie = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

  /* Égalité sans tenir compte de l'ordre des clés ni des objets vides */
  function stable(o) {
    if (Array.isArray(o)) return '[' + o.map(stable).join(',') + ']';
    if (o && typeof o === 'object') {
      return '{' + Object.keys(o).sort().map((k) => [k, stable(o[k])]).filter((x) => x[1] !== undefined && x[1] !== '{}').map((x) => JSON.stringify(x[0]) + ':' + x[1]).join(',') + '}';
    }
    return JSON.stringify(o);
  }
  /* Pour chercher sans accents, sans casse et sans ponctuation */
  const plat = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/<[^>]*>/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const egal = (a, b) => stable(a) === stable(b);

  /* 1. Données d'amorce */

  const donnees = { pages: [], parId: {}, champs: {}, actualites: [], postes: [], images: [], vocabulaire: null };
  const lireJson = (adresse) => fetch(adresse).then((r) => { if (!r.ok) throw new Error(adresse); return r.json(); });

  const pret = Promise.all([
    T.amorce,
    lireJson('donnees/images-site.json').catch(() => []),
    lireJson('../assets/data/challenge.fr.json').catch(() => null),
    lireJson('../assets/data/challenge.json').catch(() => null)
  ]).then(([amorce, images, defiFr, defiEn]) => {
    const a = amorce || {};
    donnees.pages = a.pages || [];
    donnees.actualites = a.actualites || [];
    donnees.postes = a.postes || [];
    donnees.images = images;
    donnees.pages.forEach((p) => {
      donnees.parId[p.id] = p;
      donnees.champs[p.id] = {};
      (p.sections || []).forEach((s) => (s.champs || []).forEach((c) => { donnees.champs[p.id][c.cle] = Object.assign({ section: s.id }, c); }));
    });
    donnees.vocabulaire = vocabulaire(defiFr, defiEn);
    return donnees;
  });

  /* Familles de polymères, propriétés et cas d'usage déjà employés par le site, dans les deux langues */
  function vocabulaire(fr, en) {
    const v = { familles: [], proprietes: [], applications: [] };
    if (!fr || !en) return v;
    const vues = {};
    const paire = (a, b) => (a || []).map((f, i) => ({ fr: f, en: (b || [])[i] || f }));
    const retenir = (f) => { if (!vues[f.fr]) { vues[f.fr] = 1; v.familles.push(f); } };
    fr.industries.forEach((ind, i) => {
      const jumelle = en.industries[i];
      v.applications.push({
        id: ind.id, nom: { fr: ind.name, en: jumelle.name },
        proprietes: (ind.properties || []).filter((k) => fr.properties[k]),
        usages: ind.applications.map((u, k) => {
          const autre = jumelle.applications[k];
          const familles = paire(u.families, autre.families);
          familles.forEach(retenir);
          return { id: u.id, titre: { fr: u.name, en: autre.name }, texte: { fr: u.detail, en: autre.detail }, familles: familles, proprietes: (u.properties || []).filter((x) => fr.properties[x]) };
        })
      });
    });
    const noms = {};
    Object.keys(fr.properties).forEach((k) => {
      const p = { id: k, nom: { fr: fr.properties[k].name, en: en.properties[k].name }, texte: { fr: fr.properties[k].hint, en: en.properties[k].hint } };
      v.proprietes.push(p);
      noms[k] = p;
    });
    v.proprietes.sort((a, b) => a.nom.fr.localeCompare(b.nom.fr, 'fr'));
    v.familles.sort((a, b) => a.fr.localeCompare(b.fr, 'fr'));
    v.propriete = (id) => noms[id];
    return v;
  }

  /* 2. Écriture et historique */

  const modifiees = {};
  /* Retient la date de dernière modification d'une page ou d'une liste, une fois par minute au plus */
  function dater(espace) {
    const t = Date.now();
    if (modifiees[espace] && t - modifiees[espace] < 60000) return;
    modifiees[espace] = t;
    const d = M.pref('modifs') || {};
    d[espace] = new Date(t).toISOString();
    M.pref('modifs', d);
  }
  const dateModif = (espace) => (M.pref('modifs') || {})[espace] || null;

  /* Écrit une valeur dans l'étage de travail et retire les branches devenues vides.
     Un maillon { id } du chemin désigne l'élément d'une liste, où qu'il soit passé entre temps */
  let interne = 0;
  const ailleurs = () => !interne; /* dans un écouteur : le changement vient d'une autre vue ou d'un autre onglet */
  function poser(chemin, valeur, action) { interne++; try { return ecrirePropre(chemin, valeur, action); } finally { interne--; } }
  function resoudre(chemin) {
    const r = [];
    for (let i = 0; i < chemin.length; i++) {
      const m = chemin[i];
      if (m && typeof m === 'object') { const n = (M.valeur(r, 'travail') || []).findIndex((x) => x.id === m.id); if (n === -1) return null; r.push(n); } else r.push(m);
    }
    return r;
  }
  const lire = (chemin) => { const c = resoudre(chemin); return c ? M.valeur(c, 'travail') : undefined; };
  function ecrirePropre(chemin, valeur, action) {
    chemin = resoudre(chemin);
    if (!chemin) return false;
    if (chemin.length === 1) return avertir(M.definir(chemin, valeur, action));
    const racine = M.valeur([chemin[0]], 'travail') || {};
    const pile = [racine];
    for (let i = 1; i < chemin.length - 1; i++) {
      const o = pile[pile.length - 1];
      if (o[chemin[i]] === undefined || o[chemin[i]] === null) o[chemin[i]] = {};
      pile.push(o[chemin[i]]);
    }
    const fin = chemin[chemin.length - 1];
    if (valeur === undefined || valeur === null) delete pile[pile.length - 1][fin]; else pile[pile.length - 1][fin] = copie(valeur);
    for (let i = pile.length - 1; i > 0; i--) {
      if (!Array.isArray(pile[i]) && !Object.keys(pile[i]).length) delete pile[i - 1][chemin[i]];
    }
    const vide = !Array.isArray(racine) && !Object.keys(racine).length;
    return avertir(M.definir([chemin[0]], vide ? null : racine, action));
  }
  let averti = false;
  function avertir(ok) {
    if (ok === false && !averti && T.peut('modifier')) {
      averti = true;
      T.message('Le navigateur refuse d’enregistrer : sa mémoire est pleine ou bloquée');
      setTimeout(() => { averti = false; }, 8000);
    }
    return ok;
  }

  /* Suite des gestes d'une session d'édition ; les frappes successives d'un même champ ne font qu'un geste */
  function Historique(surChangement) {
    const passe = [], futur = [];
    const h = {
      ecrire(chemin, valeur, o) {
        o = o || {};
        const avant = lire(chemin);
        if (egal(avant, valeur) && (avant === undefined) === (valeur === undefined || valeur === null)) return false;
        const dernier = passe[passe.length - 1], t = Date.now();
        if (o.fusion && dernier && dernier.fusion === o.fusion && t - dernier.t < 1600 && !futur.length) { dernier.apres = copie(valeur); dernier.t = t; }
        else passe.push({ chemin: chemin.slice(), avant: avant, apres: copie(valeur), fusion: o.fusion || null, t: t, repere: o.repere || null, libelle: o.libelle || '' });
        if (passe.length > 200) passe.shift();
        futur.length = 0;
        if (poser(chemin, valeur) === false && !T.peut('modifier')) { passe.pop(); return false; }
        if (surChangement) surChangement('ecrire', passe[passe.length - 1]);
        return true;
      },
      annuler() { return rejouer(passe, futur, 'avant'); },
      retablir() { return rejouer(futur, passe, 'apres'); },
      clore() { const d = passe[passe.length - 1]; if (d) d.fusion = null; },
      vider() { passe.length = futur.length = 0; if (surChangement) surChangement('vider', null); },
      get peutAnnuler() { return passe.length > 0; },
      get peutRetablir() { return futur.length > 0; }
    };
    function rejouer(de, vers, sens) {
      const g = de.pop();
      if (!g) return null;
      g.fusion = null;
      vers.push(g);
      poser(g.chemin, g[sens]);
      if (surChangement) surChangement(sens === 'avant' ? 'annuler' : 'retablir', g);
      return g;
    }
    return h;
  }

  /* Ctrl Z et Ctrl Maj Z (ou Ctrl Y), dans la vue comme dans la page éditée ; renvoie de quoi débrancher */
  function raccourcis(cible, historique) {
    function touche(e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      e.preventDefault();
      e.stopPropagation();
      if (k === 'y' || e.shiftKey) historique.retablir(); else historique.annuler();
    }
    cible.addEventListener('keydown', touche, true);
    return () => cible.removeEventListener('keydown', touche, true);
  }

  /* Textes : la valeur de travail, sinon le texte d'origine */
  const champ = (page, cle) => (donnees.champs[page] || {})[cle] || null;
  function lireTexte(page, cle, langue, etage) {
    const v = M.valeur(['textes', page, cle, langue], etage || 'travail');
    if (v !== undefined) return v;
    const c = champ(page, cle);
    return c ? (c[langue] || '') : '';
  }
  const normal = (html) => M.nettoyer(html).replace(/<span>([^<]*)<\/span>/g, '$1').replace(/&nbsp;/g, '\u00a0').replace(/[ \t\r\n]+/g, ' ').replace(/(<br>\s*)+$/, '').trim();
  const brut = (html) => { const d = document.createElement('div'); d.innerHTML = M.nettoyer(html).replace(/<br\s*\/?>/g, ' '); return d.textContent.replace(/\s+/g, ' ').trim(); };

  /* Apostrophes courbes, et espaces insécables du français, hors balises */
  function typographie(html, langue) {
    return String(html).split(/(<[^>]*>)/).map((m, i) => {
      if (i % 2) return m;
      m = m.replace(/([A-Za-zÀ-ÿ0-9])'(?=[A-Za-zÀ-ÿ0-9])/g, '$1’');
      return langue === 'fr' ? m.replace(/ ([:;?!%€»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : m;
    }).join('');
  }

  /* 3. Suivi des traductions */

  function empreinte(t) { let h = 5381; const s = normal(t || ''); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  let dernierGeste = '';
  let refs = null;
  const lireRefs = () => refs || (refs = M.pref('traductions') || {});
  M.ecouter((m) => { if (m.sujet === 'tout') { refs = null; Object.keys(modifiees).forEach((k) => { delete modifiees[k]; }); } });
  function garderRef(espace, cle, paire) {
    const r = lireRefs();
    if (paire) { r[espace] = r[espace] || {}; r[espace][cle] = [empreinte(paire.fr), empreinte(paire.en)]; }
    else if (r[espace]) { delete r[espace][cle]; if (!Object.keys(r[espace]).length) delete r[espace]; }
    M.pref('traductions', r);
  }
  const reference = (espace, cle, origine) => (lireRefs()[espace] || {})[cle] || (origine ? [empreinte(origine.fr), empreinte(origine.en)] : null);

  const traductions = {
    /* Avant d'écrire une langue : si les deux ont changé depuis le dernier accord, l'accord est renouvelé */
    avant(espace, cle, langue, paire, origine) {
      const geste = espace + '/' + cle + '/' + langue;
      if (geste === dernierGeste) return;
      dernierGeste = geste;
      if (!brut(paire.fr) || !brut(paire.en)) return;
      const r = reference(espace, cle, origine);
      if (!r || (r[0] !== empreinte(paire.fr) && r[1] !== empreinte(paire.en))) garderRef(espace, cle, paire);
    },
    /* Renvoie null, ou { langue, manque } : la langue à revoir ou à écrire */
    etat(espace, cle, paire, origine) {
      const fr = brut(paire.fr), en = brut(paire.en);
      if (!fr && !en) return null;
      if (!fr || !en) return { langue: fr ? 'en' : 'fr', manque: true };
      const r = reference(espace, cle, origine);
      if (!r) return null;
      const a = r[0] !== empreinte(paire.fr), b = r[1] !== empreinte(paire.en);
      return a === b ? null : { langue: a ? 'en' : 'fr', manque: false };
    },
    revue(espace, cle, paire) { dernierGeste = ''; garderRef(espace, cle, paire); },
    oublier(espace, cle) { dernierGeste = ''; garderRef(espace, cle, null); }
  };

  /* Traductions à revoir sur une page du site, textes et référencement */
  function aRevoir(page) {
    const t = M.valeur(['textes', page], 'travail') || {}, s = M.valeur(['seo', page], 'travail');
    const liste = [];
    Object.keys(t).forEach((cle) => {
      const c = champ(page, cle);
      if (!c) return;
      const e = traductions.etat(page, cle, { fr: lireTexte(page, cle, 'fr'), en: lireTexte(page, cle, 'en') }, c);
      if (e) liste.push({ cle: cle, langue: e.langue });
    });
    if (s) ['titre', 'description'].forEach((k) => {
      const o = origineSeo(page);
      const e = traductions.etat(page, 'seo.' + k, { fr: lireSeo(page, 'fr')[k], en: lireSeo(page, 'en')[k] }, { fr: o.fr[k], en: o.en[k] });
      if (e) liste.push({ cle: 'seo.' + k, langue: e.langue });
    });
    return liste;
  }

  /* Référencement */
  function origineSeo(page) {
    const p = donnees.parId[page], s = (p && p.seo) || {};
    return { fr: Object.assign({ titre: '', description: '' }, s.fr), en: Object.assign({ titre: '', description: '' }, s.en) };
  }
  function lireSeo(page, langue, etage) {
    return Object.assign({}, origineSeo(page)[langue], M.valeur(['seo', page, langue], etage || 'travail') || {});
  }

  /* État d'une page du site par rapport à ce qui est en ligne */
  function pageChangee(page) {
    const t = M.contenu('travail'), l = M.contenu('enligne');
    return ['textes', 'images', 'seo'].some((k) => !egal((t[k] || {})[page], (l[k] || {})[page]));
  }
  function pagePersonnalisee(page) { const t = M.contenu('travail'); return ['textes', 'images', 'seo'].some((k) => !!(t[k] || {})[page]); }

  /* 4. Champs de saisie */

  const ID = () => 'c' + Math.random().toString(36).slice(2, 9);

  /* Texte mis en forme : une phrase, passage en nuance, gras, lien. Maj Entrée pour une nouvelle ligne */
  function saisieRiche(o) {
    const libre = T.peut('modifier');
    const el = creer(`<div class="ct-saisie" contenteditable="${libre}" role="textbox" aria-multiline="true" spellcheck="${libre}" lang="${o.langue}"></div>`);
    if (!libre) { el.tabIndex = 0; el.setAttribute('aria-readonly', 'true'); }
    el.setAttribute('aria-label', o.nom || o.libelle || 'Texte');
    if (o.exemple) el.dataset.exemple = o.exemple;
    el.innerHTML = M.nettoyer(o.valeur || '');
    const marquer = () => el.classList.toggle('est-vide', !el.textContent.trim());
    marquer();
    let enCours = false;
    const lire = () => { const v = normal(el.innerHTML); return brut(v) ? v : ''; };
    const envoyer = () => { marquer(); o.sur(lire()); };
    el.addEventListener('compositionstart', () => { enCours = true; });
    el.addEventListener('compositionend', () => { enCours = false; envoyer(); });
    el.addEventListener('input', () => { if (!enCours) envoyer(); });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) document.execCommand('insertLineBreak'); else if (o.surEntree) o.surEntree(el);
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); formater(el, e.key === 'b' ? 'strong' : 'em'); envoyer(); }
      if (e.key === 'Escape') el.blur();
    });
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      document.execCommand('insertText', false, ((e.clipboardData || window.clipboardData).getData('text/plain') || '').replace(/\s+/g, ' '));
    });
    el.addEventListener('drop', (e) => e.preventDefault());
    el.addEventListener('focus', () => { if (o.surFocus) o.surFocus(el); });
    el.addEventListener('blur', () => {
      const v = typographie(lire(), o.langue);
      if (v !== lire()) { el.innerHTML = v; o.sur(v); }
      if (o.surSortie) o.surSortie(el);
    });
    return {
      el: el, lire: lire,
      poser(html) { const v = M.nettoyer(html || ''); if (normal(el.innerHTML) !== normal(v)) el.innerHTML = v; marquer(); },
      formater(nom) { el.focus(); formater(el, nom); envoyer(); }
    };
  }

  /* Pose ou retire une balise en ligne sur la sélection */
  function formater(el, nom) {
    const s = getSelection();
    if (!s.rangeCount || !el.contains(s.anchorNode)) return;
    let r = s.getRangeAt(0);
    const parent = (n) => { while (n && n !== el) { if (n.nodeName === nom.toUpperCase()) return n; n = n.parentNode; } return null; };
    const deja = parent(r.commonAncestorContainer) || (r.toString() && parent(r.startContainer) === parent(r.endContainer) ? parent(r.startContainer) : null);
    if (deja) {
      const debut = deja.firstChild, fin = deja.lastChild;
      while (deja.firstChild) deja.parentNode.insertBefore(deja.firstChild, deja);
      deja.remove();
      if (debut && fin) { r = document.createRange(); r.setStartBefore(debut); r.setEndAfter(fin); s.removeAllRanges(); s.addRange(r); }
      return;
    }
    if (r.collapsed) { T.message('Sélectionnez d’abord quelques mots'); return; }
    const b = document.createElement(nom);
    b.appendChild(r.extractContents());
    b.querySelectorAll(nom).forEach((x) => { while (x.firstChild) x.parentNode.insertBefore(x.firstChild, x); x.remove(); });
    r.insertNode(b);
    r = document.createRange(); r.selectNodeContents(b); s.removeAllRanges(); s.addRange(r);
  }

  /* Texte simple : une ligne, ou une zone qui suit la hauteur du texte */
  function saisieSimple(o) {
    const el = o.lignes ? creer(`<textarea class="ct-saisie ct-saisie--zone" rows="${o.lignes}"></textarea>`) : creer(`<input class="ct-saisie" type="${o.type || 'text'}">`);
    el.lang = o.langue || 'fr';
    el.readOnly = !T.peut('modifier');
    el.setAttribute('aria-label', o.nom || o.libelle || 'Texte');
    if (o.exemple) el.placeholder = o.exemple;
    if (o.max) el.maxLength = o.max;
    el.value = o.valeur || '';
    const ajuster = () => { if (o.lignes) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; } };
    el.addEventListener('input', () => { ajuster(); o.sur(el.value.trim() ? el.value : ''); });
    el.addEventListener('focus', () => { if (o.surFocus) o.surFocus(el); });
    el.addEventListener('blur', () => { const v = typographie(el.value.trim(), o.langue); if (v !== el.value) { el.value = v; o.sur(v); } if (o.surSortie) o.surSortie(el); });
    if (o.lignes) requestAnimationFrame(ajuster);
    if (o.lignes && window.ResizeObserver) { let l = 0; new ResizeObserver(() => { if (el.clientWidth !== l) { l = el.clientWidth; ajuster(); } }).observe(el); }
    return { el: el, lire: () => el.value, poser(v) { if (el.value.trim() !== String(v || '').trim()) { el.value = v || ''; } ajuster(); } };
  }

  /* Un champ, deux langues côte à côte
     o : { libelle, aide, riche, lignes, valeurs:{fr,en}, exemple:{fr,en}, sur(langue, valeur), etat() -> { langue, manque } | null, revue(), origine: { possible(), revenir() }, compteur: [min, max] } */
  function champBilingue(o) {
    const el = creer(`<div class="ct-champ" role="group">
      <div class="ct-champ__tete"><span class="ct-champ__nom">${ech(o.libelle)}</span><span class="ct-champ__etat"></span><span class="ct-champ__outils"></span></div>
      <div class="ct-duo"></div>${o.aide ? `<p class="ct-aide">${ech(o.aide)}</p>` : ''}</div>`);
    el.setAttribute('aria-label', o.libelle);
    const duo = el.querySelector('.ct-duo'), outils = el.querySelector('.ct-champ__outils'), etat = el.querySelector('.ct-champ__etat');
    const saisies = {};
    let active = null;
    LANGUES.forEach((l) => {
      const boite = creer(`<div class="ct-langue" data-langue="${l}"><span class="ct-langue__code" aria-hidden="true">${l.toUpperCase()}</span></div>`);
      const nom = o.libelle + ', ' + NOMS_LANGUES[l];
      const compteur = o.compteur ? creer('<span class="ct-compteur"></span>') : null;
      const suivre = (v) => {
        if (!compteur) return;
        const n = brut(v).length, bon = n >= o.compteur[0] && n <= o.compteur[1];
        compteur.dataset.ton = !n ? 'vide' : bon ? 'bon' : n > o.compteur[1] ? 'long' : 'court';
        compteur.innerHTML = `<i style="--p:${Math.min(1, n / o.compteur[1])}"></i><span>${n} sur ${o.compteur[1]}</span>`;
      };
      const options = {
        langue: l, nom: nom, libelle: o.libelle, valeur: o.valeurs[l], exemple: o.exemple && o.exemple[l], lignes: o.lignes,
        sur(v) { suivre(v); o.sur(l, v); majuscule(); },
        surFocus() { active = saisies[l]; el.classList.add('est-active'); if (o.surFocus) o.surFocus(l); },
        surSortie() { setTimeout(() => { if (!el.contains(document.activeElement)) el.classList.remove('est-active'); }, 0); if (o.surSortie) o.surSortie(l); }
      };
      saisies[l] = o.riche ? saisieRiche(options) : saisieSimple(options);
      boite.appendChild(saisies[l].el);
      if (compteur) { boite.appendChild(compteur); suivre(o.valeurs[l]); }
      saisies[l].suivre = suivre;
      duo.appendChild(boite);
    });
    const bouton = (icone, titre, faire, classe) => {
      const b = creer(`<button type="button" class="ct-outil ${classe || ''}" data-droit="modifier" title="${ech(titre)}" aria-label="${ech(titre)}">${icone}</button>`);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', faire);
      outils.appendChild(b);
      return b;
    };
    if (o.riche && !o.sansForme) {
      const cible = () => active || saisies[T.langue === 'en' ? 'en' : 'fr'];
      bouton('<span class="ct-outil__nuance">N</span>', 'Nuance : la sélection passe en gris, comme la fin des grands titres', () => cible().formater('em'), 'ct-outil--forme');
      bouton('<b>G</b>', 'Gras', () => cible().formater('strong'), 'ct-outil--forme');
    }
    let retour = null;
    if (o.origine) retour = bouton(icones.retour, 'Revenir au texte d’origine', () => o.origine.revenir());
    if (o.voir) bouton(icones.viser, 'Montrer dans la page', o.voir);
    function majuscule() {
      const e = o.etat ? o.etat() : null;
      etat.innerHTML = '';
      el.classList.toggle('est-a-revoir', !!e);
      duo.querySelectorAll('.ct-langue').forEach((b) => b.classList.toggle('est-a-revoir', !!e && b.dataset.langue === e.langue));
      if (e) {
        const texte = (e.langue === 'en' ? 'Anglais' : 'Français') + (e.manque ? ' à écrire' : ' à revoir');
        if (e.manque || !o.revue) etat.appendChild(creer(`<span class="ct-etiquette">${texte}</span>`));
        else {
          const b = creer(`<button type="button" class="ct-etiquette ct-etiquette--action" title="Marquer la traduction comme revue">${texte}<span>Marquer comme revu</span></button>`);
          b.addEventListener('click', () => { o.revue(); majuscule(); T.message('Traduction marquée comme revue'); });
          etat.appendChild(b);
        }
      }
      if (retour) retour.hidden = !o.origine.possible();
    }
    majuscule();
    return {
      el: el, saisies: saisies, maj: majuscule,
      poser(l, v) { saisies[l].poser(v); saisies[l].suivre(v); majuscule(); }
    };
  }

  /* Choix de puces : familles, propriétés. o : { libelle, choix:[{fr,en,cle}], valeur:[{fr,en}], sur(liste), exemple } */
  function champPuces(o) {
    const el = creer(`<div class="ct-champ ct-puces" role="group"><div class="ct-champ__tete"><span class="ct-champ__nom">${ech(o.libelle)}</span><span class="ct-champ__etat"></span></div>
      <div class="ct-puces__zone"><ul class="ct-puces__liste"></ul><input class="ct-puces__saisie" data-droit="modifier" type="text" autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list"></div>
      <ul class="ct-puces__choix" role="listbox" hidden></ul>${o.aide ? `<p class="ct-aide">${ech(o.aide)}</p>` : ''}</div>`);
    const liste = el.querySelector('.ct-puces__liste'), saisie = el.querySelector('input'), choix = el.querySelector('.ct-puces__choix');
    const idChoix = ID();
    choix.id = idChoix;
    saisie.setAttribute('aria-controls', idChoix);
    saisie.setAttribute('aria-label', o.libelle + ', ajouter');
    saisie.placeholder = o.exemple || 'Ajouter';
    el.setAttribute('aria-label', o.libelle);
    let valeur = (o.valeur || []).slice(), vus = [], curseur = -1, replie = false; /* replié après un ajout, pour ne pas couvrir le champ suivant */
    const cleDe = (x) => M.slug(x.fr || x.en);
    function dessiner() {
      liste.innerHTML = '';
      valeur.forEach((x, i) => {
        const memes = !x.en || x.en === x.fr;
        const li = creer(`<li class="ct-puce"><span>${ech(x.fr || x.en)}</span>${memes ? '' : `<span class="ct-puce__en" lang="en">${ech(x.en)}</span>`}<button type="button" data-droit="modifier" aria-label="Retirer ${ech(x.fr || x.en)}">${icones.croix}</button></li>`);
        li.querySelector('button').addEventListener('click', () => { valeur.splice(i, 1); changer(); saisie.focus(); });
        liste.appendChild(li);
      });
    }
    function changer() { dessiner(); proposer(); o.sur(valeur.slice()); }
    function ajouter(x) { if (!valeur.some((v) => cleDe(v) === cleDe(x))) valeur.push(x); saisie.value = ''; curseur = -1; replie = true; changer(); }
    function proposer() {
      const q = M.slug(saisie.value || ''), vide = !saisie.value.trim();
      const pris = valeur.map(cleDe);
      vus = o.choix.filter((c) => pris.indexOf(cleDe(c)) === -1 && (vide || M.slug(c.fr).indexOf(q) !== -1 || M.slug(c.en).indexOf(q) !== -1)).slice(0, 40);
      const exacte = !vide && (o.choix.concat(valeur)).some((c) => cleDe(c) === q);
      choix.innerHTML = vus.map((c, i) => `<li role="option" id="${idChoix}-${i}" data-i="${i}" aria-selected="${i === curseur}"><span>${ech(c.fr)}</span>${c.en && c.en !== c.fr ? `<span lang="en">${ech(c.en)}</span>` : ''}</li>`).join('') +
        (!vide && !exacte && o.libre !== false ? `<li role="option" id="${idChoix}-n" data-i="n" aria-selected="${curseur === vus.length}" class="ct-puces__nouveau">${icones.plus}<span>Ajouter « ${ech(saisie.value.trim())} »</span></li>` : '');
      const ouvert = !replie && document.activeElement === saisie && !!choix.children.length;
      choix.hidden = !ouvert;
      saisie.setAttribute('aria-expanded', ouvert);
      const a = choix.querySelector('[aria-selected="true"]');
      if (a) { saisie.setAttribute('aria-activedescendant', a.id); a.scrollIntoView({ block: 'nearest' }); } else saisie.removeAttribute('aria-activedescendant');
    }
    function valider(i) {
      if (i === 'n' || i >= vus.length) { const t = saisie.value.trim(); if (t) ajouter({ fr: typographie(t, 'fr'), en: '' }); } else if (vus[i]) ajouter(vus[i]);
    }
    const deplier = () => { replie = false; proposer(); };
    saisie.addEventListener('focus', deplier);
    saisie.addEventListener('click', deplier);
    saisie.addEventListener('input', () => { replie = false; curseur = saisie.value.trim() ? 0 : -1; proposer(); });
    saisie.addEventListener('blur', () => { setTimeout(() => { choix.hidden = true; saisie.setAttribute('aria-expanded', 'false'); }, 120); });
    saisie.addEventListener('keydown', (e) => {
      const n = choix.children.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (replie) { deplier(); return; } if (n) curseur = (curseur + (e.key === 'ArrowDown' ? 1 : n - 1) + (curseur < 0 && e.key === 'ArrowUp' ? 1 : 0)) % n; proposer(); }
      else if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); if (curseur >= 0) valider(curseur); else if (saisie.value.trim()) valider(vus.length === 1 ? 0 : 'n'); }
      else if (e.key === 'Backspace' && !saisie.value && valeur.length) { valeur.pop(); changer(); }
      else if (e.key === 'Escape' && !choix.hidden) { e.stopPropagation(); choix.hidden = true; }
    });
    el.querySelector('.ct-puces__zone').addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) { e.preventDefault(); saisie.focus(); deplier(); } });
    choix.addEventListener('mousedown', (e) => { e.preventDefault(); const li = e.target.closest('li'); if (li) valider(li.dataset.i === 'n' ? 'n' : +li.dataset.i); });
    dessiner();
    return { el: el, poser(v) { valeur = (v || []).slice(); dessiner(); } };
  }

  /* 5. Images */

  /* Adresse affichable dans le tableau de bord : { media }, { src } ou un chemin du site */
  function adresseImage(ref) {
    if (!ref) return Promise.resolve(null);
    if (typeof ref === 'string') return Promise.resolve(/^(https?:|blob:|data:)/.test(ref) ? ref : '../' + ref.replace(/^(\.\.\/)+/, ''));
    if (ref.media) return M.urlMedia(ref.media);
    return adresseImage(ref.src);
  }
  /* Même chose, dans une balise img déjà en place */
  function montrerImage(img, ref) {
    img.classList.add('est-en-attente');
    return adresseImage(ref).then((u) => { if (u) { img.src = u; img.classList.remove('est-en-attente', 'est-perdue'); } else { img.removeAttribute('src'); img.classList.add('est-perdue'); } return u; });
  }
  function vignetteSite(src) { const i = donnees.images.filter((x) => x.tailles.some((t) => t.src === src))[0]; return i ? i.vignette : src; }
  function imageSite(src) { return donnees.images.filter((x) => x.tailles.some((t) => t.src === String(src).replace(/^(\.\.\/)+/, '')))[0] || null; }

  /* Où une image sert : [{ page, titre, lieu, adresse, etage }] ; ref = { media } ou { src } */
  function usages(ref) {
    const trouve = {};
    const memes = ref.media ? (x) => x && x.media === ref.media : (x) => x && !x.media && x.src && imageSite(x.src) === imageSite(ref.src) && !!imageSite(ref.src);
    ['travail', 'enligne'].forEach((etage) => {
      const c = M.contenu(etage);
      const noter = (page, titre, lieu, adresse) => {
        const k = page + '/' + lieu;
        if (!trouve[k]) trouve[k] = { page: page, titre: titre, lieu: lieu, adresse: adresse, etages: [] };
        if (trouve[k].etages.indexOf(etage) === -1) trouve[k].etages.push(etage);
      };
      Object.keys(c.images || {}).forEach((page) => Object.keys(c.images[page]).forEach((cle) => {
        if (memes(c.images[page][cle])) noter(page, titrePage(page), libelleChamp(page, cle), '#/pages/' + page);
      }));
      (c.pages || []).forEach((p) => {
        if (memes(p.image)) noter(p.id, p.fr && p.fr.nom ? p.fr.nom : 'Page sans nom', 'Image d’ouverture', '#/pages/' + p.id);
      });
      if (!ref.media) donnees.pages.forEach((p) => (p.sections || []).forEach((s) => (s.champs || []).forEach((ch) => {
        if (ch.type === 'image' && !((c.images || {})[p.id] || {})[ch.cle] && memes({ src: ch.src })) noter(p.id, titrePage(p.id), titreSection(s), '#/pages/' + p.id);
      })));
    });
    return Object.keys(trouve).map((k) => trouve[k]);
  }
  function titrePage(id) {
    const p = donnees.parId[id];
    if (p) return brut((p.titre && p.titre.fr) || id);
    const c = (M.valeur('pages', 'travail') || []).filter((x) => x.id === id)[0];
    return c && c.fr && c.fr.nom ? brut(c.fr.nom) : 'Page';
  }
  const titreSection = (s) => brut((s.titre && (s.titre.fr || s.titre.en)) || 'Section');
  function libelleChamp(page, cle) {
    const c = champ(page, cle), p = donnees.parId[page];
    const s = c && p.sections.filter((x) => x.id === c.section)[0];
    return s ? titreSection(s) : 'Image';
  }

  /* Ajoute des fichiers à la médiathèque ; suivi(fait, total, nom) à chaque étape */
  const TYPES = /^image\/(png|jpe?g|webp|avif|gif|svg\+xml)$/;
  function importer(fichiers, suivi) {
    const bons = [], refuses = [];
    Array.prototype.forEach.call(fichiers, (f) => (TYPES.test(f.type) && f.size <= 40 * 1048576 ? bons : refuses).push(f));
    let suite = Promise.resolve(), fait = 0;
    const ajoutes = [];
    bons.forEach((f) => {
      suite = suite.then(() => { if (suivi) suivi(fait, bons.length, f.name); return M.ajouterMedia(f, { fr: '', en: '' }); })
        .then((m) => { ajoutes.push(Object.assign({ avant: f.size }, m)); }, () => { refuses.push(f); })
        .then(() => { fait++; if (suivi) suivi(fait, bons.length, f.name); });
    });
    return suite.then(() => {
      if (refuses.length) T.message(refuses.length === 1 ? 'Fichier non repris : ' + refuses[0].name + ', les formats acceptés sont PNG, JPEG, WebP, AVIF, GIF et SVG' : refuses.length + ' fichiers non repris, les formats acceptés sont PNG, JPEG, WebP, AVIF, GIF et SVG', { ton: 'alerte' });
      return ajoutes;
    });
  }
  /* Zone de dépôt : pose la classe est-survolee, appelle sur(fichiers) */
  function depot(zone, sur) {
    let n = 0;
    const fichiers = (e) => e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1;
    zone.addEventListener('dragenter', (e) => { if (!fichiers(e)) return; e.preventDefault(); n++; zone.classList.add('est-survolee'); });
    zone.addEventListener('dragover', (e) => { if (!fichiers(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    zone.addEventListener('dragleave', (e) => { if (!fichiers(e)) return; n = Math.max(0, n - 1); if (!n) zone.classList.remove('est-survolee'); });
    zone.addEventListener('drop', (e) => { if (!fichiers(e)) return; e.preventDefault(); n = 0; zone.classList.remove('est-survolee'); if (e.dataTransfer.files.length) sur(e.dataTransfer.files); });
  }

  /* 6. Liste à réordonner : glisser la poignée, ou flèches haut et bas sur la poignée
     o : { items: 'sélecteur', poignee: 'sélecteur', sur(de, vers), nom(li) } */
  function reordonner(liste, o) {
    const items = () => Array.prototype.slice.call(liste.querySelectorAll(o.items));
    const annonce = creer('<p class="ct-cache" aria-live="polite"></p>');
    liste.parentNode.insertBefore(annonce, liste.nextSibling);
    function deplacer(li, vers) {
      const l = items(), de = l.indexOf(li);
      if (vers < 0 || vers >= l.length || vers === de) return;
      const avant = l.map((x) => x.getBoundingClientRect().top);
      if (vers > de) l[vers].after(li); else l[vers].before(li);
      glisser(l, avant);
      const p = li.querySelector(o.poignee);
      if (p) p.focus();
      annonce.textContent = (o.nom ? o.nom(li) : 'Élément') + ', position ' + (vers + 1) + ' sur ' + l.length;
      o.sur(de, vers);
    }
    function glisser(l, avant) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      l.forEach((x, i) => { const d = avant[i] - x.getBoundingClientRect().top; if (d) x.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' }); });
    }
    /* la ligne lâchée rejoint sa place sur un ressort, avec l'élan de la main ; si la liste est redessinée entre temps, le mouvement continue sur la nouvelle ligne */
    function lancer(li, rang, ecart, vitesse) {
      if (window.Ambiance.calme() || (!ecart && !vitesse)) return;
      let x = ecart, v = Math.max(-2600, Math.min(2600, vitesse)), avant = performance.now(), el = li;
      const pas = (t) => {
        if (!el.isConnected) { el = items()[rang]; if (!el) return; }
        for (let r = Math.min(.05, (t - avant) / 1000); r > 0; r -= .008) { const d = Math.min(.008, r); v += (-x * 420 - v * 27) * d; x += v * d; }
        avant = t;
        if (Math.abs(x) < .4 && Math.abs(v) < 12) { el.style.transform = ''; el.classList.remove('se-pose'); return; }
        el.classList.add('se-pose'); el.style.transform = `translateY(${x.toFixed(2)}px)`;
        requestAnimationFrame(pas);
      };
      el.classList.add('se-pose'); el.style.transform = `translateY(${x}px)`; requestAnimationFrame(pas);
    }
    liste.addEventListener('keydown', (e) => {
      const p = e.target.closest && e.target.closest(o.poignee);
      if (!p || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      const li = p.closest(o.items);
      deplacer(li, items().indexOf(li) + (e.key === 'ArrowUp' ? -1 : 1));
    });
    liste.addEventListener('pointerdown', (e) => {
      const p = e.target.closest(o.poignee);
      if (!p || e.button) return;
      e.preventDefault();
      p.focus();
      const li = p.closest(o.items), l = items(), de = l.indexOf(li), y0 = e.clientY;
      const rects = l.map((x) => x.getBoundingClientRect()), h = rects[de].height;
      let vers = de, dernier = e.clientY, quand = e.timeStamp, vitesse = 0;
      li.classList.add('est-portee');
      liste.classList.add('est-en-ordre');
      try { p.setPointerCapture(e.pointerId); } catch (err) { /* pointeur déjà relâché */ }
      const bouger = (ev) => {
        const dt = ev.timeStamp - quand; if (dt > 0) { vitesse = vitesse * .6 + (ev.clientY - dernier) / dt * 1000 * .4; quand = ev.timeStamp; dernier = ev.clientY; }
        const dy = ev.clientY - y0, centre = rects[de].top + h / 2 + dy;
        li.style.transform = `translateY(${dy}px)`;
        vers = de;
        rects.forEach((r, i) => { if (i < de && centre < r.top + r.height / 2) vers = Math.min(vers, i); if (i > de && centre > r.top + r.height / 2) vers = Math.max(vers, i); });
        l.forEach((x, i) => { if (i !== de) x.style.transform = i > de && i <= vers ? `translateY(${-h}px)` : i < de && i >= vers ? `translateY(${h}px)` : ''; });
      };
      const fin = (ev) => {
        if (ev && ev.timeStamp - quand > 90) vitesse = 0;
        p.removeEventListener('pointermove', bouger); p.removeEventListener('pointerup', fin); p.removeEventListener('pointercancel', fin);
        liste.classList.remove('est-en-ordre');
        li.classList.remove('est-portee');
        const avant = l.map((x) => x.getBoundingClientRect().top);
        l.forEach((x) => { x.style.transform = ''; });
        if (vers !== de) {
          if (vers > de) l[vers].after(li); else l[vers].before(li);
          annonce.textContent = (o.nom ? o.nom(li) : 'Élément') + ', position ' + (vers + 1) + ' sur ' + l.length;
          o.sur(de, vers);
        }
        const autres = l.filter((x) => x !== li);
        if (li.isConnected) lancer(li, vers, avant[de] - li.getBoundingClientRect().top, vitesse); else { const neuf = items()[vers]; if (neuf) lancer(neuf, vers, avant[de] - neuf.getBoundingClientRect().top, vitesse); }
        glisser(autres.filter((x) => x.isConnected), avant.filter((x, i) => l[i] !== li && l[i].isConnected));
      };
      p.addEventListener('pointermove', bouger); p.addEventListener('pointerup', fin); p.addEventListener('pointercancel', fin);
    });
  }

  /* Pictogrammes de la coquille, sous les noms employés ici */
  const NOMS_ICONES = {
    retour: 'recharger', annuler: 'annuler', retablir: 'retablir', viser: 'accueil', croix: 'fermer', plus: 'plus', poignee: 'glisser',
    ordinateur: 'ordinateur', tablette: 'tablette', telephone: 'mobile', soleil: 'soleil', lune: 'lune', chercher: 'recherche', fleche: 'fleche-droite', gauche: 'fleche-gauche',
    chevron: 'chevron-bas', dehors: 'externe', image: 'image', deposer: 'televerser', corbeille: 'corbeille', copier: 'copie', crayon: 'crayon', points: 'points',
    horloge: 'horloge', coche: 'coche', lien: 'lien', volet: 'deplier', molecule: 'molecule', oeil: 'oeil', globe: 'globe', alerte: 'alerte', info: 'info'
  };
  const icones = {};
  Object.keys(NOMS_ICONES).forEach((k) => Object.defineProperty(icones, k, { get: () => String(T.icone(NOMS_ICONES[k])) }));

  window.Contenus = {
    pret: pret, donnees: donnees, creer: creer, copie: copie, plat: plat, egal: egal, icones: icones, LANGUES: LANGUES,
    poser: poser, lire: lire, ailleurs: ailleurs, Historique: Historique, raccourcis: raccourcis, dater: dater, dateModif: dateModif,
    champ: champ, lireTexte: lireTexte, normal: normal, brut: brut, typographie: typographie,
    traductions: traductions, aRevoir: aRevoir, lireSeo: lireSeo, origineSeo: origineSeo,
    pageChangee: pageChangee, pagePersonnalisee: pagePersonnalisee, titrePage: titrePage, titreSection: titreSection, libelleChamp: libelleChamp,
    saisieRiche: saisieRiche, saisieSimple: saisieSimple, champBilingue: champBilingue, champPuces: champPuces,
    adresseImage: adresseImage, montrerImage: montrerImage, vignetteSite: vignetteSite, imageSite: imageSite, usages: usages, importer: importer, depot: depot,
    reordonner: reordonner
  };
})();
