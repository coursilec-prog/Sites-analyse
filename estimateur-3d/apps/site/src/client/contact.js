/*
 * Contact form, progressive enhancement. Without this script the form posts normally and the
 * browser checks the required fields. With it: the trade of the page the visitor came from is
 * preselected, errors are explained in French next to each field, and the request is sent
 * without leaving the page; the confirmation is shown only once the server has answered 2xx.
 * Text is always inserted with textContent, never as HTML.
 */
(function () {
  'use strict';
  var NBSP = ' ';
  var form = document.getElementById('contact');
  if (!form || !window.fetch || !window.FormData || !window.URLSearchParams) return;

  var MESSAGES = {
    entreprise: 'Indiquez le nom de votre entreprise.',
    metier: 'Choisissez votre métier dans la liste.',
    email: 'Indiquez une adresse email complète, par exemple prenom@entreprise.fr.',
    accord: 'Cochez la case pour que nous puissions vous répondre.',
  };

  var trade = new URLSearchParams(window.location.search).get('metier');
  var select = form.elements.namedItem('metier');
  if (trade && select && select.querySelector('option[value="' + trade.replace(/[^a-z-]/g, '') + '"]')) {
    select.value = trade;
  }

  form.noValidate = true;
  var summary = form.querySelector('.form__errors');
  var status = form.querySelector('.form__status');
  var button = form.querySelector('button[type="submit"]');
  var contactEmail = form.getAttribute('data-email') || '';

  function errorId(name) {
    return name + '-erreur';
  }

  function clearError(input) {
    input.removeAttribute('aria-invalid');
    var error = document.getElementById(errorId(input.name));
    if (error) error.parentNode.removeChild(error);
    var described = (input.getAttribute('aria-describedby') || '').split(' ').filter(function (id) {
      return id && id !== errorId(input.name);
    });
    if (described.length) input.setAttribute('aria-describedby', described.join(' '));
    else input.removeAttribute('aria-describedby');
  }

  function showError(input, message) {
    clearError(input);
    input.setAttribute('aria-invalid', 'true');
    var error = document.createElement('p');
    error.className = 'field__error';
    error.id = errorId(input.name);
    error.textContent = message;
    var holder = input.parentNode;
    if (input.type === 'checkbox') holder.parentNode.insertBefore(error, holder.nextSibling);
    else holder.appendChild(error);
    input.setAttribute('aria-describedby', ((input.getAttribute('aria-describedby') || '') + ' ' + error.id).trim());
  }

  function check(input) {
    var value = input.type === 'checkbox' ? input.checked : input.value.trim();
    if (input.name === 'email' && value && !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(value)) return MESSAGES.email;
    if (input.required && !value) return MESSAGES[input.name] || 'Ce champ est obligatoire.';
    return null;
  }

  function validate() {
    var problems = [];
    ['entreprise', 'metier', 'email', 'accord'].forEach(function (name) {
      var input = form.elements.namedItem(name);
      if (!input) return;
      var message = check(input);
      if (message) {
        showError(input, message);
        problems.push({ input: input, message: message });
      } else {
        clearError(input);
      }
    });
    return problems;
  }

  function showSummary(problems) {
    while (summary.firstChild) summary.removeChild(summary.firstChild);
    var title = document.createElement('p');
    title.textContent =
      problems.length === 1 ? 'Un champ est à corriger' + NBSP + ':' : problems.length + ' champs sont à corriger' + NBSP + ':';
    var list = document.createElement('ul');
    problems.forEach(function (problem) {
      var item = document.createElement('li');
      var link = document.createElement('a');
      link.href = '#' + problem.input.id;
      link.textContent = problem.message;
      link.addEventListener('click', function (event) {
        event.preventDefault();
        problem.input.focus();
      });
      item.appendChild(link);
      list.appendChild(item);
    });
    summary.appendChild(title);
    summary.appendChild(list);
    summary.hidden = false;
    summary.focus();
  }

  // An error disappears as soon as the field is corrected, while typing: removed later, on blur,
  // it would move the form under the pointer of a visitor already clicking the next field.
  function recheck(event) {
    var input = event.target;
    if (input && input.getAttribute && input.getAttribute('aria-invalid') === 'true' && !check(input)) clearError(input);
  }
  form.addEventListener('input', recheck);
  form.addEventListener('change', recheck);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var problems = validate();
    if (problems.length) {
      showSummary(problems);
      return;
    }
    summary.hidden = true;
    button.disabled = true;
    status.textContent = 'Envoi en cours…';
    var body = new URLSearchParams(new FormData(form));
    fetch(form.action, {
      method: 'POST',
      body: body,
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        var done = document.createElement('div');
        done.className = 'form-done';
        done.setAttribute('tabindex', '-1');
        var title = document.createElement('h2');
        title.className = 'h3';
        title.textContent = 'Demande envoyée';
        var text = document.createElement('p');
        text.textContent =
          'Merci. Nous vous répondons par email, à l’adresse indiquée, avec le lien de votre démo ou une réponse sur votre métier.';
        done.appendChild(title);
        done.appendChild(text);
        form.parentNode.replaceChild(done, form);
        done.focus();
      })
      .catch(function () {
        button.disabled = false;
        status.textContent =
          'L’envoi n’a pas abouti. Réessayez dans un instant' + (contactEmail ? ' ou écrivez à ' + contactEmail : '') + '.';
      });
  });
})();
