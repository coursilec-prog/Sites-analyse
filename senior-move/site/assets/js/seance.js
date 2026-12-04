/* Séance découverte : les voyants du départ, la barre d'action et la confirmation */
(() => {
  const d = document;
  const $ = (s, c = d) => c.querySelector(s);

  /* Sur téléphone, la barre d'action ramène au formulaire de la page */
  const go = $('.bar__go');
  if (go) {
    go.setAttribute('href', '#reserver');
    if (go.firstChild && go.firstChild.nodeType === 3) go.firstChild.textContent = 'Réserver ';
  }

  const card = $('.sh__form');
  const form = $('#form-seance');
  if (!card || !form) return;

  /* L'essentiel d'abord : la ville passe avant le mail, l'ordre du clavier suit l'ordre à l'écran */
  const grid = $('.form__grid', form);
  for (const n of ['nom', 'tel', 'ville', 'mail', 'message']) {
    const f = form.elements[n];
    if (f && grid) grid.append(f.closest('.field'));
  }

  /* Clavier du téléphone : majuscules au nom, touche « suivant » */
  const el = form.elements;
  if (el.nom) { el.nom.setAttribute('autocapitalize', 'words'); el.nom.setAttribute('enterkeyhint', 'next'); }
  if (el.tel) el.tel.setAttribute('enterkeyhint', 'next');
  if (el.mail) { el.mail.setAttribute('enterkeyhint', 'next'); el.mail.setAttribute('autocapitalize', 'off'); }

  /* Trois voyants : nom, téléphone, ville */
  const lamps = [...d.querySelectorAll('[data-go] [data-f]')];
  const ok = {
    nom: (v) => v.trim().length > 1,
    tel: (v) => v.replace(/\D/g, '').length >= 10,
    ville: (v) => !!v,
  };
  const update = () => {
    let n = 0;
    for (const li of lamps) {
      const f = el[li.dataset.f];
      const on = !!f && ok[li.dataset.f](f.value);
      li.classList.toggle('is-on', on);
      if (on) n++;
    }
    card.classList.toggle('is-ready', n === lamps.length);
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();

  /* Confirmation : on rappelle le numéro saisi, les champs ne sont plus atteignables au clavier */
  form.addEventListener('submit', () => {
    if (!form.classList.contains('is-sent') || form.dataset.recap) return;
    form.dataset.recap = '1';
    card.classList.add('is-punched');
    const done = $('.form__ok', form);
    const num = el.tel ? el.tel.value.trim() : '';
    if (done && num) {
      const p = d.createElement('p');
      p.className = 'form__ok-n';
      p.append('Votre numéro ');
      const b = d.createElement('b');
      b.className = 'num';
      b.textContent = num;
      p.append(b);
      done.append(p);
    }
    for (const part of [$('.form__grid', form), $('.form__foot', form)]) if (part) part.inert = true;
    /* Le dossard entier revient à l'écran, poinçon compris, et la confirmation reçoit le focus */
    const top = card.getBoundingClientRect().top + window.scrollY;
    const calm = window.SM ? window.SM.calm : matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: top < 260 ? 0 : top - 100, behavior: calm ? 'auto' : 'smooth' });
    if (done) { done.tabIndex = -1; done.focus({ preventScroll: true }); }
  });
})();
