/* Synboli, tableau de bord : listes datées ou ordonnées du site, actualités et postes (Contenus.Collection)
   Une liste avec filtres et recherche, puis un éditeur : formulaire à gauche, rendu tel que sur le site à droite
   La première modification copie la liste d'origine du site dans l'étage de travail, ensuite tout s'écrit élément par élément */
(function () {
  'use strict';
  const T = window.Tableau, M = window.Magasin, C = window.Contenus;
  const ech = M.echapper, I = C.icones, L = C.LANGUES;

  /* o : { cle, page, icone, genre: 'f' ou 'm', mots: { titre, surtitre, texte, nouveau, un, cherche, vide }, route, modele(), champs: [clés bilingues suivies],
           etat(x, publie) -> [texte, ton, clé], filtres: [[clé, nom, garde(x)]], colonnes: [[clé, nom]], ligne(x) -> { clé: html }, trier(liste), ordre: bool,
           menu(x), formulaire(f), apercus: [{ nom(x), page, contenu(doc, langue, x) }], controler(x) } */
  C.Collection = function (o) {
    const c = {};
    const histoires = {};
    const e = o.genre === 'f' ? 'e' : '';
    c.lire = () => M.valeur(o.cle, 'travail') || C.copie(C.donnees[o.cle]) || [];
    c.publies = () => M.valeur(o.cle, 'enligne') || C.donnees[o.cle] || [];
    c.trouver = (id) => c.lire().filter((x) => x.id === id)[0] || null;
    c.publie = (id) => c.publies().filter((x) => x.id === id)[0] || null;
    c.nom = (x) => C.brut((x.fr && x.fr.titre) || (x.en && x.en.titre) || '') || o.mots.sans;
    const assurer = () => { if (!M.valeur(o.cle, 'travail')) C.poser([o.cle], C.copie(C.donnees[o.cle]) || []); };
    c.ecrireListe = (l, action) => C.poser([o.cle], l, action);
    c.ajouter = (x, action) => { const l = c.lire(); l.unshift(x); c.ecrireListe(l, action); C.dater(o.cle + '/' + x.id); };
    c.changer = (id, valeurs, action) => { const l = c.lire(), x = l.filter((y) => y.id === id)[0]; if (!x) return; Object.assign(x, valeurs); c.ecrireListe(l, action); C.dater(o.cle + '/' + id); };
    c.supprimer = (id, apres) => {
      const l = c.lire(), i = l.findIndex((x) => x.id === id), x = l[i];
      if (!x) return;
      const enligne = !!c.publie(id);
      l.splice(i, 1);
      c.ecrireListe(l, o.mots.un + ' supprimé' + e + ' : ' + c.nom(x));
      if (apres) apres();
      T.message(o.mots.un + ' supprimé' + e + (enligne ? ', retrait du site à la prochaine mise en ligne' : ''), {
        annuler() { const m = c.lire(); m.splice(Math.min(i, m.length), 0, x); c.ecrireListe(m, o.mots.un + ' repris' + e + ' : ' + c.nom(x)); if (apres) apres(); }
      });
    };
    c.dupliquer = (id) => {
      const x = C.copie(c.trouver(id)), l = c.lire(), i = l.findIndex((y) => y.id === id);
      x.id = M.id(o.cle.slice(0, 4));
      x.statut = 'brouillon';
      delete x.publication;
      L.forEach((k) => { if (x[k] && x[k].titre) x[k].titre += k === 'fr' ? ', copie' : ', copy'; });
      l.splice(i + 1, 0, x);
      c.ecrireListe(l, o.mots.un + ' dupliqué' + e + ' : ' + c.nom(x));
      return x;
    };
    c.aRevoir = (x) => {
      const r = [], origine = (C.donnees[o.cle] || []).filter((y) => y.id === x.id)[0];
      o.champs.forEach((k) => {
        const lire = (y, l) => { const v = y && y[l] && y[l][k]; return Array.isArray(v) ? v.join(' ') : v || ''; };
        const etat = C.traductions.etat(o.cle + '/' + x.id, k, { fr: lire(x, 'fr'), en: lire(x, 'en') }, origine ? { fr: lire(origine, 'fr'), en: lire(origine, 'en') } : null);
        if (etat) r.push({ cle: k, langue: etat.langue });
      });
      return r;
    };
    /* ce que l'on dit de l'état, et ce qui attend d'être mis en ligne */
    c.etats = (x) => {
      const p = c.publie(x.id), r = [o.etat(x, p)];
      if (!C.egal(p, x) && !(x.statut === 'brouillon' && !p)) r.push(['À mettre en ligne', 'cuivre', 'change']);
      return r;
    };
    c.langues = (x) => { const v = c.aRevoir(x); return L.map((l) => { const n = v.filter((r) => r.langue === l).length; return `<span class="pl-langue ${n ? 'est-a-revoir' : ''}" data-bulle="${l === 'fr' ? 'Français' : 'Anglais'}${n ? ', ' + n + (n > 1 ? ' textes à revoir' : ' texte à revoir') : ' complet'}">${l.toUpperCase()}${n ? `<i>${n}</i>` : ''}</span>`; }).join(''); };

    /* Liste */
    c.monterListe = function (el) {
      let filtre = 'tout', texte = '', choix = '';
      el.appendChild(T.entete({ surtitre: 'Contenu', titre: o.mots.titre, texte: o.mots.texte, actions: [C.creer(`<a class="bt bt--plein" href="#/${o.cle}/${o.route}" data-droit="modifier" data-guide="${o.cle}-${o.route}">${I.plus}${o.mots.nouveau}</a>`)] }));
      const barre = C.creer(`<div class="outils"><label class="recherche">${I.chercher}<input class="saisie" type="search" placeholder="${o.mots.cherche}" aria-label="${o.mots.cherche}"></label><div class="segments co-filtres" role="group" aria-label="Filtrer"></div>${o.choix ? `<select class="saisie co-choix" aria-label="${o.choix.nom}"><option value="">${o.choix.tous}</option>${o.choix.valeurs.map((v) => `<option value="${v[0]}">${ech(v[1])}</option>`).join('')}</select>` : ''}</div>`);
      const cadre = C.creer(`<div class="co co--${o.cle}"></div>`);
      el.appendChild(barre);
      el.appendChild(cadre);
      barre.querySelector('input').addEventListener('input', (x) => { texte = C.plat(x.target.value); dessiner(); });
      if (o.choix) barre.querySelector('select').addEventListener('change', (x) => { choix = x.target.value; dessiner(); });
      function dessiner() {
        const tout = o.trier ? o.trier(c.lire()) : c.lire();
        const f = barre.querySelector('.co-filtres');
        f.innerHTML = '';
        [['tout', 'Tout', () => true]].concat(o.filtres, [['revoir', 'À traduire', (x) => c.aRevoir(x).length > 0]]).forEach((x) => {
          const n = tout.filter(x[2]).length;
          if (x[0] !== 'tout' && !n && filtre !== x[0]) return;
          const b = C.creer(`<button type="button" aria-pressed="${filtre === x[0]}">${x[1]} <span class="compte">${n}</span></button>`);
          b.addEventListener('click', () => { filtre = x[0]; dessiner(); });
          f.appendChild(b);
          if (filtre === x[0]) garde = x[2];
        });
        const vus = tout.filter((x) => garde(x) && (!choix || x[o.choix.cle] === choix) && (!texte || C.plat(L.map((l) => ['titre', 'texte', 'etiquette', 'contrat', 'lieu'].map((k) => (x[l] || {})[k] || '').join(' ')).join(' ')).indexOf(texte) !== -1));
        cadre.innerHTML = '';
        if (!vus.length) {
          cadre.appendChild(T.vide(tout.length ? { icone: 'recherche', titre: 'Rien ne correspond', texte: 'Changez de filtre ou essayez un autre mot' } : { icone: o.icone, titre: o.mots.vide, texte: o.mots.videTexte, action: T.peut('modifier') ? C.creer(`<a class="bt bt--plein" href="#/${o.cle}/${o.route}">${I.plus}${o.mots.nouveau}</a>`) : null }));
          return;
        }
        const triable = o.ordre && vus.length === tout.length && vus.length > 1 && T.peut('modifier');
        const tete = C.creer(`<div class="co-tete mono" aria-hidden="true">${o.colonnes.map((k) => `<span class="co-${k[0]}">${k[1]}</span>`).join('')}<span></span></div>`);
        const ul = C.creer('<ul class="co-liste"></ul>');
        vus.forEach((x) => {
          const l = o.ligne(x, c);
          const li = C.creer(`<li class="co-ligne ${triable ? 'co-ligne--triable' : ''}" data-id="${ech(x.id)}">${triable ? `<button type="button" class="pl-poignee" aria-label="Déplacer ${ech(c.nom(x))}, flèches haut et bas">${I.poignee}</button>` : ''}${o.colonnes.map((k) => `<span class="co-${k[0]}">${l[k[0]] || ''}</span>`).join('')}<button type="button" class="bt bt--icone bt--nu pl-plus" aria-label="Autres actions sur ${ech(c.nom(x))}">${I.points}</button></li>`);
          const plus = li.querySelector('.pl-plus');
          plus.addEventListener('click', () => T.menu(plus, menu(x, dessiner)));
          ul.appendChild(li);
        });
        cadre.appendChild(tete);
        cadre.appendChild(ul);
        if (triable) C.reordonner(ul, { items: '.co-ligne', poignee: '.pl-poignee', nom: (li) => c.nom(c.trouver(li.dataset.id)), sur: () => {
          const ids = Array.prototype.map.call(ul.children, (y) => y.dataset.id), m = c.lire();
          m.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
          c.ecrireListe(m, 'Ordre modifié : ' + o.mots.titre);
        } });
      }
      let garde = () => true, attente = 0;
      T.ecouter((m) => { if (m.sujet === 'visites' || m.sujet === 'journal') return; clearTimeout(attente); attente = setTimeout(() => { if (el.isConnected && !cadre.querySelector('.est-portee')) dessiner(); }, 240); });
      dessiner();
    };
    function menu(x, apres) {
      return [{ texte: 'Modifier', icone: 'crayon', faire: () => T.aller('#/' + o.cle + '/' + x.id) }].concat(o.menu(x, c, apres), [
        { texte: 'Dupliquer', icone: 'copie', droit: 'modifier', faire: () => { const n = c.dupliquer(x.id); T.aller('#/' + o.cle + '/' + n.id); T.message('Copie créée en brouillon'); } },
        '-', { texte: 'Supprimer', icone: 'corbeille', danger: true, droit: 'supprimer', faire: () => { if (T.route().params.length) T.aller('#/' + o.cle); c.supprimer(x.id, T.route().params.length ? null : apres); } }
      ]);
    }

    /* Éditeur */
    c.monterEditeur = function (el, id) {
      let neuf = id === o.route;
      let x = neuf ? o.modele() : c.trouver(id);
      if (!x) { el.appendChild(T.vide({ icone: o.icone, titre: o.mots.absent, texte: 'Le lien est ancien, ou la suppression est récente', action: C.creer(`<a class="bt bt--plein" href="#/${o.cle}">${o.mots.retour}</a>`) })); return null; }
      const h = histoires[x.id] = histoires[x.id] || C.Historique();
      const espace = o.cle + '/' + x.id;
      const vue = C.creer(`<div class="ed">
        <div class="pe-barre">
          <a class="bt bt--icone bt--nu" href="#/${o.cle}" aria-label="${o.mots.retour}" data-bulle="${o.mots.retour}">${I.gauche}</a>
          <h1 class="ed-nom coupe"></h1><span class="pe-etat ed-etats"></span><div class="pe-milieu"></div>
          <div class="pe-fin"><button type="button" class="bt bt--icone bt--nu" data-role="annuler" data-bulle="Annuler, Ctrl Z" aria-label="Annuler">${I.annuler}</button><button type="button" class="bt bt--icone bt--nu" data-role="retablir" data-bulle="Rétablir, Ctrl Maj Z" aria-label="Rétablir">${I.retablir}</button><button type="button" class="bt bt--icone bt--nu" data-role="plus" aria-label="Autres actions">${I.points}</button></div>
        </div>
        <div class="ed-corps"><div class="ed-form" data-guide="${o.cle}-formulaire"></div>
          <div class="ed-apercu"><div class="ed-apercu__barre"></div><div class="ed-apercu__zone"></div></div></div>
        <div class="pe-bascule segments" role="group" aria-label="Affichage"><button type="button" data-cote="volet" aria-pressed="true">Texte</button><button type="button" data-cote="scene" aria-pressed="false">Aperçu</button></div></div>`);
      el.appendChild(vue);
      const q = (s) => vue.querySelector(s), form = q('.ed-form');
      const courant = () => (neuf ? x : c.trouver(x.id) || x);

      /* aperçus */
      const extraits = o.apercus.map((a) => {
        const f = C.creer('<figure class="ed-extrait"><figcaption class="mono"></figcaption></figure>');
        const ex = new C.Extrait({ page: a.page, titre: 'Aperçu, ' + a.nom(x), appareil: 'ordinateur', contenu: (doc, l) => { const y = courant(); f.firstElementChild.textContent = a.nom(y); return a.contenu(doc, l, y); } });
        f.appendChild(ex.el);
        q('.ed-apercu__zone').appendChild(f);
        return ex;
      });
      const pilote = { appareil: innerWidth < 720 ? 'telephone' : 'ordinateur', theme: extraits[0].theme, regler(a) { pilote.appareil = a; extraits.forEach((ex) => ex.regler(a)); }, poserTheme(t) { pilote.theme = t; extraits.forEach((ex) => ex.poserTheme(t)); } };
      pilote.regler(pilote.appareil);
      q('.pe-milieu').appendChild(C.commandesCadre(pilote));
      let minuteur = 0;
      const apercu = (vite) => { clearTimeout(minuteur); minuteur = setTimeout(() => extraits.forEach((ex) => ex.maj()), vite ? 0 : 90); };

      /* écriture : le premier geste crée l'élément, avec sa propre adresse */
      function naitre() {
        neuf = false;
        c.ajouter(x);
        history.replaceState(null, '', '#/' + o.cle + '/' + x.id);
      }
      function ecrire(chemin, valeur, fusion) {
        if (!T.peut('modifier')) return;
        if (neuf) naitre(); else assurer();
        h.ecrire([o.cle, { id: x.id }].concat(chemin), valeur, { fusion: fusion || null, repere: chemin.join('/') });
        C.dater(espace);
        apercu();
        suivre();
      }
      const origine = (C.donnees[o.cle] || []).filter((y) => y.id === x.id)[0] || null;
      const f = {
        x: courant, ecrire: ecrire, collection: c, redessiner: () => dessiner(),
        lire: (l, cle) => (courant()[l] || {})[cle] || '',
        texte(cle, libelle, opt) {
          opt = opt || {};
          const paire = () => ({ fr: f.lire('fr', cle), en: f.lire('en', cle) }), dep = origine ? { fr: (origine.fr || {})[cle] || '', en: (origine.en || {})[cle] || '' } : null;
          return C.champBilingue({
            libelle: libelle, riche: opt.riche !== false, sansForme: opt.sansForme, lignes: opt.lignes, aide: opt.aide, exemple: opt.exemple, valeurs: paire(), compteur: opt.compteur,
            sur(l, v) { C.traductions.avant(espace, cle, l, paire(), dep); ecrire([l, cle], v, cle + '/' + l); if (opt.sur) opt.sur(l, v); },
            etat: () => (opt.facultatif && !(paire().fr || paire().en) ? null : C.traductions.etat(espace, cle, paire(), dep)),
            revue: () => { C.traductions.revue(espace, cle, paire()); suivre(); }, surSortie: () => h.clore()
          });
        },
        bloc(titre, noeuds, guide) { const s = C.creer(`<section class="ed-bloc" ${guide ? `data-guide="${guide}"` : ''}>${titre ? `<h2 class="ap-bloc__titre">${titre}</h2>` : ''}</section>`); noeuds.forEach((n) => { if (n) s.appendChild(n.el || n); }); form.appendChild(s); return s; }
      };
      function dessiner() { const y = form.scrollTop; form.innerHTML = ''; o.formulaire(f); form.scrollTop = y; }
      function suivre() {
        const y = courant(), a = C.brut((y[T.langue] || y.fr || {}).titre || '') || (neuf ? o.mots.nouveau : c.nom(y));
        q('.ed-nom').textContent = a;
        q('.ed-etats').innerHTML = neuf ? '' : c.etats(y).map((b) => String(T.badge(b[0], b[1]))).join('');
        q('[data-role=annuler]').disabled = !h.peutAnnuler;
        q('[data-role=retablir]').disabled = !h.peutRetablir;
      }
      function defaire(sens) {
        if (document.querySelector('dialog[open]')) return;
        if (document.activeElement && form.contains(document.activeElement)) document.activeElement.blur();
        if (!h[sens]()) return;
        dessiner(); apercu(); suivre();
      }
      q('[data-role=annuler]').addEventListener('click', () => defaire('annuler'));
      q('[data-role=retablir]').addEventListener('click', () => defaire('retablir'));
      const debrancher = C.raccourcis(document, { annuler: () => defaire('annuler'), retablir: () => defaire('retablir') });
      const plus = q('[data-role=plus]');
      plus.addEventListener('click', () => T.menu(plus, neuf ? [{ texte: 'Voir la page du site', icone: 'externe', faire: () => window.open('../' + (T.langue === 'fr' ? 'fr/' : '') + o.page, '_blank') }]
        : menu(courant(), () => { dessiner(); apercu(); suivre(); }).slice(1).concat([{ texte: 'Voir la page du site', icone: 'externe', faire: () => window.open('../' + (T.langue === 'fr' ? 'fr/' : '') + o.page + '#' + x.id, '_blank') }])));
      const montrer = (cote) => { vue.dataset.cote = cote; vue.querySelectorAll('.pe-bascule [data-cote]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cote === cote)); if (cote === 'scene') apercu(true); };
      vue.querySelectorAll('.pe-bascule [data-cote]').forEach((b) => b.addEventListener('click', () => montrer(b.dataset.cote)));
      montrer('volet');
      let ext = 0;
      T.ecouter((m) => {
        if (m.sujet === 'enligne') { suivre(); return; }
        if (m.sujet !== 'travail' || !C.ailleurs()) return;
        clearTimeout(ext);
        ext = setTimeout(() => { if (!vue.isConnected || neuf) return; if (!c.trouver(x.id)) { T.aller('#/' + o.cle); return; } if (!form.contains(document.activeElement)) dessiner(); apercu(); suivre(); }, 120);
      });
      dessiner(); suivre(); apercu(true);
      if (neuf) { const s = form.querySelector('.ct-saisie'); if (s) setTimeout(() => s.focus({ preventScroll: true }), 80); }
      return {
        langue(l) { extraits.forEach((ex) => { ex.langue = l === 'en' ? 'en' : 'fr'; ex.maj(); }); suivre(); },
        quitter() {
          clearTimeout(minuteur); debrancher(); h.clore(); extraits.forEach((ex) => ex.detruire());
          /* une fiche restée sans aucun titre ne laisse pas de trace */
          const y = !neuf && c.trouver(x.id);
          if (y && !C.brut((y.fr || {}).titre || '') && !C.brut((y.en || {}).titre || '')) { c.ecrireListe(c.lire().filter((z) => z.id !== x.id)); delete histoires[x.id]; }
        }
      };
    };

    /* Vue de la coquille */
    let ouvert = null;
    T.vue(o.cle, {
      titre: o.mots.titre,
      get pleine() { return T.route().params.length > 0; },
      monter(el, params) {
        return C.pret.then(() => {
          if (!el.isConnected) return;
          if (!params.length) { c.monterListe(el); return; }
          if (params[0] === o.route && !T.peut('modifier')) { el.appendChild(T.vide({ icone: 'cadenas', titre: 'Création réservée', texte: 'Votre rôle permet de consulter, pas de créer', action: C.creer(`<a class="bt" href="#/${o.cle}">${o.mots.retour}</a>`) })); return; }
          ouvert = c.monterEditeur(el, params[0]);
        });
      },
      langue(l) { if (ouvert && ouvert.langue) ouvert.langue(l); },
      quitter() { const x = ouvert; ouvert = null; if (x && x.quitter) x.quitter(); }
    });
    return c;
  };

  /* Choix parmi quelques valeurs, avec les flèches du clavier. o : { libelle, valeurs: [[v, nom, detail, icone]], valeur, sur(v), cartes } */
  C.choixUnique = function (o) {
    const el = C.creer(`<div class="ct-champ">${o.libelle ? `<div class="ct-champ__tete"><span class="ct-champ__nom">${o.libelle}</span></div>` : ''}<div class="${o.cartes ? 'as-statuts ed-cartes' : 'segments ed-segments'}" role="radiogroup" aria-label="${o.nom || o.libelle}">${o.valeurs.map((v) => (o.cartes ? `<button type="button" class="as-statut" role="radio" data-droit="modifier" data-v="${v[0]}">${v[3] || ''}<span><strong>${v[1]}</strong><small>${v[2]}</small></span></button>` : `<button type="button" role="radio" data-droit="modifier" data-v="${v[0]}">${v[1]}</button>`)).join('')}</div></div>`);
    const l = Array.prototype.slice.call(el.querySelectorAll('[data-v]'));
    const marquer = (v) => l.forEach((b) => { const oui = b.dataset.v === v; b.setAttribute('aria-checked', oui); if (!o.cartes) b.setAttribute('aria-pressed', oui); b.tabIndex = oui ? 0 : -1; });
    l.forEach((b, i) => {
      b.addEventListener('click', () => { marquer(b.dataset.v); o.sur(b.dataset.v); });
      b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = l[(i + d + l.length) % l.length]; n.focus(); n.click(); });
    });
    marquer(o.valeur);
    if (!l.some((b) => b.tabIndex === 0)) l[0].tabIndex = 0;
    return { el: el, poser: marquer };
  };
})();
