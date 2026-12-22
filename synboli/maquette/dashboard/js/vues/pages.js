/* Synboli, tableau de bord : pages du site
   #/pages              liste par groupe, état, langues, dernière modification, visites
   #/pages/nouvelle     assistant de création d'une page Application (applications.js)
   #/pages/<page>/<cle> éditeur visuel : la vraie page dans un cadre, le volet des textes, le référencement */
(function () {
  'use strict';
  const T = window.Tableau, M = window.Magasin, C = window.Contenus, A = C.applications;
  const ech = M.echapper, I = C.icones, L = C.LANGUES;
  const GROUPES = [['Principales', ['Accueil', 'Technologie']], ['Offres', ['Offres']], ['Applications', ['Applications']], ['Entreprise', ['Entreprise']], ['Pages légales', ['Pages légales']]];
  const TYPES = { titre: 'Titre', texte: 'Texte', bouton: 'Bouton', image: 'Image' };
  const histoires = {}; /* annuler et rétablir : une suite par page, gardée tant que le tableau de bord reste ouvert */
  let courant = null;

  T.vue('pages', {
    titre: 'Pages',
    get pleine() { return T.route().params.length > 0; },
    monter(el, params) {
      return C.pret.then(() => {
        if (!el.isConnected) return;
        if (!params.length) { A.balayer(); liste(el); return; }
        courant = params[0] === 'nouvelle' ? (T.peut('modifier') ? A.assistant(el) : interdit(el)) : editeur(el, params[0], params[1] || null);
      });
    },
    langue(l) { if (courant && courant.langue) courant.langue(l); },
    quitter() { const c = courant; courant = null; if (c && c.quitter) c.quitter(); }
  });
  function interdit(el) { el.appendChild(T.vide({ icone: 'cadenas', titre: 'Création réservée', texte: 'Votre rôle permet de consulter les pages, pas d’en créer', action: C.creer('<a class="bt" href="#/pages">Revenir aux pages</a>') })); return null; }

  /* ---------------------------------------------------------------- Liste */

  function etatSite(p) {
    const masquees = M.valeur('reglages.masquees', 'travail') || [];
    if (masquees.indexOf(p.id) !== -1) return ['Masquée', 'neutre', 'masquee'];
    if (C.pageChangee(p.id)) return ['À mettre en ligne', 'cuivre', 'modifiee'];
    return ['En ligne', 'vert', 'ligne'];
  }
  function etatCreee(p) {
    const l = A.enLigne(p.id);
    if (p.statut !== 'publie') return l && l.statut === 'publie' ? ['À retirer du site', 'cuivre', 'modifiee'] : ['Brouillon', 'attente', 'brouillon'];
    if (!l || !C.egal(l, p) || C.pageChangee(p.id)) return ['À mettre en ligne', 'cuivre', 'modifiee'];
    return ['En ligne', 'vert', 'ligne'];
  }
  function langueCreee(p) {
    /* langues incomplètes : ce que l'une dit et que l'autre ne dit pas encore */
    const r = [];
    const voir = (cle, fr, en) => { const e = C.traductions.etat(p.id, cle, { fr: fr || '', en: en || '' }, null); if (e) r.push({ cle: cle, langue: e.langue }); };
    ['nom', 'accroche', 'titre', 'chapo'].forEach((k) => voir(k, p.fr[k], p.en[k]));
    (p.fr.usages || []).forEach((u, i) => { const v = (p.en.usages || [])[i] || {}; voir('usages.' + i + '.titre', u.titre, v.titre); voir('usages.' + i + '.texte', u.texte, v.texte); });
    return r;
  }

  function liste(el) {
    let filtre = 'toutes', texte = '';
    const nouvelle = C.creer(`<a class="bt bt--plein" href="#/pages/nouvelle" data-droit="modifier" data-guide="pages-nouvelle">${I.plus}Nouvelle page Application</a>`);
    el.appendChild(T.entete({ surtitre: 'Contenu', titre: 'Pages', texte: 'Ouvrez une page pour modifier ses textes et ses images directement dessus, en français et en anglais', actions: [nouvelle] }));
    const barre = C.creer(`<div class="outils"><label class="recherche">${I.chercher}<input class="saisie" type="search" placeholder="Rechercher une page" aria-label="Rechercher une page"></label><div class="segments pl-filtres" role="group" aria-label="Filtrer les pages"></div></div>`);
    const corps = C.creer('<div class="pl" data-guide="pages-liste"></div>');
    el.appendChild(barre);
    el.appendChild(corps);
    barre.querySelector('input').addEventListener('input', (e) => { texte = C.plat(e.target.value); dessiner(); });

    function donnees() {
      const visites = {};
      T.visites({ jours: 30 }).forEach((v) => { if (!v.evenement || v.evenement === 'vue') visites[v.page] = (visites[v.page] || 0) + 1; });
      const site = C.donnees.pages.map((p) => ({ id: p.id, nom: C.brut(p.titre.fr), en: C.brut(p.titre.en), adresse: p.chemin, groupe: p.groupe, etat: etatSite(p), revoir: C.aRevoir(p.id), modif: C.dateModif(p.id), visites: visites[p.id] || 0, page: p }));
      const creees = A.triees().map((p) => ({ id: p.id, nom: A.nom(p), en: C.brut(p.en.nom), adresse: 'application.html?p=' + p.slug, groupe: 'Applications', etat: etatCreee(p), revoir: langueCreee(p), modif: C.dateModif(p.id) || p.date, visites: visites[p.id] || visites[p.slug] || 0, page: p, creee: true }));
      return site.concat(creees);
    }
    const FILTRES = [['toutes', 'Toutes', () => true], ['modifiee', 'À mettre en ligne', (x) => x.etat[2] === 'modifiee'], ['revoir', 'À traduire', (x) => x.revoir.length > 0], ['brouillon', 'Brouillons', (x) => x.etat[2] === 'brouillon']];

    function dessiner() {
      const tout = donnees(), max = tout.reduce((n, x) => Math.max(n, x.visites), 1);
      const f = barre.querySelector('.pl-filtres');
      f.innerHTML = '';
      FILTRES.forEach((x) => {
        const n = tout.filter(x[2]).length;
        if (x[0] !== 'toutes' && !n && filtre !== x[0]) return;
        const b = C.creer(`<button type="button" aria-pressed="${filtre === x[0]}">${x[1]} <span class="compte">${n}</span></button>`);
        b.addEventListener('click', () => { filtre = x[0]; dessiner(); });
        f.appendChild(b);
      });
      const garde = FILTRES.filter((x) => x[0] === filtre)[0][2];
      const vus = tout.filter((x) => garde(x) && (!texte || C.plat([x.nom, x.en, x.adresse, x.groupe].join(' ')).indexOf(texte) !== -1));
      corps.innerHTML = '';
      if (!vus.length) { corps.appendChild(T.vide({ icone: 'pages', titre: texte ? 'Aucune page à ce nom' : 'Aucune page dans ce filtre', texte: texte ? 'Pour chercher dans les textes des pages, utilisez la recherche générale, touches Ctrl et K' : 'Toutes vos pages sont à jour' })); return; }
      GROUPES.forEach((g) => {
        const l = vus.filter((x) => g[1].indexOf(x.groupe) !== -1);
        const ajout = g[0] === 'Applications' && filtre === 'toutes' && !texte;
        if (!l.length && !ajout) return;
        const s = C.creer(`<section class="pl-groupe"><header class="pl-groupe__tete"><h2 class="mono">${g[0]} <span class="compte">${l.length}</span></h2><span class="mono pl-col pl-col--langues">Langues</span><span class="mono pl-col pl-col--modif">Modifiée</span><span class="mono pl-col pl-col--visites" data-bulle="Pages vues sur 30 jours">Vues, 30 jours</span><span class="pl-col pl-col--plus"></span></header><ul class="pl-liste"></ul></section>`);
        const ul = s.querySelector('ul');
        l.filter((x) => !x.creee).forEach((x) => ul.appendChild(ligne(x, max)));
        const creees = l.filter((x) => x.creee);
        if (creees.length) {
          const mienne = C.creer('<ul class="pl-liste pl-liste--creees"></ul>');
          creees.forEach((x) => mienne.appendChild(ligne(x, max, creees.length > 1 && filtre === 'toutes' && !texte)));
          s.appendChild(mienne);
          if (creees.length > 1 && filtre === 'toutes' && !texte) C.reordonner(mienne, { items: '.pl-ligne', poignee: '.pl-poignee', nom: (li) => li.querySelector('.pl-nom__texte').textContent, sur: () => A.ordonner(Array.prototype.map.call(mienne.children, (x) => x.dataset.id)) });
        }
        if (ajout && T.peut('modifier')) s.appendChild(C.creer(`<a class="pl-ajout" href="#/pages/nouvelle">${I.plus}<span>Créer une page Application</span><span class="pl-ajout__detail">À partir du modèle, dans les deux langues</span></a>`));
        corps.appendChild(s);
      });
    }

    function ligne(x, max, triable) {
      const langues = L.map((l) => { const n = x.revoir.filter((r) => r.langue === l).length; return `<span class="pl-langue ${n ? 'est-a-revoir' : ''}" data-bulle="${l === 'fr' ? 'Français' : 'Anglais'}${n ? ', ' + n + (n > 1 ? ' textes à revoir' : ' texte à revoir') : ' complet'}">${l.toUpperCase()}${n ? `<i>${n}</i>` : ''}</span>`; }).join('');
      const li = C.creer(`<li class="pl-ligne" data-id="${ech(x.id)}">
        ${triable ? `<button type="button" class="pl-poignee" data-droit="modifier" aria-label="Déplacer ${ech(x.nom)}, flèches haut et bas">${I.poignee}</button>` : ''}
        <a class="pl-nom" href="#/pages/${encodeURIComponent(x.id)}"><span class="pl-nom__texte">${ech(x.nom)}</span><span class="pl-nom__adresse coupe" data-brut>${ech(x.adresse)}</span></a>
        <span class="pl-etat">${String(T.badge(x.etat[0], x.etat[1]))}</span>
        <span class="pl-col pl-col--langues">${langues}</span>
        <span class="pl-col pl-col--modif">${x.modif ? T.date(x.modif, 'relatif') : '<span class="pale">Texte d’origine</span>'}</span>
        <span class="pl-col pl-col--visites"><span>${T.nombre(x.visites)}</span><i style="--p:${(x.visites / max).toFixed(3)}"></i></span>
        <button type="button" class="bt bt--icone bt--nu pl-plus" aria-label="Autres actions sur ${ech(x.nom)}">${I.points}</button></li>`);
      const plus = li.querySelector('.pl-plus');
      plus.addEventListener('click', () => T.menu(plus, x.creee ? menuCreee(x.page, dessiner) : menuSite(x)));
      return li;
    }
    function menuSite(x) {
      return [
        { texte: 'Modifier', icone: 'crayon', faire: () => T.aller('#/pages/' + x.id) },
        { texte: 'Voir en ligne', icone: 'externe', faire: () => window.open(C.adressePage(x.page, T.langue), '_blank') },
        x.groupe === 'Applications' ? { texte: 'Créer une page à partir de celle ci', icone: 'copie', droit: 'modifier', faire: () => A.depuisSite(x.id).then((p) => copier(p)) } : null,
        C.pagePersonnalisee(x.id) ? '-' : null,
        C.pagePersonnalisee(x.id) ? { texte: 'Revenir aux textes d’origine', icone: 'recharger', danger: true, droit: 'modifier', faire: () => origine(x.id, x.nom, dessiner) } : null
      ];
    }
    function copier(p) {
      L.forEach((l) => { p[l].nom = p[l].nom + (l === 'fr' ? ' copie' : ' copy'); });
      p.slug = A.adresseLibre(p.en.nom || p.fr.nom);
      p.date = new Date().toISOString();
      A.ajouter(p, 'Page créée : ' + A.nom(p));
      T.aller('#/pages/' + p.id);
      T.message('Copie créée en brouillon, changez son nom pour commencer');
    }
    let attente = 0;
    T.ecouter((m) => { if (m.sujet === 'visites' || m.sujet === 'journal') return; clearTimeout(attente); attente = setTimeout(() => { if (el.isConnected && !corps.querySelector('.est-portee')) dessiner(); }, 260); });
    dessiner();
  }

  function menuCreee(p, apres) {
    return [
      { texte: 'Modifier', icone: 'crayon', faire: () => T.aller('#/pages/' + p.id) },
      { texte: A.enLigne(p.id) && A.enLigne(p.id).statut === 'publie' ? 'Voir en ligne' : 'Voir l’aperçu', icone: 'externe', faire: () => window.open(C.adressePage(p, T.langue, A.enLigne(p.id) && A.enLigne(p.id).statut === 'publie' ? null : 'apercu'), '_blank') },
      { texte: p.statut === 'publie' ? 'Repasser en brouillon' : 'Publier', icone: p.statut === 'publie' ? 'oeil-barre' : 'globe', droit: 'modifier', faire: () => { const v = p.statut === 'publie' ? 'brouillon' : 'publie'; A.changerStatut(p.id, v); apres(); T.message(v === 'publie' ? 'Page publiée, elle apparaîtra à la prochaine mise en ligne' : 'Page en brouillon, elle quittera le site à la prochaine mise en ligne', { annuler: () => { A.changerStatut(p.id, p.statut); apres(); } }); } },
      { texte: 'Dupliquer', icone: 'copie', droit: 'modifier', faire: () => A.dupliquer(p.id).then((n) => { apres(); T.message('Copie créée en brouillon', { action: { texte: 'Ouvrir', faire: () => T.aller('#/pages/' + n.id) } }); }) },
      '-',
      { texte: 'Supprimer', icone: 'corbeille', danger: true, droit: 'supprimer', faire: () => A.supprimer(p.id, apres) }
    ];
  }

  function origine(id, nom, apres) {
    return T.confirmer({ titre: 'Revenir aux textes d’origine ?', texte: 'Les textes, les images et le référencement de la page « ' + nom + ' » reprendront leur état de départ dans vos modifications', action: 'Revenir à l’origine', danger: true }).then((oui) => {
      if (!oui) return false;
      const avant = ['textes', 'images', 'seo'].map((k) => M.valeur([k, id], 'travail'));
      ['textes', 'images', 'seo'].forEach((k) => C.poser([k, id], null));
      M.noter('Retour aux textes d’origine : ' + nom);
      if (histoires[id]) histoires[id].vider();
      apres();
      T.message('Textes d’origine repris', { annuler: () => { ['textes', 'images', 'seo'].forEach((k, i) => { if (avant[i]) C.poser([k, id], avant[i]); }); apres(); } });
      return true;
    });
  }

  /* ---------------------------------------------------------------- Éditeur */

  function editeur(el, id, cleDepart) {
    const site = C.donnees.parId[id] || null;
    const creee = () => (site ? null : A.trouver(id));
    if (!site && !creee()) {
      el.appendChild(T.vide({ icone: 'pages', titre: 'Cette page n’existe pas', texte: 'Elle a peut être été supprimée', action: C.creer('<a class="bt bt--plein" href="#/pages">Voir toutes les pages</a>') }));
      return null;
    }
    const fiche = () => site || creee();
    const nom = () => (site ? C.brut(site.titre.fr) : A.nom(creee()));
    const h = histoires[id] = histoires[id] || C.Historique();
    let choisie = null, onglet = 'contenu', recherche = '', filtre = 'tout', fenetreImage = false;
    const champs = {}; /* cle -> { el, maj } des champs déjà dessinés */

    const vue = C.creer(`<div class="pe">
      <div class="pe-barre">
        <a class="bt bt--icone bt--nu" href="#/pages" aria-label="Revenir à la liste des pages" data-bulle="Toutes les pages">${I.gauche}</a>
        <button type="button" class="pe-nom"><span class="pe-nom__texte coupe"></span>${I.chevron}</button>
        <span class="pe-etat"></span>
        <div class="pe-milieu"></div>
        <div class="pe-fin">
          <button type="button" class="bt bt--icone bt--nu" data-role="annuler" data-bulle="Annuler, Ctrl Z" aria-label="Annuler">${I.annuler}</button>
          <button type="button" class="bt bt--icone bt--nu" data-role="retablir" data-bulle="Rétablir, Ctrl Maj Z" aria-label="Rétablir">${I.retablir}</button>
          <button type="button" class="bt bt--icone bt--nu" data-role="plus" aria-label="Autres actions sur la page">${I.points}</button>
          <button type="button" class="bt bt--icone bt--nu" data-role="volet" aria-pressed="true" aria-label="Volet des textes" data-bulle="Afficher ou masquer le volet">${I.volet}</button>
        </div>
      </div>
      <div class="pe-corps">
        <div class="pe-scene" data-guide="pages-editeur"></div>
        <aside class="pe-volet" aria-label="Contenu de la page" data-guide="pages-champs">
          <div class="onglets pe-onglets" role="tablist"></div>
          <div class="pe-page" role="tabpanel" tabindex="-1"></div>
        </aside>
      </div>
      <div class="pe-bascule segments" role="group" aria-label="Affichage"><button type="button" data-cote="scene" aria-pressed="true">Page</button><button type="button" data-cote="volet" aria-pressed="false">Textes</button></div>
    </div>`);
    el.appendChild(vue);
    const q = (s) => vue.querySelector(s);
    const volet = q('.pe-page'), onglets = q('.pe-onglets');

    const cadre = new C.Cadre({ appareil: C.appareilDepart(), titre: 'Page « ' + nom() + ' » en cours de modification', sur: recevoir, raccourcis: { annuler: () => defaire('annuler'), retablir: () => defaire('retablir') } });
    q('.pe-milieu').appendChild(C.commandesCadre(cadre));
    q('.pe-scene').appendChild(cadre.el);
    const ouvrir = () => cadre.charger(C.adressePage(fiche(), T.langue, 'edition'));

    /* écritures : d'abord le magasin, puis la page ou le volet, selon l'endroit d'où vient le geste */
    let minuteurCadre = 0;
    const appliquer = () => { clearTimeout(minuteurCadre); minuteurCadre = setTimeout(() => cadre.appliquer(), 70); };
    const chemin = (cle, l) => (site ? ['textes', id, cle, l] : ['pages', { id: id }, l].concat(cle.split('.')));
    const paire = (cle) => (site ? { fr: C.lireTexte(id, cle, 'fr'), en: C.lireTexte(id, cle, 'en') } : { fr: C.lire(chemin(cle, 'fr')) || '', en: C.lire(chemin(cle, 'en')) || '' });
    const depart = (cle) => (site ? C.champ(id, cle) : null);

    /* sans le droit de modifier : la frappe est arrêtée dans la page, avant tout changement */
    let refuse = 0;
    function refuser(e) {
      e.preventDefault();
      if (Date.now() - refuse > 5000) { refuse = Date.now(); T.message('Votre rôle permet de lire cette page, pas de la modifier', { ton: 'alerte' }); }
    }
    function ecrireTexte(cle, l, html, depuisCadre) {
      if (!T.peut('modifier')) return;
      const o = depart(cle), v = C.normal(html);
      if (v === C.normal(paire(cle)[l])) return;
      C.traductions.avant(id, cle, l, paire(cle), o);
      h.ecrire(chemin(cle, l), site && o && C.normal(o[l]) === v ? null : v, { fusion: cle + '/' + l, repere: { cle: cle, langue: l } });
      C.dater(id);
      if (depuisCadre) { if (champs[cle]) champs[cle].poser(l, v); else if (form) form.poser(cle, l, v); } else appliquer();
      suivre(cle);
    }
    const imageDe = (cle) => {
      if (!site) return creee().image || {};
      const v = M.valeur(['images', id, cle], 'travail');
      if (v) return v;
      const c = C.champ(id, cle);
      return { src: c.src, alt: { fr: c.fr || '', en: c.en || '' }, origine: true };
    };
    function ecrireImage(cle, v, fusion) {
      if (site && v) {
        const c = C.champ(id, cle);
        if (!v.media && v.src === c.src && (v.alt.fr || '') === (c.fr || '') && (v.alt.en || '') === (c.en || '')) v = null;
      }
      h.ecrire(site ? ['images', id, cle] : ['pages', { id: id }, 'image'], v, { fusion: fusion || null, repere: { cle: cle, image: true } });
      C.dater(id);
      appliquer();
      suivre(cle);
    }
    function changerImage(cle) {
      if (fenetreImage || !T.peut('modifier')) return;
      fenetreImage = true;
      C.choisirImage({ titre: 'Remplacer l’image', courant: imageDe(cle) }).then((v) => {
        fenetreImage = false;
        if (!v) return;
        ecrireImage(cle, v);
        if (champs[cle]) champs[cle].maj(); else if (form && form.champs.image) form.champs.image.maj();
        T.message('Image remplacée', { annuler: () => defaire('annuler') });
      });
    }
    function defaire(sens) {
      cadre.nettoyerSelection();
      if (document.activeElement && vue.contains(document.activeElement) && document.activeElement.classList.contains('ct-saisie')) document.activeElement.blur();
      const g = h[sens]();
      if (!g) return;
      cadre.appliquer();
      if (g.repere && g.repere.seo) { if (onglet !== 'seo') montrerOnglet('seo'); else dessinerSeo(); }
      else if (!site && form) { if (onglet !== 'contenu') montrerOnglet('contenu'); else form.maj(); }
      else if (g.repere) { rafraichir(g.repere.cle); choisir(g.repere.cle, 'historique'); }
      suivre(g.repere && g.repere.cle);
    }

    function recevoir(m) {
      if (m.type === 'synboli:pret') {
        if (!T.peut('modifier')) cadre.iframe.contentDocument.addEventListener('beforeinput', refuser, true);
        if (cleDepart) { const c = cleDepart; cleDepart = null; choisir(c, 'adresse'); }
        else if (choisie) cadre.envoyer({ type: 'synboli:aller', cle: choisie });
      } else if (m.type === 'synboli:texte' && m.cle) ecrireTexte(m.cle, langueCadre, m.html, true);
      else if (m.type === 'synboli:choix') {
        if (!m.cle) { h.clore(); return; }
        choisir(m.cle, 'cadre');
        if (m.nature === 'image') changerImage(m.cle);
      } else if (m.type === 'synboli:image' && m.cle) changerImage(m.cle);
      else if (m.type === 'synboli:liste') T.message(m.liste === 'postes' ? 'Les postes se modifient dans leur propre vue' : 'Les actualités se modifient dans leur propre vue', { ton: 'info', action: { texte: 'Ouvrir', faire: () => T.aller('#/' + m.liste + (m.id ? '/' + m.id : '')) } });
      else if (m.type === 'synboli:navigation') suivreLien(m);
    }
    function suivreLien(m) {
      let p = m.page;
      if (!C.donnees.parId[p]) { const a = A.toutes().filter((x) => x.id === p || x.slug === p)[0]; p = a ? a.id : null; }
      if (!p) return;
      if (m.langue && m.langue !== T.langue) T.changerLangue(m.langue);
      if (p !== id) T.aller('#/pages/' + p);
    }
    let langueCadre = T.langue === 'en' ? 'en' : 'fr';

    /* sélection commune à la page et au volet */
    function choisir(cle, source) {
      choisie = cle;
      const estImage = site ? (C.champ(id, cle) || {}).type === 'image' : cle === 'image';
      if (source !== 'cadre') cadre.envoyer({ type: 'synboli:aller', cle: cle });
      if (source === 'volet') { marquerChoisie(cle); return; }
      if (onglet !== 'contenu') montrerOnglet('contenu');
      let cible = null;
      if (site) {
        const c = C.champ(id, cle);
        if (!c) return;
        if (recherche || filtre !== 'tout') { recherche = ''; filtre = 'tout'; dessinerContenu(); }
        ouvrirSection(c.section);
        cible = champs[cle] && champs[cle].el;
      } else if (form) cible = form.montrer(cle);
      marquerChoisie(cle, cible);
      if (cible) defiler(cible);
      if (estImage && source === 'adresse' && innerWidth < 960) montrerCote('volet');
    }
    function marquerChoisie(cle, cible) {
      volet.querySelectorAll('.est-choisi').forEach((x) => x.classList.remove('est-choisi'));
      const c = cible || (champs[cle] && champs[cle].el) || volet.querySelector(`[data-cle="${CSS.escape(cle)}"]`);
      if (c) c.classList.add('est-choisi');
    }
    function defiler(cible) {
      const r = cible.getBoundingClientRect(), v = volet.getBoundingClientRect();
      /* la recherche et le titre de section restent collés en haut du volet */
      const tete = volet.querySelector('.pe-chercher'), haut = (tete ? tete.offsetHeight + 50 : 0) + 14;
      if (r.top < v.top + haut || r.bottom > v.bottom - 20) volet.scrollTo({ top: volet.scrollTop + r.top - v.top - Math.max(haut, (v.height - r.height) / 3), behavior: T.calme ? 'auto' : 'smooth' });
    }

    /* onglets du volet */
    function dessinerOnglets() {
      onglets.innerHTML = '';
      [['contenu', 'Contenu'], ['seo', 'Référencement']].concat(site ? [] : [['publication', 'Publication']]).forEach((o) => {
        const b = C.creer(`<button type="button" role="tab" aria-selected="${o[0] === onglet}" tabindex="${o[0] === onglet ? 0 : -1}" data-onglet="${o[0]}">${o[1]}</button>`);
        b.addEventListener('click', () => montrerOnglet(o[0]));
        b.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const l = onglets.querySelectorAll('button'), i = Array.prototype.indexOf.call(l, b) + (e.key === 'ArrowRight' ? 1 : l.length - 1); const n = l[i % l.length].dataset.onglet; montrerOnglet(n); onglets.querySelector(`[data-onglet=${n}]`).focus(); });
        onglets.appendChild(b);
      });
    }
    let form = null, blocPub = null;
    function montrerOnglet(n) {
      onglet = n;
      dessinerOnglets();
      volet.scrollTop = 0;
      form = null; blocPub = null;
      if (n === 'seo') dessinerSeo();
      else if (n === 'publication') dessinerPublication();
      else if (site) dessinerContenu();
      else dessinerFormulaire();
    }

    /* Contenu d'une page du site : sections repliables, champs dessinés à l'ouverture */
    const sections = {};
    const estModifie = (c) => (c.type === 'image' ? !!M.valeur(['images', id, c.cle], 'travail') : !!M.valeur(['textes', id, c.cle], 'travail'));
    const aRevoir = (c) => c.type !== 'image' && !!C.traductions.etat(id, c.cle, paire(c.cle), c);
    function dessinerContenu() {
      volet.innerHTML = '';
      Object.keys(champs).forEach((k) => delete champs[k]);
      const tete = C.creer(`<div class="pe-chercher"><label class="recherche">${I.chercher}<input class="saisie" type="search" placeholder="Rechercher dans la page" aria-label="Rechercher dans la page"></label><div class="pe-filtres" role="group" aria-label="Filtrer les textes"></div></div>`);
      /* les titres de section se collent sous la recherche, dont la hauteur change avec les filtres */
      new ResizeObserver(() => { if (tete.isConnected) tete.parentNode.style.setProperty('--haut-chercher', tete.offsetHeight + 'px'); }).observe(tete);
      const zone = C.creer('<div class="pe-sections"></div>');
      volet.appendChild(tete);
      volet.appendChild(zone);
      const s = tete.querySelector('input');
      s.value = recherche;
      s.addEventListener('input', () => { recherche = s.value; remplir(); });
      remplir();
      function remplir() {
        zone.innerHTML = '';
        Object.keys(champs).forEach((k) => delete champs[k]);
        const t = C.plat(recherche), actif = t || filtre !== 'tout';
        let n = 0;
        site.sections.forEach((sec) => {
          const l = sec.champs.filter((c) => {
            if (filtre === 'modifies' && !estModifie(c)) return false;
            if (filtre === 'revoir' && !aRevoir(c)) return false;
            if (!t) return true;
            const p = c.type === 'image' ? imageDe(c.cle).alt || {} : paire(c.cle);
            return C.plat((p.fr || '') + ' ' + (p.en || '')).indexOf(t) !== -1;
          });
          if (!l.length) return;
          n += l.length;
          zone.appendChild(section(sec, l, actif && n <= 60));
        });
        if (!n) zone.appendChild(T.vide({ icone: t ? 'recherche' : 'texte', titre: t ? 'Aucun texte ne correspond' : filtre === 'revoir' ? 'Toutes les traductions sont à jour' : 'Aucun texte modifié sur cette page', texte: t ? 'La recherche porte sur le français et l’anglais' : '' }));
        else if (!actif && !Object.keys(sections).some((k) => sections[k].ouverte)) {
          /* de retour sur toute la page : la section du champ en cours, sinon la première */
          const c = choisie && C.champ(id, choisie);
          ouvrirSection(c && sections[c.section] ? c.section : site.sections[0].id, true);
          if (c && champs[choisie]) { marquerChoisie(choisie); requestAnimationFrame(() => { if (champs[choisie]) defiler(champs[choisie].el); }); }
        }
        filtres();
      }
      tete.remplir = remplir;
    }
    function filtres() {
      const z = volet.querySelector('.pe-filtres');
      if (!z) return;
      const tous = site.sections.reduce((r, s) => r.concat(s.champs), []), n = { modifies: tous.filter(estModifie).length, revoir: tous.filter(aRevoir).length };
      z.innerHTML = '';
      [['tout', 'Tout'], ['modifies', 'Modifiés'], ['revoir', 'À traduire']].forEach((f) => {
        if (f[0] !== 'tout' && !n[f[0]] && filtre !== f[0]) return;
        const b = C.creer(`<button type="button" class="md-filtre" aria-pressed="${filtre === f[0]}">${f[1]}${f[0] === 'tout' ? '' : ` <span class="compte">${n[f[0]]}</span>`}</button>`);
        b.addEventListener('click', () => { filtre = f[0]; volet.querySelector('.pe-chercher').remplir(); });
        z.appendChild(b);
      });
      z.hidden = z.children.length < 2;
    }
    function section(sec, l, ouverte) {
      const s = C.creer(`<section class="pe-section"><h3><button type="button" class="pe-section__tete" aria-expanded="false"><span class="pe-section__titre coupe">${ech(C.titreSection(sec))}</span><span class="pe-section__marques"></span><span class="pe-section__nombre">${l.length}</span>${I.chevron}</button></h3><div class="pe-section__corps" hidden></div></section>`);
      const b = s.querySelector('button'), corps = s.querySelector('.pe-section__corps');
      const o = sections[sec.id] = { el: s, champs: l, ouverte: false, ouvrir(oui) {
        o.ouverte = oui;
        b.setAttribute('aria-expanded', oui);
        s.classList.toggle('est-ouverte', oui);
        if (oui && !corps.childElementCount) l.forEach((c) => corps.appendChild(c.type === 'image' ? champImage(c) : champTexte(c)));
        corps.hidden = !oui;
      }, marquer() {
        const m = sec.champs.filter(estModifie).length, r = sec.champs.filter(aRevoir).length;
        s.querySelector('.pe-section__marques').innerHTML = (r ? `<i class="pe-point pe-point--revoir" title="${r} à traduire"></i>` : '') + (m ? `<i class="pe-point" title="${m > 1 ? m + ' textes modifiés' : 'Un texte modifié'}"></i>` : '');
      } };
      b.addEventListener('click', () => { o.ouvrir(!o.ouverte); if (o.ouverte && cadre.pret) cadre.envoyer({ type: 'synboli:aller', cle: sec.id }); });
      o.marquer();
      if (ouverte) o.ouvrir(true);
      return s;
    }
    function ouvrirSection(ids, sansFermer) { const s = sections[ids]; if (s && !s.ouverte) { if (!sansFermer) Object.keys(sections).forEach((k) => { if (k !== ids && sections[k].ouverte && !recherche) sections[k].ouvrir(false); }); s.ouvrir(true); } }

    function champTexte(c) {
      const o = C.champBilingue({
        libelle: TYPES[c.type] || 'Texte', riche: true, valeurs: paire(c.cle),
        sur: (l, v) => ecrireTexte(c.cle, l, v, false),
        etat: () => C.traductions.etat(id, c.cle, paire(c.cle), c),
        revue: () => { C.traductions.revue(id, c.cle, paire(c.cle)); suivre(c.cle); },
        surFocus: () => { if (choisie !== c.cle) choisir(c.cle, 'volet'); },
        surSortie: () => h.clore(),
        origine: { possible: () => !!M.valeur(['textes', id, c.cle], 'travail'), revenir: () => { h.ecrire(['textes', id, c.cle], null, { repere: { cle: c.cle } }); C.traductions.oublier(id, c.cle); rafraichir(c.cle); appliquer(); suivre(c.cle); T.message('Texte d’origine repris', { annuler: () => defaire('annuler') }); } }
      });
      o.el.dataset.cle = c.cle;
      o.el.dataset.type = c.type;
      champs[c.cle] = { el: o.el, poser: o.poser, maj() { const p = paire(c.cle); L.forEach((l) => o.poser(l, p[l])); o.maj(); } };
      return o.el;
    }
    function champImage(c) {
      const el2 = C.creer(`<div class="ct-champ pe-image" data-type="image"><div class="ct-champ__tete"><span class="ct-champ__nom">Image</span><span class="ct-champ__etat"></span><span class="ct-champ__outils"></span></div>
        <div class="pe-image__corps"><button type="button" class="pe-image__cadre" data-droit="modifier" aria-label="Remplacer cette image"><img alt="" loading="lazy"><span class="ap-image__action">${I.image}Remplacer</span></button></div></div>`);
      el2.dataset.cle = c.cle;
      const img = el2.querySelector('img');
      const alt = C.champBilingue({
        libelle: 'Texte alternatif', valeurs: imageDe(c.cle).alt || {}, lignes: 2, exemple: { fr: 'Vide : image de décor', en: 'Empty: decorative image' },
        sur(l, v) { const im = C.copie(imageDe(c.cle)); delete im.origine; im.alt = Object.assign({ fr: '', en: '' }, im.alt); im.alt[l] = v; ecrireImage(c.cle, im, c.cle + '/alt/' + l); },
        etat: () => { const a = imageDe(c.cle).alt || {}; return !a.fr === !a.en ? null : { langue: a.fr ? 'en' : 'fr', manque: true }; },
        surFocus: () => { if (choisie !== c.cle) choisir(c.cle, 'volet'); }
      });
      el2.querySelector('.pe-image__corps').appendChild(alt.el);
      const retour = C.creer(`<button type="button" class="ct-outil" data-droit="modifier" title="Revenir à l’image d’origine" aria-label="Revenir à l’image d’origine">${I.retour}</button>`), viser = C.creer(`<button type="button" class="ct-outil" title="Montrer dans la page" aria-label="Montrer dans la page">${I.viser}</button>`);
      retour.addEventListener('click', () => { ecrireImage(c.cle, null); maj(); T.message('Image d’origine reprise', { annuler: () => defaire('annuler') }); });
      viser.addEventListener('click', () => { choisir(c.cle, 'volet'); });
      el2.querySelector('.ct-champ__outils').append(viser, retour);
      function maj() {
        const im = imageDe(c.cle);
        C.montrerImage(img, im.media ? { media: im.media } : { src: C.vignetteSite(im.src) });
        L.forEach((l) => alt.poser(l, (im.alt || {})[l] || ''));
        retour.hidden = !!im.origine;
      }
      el2.querySelector('.pe-image__cadre').addEventListener('click', () => { choisir(c.cle, 'volet'); changerImage(c.cle); });
      maj();
      champs[c.cle] = { el: el2, maj: maj, poser() {} };
      return el2;
    }
    function rafraichir(cle) { if (cle && champs[cle]) champs[cle].maj(); }

    /* Contenu d'une page créée : le formulaire du modèle */
    function dessinerFormulaire() {
      volet.innerHTML = '';
      form = A.formulaire({
        lire: creee,
        ecrire(c, v, fusion) { h.ecrire(c ? ['pages', { id: id }].concat(c) : ['pages', { id: id }], v, { fusion: fusion, repere: { cle: c ? c.slice(1).join('.') : '' } }); C.dater(id); appliquer(); suivre(); },
        surFocus(cle) { if (choisie !== cle) { choisie = cle; marquerChoisie(cle); if (!/^(nom|accroche)$/.test(cle)) cadre.envoyer({ type: 'synboli:aller', cle: cle }); } }
      });
      volet.appendChild(form.el);
    }
    function dessinerPublication() {
      volet.innerHTML = '';
      const changer = (k, v) => { h.ecrire(['pages', { id: id }, k], v, { repere: { cle: '' } }); C.dater(id); suivre(); };
      blocPub = A.blocPublication({
        id: id, statut: () => creee().statut, adresse: () => creee().slug,
        surStatut: (v) => changer('statut', v),
        surAdresse: (v) => { changer('slug', v); ouvrir(); T.message('Adresse modifiée' + (A.enLigne(id) ? ', l’ancienne adresse ne répondra plus après la mise en ligne' : '')); },
        surOrdre: () => { h.vider(); suivre(); }
      });
      volet.appendChild(blocPub);
      const manques = A.controler(creee());
      if (manques.length) volet.appendChild(C.creer(`<div class="as-controle"><p class="as-sous">À compléter</p><ul class="as-manques as-manques--lus">${manques.map((m) => `<li>${ech(m.texte)}</li>`).join('')}</ul></div>`));
      const bas = C.creer(`<div class="rang pe-gestes"><button type="button" class="bt" data-droit="modifier">${I.copier}Dupliquer</button><button type="button" class="bt bt--danger" data-droit="supprimer">${I.corbeille}Supprimer</button></div>`);
      bas.children[0].addEventListener('click', () => A.dupliquer(id).then((n) => { T.aller('#/pages/' + n.id); T.message('Copie créée en brouillon'); }));
      bas.children[1].addEventListener('click', () => { T.aller('#/pages'); A.supprimer(id); });
      volet.appendChild(bas);
    }

    /* Référencement */
    const seoOrigine = () => {
      if (site) return C.origineSeo(id);
      const p = creee(), r = {};
      L.forEach((l) => { r[l] = { titre: (C.brut(p[l].nom) || '') + ' | Synboli', description: C.brut(p[l].chapo || p[l].accroche || '') }; });
      return r;
    };
    const seo = (l) => Object.assign({}, seoOrigine()[l], M.valeur(['seo', id, l], 'travail') || {});
    function dessinerSeo() {
      volet.innerHTML = '';
      const boite = C.creer('<div class="pile pe-seo"></div>');
      const rendus = {};
      [['titre', 'Titre', [25, 60], 2, 'Entre 25 et 60 signes, le nom de la page d’abord'], ['description', 'Description', [90, 160], 4, 'Entre 90 et 160 signes, une phrase qui donne envie de cliquer']].forEach((k) => {
        const p = () => ({ fr: seo('fr')[k[0]], en: seo('en')[k[0]] }), o = () => ({ fr: seoOrigine().fr[k[0]], en: seoOrigine().en[k[0]] });
        const c = C.champBilingue({
          libelle: k[1], aide: k[4], compteur: k[2], lignes: k[3], valeurs: p(),
          sur(l, v) { C.traductions.avant(id, 'seo.' + k[0], l, p(), o()); h.ecrire(['seo', id, l, k[0]], v === o()[l] ? null : v, { fusion: 'seo/' + k[0] + l, repere: { seo: true, cle: '' } }); C.dater(id); apercus(); suivre(); },
          etat: () => (M.valeur(['seo', id], 'travail') ? C.traductions.etat(id, 'seo.' + k[0], p(), o()) : null),
          revue: () => C.traductions.revue(id, 'seo.' + k[0], p()),
          origine: { possible: () => L.some((l) => (M.valeur(['seo', id, l], 'travail') || {})[k[0]] !== undefined), revenir: () => { L.forEach((l) => h.ecrire(['seo', id, l, k[0]], null, { repere: { seo: true, cle: '' } })); C.traductions.oublier(id, 'seo.' + k[0]); L.forEach((l) => c.poser(l, p()[l])); apercus(); suivre(); } }
        });
        rendus[k[0]] = c;
        boite.appendChild(c.el);
      });
      const ap = C.creer(`<div class="pile">
        <div><div class="pe-seo__tete"><p class="as-sous">Dans un moteur de recherche</p><span class="segments pe-seo__langues" role="group" aria-label="Langue de l’aperçu"><button type="button" data-l="fr">FR</button><button type="button" data-l="en">EN</button></span></div>
          <div class="pe-resultat"><div class="pe-resultat__site"><img src="../assets/img/favicon.svg" alt="" width="26" height="26"><span><span class="pe-resultat__nom">Synboli</span><span class="pe-resultat__adresse coupe" data-brut></span></span></div><p class="pe-resultat__titre"></p><p class="pe-resultat__texte"></p></div></div>
        <div><p class="as-sous">Partagée sur un réseau ou dans un message</p>
          <div class="pe-partage"><img src="../assets/img/partage.jpg" alt="" loading="lazy"><div class="pe-partage__textes"><span class="mono" data-brut>synboli.com</span><p class="pe-partage__titre"></p><p class="pe-partage__texte"></p></div></div></div></div>`);
      let l = T.langue === 'en' ? 'en' : 'fr';
      ap.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => { l = b.dataset.l; apercus(); }));
      function apercus() {
        const s = seo(l), f = fiche();
        ap.querySelectorAll('[data-l]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.l === l));
        ap.querySelector('.pe-resultat__adresse').textContent = ['www.synboli.com'].concat(l === 'fr' ? ['fr'] : [], site ? (id === 'index' ? [] : [id]) : ['applications', f.slug]).join(' › ');
        ap.querySelectorAll('.pe-resultat__titre, .pe-partage__titre').forEach((x) => { x.textContent = s.titre || 'Titre à écrire'; x.lang = l; });
        ap.querySelectorAll('.pe-resultat__texte, .pe-partage__texte').forEach((x) => { x.textContent = s.description || 'Description à écrire'; x.lang = l; });
      }
      apercus();
      boite.appendChild(ap);
      volet.appendChild(boite);
    }

    /* état général : nom, pastille, boutons, repères des sections */
    let minuteurEtat = 0;
    function suivre(cle) {
      q('[data-role=annuler]').disabled = !h.peutAnnuler;
      q('[data-role=retablir]').disabled = !h.peutRetablir;
      if (cle && site) { const c = C.champ(id, cle); if (c && sections[c.section]) sections[c.section].marquer(); }
      clearTimeout(minuteurEtat);
      minuteurEtat = setTimeout(() => {
        if (!vue.isConnected || (!site && !creee())) return;
        const e = site ? etatSite(site) : etatCreee(creee());
        q('.pe-etat').innerHTML = String(T.badge(e[0], e[1]));
        q('.pe-nom__texte').textContent = nom();
        if (site && onglet === 'contenu') filtres();
      }, 60);
    }

    /* barre */
    q('[data-role=annuler]').addEventListener('click', () => defaire('annuler'));
    q('[data-role=retablir]').addEventListener('click', () => defaire('retablir'));
    const debrancher = C.raccourcis(document, { annuler: () => { if (!document.querySelector('dialog[open]')) defaire('annuler'); }, retablir: () => { if (!document.querySelector('dialog[open]')) defaire('retablir'); } });
    const bVolet = q('[data-role=volet]');
    bVolet.addEventListener('click', () => { const cache = vue.classList.toggle('sans-volet'); bVolet.setAttribute('aria-pressed', !cache); });
    const bPlus = q('[data-role=plus]');
    bPlus.addEventListener('click', () => {
      const p = fiche(), publiee = site || (A.enLigne(id) && A.enLigne(id).statut === 'publie');
      T.menu(bPlus, [
        { texte: 'Ouvrir l’aperçu', note: 'Avec vos modifications', icone: 'oeil', faire: () => window.open(C.adressePage(p, T.langue, 'apercu'), '_blank') },
        publiee ? { texte: 'Voir la page en ligne', icone: 'externe', faire: () => window.open(C.adressePage(p, T.langue), '_blank') } : null,
        { texte: 'Recharger la page', icone: 'recharger', faire: ouvrir }
      ].concat(site ? (C.pagePersonnalisee(id) ? ['-', { texte: 'Revenir aux textes d’origine', icone: 'annuler', danger: true, droit: 'modifier', faire: () => origine(id, nom(), () => { if (!vue.isConnected) return; Object.keys(champs).forEach(rafraichir); if (onglet === 'seo') dessinerSeo(); cadre.appliquer(); Object.keys(sections).forEach((k) => sections[k].marquer()); suivre(); }) }] : [])
        : ['-', { texte: 'Dupliquer', icone: 'copie', droit: 'modifier', faire: () => A.dupliquer(id).then((n) => { T.aller('#/pages/' + n.id); T.message('Copie créée en brouillon'); }) }, { texte: 'Supprimer', icone: 'corbeille', danger: true, droit: 'supprimer', faire: () => { T.aller('#/pages'); A.supprimer(id); } }]));
    });
    const bNom = q('.pe-nom');
    bNom.addEventListener('click', () => {
      const items = [];
      GROUPES.forEach((g) => {
        const l = C.donnees.pages.filter((p) => g[1].indexOf(p.groupe) !== -1).map((p) => ({ id: p.id, nom: C.brut(p.titre.fr) })).concat(g[0] === 'Applications' ? A.triees().map((p) => ({ id: p.id, nom: A.nom(p) })) : []);
        items.push({ entete: g[0] });
        l.forEach((p) => items.push({ texte: p.nom, coche: p.id === id, faire: () => { if (p.id !== id) T.aller('#/pages/' + p.id); } }));
      });
      const m = T.menu(bNom, items);
      if (m && m.el) { m.el.classList.add('pe-menu'); const c = m.el.querySelector('[aria-checked=true]'); if (c) { c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'center' }); } }
    });
    function montrerCote(c) { vue.dataset.cote = c; vue.querySelectorAll('[data-cote]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cote === c)); if (c === 'scene') requestAnimationFrame(cadre.ajuster); }
    vue.querySelectorAll('.pe-bascule [data-cote]').forEach((b) => b.addEventListener('click', () => {
      montrerCote(b.dataset.cote);
      /* au téléphone, l'autre côté s'ouvre sur l'élément en cours */
      const c = b.dataset.cote === 'volet' && choisie && volet.querySelector('.est-choisi');
      if (c) requestAnimationFrame(() => defiler(c));
    }));
    vue.dataset.cote = cleDepart && innerWidth < 960 ? 'volet' : 'scene';
    montrerCote(vue.dataset.cote);

    /* changements venus d'une autre vue : modification rétablie depuis « Mettre en ligne », autre onglet */
    let ext = 0;
    T.ecouter((m) => {
      if (m.sujet === 'enligne') { suivre(); return; }
      if (m.sujet !== 'travail' || !C.ailleurs()) return;
      clearTimeout(ext);
      ext = setTimeout(() => {
        if (!vue.isConnected) return;
        if (!site && !creee()) { T.aller('#/pages'); return; }
        const actif = document.activeElement && volet.contains(document.activeElement);
        if (!actif) { Object.keys(champs).forEach(rafraichir); if (form) form.maj(); if (blocPub) blocPub.maj(); if (onglet === 'seo') dessinerSeo(); Object.keys(sections).forEach((k) => sections[k].marquer()); }
        cadre.appliquer();
        suivre();
      }, 120);
    });

    dessinerOnglets();
    montrerOnglet('contenu');
    suivre();
    ouvrir();
    return {
      langue() { langueCadre = T.langue === 'en' ? 'en' : 'fr'; ouvrir(); if (onglet === 'seo') dessinerSeo(); },
      quitter() { clearTimeout(minuteurCadre); debrancher(); cadre.detruire(); h.clore(); }
    };
  }
})();
