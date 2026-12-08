/* ==========================================================================
   SKL Security — scripts communs
   Maquette de refonte — conception : Levan Olhesashvili
   ========================================================================== */
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  var reduitMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------
     1. Icônes (sprite SVG injecté une seule fois)
     Tracés issus de Lucide (licence ISC) — https://lucide.dev
     Utilisation : <svg class="icone" aria-hidden="true"><use href="#i-bouclier"/></svg>
     ------------------------------------------------------------------ */
  var ICONES = {
    'bouclier': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'fleche': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    'fleche-bas': '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    'chevron': '<path d="m6 9 6 6 6-6"/>',
    'tel': '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    'mail': '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    'lieu': '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    'horloge': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    'carte-pro': '<path d="M16 10h2"/><path d="M16 14h2"/><path d="M6.17 15a3 3 0 0 1 5.66 0"/><circle cx="9" cy="11" r="2"/><rect x="2" y="5" width="20" height="14" rx="2"/>',
    'utilisateurs': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'utilisateur': '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'oeil': '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
    'controle': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    'flux': '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
    'accueil': '<path d="M3 20a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1Z"/><path d="M20 16a8 8 0 1 0-16 0"/><path d="M12 4v4"/><path d="M10 4h4"/>',
    'vip': '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
    'secours': '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
    'langues': '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    'calendrier': '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    'entreprise': '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
    'verre': '<path d="M8 22h8"/><path d="M7 10h10"/><path d="M12 15v7"/><path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"/>',
    'trophee': '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    'diplome': '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    'ciseaux': '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
    'salon': '<path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/>',
    'musique': '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    'eclat': '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
    'lune': '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    'radio': '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
    'euro': '<path d="M4 10h12"/><path d="M4 14h9"/><path d="M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2"/>',
    'imprimer': '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    'alerte': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    'plus': '<path d="M5 12h14"/><path d="M12 5v14"/>',
    'moins': '<path d="M5 12h14"/>',
    'fermer': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'menu': '<path d="M3 8h18"/><path d="M3 16h18"/>',
    'document': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    'cadenas': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'etoile': '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
    'mallette': '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    'envoyer': '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    'voiture': '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    'boussole': '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/>',
    'cible': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    'poignee': '<path d="M11 12h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 14"/><path d="m7 18 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"/><path d="m2 13 6 6"/>',
    'sablier': '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>'
  };
  var sprite = '<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">';
  Object.keys(ICONES).forEach(function (nom) {
    sprite += '<symbol id="i-' + nom + '" viewBox="0 0 24 24">' + ICONES[nom] + '</symbol>';
  });
  sprite += '</svg>';
  document.body.insertAdjacentHTML('afterbegin', sprite);

  /* ------------------------------------------------------------------
     2. Fenêtre « Ceci est une maquette »
     ------------------------------------------------------------------ */
  var CLE_MAQUETTE = 'skl-maquette-vue';
  var modal = document.createElement('div');
  modal.className = 'maquette-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'maquette-titre');
  modal.innerHTML =
    '<div class="maquette-modal__boite">' +
      '<button type="button" class="maquette-modal__fermer" data-fermer-maquette aria-label="Fermer"><svg class="icone" aria-hidden="true"><use href="#i-fermer"/></svg></button>' +
      '<img class="maquette-modal__embleme" src="assets/img/embleme-skl.webp" alt="" width="325" height="240">' +
      '<span class="tag">Maquette de démonstration</span>' +
      '<h2 id="maquette-titre">Ceci est une maquette.</h2>' +
      '<p>Ce site est une <strong>proposition de refonte</strong> conçue pour SKL Security. Les contenus, l’estimateur de devis et les formulaires sont présentés à titre de démonstration&nbsp;: <strong>aucune donnée n’est transmise</strong>.</p>' +
      '<button type="button" class="btn btn--or" data-fermer-maquette>Découvrir la maquette <svg class="icone icone--fleche" aria-hidden="true"><use href="#i-fleche"/></svg></button>' +
      '<p class="maquette-modal__signature">Conception &amp; design<span class="signature__nom">Levan Olhesashvili</span></p>' +
    '</div>';
  document.body.appendChild(modal);

  var pastille = document.createElement('button');
  pastille.type = 'button';
  pastille.className = 'pastille-maquette';
  pastille.innerHTML = '<span class="pastille-maquette__point"></span>Maquette<span class="pastille-maquette__nom">&nbsp;— Levan Olhesashvili</span>';
  pastille.setAttribute('aria-label', 'Informations sur cette maquette');
  document.body.appendChild(pastille);

  var dernierFocus = null;
  function ouvrirMaquette() {
    dernierFocus = document.activeElement;
    modal.classList.add('est-ouverte');
    document.body.classList.add('sans-defilement');
    var bouton = modal.querySelector('.btn');
    setTimeout(function () { bouton && bouton.focus(); }, 60);
  }
  function fermerMaquette() {
    modal.classList.remove('est-ouverte');
    document.body.classList.remove('sans-defilement');
    try { sessionStorage.setItem(CLE_MAQUETTE, '1'); } catch (e) { /* navigation privée */ }
    if (dernierFocus && dernierFocus.focus) dernierFocus.focus();
  }
  modal.addEventListener('click', function (e) {
    if (e.target === modal || e.target.closest('[data-fermer-maquette]')) fermerMaquette();
  });
  modal.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') {
      var f = modal.querySelectorAll('button');
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  pastille.addEventListener('click', ouvrirMaquette);
  var dejaVue = false;
  try { dejaVue = sessionStorage.getItem(CLE_MAQUETTE) === '1'; } catch (e) { /* ignore */ }
  if (!dejaVue && !/[?&]capture=1/.test(location.search)) setTimeout(ouvrirMaquette, 700);

  /* ------------------------------------------------------------------
     3. En-tête, menu mobile, barre d'action mobile
     ------------------------------------------------------------------ */
  var entete = document.querySelector('.entete');
  var barreMobile = document.querySelector('.barre-mobile');
  function surDefilement() {
    var y = window.scrollY || window.pageYOffset;
    if (entete) entete.classList.toggle('entete--opaque', y > 40);
    if (barreMobile) barreMobile.classList.toggle('est-visible', y > 480);
    pastille.classList.toggle('est-visible', y > 560);
  }
  window.addEventListener('scroll', surDefilement, { passive: true });
  surDefilement();

  var menu = document.querySelector('.menu-mobile');
  var boutonMenu = document.querySelector('.bouton-menu');
  function basculerMenu(ouvrir) {
    if (!menu || !boutonMenu) return;
    menu.classList.toggle('est-ouvert', ouvrir);
    boutonMenu.setAttribute('aria-expanded', String(ouvrir));
    menu.setAttribute('aria-hidden', String(!ouvrir));
    document.body.classList.toggle('sans-defilement', ouvrir);
    if (ouvrir) { var premier = menu.querySelector('a, button'); premier && premier.focus(); }
    else boutonMenu.focus();
  }
  if (boutonMenu && menu) {
    boutonMenu.addEventListener('click', function () { basculerMenu(true); });
    menu.querySelectorAll('[data-fermer-menu], a').forEach(function (el) {
      el.addEventListener('click', function () { basculerMenu(false); });
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (modal.classList.contains('est-ouverte')) fermerMaquette();
    else if (menu && menu.classList.contains('est-ouvert')) basculerMenu(false);
  });

  /* ------------------------------------------------------------------
     4. Apparitions au défilement
     ------------------------------------------------------------------ */
  var elementsReveal = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduitMouvement) {
    var obs = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('est-visible'); obs.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    elementsReveal.forEach(function (el) { obs.observe(el); });
  } else {
    elementsReveal.forEach(function (el) { el.classList.add('est-visible'); });
  }

  /* ------------------------------------------------------------------
     5. Vidéo du héros : pause hors écran, image fixe si mouvement réduit
     ------------------------------------------------------------------ */
  var video = document.querySelector('.hero__media video');
  if (video) {
    if (reduitMouvement) { video.removeAttribute('autoplay'); video.pause(); }
    else if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        if (e[0].isIntersecting) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
        else video.pause();
      }).observe(video);
    }
  }

  /* ------------------------------------------------------------------
     6. Onglets accessibles (role="tablist")
     ------------------------------------------------------------------ */
  document.querySelectorAll('[role="tablist"]').forEach(function (liste) {
    var onglets = Array.prototype.slice.call(liste.querySelectorAll('[role="tab"]'));
    function activer(onglet, focus) {
      onglets.forEach(function (o) {
        var actif = o === onglet;
        o.setAttribute('aria-selected', String(actif));
        o.tabIndex = actif ? 0 : -1;
        var p = document.getElementById(o.getAttribute('aria-controls'));
        if (p) p.hidden = !actif;
      });
      if (focus) onglet.focus();
    }
    onglets.forEach(function (o, i) {
      o.addEventListener('click', function () { activer(o, false); });
      o.addEventListener('keydown', function (e) {
        var cible = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') cible = onglets[(i + 1) % onglets.length];
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') cible = onglets[(i - 1 + onglets.length) % onglets.length];
        if (e.key === 'Home') cible = onglets[0];
        if (e.key === 'End') cible = onglets[onglets.length - 1];
        if (cible) { e.preventDefault(); activer(cible, true); }
      });
    });
  });

  /* ------------------------------------------------------------------
     7. Formulaires de démonstration (aucun envoi réel)
     <form class="formulaire" data-demo novalidate> … <div class="formulaire__succes">…</div></form>
     ------------------------------------------------------------------ */
  var MOTIF_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var MOTIF_TEL = /^(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}$/;
  function verifierChamp(champ) {
    var conteneur = champ.closest('.champ');
    var valeur = (champ.value || '').trim();
    var ok = true;
    if (champ.type === 'checkbox') ok = !champ.required || champ.checked;
    else if (champ.required && !valeur) ok = false;
    else if (valeur && champ.type === 'email') ok = MOTIF_MAIL.test(valeur);
    else if (valeur && champ.type === 'tel') ok = MOTIF_TEL.test(valeur.replace(/\s+/g, ' '));
    if (conteneur) conteneur.classList.toggle('est-invalide', !ok);
    champ.setAttribute('aria-invalid', String(!ok));
    return ok;
  }
  document.querySelectorAll('form[data-demo]').forEach(function (form) {
    form.querySelectorAll('input, select, textarea').forEach(function (c) {
      c.addEventListener('blur', function () { if (c.value) verifierChamp(c); });
      c.addEventListener('input', function () {
        var cont = c.closest('.champ');
        if (cont && cont.classList.contains('est-invalide')) verifierChamp(c);
      });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var champs = form.querySelectorAll('input, select, textarea');
      var premierInvalide = null;
      champs.forEach(function (c) { if (!verifierChamp(c) && !premierInvalide) premierInvalide = c; });
      if (premierInvalide) { premierInvalide.focus(); return; }
      form.classList.add('est-envoye');
      var succes = form.querySelector('.formulaire__succes');
      if (succes) { succes.setAttribute('tabindex', '-1'); succes.focus(); }
    });
  });

  /* ------------------------------------------------------------------
     8. Mini-estimateur de la page d'accueil
     Utilise le moteur partagé (assets/js/moteur-estimation.js) s'il est chargé.
     ------------------------------------------------------------------ */
  var mini = document.querySelector('[data-mini-estimateur]');
  if (mini) {
    var champInvites = mini.querySelector('[name="invites"]');
    var sortieInvites = mini.querySelector('[data-sortie-invites]');
    var sortieDispositif = mini.querySelector('[data-sortie-dispositif]');
    var sortieDetail = mini.querySelector('[data-sortie-detail]');
    var sortieBudget = mini.querySelector('[data-sortie-budget]');
    var lien = mini.querySelector('[data-lien-estimateur]');
    var nf = new Intl.NumberFormat('fr-FR');

    function lireMini() {
      var type = mini.querySelector('[name="evenement"]:checked');
      var alcool = mini.querySelector('[name="alcool"]');
      return {
        evenement: type ? type.value : 'soiree-entreprise',
        invites: parseInt(champInvites.value, 10) || 100,
        alcool: !!(alcool && alcool.checked)
      };
    }
    function majMini() {
      var p = lireMini();
      sortieInvites.textContent = nf.format(p.invites) + (p.invites >= 5000 ? '+' : '') + ' invités';
      var pct = (champInvites.value - champInvites.min) / (champInvites.max - champInvites.min) * 100;
      champInvites.style.setProperty('--pct', pct + '%');
      var url = 'estimateur.html?evenement=' + encodeURIComponent(p.evenement) + '&invites=' + p.invites + '&alcool=' + (p.alcool ? 1 : 0);
      if (lien) lien.href = url;
      if (window.SKLMoteur && typeof window.SKLMoteur.estimationRapide === 'function') {
        var r = window.SKLMoteur.estimationRapide(p);
        if (r) {
          sortieDispositif.textContent = r.total + (r.total > 1 ? ' agents' : ' agent');
          sortieDetail.textContent = r.libelle || '';
          // Soirée privée ou mariage : clientèle de particuliers, le prix s'affiche TTC (comme dans l'estimateur).
          var particulier = p.evenement === 'soiree-privee' && r.ttc;
          if (sortieBudget) sortieBudget.textContent = 'à partir de ' + nf.format(particulier ? r.ttc.min : Math.round(r.htMin / 10) * 10) + (particulier ? ' € TTC' : ' € HT');
          var pictos = mini.querySelector('[data-sortie-pictos]');
          if (pictos) {
            var html = '', max = 18, affiches = Math.min(r.total, max);
            for (var i = 0; i < affiches; i++) {
              var chef = i >= affiches - Math.min(r.chefs || 0, affiches);
              html += '<svg class="icone' + (chef ? ' picto--chef' : '') + '"><use href="#i-' + (chef ? 'bouclier' : 'utilisateur') + '"/></svg>';
            }
            if (r.total > max) html += '<span class="picto--plus">+' + (r.total - max) + '</span>';
            pictos.innerHTML = html;
          }
          var niv = mini.querySelector('[data-sortie-niveau]');
          if (niv && r.niveau) {
            var rang = { essentiel: 1, renforce: 2, haute: 3 }[r.niveau.code] || 1;
            niv.innerHTML = '<span class="mini-estimateur__crans">' + [1, 2, 3].map(function (k) { return '<span' + (k <= rang ? ' class="est-actif"' : '') + '></span>'; }).join('') + '</span>Dispositif ' + r.niveau.libelle.toLowerCase();
          }
          mini.classList.add('a-resultat');
          return;
        }
      }
      mini.classList.remove('a-resultat');
    }
    mini.addEventListener('input', majMini);
    mini.addEventListener('change', majMini);
    window.addEventListener('load', majMini);
    majMini();
  }

  /* ------------------------------------------------------------------
     9. Divers
     ------------------------------------------------------------------ */
  document.querySelectorAll('[data-annee]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
