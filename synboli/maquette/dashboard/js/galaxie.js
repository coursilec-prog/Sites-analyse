/* Synboli, galaxie des contenus (window.Galaxie), rappel de l'ouverture du site
   Un point par texte, un anneau par image : l'accueil au centre, un bras par famille de pages, en cuivre ce qui attend d'être mis en ligne.

   var g = Galaxie(hote, { groupes: [{ nom, lien, points: [{ page, cle, image, modifie }] }], etiquettes, surPoint(point), surChoix(point), tour })
   g.maj(groupes)   g.viser(index du groupe ou -1)   g.detruire() */
(function () {
  'use strict';
  var CALME = matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]capture=1/.test(location.search);

  /* suite pseudo aléatoire fixe : la même galaxie à chaque visite */
  function suite(g) { return function () { g = (g + 0x6D2B79F5) | 0; var t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  window.Galaxie = function (hote, o) {
    o = o || {};
    var toile = document.createElement('canvas'), c = toile.getContext('2d'), couche = document.createElement('div');
    toile.setAttribute('aria-hidden', 'true'); couche.className = 'galaxie__noms'; hote.append(toile, couche);
    var L = 0, H = 0, D = 1, P = [], bras = [], couleurs = {}, image = 0, actif = false, visible = true, debut = 0, vise = -1, curseur = null, survol = null, fige = false;
    var angle = -.35, inclinaison = o.inclinaison || .66, cibleA = 0, cibleI = 0, da = 0, di = 0, eclat = [];

    function lireCouleurs() {
      var s = getComputedStyle(hote); ['acier', 'texte', 'cuivre', 'surface', 'ligne-forte', 'fond'].forEach(function (k) { couleurs[k] = s.getPropertyValue('--' + k).trim(); });
      couleurs.sombre = document.documentElement.dataset.theme !== 'clair';
    }
    function semer(groupes) {
      var alea = suite(934756), normale = function () { return Math.sqrt(-2 * Math.log(1 - alea())) * Math.cos(6.2832 * alea()); };
      P = []; bras = []; var n = Math.max(1, groupes.length - 1);
      groupes.forEach(function (g, k) {
        var N = g.points.length; if (!N) { bras.push({ nom: g.nom, lien: g.lien, ancre: null }); return; }
        var A = k ? (k - 1) / n * Math.PI * 2 : 0, etendue = k ? .5 + .5 * Math.min(1, Math.sqrt(N / 420)) : 0;
        g.points.forEach(function (p, i) {
          var x, y, z;
          if (!k) { var r = Math.pow(alea(), 1.35) * .25, t = alea() * 6.2832; x = Math.cos(t) * r; z = Math.sin(t) * r; y = normale() * .035 * (1 - r * 2); }
          else {
            var u = (i + alea()) / N, rayon = .2 + u * etendue * .84, th = A + rayon * 2.75, epais = .026 + u * .042;
            x = Math.cos(th) * rayon + normale() * epais; z = Math.sin(th) * rayon + normale() * epais; y = normale() * .022;
          }
          P.push({ x: x, y: y, z: z, k: k, p: p, t: .55 + alea() * .95 + (alea() > .94 ? .8 : 0), d: alea(), X: 0, Y: 0, Z: 0, sx: (alea() - .5) * 2.6, sz: (alea() - .5) * 2.6 });
        });
        var ra = k ? .2 + .62 * etendue * .84 : .0, ta = A + ra * 2.75;
        bras.push({ nom: g.nom, lien: g.lien, n: N, ancre: { x: Math.cos(ta) * ra, y: 0, z: Math.sin(ta) * ra }, k: k });
      });
      etiqueter();
    }
    function etiqueter() {
      couche.replaceChildren();
      if (o.etiquettes === false) return;
      bras.forEach(function (b, k) {
        if (!b.ancre) return;
        var a = document.createElement(b.lien ? 'a' : 'span'); if (b.lien) a.href = b.lien; a.className = 'galaxie__nom'; a.textContent = b.nom;
        a.addEventListener('pointerenter', function () { vise = k; }); a.addEventListener('pointerleave', function () { vise = -1; });
        a.addEventListener('focus', function () { vise = k; }); a.addEventListener('blur', function () { vise = -1; });
        couche.append(a); b.el = a; b.l = 0;
      });
    }
    function taille() {
      var r = hote.getBoundingClientRect(); if (!r.width) return; L = r.width; H = r.height; D = Math.min(2, devicePixelRatio || 1);
      toile.width = Math.round(L * D); toile.height = Math.round(H * D); toile.style.width = L + 'px'; toile.style.height = H + 'px';
      bras.forEach(function (b) { b.l = 0; });
      if (!actif) dessiner(performance.now());
    }
    var ca, sa, ci, si, R, CX, CY;
    function projeter(x, y, z, q) {
      var X = x * ca - z * sa, Z = x * sa + z * ca, Y = y * ci + Z * si, W = Z * ci - y * si, f = 3.1 / (3.1 + W);
      q.X = CX + X * R * f; q.Y = CY - Y * R * f; q.Z = f; return q;
    }
    function dessiner(t) {
      if (!L) return;
      if (!debut) debut = t;
      var e = CALME || fige ? 1 : Math.min(1, (t - debut) / 1700), entree = 1 - Math.pow(1 - e, 4), temps = CALME ? 0 : (t - debut) / 1000;
      da += (cibleA - da) * .06; di += (cibleI - di) * .06;
      var a = angle + (o.tour ? temps * .035 : Math.sin(temps * .11) * .16) + da - (1 - entree) * .9, i = inclinaison + di;
      ca = Math.cos(a); sa = Math.sin(a); ci = Math.cos(i); si = Math.sin(i);
      /* le cercle gradué tient toujours en entier : bord proche et bord lointain calculés avec la perspective */
      var sb = Math.sin(inclinaison + .03) * 1.17, cb = Math.cos(inclinaison - .06) * 1.17, pres = sb * 3.1 / (3.1 - cb), loin = sb * 3.1 / (3.1 + cb), bord = o.bord === undefined ? 10 : o.bord;
      R = Math.min(L * (o.ampleur || .405), (H - bord * 2) / (pres + loin)); CX = L * (o.centreX || .5); CY = o.centreY ? H * o.centreY : bord + loin * R + (H - bord * 2 - (pres + loin) * R) / 2;
      c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, L, H);
      graduation(entree);
      /* points rangés par profondeur : un seul tracé par niveau, dessin rapide */
      var niveaux = 5, chemins = [], anneaux = [], modifs = [], q = {}, k, n;
      for (k = 0; k < niveaux * 2; k++) { chemins.push(new Path2D()); anneaux.push(new Path2D()); }
      for (k = 0; k < P.length; k++) {
        var p = P[k], m = 1 - entree;
        projeter(p.x + p.sx * m, p.y, p.z + p.sz * m, p);
        var taillePoint = p.t * (.35 + .65 * Math.pow(p.Z, 2.2)) * (R > 260 ? 1.12 : .95);
        n = Math.max(0, Math.min(niveaux - 1, Math.floor((p.Z - .78) / .6 * niveaux)));
        if (vise >= 0 && vise !== p.k) n += niveaux;
        if (p.p.modifie) { modifs.push(p); continue; }
        var ch = p.p.image ? anneaux[n] : chemins[n], ray = p.p.image ? taillePoint + .9 : taillePoint;
        ch.moveTo(p.X + ray, p.Y); ch.arc(p.X, p.Y, ray, 0, 6.2832);
      }
      c.fillStyle = couleurs.acier; c.strokeStyle = couleurs.sombre ? couleurs.texte : couleurs.acier; c.lineWidth = .8;
      for (k = 0; k < niveaux * 2; k++) {
        var base = .34 + (k % niveaux) / (niveaux - 1) * .62; if (k >= niveaux) base *= .22;
        c.globalAlpha = base * entree; c.fill(chemins[k]); c.globalAlpha = base * .8 * entree; c.stroke(anneaux[k]);
      }
      /* modifications en attente : cible de visée, comme les candidats retenus du site */
      c.fillStyle = c.strokeStyle = couleurs.cuivre; c.lineWidth = 1;
      modifs.forEach(function (p2, z) {
        c.globalAlpha = entree; c.beginPath(); c.arc(p2.X, p2.Y, 2.6, 0, 6.2832); c.fill();
        if (z < 40) viseur(p2.X, p2.Y, 6 + (CALME ? 0 : Math.sin(temps * 2 + z) * .8), 4);
      });
      eclat = eclat.filter(function (x) { var v = (t - x.t) / 1800; if (v > 1) return false; c.globalAlpha = (1 - v) * .8; c.strokeStyle = couleurs.cuivre; c.beginPath(); c.arc(x.p.X, x.p.Y, 3 + v * 22, 0, 6.2832); c.stroke(); return true; });
      noms(entree);
      if (survol) { c.globalAlpha = 1; c.strokeStyle = couleurs.texte; c.beginPath(); c.arc(survol.X, survol.Y, 6, 0, 6.2832); c.stroke(); viseur(survol.X, survol.Y, 9, 5); }
      c.globalAlpha = 1;
    }
    function viseur(x, y, r, l) { c.beginPath(); c.moveTo(x - r - l, y); c.lineTo(x - r, y); c.moveTo(x + r, y); c.lineTo(x + r + l, y); c.moveTo(x, y - r - l); c.lineTo(x, y - r); c.moveTo(x, y + r); c.lineTo(x, y + r + l); c.stroke(); }
    function graduation(entree) {
      var q = {}, k; c.strokeStyle = couleurs['ligne-forte']; c.lineWidth = 1; c.globalAlpha = entree;
      [1.12, .62].forEach(function (r, z) {
        c.beginPath(); c.setLineDash(z ? [5, 7] : []);
        for (k = 0; k <= 96; k++) { var a = k / 96 * 6.28319 * entree; projeter(Math.cos(a) * r, 0, Math.sin(a) * r, q); if (k) c.lineTo(q.X, q.Y); else c.moveTo(q.X, q.Y); }
        c.stroke();
      });
      c.setLineDash([]); c.beginPath();
      for (k = 0; k < 48 * entree; k++) { var b = k / 48 * 6.28319, l = k % 4 ? .02 : .05; projeter(Math.cos(b) * 1.12, 0, Math.sin(b) * 1.12, q); var x = q.X, y = q.Y; projeter(Math.cos(b) * (1.12 + l), 0, Math.sin(b) * (1.12 + l), q); c.moveTo(x, y); c.lineTo(q.X, q.Y); }
      c.stroke();
    }
    function noms(entree) {
      if (o.etiquettes === false) return;
      var q = {}, poses = [];
      c.strokeStyle = couleurs.texte; c.fillStyle = couleurs.fond; c.lineWidth = 1;
      bras.forEach(function (b, k) {
        if (!b.ancre) return; projeter(b.ancre.x, b.ancre.y, b.ancre.z, q); if (!b.l) b.l = b.el.offsetWidth;
        var X = q.X, Y = q.Y, dr = X >= CX ? 1 : -1, y = Y + (Y > CY ? 1 : -1) * (k ? H * .1 : 0) - (k ? 0 : H * .19), x = X + dr * (k ? 34 : 40);
        if (dr > 0 && x + b.l > L - 6) x = L - 6 - b.l; if (dr < 0 && x - b.l < 6) x = 6 + b.l;
        y = Math.max(12, Math.min(H - 14, y));
        poses.forEach(function (z) { if (Math.abs(z.y - y) < 20 && z.a < (dr > 0 ? x + b.l : x) + 8 && z.b > (dr > 0 ? x : x - b.l) - 8) y = z.y + (y >= z.y ? 20 : -20); });
        poses.push({ y: y, a: dr > 0 ? x : x - b.l, b: dr > 0 ? x + b.l : x });
        c.globalAlpha = entree * (vise >= 0 && vise !== k ? .25 : .6); c.beginPath(); c.moveTo(X, Y);
        var ga = dr > 0 ? x : x - b.l; if (X > ga - 8 && X < ga + b.l + 8) c.lineTo(X, y + (Y > y ? 9 : -9)); else { c.lineTo(X + (x - X) * .4, y); c.lineTo(x - dr * 6, y); }
        c.stroke();
        c.globalAlpha = entree; c.beginPath(); c.arc(X, Y, 3, 0, 6.2832); c.fill(); c.stroke();
        b.el.style.transform = 'translate(' + Math.round(dr > 0 ? x : x - b.l) + 'px,' + Math.round(y - 9) + 'px)'; b.el.style.opacity = entree * (vise >= 0 && vise !== k ? .4 : 1);
      });
    }
    function plusProche(x, y) {
      var m = null, d = 196; for (var k = 0; k < P.length; k++) { var p = P[k], e = (p.X - x) * (p.X - x) + (p.Y - y) * (p.Y - y); if (p.p.modifie) e *= .4; if (e < d) { d = e; m = p; } } return m;
    }
    function boucle(t) { if (!actif) return; dessiner(t); image = requestAnimationFrame(boucle); }
    function lancer() { var v = visible && !document.hidden && !CALME; if (v && !actif) { actif = true; image = requestAnimationFrame(boucle); } if (!v) { actif = false; cancelAnimationFrame(image); if (CALME) dessiner(performance.now()); } }

    hote.addEventListener('pointermove', function (ev) {
      if (ev.pointerType === 'touch') return; var r = hote.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      cibleA = (x / L - .5) * .34; cibleI = (y / H - .5) * -.12;
      if (!o.surPoint) return; var p = ev.target.closest('.galaxie__nom') ? null : plusProche(x, y);
      if (p !== survol) { survol = p; toile.style.cursor = p ? 'pointer' : ''; }
      o.surPoint(p ? p.p : null, p ? p.X : 0, p ? p.Y : 0); if (CALME) dessiner(performance.now());
    });
    hote.addEventListener('pointerleave', function () { cibleA = cibleI = 0; survol = null; if (o.surPoint) o.surPoint(null); if (CALME) dessiner(performance.now()); });
    toile.addEventListener('click', function (ev) { if (!o.surChoix) return; var r = hote.getBoundingClientRect(), p = plusProche(ev.clientX - r.left, ev.clientY - r.top); if (p) o.surChoix(p.p); });
    var ro = new ResizeObserver(taille), io = new IntersectionObserver(function (e) { visible = e[0].isIntersecting; lancer(); });
    function theme() { lireCouleurs(); if (!actif) dessiner(performance.now()); }
    ro.observe(hote); io.observe(hote); document.addEventListener('visibilitychange', lancer); document.addEventListener('tableau:theme', theme);
    lireCouleurs(); semer(o.groupes || []); taille(); lancer();
    return {
      maj: function (g) { fige = true; semer(g); if (!actif) dessiner(performance.now()); },
      viser: function (k) { vise = k; if (!actif) dessiner(performance.now()); },
      pulser: function (page) { var l = P.filter(function (p) { return p.p.page === page; }); if (l.length) eclat.push({ t: performance.now(), p: l[Math.floor(Math.random() * l.length)] }); },
      detruire: function () { actif = false; cancelAnimationFrame(image); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', lancer); document.removeEventListener('tableau:theme', theme); hote.replaceChildren(); }
    };
  };
})();
