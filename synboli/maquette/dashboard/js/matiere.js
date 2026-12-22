/* Synboli, tableau de bord : scènes de matière (window.Matiere), posées sur le socle commun assets/js/socle3d.js
   Un dessin SVG des mêmes billes occupe la place dès la première image ; il reste si WebGL manque

   Matiere.molecule(hote, { pages, surVue, surChoix })   le site en molécule : une bille par page, sa taille suit le nombre de textes, sa teinte la rubrique,
     un anneau cuivre entoure les pages dont des changements attendent. Rend { maj, viser, rubrique, pulser, detruire }
     page : { id, nom, rubrique, textes, images, attente }
   Matiere.collier(hote)                                 écran de connexion : une chaîne de billes que l'on pousse et que l'on tire. Rend { partir, detruire }
   Matiere.assemblage(hote, n)                           mise en ligne : n billes cuivre prêtes à rejoindre la chaîne. Rend { partir, detruire } */
(function () {
  'use strict';
  var D = document, R = D.documentElement;
  var TEINTES = { Accueil: 'nuit', Offres: 'vert', Technologie: 'carmin', Applications: 'acier', Entreprise: 'sable', 'Pages légales': 'grisClair' };
  /* reflets du dessin posé avant la 3D, et à sa place quand elle manque : clair, ton, bord */
  var APLATS = {
    clair: { nuit: ['#5a5d78', '#272836', '#171823'], vert: ['#2c7f72', '#005348', '#00382f'], carmin: ['#c25566', '#9f2436', '#6f1626'], acier: ['#b4ccd8', '#759aab', '#4c7083'], sable: ['#f7f0e6', '#e4d7c5', '#c2b299'], grisClair: ['#ffffff', '#d6d5d7', '#aeadb2'], cuivre: ['#edcba9', '#d49c6a', '#a87446'], blanc: ['#ffffff', '#f3f4f6', '#c3c5cc'] },
    sombre: { nuit: ['#a3a8bd', '#6d7388', '#40445a'], vert: ['#5cb8a7', '#1f8a78', '#0f5a4d'], carmin: ['#ee7587', '#d9304a', '#8f1a2d'], acier: ['#a9c6d3', '#6e97aa', '#3c5f70'], sable: ['#f3eadc', '#dccfbc', '#9d907c'], grisClair: ['#f4f4f6', '#c9c8cc', '#8d8c92'], cuivre: ['#edcba9', '#d49c6a', '#8d5f38'], blanc: ['#ffffff', '#e4e4e8', '#9c9ca4'] }
  };
  function calme() { return window.Ambiance ? window.Ambiance.calme() : R.classList.contains('capture'); }
  var socle = null;
  function charger() { return socle || (socle = import('../../assets/js/socle3d.js')); }
  function el(html) { var t = D.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function borne(v, a, b) { return v < a ? a : v > b ? b : v; }

  function reflets(id) {
    var a = APLATS[R.dataset.theme === 'sombre' ? 'sombre' : 'clair'];
    return '<defs>' + Object.keys(a).map(function (k) { return '<radialGradient id="' + id + k + '" cx=".36" cy=".28" r=".78"><stop offset="0" stop-color="' + a[k][0] + '"/><stop offset=".48" stop-color="' + a[k][1] + '"/><stop offset="1" stop-color="' + a[k][2] + '"/></radialGradient>'; }).join('') + '</defs>';
  }

  /* Molécule du site ---------------------------------------------------------------------------------------- */

  /* départ de chaque chaîne depuis l'accueil, puis la courbure à chaque bille */
  var DIRECTIONS = { Offres: [-.92, .42, .5, -.42], Technologie: [.3, 1, -.3, 0], Applications: [1, .62, -.35, -.56], Entreprise: [-.8, -.52, -.3, .52], 'Pages légales': [.12, -1, .55, .5] };
  /* place des billes : chaque rubrique part de l'accueil en chaîne courbe, puis les billes s'écartent jusqu'à ne plus se toucher */
  function placer(pages) {
    var billes = [], liens = [], parRubrique = {}, centre = null, max = 1;
    pages.forEach(function (p) { max = Math.max(max, p.textes + p.images); });
    pages.forEach(function (p) {
      var b = { page: p, r: .22 + .76 * Math.sqrt((p.textes + p.images) / max), x: 0, y: 0, z: 0 }; billes.push(b);
      if (!centre && p.rubrique === 'Accueil') centre = b; else (parRubrique[p.rubrique] = parRubrique[p.rubrique] || []).push(b);
    });
    if (!centre) return { billes: billes, liens: liens, large: 1, haut: 1 };
    Object.keys(parRubrique).forEach(function (n, k) {
      var d = DIRECTIONS[n] || [Math.cos(k * 1.3), Math.sin(k * 1.3), 0, .4], avant = centre, angle = 0, l = Math.hypot(d[0], d[1], d[2]);
      parRubrique[n].forEach(function (b, i) {
        var a = angle, dx = (d[0] * Math.cos(a) - d[1] * Math.sin(a)) / l, dy = (d[0] * Math.sin(a) + d[1] * Math.cos(a)) / l, dz = d[2] / l + Math.sin(i * 1.7 + k) * .5, e = avant.r + b.r + .26;
        b.x = avant.x + dx * e; b.y = avant.y + dy * e; b.z = avant.z + dz * e; angle += d[3];
        liens.push({ a: avant, b: b }); avant = b;
      });
    });
    for (var t = 0; t < 160; t++) {
      for (var i = 0; i < billes.length; i++) for (var j = i + 1; j < billes.length; j++) {
        var a = billes[i], b = billes[j], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, dd = Math.hypot(x, y, z * .5) || .01, m = a.r + b.r + .3;
        if (dd < m) { var f = (m - dd) / dd * .3; if (a !== centre) { a.x -= x * f; a.y -= y * f; a.z -= z * f * .5; } if (b !== centre) { b.x += x * f; b.y += y * f; b.z += z * f * .5; } }
      }
      liens.forEach(function (l) {
        var x = l.b.x - l.a.x, y = l.b.y - l.a.y, z = l.b.z - l.a.z, dd = Math.hypot(x, y, z) || .01, f = (l.a.r + l.b.r + .26 - dd) / dd * .3;
        if (l.a !== centre) { l.a.x -= x * f; l.a.y -= y * f; l.a.z -= z * f; } if (l.b !== centre) { l.b.x += x * f; l.b.y += y * f; l.b.z += z * f; }
      });
      billes.forEach(function (b) { b.y *= .996; b.z *= .99; });
    }
    var g = [1e9, -1e9, 1e9, -1e9], large = 0;
    billes.forEach(function (b) { g[0] = Math.min(g[0], b.x - b.r); g[1] = Math.max(g[1], b.x + b.r); g[2] = Math.min(g[2], b.y - b.r); g[3] = Math.max(g[3], b.y + b.r); });
    billes.forEach(function (b) { b.x -= (g[0] + g[1]) / 2; b.y -= (g[2] + g[3]) / 2; large = Math.max(large, Math.abs(b.x) + b.r); b.rang = 0; });
    liens.forEach(function (l) { l.b.rang = l.a.rang + 1; l.n = 1; });
    return { billes: billes, liens: liens, large: large, haut: (g[3] - g[2]) / 2, centre: centre };
  }

  function molecule(hote, o) {
    var plan = placer(o.pages), index = {}, scene = null, c3 = null, temps = 0, repos = 0, deFace = false, fini = false, visee = null, rubrique = null, onde = null, ident = 'm' + Math.random().toString(36).slice(2, 7);
    var secours = el('<div class="boite3d__secours molecule__secours"></div>'); hote.append(secours);
    function indexer() { index = {}; plan.billes.forEach(function (b, i) { b.i = i; index[b.page.id] = b; b.e = b.e || 1; b.ev = b.ev || 0; }); }
    /* même échelle que la caméra de la scène */
    function recule(l, h) { var dem = Math.tan(12 * Math.PI / 180); return Math.max((plan.haut + .85) / dem, (plan.large + .35) / (dem * l / h)) + plan.large * .22; }
    function echelle(l, h) { return h / 2 / Math.tan(12 * Math.PI / 180) / recule(l, h); }

    function dessiner() {
      var l = hote.clientWidth || 700, h = hote.clientHeight || 380, k = echelle(l, h), X = function (b) { return (l / 2 + b.x * k).toFixed(1); }, Y = function (b) { return (h / 2 - b.y * k).toFixed(1); };
      var rang = plan.billes.map(function (b) { return { z: b.z, s: '<a href="#/pages/' + b.page.id + '" tabindex="-1"><title>' + b.page.nom.replace(/[<&]/g, '') + '</title><circle cx="' + X(b) + '" cy="' + Y(b) + '" r="' + (b.r * k).toFixed(1) + '" fill="url(#' + ident + (TEINTES[b.page.rubrique] || 'acier') + ')"/>' + (b.page.attente ? '<ellipse cx="' + X(b) + '" cy="' + Y(b) + '" rx="' + ((b.r + .16) * k).toFixed(1) + '" ry="' + ((b.r + .16) * k * .34).toFixed(1) + '" fill="none" stroke="#d49c6a" stroke-width="4" transform="rotate(-18 ' + X(b) + ' ' + Y(b) + ')"/>' : '') + '</a>' }; });
      plan.liens.forEach(function (l2) {
        var a = l2.a, b = l2.b, dd = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), t = (a.r + (dd - a.r - b.r) / 2) / dd, p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        rang.push({ z: a.z + (b.z - a.z) * t - .01, s: '<circle cx="' + X(p) + '" cy="' + Y(p) + '" r="' + (.2 * k).toFixed(1) + '" fill="url(#' + ident + 'nuit)"/>' });
      });
      rang.sort(function (a, b) { return a.z - b.z; });
      secours.innerHTML = '<svg viewBox="0 0 ' + l + ' ' + h + '" width="' + l + '" height="' + h + '" role="presentation">' + reflets(ident) + '<ellipse cx="' + l / 2 + '" cy="' + (h / 2 + (plan.haut + .5) * k).toFixed(0) + '" rx="' + (plan.large * k * .8).toFixed(0) + '" ry="12" fill="#272836" opacity=".06"/>' + rang.map(function (x) { return x.s; }).join('') + '</svg>';
    }
    indexer(); dessiner();

    var boite = hote, appui = null, choisie = null;
    function sous(x, y) {
      /* bille la plus proche de l'œil sous le point, avec une marge au doigt */
      var t = null, marge = c3 && c3.tactile ? 10 : 4;
      plan.billes.forEach(function (b) { if (b.px === undefined) return; var d = Math.hypot(x - b.px, y - b.py); if (d < b.pr + marge && (!t || b.pz < t.pz)) t = b; });
      return t;
    }
    function montrer(b) { if (b === visee) return; visee = b; boite.classList.toggle('est-visee', !!b); if (!b) o.surVue(null); if (c3 && c3.calme) c3.dessiner(); }
    function bouge(ev) { if (ev.pointerType === 'touch') return; var r = boite.getBoundingClientRect(); if (c3 && c3.tour.saisi && appui && Math.hypot(ev.clientX - appui.x, ev.clientY - appui.y) > 6) { appui.glisse = true; montrer(null); return; } if (!ev.target.closest('a, button')) montrer(sous(ev.clientX - r.left, ev.clientY - r.top)); }
    function presse(ev) { appui = { x: ev.clientX, y: ev.clientY }; }
    function lache(ev) {
      if (ev.target.closest('a, button')) { appui = null; return; }
      if (!appui || appui.glisse || Math.hypot(ev.clientX - appui.x, ev.clientY - appui.y) > 8 || ev.button) { appui = null; return; }
      var r = boite.getBoundingClientRect(), b = sous(ev.clientX - r.left, ev.clientY - r.top), doigt = ev.pointerType === 'touch'; appui = null;
      if (!b) { if (doigt) { choisie = null; montrer(null); } return; }
      if (doigt && choisie !== b) { choisie = b; montrer(b); return; }
      o.surChoix(b.page);
    }
    function sort() { if (!choisie) montrer(null); }
    boite.addEventListener('pointermove', bouge); boite.addEventListener('pointerdown', presse); boite.addEventListener('pointerup', lache); boite.addEventListener('pointerleave', sort);
    D.addEventListener('synboli:theme', dessiner);
    var tailleur = new ResizeObserver(function () { if (boite.dataset.etat3d !== 'pret') dessiner(); }); tailleur.observe(boite);

    charger().then(function (S) {
      if (fini || !boite.isConnected) return;
      scene = S.monter3D(boite, function (c) {
        c3 = c; var T = c.T, fin = c.tactile, MAXI = 64, LIENS = 64;
        var billes = new T.InstancedMesh(new T.SphereGeometry(1, fin ? 28 : 48, fin ? 20 : 32), c.matiere(0xffffff), MAXI), liens = new T.InstancedMesh(new T.SphereGeometry(1, fin ? 14 : 22, fin ? 10 : 16), c.matiere(c.teintes.nuit), LIENS);
        var anneaux = new T.InstancedMesh(new T.TorusGeometry(1, .062, fin ? 8 : 12, fin ? 40 : 72), c.matiere(c.teintes.cuivre), MAXI);
        [billes, liens, anneaux].forEach(function (m) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); c.scene.add(m); });
        billes.setColorAt(0, c.teintes.acier); liens.receiveShadow = false;
        var sol = new T.Mesh(new T.PlaneGeometry(60, 40), new T.ShadowMaterial({ opacity: .13 })); sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; c.scene.add(sol);
        var m4 = new T.Matrix4(), q = new T.Quaternion(), qa = new T.Quaternion(), e3 = new T.Euler(), v = new T.Vector3(), s = new T.Vector3(), teinte = new T.Color();
        c.camera.fov = 24;
        function cadrer(l, h) {
          var d = recule(l, h);
          c.camera.position.set(0, d * .1, d); c.camera.lookAt(0, -.12, 0); c.camera.updateMatrixWorld(); sol.position.y = -plan.haut - .6;
        }
        function image(dt, t) {
          temps = t; var n = plan.billes.length, tour = c.tour, i, b, k, viseY = c.calme ? -.16 : -.16 + Math.sin(t * .26) * .3 + (c.pointeur.dedans && !tour.saisi ? c.pointeur.x * .1 : 0), inclin = tour.y * .5 + (c.pointeur.dedans && !tour.saisi ? -c.pointeur.y * .05 : 0);
          var cible = rubrique && !c.calme ? rubrique.angle : 0;
          /* laissée tranquille, ou demandée au clavier, la molécule revient de face, là où tout se lit */
          repos = tour.saisi || (c.pointeur.dedans && !deFace) ? 0 : repos + dt; if (tour.saisi) deFace = false;
          if (dt && (deFace || repos > 2)) { var face = Math.round(tour.x / 6.2832) * 6.2832; k = 1 - Math.exp(-dt * (deFace ? 6 : 1.6)); tour.x += (face - tour.x) * k; if (deFace) tour.vx = 0; if (Math.abs(face - tour.x) < .01) deFace = false; }
          for (i = 0; i < n; i++) {
            b = plan.billes[i];
            /* les bouts de chaîne suivent le mouvement avec un léger retard : la molécule plie quand on la lance */
            if (b.ay === undefined || !dt) { b.ay = viseY + tour.x + cible; b.ax = inclin; } else { k = 1 - Math.exp(-dt * Math.max(2.6, 11 - b.rang * 1.6)); b.ay += (viseY + tour.x + cible - b.ay) * k; b.ax += (inclin - b.ax) * k; }
            var but = b === visee ? 1.16 : rubrique ? (b.page.rubrique === rubrique.nom ? 1.08 : .72) : 1;
            if (onde && b === onde.b) but += .3 * Math.max(0, 1 - (t - onde.t) * 1.4);
            if (dt) { b.ev += ((but - b.e) * 210 - b.ev * 19) * dt; b.e += b.ev * dt; } else b.e = but;
            var sy = Math.sin(b.ay), cy = Math.cos(b.ay), sx = Math.sin(b.ax), cx = Math.cos(b.ax), x = b.x * cy + b.z * sy, z0 = -b.x * sy + b.z * cy, y0 = b.y + (c.calme ? 0 : Math.sin(t * .8 + i * 1.9) * .035);
            b.X = x; b.Y = y0 * cx - z0 * sx; b.Z = y0 * sx + z0 * cx;
            v.set(b.X, b.Y, b.Z); s.setScalar(Math.max(.05, b.r * b.e)); m4.compose(v, q.identity(), s); billes.setMatrixAt(i, m4);
          }
          var na = 0;
          for (i = 0; i < n; i++) { b = plan.billes[i]; if (!b.page.attente) continue; e3.set(1.22 + Math.sin(t * .7 + i) * .08, .24, 0); qa.setFromEuler(e3); v.set(b.X, b.Y, b.Z); s.setScalar(b.r * b.e + .13); m4.compose(v, qa, s); anneaux.setMatrixAt(na++, m4); }
          for (i = 0; i < plan.liens.length; i++) {
            var l = plan.liens[i], a = l.a; b = l.b; var dx = b.X - a.X, dy = b.Y - a.Y, dz = b.Z - a.Z, dd = Math.hypot(dx, dy, dz) || 1, ra = a.r * a.e, rb = b.r * b.e, vide = dd - ra - rb, f = (ra + vide / 2) / dd;
            v.set(a.X + dx * f, a.Y + dy * f, a.Z + dz * f); s.setScalar(borne(vide / 2 + .1, .1, .3)); m4.compose(v, q.identity(), s); liens.setMatrixAt(i, m4);
          }
          billes.count = n; liens.count = plan.liens.length; anneaux.count = na; anneaux.visible = na > 0;
          billes.instanceMatrix.needsUpdate = liens.instanceMatrix.needsUpdate = anneaux.instanceMatrix.needsUpdate = true;
          /* place à l'écran, pour viser et pour poser l'étiquette */
          for (i = 0; i < n; i++) { b = plan.billes[i]; v.set(b.X, b.Y, b.Z); b.pz = c.camera.position.distanceTo(v); v.project(c.camera); b.px = (v.x + 1) / 2 * c.largeur; b.py = (1 - v.y) / 2 * c.hauteur; b.pr = b.r * b.e * c.hauteur / 2 / Math.tan(c.camera.fov * Math.PI / 360) / b.pz; }
          if (visee) o.surVue(visee.page, visee.px, visee.py, visee.pr);
          if (o.surImage) o.surImage(placeDe);
        }
        function placeDe(id) { return index[id]; }
        function teindre() { plan.billes.forEach(function (b, i) { teinte.copy(c.teintes[TEINTES[b.page.rubrique] || 'acier']); if (rubrique && b.page.rubrique !== rubrique.nom) teinte.lerp(c.teintes.papier, .55); billes.setColorAt(i, teinte); }); billes.instanceColor.needsUpdate = true; }
        teindre(); boite._teindre = function () { teindre(); cadrer(c.largeur, c.hauteur); if (c.calme) c.dessiner(); };
        return {
          image: image, taille: cadrer, fixe: function () { image(0, 0); },
          theme: function (t) { liens.material.color.copy(t.nuit); anneaux.material.color.copy(t.cuivre); sol.material.opacity = c.sombre ? .3 : .13; teindre(); },
          allege: function (n) { if (n === 2) { billes.castShadow = liens.castShadow = anneaux.castShadow = false; } }
        };
      }, { champ: 24, distance: 16, ombres: 6.5, tournable: true, densite: 2 });
    }, function () { boite.dataset.etat3d = 'repli'; });

    return {
      maj: function (pages) {
        var avant = index, memes = pages.length === plan.billes.length && pages.every(function (p) { return avant[p.id]; });
        if (memes) pages.forEach(function (p) { avant[p.id].page = p; }); else { plan = placer(pages); visee = null; indexer(); }
        if (boite._teindre) boite._teindre(); if (boite.dataset.etat3d !== 'pret') dessiner();
      },
      viser: function (id) { choisie = null; deFace = !!id; montrer(id ? index[id] || null : null); if (visee && (!c3 || c3.calme || visee.px === undefined)) { var k = echelle(hote.clientWidth, hote.clientHeight); o.surVue(visee.page, visee.px === undefined ? hote.clientWidth / 2 + visee.x * k : visee.px, visee.py === undefined ? hote.clientHeight / 2 - visee.y * k : visee.py, visee.pr || visee.r * k); } },
      /* met une rubrique en avant et la fait venir devant */
      rubrique: function (nom) {
        deFace = !!nom; if (!nom) rubrique = null; else { var x = 0, z = 0; plan.billes.forEach(function (b) { if (b.page.rubrique === nom) { x += b.x; z += b.z; } }); rubrique = { nom: nom, angle: nom === 'Accueil' ? 0 : borne(-Math.atan2(x, z + 3) * .55, -.7, .7) }; }
        if (boite._teindre) boite._teindre();
      },
      pulser: function (id) { if (index[id] && c3) onde = { b: index[id], t: temps }; },
      place: function (id) { return index[id]; },
      detruire: function () {
        fini = true; tailleur.disconnect(); D.removeEventListener('synboli:theme', dessiner); if (scene) scene.demonter(); delete boite._teindre; secours.remove();
        boite.removeEventListener('pointermove', bouge); boite.removeEventListener('pointerdown', presse); boite.removeEventListener('pointerup', lache); boite.removeEventListener('pointerleave', sort);
      }
    };
  }

  /* Chaîne de billes : chaque bille tient à sa place par un ressort et à ses voisines par un autre, un geste se propage donc en vague ------ */

  function chaine(c, S, places, suite, fin) {
    var T = c.T, n = places.length, i, geo = new T.SphereGeometry(1, fin ? 28 : 40, fin ? 20 : 26), m = new T.InstancedMesh(geo, c.matiere(0xffffff), n);
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); c.scene.add(m);
    var B = places.map(function (p, k) { return { x: p[0], y: p[1], z: p[2], r: p[3], teinte: suite[k], ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, e: 1 }; });
    var m4 = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3();
    var o = {
      billes: B, maille: m,
      teindre: function () { for (i = 0; i < n; i++) m.setColorAt(i, c.teintes[B[i].teinte]); m.instanceColor.needsUpdate = true; },
      pas: function (dt, raideur, lien, frein, force) {
        for (var k = 0; k < 2; k++) {
          var d = dt / 2;
          for (i = 0; i < n; i++) {
            var b = B[i], a = B[i - 1] || b, z = B[i + 1] || b; if (b.tenue) continue; if (a.libre) a = b; if (z.libre) z = b;
            b.fx = -b.ox * raideur + (a.ox + z.ox - 2 * b.ox) * lien - b.vx * frein; b.fy = -b.oy * raideur + (a.oy + z.oy - 2 * b.oy) * lien - b.vy * frein; b.fz = -b.oz * raideur + (a.oz + z.oz - 2 * b.oz) * lien - b.vz * frein;
            if (force) force(b, i);
          }
          for (i = 0; i < n; i++) { b = B[i]; if (b.tenue) continue; b.vx += b.fx * d; b.vy += b.fy * d; b.vz += b.fz * d; b.ox += b.vx * d; b.oy += b.vy * d; b.oz += b.vz * d; }
        }
      },
      poser: function () { for (i = 0; i < n; i++) { var b = B[i]; v.set(b.x + b.ox, b.y + b.oy, b.z + b.oz); s.setScalar(b.r * b.e); m4.compose(v, q, s); m.setMatrixAt(i, m4); } m.instanceMatrix.needsUpdate = true; }
    };
    o.teindre(); return o;
  }
  function sol(c, y, force) { var s = new c.T.Mesh(new c.T.PlaneGeometry(80, 50), new c.T.ShadowMaterial({ opacity: force })); s.rotation.x = -Math.PI / 2; s.position.y = y; s.receiveShadow = true; c.scene.add(s); return s; }

  /* Écran de connexion -------------------------------------------------------------------------------------- */

  /* billes et liens alternent, posés au contact le long d'une courbe ; le même tracé sert au dessin et à la 3D */
  function fil(etroit) {
    var P = etroit ? [[-4.6, -.5, -1], [-2.6, .8, .6], [-.6, -.35, 1.1], [1.2, -.6, 0], [2.6, .7, -.6], [4.6, .9, .2]] : [[-9.5, 1.3, -1.5], [-6.4, -.5, .6], [-3.7, -.4, 1.4], [-2.1, 1.4, .5], [-.2, 1.9, -.9], [1.7, .3, -.4], [3.2, -1.1, .8], [5.6, -.5, .6], [8.2, 1.4, -.6], [11, 1.2, -1]];
    var tons = ['acier', 'sable', 'acier', 'cuivre', 'grisClair', 'acier', 'vert', 'sable', 'acier', 'carmin', 'blanc', 'cuivre'], grosseurs = [.44, .33, .5, .56, .36, .5, .34, .52, .47, .42, .4, .53], N = etroit ? 31 : 47, pts = [], L = [0], i, j, t;
    function borneP(k) { return P[borne(k, 0, P.length - 1)]; }
    for (i = 0; i < P.length - 1; i++) for (t = 0; t < 1; t += .02) { var a = borneP(i - 1), b = P[i], c = P[i + 1], d = borneP(i + 2); pts.push([0, 1, 2].map(function (k) { return .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); })); }
    for (i = 1; i < pts.length; i++) L[i] = L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    var rayons = [], somme = 0, places = [], suite = [], u = 0, total = L[L.length - 1];
    for (i = 0; i < N; i++) { rayons[i] = i % 2 ? .19 : grosseurs[i / 2 * 5 % 12]; somme += rayons[i] * (i % 2 ? 1.1 : 1.72); }
    for (i = 0, j = 1; i < N; i++) {
      var r = rayons[i] * total / somme * .98, demi = r * (i % 2 ? .55 : .86); u += demi; while (j < L.length - 1 && L[j] < u) j++;
      var f = borne((u - L[j - 1]) / (L[j] - L[j - 1] || 1), 0, 1); u += demi;
      places.push([0, 1, 2].map(function (k) { return pts[j - 1][k] + (pts[j][k] - pts[j - 1][k]) * f; }).concat(r)); suite.push(i % 2 ? 'nuit' : tons[i / 2 % 12]);
    }
    return { places: places, suite: suite };
  }
  function recul(etroit, a) { return etroit ? Math.max(10, 7.2 / a) : Math.max(15, 23 / a); }

  function collier(hote) {
    var etroit = matchMedia('(max-width: 880px)'), scene = null, fini = false, parti = 0, temps = 0, tracee = null, secours = el('<div class="boite3d__secours"></div>');
    hote.append(secours);
    /* même point de vue que la caméra de la scène */
    function dessiner() {
      if (hote.dataset.etat3d === 'pret') return; tracee = fil(etroit.matches);
      var l = hote.clientWidth, h = hote.clientHeight, d = recul(etroit.matches, l / h), cy = d * .13, vise = etroit.matches ? -.1 : -.35, n = Math.hypot(cy - vise, d), si = (cy - vise) / n, co = d / n, k = h / 2 / Math.tan(13 * Math.PI / 180);
      secours.innerHTML = '<svg viewBox="0 0 ' + l + ' ' + h + '" width="100%" height="100%" role="presentation">' + reflets('collier-') + tracee.places.map(function (p, i) {
        var y = p[1] - cy, z = p[2] - d, prof = -(z * co + y * si) , Y = y * co - z * si; return { z: prof, s: '<circle cx="' + (l / 2 + p[0] * k / prof).toFixed(1) + '" cy="' + (h / 2 - Y * k / prof).toFixed(1) + '" r="' + (p[3] * k / prof).toFixed(1) + '" fill="url(#collier-' + tracee.suite[i] + ')"/>' };
      }).sort(function (a, b) { return b.z - a.z; }).map(function (x) { return x.s; }).join('') + '</svg>';
    }
    dessiner(); D.addEventListener('synboli:theme', dessiner); var tailleur = new ResizeObserver(dessiner); tailleur.observe(hote);
    function monter() { charger().then(function (S) {
      if (fini || scene) return;
      scene = S.monter3D(hote, function (c) {
        var T = c.T, haut = etroit.matches, places = (tracee = fil(haut)).places, suite = tracee.suite, i;
        var ch = chaine(c, S, places, suite, c.tactile), plancher = sol(c, haut ? -1.7 : -2.05, .13), tenue = null, B = ch.billes, main = new T.Vector3(), v = new T.Vector3();
        function cadrer(l, h) { var a = l / h, d = recul(haut, a); c.camera.position.set(0, d * .13, d); c.camera.lookAt(0, haut ? -.1 : -.35, 0); c.camera.updateMatrixWorld(); }
        function versMain(z) { var q = c.plan(z); main.copy(q); }
        function pres() { var t = null, m = 1e9; versMain(.4); B.forEach(function (b) { var d = Math.hypot(b.x + b.ox - main.x, b.y + b.oy - main.y) - b.r; if (d < .12 && d < m) { m = d; t = b; } }); return t; }
        function prendre() { tenue = pres(); if (tenue) { tenue.tenue = true; hote.classList.add('est-tenue'); } }
        function lacher() { if (tenue) { tenue.tenue = false; tenue = null; hote.classList.remove('est-tenue'); } }
        hote.addEventListener('pointerdown', prendre); addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
        function force(b) {
          if (!c.pointeur.dedans || tenue || c.tactile) return; var x = b.x + b.ox - main.x, y = b.y + b.oy - main.y, d = Math.hypot(x, y) || .01, R0 = 1.25 + b.r; if (d > R0) return;
          var f = (1 - d / R0) * 34; b.fx += x / d * f; b.fy += y / d * f; b.fz -= f * .7;
        }
        var survol = 0;
        return {
          taille: cadrer, theme: function () { ch.teindre(); plancher.material.opacity = c.sombre ? .3 : .13; }, fixe: function () { ch.poser(); },
          image: function (dt, t) {
            temps = t; if (c.pointeur.dedans) versMain(.4);
            if (tenue) { var z = tenue; versMain(z.z); var dx = main.x - z.x, dy = main.y - z.y, d = Math.hypot(dx, dy), m = d > 2.6 ? 2.6 / d : 1; z.ox += (dx * m - z.ox) * Math.min(1, dt * 26); z.oy += (dy * m - z.oy) * Math.min(1, dt * 26); z.vx = z.vy = z.vz = 0; }
            else if (c.pointeur.dedans && (survol += dt) > .08) { survol = 0; hote.classList.toggle('est-sur', !!pres()); }
            if (dt) ch.pas(dt, 24, 130, 4.2, force);
            /* départ : la chaîne se tend */
            if (parti) { var a = S.lisse(0, .46, (performance.now() - parti) / 1000); for (var i = 0; i < B.length; i++) { var b = B[i]; if (b.y0 === undefined) { b.y0 = b.y; b.z0 = b.z; } b.y = b.y0 * (1 - a) + .2 * a; b.z = b.z0 * (1 - a); } }
            else if (dt) for (i = 0; i < B.length; i++) { b = B[i]; if (!b.tenue) b.vy += Math.sin(t * .9 - i * .32) * .5 * dt; }
            ch.poser();
          },
          detruire: function () { hote.removeEventListener('pointerdown', prendre); removeEventListener('pointerup', lacher); removeEventListener('pointercancel', lacher); }
        };
      }, { champ: 26, distance: 15, ombres: 9 });
    }, function () { hote.dataset.etat3d = 'repli'; }); }
    monter(); etroit.addEventListener('change', function () { if (fini) return; if (scene) { scene.demonter(); scene = null; } dessiner(); monter(); });
    return { partir: function () { parti = performance.now(); }, revenir: function () { parti = 0; }, detruire: function () { fini = true; tailleur.disconnect(); D.removeEventListener('synboli:theme', dessiner); if (scene) scene.demonter(); secours.remove(); } };
  }

  /* Mise en ligne : les billes cuivre attendent au dessus de la chaîne, puis prennent leur place et passent au vert ------------------------ */

  function assemblage(hote, n) {
    var scene = null, fini = false, parti = false, ctx = null; n = borne(n, 1, 6);
    charger().then(function (S) {
      if (fini) return;
      scene = S.monter3D(hote, function (c) {
        ctx = c; var N = 2 * n + 7, pas = .74, places = [], suite = [], i, attente = [];
        for (i = 0; i < N; i++) { var x = (i - (N - 1) / 2) * pas, libre = i >= 3 && i < 3 + 2 * n && i % 2 === 1; places.push([x, Math.sin(i * .62) * .24, Math.cos(i * .62) * .2, i % 2 ? .4 : .5]); suite.push(libre ? 'cuivre' : i % 2 ? 'nuit' : ['acier', 'acier', 'sable'][i / 2 % 3]); if (libre) attente.push(i); }
        var ch = chaine(c, S, places, suite, true), B = ch.billes, plancher = sol(c, -1.05, .12), debut = 0;
        attente.forEach(function (k, j) { var b = B[k]; b.libre = true; b.j = j; b.hx = Math.sin(j * 2.3) * .25; b.hy = 1.12 + (j % 2) * .3; b.oy = b.hy; b.ox = b.hx; b.tenue = true; });
        return {
          taille: function (l, h) { var a = l / h, dem = Math.tan(13 * Math.PI / 180), d = Math.max(1.62 / dem, (N * pas / 2 + .5) / (dem * a)); c.camera.position.set(0, d * .1 + .3, d); c.camera.lookAt(0, .38, 0); c.camera.updateMatrixWorld(); },
          theme: function () { ch.teindre(); plancher.material.opacity = c.sombre ? .3 : .12; },
          fixe: function () { B.forEach(function (b) { if (b.libre && parti) { b.ox = b.oy = 0; b.teinte = 'vert'; } }); ch.teindre(); ch.poser(); },
          image: function (dt, t) {
            if (parti && !debut) debut = t;
            B.forEach(function (b, i) {
              if (!b.libre) return;
              if (!debut || t - debut < .16 + b.j * .085) { b.oy = b.hy + Math.sin(t * 1.7 + b.j * 1.4) * .07; b.ox = b.hx + Math.sin(t * .9 + b.j) * .05; return; }
              b.vv = (b.vv || 0) + (-b.oy * 90 - (b.vv || 0) * 9) * dt; b.oy += b.vv * dt; b.ox += -b.ox * Math.min(1, dt * 12);
              /* contact : la bille passe au vert et sa chaîne encaisse */
              if (b.oy < .06) { b.libre = b.tenue = false; b.oy = 0; b.vy = b.vv; b.teinte = 'vert'; ch.teindre(); [i - 1, i + 1].forEach(function (k) { if (B[k]) B[k].vy += b.vv * .55; }); }
            });
            if (dt) ch.pas(dt, 46, 260, 5.5); ch.poser();
          }
        };
      }, { champ: 26, distance: 12, ombres: 5, densite: 2 });
    }, function () { hote.dataset.etat3d = 'repli'; });
    return { partir: function () { parti = true; if (ctx && ctx.calme) ctx.dessiner(); }, detruire: function () { fini = true; if (scene) scene.demonter(); } };
  }

  window.Matiere = { collier: collier, assemblage: assemblage, teintes: TEINTES, molecule: molecule, charger: charger };
})();
