/* Synboli, graphiques du tableau de bord (Tableau.graphe) : SVG tracé à la largeur réelle, clavier, infobulle et table de données
   courbe, barres (horizontales ou colonnes), anneau, etincelle, jauge ; chacun rend { maj(donnees), detruire() } */
(function () {
  'use strict';
  var T = window.Tableau, h = T.h, NS = 'http://www.w3.org/2000/svg';
  var COULEURS = ['var(--serie-1)', 'var(--serie-2)', 'var(--serie-3)', 'var(--serie-4)'];

  function s(nom, attrs, parent) { var n = document.createElementNS(NS, nom); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (parent) parent.append(n); return n; }
  function couleur(x, i) { return x.couleur || COULEURS[Math.min(i, 3)]; }
  function paliers(max, n, entier) {
    if (!(max > 0)) return [0, 1];
    var brut = max / n, p = Math.pow(10, Math.floor(Math.log10(brut))), pas = [1, 2, 2.5, 5, 10].map(function (x) { return x * p; }).filter(function (x) { return x >= brut && (entier ? x % 1 === 0 : x >= 1 || max < 2); })[0] || Math.max(1, p * 10), r = [];
    for (var v = 0; v < max + pas * .999; v += pas) r.push(Math.round(v * 1000) / 1000);
    return r;
  }
  /* options.format écrit une valeur autrement que par un nombre (une durée, par exemple) ; options.paliers et options.formatAxe règlent l'échelle de la même façon */
  function lireValeur(o, v) { return o && o.format ? o.format(v) : T.nombre(v, 1); }
  /* largeur suivie, dessin refait quand elle change */
  function suivre(el, dessiner) {
    var l = 0, o = new ResizeObserver(function (e) {
      if (!el.isConnected) { o.disconnect(); return; }
      var n = Math.round(e[0].contentRect.width); if (n && n !== l) { var premier = !l; l = n; dessiner(l, premier); }
    });
    o.observe(el); return { largeur: function () { return l; }, arreter: function () { o.disconnect(); } };
  }
  function legende(series, aplat) {
    if (series.length < 2) return null;
    return h`<ul class="graphe__legende">${series.map(function (x, i) { return h`<li><span class="graphe__cle ${aplat ? 'graphe__cle--aplat' : x.tirets ? 'graphe__cle--tirets' : ''}" style="--c:${couleur(x, i)}"></span>${x.nom}</li>`; })}</ul>`;
  }
  function table(d, o) {
    return h`<div class="graphe__table" hidden><table class="table"><caption class="sr">${o.titre || 'Données du graphique'}</caption><thead><tr><th scope="col">${o.axe || 'Période'}</th>${d.series.map(function (x) { return h`<th scope="col" class="num">${x.nom}</th>`; })}</tr></thead>
      <tbody>${d.etiquettes.map(function (t, i) { return h`<tr><th scope="row">${t}</th>${d.series.map(function (x) { return h`<td class="num">${lireValeur(o, x.valeurs[i])}</td>`; })}</tr>`; })}</tbody></table></div>`;
  }
  function infobulle(zone) {
    var b = h`<div class="graphe__info" aria-hidden="true"></div>`; zone.append(b);
    return {
      montrer: function (titre, lignes, x, y) {
        b.replaceChildren(h`<p>${titre}</p>`, h`<ul>${lignes.map(function (l) { return h`<li>${l.couleur ? h`<span class="graphe__cle" style="--c:${l.couleur}"></span>` : null}<strong>${l.valeur}</strong>${l.nom}</li>`; })}</ul>`);
        var L = zone.clientWidth, w = b.offsetWidth, g = x + 14; if (g + w > L) g = x - w - 14; if (g < 0) g = Math.max(0, Math.min(L - w, x - w / 2));
        b.style.transform = 'translate(' + Math.round(g) + 'px,' + Math.round(Math.max(0, y)) + 'px)'; b.classList.add('vu');
      },
      cacher: function () { b.classList.remove('vu'); }
    };
  }

  /* courbe et colonnes partagent le cadre, l'axe, le viseur, le clavier et la table */
  function cadre(el, d, o, tracer) {
    o = Object.assign({ hauteur: 240 }, o || {});
    el.classList.add('graphe');
    var zone, dessin, tab, suivi, bulle, ident = 'g' + Math.random().toString(36).slice(2, 7);
    function monter() {
      zone = h`<div class="graphe__zone" tabindex="0" role="group" aria-roledescription="graphique" aria-label="${o.titre || 'Graphique'}, flèches gauche et droite pour lire les valeurs"></div>`;
      zone.style.height = o.hauteur + 'px'; bulle = infobulle(zone); tab = table(d, o);
      var voir = o.tableau === false ? null : h`<button type="button" class="graphe__voir" aria-expanded="false" onclick=${function (ev) { var ouvert = tab.hidden; tab.hidden = !ouvert; zone.hidden = ouvert; ev.currentTarget.textContent = ouvert ? 'Voir la courbe' : 'Voir les données'; if (o.sens === 'vertical' && ouvert) ev.currentTarget.textContent = 'Voir le graphique'; ev.currentTarget.setAttribute('aria-expanded', String(ouvert)); }}>Voir les données</button>`;
      var leg = legende(d.series, o.sens === 'vertical');
      el.replaceChildren.apply(el, [leg || voir ? h`<div class="graphe__tete">${leg}${voir}</div>` : null, zone, tab].filter(Boolean));
      var direct = h`<span class="sr" aria-live="polite"></span>`; zone.append(direct);
      var actif = -1;
      function lire(i, parClavier) {
        actif = Math.max(0, Math.min(d.etiquettes.length - 1, i));
        var x = zone._x ? zone._x(actif) : 0; if (zone._viser) zone._viser(actif);
        var lignes = d.series.map(function (x2, k) { return { nom: x2.nom, valeur: lireValeur(o, x2.valeurs[actif]), couleur: d.series.length > 1 ? couleur(x2, k) : '' }; });
        bulle.montrer((d.titres || d.etiquettes)[actif], lignes, x, 4);
        if (parClavier) direct.textContent = (d.titres || d.etiquettes)[actif] + ' : ' + lignes.map(function (l) { return l.valeur + ' ' + l.nom; }).join(', ');
      }
      function quitter() { actif = -1; bulle.cacher(); if (zone._viser) zone._viser(-1); }
      zone.addEventListener('pointermove', function (ev) { var r = zone.getBoundingClientRect(); if (zone._index) lire(zone._index(ev.clientX - r.left)); });
      zone.addEventListener('pointerleave', quitter); zone.addEventListener('blur', quitter);
      zone.addEventListener('keydown', function (ev) {
        var n = d.etiquettes.length, i = ev.key === 'ArrowRight' ? (actif < 0 ? 0 : actif + 1) : ev.key === 'ArrowLeft' ? (actif < 0 ? n - 1 : actif - 1) : ev.key === 'Home' ? 0 : ev.key === 'End' ? n - 1 : null;
        if (i === null) { if (ev.key === 'Escape') quitter(); return; } ev.preventDefault(); lire(i, true);
      });
    }
    function peindre(l, premier) {
      if (dessin) dessin.remove();
      dessin = s('svg', { viewBox: '0 0 ' + l + ' ' + o.hauteur, width: l, height: o.hauteur, 'aria-hidden': 'true' });
      zone.prepend(dessin); tracer({ svg: dessin, zone: zone, d: d, o: o, l: l, H: o.hauteur, premier: premier && !T.calme, ident: ident });
    }
    monter(); suivi = suivre(el, peindre);
    return {
      maj: function (n) { d = n; monter(); if (suivi.largeur()) peindre(suivi.largeur(), true); },
      detruire: function () { suivi.arreter(); el.replaceChildren(); }
    };
  }
  function axes(c, max, bas, bande) {
    var P = c.o.paliers ? c.o.paliers(max) : paliers(max, 4, c.d.series.every(function (x) { return x.valeurs.every(function (v) { return !v || v % 1 === 0; }); })), haut = P[P.length - 1], H = c.H - bas, sommet = 8, g = 40;
    if (haut >= 1000) g = 48;
    if (c.o.formatAxe) g = Math.max(g, 14 + 7 * Math.max.apply(null, P.map(function (v) { return c.o.formatAxe(v).length; })));
    var y = function (v) { return sommet + (H - sommet) * (1 - v / haut); };
    P.forEach(function (v) { s('line', { x1: g, x2: c.l, y1: Math.round(y(v)) + .5, y2: Math.round(y(v)) + .5, class: v ? 'graphe__grille' : 'graphe__axe' }, c.svg); var t = s('text', { x: g - 10, y: y(v) + 4, 'text-anchor': 'end' }, c.svg); t.textContent = c.o.formatAxe ? c.o.formatAxe(v) : lireValeur(c.o, v); });
    var n = c.d.etiquettes.length, place = c.l - g, x = bande ? function (i) { return g + place * (i + .5) / n; } : function (i) { return n < 2 ? g + place / 2 : g + 6 + (place - 12) * i / (n - 1); };
    var large = Math.max.apply(null, c.d.etiquettes.map(function (t) { return String(t).length; })) * 7 + 22, pas = Math.max(1, Math.ceil(n * large / place));
    /* étiquettes comptées depuis la fin : la période la plus récente est toujours nommée */
    c.d.etiquettes.forEach(function (t, i) {
      if ((n - 1 - i) % pas) return; var X = x(i), demi = String(t).length * 3.4, ancre = X + demi > c.l ? 'end' : X - demi < g ? 'start' : 'middle';
      s('line', { x1: Math.round(X) + .5, x2: Math.round(X) + .5, y1: H, y2: H + 4, class: 'graphe__axe' }, c.svg);
      var e = s('text', { x: ancre === 'end' ? c.l : ancre === 'start' ? g : X, y: H + 19, 'text-anchor': ancre }, c.svg); e.textContent = t;
    });
    return { x: x, y: y, g: g, base: H, place: place, sommet: sommet };
  }

  function courbe(el, d, o) {
    return cadre(el, d, o, function (c) {
      var max = Math.max.apply(null, c.d.series.map(function (x) { return Math.max.apply(null, x.valeurs.concat(0)); })) || 1, A = axes(c, max, 28, false), n = c.d.etiquettes.length;
      var clip = 'clip' + c.ident, defs = s('defs', {}, c.svg), cp = s('clipPath', { id: clip }, defs), rc = s('rect', { x: A.g, y: 0, width: c.l - A.g + 6, height: c.H }, cp);
      var g = s('g', { 'clip-path': 'url(#' + clip + ')' }, c.svg), points = [];
      c.d.series.forEach(function (serie, k) {
        var p = serie.valeurs.map(function (v, i) { return [A.x(i), A.y(+v || 0)]; }), chemin = lisse(p, A.base);
        if (k === 0 && c.o.aire !== false) s('path', { d: chemin + 'L' + p[n - 1][0] + ' ' + A.base + 'L' + p[0][0] + ' ' + A.base + 'Z', style: 'fill:' + couleur(serie, k) + ';opacity:.1' }, g);
        s('path', { d: chemin, class: 'graphe__trait' + (serie.tirets ? ' graphe__trait--tirets' : ''), style: 'stroke:' + couleur(serie, k) }, g);
        points.push(p);
      });
      if (c.premier) rc.animate([{ width: '0px' }, { width: (c.l - A.g + 6) + 'px' }], { duration: 900, easing: 'cubic-bezier(.3,.6,.2,1)' });
      /* repère de fin sur la première série */
      var p0 = points[0][n - 1]; s('circle', { cx: p0[0], cy: p0[1], r: 4, style: 'fill:' + couleur(c.d.series[0], 0) + ';stroke:var(--surface);stroke-width:2' }, c.svg);
      var v = s('g', { style: 'display:none' }, c.svg), trait = s('line', { y1: A.sommet, y2: A.base + 6, class: 'graphe__viseur' }, v), plaque = s('g', {}, v), fond = s('rect', { y: A.base + 7, height: 18, rx: 9, class: 'graphe__plaque' }, plaque), date = s('text', { y: A.base + 19.5, 'text-anchor': 'middle', class: 'graphe__date' }, plaque);
      var ronds = c.d.series.map(function (x, k) { return s('circle', { r: 5, style: 'fill:' + couleur(x, k) + ';stroke:var(--surface);stroke-width:2' }, v); });
      c.zone._x = A.x; c.zone._index = function (X) { return Math.round((X - A.g - 6) / Math.max(1, A.place - 12) * (n - 1)); };
      c.zone._viser = function (i) { v.style.display = i < 0 ? 'none' : ''; if (i < 0) return; var X = Math.round(A.x(i)) + .5; trait.setAttribute('x1', X); trait.setAttribute('x2', X); date.textContent = c.d.etiquettes[i]; var demi = String(c.d.etiquettes[i]).length * 3.4 + 9, m = Math.max(A.g + demi, Math.min(c.l - demi, X)); date.setAttribute('x', m); fond.setAttribute('x', m - demi); fond.setAttribute('width', demi * 2); ronds.forEach(function (r, k) { r.setAttribute('cx', points[k][i][0]); r.setAttribute('cy', points[k][i][1]); }); };
    });
  }
  /* cubique monotone : la courbe passe par chaque valeur sans la dépasser */
  function lisse(p, base) {
    var n = p.length; if (n < 2) return 'M' + p[0][0] + ' ' + p[0][1];
    var m = [], dx = [], pe = [], i;
    for (i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; pe[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
    m[0] = pe[0]; m[n - 1] = pe[n - 2];
    for (i = 1; i < n - 1; i++) m[i] = pe[i - 1] * pe[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / pe[i - 1] + (dx[i] + 2 * dx[i - 1]) / pe[i]);
    var r = 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1);
    for (i = 0; i < n - 1; i++) r += 'C' + [p[i][0] + dx[i] / 3, Math.min(base, p[i][1] + m[i] * dx[i] / 3), p[i + 1][0] - dx[i] / 3, Math.min(base, p[i + 1][1] - m[i + 1] * dx[i] / 3), p[i + 1][0], p[i + 1][1]].map(function (x) { return x.toFixed(1); }).join(' ');
    return r;
  }

  function colonnes(el, d, o) {
    return cadre(el, d, o, function (c) {
      var n = c.d.etiquettes.length, totaux = c.d.etiquettes.map(function (t, i) { return c.d.series.reduce(function (a, x) { return a + (+x.valeurs[i] || 0); }, 0); });
      var A = axes(c, Math.max.apply(null, totaux.concat(1)), 28, true), l = Math.min(24, Math.max(2, A.place / n - 4)), groupes = [];
      for (var i = 0; i < n; i++) {
        var g = s('g', {}, c.svg), y = A.base, X = A.x(i) - l / 2;
        c.d.series.forEach(function (x, k) {
          var v = +x.valeurs[i] || 0; if (!v) return; var H = Math.max(1, A.base - A.y(v)), dernier = !c.d.series.slice(k + 1).some(function (z) { return +z.valeurs[i] > 0; }), ha = Math.max(1, H - (dernier ? 0 : 2)), r = dernier ? Math.min(4, l / 2, ha) : 0;
          y -= H; var t = y + (H - ha);
          s('path', { d: 'M' + X + ' ' + (t + ha) + 'V' + (t + r) + 'Q' + X + ' ' + t + ' ' + (X + r) + ' ' + t + 'H' + (X + l - r) + 'Q' + (X + l) + ' ' + t + ' ' + (X + l) + ' ' + (t + r) + 'V' + (t + ha) + 'Z', style: 'fill:' + couleur(x, k) }, g);
        });
        if (c.premier) { g.style.transformOrigin = '0 ' + A.base + 'px'; g.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 520, delay: i * Math.min(18, 420 / n), easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }); }
        groupes.push(g);
      }
      c.zone._x = A.x; c.zone._index = function (X) { return Math.floor((X - A.g) / A.place * n); };
      c.zone._viser = function (i) { groupes.forEach(function (g, k) { g.style.opacity = i < 0 || k === i ? '' : '.4'; }); };
    });
  }

  function barres(el, d, o) {
    o = o || {}; if (o.sens === 'vertical') return colonnes(el, Array.isArray(d) ? { etiquettes: d.map(function (x) { return x.nom; }), series: [{ nom: o.unite || o.titre || 'Valeur', valeurs: d.map(function (x) { return x.valeur; }) }] } : d, o);
    function dessiner(l) {
      var max = Math.max.apply(null, l.map(function (x) { return x.valeur; }).concat(o.max || 0)) || 1;
      el.classList.add('graphe');
      el.replaceChildren(h`<ul class="rangees" aria-label="${o.titre || 'Classement'}">${l.map(function (x, i) {
        return h`<li class="rangee" style="--l:${(100 * x.valeur / max).toFixed(2)}%;--i:${i};${x.couleur ? '--c:' + x.couleur : ''}"><span class="rangee__nom">${x.lien ? h`<a class="lien" href="${x.lien}">${x.nom}</a>` : x.nom}</span><span class="rangee__valeur">${T.nombre(x.valeur, 1)}${x.note ? h`<small>${x.note}</small>` : null}</span><span class="rangee__voie" aria-hidden="true"><span class="rangee__trait"></span></span></li>`;
      })}</ul>`);
    }
    dessiner(d); return { maj: dessiner, detruire: function () { el.replaceChildren(); } };
  }

  function arc(cx, cy, r, R, a, b) {
    var g = b - a > Math.PI ? 1 : 0, p = function (ray, an) { return (cx + ray * Math.sin(an)).toFixed(2) + ' ' + (cy - ray * Math.cos(an)).toFixed(2); };
    return 'M' + p(R, a) + 'A' + R + ' ' + R + ' 0 ' + g + ' 1 ' + p(R, b) + 'L' + p(r, b) + 'A' + r + ' ' + r + ' 0 ' + g + ' 0 ' + p(r, a) + 'Z';
  }
  function anneau(el, d, o) {
    o = o || {};
    function dessiner(l) {
      var total = l.reduce(function (a, x) { return a + (+x.valeur || 0); }, 0), svg = s('svg', { viewBox: '0 0 132 132', 'aria-hidden': 'true' }), a = 0, visibles = l.filter(function (x) { return x.valeur > 0; }).length;
      s('circle', { cx: 66, cy: 66, r: 64, fill: 'none', stroke: 'var(--ligne-forte)', 'stroke-dasharray': '1 9.05', 'stroke-width': 3 }, svg);
      var arcs = l.map(function (x, i) {
        if (!(x.valeur > 0)) return null; var b = a + x.valeur / total * Math.PI * 2, j = visibles > 1 ? 1 / 51 : 0;
        var p = s('path', { d: arc(66, 66, 45, 57, a + j, Math.max(a + j + .01, Math.min(b - j, a + Math.PI * 2 - .0001))), style: 'fill:' + couleur(x, i) }, svg); a = b; return p;
      });
      if (!total) s('circle', { cx: 66, cy: 66, r: 51, fill: 'none', stroke: 'var(--ligne)', 'stroke-width': 12 }, svg);
      if (!T.calme) { svg.style.transformOrigin = '50% 50%'; svg.animate([{ transform: 'rotate(-70deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' }); }
      var centre = h`<div class="anneau__centre"><strong></strong><span></span></div>`;
      function ecrire(i) { centre.firstElementChild.textContent = i < 0 ? (o.valeur !== undefined ? o.valeur : T.nombre(total)) : T.nombre(total ? l[i].valeur / total * 100 : 0) + '\u00a0%'; centre.lastElementChild.textContent = i < 0 ? o.centre || '' : ''; }
      var boite = h`<div class="anneau" role="group" aria-label="${o.titre || 'Répartition'}"><div class="anneau__dessin">${svg}${centre}</div><ul class="anneau__legende">${l.map(function (x, i) {
        return h`<li><span class="graphe__cle graphe__cle--aplat" style="--c:${couleur(x, i)}"></span><span class="coupe">${x.nom}</span><span>${T.nombre(total ? x.valeur / total * 100 : 0)} %<span class="sr">, ${T.nombre(x.valeur)}</span></span></li>`;
      })}</ul></div>`;
      function viser(i) { boite.classList.toggle('vise', i >= 0); arcs.forEach(function (p, k) { if (p) p.classList.toggle('actif', k === i); }); ecrire(i); }
      arcs.forEach(function (p, i) { if (p) { p.addEventListener('pointerenter', function () { viser(i); }); p.addEventListener('pointerleave', function () { viser(-1); }); } });
      T.qq('.anneau__legende li', boite).forEach(function (li, i) { li.addEventListener('pointerenter', function () { viser(i); }); li.addEventListener('pointerleave', function () { viser(-1); }); });
      ecrire(-1); el.classList.add('graphe'); el.replaceChildren(boite);
    }
    dessiner(d); return { maj: dessiner, detruire: function () { el.replaceChildren(); } };
  }

  function etincelle(el, valeurs, o) {
    o = o || {}; var suivi;
    function dessiner(l) {
      var H = o.hauteur || el.clientHeight || 34, max = Math.max.apply(null, valeurs.concat(1)), min = Math.min.apply(null, valeurs.concat(max)), n = valeurs.length; if (n < 2) return;
      var p = valeurs.map(function (v, i) { return [i / (n - 1) * (l - 16) + 8, H - 4 - (v - min) / Math.max(1e-6, max - min) * (H - 10)]; }), c = lisse(p, H);
      var svg = s('svg', { viewBox: '0 0 ' + l + ' ' + H, width: l, height: H, 'aria-hidden': 'true' });
      s('path', { d: c + 'L' + p[n - 1][0] + ' ' + H + 'L' + p[0][0] + ' ' + H + 'Z', style: 'fill:' + (o.couleur || COULEURS[0]) + ';opacity:.09' }, svg);
      var t = s('path', { d: c, class: 'graphe__trait', style: 'stroke-width:1.5;stroke:' + (o.couleur || COULEURS[0]), pathLength: 1 }, svg);
      s('circle', { cx: p[n - 1][0], cy: p[n - 1][1], r: 2.75, style: 'fill:' + (o.couleur || COULEURS[0]) }, svg);
      if (!T.calme && !el.dataset.fait) { t.style.strokeDasharray = '1'; t.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, easing: 'cubic-bezier(.3,.6,.2,1)' }).finished.then(function () { t.style.strokeDasharray = ''; }, function () {}); }
      el.dataset.fait = 1; el.classList.add('graphe'); el.replaceChildren(svg);
    }
    suivi = suivre(el, dessiner);
    return { maj: function (v) { valeurs = v; if (suivi.largeur()) dessiner(suivi.largeur()); }, detruire: function () { suivi.arreter(); el.replaceChildren(); } };
  }

  /* cadran gradué, comme un appareil de mesure */
  function jauge(el, valeur, o) {
    o = Object.assign({ max: 100 }, o || {});
    function dessiner(v) {
      var part = Math.max(0, Math.min(1, v / o.max)), svg = s('svg', { viewBox: '0 0 160 94', 'aria-hidden': 'true' }), i, A = Math.PI * .5;
      for (i = 0; i <= 40; i++) {
        var a = -A + 2 * A * i / 40, long = i % 10 === 0, r1 = 76, r2 = long ? 64 : 69, plein = i / 40 <= part + .0001 && part > 0;
        var t = s('line', { x1: 80 + r1 * Math.sin(a), y1: 84 - r1 * Math.cos(a), x2: 80 + r2 * Math.sin(a), y2: 84 - r2 * Math.cos(a), 'stroke-width': 1.75, style: 'stroke:' + (plein ? o.couleur || 'var(--serie-1)' : 'var(--ligne-forte)') }, svg);
        if (!T.calme && plein) t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: i * 14, fill: 'backwards' });
      }
      el.classList.add('graphe');
      el.replaceChildren(h`<div class="jauge" role="img" aria-label="${(o.titre ? o.titre + ' : ' : '') + T.nombre(v, 1) + ' sur ' + T.nombre(o.max)}">${svg}<div class="jauge__centre"><strong>${o.valeur !== undefined ? o.valeur : T.nombre(v, 1)}</strong>${o.libelle ? h`<span>${o.libelle}</span>` : null}</div></div>`);
    }
    dessiner(valeur); return { maj: dessiner, detruire: function () { el.replaceChildren(); } };
  }

  T.graphe = { courbe: courbe, barres: barres, anneau: anneau, etincelle: etincelle, jauge: jauge };
})();
