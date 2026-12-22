/* Synboli, tableau de bord : pages Application créées à partir du modèle (Contenus.applications)
   Modèle, copie d'une page existante, formulaire commun à l'assistant et à l'éditeur, assistant de création en quatre étapes
   Objet page : voir l'en tête de assets/js/magasin.js ; les listes d'usages, de familles et de propriétés se répondent rang par rang en fr et en en */
(function () {
  'use strict';
  const T = window.Tableau, M = window.Magasin, C = window.Contenus;
  const ech = M.echapper, I = C.icones, L = C.LANGUES;

  const toutes = () => (M.valeur('pages', 'travail') || []).filter((p) => p.modele === 'application');
  const trouver = (id) => (M.valeur('pages', 'travail') || []).filter((p) => p.id === id)[0] || null;
  const triees = () => toutes().sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
  const enLigne = (id) => (M.valeur('pages', 'enligne') || []).filter((p) => p.id === id)[0] || null;
  const nomDe = (p) => C.brut((p.fr && p.fr.nom) || (p.en && p.en.nom) || '') || 'Sans nom';

  function poserListe(liste, action) { return C.poser(['pages'], liste.length ? liste : null, action); }

  /* Adresse libre, tirée du nom anglais comme les pages d'origine */
  function adresseLibre(nom, sauf) {
    const base = M.slug(C.brut(nom || '')) || 'application', prises = C.donnees.pages.map((p) => p.id).concat(toutes().filter((p) => p.id !== sauf).map((p) => p.slug));
    let s = base, n = 2;
    while (prises.indexOf(s) !== -1) s = base + '-' + n++;
    return s;
  }

  const usageVide = () => ({ titre: '', texte: '', familles: [], proprietes: [] });
  const TITRE = { fr: (n) => `${n}, <em>des polymères conçus pour vos exigences</em>`, en: (n) => `${n}, <em>polymers designed for your requirements</em>` };
  const CHAPO = {
    fr: 'Nos modèles d’IA proposent de nouvelles structures, puis notre laboratoire les synthétise et les teste selon vos propriétés cibles',
    en: 'Our AI models propose new structures, then our lab synthesises and tests them against your target properties'
  };
  function vierge() {
    const p = { id: M.id('app'), slug: '', modele: 'application', statut: 'brouillon', ordre: 1 + toutes().reduce((n, x) => Math.max(n, x.ordre || 0), 0), image: { src: 'assets/img/presse/labo-tubes-1440.webp', alt: { fr: '', en: '' } }, familles: [] };
    const im = C.imageSite(p.image.src);
    if (im) p.image.alt = C.copie(im.alt);
    p.slug = 'nouvelle-' + p.id.slice(-5);
    L.forEach((l) => { p[l] = { nom: '', accroche: '', titre: '', chapo: CHAPO[l], usages: [] }; });
    return p;
  }

  /* Familles de la page : l'union de celles des usages, dans l'ordre d'apparition */
  function reunirFamilles(p) {
    L.forEach((l) => { p[l].familles = []; });
    const vues = {};
    (p.fr.usages || []).forEach((u, i) => (u.familles || []).forEach((f, k) => {
      const en = (((p.en.usages || [])[i] || {}).familles || [])[k] || f, cle = M.slug(f || en);
      if (vues[cle]) return;
      vues[cle] = 1;
      p.fr.familles.push(f || en);
      p.en.familles.push(en);
    }));
    p.familles = p.fr.familles.slice();
    return p;
  }

  /* Copie d'une page du site : lue dans les vraies pages, avec les textes déjà modifiés dans le tableau de bord */
  function depuisSite(id) {
    const page = C.donnees.parId[id];
    return Promise.all(L.map((l) => C.documentPage((l === 'fr' ? 'fr/' : '') + page.chemin))).then((docs) => {
      const p = vierge();
      const alt = {};
      docs.forEach((source, n) => {
        const l = L[n], d = source.cloneNode(true);
        d.querySelectorAll('[data-e]').forEach((e) => { const v = M.valeur(['textes', id, e.getAttribute('data-e'), l], 'travail'); if (v !== undefined) e.innerHTML = M.nettoyer(v); });
        const html = (e) => (e ? C.normal(e.innerHTML) : ''), texte = (e) => (e ? C.brut(e.innerHTML) : '');
        const r = p[l];
        r.nom = texte(d.querySelector('.fil [aria-current="page"]')) || C.brut(page.titre[l]);
        r.titre = html(d.querySelector('main h1'));
        r.chapo = html(d.querySelector('main .ouverture-page .chapo'));
        const lien = d.querySelector(`.mega__liste a[href="${page.chemin}"] .mega__resume`);
        r.accroche = texte(lien);
        r.usages = Array.prototype.map.call(d.querySelectorAll('main .ind-app__panneau'), (u) => {
          const specs = u.querySelectorAll('.specs__ligne');
          return {
            titre: texte(u.querySelector('.ind-panneau__titre')), texte: html(u.querySelector('.ind-panneau__besoin')),
            familles: specs[0] ? Array.prototype.map.call(specs[0].querySelectorAll('.pastille'), texte) : [],
            proprietes: Array.prototype.map.call(u.querySelectorAll('.ind-proprietes li'), (x) => ({ nom: texte(x.querySelector('.ind-propriete__nom')), texte: texte(x.querySelector('.ind-propriete__aide')) }))
          };
        });
        const img = d.querySelector('main .ouverture-page__aside img');
        if (img) { alt[l] = img.getAttribute('alt') || ''; p.image = { src: img.getAttribute('src').replace(/^(\.\.\/)+/, '') }; }
      });
      const cleImage = Object.keys(C.donnees.champs[id] || {}).filter((k) => { const c = C.champ(id, k); return c.type === 'image' && c.src === p.image.src; })[0];
      const remplacee = cleImage && M.valeur(['images', id, cleImage], 'travail');
      if (remplacee) p.image = remplacee; else p.image.alt = { fr: alt.fr || '', en: alt.en || '' };
      return reunirFamilles(p);
    });
  }
  function depuisCreee(id) {
    const o = trouver(id), n = vierge(), p = Object.assign(C.copie(o), { id: n.id, slug: n.slug, ordre: n.ordre, statut: 'brouillon' });
    delete p.date;
    return Promise.resolve(p);
  }

  /* Gestes de la liste */
  function ajouter(p, action) { const l = M.valeur('pages', 'travail') || []; l.push(p); poserListe(l, action); C.dater(p.id); return p; }
  function dupliquer(id) {
    return depuisCreee(id).then((p) => {
      L.forEach((l) => { if (p[l].nom) p[l].nom = C.brut(p[l].nom) + (l === 'fr' ? ' copie' : ' copy'); });
      p.slug = adresseLibre(p.en.nom || p.fr.nom);
      ajouter(p, 'Page dupliquée : ' + nomDe(p));
      return p;
    });
  }
  function supprimer(id, apres) {
    const p = trouver(id);
    if (!p) return;
    const enL = !!enLigne(id);
    const avant = M.valeur('pages', 'travail');
    const seo = M.valeur(['seo', id], 'travail');
    poserListe(avant.filter((x) => x.id !== id), 'Page supprimée : ' + nomDe(p));
    if (seo) C.poser(['seo', id], null);
    if (apres) apres();
    T.message('Page « ' + nomDe(p) + ' » supprimée' + (enL ? ', elle quittera le site à la prochaine mise en ligne' : ''), {
      annuler() {
        const l = M.valeur('pages', 'travail') || [];
        l.splice(Math.min(avant.findIndex((x) => x.id === id), l.length), 0, p);
        poserListe(l, 'Page reprise : ' + nomDe(p));
        if (seo) C.poser(['seo', id], seo);
        if (apres) apres();
      }
    });
  }
  function ordonner(ids) {
    const l = M.valeur('pages', 'travail') || [];
    l.forEach((p) => { const i = ids.indexOf(p.id); if (i !== -1) p.ordre = i + 1; });
    l.sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
    poserListe(l, 'Ordre des applications modifié');
  }
  function changerStatut(id, statut) {
    const l = M.valeur('pages', 'travail') || [], p = l.filter((x) => x.id === id)[0];
    if (!p) return;
    p.statut = statut;
    poserListe(l, (statut === 'publie' ? 'Page publiée : ' : 'Page repassée en brouillon : ') + nomDe(p));
    C.dater(id);
  }

  /* Ce qu'il reste à écrire avant de publier : [{ texte, bloquant, etape }] */
  function controler(p) {
    const r = [];
    const manque = (l) => (l === 'en' ? 'anglais' : 'français');
    if (!p.fr.nom && !p.en.nom) r.push({ texte: 'Donner un nom à la page', bloquant: true, etape: 0 });
    else L.forEach((l) => { if (!p[l].nom) r.push({ texte: 'Écrire le nom en ' + manque(l), bloquant: true, etape: 0 }); });
    [['titre', 'le grand titre'], ['chapo', 'le texte d’introduction'], ['accroche', 'l’accroche']].forEach((c) => {
      const v = L.filter((l) => !C.brut(p[l][c[0]] || ''));
      if (v.length === 1) r.push({ texte: 'Traduire ' + c[1] + ' en ' + manque(v[0]), etape: 1 });
      else if (v.length === 2) r.push({ texte: 'Écrire ' + c[1], etape: 1 });
    });
    if (!(p.image && (p.image.media || p.image.src))) r.push({ texte: 'Choisir une image d’ouverture', etape: 1 });
    else if (!(p.image.alt && p.image.alt.fr && p.image.alt.en)) r.push({ texte: 'Décrire l’image pour les personnes qui ne la voient pas', etape: 1 });
    if (!(p.fr.usages || []).length) r.push({ texte: 'Ajouter au moins un cas d’usage', etape: 2 });
    else {
      const n = p.fr.usages.filter((u, i) => { const v = p.en.usages[i] || {}; return !C.brut(u.titre) || !C.brut(v.titre) || !C.brut(u.texte) !== !C.brut(v.texte); }).length;
      if (n) r.push({ texte: n > 1 ? n + ' cas d’usage à compléter dans une langue' : 'Un cas d’usage à compléter dans une langue', etape: 2 });
      const sans = p.fr.usages.filter((u, i) => !C.brut(u.texte) && !C.brut((p.en.usages[i] || {}).texte)).length;
      if (sans) r.push({ texte: sans > 1 ? 'Décrire le besoin de ' + sans + ' cas d’usage' : 'Décrire le besoin d’un cas d’usage', etape: 2 });
    }
    return r;
  }

  /* Formulaire d'une page, partagé. o : { lire() -> page, ecrire(page ou (chemin, valeur), fusion), blocs: ['nom','presentation','image','usages'], surFocus(cle) }
     Les champs portent les mêmes clés que data-e dans application.html : titre, chapo, usages.0.titre */
  function formulaire(o) {
    const champs = {};
    const el = C.creer('<div class="ap-form pile"></div>');
    const p = () => o.lire();
    const lire = (l, cle) => cle.split('.').reduce((x, k) => (x === undefined || x === null ? x : x[k]), p()[l]);
    function champ(cle, libelle, opt) {
      opt = opt || {};
      const paire = () => ({ fr: lire('fr', cle) || '', en: lire('en', cle) || '' });
      const c = C.champBilingue({
        libelle: libelle, riche: !!opt.riche, lignes: opt.lignes, aide: opt.aide, valeurs: paire(), exemple: opt.exemple,
        sur(l, v) { C.traductions.avant(p().id, cle, l, paire(), null); o.ecrire([l].concat(cle.split('.')), v, cle + '/' + l); if (opt.sur) opt.sur(l, v); },
        etat: () => C.traductions.etat(p().id, cle, paire(), null),
        revue: () => C.traductions.revue(p().id, cle, paire()),
        surFocus: (l) => { if (o.surFocus) o.surFocus(cle, l); }
      });
      c.el.dataset.cle = cle;
      champs[cle] = c;
      return c;
    }

    const blocs = {
      nom() {
        const b = C.creer('<div class="pile"></div>');
        b.appendChild(champ('nom', 'Nom de l’application', { exemple: { fr: 'Aéronautique', en: 'Aerospace' }, sur: o.surNom, aide: 'Affiché dans le menu, le fil d’Ariane et la liste de l’accueil' }).el);
        return b;
      },
      presentation() {
        const b = C.creer('<div class="pile"></div>');
        b.appendChild(champ('accroche', 'Accroche', { lignes: 2, exemple: { fr: 'Matrices de composites, adhésifs et revêtements', en: 'Composite matrices, adhesives and coatings' }, aide: 'Une ligne courte, sous le nom dans le menu Applications' }).el);
        b.appendChild(champ('titre', 'Grand titre', { riche: true, sur: o.surTitre }).el);
        b.appendChild(champ('chapo', 'Texte d’introduction', { riche: true }).el);
        return b;
      },
      image() {
        const b = C.creer(`<div class="ct-champ ap-image" data-cle="image" role="group" aria-label="Image d’ouverture"><div class="ct-champ__tete"><span class="ct-champ__nom">Image d’ouverture</span><span class="ct-champ__etat"></span></div>
          <div class="ap-image__corps"><button type="button" class="ap-image__cadre" data-droit="modifier" aria-label="Changer l’image d’ouverture"><img alt=""><span class="ap-image__action">${I.image}Changer</span></button><div class="ap-image__suite"></div></div></div>`);
        const img = b.querySelector('img'), suite = b.querySelector('.ap-image__suite');
        const proposees = ['labo-tubes', 'labo-flacon-blanc', 'labo-flacon-bleu', 'labo-flacon-violet', 'fibre-carbone', 'led', 'habitacle-voiture', 'smartphone'];
        function dessiner() {
          const im = p().image || {};
          C.montrerImage(img, im.media ? { media: im.media } : im.src ? { src: C.vignetteSite(im.src) } : null);
          suite.innerHTML = '';
          proposees.forEach((n) => {
            const x = C.donnees.images.filter((y) => y.src.indexOf('/' + n) !== -1)[0];
            if (!x) return;
            const actif = !im.media && C.imageSite(im.src || '') === x;
            const v = C.creer(`<button type="button" class="ap-image__choix" data-droit="modifier" aria-pressed="${actif}" aria-label="${ech(x.nom)}" data-bulle="${ech(x.nom)}"><img alt="" loading="lazy"></button>`);
            C.montrerImage(v.querySelector('img'), { src: x.vignette });
            v.addEventListener('click', () => poserImage({ src: x.src, alt: C.copie(x.alt) }));
            suite.appendChild(v);
          });
          const alt = im.alt || {}, e = b.querySelector('.ct-champ__etat');
          e.innerHTML = alt.fr && alt.en ? '' : '<span class="ct-etiquette">Texte alternatif à écrire</span>';
        }
        function poserImage(v) { if (!v) return; o.ecrire(['image'], v, null); dessiner(); if (o.surFocus) o.surFocus('image'); }
        const choisir = () => C.choisirImage({ titre: 'Image d’ouverture', courant: p().image }).then(poserImage);
        b.querySelector('.ap-image__cadre').addEventListener('click', choisir);
        champs.image = { el: b, maj: dessiner, choisir: choisir };
        dessiner();
        return b;
      },
      usages() {
        const b = C.creer(`<div class="ap-usages"><ol class="ap-usages__liste"></ol>
          <div class="ap-usages__ajout"><button type="button" class="bt" data-droit="modifier" data-role="vierge">${I.plus}Nouveau cas d’usage</button><button type="button" class="bt bt--nu" data-droit="modifier" data-role="reprendre">${I.copier}Reprendre un cas du site</button></div></div>`);
        const liste = b.querySelector('ol');
        let ouvert = o.usageOuvert === undefined ? -1 : o.usageOuvert;
        function changer(faire) {
          const x = C.copie(p());
          L.forEach((l) => { x[l].usages = x[l].usages || []; });
          faire(x);
          o.ecrire(null, reunirFamilles(x), null);
        }
        function carte(i) {
          const u = p().fr.usages[i], v = p().en.usages[i] || usageVide();
          const nom = C.brut(u.titre) || C.brut(v.titre) || 'Cas d’usage sans titre';
          const li = C.creer(`<li class="ap-usage" data-i="${i}"><div class="ap-usage__tete">
            <button type="button" class="ap-usage__poignee" data-droit="modifier" aria-label="Déplacer ${ech(nom)}, flèches haut et bas">${I.poignee}</button>
            <button type="button" class="ap-usage__ouvrir" aria-expanded="${i === ouvert}"><span class="ap-usage__num">${String(i + 1).padStart(2, '0')}</span><span class="ap-usage__noms"><span class="ap-usage__nom coupe">${ech(nom)}</span><span class="ap-usage__detail coupe"></span></span>${I.chevron}</button>
            <button type="button" class="bt bt--icone bt--nu ap-usage__plus" aria-label="Autres actions sur ${ech(nom)}">${I.points}</button></div>
            <div class="ap-usage__corps" ${i === ouvert ? '' : 'hidden'}></div></li>`);
          const corps = li.querySelector('.ap-usage__corps');
          function resumer() {
            const x = p().fr.usages[i], y = p().en.usages[i] || usageVide();
            if (!x) return;
            li.querySelector('.ap-usage__nom').textContent = C.brut(x.titre) || C.brut(y.titre) || 'Cas d’usage sans titre';
            const n = (x.familles || []).length, m = (x.proprietes || []).length, a = !C.brut(x.titre) !== !C.brut(y.titre);
            li.querySelector('.ap-usage__detail').textContent = (a ? (C.brut(x.titre) ? 'Anglais' : 'Français') + ' à écrire, ' : '') + (n > 1 ? n + ' familles' : n + ' famille') + ', ' + (m > 1 ? m + ' propriétés' : m + ' propriété');
          }
          resumer();
          function remplir() {
            if (corps.childElementCount) return;
            const k = 'usages.' + i;
            corps.appendChild(champ(k + '.titre', 'Titre du cas d’usage', { exemple: { fr: 'Matrices de composites', en: 'Composite matrices' }, sur: resumer }).el);
            corps.appendChild(champ(k + '.texte', 'Le besoin', { riche: true, exemple: { fr: 'Ce que le matériau doit permettre, en une phrase', en: 'What the material has to make possible, in one sentence' } }).el);
            const x = p().fr.usages[i], y = p().en.usages[i] || usageVide();
            const fam = C.champPuces({
              libelle: 'Familles de polymères', exemple: 'PEEK, PVDF, acryliques', choix: C.donnees.vocabulaire.familles,
              valeur: (x.familles || []).map((f, n) => ({ fr: f, en: (y.familles || [])[n] || f })),
              sur(l) { changer((z) => { z.fr.usages[i].familles = l.map((f) => f.fr || f.en); z.en.usages[i].familles = l.map((f) => f.en || f.fr); }); resumer(); }
            });
            const props = C.champPuces({
              libelle: 'Propriétés visées', exemple: 'Stabilité thermique, souplesse', choix: C.donnees.vocabulaire.proprietes.map((q) => ({ fr: q.nom.fr, en: q.nom.en, id: q.id, texte: q.texte })),
              aide: 'Les propriétés de la liste arrivent traduites, avec leur explication',
              valeur: (x.proprietes || []).map((q, n) => ({ fr: q.nom, en: ((y.proprietes || [])[n] || {}).nom || q.nom, texte: { fr: q.texte, en: ((y.proprietes || [])[n] || {}).texte || '' } })),
              sur(l) { changer((z) => { L.forEach((lg) => { z[lg].usages[i].proprietes = l.map((q) => ({ nom: q[lg] || q.fr || q.en, texte: (q.texte && q.texte[lg]) || '' })); }); }); resumer(); }
            });
            corps.appendChild(fam.el);
            corps.appendChild(props.el);
          }
          if (i === ouvert) remplir();
          li.querySelector('.ap-usage__ouvrir').addEventListener('click', () => ouvrir(corps.hidden ? i : -1));
          li.ouvrir = (oui) => { corps.hidden = !oui; li.classList.toggle('est-ouvert', oui); li.querySelector('.ap-usage__ouvrir').setAttribute('aria-expanded', oui); if (oui) remplir(); };
          li.classList.toggle('est-ouvert', i === ouvert);
          const plus = li.querySelector('.ap-usage__plus');
          plus.addEventListener('click', () => T.menu(plus, [
            { texte: 'Monter', icone: 'fleche-haut', droit: 'modifier', inactif: i === 0, faire: () => deplacer(i, i - 1) },
            { texte: 'Descendre', icone: 'fleche-bas', droit: 'modifier', inactif: i === p().fr.usages.length - 1, faire: () => deplacer(i, i + 1) },
            { texte: 'Dupliquer', icone: 'copie', droit: 'modifier', faire: () => { changer((x) => { L.forEach((l) => x[l].usages.splice(i + 1, 0, C.copie(x[l].usages[i]))); }); ouvert = i + 1; dessiner(); } },
            '-',
            { texte: 'Supprimer', icone: 'corbeille', danger: true, droit: 'modifier', faire: () => {
              const garde = L.map((l) => C.copie(p()[l].usages[i]));
              changer((x) => { L.forEach((l) => x[l].usages.splice(i, 1)); });
              ouvert = -1;
              dessiner();
              T.message('Cas d’usage supprimé', { annuler: () => { changer((x) => { L.forEach((l, n) => x[l].usages.splice(i, 0, garde[n])); }); dessiner(); } });
            } }
          ]));
          return li;
        }
        function ouvrir(i) {
          ouvert = i;
          liste.querySelectorAll('.ap-usage').forEach((li, n) => li.ouvrir(n === i));
          if (i >= 0 && o.surFocus) o.surFocus('usages.' + i + '.titre');
        }
        function deplacer(de, vers) { changer((x) => { L.forEach((l) => x[l].usages.splice(vers, 0, x[l].usages.splice(de, 1)[0])); }); ouvert = ouvert === de ? vers : -1; dessiner(); }
        function dessiner() {
          Object.keys(champs).forEach((k) => { if (/^usages\./.test(k)) delete champs[k]; });
          liste.innerHTML = '';
          (p().fr.usages || []).forEach((u, i) => liste.appendChild(carte(i)));
          b.classList.toggle('est-vide', !liste.children.length);
        }
        b.querySelector('[data-role=vierge]').addEventListener('click', () => {
          changer((x) => { L.forEach((l) => x[l].usages.push(usageVide())); });
          ouvert = p().fr.usages.length - 1;
          dessiner();
          const s = liste.lastElementChild.querySelector('.ct-saisie');
          if (s) s.focus();
        });
        const rep = b.querySelector('[data-role=reprendre]');
        rep.addEventListener('click', () => reprendre((choisis) => {
          changer((x) => { choisis.forEach((u) => L.forEach((l) => x[l].usages.push(u[l]))); });
          ouvert = -1;
          dessiner();
        }));
        C.reordonner(liste, { items: '.ap-usage', poignee: '.ap-usage__poignee', nom: (li) => li.querySelector('.ap-usage__nom').textContent, sur: (de, vers) => setTimeout(() => { deplacer(de, vers); const q = liste.children[vers] && liste.children[vers].querySelector('.ap-usage__poignee'); if (q) q.focus(); }, 230) });
        champs.usages = { el: b, maj: dessiner, ouvrir: ouvrir };
        dessiner();
        return b;
      }
    };
    (o.blocs || ['nom', 'presentation', 'image', 'usages']).forEach((n) => {
      const titres = { nom: 'Nom', presentation: 'Ouverture de la page', image: '', usages: 'Cas d’usage' };
      const s = C.creer(`<section class="ap-bloc" data-bloc="${n}">${o.titres === false || !titres[n] ? '' : `<h3 class="ap-bloc__titre">${titres[n]}</h3>`}</section>`);
      s.appendChild(blocs[n]());
      el.appendChild(s);
    });
    return {
      el: el, champs: champs,
      /* met un champ à jour depuis la page éditée */
      poser(cle, l, v) { const m = /^usages\.(\d+)\./.exec(cle); if (champs[cle]) champs[cle].poser(l, v); else if (m && champs.usages) champs.usages.maj(); },
      montrer(cle) {
        const m = /^usages\.(\d+)/.exec(cle);
        if (m && champs.usages) { const li = champs.usages.el.querySelectorAll('.ap-usage')[+m[1]]; if (li && li.querySelector('.ap-usage__corps').hidden) li.querySelector('.ap-usage__ouvrir').click(); }
        const c = champs[cle] || (m && champs.usages);
        if (!c) return null;
        const cible = champs[cle] ? c.el : c.el.querySelectorAll('.ap-usage')[+m[1]];
        return cible || null;
      },
      maj() {
        Object.keys(champs).forEach((cle) => {
          if (cle === 'image') { champs.image.maj(); return; }
          if (cle === 'usages' || /^usages\./.test(cle)) return;
          L.forEach((l) => champs[cle].poser(l, lire(l, cle) || ''));
        });
        if (champs.usages) champs.usages.maj();
      }
    };
  }

  /* Cas d'usage déjà décrits sur le site, à reprendre tels quels dans les deux langues */
  function reprendre(sur) {
    const v = C.donnees.vocabulaire, coches = {};
    const corps = C.creer(`<div class="ap-reprise"><label class="recherche">${I.chercher}<input class="saisie" type="search" placeholder="Rechercher un cas d’usage" aria-label="Rechercher un cas d’usage"></label><div class="ap-reprise__liste"></div></div>`);
    const zone = corps.querySelector('.ap-reprise__liste');
    v.applications.forEach((a) => {
      const g = C.creer(`<fieldset class="ap-reprise__groupe"><legend class="mono">${ech(a.nom.fr)}</legend></fieldset>`);
      a.usages.forEach((u) => {
        const c = C.creer(`<label class="ap-reprise__ligne"><input type="checkbox" class="coche"><span><span class="ap-reprise__nom">${ech(u.titre.fr)}</span><span class="ap-reprise__detail">${ech(u.texte.fr)}</span></span></label>`);
        c.dataset.mots = C.plat([a.nom.fr, u.titre.fr, u.titre.en, u.texte.fr].join(' '));
        c.querySelector('input').addEventListener('change', (e) => { if (e.target.checked) coches[a.id + '/' + u.id] = { a: a, u: u }; else delete coches[a.id + '/' + u.id]; compter(); });
        g.appendChild(c);
      });
      zone.appendChild(g);
    });
    corps.querySelector('input').addEventListener('input', (e) => {
      const t = C.plat(e.target.value);
      zone.querySelectorAll('.ap-reprise__ligne').forEach((x) => { x.hidden = !!t && x.dataset.mots.indexOf(t) === -1; });
      zone.querySelectorAll('.ap-reprise__groupe').forEach((x) => { x.hidden = !x.querySelector('.ap-reprise__ligne:not([hidden])'); });
    });
    const f = T.modale({
      surtitre: 'Cas d’usage', titre: 'Reprendre un cas du site', contenu: corps, large: true,
      actions: [{ texte: 'Annuler', ferme: true }, { texte: 'Reprendre', principal: true, faire: () => {
        const l = Object.keys(coches).map((k) => coches[k]);
        if (!l.length) return false;
        detailler(l).then(sur);
      } }]
    });
    const b = f.el.querySelector('.bt--plein');
    function compter() { const n = Object.keys(coches).length; b.disabled = !n; b.textContent = n > 1 ? 'Reprendre ' + n + ' cas' : 'Reprendre'; }
    compter();
  }
  /* Le besoin et les propriétés complètes viennent de la page de l'application, sinon du vocabulaire */
  function detailler(choisis) {
    const pages = {};
    choisis.forEach((x) => { pages[x.a.id] = pages[x.a.id] || depuisSite(x.a.id).catch(() => null); });
    return Promise.all(Object.keys(pages).map((k) => pages[k].then((p) => { pages[k] = p; }))).then(() => choisis.map((x) => {
      const p = pages[x.a.id], i = p ? p.fr.usages.findIndex((u) => C.plat(u.titre) === C.plat(x.u.titre.fr)) : -1;
      const r = {};
      L.forEach((l) => {
        r[l] = i !== -1 ? C.copie(p[l].usages[i]) : { titre: x.u.titre[l], texte: x.u.texte[l], familles: x.u.familles.map((f) => f[l]), proprietes: x.u.proprietes.map((k) => { const q = C.donnees.vocabulaire.propriete(k); return { nom: q.nom[l], texte: q.texte[l] }; }) };
      });
      return r;
    }));
  }

  /* Noms proposés, déjà traduits ; le nom anglais se remplit aussi quand le français est reconnu */
  const NOMS = [['Aéronautique', 'Aerospace'], ['Transports', 'Transportation'], ['Électronique', 'Electronics'], ['Défense', 'Defence'], ['Emballage', 'Packaging'], ['Textile', 'Textiles'], ['Automobile', 'Automotive'], ['Spatial', 'Space'], ['Naval', 'Marine'], ['Impression 3D', '3D printing'],
    ['Dispositifs médicaux', 'Medical devices'], ['Adhésifs', 'Adhesives'], ['Peintures et vernis', 'Paints and varnishes'], ['Revêtements', 'Coatings'], ['Optique', 'Optics'], ['Sport', 'Sports'], ['Sport et loisirs', 'Sports and leisure'], ['Alimentaire', 'Food'], ['Contact alimentaire', 'Food contact'], ['Énergies renouvelables', 'Renewable energy'], ['Hydrogène', 'Hydrogen'], ['Câbles et connectique', 'Cables and connectors'], ['Télécommunications', 'Telecommunications'], ['Ferroviaire', 'Rail'], ['Composites', 'Composites'], ['Lubrifiants', 'Lubricants'], ['Pneumatiques', 'Tyres'], ['Papier et carton', 'Paper and board'], ['Nucléaire', 'Nuclear'], ['Éolien', 'Wind power'], ['Solaire', 'Solar'], ['Détergents', 'Detergents'], ['Encres', 'Inks'], ['Bâtiment', 'Buildings'], ['Santé', 'Health'], ['Dentaire', 'Dental'], ['Vétérinaire', 'Veterinary']];
  const traduire = (nom) => { const n = NOMS.filter((x) => C.plat(x[0]) === C.plat(nom))[0]; return n ? n[1] : ''; };

  /* Assistant de création : quatre étapes, aperçu en direct. Le brouillon s'écrit dès que la page a un nom */
  function assistant(el) {
    const ETAPES = [['Départ', 'Nom et point de départ'], ['Ouverture', 'Ce que l’on lit en premier'], ['Usages', 'Familles et propriétés'], ['Publication', 'Ordre et mise en ligne']];
    let page = vierge(), etape = 0, form = null, titreLibre = { fr: false, en: false }, nomAuto = '', fini = false, minuteur = 0, depart = 'vierge', choix = 'publie';
    let nee = false;
    const garder = () => {
      if (!nee && !page.fr.nom && !page.en.nom) return;
      const l = M.valeur('pages', 'travail') || [], i = l.findIndex((x) => x.id === page.id);
      if (i === -1) l.push(page); else l[i] = page;
      poserListe(l);
      C.dater(page.id);
      if (!nee) { nee = true; vue.querySelector('.as-ebauche').hidden = true; cadre.el.hidden = false; ouvrirCadre(); return; }
      clearTimeout(minuteur);
      minuteur = setTimeout(() => cadre.appliquer(), 90);
    };
    const cadre = new C.Cadre({ appareil: innerWidth < 720 ? 'telephone' : 'ordinateur', titre: 'Aperçu de la nouvelle page', sur: recevoir });

    const vue = C.creer(`<div class="as">
      <div class="as-tete"><a class="bt bt--nu as-retour" href="#/pages">${I.gauche}Pages</a><h1 class="as-titre">Nouvelle page Application</h1><button type="button" class="bt bt--nu as-abandon">Abandonner</button></div>
      <div class="as-corps">
        <div class="as-form" data-guide="pages-modele">
          <ol class="as-etapes">${ETAPES.map((e, i) => `<li><button type="button" data-etape="${i}"><span class="as-etapes__num">${String(i + 1).padStart(2, '0')}</span><span class="as-etapes__nom">${e[0]}</span></button></li>`).join('')}</ol>
          <div class="as-page"></div>
          <div class="as-pied"><button type="button" class="bt as-avant">${I.gauche}Retour</button><span class="as-pied__etat" aria-live="polite"></span><button type="button" class="bt bt--plein as-apres"></button></div>
        </div>
        <div class="as-apercu"><div class="as-apercu__barre"><span class="mono">Aperçu en direct</span></div></div>
      </div></div>`);
    el.appendChild(vue);
    vue.querySelector('.as-apercu__barre').appendChild(C.commandesCadre(cadre));
    /* avant le nom : le plan de la page, à la place de l'aperçu */
    vue.querySelector('.as-apercu').append(C.creer(`<div class="as-ebauche" role="img" aria-label="Plan d’une page Application, titre et image, puis cas d’usage"><div class="as-ebauche__page"><span class="mono as-ebauche__cote">Ouverture</span><div class="as-ebauche__haut"><div><i style="width:22%"></i><b style="width:74%"></b><b style="width:58%"></b><i style="width:66%"></i><i style="width:54%"></i></div><em></em></div><span class="mono as-ebauche__cote">Cas d’usage</span><div class="as-ebauche__bas">${[1, 2, 3].map((n) => `<div><span class="mono">0${n}</span><b style="width:${[44, 36, 50][n - 1]}%"></b><i style="width:${[22, 26, 18][n - 1]}%"></i></div>`).join('')}</div></div><p>L’aperçu s’ouvre dès que la page a un nom</p></div>`), cadre.el);
    cadre.el.hidden = true;
    const zone = vue.querySelector('.as-page'), avant = vue.querySelector('.as-avant'), apres = vue.querySelector('.as-apres'), etat = vue.querySelector('.as-pied__etat');
    const ouvrirCadre = () => { if (nee) cadre.charger(C.adressePage(page, T.langue, 'edition')); };

    function recevoir(m) {
      if (m.type === 'synboli:pret') { cadre.appliquer(); if (etape === 2) setTimeout(() => cadre.envoyer({ type: 'synboli:aller', cle: 'usages.0.titre' }), 200); }
      if (m.type === 'synboli:texte' && m.cle) {
        const l = T.langue, c = [l].concat(String(m.cle).split('.')), v = C.normal(m.html);
        poserValeur(c, v);
        if (m.cle === 'titre') titreLibre[l] = true;
        ecrirePage();
        if (form) form.poser(m.cle, l, v);
      }
      if ((m.type === 'synboli:choix' && m.nature === 'image') || m.type === 'synboli:image') C.choisirImage({ titre: 'Image d’ouverture', courant: page.image }).then((v) => { if (v) { page.image = v; garder(); if (form && form.champs.image) form.champs.image.maj(); } });
    }
    let retenue = 0;
    /* frappe dans l'aperçu : on enregistre sans redessiner la page sous le curseur */
    function ecrirePage() { clearTimeout(retenue); retenue = setTimeout(() => { const l = M.valeur('pages', 'travail') || [], i = l.findIndex((x) => x.id === page.id); if (i !== -1) { l[i] = page; poserListe(l); } }, 150); }
    function poserValeur(chemin, v) { let o = page; for (let i = 0; i < chemin.length - 1; i++) { if (o[chemin[i]] === undefined) o[chemin[i]] = {}; o = o[chemin[i]]; } o[chemin[chemin.length - 1]] = v; }

    const options = (blocs) => ({
      blocs: blocs, titres: false, lire: () => page,
      ecrire(chemin, v) { if (!chemin) page = v; else poserValeur(chemin, v); garder(); etapes(); },
      surNom(l, v) {
        /* le nom anglais suit le français quand il est connu, le grand titre suit le nom tant qu'il n'a pas été réécrit */
        if (l === 'fr') { const t = traduire(v); if (!page.en.nom || page.en.nom === nomAuto) { nomAuto = t; page.en.nom = t; form.champs.nom.poser('en', t); } } else nomAuto = null;
        suivreTitre();
        garder();
      },
      surTitre(l) { titreLibre[l] = true; },
      surFocus(cle) { if (cadre.pret && !/^(nom|accroche)$/.test(cle)) cadre.envoyer({ type: 'synboli:aller', cle: cle }); }
    });
    function suivreTitre() { L.forEach((l) => { if (!titreLibre[l]) page[l].titre = page[l].nom ? TITRE[l](M.echapper(C.brut(page[l].nom))) : ''; }); }

    function dessiner() {
      zone.innerHTML = '';
      form = null;
      zone.appendChild(C.creer(`<header class="as-page__tete"><p class="mono">Étape ${etape + 1} sur 4</p><h2>${ETAPES[etape][1]}</h2></header>`));
      [etapeDepart, etapeOuverture, etapeUsages, etapePublication][etape]();
      avant.hidden = etape === 0;
      bouton();
      etapes();
      zone.scrollTop = 0;
    }
    function etapes() {
      const manques = controler(page);
      vue.querySelectorAll('[data-etape]').forEach((b) => {
        const i = +b.dataset.etape, bon = !manques.some((m) => m.etape === i) && (page.fr.nom || page.en.nom);
        b.setAttribute('aria-current', i === etape ? 'step' : 'false');
        b.classList.toggle('est-faite', !!bon && i !== 3);
        b.disabled = i > 0 && !page.fr.nom && !page.en.nom;
      });
      apres.disabled = !page.fr.nom && !page.en.nom;
      const n = page.fr.nom || page.en.nom;
      etat.textContent = n ? 'Brouillon enregistré' : 'Un nom suffit pour commencer';
    }

    function etapeDepart() {
      const boite = C.creer(`<div class="pile">
        <div class="as-noms"><p class="as-sous">Suggestions</p><div class="as-noms__liste"></div></div>
        <div class="as-depart"><p class="as-sous">Partir de</p><div class="as-depart__liste" role="radiogroup" aria-label="Point de départ"></div></div></div>`);
      form = formulaire(options(['nom']));
      zone.appendChild(form.el);
      const noms = boite.querySelector('.as-noms__liste'), pris = C.donnees.pages.map((x) => C.plat(x.titre.fr)).concat(toutes().filter((x) => x.id !== page.id).map((x) => C.plat(x.fr.nom)));
      NOMS.slice(0, 7).filter((n) => pris.indexOf(C.plat(n[0])) === -1).forEach((n) => {
        const b = C.creer(`<button type="button" class="as-nom">${ech(n[0])}</button>`);
        b.addEventListener('click', () => { page.fr.nom = n[0]; page.en.nom = nomAuto = n[1]; suivreTitre(); garder(); form.maj(); etapes(); apres.focus(); });
        noms.appendChild(b);
      });
      const liste = boite.querySelector('.as-depart__liste');
      const sources = [{ id: 'vierge', nom: 'Page vierge', detail: 'Le modèle, à remplir', image: null }]
        .concat(C.donnees.pages.filter((x) => x.groupe === 'Applications').map((x) => ({ id: x.id, nom: C.brut(x.titre.fr), detail: 'Copie de la page du site', site: true })))
        .concat(triees().filter((x) => x.id !== page.id && nomDe(x) !== 'Sans nom').map((x) => ({ id: x.id, nom: nomDe(x), detail: 'Copie de votre page', image: x.image })));
      sources.forEach((s) => {
        const b = C.creer(`<button type="button" class="as-source" role="radio" aria-checked="${s.id === depart}"><span class="as-source__vue">${s.id === 'vierge' ? I.plus : '<img alt="" loading="lazy">'}</span><span class="as-source__noms"><span class="as-source__nom coupe">${ech(s.nom)}</span><span class="as-source__detail coupe">${s.detail}</span></span></button>`);
        b.dataset.id = s.id;
        const img = b.querySelector('img');
        if (img && s.site) C.documentPage('fr/' + C.donnees.parId[s.id].chemin).then((d) => { const i = d.querySelector('main .ouverture-page__aside img'); if (i) C.montrerImage(img, { src: C.vignetteSite(i.getAttribute('src').replace(/^(\.\.\/)+/, '')) }); }).catch(() => {});
        else if (img) C.montrerImage(img, s.image);
        b.addEventListener('click', () => partirDe(s));
        liste.appendChild(b);
      });
      liste.addEventListener('keydown', (e) => {
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        const l = Array.prototype.slice.call(liste.children), i = l.indexOf(document.activeElement);
        l[(i + d + l.length) % l.length].focus();
      });
      zone.appendChild(boite);
      const s = form.champs.nom.saisies.fr.el;
      setTimeout(() => s.focus({ preventScroll: true }), 60);
    }
    function partirDe(s) {
      if (s.id === depart && s.id !== 'vierge') return;
      const ident = { id: page.id, slug: page.slug, ordre: page.ordre, statut: page.statut }, noms = { fr: page.fr.nom, en: page.en.nom };
      const neuve = s.id === 'vierge' ? Promise.resolve(vierge()) : s.site ? depuisSite(s.id) : depuisCreee(s.id);
      neuve.then((n) => {
        depart = s.id;
        page = Object.assign(n, ident);
        /* le nom déjà écrit reste ; le grand titre d'une copie se garde tel quel, à adapter */
        titreLibre = { fr: s.id !== 'vierge', en: s.id !== 'vierge' };
        /* sans nom encore, la copie en propose un, déjà sélectionné pour être remplacé */
        const propose = s.id !== 'vierge' && !noms.fr && !noms.en;
        L.forEach((l) => { page[l].nom = propose ? C.brut(n[l].nom) + (l === 'fr' ? ' copie' : ' copy') : noms[l]; });
        if (propose) { nomAuto = page.en.nom; form.champs.nom.poser('fr', page.fr.nom); form.champs.nom.poser('en', page.en.nom); }
        if (s.id === 'vierge') suivreTitre();
        garder();
        zone.querySelectorAll('.as-source').forEach((b) => b.setAttribute('aria-checked', b.dataset.id === depart));
        etapes();
        if (!noms.fr) { form.champs.nom.saisies.fr.el.focus(); form.champs.nom.saisies.fr.el.select(); }
        if (s.id !== 'vierge') T.message('Textes, image, familles et propriétés repris de « ' + s.nom + ' » dans les deux langues');
      }).catch(() => T.message('Cette page n’a pas pu être copiée', { ton: 'alerte' }));
    }

    function etapeOuverture() { form = formulaire(options(['presentation', 'image'])); zone.appendChild(form.el); setTimeout(() => { const s = form.champs.accroche.saisies.fr.el; s.focus({ preventScroll: true }); }, 60); }
    function etapeUsages() { form = formulaire(options(['usages'])); zone.appendChild(form.el); if (cadre.pret) cadre.envoyer({ type: 'synboli:aller', cle: 'usages.0.titre' }); }

    function etapePublication() {
      const manques = controler(page), boite = C.creer('<div class="pile"><div class="as-controle"></div></div>');
      const ctl = boite.querySelector('.as-controle');
      if (!manques.length) ctl.appendChild(C.creer(`<p class="as-bon">${I.coche}Tout est rempli dans les deux langues</p>`));
      else {
        ctl.appendChild(C.creer(`<p class="as-sous">${manques.length > 1 ? 'Il reste ' + manques.length + ' points à compléter' : 'Il reste un point à compléter'}</p>`));
        const ul = C.creer('<ul class="as-manques"></ul>');
        manques.forEach((m) => { const li = C.creer(`<li><button type="button">${ech(m.texte)}${I.fleche}</button></li>`); li.firstElementChild.addEventListener('click', () => { etape = m.etape; dessiner(); }); ul.appendChild(li); });
        ctl.appendChild(ul);
      }
      boite.prepend(blocPublication({
        id: page.id, statut: () => choix, adresse: () => page.slug,
        surStatut(v) { choix = v; bouton(); },
        surAdresse(v) { page.slug = v; garder(); ouvrirCadre(); },
        surOrdre() { page.ordre = trouver(page.id).ordre; }
      }));
      zone.appendChild(boite);
    }
    function bouton() { apres.innerHTML = etape === 3 ? (choix === 'publie' ? 'Créer et publier' : 'Créer le brouillon') : 'Continuer' + I.fleche; }

    function passer(vers) {
      if (etape === 0 && vers > 0) {
        /* l'adresse suit le nom, fixée en quittant la première étape */
        const s = adresseLibre(page.en.nom || page.fr.nom, page.id);
        if (/^nouvelle-/.test(page.slug)) { page.slug = s; garder(); ouvrirCadre(); }
      }
      etape = vers;
      dessiner();
    }
    function creerPage() {
      /* accroche laissée vide : les titres des cas d'usage en tiennent lieu */
      L.forEach((l) => { if (!page[l].accroche) page[l].accroche = page[l].usages.map((u) => C.brut(u.titre)).filter(Boolean).slice(0, 3).join(', '); });
      page.date = new Date().toISOString();
      page.statut = choix;
      fini = true;
      garder();
      M.noter('Page Application créée : ' + nomDe(page));
      const id = page.id, publiee = page.statut === 'publie';
      T.aller('#/pages/' + id);
      T.message('Page « ' + nomDe(page) + ' » créée' + (publiee ? ', elle apparaîtra dans le menu à la mise en ligne' : ' en brouillon'), publiee ? { action: { texte: 'Mettre en ligne', faire: T.publier } } : {});
    }
    avant.addEventListener('click', () => passer(etape - 1));
    apres.addEventListener('click', () => { if (etape < 3) passer(etape + 1); else creerPage(); });
    vue.querySelectorAll('[data-etape]').forEach((b) => b.addEventListener('click', () => passer(+b.dataset.etape)));
    vue.querySelector('.as-form').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input.ct-saisie') && !apres.disabled) { e.preventDefault(); const l = Array.prototype.slice.call(zone.querySelectorAll('.ct-saisie')), i = l.indexOf(e.target); if (l[i + 1] && !l[i + 1].value && l[i + 1].matches('input')) l[i + 1].focus(); else apres.click(); }
    });
    vue.querySelector('.as-abandon').addEventListener('click', () => {
      const sans = !page.fr.nom && !page.en.nom;
      (sans ? Promise.resolve(true) : T.confirmer({ titre: 'Abandonner cette page ?', texte: 'Le brouillon « ' + nomDe(page) + ' » sera effacé', action: 'Abandonner', danger: true })).then((oui) => { if (oui) { fini = true; poserListe((M.valeur('pages', 'travail') || []).filter((x) => x.id !== page.id)); T.aller('#/pages'); } });
    });
    dessiner();
    return {
      langue() { ouvrirCadre(); },
      quitter() {
        clearTimeout(minuteur);
        cadre.detruire();
        if (fini) return;
        if (!nee) return;
        if (!page.fr.nom && !page.en.nom) poserListe((M.valeur('pages', 'travail') || []).filter((x) => x.id !== page.id));
        else {
          if (/^nouvelle-/.test(page.slug)) { page.slug = adresseLibre(page.en.nom || page.fr.nom, page.id); const l = M.valeur('pages', 'travail') || [], i = l.findIndex((x) => x.id === page.id); if (i !== -1) { l[i] = page; poserListe(l); } }
          T.message('« ' + nomDe(page) + ' » reste en brouillon', { action: { texte: 'Reprendre', faire: () => T.aller('#/pages/' + page.id) } });
        }
      }
    };
  }

  /* État, adresse et place d'une page créée. o : { id, statut(), adresse(), surStatut(v), surAdresse(v), surOrdre() } */
  function blocPublication(o) {
    const el = C.creer(`<div class="pile ap-publication">
      <div class="as-statuts" role="radiogroup" aria-label="État de la page">
        <button type="button" class="as-statut" role="radio" data-droit="modifier" data-v="publie">${I.globe}<span><strong>Publiée</strong><small>Dans le menu, le pied et l’accueil dès la mise en ligne</small></span></button>
        <button type="button" class="as-statut" role="radio" data-droit="modifier" data-v="brouillon">${I.crayon}<span><strong>Brouillon</strong><small>Gardée dans le tableau de bord, invisible sur le site</small></span></button></div>
      <div><p class="as-sous">Adresse de la page</p><label class="as-adresse"><span aria-hidden="true">application.html?p=</span><input type="text" data-droit="modifier" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Adresse de la page"></label></div>
      <div><p class="as-sous">Place dans le menu, après les pages d’origine</p><ol class="ap-ordre"></ol></div></div>`);
    const st = el.querySelectorAll('[data-v]'), marquer = () => st.forEach((b) => { const oui = b.dataset.v === o.statut(); b.setAttribute('aria-checked', oui); b.tabIndex = oui ? 0 : -1; });
    st.forEach((b, i) => {
      b.addEventListener('click', () => { o.surStatut(b.dataset.v); marquer(); el.querySelector('.ap-ordre').maj(); });
      b.addEventListener('keydown', (e) => { if (/^Arrow/.test(e.key)) { e.preventDefault(); const x = st[(i + 1) % st.length]; x.focus(); x.click(); } });
    });
    marquer();
    const adr = el.querySelector('.as-adresse input');
    adr.value = o.adresse();
    adr.addEventListener('change', () => { const s = adresseLibre(adr.value, o.id); adr.value = s; if (s !== o.adresse()) o.surAdresse(s); });
    const ordre = el.querySelector('.ap-ordre');
    listeOrdre(ordre, o.id, o.surOrdre, o.statut);
    el.maj = () => { marquer(); ordre.maj(); if (document.activeElement !== adr) adr.value = o.adresse(); };
    return el;
  }

  /* Liste à réordonner, dans l'assistant et l'éditeur */
  function listeOrdre(ol, id, apres, statut) {
    function dessiner() {
      ol.innerHTML = '';
      triees().forEach((p, i) => ol.appendChild(C.creer(`<li class="ap-ordre__ligne ${p.id === id ? 'est-courante' : ''}" data-id="${p.id}"><button type="button" class="ap-ordre__poignee" data-droit="modifier" aria-label="Déplacer ${ech(nomDe(p))}, flèches haut et bas">${I.poignee}</button><span class="ap-ordre__num">${String(i + 1 + C.donnees.pages.filter((x) => x.groupe === 'Applications').length).padStart(2, '0')}</span><span class="coupe">${ech(nomDe(p))}</span>${(p.id === id && statut ? statut() : p.statut) === 'publie' ? '' : String(T.badge('Brouillon', 'attente'))}</li>`)));
    }
    dessiner();
    ol.maj = dessiner;
    C.reordonner(ol, {
      items: '.ap-ordre__ligne', poignee: '.ap-ordre__poignee', nom: (li) => li.querySelector('.coupe').textContent,
      sur() { ordonner(Array.prototype.map.call(ol.children, (x) => x.dataset.id)); ol.querySelectorAll('.ap-ordre__num').forEach((n, i) => { n.textContent = String(i + 1 + C.donnees.pages.filter((x) => x.groupe === 'Applications').length).padStart(2, '0'); }); if (apres) apres(); }
    });
  }

  /* brouillons sans nom laissés par un onglet fermé pendant la création */
  function balayer() { const l = M.valeur('pages', 'travail') || [], r = l.filter((p) => p.modele !== 'application' || (p.fr && p.fr.nom) || (p.en && p.en.nom)); if (r.length !== l.length) poserListe(r); }

  C.applications = {
    toutes: toutes, triees: triees, trouver: trouver, enLigne: enLigne, nom: nomDe, ajouter: ajouter, dupliquer: dupliquer, supprimer: supprimer, ordonner: ordonner, changerStatut: changerStatut, controler: controler,
    formulaire: formulaire, assistant: assistant, blocPublication: blocPublication, balayer: balayer, adresseLibre: adresseLibre, reunirFamilles: reunirFamilles, depuisSite: depuisSite
  };
})();
