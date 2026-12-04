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

  /* Formulaire : la ville passe avant le mail (l'ordre du clavier suit l'ordre à l'écran), clavier adapté */
  const form = $('#form-etablissement');
  if (form) {
    const el = form.elements;
    const grid = $('.form__grid', form);
    for (const n of ['nom', 'tel', 'ville', 'mail', 'structure', 'message']) {
      if (el[n] && grid) grid.append(el[n].closest('.field'));
    }
    if (el.nom) { el.nom.setAttribute('autocapitalize', 'words'); el.nom.setAttribute('enterkeyhint', 'next'); }
    if (el.tel) el.tel.setAttribute('enterkeyhint', 'next');
    if (el.mail) { el.mail.setAttribute('enterkeyhint', 'next'); el.mail.setAttribute('autocapitalize', 'off'); }
    if (el.structure) el.structure.setAttribute('enterkeyhint', 'next');
    form.addEventListener('submit', () => {
      if (!form.classList.contains('is-sent')) return;
      for (const part of [grid, $('.form__foot', form)]) if (part) part.inert = true;
      const done = $('.form__ok', form);
      if (done) { done.tabIndex = -1; done.focus({ preventScroll: true }); }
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
    const n = say.querySelectorAll('.w__i').length;
    say.style.setProperty('--n', n + 3);
    say.classList.add('is-read');
  }
})();
