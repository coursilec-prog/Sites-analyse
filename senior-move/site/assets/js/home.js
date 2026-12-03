/* Accueil : volets des coachings et bascule des tarifs */
(() => {
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* Volets : survol, clic ou clavier ouvrent un volet */
  const wide = matchMedia('(min-width: 901px)');
  $$('[data-panels]').forEach((box) => {
    const panels = $$('.panel', box);
    const set = (p) => { if (wide.matches) panels.forEach((x) => x.classList.toggle('is-on', x === p)); };
    panels.forEach((p) => {
      p.addEventListener('mouseenter', () => set(p));
      p.addEventListener('focus', () => set(p));
      p.addEventListener('click', () => set(p));
    });
    /* Arrivée par une ancre (pastilles du héros) */
    const fromHash = () => {
      const t = location.hash && document.getElementById(location.hash.slice(1));
      if (t && t.classList.contains('panel')) set(t);
    };
    addEventListener('hashchange', fromHash);
    fromHash();
  });

  /* Tarifs avec ou sans avance immédiate */
  $$('[data-offers]').forEach((grid) => {
    const btns = $$('[data-price-mode]');
    btns.forEach((b) => b.addEventListener('click', () => {
      const mode = b.dataset.priceMode;
      if (grid.dataset.mode === mode) return;
      grid.dataset.mode = mode;
      btns.forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
      $$('[data-half]', grid).forEach((n) => window.smCount(n, n.dataset[mode]));
      $$('[data-half-txt]', grid).forEach((n) => { n.textContent = n.dataset[mode + 'Txt']; });
    }));
  });
})();
