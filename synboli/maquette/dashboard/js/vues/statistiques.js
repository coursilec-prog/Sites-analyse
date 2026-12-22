/* Synboli, tableau de bord : statistiques de visite (#/statistiques)

   1. Deux sources, jamais mélangées : visites d'exemple (js/exemples.js) ou visites réelles de ce navigateur (Magasin.visites)
      Les deux sont ramenées à la même forme : { t, visiteur, langue, theme, appareil, source, pays, pages: [], temps: [], duree, defi, demande, envois }
   2. Découpage en périodes et mesures
   3. Dessin : chiffres, courbe, parcours, pages, origine, audience, rythme
   4. Export CSV
   5. Vue */
(function () {
  'use strict';

  const T = window.Tableau, M = window.Magasin, h = T.h;
  const JOUR = 86400000;
  const PERIODES = [{ j: 7, nom: '7 jours' }, { j: 30, nom: '30 jours' }, { j: 90, nom: '90 jours' }, { j: 365, nom: '12 mois' }];
  const MESURES = {
    visites: { nom: 'Visites', icone: 'statistiques', serie: 'visites' },
    visiteurs: { nom: 'Visiteurs', icone: 'equipe', serie: 'visiteurs' },
    vues: { nom: 'Pages vues', icone: 'pages', serie: 'pages vues' },
    duree: { nom: 'Durée moyenne', icone: 'horloge', serie: 'durée par visite' },
    demandes: { nom: 'Demandes', icone: 'demandes', serie: 'demandes' }
  };
  const SOURCES = { recherche: 'Moteurs de recherche', direct: 'Accès direct', linkedin: 'LinkedIn', presse: 'Presse', partenaires: 'Partenaires', lettre: 'Newsletter' };
  const APPAREILS = { ordinateur: 'Ordinateur', telephone: 'Téléphone', tablette: 'Tablette' };
  const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const nomsPays = window.Intl && Intl.DisplayNames ? new Intl.DisplayNames(['fr'], { type: 'region' }) : null;
  const pluriel = (n, un, plusieurs) => T.nombre(n) + '\u00a0' + (n > 1 ? plusieurs : un);

  /* 1. Sources */

  let mode = 'exemple', jours = 30, page = '', compare = true, mesure = 'visites', toutesPages = false;
  let vue = null;

  function nomSource(s) {
    s = String(s || 'direct').toLowerCase();
    if (SOURCES[s]) return SOURCES[s];
    if (/linkedin|lnkd/.test(s)) return SOURCES.linkedin;
    if (/google|bing|duckduckgo|qwant|ecosia|yahoo|startpage/.test(s)) return SOURCES.recherche;
    if (/newsletter|lettre|email|mail/.test(s)) return SOURCES.lettre;
    if (s === 'interne') return SOURCES.direct;
    return s;
  }
  function nomPays(p) { if (!p) return ''; try { return nomsPays ? nomsPays.of(p).replace(/-/g, ' ') : p; } catch (x) { return p; } }
  const nomsPages = {};
  function nomPage(id) {
    if (!nomsPages[id]) {
      const p = T.contenus.page(id), t = p && p.titre ? T.texteDe(p.titre.fr || p.titre.en) : '';
      nomsPages[id] = (t || String(id)).replace(/\s*\|.*$/, '');
    }
    return nomsPages[id];
  }

  /* une visite réelle : des pages vues à moins de trente minutes d'écart */
  function visitesReelles() {
    const r = [];
    let s = null, attente = '';
    M.visites().slice().sort((a, b) => a.t - b.t).forEach((v) => {
      const vu = v.evenement === 'vue' || !v.evenement, debut = v.t - (vu ? (v.duree || 0) * 1000 : 0);
      if (!s || debut - s.fin > 30 * 60000) {
        s = { t: debut, fin: v.t, visiteur: 'navigateur', langue: v.langue || 'fr', theme: v.theme || 'clair', appareil: v.appareil || 'ordinateur', source: v.source || 'direct', pays: v.pays || '', pages: [], temps: [], duree: 0, defi: false, demande: false, envois: [], inscription: false };
        attente = ''; r.push(s);
      }
      if (vu) {
        /* la page déjà notée par un envoi reçoit sa durée quand elle se ferme */
        const k = attente ? s.pages.lastIndexOf(attente) : -1;
        if (k >= 0 && attente === v.page) s.temps[k] = v.duree || 0; else { s.pages.push(v.page || 'index'); s.temps.push(v.duree || 0); }
        attente = ''; s.duree += v.duree || 0;
      } else if (v.evenement === 'defi') s.defi = true; else if (v.evenement === 'demande') { s.demande = true; s.envois.push(v.page); } else if (v.evenement === 'inscription') s.inscription = true;
      if (!vu && v.page && attente !== v.page) { s.pages.push(v.page); s.temps.push(0); attente = v.page; }
      s.fin = Math.max(s.fin, v.t);
    });
    return r;
  }
  function toutes(combien) {
    const l = mode === 'reel' ? visitesReelles() : (window.TableauExemples ? window.TableauExemples.sessions(combien) : []);
    return page ? l.filter((s) => s.pages.indexOf(page) >= 0) : l;
  }

  /* 2. Périodes et mesures */

  function periode() {
    const maintenant = Date.now(), d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - jours + 1);
    const debut = d.getTime(), a = new Date(d); a.setDate(a.getDate() - jours);
    /* la période précédente s'arrête à la même heure, pour comparer deux durées égales */
    return { debut, fin: maintenant, avant: a.getTime(), finAvant: maintenant - (debut - a.getTime()) };
  }
  function vues(s) { return page ? s.pages.filter((p) => p === page).length : s.pages.length; }
  function temps(s) { return page ? s.temps.reduce((x, t, i) => x + (s.pages[i] === page ? t : 0), 0) : s.duree; }
  /* les demandes d'une visite, chacune par la page qui l'a envoyée */
  const envois = (s) => s.envois || (s.demande ? [s.defi ? 'challenge' : 'contact'] : []);
  function mesurer(l) {
    const u = {}; let v = 0, d = 0, demandes = 0, abouties = 0, defis = 0;
    l.forEach((s) => { u[s.visiteur] = 1; v += vues(s); d += temps(s); demandes += envois(s).length; if (s.demande) abouties++; if (s.defi) defis++; });
    return { visites: l.length, visiteurs: Object.keys(u).length, vues: v, duree: l.length ? Math.round(d / l.length) : 0, demandes, abouties, defis };
  }
  const minuit = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
  function rang(t, debut) { return Math.round((minuit(t) - debut) / JOUR); }
  /* par jour jusqu'à 30 jours, au delà par semaine complète, la dernière s'arrêtant aujourd'hui */
  const colonnes = () => (jours > 30 ? Math.floor(jours / 7) : jours);
  function decouper(l, debut) {
    const semaine = jours > 30, n = colonnes(), cases = [];
    for (let i = 0; i < n; i++) cases.push([]);
    l.forEach((s) => { const r = rang(s.t, debut); if (r < 0 || r >= jours) return; const k = semaine ? n - 1 - Math.floor((jours - 1 - r) / 7) : r; if (cases[k]) cases[k].push(s); });
    return cases.map(mesurer);
  }
  function etiquettes(debut) {
    const semaine = jours > 30, n = colonnes(), r = [];
    const jour = (k) => { const d = new Date(debut); d.setDate(d.getDate() + k); return d.toISOString(); };
    for (let i = 0; i < n; i++) {
      if (!semaine) { r.push({ court: T.date(jour(i), 'jour'), long: T.date(jour(i), 'long').replace(/ \d{4}$/, '') }); continue; }
      const fin = jours - 1 - (n - 1 - i) * 7, deb = fin - 6;
      r.push({ court: T.date(jour(deb), 'jour'), long: T.date(jour(deb), 'jour') + ' au ' + T.date(jour(fin), 'jour') });
    }
    return r;
  }
  const evolution = (a, b) => (b ? Math.round((a - b) / b * 100) : null);
  function compter(l, cle) {
    const r = {};
    l.forEach((s) => { const k = cle(s); if (k) r[k] = (r[k] || 0) + 1; });
    return Object.keys(r).map((k) => ({ nom: k, valeur: r[k] })).sort((a, b) => b.valeur - a.valeur);
  }

  /* 3. Dessin */

  function fiche(titre, num, classe) {
    const f = h`<section class="fiche ${classe || ''}"><header class="fiche__tete"><h2 class="fiche__titre">${titre}</h2>${mode === 'exemple' ? T.badge('Exemple', 'exemple') : ''}<span class="fiche__num st-num">${num}</span></header><div class="fiche__corps"></div></section>`;
    return { el: f, corps: T.q('.fiche__corps', f) };
  }
  function dessiner(zone) {
    const p = periode(), tout = toutes(jours * 2), l = tout.filter((s) => s.t >= p.debut && s.t <= p.fin), avant = tout.filter((s) => s.t >= p.avant && s.t <= p.finAvant);
    zone.textContent = '';
    if (!l.length) {
      zone.append(h`<div class="fiche">${T.vide(mode === 'reel'
        ? { icone: 'statistiques', titre: page ? 'Cette page n’a pas été visitée' : 'Aucune visite dans ce navigateur', texte: page ? 'Choisissez une autre page ou une période plus longue' : 'Ouvrez le site dans un autre onglet et parcourez quelques pages, vos visites s’affichent ici', action: page ? h`<button class="bt" type="button" onclick=${() => { page = ''; vue.filtres(); vue.maj(); }}>Toutes les pages</button>` : h`<a class="bt bt--plein" href="../fr/index.html" target="_blank" rel="noopener">Ouvrir le site${T.icone('externe', 16)}</a>` }
        : { icone: 'statistiques', titre: 'Aucune visite sur cette période', texte: 'Choisissez une période plus longue ou une autre page' })}</div>`);
      return;
    }
    const a = mesurer(l), b = mesurer(avant), cours = decouper(l, p.debut), prec = decouper(avant, p.avant), et = etiquettes(p.debut), etAvant = etiquettes(p.avant);
    const compareOk = compare && avant.length > 0;

    /* chiffres : chacun choisit la mesure tracée par la courbe */
    const cles = h`<div class="st-cles" role="group" aria-label="Mesure affichée par la courbe"></div>`;
    Object.keys(MESURES).forEach((k) => {
      const m = MESURES[k], t = T.chiffre({
        libelle: m.nom, valeur: k === 'duree' ? T.duree(a.duree) : T.nombre(a[k]), icone: m.icone, evolution: compareOk ? evolution(a[k], b[k]) : undefined,
        note: k === 'visiteurs' && mode === 'reel' ? 'ce navigateur seulement' : compareOk ? 'contre ' + (k === 'duree' ? T.duree(b.duree) : T.nombre(b[k])) : '', serie: cours.map((c) => c[k])
      });
      t.setAttribute('role', 'button'); t.tabIndex = 0; t.setAttribute('aria-pressed', String(mesure === k)); t.classList.add('st-cle');
      const choisir = () => { mesure = k; T.qq('.st-cle', cles).forEach((x) => x.setAttribute('aria-pressed', String(x === t))); courbe(); };
      t.addEventListener('click', choisir);
      t.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); choisir(); } });
      cles.append(t);
    });
    zone.append(cles);

    const g = h`<div class="grille st-grille"></div>`;
    zone.append(g);

    /* courbe */
    const fc = fiche('', 'FIG 01', 'c-8');
    g.append(fc.el);
    function courbe() {
      const m = MESURES[mesure];
      T.q('.fiche__titre', fc.el).textContent = m.nom + (jours > 30 ? ' par semaine' : ' par jour');
      const el = h`<div></div>`; fc.corps.replaceChildren(el);
      const series = [{ nom: compareOk ? 'Période en cours, ' + m.serie : m.serie.charAt(0).toUpperCase() + m.serie.slice(1), valeurs: cours.map((c) => c[mesure]) }];
      if (compareOk) series.push({ nom: 'Période précédente', valeurs: prec.map((c) => c[mesure]), couleur: 'var(--serie-4)', tirets: true });
      T.graphe.courbe(el, { etiquettes: et.map((x) => x.court), titres: et.map((x, i) => x.long + (compareOk ? ', comparé à ' + etAvant[i].long : '')), series }, Object.assign({ hauteur: 268, titre: m.nom + (jours > 30 ? ' par semaine' : ' par jour') }, mesure !== 'duree' ? {} : {
        format: T.duree, formatAxe: (v) => (v ? v / 60 : 0) % 1 ? T.nombre(v) + '\u00a0s' : T.nombre(v / 60) + '\u00a0min',
        paliers: (max) => { const p = [5, 10, 15, 30, 60, 120, 300, 600, 1200].filter((x) => x * 5 >= max)[0] || 3600, l = []; for (let v = 0; v < max + p; v += p) l.push(v); return l; }
      }));
    }
    courbe();

    /* parcours : trois paliers d'une même échelle */
    const fp = fiche('Parcours de conversion', 'FIG 02', 'c-4'), voies = [].concat(...l.map(envois)), par = (p, nom) => { const n = voies.filter((x) => x === p).length; return n ? T.nombre(n) + ' par ' + nom : ''; };
    const etapes = [
      { nom: page ? 'Visites de cette page' : 'Visites', v: a.visites, note: '' },
      { nom: 'Défi commencé', v: a.defis, note: '' },
      { nom: 'Demande envoyée', v: a.abouties, note: [par('challenge', 'le défi'), par('contact', 'la page Contact'), par('careers', 'la page Carrières')].filter(Boolean).join(', ') || 'Défi, page Contact ou candidature' }
    ];
    const taux = (n) => { const x = a.visites ? n / a.visites * 100 : 0; return T.nombre(x, x < 10 && x > 0 ? 1 : 0) + '\u00a0%'; };
    fp.corps.append(h`<ol class="st-parcours">${etapes.map((x, i) => h`<li><p class="st-parcours__tete"><span>${x.nom}</span><strong>${T.nombre(x.v)}</strong></p><span class="st-parcours__rail" aria-hidden="true"><span style="${'width:' + (a.visites ? Math.max(x.v ? .8 : 0, x.v / a.visites * 100) : 0).toFixed(2) + '%;--i:' + i}"></span></span><p class="st-parcours__note">${i ? h`<span><span class="mono">${taux(x.v)}</span> des visites</span>` : ''}${x.note ? h`<span class="pale">${x.note}</span>` : ''}</p></li>`)}</ol>`);
    if (a.demandes) {
      const un = Math.round(a.visites / a.demandes), hier = compareOk && b.demandes ? Math.round(b.visites / b.demandes) : 0;
      fp.el.append(h`<footer class="fiche__pied">${a.demandes >= a.visites ? pluriel(a.demandes, 'demande', 'demandes') + ' en ' + pluriel(a.visites, 'visite', 'visites') : 'Une demande pour ' + pluriel(un, 'visite', 'visites') + (!hier ? '' : hier === un ? ', comme avant' : ', contre ' + T.nombre(hier) + ' avant')}</footer>`);
    }
    g.append(fp.el);

    /* pages */
    const fpg = fiche(page ? 'Pages vues pendant ces visites' : 'Pages les plus vues', 'FIG 03', 'c-7'), pg = {}, pgAvant = {};
    l.forEach((s) => s.pages.forEach((x, i) => { const o = pg[x] = pg[x] || { v: 0, t: 0 }; o.v++; o.t += s.temps[i] || 0; }));
    avant.forEach((s) => s.pages.forEach((x) => { pgAvant[x] = (pgAvant[x] || 0) + 1; }));
    const total = Object.keys(pg).reduce((x, k) => x + pg[k].v, 0), rangs = Object.keys(pg).sort((x, y) => pg[y].v - pg[x].v), max = pg[rangs[0]].v;
    const tab = h`<div class="table-cadre"><table class="table st-pages"><thead><tr><th scope="col">Page</th><th scope="col" class="num">Vues</th><th scope="col" class="num st-large">Part</th><th scope="col" class="num st-large">Durée</th>${compareOk ? h`<th scope="col" class="num">Évolution</th>` : ''}</tr></thead><tbody></tbody></table></div>`;
    const remplir = () => {
      const corps = T.q('tbody', tab); corps.textContent = '';
      rangs.slice(0, toutesPages ? rangs.length : 7).forEach((k) => {
        const ev = evolution(pg[k].v, pgAvant[k]);
        corps.append(h`<tr class="${k === page ? 'est-choisie' : ''}"><th scope="row"><button type="button" class="st-page" aria-pressed="${String(k === page)}" data-bulle="${k === page ? 'Revenir à toutes les pages' : 'Filtrer sur cette page'}" onclick=${() => { page = page === k ? '' : k; vue.filtres(); vue.maj(); }}><span class="coupe">${nomPage(k)}</span></button><span class="st-barre" aria-hidden="true"><span style="${'width:' + (pg[k].v / max * 100).toFixed(1) + '%'}"></span></span></th><td class="num">${T.nombre(pg[k].v)}</td><td class="num doux st-large">${T.nombre(pg[k].v / total * 100, 1)} %</td><td class="num doux st-large">${T.duree(Math.round(pg[k].t / pg[k].v))}</td>${compareOk ? h`<td class="num">${tendance(ev)}</td>` : ''}</tr>`);
      });
    };
    remplir();
    fpg.corps.classList.add('fiche__corps--plein'); fpg.corps.append(tab);
    if (rangs.length > 7) { const bt = h`<button type="button" class="bt bt--mini bt--nu" aria-expanded="${String(toutesPages)}"></button>`, dire = () => { bt.textContent = toutesPages ? 'Voir les sept premières' : 'Voir les ' + rangs.length + ' pages'; bt.setAttribute('aria-expanded', String(toutesPages)); }; dire(); bt.addEventListener('click', () => { toutesPages = !toutesPages; remplir(); dire(); }); const pied = h`<footer class="fiche__pied"></footer>`; pied.append(bt); fpg.el.append(pied); }
    g.append(fpg.el);

    /* sources */
    const fs = fiche('Origine des visites', 'FIG 04', 'c-5'), zs = h`<div></div>`;
    fs.corps.append(zs); g.append(fs.el);
    T.graphe.barres(zs, regrouper(compter(l, (s) => nomSource(s.source)), 7).map((x) => ({ nom: x.nom, valeur: x.valeur, note: part(x.valeur, a.visites) })), { titre: 'Origine des visites' });

    /* pays */
    const fy = fiche('Pays', 'FIG 05', 'c-4'), pays = compter(l, (s) => nomPays(s.pays)), zy = h`<div></div>`;
    g.append(fy.el);
    if (pays.length) { fy.corps.append(zy); T.graphe.barres(zy, regrouper(pays, 7).map((x) => ({ nom: x.nom, valeur: x.valeur, note: part(x.valeur, a.visites) })), { titre: 'Visites par pays' }); } else fy.corps.append(h`<div class="st-absent">${T.icone('globe', 20)}<p>Le pays n'est pas relevé dans la démonstration</p><p class="doux petit">Un navigateur ne connaît pas son pays : cette mesure demande l'hébergement de la version livrée</p></div>`);

    /* langue, appareil, thème */
    const fa = fiche('Audience', 'FIG 06', 'c-4');
    fa.corps.classList.add('st-audience');
    [['Langue', compter(l, (s) => (s.langue === 'en' ? 'Anglais' : 'Français')), ['Français', 'Anglais']], ['Appareil', compter(l, (s) => APPAREILS[s.appareil] || APPAREILS.ordinateur), ['Ordinateur', 'Téléphone', 'Tablette']], ['Thème du site', compter(l, (s) => (s.theme === 'sombre' ? 'Sombre' : 'Clair')), ['Clair', 'Sombre']]].forEach((x) => fa.corps.append(partage(x[0], x[1], x[2], a.visites)));
    g.append(fa.el);

    /* rythme de la semaine */
    const fr = fiche('Rythme de la semaine', 'FIG 07', 'c-4');
    rythme(fr.corps, l); g.append(fr.el);
  }
  const part = (v, t) => T.nombre(t ? v / t * 100 : 0) + '\u00a0%';
  function regrouper(l, n) { if (l.length <= n) return l; return l.slice(0, n - 1).concat([{ nom: 'Autres', valeur: l.slice(n - 1).reduce((a, x) => a + x.valeur, 0) }]); }
  function tendance(ev) {
    if (ev === null) return h`<span class="pale">Nouveau</span>`;
    return h`<span class="cle__evolution ${ev > 0 ? 'cle__evolution--hausse' : ev < 0 ? 'cle__evolution--baisse' : ''}">${T.icone(ev > 0 ? 'fleche-haut' : ev < 0 ? 'fleche-bas' : 'moins', 12)}<span class="sr">${ev > 0 ? 'en hausse de' : ev < 0 ? 'en baisse de' : 'stable'} </span>${T.nombre(Math.abs(ev))} %</span>`;
  }
  /* une barre partagée ; la couleur suit la chose, pas son rang, et chaque part est nommée dessous */
  function partage(titre, l, ordre, total) {
    const v = ordre.map((n) => ({ nom: n, valeur: (l.filter((x) => x.nom === n)[0] || { valeur: 0 }).valeur })), couleurs = ['var(--serie-1)', 'var(--serie-2)', 'var(--serie-3)'];
    return h`<div class="st-partage"><h3 class="mono">${titre}</h3><div class="st-partage__barre" aria-hidden="true">${v.map((x, i) => (x.valeur ? h`<span style="${'flex-grow:' + x.valeur + ';--c:' + couleurs[i]}"></span>` : ''))}</div><ul>${v.map((x, i) => h`<li><span class="graphe__cle graphe__cle--aplat" style="${'--c:' + couleurs[i]}" aria-hidden="true"></span><span>${x.nom}</span><strong>${part(x.valeur, total)}</strong><span class="pale">${T.nombre(x.valeur)}</span></li>`)}</ul></div>`;
  }
  /* sept jours sur vingt quatre heures, une seule teinte, plus dense quand il y a plus de visites */
  function rythme(zone, l) {
    const t = JOURS.map(() => new Array(24).fill(0));
    l.forEach((s) => { const d = new Date(s.t); t[(d.getDay() + 6) % 7][d.getHours()]++; });
    let max = 0, pj = 0, ph = 0;
    t.forEach((r, j) => r.forEach((v, i) => { if (v > max) { max = v; pj = j; ph = i; } }));
    const lire = (j, i) => JOURS[j].charAt(0).toUpperCase() + JOURS[j].slice(1) + ' de ' + i + ' h à ' + (i + 1) + ' h : ' + pluriel(t[j][i], 'visite', 'visites');
    const boite = h`<div class="st-rythme" tabindex="0" role="group" aria-roledescription="graphique" aria-label="${'Visites par jour et par heure, les flèches lisent chaque case'}"><div class="st-rythme__grille" aria-hidden="true"></div><p class="st-rythme__lecture" role="status"></p></div>`;
    const grille = T.q('.st-rythme__grille', boite), lecture = T.q('.st-rythme__lecture', boite), cases = [];
    t.forEach((r, j) => {
      grille.append(h`<span class="st-rythme__jour">${JOURS[j].slice(0, 3)}</span>`);
      r.forEach((v, i) => { const c = document.createElement('span'); c.className = 'st-rythme__case'; c.style.setProperty('--d', max ? (v ? 12 + v / max * 88 : 0).toFixed(0) + '%' : '0%'); c.dataset.j = j; c.dataset.h = i; cases.push(c); grille.append(c); });
    });
    grille.append(h`<span></span>`);
    for (let i = 0; i < 24; i += 6) grille.append(h`<span class="st-rythme__heure">${i} h</span>`);
    const repos = () => { lecture.textContent = 'Pic : ' + lire(pj, ph).replace(/^./, (c) => c.toLowerCase()); cases.forEach((c) => c.classList.remove('est-visee')); };
    let ici = -1;
    const viser = (k) => { ici = k; cases.forEach((c, i) => c.classList.toggle('est-visee', i === k)); const c = cases[k]; lecture.textContent = lire(+c.dataset.j, +c.dataset.h); };
    grille.addEventListener('pointermove', (ev) => { const c = ev.target.closest('.st-rythme__case'); if (c) viser(cases.indexOf(c)); });
    grille.addEventListener('pointerleave', repos);
    boite.addEventListener('blur', () => { ici = -1; repos(); });
    boite.addEventListener('keydown', (ev) => {
      const pas = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 24, ArrowUp: -24 }[ev.key];
      if (!pas) return;
      ev.preventDefault();
      const n = ici < 0 ? pj * 24 + ph : ici + pas; if (n >= 0 && n < cases.length) viser(n);
    });
    repos(); zone.append(boite);
  }

  /* 4. Export */

  function exporter(quoi) {
    const p = periode(), l = toutes(jours * 2).filter((s) => s.t >= p.debut && s.t <= p.fin), genre = mode === 'reel' ? 'réelles, ce navigateur' : 'exemple', nom = 'synboli-statistiques-' + (mode === 'reel' ? 'reelles' : 'exemple') + '-' + (jours === 365 ? '12-mois' : jours + '-jours');
    if (!l.length) { T.message('Aucune visite à exporter', { ton: 'info' }); return; }
    let r;
    if (quoi === 'jours') {
      const cases = [], d0 = new Date(p.debut); for (let i = 0; i < jours; i++) cases.push([]);
      l.forEach((s) => { const k = rang(s.t, p.debut); if (cases[k]) cases[k].push(s); });
      r = [['Date', 'Visites', 'Visiteurs', 'Pages vues', 'Durée moyenne en secondes', 'Défis commencés', 'Demandes envoyées', 'Données']].concat(cases.map((c, i) => { const m = mesurer(c), d = new Date(d0); d.setDate(d.getDate() + i); return [T.date(d.toISOString(), 'court'), m.visites, m.visiteurs, m.vues, m.duree, m.defis, m.demandes, genre]; }));
    } else if (quoi === 'classements') {
      const pages = {}; l.forEach((s) => s.pages.forEach((x) => { pages[x] = (pages[x] || 0) + 1; }));
      r = [['Classement', 'Nom', 'Nombre', 'Données']];
      Object.keys(pages).sort((a, b) => pages[b] - pages[a]).forEach((k) => r.push(['Pages vues', nomPage(k), pages[k], genre]));
      [['Origine', (s) => nomSource(s.source)], ['Pays', (s) => nomPays(s.pays) || 'Non relevé'], ['Langue', (s) => (s.langue === 'en' ? 'Anglais' : 'Français')], ['Appareil', (s) => APPAREILS[s.appareil] || APPAREILS.ordinateur], ['Thème', (s) => (s.theme === 'sombre' ? 'Sombre' : 'Clair')]].forEach((c) => compter(l, c[1]).forEach((x) => r.push([c[0], x.nom, x.valeur, genre])));
    } else {
      r = [['Date', 'Origine', 'Pays', 'Langue', 'Appareil', 'Thème', 'Pages', 'Durée en secondes', 'Défi commencé', 'Demande envoyée', 'Données']].concat(l.map((s) => [T.date(s.t, 'complet'), nomSource(s.source), nomPays(s.pays) || 'Non relevé', s.langue === 'en' ? 'Anglais' : 'Français', APPAREILS[s.appareil] || s.appareil, s.theme === 'sombre' ? 'Sombre' : 'Clair', s.pages.map(nomPage).join(', '), Math.round(s.duree), s.defi ? 'oui' : 'non', s.demande ? 'oui' : 'non', genre]));
    }
    T.telecharger(nom + '-' + quoi + '.csv', T.csv(r), 'text/csv');
    T.message(pluriel(r.length - 1, 'ligne exportée', 'lignes exportées') + (mode === 'reel' ? '' : ', données d’exemple'));
  }

  /* 5. Vue */

  function monter(el) {
    const permis = T.avecExemples ? T.avecExemples() : true;
    mode = !permis ? 'reel' : M.pref('statistiques.mode') === 'reel' ? 'reel' : 'exemple';
    const racine = h`<div class="st"></div>`;
    racine.append(T.entete({
      surtitre: 'Pilotage', titre: 'Statistiques', texte: 'La fréquentation du site et ce qu’elle produit, sans cookie',
      actions: [h`<button class="bt" type="button" data-droit="exporter" aria-haspopup="menu" onclick=${(ev) => T.menu(ev.currentTarget, [{ texte: 'Série par jour', icone: 'telecharger', faire: () => exporter('jours') }, { texte: 'Pages, origines et pays', icone: 'telecharger', faire: () => exporter('classements') }, { texte: 'Détail de chaque visite', icone: 'telecharger', faire: () => exporter('visites') }])}>${T.icone('telecharger', 16)}Exporter en CSV</button>`]
    }));
    const origine = h`<div class="st-origine"><div class="segments" role="group" aria-label="Données affichées"><button type="button" data-m="exemple">${T.icone('molecule', 16)}Données d'exemple</button><button type="button" data-m="reel">${T.icone('ordinateur', 16)}Vos visites réelles dans ce navigateur</button></div><p class="st-origine__note" role="status"></p></div>`;
    const barre = h`<div class="outils st-filtres"><div class="segments" role="group" aria-label="Période">${PERIODES.map((p) => h`<button type="button" data-j="${p.j}">${p.nom}</button>`)}</div><select class="saisie st-choix-page" aria-label="Filtrer par page"></select><label class="st-compare"><button type="button" class="bascule" role="switch" aria-label="Comparer à la période précédente"><span></span></button><span>Comparer à la période précédente</span></label></div>`;
    const zone = h`<div class="st-zone"></div>`;
    racine.append(origine, barre, zone); el.append(racine);
    const bm = T.qq('[data-m]', origine), bj = T.qq('[data-j]', barre), sel = T.q('select', barre), bc = T.q('.bascule', barre);
    function filtres() {
      bm.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === mode)));
      if (!permis) { bm[0].disabled = true; bm[0].setAttribute('data-bulle', 'Les exemples ont été retirés'); }
      bj.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.j === jours)));
      bc.setAttribute('aria-checked', String(compare));
      const ids = {}; T.contenus.pages().forEach((p) => { if (p.id !== '404') ids[p.id] = 1; }); toutes(jours).forEach((s) => s.pages.forEach((x) => { ids[x] = 1; }));
      sel.textContent = '';
      sel.append(h`<option value="">Toutes les pages</option>`);
      Object.keys(ids).sort((a, b) => nomPage(a).localeCompare(nomPage(b), 'fr')).forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = nomPage(k); sel.append(o); });
      if (page && !ids[page]) page = '';
      sel.value = page;
      const note = T.q('.st-origine__note', origine), v = mode === 'reel' ? M.visites() : [];
      note.textContent = '';
      if (mode === 'exemple') note.append(h`<span>${T.badge('Exemple', 'exemple')} Chiffres fictifs, générés pour la démonstration : ils ne disent rien de la fréquentation de Synboli</span>`);
      else note.append(h`<span>${T.badge('Réel', 'vert')} ${v.length ? 'Pages ouvertes dans ce navigateur depuis le ' + T.date(Math.min.apply(null, v.map((x) => x.t)), 'court') + ', aucune donnée d’exemple' : 'Pages ouvertes dans ce navigateur, aucune donnée d’exemple'}</span>`);
      racine.dataset.mode = mode;
    }
    const maj = () => dessiner(zone);
    vue = { filtres, maj };
    bm.forEach((b) => b.addEventListener('click', () => { if (mode === b.dataset.m) return; mode = b.dataset.m; M.pref('statistiques.mode', mode); page = ''; filtres(); maj(); }));
    bj.forEach((b) => b.addEventListener('click', () => { jours = +b.dataset.j; filtres(); maj(); }));
    sel.addEventListener('change', () => { page = sel.value; maj(); });
    bc.addEventListener('click', () => { compare = !compare; filtres(); maj(); });
    filtres(); maj();
    let attente = null;
    T.ecouter((m) => { if (m.sujet !== 'visites' || mode !== 'reel') return; clearTimeout(attente); attente = setTimeout(() => { filtres(); maj(); }, 300); });
    T.surQuitter(() => clearTimeout(attente));
  }

  T.vue('statistiques', { titre: 'Statistiques', monter, langue: () => {}, quitter: () => { vue = null; } });
})();
