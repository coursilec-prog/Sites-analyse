// Comparateur avant / après : onglets et défilement synchronisé
(() => {
  const root = document.querySelector('[data-ba]');
  if (!root) return;
  const tabs = [...root.querySelectorAll('[data-ba-tab]')];
  const views = [...root.querySelectorAll('[data-ba-view]')];
  const pick = (name, focus) => {
    tabs.forEach((t) => {
      const on = t.dataset.baTab === name;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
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
  if (matchMedia('(max-width: 760px)').matches) pick('mobile');

  views.forEach((v) => {
    const wins = [...v.querySelectorAll('[data-ba-win]')];
    let lock = null;
    wins.forEach((w) => {
      w.addEventListener('scroll', () => {
        if (lock && lock !== w) return;
        lock = w;
        const r = w.scrollTop / Math.max(1, w.scrollHeight - w.clientHeight);
        wins.forEach((o) => { if (o !== w) o.scrollTop = r * (o.scrollHeight - o.clientHeight); });
        clearTimeout(w._t);
        w._t = setTimeout(() => { lock = null; }, 120);
      }, { passive: true });
    });
  });
})();
