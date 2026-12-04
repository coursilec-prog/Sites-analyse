/* Accueil : volets des coachings, repères du carrousel, bascule des tarifs
   Tout le mouvement lié au défilement passe par le moteur de main.js (data-scrub, data-parallax, data-split) :
   aucun écouteur de défilement ici */
(() => {
  const d = document;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const SM = window.SM || {};
  const calm = 'calm' in SM ? SM.calm : matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = matchMedia('(min-width: 901px)');

  /* ---------- Volets des coachings ----------
     Ordinateur : survol, clic ou clavier ouvrent un volet (classe is-on, le reste est en CSS)
     Téléphone : carrousel tactile, les repères suivent le volet affiché (IntersectionObserver) */
  $$('[data-panels]').forEach((box) => {
    const panels = $$('.panel', box);
    const nav = $('[data-panels-nav]');
    const cur = nav && $('[data-panels-cur]', nav);
    const bar = nav && $('[data-panels-bar]', nav);
    const go = nav ? $$('[data-panels-go]', nav) : [];
    let at = 0;

    const set = (p) => { if (wide.matches) panels.forEach((x) => x.classList.toggle('is-on', x === p)); };
    panels.forEach((p, i) => {
      p.addEventListener('mouseenter', () => set(p));
      p.addEventListener('focus', () => set(p));
      p.addEventListener('click', () => set(p));
      p.addEventListener('keydown', (e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const next = panels[i + step];
        if (step && next) { e.preventDefault(); next.focus(); }
      });
    });

    const show = (i) => {
      at = i;
      if (cur) cur.textContent = '0' + (i + 1);
      if (bar) bar.style.transform = `translate3d(${i * 100}%, 0, 0)`;
      if (go[0]) go[0].disabled = i === 0;
      if (go[1]) go[1].disabled = i === panels.length - 1;
    };
    const slide = (i) => {
      const p = panels[Math.max(0, Math.min(panels.length - 1, i))];
      const left = p.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft - (box.clientWidth - p.offsetWidth) / 2;
      box.scrollTo({ left, behavior: calm ? 'auto' : 'smooth' });
    };
    go.forEach((b) => b.addEventListener('click', () => slide(at + Number(b.dataset.panelsGo))));
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => {
        if (wide.matches) return;
        for (const e of es) if (e.isIntersecting) show(panels.indexOf(e.target));
      }, { root: box, threshold: 0.6 });
      panels.forEach((p) => io.observe(p));
    }

    /* Arrivée par une ancre (pastilles du héros) */
    const fromHash = () => {
      const t = location.hash && d.getElementById(location.hash.slice(1));
      if (t && t.classList.contains('panel')) set(t);
    };
    addEventListener('hashchange', fromHash);
    fromHash();
  });

  /* ---------- Tarifs avec ou sans avance immédiate : les prix roulent, le chrono se remplit ---------- */
  $$('[data-offers]').forEach((grid) => {
    const btns = $$('[data-price-mode]');
    const sw = btns[0] && btns[0].closest('.switch');
    const thumb = () => {
      const on = btns.find((b) => b.classList.contains('is-on'));
      if (!sw || !on) return;
      sw.style.setProperty('--x', on.offsetLeft + 'px');
      sw.style.setProperty('--w', on.offsetWidth + 'px');
    };
    if (sw) {
      thumb();
      sw.classList.add('is-live');
      if ('ResizeObserver' in window) new ResizeObserver(thumb).observe(sw);
    }
    const swap = (n, txt) => {
      n.textContent = txt;
      if (!calm && n.animate) n.animate([{ opacity: 0, transform: 'translate3d(0, 8px, 0)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    };
    btns.forEach((b) => b.addEventListener('click', () => {
      const mode = b.dataset.priceMode;
      if (grid.dataset.mode === mode) return;
      grid.dataset.mode = mode;
      btns.forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      thumb();
      $$('[data-half]', grid).forEach((n) => {
        const v = String(n.dataset[mode]);
        n.textContent = v;
        const cols = $$('.reel__c', n.parentElement);
        cols.forEach((c, i) => c.style.setProperty('--d', v[i + v.length - cols.length] || 0));
      });
      $$('[data-half-txt]', grid).forEach((n) => swap(n, n.dataset[mode + 'Txt']));
    }));
  });
})();
