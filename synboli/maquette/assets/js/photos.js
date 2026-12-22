/* Synboli, photographies du laboratoire
   Les vraies photos du kit presse et leur révélation « tirage photographique »

   1. Contexte : capture, mouvement réduit, GSAP, contrat SynboliMotion
   2. Plaques [data-plaque] : masque qui s'ouvre, bichromie qui se développe, recadrage interne, lecture mono au survol
   3. Cadres photo existants (.photo) : développement sobre, sans masque
   4. Tirage [data-tirage] : la grande séquence de l'accueil, de la plaque cadrée au plein écran
   5. Bande [data-bande] : trois plaques qui glissent avec le défilement
   6. Profondeur : sur les photos du laboratoire, chaque point se déplace selon sa distance (cartes dans img/presse/profondeur),
      au pointeur et au défilement ; jamais sur un portrait ni sur la photo d'équipe
   7. Filets de sécurité et interface publique window.SynboliPhotos

   Avec ?capture=1 ou si l'on réduit les animations : rien n'est armé, tout reste à l'état final de photos.css
   Sans GSAP : repli par IntersectionObserver et transitions CSS ; la séquence et la bande gardent leur mise en page statique
   Aucun texte visible n'est écrit ici : la lecture au survol recopie la légende de la plaque */
(function () {
  'use strict';

  /* 1. Contexte */
  var doc = document;
  var racine = doc.documentElement;
  var capture = racine.classList.contains('capture') || /[?&]capture=1/.test(window.location.search);
  var reduit = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var mouvement = window.SynboliMotion || null;
  var gsap = window.gsap;
  var ST = window.ScrollTrigger;
  var avecGsap = !!(gsap && ST);
  /* Si le moteur de mouvement a renoncé alors que GSAP est là, on ne bouge pas non plus.
     Sans GSAP, il rend la main aux révélations CSS de la version 1 : notre repli par observateur reste dans ce ton */
  var anime = !capture && !reduit && !(avecGsap && mouvement && mouvement.actif === false);
  var avecObservateur = 'IntersectionObserver' in window;
  var survolFin = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  var etats = [];
  var nettoyages = [];

  function tous(sel, racineEl) { return Array.prototype.slice.call((racineEl || doc).querySelectorAll(sel)); }
  function borne(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lisse(v) { return v * v * (3 - 2 * v); }

  /* Appelle fn quand le préchargeur et le rideau de transition sont finis, tout de suite s'il n'y en a pas */
  function quandPret(fn) {
    var fait = false;
    function va() { if (fait) return; fait = true; fn(); }
    var m = window.SynboliMotion;
    if (m && typeof m.surPret === 'function') {
      try { m.surPret(va); } catch (e) { va(); }
      setTimeout(va, 8000);
    } else {
      doc.addEventListener('motion:pret', va, { once: true });
      requestAnimationFrame(function () { requestAnimationFrame(va); });
    }
  }

  /* Avec le défilement doux (Lenis), le défilement est déjà lissé : on amortit moins les animations frottées */
  function frotte(base) {
    var m = window.SynboliMotion;
    return m && m.lenis ? Math.min(base, .25) : base;
  }

  function dansEcran(el) {
    var r = el.getBoundingClientRect();
    var h = window.innerHeight || racine.clientHeight;
    return r.width > 0 && r.top < h * .9 && r.bottom > h * .06;
  }

  /* 2. Plaques */

  /* La lecture mono au survol recopie le numéro et la date de la légende, rien n'est inventé ici */
  function poserLecture(fig) {
    var cadre = fig.querySelector('.plaque__cadre');
    var legende = fig.querySelector('figcaption, .legende');
    if (!cadre || !legende || cadre.querySelector('.plaque__lecture')) return;
    var num = legende.querySelector('.legende__num');
    var temps = legende.querySelector('time');
    var date = fig.getAttribute('data-date') || (temps ? temps.textContent : '');
    if (!date) {
      var morceaux = tous('span', legende).filter(function (s) { return s !== num; });
      var texte = morceaux.length ? morceaux[morceaux.length - 1].textContent : '';
      var virgule = texte.lastIndexOf(',');
      if (virgule > -1) date = texte.slice(virgule + 1);
    }
    var lignes = [num ? num.textContent : '', date].map(function (t) { return (t || '').trim(); }).filter(Boolean);
    if (!lignes.length) return;
    var lecture = doc.createElement('span');
    lecture.className = 'plaque__lecture';
    lecture.setAttribute('aria-hidden', 'true');
    lignes.forEach(function (t) { var s = doc.createElement('span'); s.textContent = t; lecture.appendChild(s); });
    cadre.appendChild(lecture);
  }

  /* p va de 0 à 1 : le masque s'ouvre d'abord, les couleurs se développent ensuite */
  function appliquer(e) {
    var o = 1 - Math.pow(1 - borne(e.p / .8), 3);
    var d = lisse(borne((e.p - .25) / .75));
    e.fig.style.setProperty('--plaque-o', o.toFixed(4));
    e.fig.style.setProperty('--plaque-dev', d.toFixed(4));
    if (e.p >= .999) terminer(e);
  }

  function terminer(e) {
    if (e.fini) return;
    e.fini = true;
    clearTimeout(e.veille);
    if (e.tween) { e.tween.kill(); e.tween = null; }
    if (e.declencheur) { e.declencheur.kill(); e.declencheur = null; }
    e.fig.classList.remove('plaque--css', 'est-revelee');
    e.fig.classList.add('est-developpee');
    e.fig.style.removeProperty('--plaque-o');
    e.fig.style.removeProperty('--plaque-dev');
  }

  /* La progression ne recule jamais ; passé la moitié, le tirage va seul jusqu'au bout */
  function viser(e, cible, duree, retard, courbe) {
    if (e.fini || cible <= e.cible) return;
    e.cible = cible >= .5 ? 1 : cible;
    if (!avecGsap) { e.p = 1; terminer(e); return; }
    if (e.tween) e.tween.kill();
    e.tween = gsap.to(e, {
      p: e.cible,
      duration: duree || (e.cible === 1 ? 1.7 : .6),
      delay: retard || 0,
      ease: courbe || 'power2.out',
      onUpdate: function () { appliquer(e); }
    });
  }

  function armerPlaque(fig, rang) {
    var cadre = fig.querySelector('.plaque__cadre');
    if (!cadre || fig.classList.contains('plaque--vive')) return null;
    var e = { fig: fig, cadre: cadre, p: 0, cible: 0, fini: false, tween: null, declencheur: null, veille: 0, souris: { x: 0, y: 0 } };
    fig.classList.add('plaque--vive');
    etats.push(e);

    if (!avecGsap) {
      /* Repli sans GSAP : transitions CSS déclenchées à l'entrée dans l'écran.
         On observe la figure et non le cadre : un cadre encore masqué par son clip-path ne croise jamais l'écran pour l'observateur */
      fig.classList.add('plaque--css');
      if (!avecObservateur) { terminer(e); return e; }
      var obs = new IntersectionObserver(function (entrees) {
        entrees.forEach(function (en) {
          if (!en.isIntersecting) return;
          obs.disconnect();
          fig.classList.add('est-revelee');
          setTimeout(function () { terminer(e); }, 2500);
        });
      }, { threshold: .18, rootMargin: '0px 0px -6% 0px' });
      quandPret(function () { obs.observe(fig); });
      return e;
    }

    appliquer(e);

    /* Dans une bande, les plaques se révèlent l'une après l'autre */
    var piste = fig.closest('.bande__piste');
    var decalage = piste ? Math.min(30, 11 * Math.max(0, tous('[data-plaque]', piste).indexOf(fig))) : 0;
    function suivre(self) { viser(e, self.progress); }
    e.declencheur = ST.create({
      trigger: cadre,
      start: 'clamp(top ' + (94 - decalage) + '%)',
      end: 'clamp(top ' + (30 - decalage) + '%)',
      onUpdate: suivre,
      onRefresh: suivre
    });

    /* Recadrage interne : l'image, un peu plus grande que son cadre, glisse plus lentement que lui */
    gsap.fromTo(fig, { '--plaque-par': -2.2 }, {
      '--plaque-par': 2.2, ease: 'none',
      scrollTrigger: { trigger: cadre, start: 'top bottom', end: 'bottom top', scrub: frotte(.4) }
    });

    /* Survol : l'image suit très légèrement le pointeur */
    if (survolFin) {
      var boite = null;
      var poser = function () {
        fig.style.setProperty('--plaque-mx', e.souris.x.toFixed(2));
        fig.style.setProperty('--plaque-my', e.souris.y.toFixed(2));
      };
      cadre.addEventListener('pointerenter', function () { boite = cadre.getBoundingClientRect(); });
      cadre.addEventListener('pointermove', function (ev) {
        if (!e.fini || cadre.querySelector('.photo-relief')) return;
        if (!boite) boite = cadre.getBoundingClientRect();
        var ax = Math.min(6, boite.width * .01), ay = Math.min(6, boite.height * .01);
        gsap.to(e.souris, {
          x: -((ev.clientX - boite.left) / boite.width - .5) * 2 * ax,
          y: -((ev.clientY - boite.top) / boite.height - .5) * 2 * ay,
          duration: .9, ease: 'power3.out', overwrite: true, onUpdate: poser
        });
      });
      cadre.addEventListener('pointerleave', function () {
        boite = null;
        gsap.to(e.souris, { x: 0, y: 0, duration: 1.2, ease: 'power3.out', overwrite: true, onUpdate: poser });
      });
    }

    /* Veille : une plaque visible depuis un moment ne reste jamais à moitié tirée */
    if (avecObservateur) {
      var garde = new IntersectionObserver(function (entrees) {
        entrees.forEach(function (en) {
          clearTimeout(e.veille);
          if (e.fini) { garde.disconnect(); return; }
          if (en.isIntersecting) e.veille = setTimeout(function () { viser(e, 1); }, 1900);
        });
      }, { threshold: .3 });
      garde.observe(fig);
    }
    return e;
  }

  function plaques() {
    var liste = tous('[data-plaque]');
    liste.forEach(poserLecture);
    if (!anime) { liste.forEach(function (fig) { fig.classList.add('est-developpee'); }); return; }
    liste.forEach(armerPlaque);
    /* Les plaques déjà à l'écran au chargement se tirent d'elles mêmes, une fois le rideau levé */
    quandPret(function () {
      var rang = 0;
      etats.forEach(function (e) {
        if (!avecGsap || e.fini || e.cible >= .5 || !dansEcran(e.cadre)) return;
        viser(e, 1, 2.4, .2 + rang * .14, 'sine.inOut');
        rang += 1;
      });
    });
  }

  /* 3. Cadres photo existants : uniquement ceux que personne d'autre n'anime */
  function cadresExistants() {
    if (!anime || !avecObservateur) return;
    var liste = tous('.photo').filter(function (el) {
      if (el.closest('[data-plaque], .plaque, [data-industries-suiveur], [data-sans-tirage], .entete, .menu-mobile, dialog')) return false;
      if (el.hasAttribute('data-revele') || el.hasAttribute('data-parallaxe')) return false;
      if (el.querySelector('[data-revele], [data-parallaxe]')) return false;
      return !!el.querySelector('img');
    });
    if (!liste.length) return;
    liste.forEach(function (el) { el.classList.add('photo--tirage'); });
    var obs = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (en) {
        if (!en.isIntersecting) return;
        obs.unobserve(en.target);
        en.target.classList.add('est-developpee');
      });
    }, { threshold: .3, rootMargin: '0px 0px -6% 0px' });
    quandPret(function () { liste.forEach(function (el) { obs.observe(el); }); });
    nettoyages.push(function () {
      obs.disconnect();
      liste.forEach(function (el) { el.classList.remove('photo--tirage'); });
    });
  }

  /* 4. Tirage : la séquence de l'accueil */
  function tirage(section) {
    var scene = section.querySelector('.tirage__scene');
    var image = section.querySelector('.tirage__image');
    var img = image ? image.querySelector('img') : null;
    var reperes = section.querySelector('.tirage__reperes');
    if (!scene || !img || !reperes || !anime || !avecGsap || typeof gsap.matchMedia !== 'function') return;

    var voile = section.querySelector('.tirage__voile');
    var note = section.querySelector('.tirage__note');
    var accroche = section.querySelector('.tirage__vitre .tirage__accroche');
    var surtitres = tous('.tirage__accroche .surtitre', section);
    var premieres = tous('.tirage__titre .tirage__ligne:first-child > span', section);
    var secondes = tous('.tirage__titre .tirage__ligne:nth-child(2) > span', section);
    var fiche = note ? tous('.tirage__texte, .specs__titre, .specs__ligne', note) : [];
    var mm = gsap.matchMedia();

    section.classList.add('tirage--anime');
    nettoyages.push(function () {
      mm.revert();
      section.classList.remove('tirage--anime', 'tirage--epingle', 'tirage--mobile');
    });

    /* Ordinateur : la scène reste collée (position sticky, aucun épinglage ScrollTrigger), la plaque grandit jusqu'au plein écran */
    mm.add('(min-width: 900px) and (min-height: 620px)', function () {
      section.classList.add('tirage--epingle');

      /* L'image a la taille de la scène ; on calcule l'échelle et le décalage qui la logent exactement dans le cadre de départ */
      function mesurer() {
        var W = scene.clientWidth, H = scene.clientHeight;
        var fw = reperes.offsetWidth, fh = reperes.offsetHeight;
        if (!W || !H || !fw || !fh) return;
        var ratio = (parseFloat(img.getAttribute('width')) / parseFloat(img.getAttribute('height'))) || (16 / 9);
        var rw = Math.max(W, H * ratio), rh = rw / ratio;
        section.style.setProperty('--tirage-s0', Math.max(fw / rw, fh / rh).toFixed(5));
        section.style.setProperty('--tirage-tx', (reperes.offsetLeft + fw / 2 - W / 2).toFixed(2) + 'px');
        section.style.setProperty('--tirage-ty', (reperes.offsetTop + fh / 2 - H / 2).toFixed(2) + 'px');
      }
      mesurer();
      ST.addEventListener('refreshInit', mesurer);

      gsap.set(section, { '--tirage-o': 0, '--tirage-e': 0, '--tirage-dev': 0, '--tirage-z': 0 });

      /* Entrée : le masque de la plaque s'ouvre et le titre monte pendant que la scène arrive */
      var entree = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: section, start: 'top 86%', end: 'top top', scrub: frotte(.5) }
      });
      entree.to(section, { '--tirage-o': 1, duration: .6, ease: 'power2.out' }, .1)
        .fromTo(surtitres, { autoAlpha: 0 }, { autoAlpha: 1, duration: .25 }, .2)
        .fromTo(premieres, { yPercent: 128 }, { yPercent: 0, duration: .5, ease: 'power3.out' }, .26)
        .fromTo(secondes, { yPercent: 128 }, { yPercent: 0, duration: .5, ease: 'power3.out' }, .38)
        .to({}, { duration: .1 });

      /* Scène collée : la plaque passe au plein écran, les couleurs se développent, la fiche du laboratoire se pose */
      var suite = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: frotte(.6) }
      });
      suite.to(section, { '--tirage-e': 1, duration: .5, ease: 'power2.inOut' }, .03)
        .to(section, { '--tirage-dev': 1, duration: .5, ease: 'power1.inOut' }, .1)
        .to(section, { '--tirage-z': 1, duration: .47 }, .53);
      if (voile) suite.fromTo(voile, { opacity: 0 }, { opacity: 1, duration: .26 }, .3);
      if (note) suite.fromTo(note, { autoAlpha: 0 }, { autoAlpha: 1, duration: .08 }, .52);
      if (fiche.length) suite.fromTo(fiche, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: .11, stagger: .035, ease: 'power2.out' }, .56);

      return function () {
        ST.removeEventListener('refreshInit', mesurer);
        section.classList.remove('tirage--epingle');
        ['--tirage-s0', '--tirage-tx', '--tirage-ty'].forEach(function (v) { section.style.removeProperty(v); });
      };
    });

    /* Téléphone et petits écrans : aucun épinglage, la plaque passe du cadre à la pleine largeur en traversant l'écran */
    mm.add('(max-width: 899px), (max-height: 619px)', function () {
      section.classList.add('tirage--mobile');
      gsap.set(section, { '--tirage-e': 0, '--tirage-dev': 0 });

      gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: image, start: 'top 95%', end: 'top 18%', scrub: frotte(.4) }
      }).to(section, { '--tirage-e': 1, duration: .72, ease: 'power2.inOut' }, .16)
        .to(section, { '--tirage-dev': 1, duration: .7, ease: 'power1.inOut' }, .3);

      if (accroche) {
        gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: accroche, start: 'top 90%', end: 'top 54%', scrub: frotte(.4) }
        }).fromTo(surtitres, { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }, 0)
          .fromTo(premieres, { yPercent: 128 }, { yPercent: 0, duration: .6, ease: 'power3.out' }, .1)
          .fromTo(secondes, { yPercent: 128 }, { yPercent: 0, duration: .6, ease: 'power3.out' }, .3);
      }
      if (note && fiche.length) {
        gsap.fromTo(fiche, { autoAlpha: 0, y: 16 }, {
          autoAlpha: 1, y: 0, duration: .8, stagger: .08, ease: 'power2.out',
          scrollTrigger: { trigger: note, start: 'top 88%', once: true }
        });
      }

      return function () { section.classList.remove('tirage--mobile'); };
    });
  }

  /* 5. Bande : la piste dépasse l'écran et glisse pendant que l'on défile, sans rien épingler */
  function bande(el) {
    var piste = el.querySelector('.bande__piste');
    if (!piste || !anime || !avecGsap) return;
    el.classList.add('bande--defile');
    /* La piste part un peu en retrait à droite : la première plaque est alignée sur la marge quand la bande entre dans l'écran */
    function course() { return Math.max(0, piste.scrollWidth - el.clientWidth); }
    /* d'une photo à l'autre : chaque plaque pivote vers le centre de l'écran, comme des panneaux le long d'une galerie */
    var panneaux = tous('[data-plaque]', piste);
    function orienter() {
      var x = parseFloat(gsap.getProperty(piste, 'x')) || 0, w = el.clientWidth;
      panneaux.forEach(function (p) {
        var c = (p.offsetLeft + p.offsetWidth / 2 + x) / w - .5, k = Math.max(-1, Math.min(1, c));
        p.style.setProperty('--plaque-ry', (k * -16).toFixed(2) + 'deg'); p.style.setProperty('--plaque-tz', (-Math.abs(k) * 90).toFixed(1) + 'px');
      });
    }
    var glisse = gsap.fromTo(piste, { x: function () { return course() * .22; } }, {
      x: function () { return -course(); },
      ease: 'none',
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: frotte(.6), invalidateOnRefresh: true },
      onUpdate: orienter
    });
    orienter();
    nettoyages.push(function () {
      if (glisse.scrollTrigger) glisse.scrollTrigger.kill();
      glisse.kill();
      piste.style.removeProperty('transform');
      el.classList.remove('bande--defile');
    });
  }

  /* 6. Profondeur : un seul contexte WebGL pour toute la page, son image est recopiée dans la toile posée sur chaque photo */
  var SOMMETS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  var COULEURS = 'precision mediump float;varying vec2 v;uniform sampler2D photo,carte;uniform vec4 cadre;uniform vec2 oeil;' +
    'float p(vec2 u){return texture2D(carte,u).r;}' +
    'void main(){vec2 u=cadre.xy+vec2(v.x,1.-v.y)*cadre.zw,q=u;for(int i=0;i<7;i++){q=u-oeil*(p(q)-.34);}' +
    'vec2 e=vec2(.006,0.);vec2 g=vec2(p(q+e.xy)-p(q-e.xy),p(q+e.yx)-p(q-e.yx));' +
    'vec3 c=texture2D(photo,clamp(q,.001,.999)).rgb;gl_FragColor=vec4(c*(1.+clamp(dot(g,oeil)*42.,-.22,.3)),1.);}';
  function profondeur() {
    if (!anime) return;
    var cibles = tous('.plaque__cadre img, .tirage__image img').filter(function (i) { return /labo-(tubes|flacon-[a-z]+)-\d+\.webp/.test(i.getAttribute('src') || ''); });
    if (!cibles.length || !avecObservateur) return;
    var toile = doc.createElement('canvas');
    var gl = null;
    try { gl = toile.getContext('webgl', { alpha: false, antialias: false, depth: false }); } catch (e) { gl = null; }
    if (!gl) return;
    var compiler = function (type, code) { var s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return s; };
    var prog = gl.createProgram();
    gl.attachShader(prog, compiler(gl.VERTEX_SHADER, SOMMETS));
    gl.attachShader(prog, compiler(gl.FRAGMENT_SHADER, COULEURS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(prog, 0, 'a');
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    var u = { cadre: gl.getUniformLocation(prog, 'cadre'), oeil: gl.getUniformLocation(prog, 'oeil') };
    gl.uniform1i(gl.getUniformLocation(prog, 'photo'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'carte'), 1);
    var texture = function (source) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(function (r) { gl.texParameteri(gl.TEXTURE_2D, r[0], r[1]); });
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      return t;
    };
    var scenes = [];
    var image = 0;
    var avant = 0;

    function charger(e) {
      if (e.charge) return;
      e.charge = true;
      var nom = /labo-(tubes|flacon-[a-z]+)-/.exec(e.img.getAttribute('src'))[0];
      var carte = new Image();
      var photo = new Image();
      var pret = function (i) { return i.decode ? i.decode() : new Promise(function (ok, non) { i.onload = ok; i.onerror = non; }); };
      var base = e.img.getAttribute('src').replace(/labo-[^/]+$/, '');
      carte.src = base + 'profondeur/' + nom.slice(0, -1) + '.webp';
      photo.src = base + nom + (e.grand ? '2400' : '1440') + '.webp';
      if (e.grand && window.innerWidth * (window.devicePixelRatio || 1) < 1700) photo.src = base + nom + '1440.webp';
      Promise.all([pret(carte), pret(photo)]).then(function () {
        if (gl.isContextLost()) return;
        e.carte = texture(carte);
        e.photo = texture(photo);
        e.ratio = photo.naturalWidth / photo.naturalHeight;
        e.img.parentNode.insertBefore(e.toile, e.img.nextSibling);
        e.sale = true;
        lancer();
      }).catch(function () { /* la photo simple reste en place */ });
    }

    function peindre(e) {
      var l = e.img.offsetWidth, h = e.img.offsetHeight;
      if (!l || !h || !e.photo) return;
      var d = Math.min(window.devicePixelRatio || 1, e.grand ? 1.25 : 1.75), L = Math.round(l * d), H = Math.round(h * d);
      if (e.toile.width !== L || e.toile.height !== H) { e.toile.width = L; e.toile.height = H; }
      if (toile.width < L || toile.height < H) { toile.width = Math.max(toile.width, L); toile.height = Math.max(toile.height, H); }
      var r = L / H, pos = window.getComputedStyle(e.img).objectPosition.split(' ').map(parseFloat);
      var w = r > e.ratio ? 1 : r / e.ratio, k = r > e.ratio ? e.ratio / r : 1, marge = .955;
      var x = (1 - w) * (pos[0] || 0) / 100, y = (1 - k) * (pos[1] || 0) / 100;
      gl.viewport(0, 0, L, H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.photo);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, e.carte);
      gl.uniform4f(u.cadre, x + w * (1 - marge) / 2, y + k * (1 - marge) / 2, w * marge, k * marge);
      gl.uniform2f(u.oeil, e.x * .036, e.y * .036);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      e.trait.drawImage(toile, 0, toile.height - H, L, H, 0, 0, L, H);
    }
    function boucle(t) {
      image = 0;
      var dt = Math.min(.05, (t - (avant || t)) / 1000); avant = t;
      var actif = false;
      scenes.forEach(function (e) {
        if (!e.visible || !e.photo) return;
        var b = e.zone.getBoundingClientRect(), h = window.innerHeight;
        var cx = e.px, cy = e.py - ((b.top + b.height / 2) / h - .5) * .9;
        var ax = (cx - e.x) * 70 - e.vx * 13, ay = (cy - e.y) * 70 - e.vy * 13;
        e.vx += ax * dt; e.vy += ay * dt;
        var nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
        if (e.sale || Math.abs(nx - e.x) + Math.abs(ny - e.y) > .0004) { e.x = nx; e.y = ny; peindre(e); e.sale = false; }
        if (Math.abs(cx - nx) + Math.abs(cy - ny) + Math.abs(e.vx) + Math.abs(e.vy) > .002) actif = true;
      });
      if (actif) image = requestAnimationFrame(boucle); else avant = 0;
    }
    function lancer() { if (!image) image = requestAnimationFrame(boucle); }

    cibles.forEach(function (img) {
      var zone = img.closest('.plaque, .tirage__scene') || img.parentNode;
      var e = { img: img, zone: zone, grand: !!img.closest('.tirage'), toile: doc.createElement('canvas'), x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0, visible: false, charge: false, photo: null, sale: true };
      e.toile.className = 'photo-relief';
      e.toile.setAttribute('aria-hidden', 'true');
      e.trait = e.toile.getContext('2d', { alpha: false });
      scenes.push(e);
      if (survolFin) {
        zone.addEventListener('pointermove', function (ev) {
          var b = zone.getBoundingClientRect();
          e.px = -((ev.clientX - b.left) / b.width - .5) * 2; e.py = -((ev.clientY - b.top) / b.height - .5) * 2; lancer();
        });
        zone.addEventListener('pointerleave', function () { e.px = e.py = 0; lancer(); });
      }
      new IntersectionObserver(function (l) { e.visible = l[l.length - 1].isIntersecting; if (e.visible) { charger(e); lancer(); } }, { rootMargin: '30% 0px' }).observe(zone);
      if ('ResizeObserver' in window) new ResizeObserver(function () { e.sale = true; lancer(); }).observe(img);
    });
    window.addEventListener('scroll', lancer, { passive: true });
    toile.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); scenes.forEach(function (e) { e.toile.remove(); e.photo = null; }); });
    nettoyages.push(function () { scenes.forEach(function (e) { e.toile.remove(); e.photo = null; }); });
  }

  /* 7. Filets de sécurité */

  /* Tout remettre à l'état final : rien ne reste masqué si quelque chose se passe mal */
  function secours() {
    etats.forEach(function (e) { e.p = 1; terminer(e); });
    tous('[data-plaque]').forEach(function (fig) {
      fig.classList.remove('plaque--css', 'est-revelee');
      fig.classList.add('est-developpee');
    });
    nettoyages.forEach(function (fn) { try { fn(); } catch (e) { /* on continue */ } });
    nettoyages = [];
  }

  var minuterie = 0;
  function actualiser() {
    if (!avecGsap || !anime) return;
    clearTimeout(minuterie);
    minuterie = setTimeout(function () { ST.sort(); ST.refresh(); }, 80);
  }

  function demarrer() {
    try {
      if (avecGsap) gsap.registerPlugin(ST);
      tous('[data-bande]').forEach(bande);
      tous('[data-tirage]').forEach(tirage);
      plaques();
      cadresExistants();
      profondeur();
      if (avecGsap && anime) {
        if (doc.readyState === 'complete') actualiser(); else window.addEventListener('load', actualiser, { once: true });
        if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(actualiser);
      }
    } catch (erreur) {
      secours();
      if (window.console && console.warn) console.warn('photos.js', erreur);
    }
  }

  window.SynboliPhotos = {
    actif: anime,
    /* Révèle tout de suite une plaque (ou toutes) : utile si un contenu est affiché autrement que par le défilement */
    reveler: function (fig) {
      etats.forEach(function (e) { if (!fig || e.fig === fig) { if (avecGsap) viser(e, 1); else { e.p = 1; terminer(e); } } });
    },
    /* Arme une plaque ajoutée après le chargement */
    armer: function (fig) {
      if (!fig) return;
      poserLecture(fig);
      if (!anime) { fig.classList.add('est-developpee'); return; }
      armerPlaque(fig);
      actualiser();
    },
    actualiser: actualiser,
    secours: secours
  };

  demarrer();
  window.addEventListener('beforeprint', secours);
})();
