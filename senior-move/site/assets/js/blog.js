/* Article : tout passe par le moteur commun (window.SM), aucun écouteur de défilement ici */
(() => {
  const SM = window.SM;
  if (!SM) return;
  const d = document;
  const { onFrame, lerp, calm } = SM;
  const $$ = (s, c = d) => [...c.querySelectorAll(s)];

  /* ---------- L'article : le symbole avance sur la piste du sommaire ---------- */
  const art = d.querySelector('[data-art]');
  if (!art) return;
  const links = $$('[data-toc]');
  const mlinks = $$('[data-tocm-a]');
  const heads = links.map((a) => d.getElementById(a.getAttribute('href').slice(1)));
  const fold = d.querySelector('[data-tocm]');
  const foldK = fold && fold.querySelector('[data-tocm-k]');
  const foldT = fold && fold.querySelector('[data-tocm-t]');
  const n = heads.length;
  /* La variable ne vit que sur la piste du sommaire : le reste de l'article n'est jamais recalculé */
  const lane = d.querySelector('.toc__track') || art;
  const idle = foldK ? [foldK.textContent, foldT.textContent] : null;

  /* Repères mesurés une fois (puis à chaque changement de taille), jamais pendant le défilement */
  let marks = [], foldTop = 0, dirty = true;
  const measure = () => {
    dirty = false;
    const y = scrollY;
    const r = art.getBoundingClientRect();
    marks = [r.top + y, ...heads.map((h) => h.getBoundingClientRect().top + y), r.bottom + y];
    if (fold) foldTop = fold.parentElement.getBoundingClientRect().top + y;
  };
  if ('ResizeObserver' in window) new ResizeObserver(() => { dirty = true; SM.wake(); }).observe(art);
  addEventListener('load', () => { dirty = true; SM.wake(); });

  /* Position du coureur : 0 en haut de la piste, i + 0,5 en face de la partie i, n à l'arrivée */
  const knots = [0.2, ...heads.map((_, i) => i + 0.5), n];
  let run = -1, part = -2, away = false;

  const setPart = (i) => {
    part = i;
    links.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
    mlinks.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
    if (foldK) {
      foldK.textContent = i < 0 ? idle[0] : `Partie ${i + 1} sur ${n}`;
      foldT.textContent = i < 0 ? idle[1] : links[i].lastChild.textContent;
    }
  };

  onFrame(({ y, v, vh }) => {
    if (dirty) measure();
    const line = y + vh * 0.4;
    let i = 0;
    while (i < marks.length - 2 && line >= marks[i + 1]) i++;
    const span = Math.max(1, marks[i + 1] - marks[i]);
    const t = Math.max(0, Math.min(1, (line - marks[i]) / span));
    const to = knots[i] + (knots[i + 1] - knots[i]) * t;
    const next = run < 0 || calm ? to : lerp(run, to, 0.14);
    const busy = Math.abs(to - next) > 0.002;
    if (Math.abs(next - run) > 0.001) { run = next; lane.style.setProperty('--run', run.toFixed(3)); }
    const now = line >= marks[1] ? i - 1 : -1;
    if (now !== part) setPart(now);
    /* Pastille du téléphone : elle s'efface quand on descend, revient quand on remonte */
    if (fold && !calm) {
      const stuck = y > foldTop - 70;
      const want = stuck && !fold.open && (v > 1.2 ? true : v < -1.2 ? false : away);
      if (want !== away) { away = want; fold.classList.toggle('is-away', away); }
    }
    return busy;
  });

  /* Sommaire replié : il se referme après le choix d'une partie, ou avec la touche Échap */
  if (fold) {
    fold.addEventListener('click', (e) => { if (e.target.closest('a')) fold.open = false; });
    fold.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fold.open) { fold.open = false; fold.querySelector('summary').focus(); } });
    d.addEventListener('click', (e) => { if (fold.open && !fold.contains(e.target)) fold.open = false; });
  }
})();
