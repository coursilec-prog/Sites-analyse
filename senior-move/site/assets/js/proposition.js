// Page proposition : comparateur avant / après, cases à cocher
(() => {
  const SM = window.SM || {};
  const root = document.querySelector('[data-ba]');
  if (root) {
    const tabs = [...root.querySelectorAll('[data-ba-tab]')];
    const list = root.querySelector('.ba__tabs');
    const views = [...root.querySelectorAll('[data-ba-view]')];
    let touched = false;
    const pick = (name, focus) => {
      tabs.forEach((t) => {
        const on = t.dataset.baTab === name;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      list.dataset.on = name;
      views.forEach((v) => { v.hidden = v.dataset.baView !== name; });
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => pick(t.dataset.baTab));
      t.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        pick(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].dataset.baTab, true);
      });
    });
    // Sur téléphone, on ouvre directement la vue téléphone
    pick(matchMedia('(max-width: 760px)').matches ? 'mobile' : 'bureau');

    // Défilement synchronisé des deux cadres
    let demo = false; // pendant la démonstration, c'est elle qui place les deux cadres
    const follow = (w, wins) => {
      const r = w.scrollTop / Math.max(1, w.scrollHeight - w.clientHeight);
      wins.forEach((o) => { if (o !== w) o.scrollTop = r * (o.scrollHeight - o.clientHeight); });
    };
    views.forEach((v) => {
      const wins = [...v.querySelectorAll('[data-ba-win]')];
      let lock = null;
      wins.forEach((w) => {
        w.addEventListener('scroll', () => {
          if (demo || (lock && lock !== w)) return;
          lock = w;
          follow(w, wins);
          clearTimeout(w._t);
          w._t = setTimeout(() => { lock = null; }, 120);
        }, { passive: true });
        ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach((ev) => w.addEventListener(ev, () => { touched = true; }, { passive: true }));
      });
    });

    // Démonstration : à la première apparition, les deux cadres descendent un peu puis remontent
    if (!SM.calm && SM.onFrame && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const view = views.find((v) => !v.hidden);
        const wins = view ? [...view.querySelectorAll('[data-ba-win]')] : [];
        const lead = wins.find((w) => w.hasAttribute('data-ba-lead'));
        if (!lead) return;
        const t0 = performance.now() + 700;
        const top = Math.min(520, lead.scrollHeight - lead.clientHeight) / Math.max(1, lead.scrollHeight - lead.clientHeight);
        const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        const last = new Map(wins.map((w) => [w, w.scrollTop]));
        let done = false;
        demo = true;
        SM.onFrame(() => {
          if (done) return false;
          // le visiteur a pris la main (ou un cadre a bougé sans nous) : on lui rend, l'autre cadre le suit
          const moved = wins.find((w) => Math.abs(w.scrollTop - last.get(w)) > 3);
          if (touched || moved) { done = true; demo = false; if (moved) follow(moved, wins); return false; }
          const t = (performance.now() - t0) / 2600;
          if (t < 0) return true;
          const r = t >= 1 ? 0 : top * ease(t < .5 ? t * 2 : (1 - t) * 2);
          wins.forEach((w) => { w.scrollTop = r * (w.scrollHeight - w.clientHeight); last.set(w, w.scrollTop); });
          if (t >= 1) { done = true; demo = false; }
          return !done;
        });
        SM.wake();
      }, { threshold: 0.45 });
      io.observe(root.querySelector('.ba__grid:not([hidden])') || root);
    }
  }

  // Points à valider : cases à cocher, compteur
  const boxes = [...document.querySelectorAll('[data-val]')];
  const out = document.querySelector('[data-val-n]');
  boxes.forEach((b) => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on);
    b.closest('.val__i').classList.toggle('is-done', on);
    if (out) out.textContent = boxes.filter((x) => x.getAttribute('aria-pressed') === 'true').length;
  }));
})();
