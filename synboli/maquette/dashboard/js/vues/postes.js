/* Synboli, tableau de bord : postes, dans le tableau de careers.html et sur l'accueil
   #/postes   #/postes/nouveau   #/postes/<id> */
(function () {
  'use strict';
  const T = window.Tableau, M = window.Magasin, C = window.Contenus;
  const ech = M.echapper, I = C.icones, L = C.LANGUES;
  const EQUIPES = [['chimie', 'Chimie des polymères', { fr: 'Chimie des polymères', en: 'Polymer chemistry' }], ['ia', 'IA', { fr: 'IA', en: 'AI' }], ['business', 'Commercial', { fr: 'Commercial', en: 'Business' }]];
  const equipe = (id) => EQUIPES.filter((e) => e[0] === id)[0] || EQUIPES[0];
  const CONTRATS = [['Temps plein', 'Full time'], ['CDI', 'Permanent'], ['CDD', 'Fixed term'], ['Stage', 'Internship'], ['Alternance', 'Work study'], ['Thèse', 'PhD']];
  const sansLien = (h) => M.nettoyer(h || '').replace(/<\/?a(\s[^>]*)?>/gi, '');

  const candidatures = (id) => M.liste('demandes').filter((d) => d.source === 'candidature' && d.details && d.details.reference === id);

  /* rendu : la ligne de careers.html, ouverte, avec son vrai balisage */
  function fiche(doc, l, x) {
    const modele = doc.querySelector('.car-postes > li').cloneNode(true), t = x[l] || {};
    const lieu = t.lieu || '', debut = t.debut || '', valeurs = [equipe(x.equipe)[2][l], t.contrat || '', lieu || debut];
    /* comme sur le site : une valeur courte déjà employée reprend le libellé long de sa fiche d'origine */
    const longs = {};
    doc.querySelectorAll('.car-postes > li').forEach((li) => {
      const dd = li.querySelectorAll('dl dd');
      Array.prototype.forEach.call(li.querySelector('.poste__infos').children, (s, i) => { const s2 = s.cloneNode(true); s2.querySelectorAll('.visuellement-cache').forEach((n) => n.remove()); const k = i + '|' + s2.textContent.trim(); if (dd[i]) longs[k] = dd[i].textContent.trim(); });
    });
    const d = modele.querySelector('details');
    d.open = true;
    modele.querySelector('.poste__titre').innerHTML = sansLien(t.titre) || (l === 'fr' ? 'Intitulé du poste' : 'Job title');
    Array.prototype.forEach.call(modele.querySelector('.poste__infos').children, (s, i) => { s.textContent = valeurs[i]; });
    const corps = modele.querySelector('.car-poste__texte'), titre = corps.querySelector('.car-poste__etiquette');
    corps.innerHTML = '';
    const missions = (t.missions || []).map((m) => M.nettoyer(m)).filter((m) => C.brut(m));
    if (C.brut(t.texte || '') || missions.length) corps.appendChild(titre);
    if (C.brut(t.texte || '')) corps.insertAdjacentHTML('beforeend', '<p>' + M.nettoyer(t.texte) + '</p>');
    if (missions.length === 1) corps.insertAdjacentHTML('beforeend', '<p class="doux">' + missions[0] + '</p>');
    else if (missions.length) corps.insertAdjacentHTML('beforeend', '<ul class="liste-reperes doux">' + missions.map((m) => '<li>' + m + '</li>').join('') + '</ul>');
    const lignes = Array.prototype.slice.call(modele.querySelectorAll('.specs__ligne'));
    lignes.forEach((s, i) => { const dd = s.querySelector('dd'); dd.textContent = longs[i + '|' + valeurs[i]] || valeurs[i] || ''; s.hidden = !valeurs[i]; if (!valeurs[i]) s.remove(); });
    if (!lieu && debut && lignes[2]) lignes[2].querySelector('dt').textContent = l === 'fr' ? 'Début' : 'Start';
    if (lieu && debut && lignes[2]) { const s = lignes[2].cloneNode(true); s.querySelector('dt').textContent = l === 'fr' ? 'Début' : 'Start'; s.querySelector('dd').textContent = debut; lignes[2].after(s); }
    const entete = doc.querySelector('.postes__entete');
    return '<div class="section" style="padding-block:28px 40px"><div class="conteneur conteneur--large"><div class="car-tableau">' + (entete ? entete.outerHTML : '') + '<ul class="postes car-postes">' + modele.outerHTML + '</ul></div></div></div>';
  }

  /* Missions : une ligne par mission, dans les deux langues, à réordonner */
  function champMissions(f) {
    const el = C.creer(`<div class="ct-champ ed-missions" role="group" aria-label="Missions"><div class="ct-champ__tete"><span class="ct-champ__nom">Missions</span></div><ol></ol><div class="rang"><button type="button" class="bt bt--mini" data-droit="modifier">${I.plus}Ajouter une mission</button></div></div>`);
    const ol = el.querySelector('ol');
    const lire = () => { const fr = (f.lire('fr', 'missions') || []).slice(), en = (f.lire('en', 'missions') || []).slice(), n = Math.max(fr.length, en.length); return Array.from({ length: n }, (x, i) => ({ fr: fr[i] || '', en: en[i] || '' })); };
    const ecrire = (l, fusion) => L.forEach((k) => f.ecrire([k, 'missions'], l.map((m) => m[k]), fusion ? fusion + '/' + k : null));
    function dessiner() {
      ol.innerHTML = '';
      lire().forEach((m, i) => {
        const li = C.creer(`<li class="ed-mission"><button type="button" class="pl-poignee" data-droit="modifier" aria-label="Déplacer la mission ${i + 1}, flèches haut et bas">${I.poignee}</button><div class="ed-mission__champ"></div><button type="button" class="ct-outil" data-droit="modifier" aria-label="Retirer la mission ${i + 1}" title="Retirer">${I.croix}</button></li>`);
        const c = C.champBilingue({
          libelle: 'Mission ' + (i + 1), riche: true, sansForme: true, valeurs: m, exemple: { fr: 'Ce que la personne fera', en: 'What the person will do' },
          sur(l, v) { const t = lire(); t[i][l] = v; f.ecrire([l, 'missions'], t.map((y) => y[l]), 'missions/' + i + '/' + l); },
          etat: () => { const t = lire()[i]; return !t || !C.brut(t.fr) === !C.brut(t.en) ? null : { langue: C.brut(t.fr) ? 'en' : 'fr', manque: true }; }
        });
        li.querySelector('.ed-mission__champ').appendChild(c.el);
        li.lastElementChild.addEventListener('click', () => { const t = lire(), garde = t.splice(i, 1)[0]; ecrire(t); dessiner(); T.message('Mission retirée', { annuler: () => { const u = lire(); u.splice(i, 0, garde); ecrire(u); if (el.isConnected) dessiner(); } }); });
        ol.appendChild(li);
      });
      el.classList.toggle('est-vide', !ol.children.length);
    }
    el.querySelector('.bt').addEventListener('click', () => { const t = lire(); t.push({ fr: '', en: '' }); ecrire(t); dessiner(); const s = ol.lastElementChild.querySelector('.ct-saisie'); if (s) s.focus(); });
    C.reordonner(ol, { items: '.ed-mission', poignee: '.pl-poignee', nom: () => 'Mission', sur: (de, vers) => setTimeout(() => { const t = lire(); t.splice(vers, 0, t.splice(de, 1)[0]); ecrire(t); dessiner(); const p = ol.children[vers] && ol.children[vers].querySelector('.pl-poignee'); if (p) p.focus(); }, 230) });
    dessiner();
    return el;
  }

  function blocCandidatures(f) {
    const l = candidatures(f.x().id);
    if (!l.length) return C.creer('<p class="ct-aide">Les candidatures envoyées depuis la page Carrières pour ce poste apparaîtront ici</p>');
    return C.creer(`<ul class="ed-candidatures">${l.slice(0, 8).map((d) => `<li><a href="#/demandes/${encodeURIComponent(d.id)}"><span class="ed-candidatures__nom coupe">${ech(d.nom || 'Sans nom')}</span>${d.exemple ? String(T.badge('Exemple', 'exemple')) : ''}<span class="ed-candidatures__date">${T.date(d.date, 'relatif')}</span>${I.fleche}</a></li>`).join('')}</ul>`);
  }

  const collection = C.Collection({
    cle: 'postes', page: 'careers.html', icone: 'postes', genre: 'm', route: 'nouveau', champs: ['titre', 'texte', 'missions', 'contrat', 'lieu', 'debut'], ordre: true,
    mots: { titre: 'Postes', texte: 'Les postes de la page Carrières, dans leur ordre d’affichage ; les quatre premiers paraissent aussi sur l’accueil', nouveau: 'Nouveau poste', un: 'Poste', sans: 'Poste sans intitulé', cherche: 'Rechercher un poste', vide: 'Aucun poste', videTexte: 'La page Carrières invite alors à une candidature libre', absent: 'Ce poste n’existe pas', retour: 'Tous les postes' },
    modele: () => ({ id: M.id('poste'), equipe: 'chimie', statut: 'brouillon', fr: { titre: '', texte: '', missions: [], contrat: 'Temps plein', lieu: 'Mérignac', debut: '' }, en: { titre: '', texte: '', missions: [], contrat: 'Full time', lieu: 'Mérignac', debut: '' } }),
    etat: (x, p) => (x.statut === 'brouillon' ? ['Brouillon', 'attente', 'brouillon'] : x.statut === 'pourvu' ? ['Pourvu', 'neutre', 'pourvu'] : p && (p.statut || 'ouvert') === 'ouvert' ? ['Ouvert', 'vert', 'ouvert'] : ['Ouvert', 'neutre', 'ouvert']),
    choix: { cle: 'equipe', nom: 'Équipe', tous: 'Toutes les équipes', valeurs: EQUIPES.map((e) => [e[0], e[1]]) },
    filtres: [['ouvert', 'Ouverts', (x) => (x.statut || 'ouvert') === 'ouvert'], ['pourvu', 'Pourvus', (x) => x.statut === 'pourvu'], ['brouillon', 'Brouillons', (x) => x.statut === 'brouillon']],
    colonnes: [['titre', 'Intitulé'], ['type', 'Équipe'], ['candidatures', 'Candidatures'], ['langues', 'Langues'], ['etat', 'État']],
    ligne(x, c) {
      const n = candidatures(x.id).length, t = x.fr || {};
      return {
        titre: `<a class="co-lien" href="#/postes/${encodeURIComponent(x.id)}"><span class="co-nom">${ech(c.nom(x))}</span><span class="co-detail coupe">${ech([t.contrat, t.lieu || t.debut].filter(Boolean).map(C.brut).join(', '))}</span></a>`,
        type: ech(equipe(x.equipe)[1]), candidatures: n ? `<span class="mono co-nombre" data-n="${n}">${T.nombre(n)}</span>` : '<span class="pale">Aucune</span>',
        langues: c.langues(x), etat: c.etats(x).map((e) => String(T.badge(e[0], e[1]))).join('')
      };
    },
    menu: (x, c, apres) => {
      const poser = (v, m) => () => { const avant = x.statut || 'ouvert'; c.changer(x.id, { statut: v }, 'Poste ' + v + ' : ' + c.nom(x)); apres(); T.message(m, { annuler: () => { c.changer(x.id, { statut: avant }); apres(); } }); };
      return [
        (x.statut || 'ouvert') === 'ouvert' ? { texte: 'Marquer comme pourvu', icone: 'coche', droit: 'modifier', faire: poser('pourvu', 'Poste pourvu, retiré du site à la prochaine mise en ligne') } : { texte: 'Ouvrir le poste', icone: 'globe', droit: 'modifier', faire: poser('ouvert', 'Poste ouvert, visible à la prochaine mise en ligne') },
        x.statut !== 'brouillon' ? { texte: 'Repasser en brouillon', icone: 'oeil-barre', droit: 'modifier', faire: poser('brouillon', 'Poste en brouillon, retiré du site à la prochaine mise en ligne') } : null
      ].filter(Boolean);
    },
    formulaire(f) {
      const x = f.x();
      f.bloc('', [
        f.texte('titre', 'Intitulé', { sansForme: true, exemple: { fr: 'Ingénieur en formulation', en: 'Formulation engineer' } }),
        C.choixUnique({ libelle: 'Équipe', valeurs: EQUIPES.map((e) => [e[0], e[1]]), valeur: x.equipe, sur: (v) => f.ecrire(['equipe'], v) })
      ]);
      const contrat = f.texte('contrat', 'Contrat', { riche: false, exemple: { fr: 'Temps plein', en: 'Full time' } });
      const puces = C.creer(`<div class="as-noms__liste ed-contrats">${CONTRATS.map((c, i) => `<button type="button" class="as-nom" data-droit="modifier" data-i="${i}">${c[0]}</button>`).join('')}</div>`);
      puces.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b || b.disabled) return; const c = CONTRATS[b.dataset.i]; f.ecrire(['fr', 'contrat'], c[0]); f.ecrire(['en', 'contrat'], c[1]); contrat.poser('fr', c[0]); contrat.poser('en', c[1]); });
      f.bloc('Conditions', [contrat, puces, f.texte('lieu', 'Lieu', { riche: false, facultatif: true, exemple: { fr: 'Mérignac', en: 'Mérignac' } }), f.texte('debut', 'Début', { riche: false, facultatif: true, exemple: { fr: 'À partir de janvier 2027', en: 'From January 2027' }, aide: 'Facultatif, montré à la place du lieu dans le tableau quand le lieu est vide' })]);
      f.bloc('Le poste', [f.texte('texte', 'Présentation', { facultatif: true, exemple: { fr: 'La mission principale, en une phrase', en: 'The main mission, in one sentence' } }), champMissions(f)]);
      f.bloc('Publication', [C.choixUnique({
        nom: 'État du poste', cartes: true, valeur: x.statut || 'ouvert',
        valeurs: [['ouvert', 'Ouvert', 'Visible dès la mise en ligne', I.globe], ['pourvu', 'Pourvu', 'Retiré du site, gardé ici', I.coche], ['brouillon', 'Brouillon', 'Jamais visible sur le site', I.crayon]],
        sur: (v) => f.ecrire(['statut'], v)
      })]);
      f.bloc('Candidatures reçues', [blocCandidatures(f)]);
    },
    apercus: [{ nom: () => 'Page Carrières', page: 'careers.html', contenu: fiche }]
  });
  C.postes = collection;
})();
