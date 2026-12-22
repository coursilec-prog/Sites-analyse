/* Synboli, tableau de bord : médiathèque
   La galerie sert à la vue « Médias » et à la fenêtre de choix d'une image, partagée avec les autres vues (Contenus.choisirImage).
   Fichiers réduits à 2400 px et passés en WebP par Magasin.ajouterMedia, gardés dans le navigateur.
   Une image qui sert quelque part ne peut pas être supprimée. */
(function () {
  'use strict';
  const T = window.Tableau, M = window.Magasin, C = window.Contenus;
  const ech = M.echapper, I = C.icones;
  const GROUPES = { labo: 'Laboratoire et équipe', application: 'Applications', partenaire: 'Partenaires' };
  const nomFichier = (t) => String(t || 'image').replace(/\.(png|jpe?g|webp|avif|gif|svg)$/i, '');

  /* Galerie. o : { choix: bool, courant: ref, surChoix(image, valider), surOuvrir(image) } ; rend { el, maj, importer, choisir } */
  function galerie(o) {
    const el = C.creer(`<div class="md ${o.choix ? 'md--choix' : ''}">
      <div class="outils md-outils">
        <label class="recherche">${I.chercher}<input class="saisie" type="search" placeholder="Rechercher une image" aria-label="Rechercher une image"></label>
        <div class="segments" role="group" aria-label="Origine des images">
          <button type="button" data-source="mes">Vos images <span class="compte" data-n="mes"></span></button>
          <button type="button" data-source="site">Images du site <span class="compte" data-n="site"></span></button>
        </div>
        <div class="md-filtres" role="group" aria-label="Filtrer"></div>
      </div>
      <div class="md-envoi" hidden role="status"><span class="md-envoi__texte"></span><span class="md-envoi__piste"><i></i></span></div>
      <button type="button" class="md-depot" data-droit="modifier">${I.deposer}<span class="md-depot__titre">Déposez vos images ici, ou choisissez des fichiers</span><span class="md-depot__detail">PNG, JPEG, WebP, AVIF, GIF ou SVG, plusieurs à la fois, réduites automatiquement pour un site rapide</span></button>
      <input type="file" accept="image/*" multiple hidden>
      <ul class="md-grille"></ul>
      <div class="md-vide" hidden></div>
    </div>`);
    const q = (s) => el.querySelector(s);
    const grille = q('.md-grille'), fichier = q('input[type=file]'), recherche = q('input[type=search]'), filtres = q('.md-filtres'), envoi = q('.md-envoi'), depot = q('.md-depot'), vide = q('.md-vide');
    const etat = { source: '', filtre: 'tout', texte: '', choisie: null };
    const mes = () => M.liste('medias');
    etat.source = o.courant && !o.courant.media ? 'site' : mes().length ? 'mes' : 'site';

    const cleDe = (x) => x.id || x.src;
    const refDe = (x) => (x.id ? { media: x.id } : { src: x.src });
    const FILTRES = {
      mes: [['tout', 'Toutes'], ['alt', 'Texte alternatif à écrire'], ['libre', 'Inutilisées']],
      site: [['tout', 'Toutes'], ['labo', GROUPES.labo], ['application', GROUPES.application], ['partenaire', GROUPES.partenaire]]
    };
    const altManque = (x) => !(x.alt && x.alt.fr && x.alt.en);

    function images() {
      const t = C.plat(etat.texte), f = etat.filtre;
      const base = etat.source === 'mes' ? mes() : C.donnees.images;
      return base.filter((x) => {
        if (t && C.plat(x.nom + ' ' + ((x.alt && x.alt.fr) || '') + ' ' + ((x.alt && x.alt.en) || '')).indexOf(t) === -1) return false;
        if (f === 'tout') return true;
        if (f === 'alt') return altManque(x);
        if (f === 'libre') return !C.usages(refDe(x)).length;
        return x.groupe === f;
      });
    }

    function dessiner() {
      const l = images();
      el.querySelectorAll('[data-source]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.source === etat.source));
      q('[data-n=mes]').textContent = mes().length;
      q('[data-n=site]').textContent = C.donnees.images.length;
      filtres.innerHTML = '';
      if (etat.source === 'site' || mes().length > 1) FILTRES[etat.source].forEach((f) => {
        const b = C.creer(`<button type="button" class="md-filtre" aria-pressed="${etat.filtre === f[0]}">${f[1]}</button>`);
        b.addEventListener('click', () => { etat.filtre = f[0]; dessiner(); });
        filtres.appendChild(b);
      });
      depot.classList.toggle('md-depot--grand', etat.source === 'mes' && !mes().length);
      grille.innerHTML = '';
      l.forEach((x) => grille.appendChild(vignette(x)));
      vide.hidden = !!l.length || (etat.source === 'mes' && !mes().length);
      if (!vide.hidden) {
        vide.innerHTML = '';
        vide.appendChild(T.vide({ icone: 'image', titre: 'Aucune image trouvée', texte: etat.texte.trim() ? 'Essayez un autre mot, ou cherchez dans l’autre onglet' : 'Aucune image ne correspond à ce filtre' }));
      }
    }

    function vignette(x) {
      const n = o.choix ? 0 : C.usages(refDe(x)).length;
      const manque = x.id && altManque(x);
      const li = C.creer(`<li class="md-carte"><button type="button" class="md-carte__bouton" ${o.choix ? `aria-pressed="false"` : ''}>
        <span class="md-carte__cadre ${x.groupe === 'partenaire' ? 'md-carte__cadre--clair' : ''}"><img alt="" loading="lazy" decoding="async"></span>
        <span class="md-carte__nom">${ech(nomFichier(x.nom))}</span>
        <span class="md-carte__detail">${x.l ? `<span>${x.l} × ${x.h}</span>` : '<span>SVG</span>'}<span>${T.octets(x.taille)}</span></span>
        ${o.choix ? `<span class="md-carte__coche">${I.coche}</span>` : ''}
        ${manque ? '<span class="md-carte__marque md-carte__marque--manque">Texte alternatif à écrire</span>' : ''}
        ${n ? `<span class="md-carte__marque">Sert ${n} fois</span>` : ''}
      </button></li>`);
      const b = li.querySelector('button'), img = li.querySelector('img');
      b.setAttribute('aria-label', nomFichier(x.nom) + (n ? ', sert ' + n + ' fois' : '') + (manque ? ', texte alternatif à écrire' : ''));
      C.montrerImage(img, x.id ? { media: x.id } : { src: x.vignette });
      const choisie = o.choix && etat.choisie === cleDe(x);
      if (o.choix) { b.setAttribute('aria-pressed', choisie); li.classList.toggle('est-choisie', choisie); }
      b.addEventListener('click', () => { if (o.choix) choisir(x); else o.surOuvrir(x); });
      if (o.choix) b.addEventListener('dblclick', () => { choisir(x); o.surChoix(x, true); });
      return li;
    }
    function choisir(x) {
      etat.choisie = cleDe(x);
      const l = images();
      grille.querySelectorAll('.md-carte').forEach((li, i) => { const c = !!l[i] && cleDe(l[i]) === etat.choisie; li.classList.toggle('est-choisie', c); li.firstElementChild.setAttribute('aria-pressed', c); });
      o.surChoix(x, false);
    }

    function importer(fichiers) {
      if (!fichiers || !fichiers.length) return Promise.resolve([]);
      if (!T.peut('modifier')) { T.message('Votre rôle ne permet pas d’ajouter des images', { ton: 'alerte' }); return Promise.resolve([]); }
      envoi.hidden = false;
      const suivre = (fait, total, nom) => {
        q('.md-envoi__texte').textContent = fait < total ? 'Préparation de ' + nomFichier(nom) + ', ' + (fait + 1) + ' sur ' + total : total + (total > 1 ? ' images prêtes' : ' image prête');
        q('.md-envoi i').style.transform = `scaleX(${total ? (fait + .3 * (fait < total)) / total : 0})`;
      };
      return C.importer(fichiers, suivre).then((ajoutes) => {
        setTimeout(() => { envoi.hidden = true; }, 700);
        ajoutes.forEach((m) => { if (m.avant) M.changer('medias', m.id, { origine: m.avant }); });
        if (!ajoutes.length) return ajoutes;
        etat.source = 'mes'; etat.filtre = 'tout'; etat.texte = recherche.value = '';
        dessiner();
        const avant = ajoutes.reduce((s, m) => s + (m.avant || 0), 0), apres = ajoutes.reduce((s, m) => s + m.taille, 0);
        T.message((ajoutes.length > 1 ? ajoutes.length + ' images ajoutées' : 'Image ajoutée') + (avant > apres * 1.05 ? ', ' + T.octets(avant) + ' ramenés à ' + T.octets(apres) : ''));
        if (o.choix) choisir(mes().filter((m) => m.id === ajoutes[ajoutes.length - 1].id)[0]);
        else if (ajoutes.length === 1) o.surOuvrir(mes().filter((m) => m.id === ajoutes[0].id)[0]);
        return ajoutes;
      });
    }

    depot.addEventListener('click', () => fichier.click());
    fichier.addEventListener('change', () => { importer(fichier.files).then(() => { fichier.value = ''; }); });
    recherche.addEventListener('input', () => { etat.texte = recherche.value; dessiner(); });
    el.querySelectorAll('[data-source]').forEach((b) => b.addEventListener('click', () => { etat.source = b.dataset.source; etat.filtre = 'tout'; dessiner(); }));
    dessiner();
    return { el: el, maj: dessiner, importer: importer, ouvrirFichiers: () => fichier.click(), choisir: choisir, montrer(source) { etat.source = source; dessiner(); } };
  }

  /* Fenêtre de choix : promesse vers { media ou src, alt: { fr, en } }, ou null
     o : { titre, courant: { media ou src, alt } } */
  C.choisirImage = function (o) {
    o = o || {};
    return new Promise((ok) => {
      let choisie = null, rendu = null;
      const alt = { fr: '', en: '' };
      const corps = C.creer('<div class="md-choix"></div>');
      const pied = C.creer(`<div class="md-choix__pied" hidden><span class="md-choix__apercu"><img alt=""></span><div class="md-choix__alt"></div></div>`);
      const g = galerie({ choix: true, courant: o.courant, surChoix: (x, valider) => { choisie = x; montrer(); if (valider) finir(); } });
      function montrer() {
        const site = !choisie.id;
        pied.hidden = false;
        C.montrerImage(pied.querySelector('img'), site ? { src: choisie.vignette } : { media: choisie.id });
        const c = o.courant, meme = c && (c.media ? c.media === choisie.id : site && C.imageSite(c.src) === choisie);
        const base = meme && c.alt && (c.alt.fr || c.alt.en) ? c.alt : (choisie.alt || {});
        alt.fr = base.fr || ''; alt.en = base.en || '';
        const boite = pied.querySelector('.md-choix__alt');
        boite.innerHTML = '';
        boite.appendChild(C.champBilingue({
          libelle: 'Texte alternatif', valeurs: alt, exemple: { fr: 'Ce que montre l’image, en quelques mots', en: 'What the image shows, in a few words' },
          sur: (l, v) => { alt[l] = v; }, etat: () => (alt.fr && alt.en ? null : alt.fr || alt.en ? { langue: alt.fr ? 'en' : 'fr', manque: true } : null)
        }).el);
        bouton(false);
      }
      const bouton = (non) => { const b = fenetre && fenetre.el.querySelector('.bt--plein'); if (b) b.disabled = non; };
      function finir() {
        const x = choisie;
        if (!x) return;
        /* le texte alternatif écrit ici complète la fiche de la médiathèque quand elle est vide */
        if (x.id && altVide(x) && (alt.fr || alt.en)) M.changer('medias', x.id, { alt: C.copie(alt) });
        rendu = x.id ? { media: x.id, alt: C.copie(alt) } : { src: x.src, alt: C.copie(alt) };
        fenetre.fermer();
      }
      corps.appendChild(g.el);
      corps.appendChild(pied);
      C.depot(corps, (f) => g.importer(f));
      const fenetre = T.modale({
        surtitre: 'Médiathèque', titre: o.titre || 'Choisir une image', contenu: corps, large: true,
        actions: [{ texte: 'Annuler', ferme: true }, { texte: 'Utiliser cette image', principal: true, ferme: false, faire: () => { finir(); return false; } }],
        surFermer: () => ok(rendu)
      });
      fenetre.el.classList.add('md-fenetre');
      bouton(true);
      if (o.courant && (o.courant.media || o.courant.src)) {
        const x = o.courant.media ? M.liste('medias').filter((m) => m.id === o.courant.media)[0] : C.imageSite(o.courant.src);
        if (x) { g.choisir(x); const c = g.el.querySelector('.est-choisie'); if (c) c.scrollIntoView({ block: 'nearest' }); }
      }
    });
  };
  const altVide = (x) => !(x.alt && (x.alt.fr || x.alt.en));

  /* Met à jour le texte alternatif partout où la fiche a été reprise telle quelle */
  function repandre(id, avant, apres) {
    const images = M.valeur('images', 'travail') || {}, pages = M.valeur('pages', 'travail') || [];
    let n = 0, p = 0;
    const suivre = (r) => {
      if (!r || r.media !== id) return 0;
      r.alt = r.alt || {};
      let c = 0;
      C.LANGUES.forEach((l) => { if ((r.alt[l] || '') === (avant[l] || '') && (r.alt[l] || '') !== (apres[l] || '')) { r.alt[l] = apres[l]; c = 1; } });
      return c;
    };
    Object.keys(images).forEach((page) => Object.keys(images[page]).forEach((cle) => { n += suivre(images[page][cle]); }));
    pages.forEach((x) => { p += suivre(x.image); });
    if (n) C.poser(['images'], images);
    if (p) C.poser(['pages'], pages);
  }

  const lienUsages = (l) => `<ul class="md-usages">${l.map((u) => `<li><a href="${ech(u.adresse)}"><span class="md-usages__page">${ech(u.titre)}</span><span class="md-usages__lieu coupe">${ech(u.lieu)}</span><span class="md-usages__etat">${u.etages.length === 2 ? 'En ligne' : u.etages[0] === 'travail' ? 'À mettre en ligne' : 'Encore en ligne'}</span>${I.fleche}</a></li>`).join('')}</ul>`;

  /* Vue */
  let vue = null;
  const attente = {}; /* suppressions annulables : retirées de l'écran, effacées après l'avis */

  T.vue('medias', {
    titre: 'Médias',
    monter(el) {
      return C.pret.then(() => {
        let fiche = null;
        vue = galerie({ choix: false, surOuvrir: ouvrir });
        el.appendChild(T.entete({
          surtitre: 'Contenu', titre: 'Médias', texte: 'Vos images et celles du site, avec leur texte alternatif en français et en anglais',
          actions: [(() => { const b = C.creer(`<button type="button" class="bt bt--plein" data-droit="modifier">${I.plus}Ajouter des images</button>`); b.addEventListener('click', () => { vue.montrer('mes'); vue.ouvrirFichiers(); }); return b; })()]
        }));
        el.appendChild(vue.el);
        const voile = C.creer(`<div class="md-voile" aria-hidden="true"><span>${I.deposer}Déposez pour ajouter à vos images</span></div>`);
        el.appendChild(voile);
        el.classList.add('md-vue');
        C.depot(el, (f) => vue.importer(f));

        function ouvrir(x) {
          if (fiche) fiche.fermer();
          const site = !x.id;
          const contenu = C.creer(`<div class="md-fiche pile">
            <div class="md-fiche__image ${x.groupe === 'partenaire' ? 'md-carte__cadre--clair' : ''}"><img alt=""></div>
            <dl class="md-fiche__mesures">
              <div><dt>Dimensions</dt><dd>${x.l ? x.l + ' × ' + x.h : 'Vectorielle'}</dd></div>
              <div><dt>Poids</dt><dd>${T.octets(x.taille)}</dd></div>
              <div><dt>${site ? 'Origine' : 'Ajoutée'}</dt><dd>${site ? 'Site' : T.date(x.date, 'court')}</dd></div>
            </dl>
            ${x.origine && x.origine > x.taille * 1.05 ? `<p class="petit doux">Réduite automatiquement : ${T.octets(x.origine)} au départ, soit ${Math.round((1 - x.taille / x.origine) * 100)} % de moins</p>` : ''}
            <div class="md-fiche__champs pile"></div>
            <div><h3 class="mono md-fiche__titre">Où cette image sert</h3><div class="md-fiche__usages"></div></div>
          </div>`);
          C.montrerImage(contenu.querySelector('img'), site ? { src: x.src } : { media: x.id });
          const champs = contenu.querySelector('.md-fiche__champs');
          if (site) {
            champs.appendChild(C.creer(`<dl class="md-fiche__alt"><div><dt>FR</dt><dd>${ech(x.alt.fr)}</dd></div><div><dt>EN</dt><dd lang="en">${ech(x.alt.en)}</dd></div></dl>`));
            champs.appendChild(C.creer('<p class="petit doux">Le texte alternatif d’une image du site se modifie dans chaque page où elle sert</p>'));
          } else {
            const nom = C.saisieSimple({ libelle: 'Nom', nom: 'Nom de l’image', valeur: nomFichier(x.nom), sur: (v) => { if (v) { M.changer('medias', x.id, { nom: v }); plusTard(); } } });
            const boite = C.creer('<label class="ct-champ"><span class="ct-champ__nom">Nom</span></label>');
            boite.appendChild(nom.el);
            champs.appendChild(boite);
            const alt = Object.assign({ fr: '', en: '' }, x.alt);
            champs.appendChild(C.champBilingue({
              libelle: 'Texte alternatif', aide: 'Lu aux personnes qui ne voient pas l’image, et par les moteurs de recherche', valeurs: alt, lignes: 2,
              exemple: { fr: 'Ce que montre l’image, en quelques mots', en: 'What the image shows, in a few words' },
              sur(l, v) { const avant = C.copie(alt); alt[l] = v; M.changer('medias', x.id, { alt: C.copie(alt) }); repandre(x.id, avant, alt); plusTard(); },
              etat: () => (alt.fr && alt.en ? null : !alt.fr && !alt.en ? null : { langue: alt.fr ? 'en' : 'fr', manque: true })
            }).el);
          }
          const l = C.usages(site ? { src: x.src } : { media: x.id });
          contenu.querySelector('.md-fiche__usages').appendChild(C.creer(l.length ? lienUsages(l) : '<p class="petit doux">Cette image ne sert nulle part pour le moment</p>'));
          const pied = C.creer(`<div class="rang separe"><button type="button" class="bt bt--nu" data-role="enregistrer">${T.icone('telecharger')}Télécharger</button>${site ? '' : `<button type="button" class="bt bt--danger" data-droit="supprimer" data-role="supprimer">${I.corbeille}Supprimer</button>`}</div>`);
          pied.querySelector('[data-role=enregistrer]').addEventListener('click', () => C.adresseImage(site ? { src: x.src } : { media: x.id }).then((u) => {
            const a = document.createElement('a');
            a.href = u;
            a.download = site ? x.src.split('/').pop() : M.slug(nomFichier(x.nom)) + ({ 'image/webp': '.webp', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/svg+xml': '.svg', 'image/gif': '.gif', 'image/avif': '.avif' }[x.type] || '');
            a.click();
          }));
          const s = pied.querySelector('[data-role=supprimer]');
          if (s) s.addEventListener('click', () => supprimer(x));
          fiche = T.panneau({ surtitre: site ? GROUPES[x.groupe] : 'Vos images', titre: nomFichier(x.nom), contenu: contenu, pied: pied, surFermer: () => { fiche = null; } });
        }
        let minuteur = 0;
        const plusTard = () => { clearTimeout(minuteur); minuteur = setTimeout(vue.maj, 400); };

        function supprimer(x) {
          const l = C.usages({ media: x.id });
          if (l.length) {
            const seulEnLigne = l.every((u) => u.etages.indexOf('travail') === -1);
            T.modale({
              surtitre: 'Suppression impossible', titre: 'Cette image sert encore',
              texte: seulEnLigne ? 'Elle ne sert plus dans vos modifications, mais elle est encore sur le site public : mettez vos changements en ligne, puis supprimez cette image' : 'Choisissez d’abord une autre image dans ' + (l.length > 1 ? 'ces emplacements' : 'cet emplacement') + ', pour ne pas laisser un vide sur le site',
              contenu: C.creer(lienUsages(l)), actions: [{ texte: 'Compris', principal: true, ferme: true }]
            });
            return;
          }
          const version = M.liste('versions').filter((v) => JSON.stringify(v.contenu).indexOf('"' + x.id + '"') !== -1)[0];
          T.confirmer({
            titre: 'Supprimer cette image ?', danger: true, action: 'Supprimer',
            texte: version ? 'Une version enregistrée du site l’emploie : si vous reprenez cette version, l’image d’origine reviendra à sa place' : 'Elle ne sert nulle part sur le site'
          }).then((oui) => {
            if (!oui) return;
            if (fiche) fiche.fermer();
            retirer(x);
          });
        }
        function retirer(x) {
          /* le fichier reste en réserve le temps de l'avis : Annuler le rend tel quel */
          M.retirer('medias', x.id, 'Média supprimé : ' + nomFichier(x.nom));
          vue.maj();
          attente[x.id] = setTimeout(() => effacer(x.id), 9000);
          T.message('Image supprimée', {
            annuler: () => { clearTimeout(attente[x.id]); delete attente[x.id]; M.ajouter('medias', x, 'Média repris : ' + nomFichier(x.nom)); vue.maj(); }
          });
        }
        T.ecouter((m) => { if (m.sujet === 'tout' || m.sujet === 'medias') plusTard(); });
      });
    },
    quitter() { Object.keys(attente).forEach((id) => { clearTimeout(attente[id]); effacer(id); }); }
  });
  function effacer(id) {
    delete attente[id];
    if (M.liste('medias').some((m) => m.id === id)) return;
    const d = indexedDB.open('synboli', 1);
    d.onsuccess = () => { const b = d.result, t = b.transaction('medias', 'readwrite'); t.objectStore('medias').delete(id); t.oncomplete = t.onerror = () => b.close(); };
  }
})();
