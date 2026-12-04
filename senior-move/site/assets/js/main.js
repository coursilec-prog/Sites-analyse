/* Senior Move : interactions communes
   Un seul moteur d'animation : une boucle requestAnimationFrame qui lit, lisse, puis écrit.
   Les scripts de page s'y branchent avec window.SM (voir DESIGN.md, partie Mouvement). */
(() => {
  const d = document;
  const root = d.documentElement;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  root.classList.toggle('calm', calm);
  root.classList.toggle('fine', fine);

  /* ---------- Moteur ---------- */
  const top = $('[data-top]');
  const lane = $('.lane');
  const dock = $('[data-dock]');
  const bar = $('[data-bar]');
  const frames = new Set(); // fonctions de page appelées à chaque image active : fn({ y, v, vh, max })
  const items = []; // éléments pilotés par le défilement
  let y = scrollY, lastY = y, v = 0, vh = innerHeight, max = 1;
  let laneP = 0, running = false, idle = 0, typing = false;
  const barAway = new Set(); // formulaires et bandeaux d'appel visibles : la barre mobile s'efface

  const measure = () => { vh = innerHeight; max = Math.max(1, root.scrollHeight - vh); };

  /* data-scrub : --p va de 0 à 1 pendant la traversée de l'écran (valeur lissée)
     data-parallax="0.12" : --py en pixels, proportionnel à la distance au centre de l'écran */
  const track = (el) => {
    const kind = el.dataset.scrub !== undefined ? 'scrub' : 'par';
    const it = {
      el, kind, on: true, cur: kind === 'scrub' ? 0 : 0, to: 0, first: true,
      start: Number(el.dataset.scrubStart || 0.85), end: Number(el.dataset.scrubEnd || 0.35),
      k: Number(el.dataset.parallax || 0.1), raw: el.dataset.scrubRaw !== undefined,
    };
    items.push(it);
    return it;
  };
  $$('[data-scrub], [data-parallax]').forEach(track);

  const step = () => {
    y = scrollY;
    v = lerp(v, y - lastY, 0.18);
    lastY = y;
    /* lectures */
    const rects = [];
    for (const it of items) rects.push(it.on ? it.el.getBoundingClientRect() : null);
    /* calculs */
    let moving = Math.abs(v) > 0.02;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], r = rects[i];
      if (!r) continue;
      it.to = it.kind === 'scrub'
        ? clamp((vh * it.start - r.top) / (r.height + vh * (it.start - it.end)))
        : (r.top + r.height / 2 - (it.kind === 'par' ? it.cur : 0) - vh / 2) * -it.k;
      const next = it.first || it.raw || calm ? it.to : lerp(it.cur, it.to, it.kind === 'scrub' ? 0.14 : 0.12);
      it.first = false;
      if (Math.abs(next - it.cur) > (it.kind === 'scrub' ? 0.0004 : 0.05)) { it.cur = next; it.dirty = true; moving = true; }
    }
    const lp = clamp(y / max);
    const ln = calm ? lp : lerp(laneP, lp, 0.2);
    const laneDirty = Math.abs(ln - laneP) > 0.0003;
    if (laneDirty) { laneP = ln; moving = true; }
    /* écritures */
    for (const it of items) {
      if (!it.dirty) continue;
      it.dirty = false;
      if (it.kind === 'scrub') it.el.style.setProperty('--p', it.cur.toFixed(4));
      else it.el.style.setProperty('--py', it.cur.toFixed(1) + 'px');
    }
    if (lane && laneDirty) lane.style.setProperty('--lp', laneP.toFixed(4));
    top && top.classList.toggle('is-stuck', y > 24);
    dock && dock.classList.toggle('is-on', y > vh * 0.55);
    bar && bar.classList.toggle('is-on', y > vh * 0.6 && y < max - 220 && !barAway.size && !typing);
    for (const fn of frames) if (fn({ y, v, vh, max }) === true) moving = true;
    idle = moving ? 0 : idle + 1;
    if (idle < 12) requestAnimationFrame(step); else running = false;
  };
  const wake = () => { idle = 0; if (!running) { running = true; requestAnimationFrame(step); } };
  /* le parallaxe est corrigé de sa propre translation pour ne pas se poursuivre lui même */
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => { measure(); wake(); });
  addEventListener('load', () => { measure(); wake(); });
  if ('ResizeObserver' in window) new ResizeObserver(() => { measure(); wake(); }).observe(d.body);
  measure();
  wake();

  /* Seuls les éléments proches de l'écran sont calculés ; les animations en boucle hors écran sont mises en pause */
  if ('IntersectionObserver' in window) {
    const near = new IntersectionObserver((es) => {
      for (const e of es) {
        const it = items.find((x) => x.el === e.target);
        if (it) { it.on = e.isIntersecting; if (it.on) wake(); }
        if (e.target.matches('.marquee, [data-loop]')) e.target.classList.toggle('is-off', !e.isIntersecting);
      }
    }, { rootMargin: '25% 0px 25% 0px' });
    items.forEach((it) => { it.on = false; near.observe(it.el); });
    $$('.marquee, [data-loop]').forEach((el) => near.observe(el));
  }

  /* ---------- Bandeau défilant : sa vitesse suit celle du défilement ---------- */
  const rows = calm ? [] : $$('.marquee__row').map((row) => {
    if (!row.animate) return null;
    row.style.animation = 'none';
    const a = row.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(-50%,0,0)' }], { duration: 38000, iterations: Infinity });
    return { row, a, rate: 1 };
  }).filter(Boolean);
  if (rows.length) {
    frames.add(({ v }) => {
      let busy = false;
      for (const r of rows) {
        if (r.row.parentElement.classList.contains('is-off')) { if (r.a.playState === 'running') r.a.pause(); continue; }
        if (r.a.playState !== 'running') r.a.play();
        const to = 1 + clamp(Math.abs(v) * 0.09, 0, 5);
        r.rate = lerp(r.rate, to, 0.08);
        r.a.playbackRate = r.rate;
        if (Math.abs(r.rate - to) > 0.02) busy = true;
      }
      return busy; // la boucle reste active tant que le bandeau n'a pas repris sa vitesse de croisière
    });
  }

  /* ---------- Titres : les mots montent un à un derrière un cache ---------- */
  const split = (el) => {
    if (el.dataset.splitDone) return;
    el.dataset.splitDone = '1';
    let n = 0;
    const walk = (node) => {
      for (const c of [...node.childNodes]) {
        if (c.nodeType === 3) {
          const parts = c.nodeValue.split(/([ \n\t]+)/);
          const frag = d.createDocumentFragment();
          for (const part of parts) {
            if (!part) continue;
            if (/^\s+$/.test(part) && !part.includes(' ')) { frag.append(' '); continue; }
            const w = d.createElement('span'); w.className = 'w';
            const i = d.createElement('span'); i.className = 'w__i'; i.style.setProperty('--w', n++);
            i.textContent = part; w.append(i); frag.append(w);
          }
          c.replaceWith(frag);
        } else if (c.nodeType === 1 && !c.matches('svg, img, br, .w')) walk(c);
      }
    };
    walk(el);
  };
  if (!calm) $$('[data-split]').forEach(split);

  /* ---------- Apparitions ---------- */
  const reveals = $$('[data-reveal], [data-split], [data-count], .mark--draw');
  const show = (el) => {
    el.classList.add('is-in');
    if (el.dataset.count !== undefined) count(el);
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        show(e.target);
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    reveals.forEach((el) => io.observe(el));
  } else reveals.forEach(show);

  /* ---------- Photos dévoilées : une image différée se charge avant que son cadre n'arrive à l'écran ---------- */
  if ('IntersectionObserver' in window) {
    const lz = new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        lz.unobserve(e.target);
        $$('img[loading="lazy"]', e.target).forEach((im) => { im.loading = 'eager'; });
      }
    }, { rootMargin: '120% 0px 120% 0px' });
    $$('[data-reveal="wipe"]').forEach((el) => lz.observe(el));
  }

  /* ---------- Chiffres : la valeur exacte monte derrière un cache ----------
     Jamais de valeur intermédiaire : un prix ou un taux faux ne s'affiche à aucun moment */
  const roll = (el, next) => {
    let inner = el.firstElementChild;
    if (!inner || !inner.classList.contains('roll__i')) {
      inner = d.createElement('span'); inner.className = 'roll__i'; inner.textContent = el.textContent.trim();
      el.textContent = ''; el.append(inner); el.classList.add('roll');
    }
    const enter = () => inner.animate([{ transform: 'translate3d(0,108%,0)' }, { transform: 'none' }], { duration: 720, easing: 'cubic-bezier(.16,1,.3,1)' });
    if (next === undefined) return enter();
    if (inner._out) inner._out.cancel();
    inner._next = String(next);
    inner._out = inner.animate([{ transform: 'none' }, { transform: 'translate3d(0,-108%,0)' }], { duration: 170, easing: 'cubic-bezier(.4,0,1,1)' });
    inner._out.onfinish = () => { inner._out = null; inner.textContent = inner._next; enter(); };
  };
  function count(el) {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    el.textContent = String(el.dataset.count);
    if (!calm && el.animate) roll(el);
  }
  window.smCount = (el, to) => {
    const now = (el.firstElementChild && el.firstElementChild._next) || el.textContent.trim();
    el.dataset.count = to; el.dataset.done = '1';
    if (calm || !el.animate) { el.textContent = String(to); return; }
    if (String(to) !== now) roll(el, to);
  };

  /* ---------- Menu plein écran ---------- */
  const menu = $('[data-menu]');
  if (menu) {
    let last = null;
    const open = (e) => {
      last = e.currentTarget;
      const r = last.getBoundingClientRect();
      menu.style.setProperty('--ox', `${r.left + r.width / 2}px`);
      menu.style.setProperty('--oy', `${r.top + r.height / 2}px`);
      menu.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
      d.body.style.overflow = 'hidden';
      $$('[data-menu-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
      setTimeout(() => $('[data-menu-close]', menu).focus(), 80);
    };
    const close = () => {
      menu.classList.remove('is-open');
      d.body.style.overflow = '';
      $$('[data-menu-open]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
      setTimeout(() => { menu.hidden = true; }, 520);
      last && last.focus();
    };
    $$('[data-menu-open]').forEach((b) => b.addEventListener('click', open));
    $$('[data-menu-close]').forEach((b) => b.addEventListener('click', close));
    $$('a', menu).forEach((a) => a.addEventListener('click', close));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('is-open')) close(); });
    /* le focus reste dans le menu tant qu'il est ouvert */
    menu.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = $$('a, button', menu).filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
  }

  /* ---------- Barre mobile : elle ne recouvre jamais un formulaire ni un champ en cours de saisie ---------- */
  if (bar && 'IntersectionObserver' in window) {
    const bo = new IntersectionObserver((es) => {
      for (const e of es) { if (e.isIntersecting) barAway.add(e.target); else barAway.delete(e.target); }
      wake();
    }, { rootMargin: '-12% 0px -18% 0px' });
    $$('form[data-form], .cta, [data-bar-away]').forEach((el) => bo.observe(el));
    d.addEventListener('focusin', (e) => { typing = !!(e.target.closest && e.target.closest('input, select, textarea')); wake(); });
    d.addEventListener('focusout', () => { typing = false; wake(); });
  }

  /* ---------- Ancres : un long trajet commence par un saut, seule la fin est glissée ---------- */
  d.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href*="#"]');
    if (!a || calm || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const u = new URL(a.href, location.href);
    if (u.pathname !== location.pathname || u.hash.length < 2) return;
    const t = d.getElementById(decodeURIComponent(u.hash.slice(1)));
    if (!t) return;
    const dist = t.getBoundingClientRect().top;
    if (Math.abs(dist) < innerHeight * 1.6) return;
    scrollTo({ top: scrollY + dist - Math.sign(dist) * innerHeight * 0.9, behavior: 'instant' });
  });

  /* ---------- Rubrique en cours dans le menu de l'accueil ---------- */
  const spy = $$('.top__nav a[href^="/#"]').map((a) => ({ a, sec: location.pathname === '/' ? d.getElementById(a.getAttribute('href').slice(2)) : null })).filter((x) => x.sec);
  if (spy.length && 'IntersectionObserver' in window) {
    const so = new IntersectionObserver((es) => {
      for (const e of es) {
        const s = spy.find((x) => x.sec === e.target);
        if (e.isIntersecting) spy.forEach((x) => x.a.toggleAttribute('data-here', x === s));
        else s.a.removeAttribute('data-here');
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    spy.forEach((x) => so.observe(x.sec));
  }

  /* ---------- Boutons aimantés et cartes qui s'inclinent (souris uniquement) ---------- */
  if (fine && !calm) {
    let raf = 0, ev = null, cur = null;
    const apply = () => {
      raf = 0;
      if (!cur || !ev) return;
      const r = cur.getBoundingClientRect();
      const px = (ev.clientX - r.left) / r.width - 0.5;
      const py = (ev.clientY - r.top) / r.height - 0.5;
      cur.style.setProperty('--mx', px.toFixed(3));
      cur.style.setProperty('--my', py.toFixed(3));
    };
    d.addEventListener('pointermove', (e) => {
      const t = e.target.closest && e.target.closest('.btn, [data-tilt]');
      if (t !== cur) {
        if (cur) { cur.style.removeProperty('--mx'); cur.style.removeProperty('--my'); cur.classList.remove('is-near'); }
        cur = t;
        if (cur) cur.classList.add('is-near');
      }
      if (!cur) return;
      ev = e;
      if (!raf) raf = requestAnimationFrame(apply);
    }, { passive: true });
  }

  /* ---------- Formulaires (maquette : validation puis écran de confirmation, aucun envoi) ---------- */
  const tel = (s) => s.replace(/[^\d+]/g, '').replace(/^(\+33|0033)/, '0').slice(0, 10).replace(/(\d{2})(?=\d)/g, '$1 ');
  const check = (f) => {
    const val = f.value.trim();
    let msg = '';
    if (f.required && !val) msg = f.dataset.need || 'Ce champ est nécessaire';
    else if (f.type === 'tel' && val && val.replace(/\D/g, '').length < 10) msg = 'Il manque des chiffres à ce numéro';
    else if (f.type === 'email' && val && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) msg = 'Cette adresse mail semble incomplète';
    f.setAttribute('aria-invalid', msg ? 'true' : 'false');
    const box = f.closest('.field');
    if (box) {
      let e = $('.field__e', box);
      if (!e && msg) { e = d.createElement('span'); e.className = 'field__e'; e.id = `${f.form.id || 'f'}-${f.name}-e`; box.append(e); f.setAttribute('aria-describedby', e.id); }
      if (e) { e.textContent = msg; e.hidden = !msg; }
      box.classList.toggle('is-ok', !msg && !!val);
    }
    return !msg;
  };
  $$('[data-form]').forEach((form) => {
    const fields = $$('.field__i', form);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let first = null;
      fields.forEach((f) => { if (!check(f) && !first) first = f; });
      $('.form__err', form).hidden = !first;
      if (first) { first.focus(); return; }
      const done = $('.form__ok', form);
      done.hidden = false;
      form.classList.add('is-sent');
      done.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
      done.focus({ preventScroll: true });
    });
    form.addEventListener('focusout', (e) => { if (e.target.matches('.field__i') && e.target.value.trim()) check(e.target); });
    form.addEventListener('input', (e) => {
      const f = e.target;
      if (!f.matches('.field__i')) return;
      if (f.type === 'tel') { const p = tel(f.value); if (p !== f.value) f.value = p; }
      if (f.getAttribute('aria-invalid') === 'true') check(f);
    });
  });

  /* ---------- Contour pointillé des cartes à coins coupés ---------- */
  const notches = $$('[data-notch]');
  const drawNotch = (el) => {
    const w = el.clientWidth, h = el.clientHeight;
    const c = parseFloat(getComputedStyle(el).getPropertyValue('--cut')) || 36;
    let svg = el.querySelector(':scope > svg.notch');
    if (!svg) {
      svg = d.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'notch'); svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = '<polygon fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="7 7" stroke-linejoin="round"/>';
      el.prepend(svg);
    }
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.firstChild.setAttribute('points', `${c},1 ${w - 1},1 ${w - 1},${h - c} ${w - c},${h - 1} 1,${h - 1} 1,${c}`);
  };
  if (notches.length && 'ResizeObserver' in window) {
    const ro = new ResizeObserver((es) => es.forEach((e) => drawNotch(e.target)));
    notches.forEach((n) => ro.observe(n));
  }

  /* ---------- Les pages suivantes se préparent au survol ---------- */
  if (!(navigator.connection && navigator.connection.saveData) && !(HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'))) {
    const seen = new Set();
    const warm = (e) => {
      const a = e.target.closest && e.target.closest('a[href^="/"]');
      if (!a) return;
      const href = a.getAttribute('href').split('#')[0];
      if (!href || href === location.pathname || seen.has(href) || /\.\w+$/.test(href)) return;
      seen.add(href);
      const l = d.createElement('link'); l.rel = 'prefetch'; l.href = href; d.head.append(l);
    };
    d.addEventListener('pointerenter', warm, { capture: true, passive: true });
    d.addEventListener('touchstart', warm, { capture: true, passive: true });
  }

  /* ---------- Filet de sécurité : rien ne doit rester masqué ---------- */
  addEventListener('load', () => setTimeout(() => {
    $$('[data-reveal]:not(.is-in), [data-split]:not(.is-in)').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) el.classList.add('is-in');
    });
  }, 1200));

  /* ---------- Interface pour les scripts de page ---------- */
  window.SM = {
    calm, fine, clamp, lerp, wake, roll,
    onFrame: (fn) => { frames.add(fn); wake(); return () => frames.delete(fn); },
    track: (el) => { const it = track(el); wake(); return it; },
    split,
  };
})();
