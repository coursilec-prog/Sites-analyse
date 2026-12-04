/* Établissements : barre d'action vers le devis, tampon lié au défilement, phrase qui se lit mot à mot */
(() => {
  const d = document;
  const $ = (s, c = d) => c.querySelector(s);
  const SM = window.SM;

  /* Sur téléphone, la barre d'action mène au devis plutôt qu'à la séance des particuliers */
  const go = $('.bar__go');
  if (go) {
    go.setAttribute('href', '#devis');
    if (go.firstChild && go.firstChild.nodeType === 3) go.firstChild.textContent = 'Demander un devis ';
  }

  /* La barre s'efface tant que le formulaire est à l'écran */
  const card = $('.ed__card');
  if (card && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => d.body.classList.toggle('is-form', e.isIntersecting), { rootMargin: '-12% 0px -12% 0px' }).observe(card);
    card.addEventListener('focusin', () => d.body.classList.add('is-form'));
  }
  const form = $('#form-etablissement');
  if (form) {
    const el = form.elements;
    if (el.nom) { el.nom.setAttribute('autocapitalize', 'words'); el.nom.setAttribute('enterkeyhint', 'next'); }
    if (el.tel) el.tel.setAttribute('enterkeyhint', 'next');
    if (el.mail) { el.mail.setAttribute('enterkeyhint', 'next'); el.mail.setAttribute('autocapitalize', 'off'); }
    if (el.structure) el.structure.setAttribute('enterkeyhint', 'next');
    form.addEventListener('submit', () => {
      if (!form.classList.contains('is-sent')) return;
      for (const part of [$('.form__grid', form), $('.form__foot', form)]) if (part) part.inert = true;
    });
  }

  if (!SM || SM.calm) return;

  /* Le tampon « sur devis » tourne avec la vitesse du défilement (le moteur commun donne la vitesse lissée) */
  const stamp = $('[data-stamp] .stamp__in');
  if (stamp) {
    let a = 0;
    SM.onFrame(({ v }) => {
      if (Math.abs(v) < 0.05 || stamp.classList.contains('is-off')) return false;
      a = (a + v * 0.42) % 360;
      stamp.style.transform = `rotate(${a.toFixed(1)}deg)`;
      return false;
    });
  }

  /* La grande phrase : chaque mot s'allume quand le défilement (lissé par le moteur) l'atteint */
  const say = $('[data-read]');
  if (say) {
    SM.split(say);
    let n = 0;
    const walk = (node) => {
      for (const c of node.children) {
        if (c.classList.contains('w__i')) n = Number(c.style.getPropertyValue('--w')) + 1;
        else if (c.classList.contains('eb__pic')) c.style.setProperty('--w', n);
        else walk(c);
      }
    };
    walk(say);
    say.style.setProperty('--n', n + 3);
    say.classList.add('is-read');
  }
})();
