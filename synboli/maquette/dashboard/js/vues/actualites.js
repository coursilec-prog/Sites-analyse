/* Synboli, tableau de bord : actualités, dans le registre de news.html et sur l'accueil
   #/actualites   #/actualites/nouvelle   #/actualites/<id> */
(function () {
  'use strict';
  const T = window.Tableau, M = window.Magasin, C = window.Contenus;
  const ech = M.echapper, I = C.icones, L = C.LANGUES;
  /* nom dans le tableau de bord, étiquette affichée sur le site quand rien d'autre n'est écrit */
  const TYPES = [
    ['company', 'Société et équipe', { fr: 'Société', en: 'Company' }], ['lab', 'Laboratoire', { fr: 'Laboratoire', en: 'Lab' }], ['recognition', 'Distinctions', { fr: 'Distinctions', en: 'Recognition' }],
    ['funding', 'Financement', { fr: 'Financement', en: 'Funding' }], ['events', 'Événements et médias', { fr: 'Événement', en: 'Event' }]
  ];
  const type = (id) => TYPES.filter((t) => t[0] === id)[0] || TYPES[0];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const deux = (n) => String(n).padStart(2, '0');
  const aujourdhui = () => { const d = new Date(); return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); };
  const rang = (a) => { const d = String(a.date || ''); return d.length === 4 ? d + '-06-30' : d.length === 7 ? d + '-31' : d.slice(0, 10); };
  const trier = (l) => l.map((a, i) => [a, i]).sort((x, y) => (rang(x[0]) === rang(y[0]) ? x[1] - y[1] : rang(x[0]) < rang(y[0]) ? 1 : -1)).map((x) => x[0]);
  const futur = (a) => a.statut === 'programme' && a.publication && new Date(a.publication).getTime() > Date.now();
  const visible = (a) => (a.statut || 'publie') === 'publie' || (a.statut === 'programme' && !!a.publication && !futur(a));

  /* date affichée comme sur le site, au jour, au mois ou à l'année */
  function dateSite(v, l) {
    const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(String(v || ''));
    if (!m) return '';
    if (!m[2]) return m[1];
    const t = new Intl.DateTimeFormat(l === 'fr' ? 'fr-FR' : 'en-GB', m[3] ? { day: 'numeric', month: 'long', year: 'numeric' } : { month: 'long', year: 'numeric' }).format(new Date(+m[1], +m[2] - 1, +(m[3] || 1)));
    return l === 'fr' ? t.replace(/^1 /, '1er ') : t;
  }
  const externe = (h) => /^https?:/i.test(h);
  function lienPropre(v) {
    v = String(v || '').trim();
    if (!v || /^(https?:\/\/|mailto:|#)/i.test(v)) return v;
    const page = v.replace(/^\/+/, '').replace(/^(fr\/)/, '');
    if (/^[\w-]+\.html([?#].*)?$/.test(page)) return page;
    if (/^(www\.)?[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(v)) return 'https://' + v;
    return v;
  }
  const lienBon = (v) => !v || /^(https?:\/\/[^\s"<>]+\.[^\s"<>]+|mailto:[^\s@]+@[^\s@]+|#[\w-]+|[\w./-]+(\?[^\s"<>]*)?(#[^\s"<>]*)?)$/i.test(v);
  const texteLien = (a, l) => ((a[l] || {}).lienTexte) || (externe(a.lien) ? a.lien.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0] : l === 'fr' ? 'Lire la suite' : 'Read more');
  const sansLien = (h) => M.nettoyer(h || '').replace(/<\/?a(\s[^>]*)?>/gi, '');
  const etiquette = (a, l) => (a[l] || {}).etiquette || type(a.type)[2][l];

  /* rendu dans le registre : le vrai balisage de news.html, avec l'année au dessus */
  function registre(doc, l, a) {
    const modeles = Array.prototype.slice.call(doc.querySelectorAll('.actu')), t = a[l] || {};
    const section = doc.querySelector('.actus-annee').cloneNode(true), li = modeles[0].cloneNode(true);
    const lien = li.querySelector('.actu__source'), voulu = a.lien ? modeles.filter((m) => { const x = m.querySelector('.actu__source'); return x && externe(x.getAttribute('href')) === externe(a.lien); })[0] : null;
    section.querySelector('.actus-annee__titre').textContent = String(a.date || '').slice(0, 4);
    const compte = section.querySelector('.actus-annee__compte');
    if (compte) compte.remove();
    li.classList.toggle('actu--forte', !!a.forte);
    li.querySelector('.actu__date').textContent = dateSite(a.date, l);
    li.querySelector('.actu__type').textContent = etiquette(a, l);
    li.querySelector('.actu__titre').innerHTML = sansLien(t.titre) || (l === 'fr' ? 'Titre de l’actualité' : 'News title');
    const p = li.querySelector('.actu__texte');
    if (C.brut(t.texte || '')) p.innerHTML = M.nettoyer(t.texte); else p.remove();
    if (!voulu) { if (lien) lien.remove(); }
    else {
      const n = voulu.querySelector('.actu__source').cloneNode(true), icone = n.querySelector('svg');
      n.textContent = texteLien(a, l);
      if (icone) n.appendChild(icone);
      if (lien) lien.replaceWith(n); else li.appendChild(n);
    }
    const ul = section.querySelector('.actus-liste');
    ul.innerHTML = '';
    ul.appendChild(li);
    return '<div class="section actus-registre" style="padding-block:0 40px"><div class="conteneur conteneur--large">' + section.outerHTML + '</div></div>';
  }
  /* rendu sur l'accueil : les trois plus récentes, avec celle ci si elle en fait partie */
  function troisPremieres(a) { return trier([a].concat(collection.lire().filter((x) => x.id !== a.id && visible(x)))).slice(0, 3); }
  function accueil(doc, l, a) {
    const ul = doc.querySelector('.actus-bandeau').cloneNode(true), modele = ul.querySelector('li').cloneNode(true);
    let trois = troisPremieres(a);
    if (trois.indexOf(a) === -1) trois = [a];
    ul.innerHTML = '';
    trois.forEach((x) => {
      const li = modele.cloneNode(true), t = x[l] || {};
      li.querySelectorAll('[data-revele]').forEach((e) => e.removeAttribute('data-revele'));
      li.querySelector('.actu__date').textContent = dateSite(x.date, l);
      li.querySelector('.actu__type').textContent = etiquette(x, l);
      li.querySelector('.actu__titre').innerHTML = sansLien(t.titre) || (l === 'fr' ? 'Titre de l’actualité' : 'News title');
      li.querySelector('.actu__texte').innerHTML = sansLien(t.texte);
      ul.appendChild(li);
    });
    return '<div class="conteneur conteneur--large" style="padding-block:28px 40px">' + ul.outerHTML + '</div>';
  }

  /* Date au jour, au mois ou à l'année : laisser le jour ou le mois vide suffit */
  function champDate(f) {
    const v = () => String(f.x().date || '').split('-');
    const p = v(), an = new Date().getFullYear();
    const el = C.creer(`<div class="ct-champ ed-date" role="group" aria-label="Date affichée"><div class="ct-champ__tete"><span class="ct-champ__nom">Date affichée</span></div>
      <div class="ed-date__corps"><select class="saisie" data-droit="modifier" aria-label="Jour"><option value="">Sans jour</option>${Array.from({ length: 31 }, (x, i) => `<option value="${deux(i + 1)}">${i + 1}</option>`).join('')}</select>
      <select class="saisie" data-droit="modifier" aria-label="Mois"><option value="">Sans mois</option>${MOIS.map((m, i) => `<option value="${deux(i + 1)}">${m}</option>`).join('')}</select>
      <input class="saisie" data-droit="modifier" type="number" inputmode="numeric" min="2020" max="${an + 5}" aria-label="Année"></div></div>`);
    const jour = el.querySelectorAll('select')[0], mois = el.querySelectorAll('select')[1], annee = el.querySelector('input');
    annee.value = p[0] || an; mois.value = p[1] || ''; jour.value = p[2] || '';
    const garder = () => { jour.disabled = !mois.value || !T.peut('modifier'); };
    garder();
    function ecrire() {
      if (!/^20\d\d$/.test(annee.value)) return;
      garder();
      if (!mois.value) jour.value = '';
      if (jour.value && mois.value) { const max = new Date(+annee.value, +mois.value, 0).getDate(); if (+jour.value > max) jour.value = deux(max); }
      f.ecrire(['date'], [annee.value, mois.value, mois.value && jour.value].filter(Boolean).join('-'), 'date');
    }
    [jour, mois].forEach((x) => x.addEventListener('change', ecrire));
    annee.addEventListener('input', ecrire);
    return el;
  }

  function champLien(f) {
    const id = 'lien-' + f.x().id;
    const el = C.creer(`<div class="ct-champ"><div class="ct-champ__tete"><label class="ct-champ__nom" for="${id}">Lien</label><span class="ct-champ__etat"></span><span class="ct-champ__outils"><a class="ct-outil" target="_blank" rel="noopener" title="Ouvrir ce lien" aria-label="Ouvrir ce lien">${I.dehors}</a></span></div>
      <input class="ct-saisie" id="${id}" type="text" inputmode="url" spellcheck="false" autocomplete="off" autocapitalize="off" data-droit="modifier" list="${id}-pages" placeholder="Adresse web, ou page du site">
      <datalist id="${id}-pages">${C.donnees.pages.filter((p) => p.id !== '404').map((p) => `<option value="${ech(p.chemin)}">${ech(C.brut(p.titre.fr))}</option>`).join('')}</datalist></div>`);
    const s = el.querySelector('input'), etat = el.querySelector('.ct-champ__etat'), a = el.querySelector('a');
    s.value = f.x().lien || '';
    const suite = f.texte('lienTexte', 'Texte du lien', { sansForme: true, riche: false, facultatif: true, exemple: { fr: 'Nom du site ou de la source', en: 'Name of the site or source' } });
    function suivre() {
      const v = s.value.trim(), bon = lienBon(lienPropre(v));
      etat.innerHTML = bon ? '' : '<span class="ct-etiquette">Adresse incomplète</span>';
      a.hidden = !v || !bon;
      if (v && bon) a.href = externe(lienPropre(v)) ? lienPropre(v) : '../' + (T.langue === 'fr' ? 'fr/' : '') + lienPropre(v);
      suite.el.hidden = !v;
    }
    s.addEventListener('input', () => { const v = lienPropre(s.value); if (lienBon(v)) f.ecrire(['lien'], v || null, 'lien'); suivre(); });
    s.addEventListener('blur', () => { const v = lienPropre(s.value); if (lienBon(v)) s.value = v; suivre(); });
    suivre();
    const boite = C.creer('<div class="pile"></div>');
    boite.appendChild(el);
    boite.appendChild(suite.el);
    return boite;
  }

  /* Publiée, programmée ou brouillon ; l'heure est celle du poste de travail */
  function champStatut(f) {
    const boite = C.creer('<div class="pile"></div>');
    const quand = C.creer(`<div class="ed-quand"><label class="ct-champ"><span class="ct-champ__nom">Jour de parution</span><input class="saisie" type="date" data-droit="modifier"></label><label class="ct-champ"><span class="ct-champ__nom">Heure</span><input class="saisie" type="time" data-droit="modifier"></label><p class="ct-aide"></p></div>`);
    const jour = quand.querySelector('[type=date]'), heure = quand.querySelector('[type=time]'), aide = quand.querySelector('.ct-aide');
    function lire() {
      const d = f.x().publication ? new Date(f.x().publication) : null;
      if (d) { jour.value = d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); heure.value = deux(d.getHours()) + ':' + deux(d.getMinutes()); }
      quand.hidden = f.x().statut !== 'programme';
      aide.textContent = !d ? '' : d.getTime() <= Date.now() ? 'Cette date est passée, l’actualité paraît dès la mise en ligne' : 'Mettez en ligne dès maintenant : l’actualité paraîtra seule le ' + T.date(d.toISOString(), 'complet');
    }
    const ecrire = () => { if (!jour.value || !heure.value) return; const d = new Date(jour.value + 'T' + heure.value + ':00'); if (isNaN(d)) return; f.ecrire(['publication'], d.toISOString(), 'publication'); lire(); };
    [jour, heure].forEach((x) => x.addEventListener('change', ecrire));
    boite.appendChild(C.choixUnique({
      nom: 'État de l’actualité', cartes: true, valeur: f.x().statut || 'publie',
      valeurs: [['publie', 'Publiée', 'Visible dès la mise en ligne', I.globe], ['programme', 'Programmée', 'Paraît seule à la date choisie', I.horloge], ['brouillon', 'Brouillon', 'Jamais visible sur le site', I.crayon]],
      sur(v) {
        if (v === 'programme' && !f.x().publication) { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); f.ecrire(['publication'], d.toISOString()); }
        f.ecrire(['statut'], v);
        lire();
      }
    }).el);
    boite.appendChild(quand);
    lire();
    return boite;
  }

  const collection = C.Collection({
    cle: 'actualites', page: 'news.html', icone: 'actualites', genre: 'f', route: 'nouvelle', champs: ['titre', 'texte', 'etiquette', 'lienTexte'],
    mots: { titre: 'Actualités', texte: 'Toutes les actualités du site, les trois plus récentes paraissent aussi sur l’accueil', nouveau: 'Nouvelle actualité', un: 'Actualité', sans: 'Actualité sans titre', cherche: 'Rechercher une actualité', vide: 'Aucune actualité', videTexte: 'Écrivez la première, en français et en anglais', absent: 'Cette actualité n’existe pas', retour: 'Toutes les actualités' },
    modele: () => ({ id: M.id('actu'), date: aujourdhui(), type: 'company', statut: 'brouillon', fr: { titre: '', texte: '' }, en: { titre: '', texte: '' } }),
    etat: (x, p) => (x.statut === 'brouillon' ? ['Brouillon', 'attente', 'brouillon'] : futur(x) ? ['Programmée', 'acier', 'programme'] : p && visible(p) ? ['En ligne', 'vert', 'ligne'] : ['Publiée', 'neutre', 'ligne']),
    choix: { cle: 'type', nom: 'Type d’actualité', tous: 'Tous les types', valeurs: TYPES.map((t) => [t[0], t[1]]) },
    filtres: [['ligne', 'Publiées', (x) => visible(x)], ['programme', 'Programmées', futur], ['brouillon', 'Brouillons', (x) => x.statut === 'brouillon']],
    colonnes: [['date', 'Date'], ['titre', 'Titre'], ['type', 'Type'], ['langues', 'Langues'], ['etat', 'État']],
    trier: trier,
    ligne: (x, c) => ({
      date: `<time datetime="${ech(x.date || '')}">${T.date(x.date, 'court')}</time>`,
      titre: `<a class="co-lien" href="#/actualites/${encodeURIComponent(x.id)}"><span class="co-nom">${ech(c.nom(x))}</span><span class="co-detail coupe">${ech(C.brut((x.fr || {}).texte || (x.en || {}).texte || ''))}</span></a>`,
      type: `${ech(type(x.type)[1])}${x.forte ? '<span class="co-forte" data-bulle="Mise en avant sur la page Actualités">Mise en avant</span>' : ''}`,
      langues: c.langues(x),
      etat: c.etats(x).map((e) => String(T.badge(e[0], e[1]))).join('') + (futur(x) ? `<span class="co-quand">${T.date(x.publication, 'complet')}</span>` : '')
    }),
    menu: (x, c, apres) => [
      { texte: x.statut === 'brouillon' ? 'Publier' : 'Repasser en brouillon', icone: x.statut === 'brouillon' ? 'globe' : 'oeil-barre', droit: 'modifier', faire: () => { const avant = x.statut || 'publie', v = x.statut === 'brouillon' ? 'publie' : 'brouillon'; c.changer(x.id, { statut: v }, (v === 'publie' ? 'Actualité publiée : ' : 'Actualité en brouillon : ') + c.nom(x)); apres(); T.message(v === 'publie' ? 'Actualité publiée, visible à la prochaine mise en ligne' : 'Actualité en brouillon, retirée à la prochaine mise en ligne', { annuler: () => { c.changer(x.id, { statut: avant }); apres(); } }); } },
      { texte: x.forte ? 'Ne plus mettre en avant' : 'Mettre en avant', icone: 'etoile', droit: 'modifier', faire: () => { c.changer(x.id, { forte: x.forte ? undefined : true }); apres(); } }
    ],
    formulaire(f) {
      const x = f.x();
      f.bloc('', [
        f.texte('titre', 'Titre', { sansForme: true, exemple: { fr: 'Ce qui s’est passé, en une ligne', en: 'What happened, in one line' } }),
        f.texte('texte', 'Texte', { exemple: { fr: 'Une ou deux phrases, avec les faits', en: 'One or two sentences, with the facts' }, facultatif: true })
      ]);
      const etiq = f.texte('etiquette', 'Étiquette', { sansForme: true, riche: false, facultatif: true, exemple: type(x.type)[2], aide: 'Laissez vide pour reprendre l’étiquette du type' });
      const sType = C.creer(`<label class="ct-champ"><span class="ct-champ__tete"><span class="ct-champ__nom">Type</span></span><select class="saisie" data-droit="modifier">${TYPES.map((t) => `<option value="${t[0]}">${t[1]}</option>`).join('')}</select></label>`);
      const sel = sType.querySelector('select');
      sel.value = type(x.type)[0];
      sel.addEventListener('change', () => {
        /* une étiquette reprise du type précédent suit le nouveau type */
        const avant = type(f.x().type)[2];
        const meme = L.every((l) => !f.lire(l, 'etiquette') || f.lire(l, 'etiquette') === avant[l]);
        f.ecrire(['type'], sel.value);
        if (meme) L.forEach((l) => { if (f.lire(l, 'etiquette')) f.ecrire([l, 'etiquette'], null); });
        f.redessiner();
      });
      const deuxCols = C.creer('<div class="ed-deux"></div>');
      deuxCols.append(champDate(f), sType);
      const forte = C.creer('<div class="ed-ligne"><span><span class="ct-champ__nom">Mettre en avant</span><small class="pale">Titre plus grand et pastille de couleur sur la page Actualités</small></span><button type="button" class="bascule" role="switch" data-droit="modifier" aria-label="Mettre en avant"><span></span></button></div>');
      const b = forte.querySelector('button');
      b.setAttribute('aria-checked', !!x.forte);
      b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', v); f.ecrire(['forte'], v || null); });
      f.bloc('Classement', [deuxCols, etiq, forte]);
      f.bloc('Source', [champLien(f)]);
      f.bloc('Publication', [champStatut(f)], 'actualites-statut');
    },
    apercus: [
      { nom: () => 'Page Actualités', page: 'news.html', contenu: registre },
      { nom: (x) => (troisPremieres(x).indexOf(x) === -1 ? 'Accueil, absente car trois actualités sont plus récentes' : 'Accueil, trois dernières actualités'), page: 'index.html', contenu: accueil }
    ]
  });
  C.actualites = collection;
})();
