/* Senior Move : interactions communes */
(() => {
  const d = document;
  const root = d.documentElement;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* En-tête, couloir de progression, raccourcis, barre mobile */
  const top = $('[data-top]');
  const lane = $('[data-lane]');
  const dock = $('[data-dock]');
  const bar = $('[data-bar]');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const y = scrollY;
    const max = root.scrollHeight - innerHeight;
    top && top.classList.toggle('is-stuck', y > 24);
    if (lane) lane.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
    dock && dock.classList.toggle('is-on', y > innerHeight * 0.55);
    bar && bar.classList.toggle('is-on', y > innerHeight * 0.6 && y < max - 220);
    for (const el of scrubs) scrub(el);
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } };

  /* Éléments pilotés par le défilement : --p va de 0 à 1 pendant la traversée de l'écran */
  const scrubs = $$('[data-scrub]');
  function scrub(el) {
    const r = el.getBoundingClientRect();
    const vh = innerHeight;
    const start = Number(el.dataset.scrubStart || 0.85);
    const end = Number(el.dataset.scrubEnd || 0.35);
    const p = (vh * start - r.top) / (r.height + vh * (start - end));
    el.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(4));
  }
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req);
  onScroll();

  /* Menu plein écran */
  const menu = $('[data-menu]');
  if (menu) {
    let last = null;
    const open = (e) => {
      last = e.currentTarget;
      menu.hidden = false;
      requestAnimationFrame(() => menu.classList.add('is-open'));
      d.body.style.overflow = 'hidden';
      $$('[data-menu-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
      setTimeout(() => $('[data-menu-close]', menu).focus(), 60);
    };
    const close = () => {
      menu.classList.remove('is-open');
      d.body.style.overflow = '';
      $$('[data-menu-open]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
      setTimeout(() => { menu.hidden = true; }, 360);
      last && last.focus();
    };
    $$('[data-menu-open]').forEach((b) => b.addEventListener('click', open));
    $$('[data-menu-close]').forEach((b) => b.addEventListener('click', close));
    $$('a', menu).forEach((a) => a.addEventListener('click', close));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('is-open')) close(); });
  }

  /* Apparitions au défilement */
  const reveals = $$('[data-reveal], [data-count], .mark--draw');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        if (e.target.dataset.count !== undefined) count(e.target);
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-in'));
  }

  /* Compteurs façon tableau d'affichage */
  function count(el) {
    const to = Number(el.dataset.count);
    const from = Number(el.dataset.from || 0);
    if (calm || el.dataset.done) { el.textContent = fmt(to); return; }
    el.dataset.done = '1';
    const dur = Number(el.dataset.dur || 1400);
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 4);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  const fmt = (n) => String(n);
  window.smCount = (el, to) => {
    const from = Number(el.textContent.replace(/\D/g, '')) || 0;
    el.dataset.from = from; el.dataset.count = to; el.dataset.dur = 700; delete el.dataset.done;
    count(el);
  };

  /* Formulaires (maquette : validation puis écran de confirmation, aucun envoi) */
  $$('[data-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let ok = true;
      $$('[required]', form).forEach((f) => {
        const bad = !f.value.trim();
        f.setAttribute('aria-invalid', bad ? 'true' : 'false');
        if (bad && ok) { f.focus(); ok = false; }
      });
      $('.form__err', form).hidden = ok;
      if (!ok) return;
      const done = $('.form__ok', form);
      done.hidden = false;
      done.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    });
    form.addEventListener('input', (e) => {
      if (e.target.matches('[aria-invalid="true"]') && e.target.value.trim()) e.target.setAttribute('aria-invalid', 'false');
    });
  });

  /* Contour pointillé des cartes à coins coupés */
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

  /* Filet de sécurité : rien ne doit rester masqué */
  addEventListener('load', () => setTimeout(() => {
    $$('[data-reveal]:not(.is-in)').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) el.classList.add('is-in');
    });
  }, 1200));
})();
