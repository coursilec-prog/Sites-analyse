/* Pages juridiques : la rubrique en cours est repérée dans le sommaire collant (moteur commun, aucun écouteur de défilement) */
(() => {
  const SM = window.SM;
  const d = document;
  const box = d.querySelector('[data-spy]');
  if (!box) return;

  /* Sommaire replié sur téléphone : il se referme après le choix d'une rubrique */
  const fold = box.querySelector('[data-fold]');
  if (fold) fold.addEventListener('click', (e) => { if (e.target.closest('a')) fold.open = false; });

  if (!SM) return;
  const links = [...box.querySelectorAll('[data-spy-a]')];
  const secs = links.map((a) => d.getElementById(a.getAttribute('href').slice(1)));
  let tops = [], dirty = true, cur = -2;
  const measure = () => { dirty = false; tops = secs.map((s) => s.getBoundingClientRect().top + scrollY); };
  if ('ResizeObserver' in window) new ResizeObserver(() => { dirty = true; SM.wake(); }).observe(box);

  SM.onFrame(({ y, vh, max }) => {
    if (dirty) measure();
    const line = y >= max - 2 ? Infinity : y + vh * 0.35;
    let i = -1;
    for (let k = 0; k < tops.length; k++) if (line >= tops[k]) i = k;
    if (i !== cur) {
      cur = i;
      links.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
    }
  });
})();
