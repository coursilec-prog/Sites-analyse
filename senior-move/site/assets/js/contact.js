/* Contact : l'essentiel d'abord dans le formulaire, clavier adapté */
(() => {
  const d = document;
  const $ = (s, c = d) => c.querySelector(s);
  const form = $('#form-contact');
  if (!form) return;
  const el = form.elements;

  /* Nom, téléphone, ville, message, puis ce qui est facultatif : l'ordre du clavier suit l'ordre à l'écran */
  const grid = $('.form__grid', form);
  for (const n of ['nom', 'tel', 'ville', 'message', 'mail', 'objet']) {
    if (el[n] && grid) grid.append(el[n].closest('.field'));
  }

  if (el.nom) { el.nom.setAttribute('autocapitalize', 'words'); el.nom.setAttribute('enterkeyhint', 'next'); }
  if (el.tel) el.tel.setAttribute('enterkeyhint', 'next');
  if (el.mail) { el.mail.setAttribute('enterkeyhint', 'next'); el.mail.setAttribute('autocapitalize', 'off'); }
  if (el.objet) el.objet.setAttribute('enterkeyhint', 'send');

  /* Après l'envoi, les champs recouverts ne sont plus atteignables au clavier */
  form.addEventListener('submit', () => {
    if (!form.classList.contains('is-sent')) return;
    for (const part of [grid, $('.form__foot', form)]) if (part) part.inert = true;
    const done = $('.form__ok', form);
    if (done) { done.tabIndex = -1; done.focus({ preventScroll: true }); }
  });
})();
