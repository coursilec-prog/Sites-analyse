/* Article : repère la partie en cours dans le sommaire */
(() => {
  const d = document;
  const links = [...d.querySelectorAll('[data-toc]')];
  const heads = links.map((a) => d.getElementById(a.getAttribute('href').slice(1)));
  let ticking = false;
  const mark = () => {
    ticking = false;
    let cur = -1;
    heads.forEach((h, i) => { if (h && h.getBoundingClientRect().top < innerHeight * 0.42) cur = i; });
    links.forEach((a, i) => (i === cur ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
  };
  if (links.length) {
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(mark); } }, { passive: true });
    addEventListener('resize', mark);
    mark();
  }

  /* Sommaire replié sur téléphone : il se referme après le choix d'une partie */
  const fold = d.querySelector('.tocm');
  if (fold) fold.addEventListener('click', (e) => { if (e.target.closest('a')) fold.open = false; });
})();
