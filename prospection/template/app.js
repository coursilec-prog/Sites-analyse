// Personnalise la maquette avec les données du prospect (window.PROSPECT, défini dans data.js).
(function () {
  const P = window.PROSPECT || {};
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const note = typeof P.note === 'number' ? P.note : null;
  const valeurs = {
    ...P,
    note_fr: note != null ? note.toFixed(1).replace('.', ',') : '',
  };

  // Textes simples
  $$('[data-k]').forEach((el) => { el.textContent = valeurs[el.dataset.k] ?? ''; });
  $$('[data-show-if]').forEach((el) => { if (!valeurs[el.dataset.showIf]) el.remove(); });

  // Titre de l'onglet
  document.title = `${P.nom || 'Votre entreprise'} — Pergolas bioclimatiques & vérandas à ${P.ville || ''}`;

  // Couleur d'accent
  if (P.accent) document.documentElement.style.setProperty('--accent', P.accent);

  // Téléphone et Google Maps
  const tel = String(P.telephone_intl || P.telephone || '').replace(/[^\d+]/g, '');
  $$('[data-tel]').forEach((a) => { if (tel) a.href = `tel:${tel}`; });
  $$('[data-maps]').forEach((a) => { if (P.maps) a.href = P.maps; else a.remove(); });

  // Logo
  const logo = document.querySelector('[data-logo]');
  if (P.logo) { logo.src = P.logo; logo.alt = P.nom || ''; logo.closest('.brand').classList.add('has-logo'); logo.onerror = () => { logo.remove(); logo.closest('.brand')?.classList.remove('has-logo'); }; }
  else logo.remove();

  // Étoiles
  if (note != null) {
    const pleines = Math.round(note);
    $$('[data-stars]').forEach((el) => { el.textContent = '★'.repeat(pleines) + '☆'.repeat(5 - pleines); });
  }

  // Photos : héros, cartes, galerie
  const photos = (P.photos || []).filter(Boolean);
  const hero = document.querySelector('[data-hero]');
  if (photos[0]) hero.style.backgroundImage = `url("${photos[0]}")`;
  else hero.classList.add('fallback');

  $$('[data-photo]').forEach((el) => {
    const src = photos[Number(el.dataset.photo) + 1] || photos[Number(el.dataset.photo)];
    if (src) el.style.backgroundImage = `url("${src}")`;
  });

  const gal = document.querySelector('[data-gallery]');
  const pourGalerie = photos.slice(1, 8);
  if (pourGalerie.length) {
    gal.innerHTML = pourGalerie.map((s) => `<figure style="background-image:url('${esc(s)}')"></figure>`).join('');
  } else {
    gal.innerHTML = '<figure class="empty">Vos photos de chantiers ici</figure>'.repeat(5);
  }

  // Avis Google
  const rev = document.querySelector('[data-reviews]');
  const avis = (P.avis || []).filter((a) => a.texte).slice(0, 3);
  if (avis.length) {
    rev.innerHTML = avis.map((a) => {
      const init = esc((a.auteur || '?').trim().charAt(0).toUpperCase());
      const av = a.photo ? `<img src="${esc(a.photo)}" alt="" referrerpolicy="no-referrer">` : init;
      const txt = a.texte.length > 320 ? a.texte.slice(0, 317).trim() + '…' : a.texte;
      return `<article class="review">
        <div class="g-stars">${'★'.repeat(a.note || 5)}</div>
        <p>« ${esc(txt)} »</p>
        <div class="who"><span class="av">${av}</span><span>${esc(a.auteur || '')}<small>${esc(a.quand || 'Avis Google')}</small></span></div>
      </article>`;
    }).join('');
  } else {
    rev.remove();
  }

  // Formulaire en 4 étapes
  const wiz = document.querySelector('[data-wizard]');
  if (wiz) {
    const steps = $$('.step');
    const bar = wiz.querySelector('.progress span');
    const back = wiz.querySelector('.back');
    const count = wiz.querySelector('.count');
    let i = 0;
    const show = (n) => {
      i = Math.max(0, Math.min(steps.length - 1, n));
      steps.forEach((s, k) => s.classList.toggle('is-on', k === i));
      bar.style.width = `${((i + 1) / steps.length) * 100}%`;
      back.style.visibility = i ? 'visible' : 'hidden';
      count.textContent = `${i + 1} / ${steps.length}`;
    };
    wiz.addEventListener('change', (e) => {
      if (e.target.type === 'radio') setTimeout(() => show(i + 1), 220);
    });
    back.addEventListener('click', () => show(i - 1));
    wiz.addEventListener('submit', (e) => { e.preventDefault(); wiz.classList.add('is-done'); });
  }
})();
