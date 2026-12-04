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
  });
})();
