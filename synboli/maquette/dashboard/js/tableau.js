/* Synboli, coquille du tableau de bord (window.Tableau)

   1. Outils et gabarit   2. Rôles et droits   3. Avis, fenêtres, panneaux, menus   4. Champs de formulaire
   5. Composants          6. Contenus, exemples, différences   7. Navigation et vues   8. Barre haute, publication
   9. Palette de commandes et raccourcis   10. Démarrage

   Chaque vue s'enregistre avec Tableau.vue(nom, { titre, monter, quitter }) ; une vue absente n'empêche rien. */
(function () {
  'use strict';
  if (window.Tableau) return;

  var M = window.Magasin, D = document, R = D.documentElement;
  var T = window.Tableau = {};
  var A = window.Ambiance, CALME = A.calme();

  /* 1. Outils et gabarit ------------------------------------------------------------------------------------ */

  function q(s, el) { return (el || D).querySelector(s); }
  function qq(s, el) { return Array.prototype.slice.call((el || D).querySelectorAll(s)); }
  function e(t) { return M.echapper(t); }
  function sansAccent(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' '); }
  function texteDe(html) { var b = D.createElement('div'); b.innerHTML = M.nettoyer(String(html == null ? '' : html).replace(/<br\s*\/?>/gi, ' ')); return (b.textContent || '').replace(/\s+/g, ' ').trim(); }
  function typo(t) {
    return String(t).replace(/([A-Za-zÀ-ÿ])'(?=[A-Za-zÀ-ÿ0-9])/g, '$1’').replace(/ ([:;?!%€»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
  }

  function Brut(s) { this.s = String(s == null ? '' : s); }
  Brut.prototype.toString = function () { return this.s; };
  function brut(s) { return new Brut(s); }

  var HORS_TYPO = 'textarea, code, pre, script, style, kbd, [data-brut]';
  function corriger(racine) {
    var w = D.createTreeWalker(racine, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) {
      if (!/['«:;?!%€»]/.test(n.data)) continue;
      if (n.parentElement && n.parentElement.closest(HORS_TYPO)) continue;
      var t = typo(n.data); if (t !== n.data) n.data = t;
    }
    qq('[aria-label], [title], [placeholder], [data-bulle]', racine).forEach(function (el) {
      ['aria-label', 'title', 'placeholder', 'data-bulle'].forEach(function (a) { if (el.hasAttribute(a)) el.setAttribute(a, typo(el.getAttribute(a))); });
    });
  }

  function h(s) {
    var morceaux = s && s.raw ? s : [String(s == null ? '' : s)], vals = s && s.raw ? Array.prototype.slice.call(arguments, 1) : [];
    var noeuds = [], fonctions = [], html = morceaux[0];
    function contenu(v) {
      if (v === null || v === undefined || v === false || v === true) return '';
      if (v instanceof Brut) return v.s;
      if (v instanceof Node) { noeuds.push(v); return '<template data-h="' + (noeuds.length - 1) + '"></template>'; }
      if (Array.isArray(v)) return v.map(contenu).join('');
      return e(v);
    }
    vals.forEach(function (v, i) {
      var balise = html.lastIndexOf('<') > html.lastIndexOf('>');
      if (balise) {
        if (typeof v === 'function') { fonctions.push(v); html += '"h:' + (fonctions.length - 1) + '"'; }
        else if (v instanceof Brut) html += v.s;
        else if (v === null || v === undefined) html += '';
        else if ((v === true || v === false) && !/=\s*["']?[^"'=<>]*$/.test(html)) html += '';
        else html += e(v);
      } else html += contenu(v);
      html += morceaux[i + 1];
    });
    var g = D.createElement('template'); g.innerHTML = html.trim();
    var frag = g.content;
    if (fonctions.length) qq('*', frag).forEach(function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (a) {
        var m = /^on/.test(a.name) && /^h:(\d+)$/.exec(a.value);
        if (!m) return;
        el.removeAttribute(a.name); el.addEventListener(a.name.slice(2), fonctions[+m[1]]);
      });
    });
    corriger(frag);
    qq('template[data-h]', frag).forEach(function (t) { t.replaceWith(noeuds[+t.getAttribute('data-h')]); });
    var utiles = Array.prototype.filter.call(frag.childNodes, function (n) { return n.nodeType !== 3 || n.data.trim(); });
    if (utiles.length === 1 && utiles[0].nodeType === 1) { utiles[0].remove(); return utiles[0]; }
    return frag;
  }

  function icone(nom, taille) {
    var i = (window.TableauIcones || {})[nom] || '<circle cx="12" cy="12" r="8.500"/>', t = taille || 18;
    return brut('<svg class="ic" width="' + t + '" height="' + t + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + i + '</svg>');
  }

  var espace = '\u202f';
  function nombre(n, decimales) {
    if (n === null || n === undefined || n === '' || isNaN(n)) return '0';
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: decimales || 0, minimumFractionDigits: 0 }).format(+n).replace(/[\s\u00a0]/g, espace).replace(/-/g, '−');
  }
  function octets(n) {
    n = +n || 0;
    if (n < 1024) return nombre(n) + '\u00a0octets';
    if (n < 1048576) return nombre(n / 1024) + '\u00a0Ko';
    return nombre(n / 1048576, 1) + '\u00a0Mo';
  }
  function duree(s) {
    s = Math.round(+s || 0);
    if (s < 60) return s + '\u00a0s';
    var m = Math.floor(s / 60), r = s % 60;
    if (m < 60) return m + '\u00a0min' + (r ? ' ' + String(r).padStart(2, '0') + '\u00a0s' : '');
    return Math.floor(m / 60) + '\u00a0h\u00a0' + String(m % 60).padStart(2, '0');
  }
  function fmt(d, o) { return new Intl.DateTimeFormat('fr-FR', o).format(d).replace(/\./g, ''); }
  function date(iso, format) {
    if (!iso) return '';
    var brutDate = String(iso);
    if (/^\d{4}$/.test(brutDate)) return brutDate;
    if (/^\d{4}-\d{2}$/.test(brutDate)) return fmt(new Date(brutDate + '-15T12:00:00'), { month: format === 'long' ? 'long' : 'short', year: 'numeric' });
    var d = typeof iso === 'number' ? new Date(iso) : new Date(/^\d{4}-\d{2}-\d{2}$/.test(brutDate) ? brutDate + 'T12:00:00' : iso);
    if (isNaN(d)) return '';
    var heure = d.getHours() + '\u00a0h\u00a0' + String(d.getMinutes()).padStart(2, '0');
    if (format === 'long') return fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (format === 'heure') return heure;
    if (format === 'jour') return fmt(d, { day: 'numeric', month: 'short' });
    if (format === 'complet') return fmt(d, { day: 'numeric', month: 'short', year: 'numeric' }) + ' à ' + heure;
    if (format === 'relatif') {
      var s = (Date.now() - d.getTime()) / 1000, a = new Date(); a.setHours(0, 0, 0, 0);
      var j = Math.round((a - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
      if (s < 0) return fmt(d, { day: 'numeric', month: 'short' });
      if (s < 60) return 'à l’instant';
      if (s < 3600) return 'il y a ' + Math.floor(s / 60) + '\u00a0min';
      if (j === 0) return 'il y a ' + Math.floor(s / 3600) + '\u00a0h';
      if (j === 1) return 'hier';
      if (j < 7) return 'il y a ' + j + '\u00a0jours';
      return fmt(d, d.getFullYear() === a.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
    }
    return fmt(d, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function telecharger(nom, texte, type) {
    var b = texte instanceof Blob ? texte : new Blob([texte], { type: (type || 'text/plain') + ';charset=utf-8' });
    var a = D.createElement('a'); a.href = URL.createObjectURL(b); a.download = nom;
    D.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function csv(lignes) {
    return '\ufeff' + lignes.map(function (l) {
      return l.map(function (c) {
        c = String(c == null ? '' : c); if (/^[=+@\-]/.test(c)) c = "'" + c;
        return /[";\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
      }).join(';');
    }).join('\r\n');
  }
  function copier(texte, avis) {
    function repli() { var z = D.createElement('textarea'); z.value = texte; z.style.cssText = 'position:fixed;opacity:0'; (dialogueOuvert() || D.body).append(z); z.select(); try { D.execCommand('copy'); } catch (x) { /* refusé */ } z.remove(); }
    var p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(texte).catch(repli) : Promise.resolve(repli());
    return p.then(function () { message(avis || 'Copié dans le presse papiers'); });
  }
  function badge(texte, ton) { return brut('<span class="badge badge--' + e(ton || 'neutre') + '">' + e(typo(texte)) + '</span>'); }

  /* 2. Rôles et droits -------------------------------------------------------------------------------------- */

  var DROITS = [
    { id: 'modifier', nom: 'Modifier les contenus', note: 'Textes, images, actualités, postes, pages Applications' },
    { id: 'supprimer', nom: 'Supprimer un contenu', note: 'Pages créées, actualités, postes, médias' },
    { id: 'publier', nom: 'Mettre en ligne', note: 'Envoyer les modifications sur le site' },
    { id: 'versions', nom: 'Reprendre une version', note: 'Revenir à un état antérieur du site' },
    { id: 'demandes', nom: 'Lire et traiter les demandes', note: 'Données personnelles des contacts et des candidats' },
    { id: 'newsletter', nom: 'Gérer la newsletter', note: 'Inscrits et envois' },
    { id: 'exporter', nom: 'Exporter des données', note: 'Fichiers CSV et sauvegarde complète' },
    { id: 'statistiques', nom: 'Consulter les statistiques', note: 'Visites, sources, pages les plus vues' },
    { id: 'reglages', nom: 'Changer les réglages', note: 'Thème, coordonnées, bandeau, pages masquées' },
    { id: 'equipe', nom: 'Gérer l’équipe', note: 'Invitations, rôles et droits' }
  ];
  var ROLES = {
    administrateur: { nom: 'Administrateur', texte: 'Accès complet, y compris l’équipe et les réglages', droits: DROITS.map(function (d) { return d.id; }) },
    editeur: { nom: 'Éditeur', texte: 'Écrit, publie et répond, sans toucher aux réglages ni à l’équipe', droits: ['modifier', 'supprimer', 'publier', 'versions', 'demandes', 'newsletter', 'statistiques'] },
    lecteur: { nom: 'Lecteur', texte: 'Consulte les contenus et les statistiques, sans rien changer', droits: ['statistiques'] }
  };
  var DROIT_VUE = { demandes: 'demandes', newsletter: 'newsletter', statistiques: 'statistiques', reglages: 'reglages', equipe: 'equipe' };
  function role() { var r = M.pref('voirComme'); return ROLES[r] ? r : 'administrateur'; }
  function droitsDe(r) {
    if (r === 'administrateur') return ROLES.administrateur.droits.slice();
    var perso = M.pref('droits');
    return (perso && Array.isArray(perso[r]) ? perso[r] : ROLES[r].droits).slice();
  }
  function peut(d) { return !d || droitsDe(role()).indexOf(d) >= 0; }
  function refus() { message('Le rôle ' + ROLES[role()].nom + ' ne permet pas cette action', { ton: 'alerte', action: role() !== 'administrateur' ? { texte: 'Quitter cet aperçu', faire: function () { voirComme('administrateur'); } } : null }); }
  function voirComme(r) {
    M.pref('voirComme', r === 'administrateur' ? null : r);
    dessinerNav(); etatBarre(); rafraichir();
    message(r === 'administrateur' ? 'Vous retrouvez l’accès complet' : 'Vous voyez le tableau de bord comme : ' + ROLES[r].nom, { ton: 'info' });
  }

  /* filet de sécurité : les écritures passent par ici, quel que soit le code de la vue */
  var DROIT_LISTE = { demandes: 'demandes', inscrits: 'newsletter', campagnes: 'newsletter', equipe: 'equipe', medias: 'modifier' };
  function garder(nom, droitDe, sansDroit) {
    var vrai = M[nom];
    M[nom] = function () {
      var d = droitDe.apply(null, arguments);
      if (d && !peut(d)) { refus(); return sansDroit ? sansDroit.apply(null, arguments) : false; }
      return vrai.apply(M, arguments);
    };
  }
  garder('definir', function (c) { return /^reglages(\.|$)/.test(Array.isArray(c) ? c.join('.') : String(c)) ? 'reglages' : 'modifier'; });
  garder('publier', function () { return 'publier'; });
  garder('annuler', function () { return 'modifier'; });
  garder('restaurer', function () { return 'versions'; });
  garder('ajouter', function (l) { return DROIT_LISTE[l]; }, function (l, o) { return o; });
  garder('changer', function (l) { return DROIT_LISTE[l]; }, function (l, i) { return M.liste(l).filter(function (x) { return x.id === i; })[0] || null; });
  garder('retirer', function (l) { return l === 'medias' ? 'supprimer' : DROIT_LISTE[l]; });
  garder('ajouterMedia', function () { return 'modifier'; }, function () { return Promise.reject(new Error('droit')); });
  garder('retirerMedia', function () { return 'supprimer'; }, function () { return Promise.resolve(false); });

  /* boutons et champs marqués data-droit */
  function appliquerDroits(racine) {
    qq('[data-droit]', racine).concat(racine.matches && racine.matches('[data-droit]') ? [racine] : []).forEach(function (el) {
      var bloque = !peut(el.getAttribute('data-droit'));
      if (bloque === (el.getAttribute('data-bloque') === 'oui')) return;
      if (bloque) {
        el.setAttribute('data-bloque', 'oui');
        if ('disabled' in el) { el.setAttribute('data-etait', el.disabled ? 'oui' : 'non'); el.disabled = true; } else el.setAttribute('aria-disabled', 'true');
        el.setAttribute('data-bulle-avant', el.getAttribute('data-bulle') || '');
        el.setAttribute('data-bulle', 'Votre rôle, ' + ROLES[role()].nom + ', ne permet pas cette action');
      } else {
        el.removeAttribute('data-bloque');
        if ('disabled' in el) el.disabled = el.getAttribute('data-etait') === 'oui'; else el.removeAttribute('aria-disabled');
        var b = el.getAttribute('data-bulle-avant'); if (b) el.setAttribute('data-bulle', b); else el.removeAttribute('data-bulle');
      }
    });
  }
  new MutationObserver(function (l) {
    l.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) appliquerDroits(n); }); });
  }).observe(R, { childList: true, subtree: true });

  /* 3. Avis, fenêtres, panneaux, menus ---------------------------------------------------------------------- */

  function dialogueOuvert() { var l = qq('dialog[open]:not(.sort)'); return l[l.length - 1] || null; }

  var zone = null, annulable = null;
  /* les avis se posent au dessus d'une barre tenue en bas de l'écran : interrupteur d'un éditeur, pied d'un volet ou d'une fenêtre */
  function placerAvis() {
    if (!zone || !zone.isConnected || !zone.children.length) return;
    var z = zone.getBoundingClientRect(), haut = innerHeight;
    [z.left + 12, (z.left + z.right) / 2, z.right - 12].forEach(function (x) {
      D.elementsFromPoint(x, innerHeight - 26).forEach(function (el) {
        if (zone.contains(el)) return;
        var b = el.closest('.est-pleine footer, .est-pleine .segments, .as-pied, dialog footer, [data-bas]'), q2 = b && b.getBoundingClientRect();
        if (q2 && q2.height < 150 && q2.bottom > innerHeight - 40) haut = Math.min(haut, q2.top);
      });
    });
    zone.style.bottom = haut < innerHeight ? Math.round(innerHeight - haut + 10) + 'px' : '';
  }
  addEventListener('resize', placerAvis); D.addEventListener('scroll', placerAvis, true);
  function message(texte, o) {
    o = o || {};
    if (!zone) zone = h`<div class="avis-zone" role="status" aria-live="polite"></div>`;
    var hote = dialogueOuvert() || D.body; if (zone.parentNode !== hote) hote.append(zone);
    var ton = o.ton || 'ok', minuteur = null, fini = false;
    function fermer() { if (fini) return; fini = true; clearTimeout(minuteur); a.classList.add('sort'); setTimeout(function () { a.remove(); if (o.surFermer) o.surFermer(); }, CALME ? 0 : 220); }
    var a = h`<div class="avis avis--${ton} ${o.scene ? 'avis--scene' : ''}">${o.scene || null}
      <span class="avis__signe">${icone(ton === 'alerte' ? 'alerte' : ton === 'info' ? 'info' : 'coche', 16)}</span>
      <span class="avis__mots"><span class="avis__texte">${texte}</span>${o.annuler || o.action ? h`<span class="avis__actions">
      ${o.annuler ? h`<button type="button" class="avis__action" onclick=${function () { fermer(); o.annuler(); }}>Annuler</button>` : null}
      ${o.action ? h`<button type="button" class="avis__action" onclick=${function () { fermer(); o.action.faire(); }}>${o.action.texte}</button>` : null}</span>` : null}</span>
      <button type="button" class="avis__fermer" aria-label="Fermer cet avis" onclick=${fermer}>${icone('fermer', 14)}</button>
      <span class="avis__temps" aria-hidden="true"></span></div>`;
    var temps = o.duree || (o.annuler || o.action ? 8000 : 4200);
    a.style.setProperty('--temps', temps + 'ms');
    function lancer() { clearTimeout(minuteur); minuteur = setTimeout(fermer, temps); a.classList.remove('pause'); }
    a.addEventListener('mouseenter', function () { clearTimeout(minuteur); a.classList.add('pause'); });
    a.addEventListener('mouseleave', lancer);
    a.addEventListener('focusin', function () { clearTimeout(minuteur); a.classList.add('pause'); });
    /* une seule annulation proposée à la fois : la plus récente */
    if (o.annuler) { if (annulable) annulable(); annulable = fermer; }
    zone.append(a); while (zone.children.length > 3) zone.firstElementChild.remove();
    lancer(); placerAvis(); setTimeout(placerAvis, 320);
    return { fermer: fermer };
  }

  var numero = 0;
  /* socle commun des fenêtres : <dialog> natif, focus rendu à l'élément d'origine, sortie animée */
  function dialogue(classe, interieur, o) {
    var retour = D.activeElement, valeur, fini = false, resoudre;
    var promesse = new Promise(function (ok) { resoudre = ok; });
    var d = h`<dialog class="${classe}"></dialog>`;
    if (o.role) d.setAttribute('role', o.role);
    d.append(interieur); D.body.append(d);
    function fermer(v) {
      if (fini) return; 
      if (o.avantFermer && o.avantFermer(v) === false) return;
      fini = true; valeur = v; d.classList.add('sort');
      if (zone && d.contains(zone)) D.body.append(zone);
      setTimeout(function () { if (d.open) d.close(); d.remove(); if (zone && dialogueOuvert()) dialogueOuvert().append(zone); }, CALME ? 0 : 200);
      if (retour && retour.isConnected && retour.focus) retour.focus({ preventScroll: true });
      if (o.surFermer) o.surFermer(valeur);
      resoudre(valeur);
    }
    d.addEventListener('cancel', function (ev) { ev.preventDefault(); if (ev.target === d) fermer(); });
    var appui = null;
    d.addEventListener('pointerdown', function (ev) { appui = ev.target; });
    d.addEventListener('click', function (ev) { if (ev.target === d && appui === d && !o.obligatoire) fermer(); });
    d.showModal();
    return { el: d, fermer: fermer, promesse: promesse };
  }

  function modale(o) {
    var ident = 'f' + (++numero), actions = o.actions || [];
    var corps = h`<div class="fenetre__corps"></div>`;
    if (o.contenu) corps.append(o.contenu instanceof Node ? o.contenu : h(o.contenu));
    var boite = h`<div class="fenetre__boite">
      <header class="fenetre__tete">
        <div>${o.surtitre ? h`<p class="fenetre__surtitre">${o.surtitre}</p>` : null}<h2 class="fenetre__titre" id="${ident}">${o.titre}</h2></div>
        <button type="button" class="bt bt--icone bt--nu" aria-label="Fermer" onclick=${function () { f.fermer(); }}>${icone('fermer')}</button>
      </header>
      ${o.texte ? h`<p class="fenetre__texte">${o.texte}</p>` : null}
      ${o.contenu ? corps : null}
      ${actions.length ? h`<footer class="fenetre__pied">${actions.map(function (a) {
        return h`<button type="${a.type || 'button'}" class="bt ${a.danger ? 'bt--danger' : a.cuivre ? 'bt--cuivre' : a.principal ? 'bt--plein' : ''}" ${a.principal || a.danger || a.cuivre ? 'data-principal' : ''} onclick=${function (ev) {
          var r = a.faire ? a.faire(ev) : undefined; if (a.ferme !== false && r !== false) f.fermer(r === undefined ? a.valeur : r);
        }}>${a.icone ? icone(a.icone, 16) : null}${a.texte}</button>`;
      })}</footer>` : null}</div>`;
    var f = dialogue('fenetre' + (o.large ? ' fenetre--large' : '') + (o.classe ? ' ' + o.classe : ''), boite, o);
    f.el.setAttribute('aria-labelledby', ident); f.corps = corps;
    var premier = q('[autofocus]', boite) || q('.fenetre__corps input, .fenetre__corps textarea, .fenetre__corps select', boite) || q('[data-principal]', boite);
    if (premier) premier.focus({ preventScroll: true });
    return f;
  }

  function confirmer(o) {
    o = o || {};
    var saisie = null, contenu = null;
    if (o.saisie) {
      contenu = h`<label class="champ"><span class="champ__nom">Tapez <strong data-brut>${o.saisie}</strong> pour confirmer</span><input class="saisie" autocomplete="off" spellcheck="false" autofocus></label>`;
      saisie = q('input', contenu);
    }
    var f = modale({
      surtitre: o.surtitre, titre: o.titre || 'Confirmer', texte: o.texte, contenu: contenu, role: 'alertdialog', classe: 'fenetre--courte',
      actions: [{ texte: o.annuler || 'Annuler', valeur: false }, { texte: o.action || 'Confirmer', principal: !o.danger, danger: !!o.danger, valeur: true }]
    });
    if (saisie) {
      var b = q('[data-principal]', f.el); b.disabled = true;
      saisie.addEventListener('input', function () { b.disabled = saisie.value.trim().toUpperCase() !== o.saisie.toUpperCase(); });
      saisie.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !b.disabled) b.click(); });
    }
    return f.promesse.then(function (v) { return v === true; });
  }

  function panneau(o) {
    var ident = 'p' + (++numero);
    var corps = h`<div class="volet__corps"></div>`, pied = h`<footer class="volet__pied"></footer>`;
    if (o.contenu) corps.append(o.contenu instanceof Node ? o.contenu : h(o.contenu));
    if (o.pied) pied.append(o.pied instanceof Node ? o.pied : h(o.pied));
    var boite = h`<div class="volet__boite">
      <header class="volet__tete"><div class="volet__noms">${o.surtitre ? h`<p class="volet__surtitre">${o.surtitre}</p>` : null}<h2 class="volet__titre" id="${ident}">${o.titre || ''}</h2></div>
      <button type="button" class="bt bt--icone bt--nu" aria-label="Fermer le panneau" onclick=${function () { f.fermer(); }}>${icone('fermer')}</button></header></div>`;
    boite.append(corps); if (o.pied) boite.append(pied);
    var f = dialogue('volet' + (o.large ? ' volet--large' : '') + (o.classe ? ' ' + o.classe : ''), boite, o);
    f.el.setAttribute('aria-labelledby', ident); f.corps = corps; f.pied = pied;
    f.titre = function (t) { q('.volet__titre', f.el).textContent = typo(t); };
    var premier = q('[autofocus]', boite); if (premier) premier.focus({ preventScroll: true });
    if (T._quitter) T._quitter.push(function () { f.fermer(); });
    return f;
  }

  var menuOuvert = null;
  function menu(ancre, items) {
    if (menuOuvert) { var meme = menuOuvert.ancre === ancre; menuOuvert.fermer(); if (meme) return null; }
    var el = h`<div class="menu" role="menu"></div>`, hote = ancre.closest('dialog') || D.body;
    items.forEach(function (i) {
      if (!i) return;
      if (i === '-') { el.append(h`<div class="menu__filet" role="separator"></div>`); return; }
      if (i.entete) { el.append(h`<p class="menu__entete">${i.entete}</p>`); return; }
      var coche = i.coche !== undefined;
      el.append(h`<button type="button" class="menu__item ${i.danger ? 'menu__item--danger' : ''}" role="${coche ? 'menuitemradio' : 'menuitem'}" ${coche ? 'aria-checked=' + (i.coche ? 'true' : 'false') : ''} tabindex="-1" ${i.droit ? 'data-droit=' + i.droit : ''} ${i.inactif ? 'disabled' : ''}
        onclick=${function () { m.fermer(true); i.faire && i.faire(); }}>
        ${i.icone ? icone(i.icone, 16) : null}<span class="menu__texte">${i.texte}${i.note ? h`<small>${i.note}</small>` : null}</span>${coche && i.coche ? icone('coche', 16) : null}${i.touche ? h`<kbd class="touche">${i.touche}</kbd>` : null}</button>`);
    });
    hote.append(el);
    function placer() {
      var r = ancre.getBoundingClientRect(), l = el.offsetWidth, H = el.offsetHeight, x = r.right - l, y = r.bottom + 6;
      if (r.left + l < innerWidth - 8 && r.left < innerWidth / 2) x = r.left;
      if (y + H > innerHeight - 8) y = Math.max(8, r.top - H - 6);
      el.style.left = Math.max(8, Math.min(x, innerWidth - l - 8)) + 'px'; el.style.top = y + 'px';
    }
    placer();
    /* le menu accompagne le défilement et se ferme quand son bouton quitte l'écran */
    function suivre(ev) { if (el.contains(ev.target)) return; var r = ancre.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) m.fermer(); else placer(); }
    function boutons() { return qq('.menu__item:not(:disabled)', el); }
    function dehors(ev) { if (!el.contains(ev.target) && !ancre.contains(ev.target)) m.fermer(); }
    var m = menuOuvert = {
      ancre: ancre, el: el,
      fermer: function (rendre) {
        if (menuOuvert === m) menuOuvert = null;
        D.removeEventListener('pointerdown', dehors, true); removeEventListener('resize', m.fermer); D.removeEventListener('scroll', suivre, true);
        ancre.setAttribute('aria-expanded', 'false'); el.remove(); if (rendre && ancre.isConnected) ancre.focus({ preventScroll: true });
      }
    };
    el.addEventListener('keydown', function (ev) {
      var l = boutons(), i = l.indexOf(D.activeElement);
      if (ev.key === 'ArrowDown') { ev.preventDefault(); l[(i + 1) % l.length].focus(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); l[(i - 1 + l.length) % l.length].focus(); }
      else if (ev.key === 'Home') { ev.preventDefault(); l[0].focus(); }
      else if (ev.key === 'End') { ev.preventDefault(); l[l.length - 1].focus(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); m.fermer(true); }
      else if (ev.key === 'Tab') m.fermer(true);
    });
    D.addEventListener('pointerdown', dehors, true); addEventListener('resize', m.fermer); D.addEventListener('scroll', suivre, true);
    ancre.setAttribute('aria-haspopup', 'menu'); ancre.setAttribute('aria-expanded', 'true');
    var premier = boutons()[0]; if (premier) premier.focus({ preventScroll: true });
    return m;
  }

  /* infobulles : attribut data-bulle */
  (function () {
    var b = null, cible = null, min = null;
    function cacher() { clearTimeout(min); cible = null; if (b) { b.remove(); b = null; } }
    function montrer(el) {
      var t = el.getAttribute('data-bulle'); if (!t || !el.isConnected) return;
      if (b) b.remove();
      b = h`<div class="bulle" role="tooltip">${t}</div>`; (el.closest('dialog') || D.body).append(b);
      var r = el.getBoundingClientRect(), l = b.offsetWidth, H = b.offsetHeight, cote = el.getAttribute('data-bulle-cote');
      var x = r.left + r.width / 2 - l / 2, y = r.top - H - 8;
      if (cote === 'droite') { x = r.right + 10; y = r.top + r.height / 2 - H / 2; }
      else if (y < 6) y = r.bottom + 8;
      b.style.left = Math.max(6, Math.min(x, innerWidth - l - 6)) + 'px'; b.style.top = Math.max(6, y) + 'px';
    }
    function entrer(ev, delai) {
      var el = ev.target.closest && ev.target.closest('[data-bulle]');
      if (!el) { if (ev.type !== 'focusin') cacher(); return; }
      if (el === cible) return; cacher(); cible = el;
      min = setTimeout(function () { montrer(el); }, delai);
    }
    D.addEventListener('pointerover', function (ev) { if (ev.pointerType !== 'touch') entrer(ev, 420); });
    D.addEventListener('focusin', function (ev) { if (ev.target.matches && ev.target.matches(':focus-visible')) entrer(ev, 120); });
    D.addEventListener('focusout', cacher); D.addEventListener('pointerdown', cacher, true); D.addEventListener('scroll', cacher, true);
    D.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cacher(); }, true);
  })();

  /* 4. Champs de formulaire --------------------------------------------------------------------------------- */

  /* valeur livrée avec le site : un contenu qui y revient ne compte plus comme modifié */
  function origine(chemin) {
    var c = Array.isArray(chemin) ? chemin : String(chemin).split('.');
    if (c[0] === 'reglages') return c.reduce(function (o, k) { return o && typeof o === 'object' ? o[k] : undefined; }, amorceLue);
    if (c[0] === 'seo') { var p = amorceLue.pages.filter(function (x) { return x.id === c[1]; })[0]; return p && p.seo && p.seo[c[2]] ? p.seo[c[2]][c[3]] : undefined; }
    if (c[0] === 'textes') { var t = contenus.champ(c[1], c[2]); return t ? t.champ[c[3]] : undefined; }
    return undefined;
  }
  function poserValeur(chemin, v, action) {
    var c = Array.isArray(chemin) ? chemin : String(chemin).split('.'), o = origine(c);
    if (o === undefined || !egal(o, v)) { M.definir(c, v, action); return; }
    M.definir(c, null, action); elaguer(c);
  }
  /* écriture regroupée, avec l'état « Enregistré » dans la barre haute */
  var attente = {};
  function ecrire(chemin, valeur, o) {
    o = o || {}; var c = Array.isArray(chemin) ? chemin.join('.') : String(chemin);
    var d = /^reglages(\.|$)/.test(c) ? 'reglages' : 'modifier';
    if (!peut(d)) { refus(); return; }
    if (attente[c]) clearTimeout(attente[c].min);
    etatEnregistrement('cours');
    attente[c] = { faire: function () { delete attente[c]; poserValeur(chemin, valeur, o.action); }, min: setTimeout(function () { if (attente[c]) attente[c].faire(); }, o.delai === undefined ? 350 : o.delai) };
  }
  function vider() { Object.keys(attente).forEach(function (c) { clearTimeout(attente[c].min); attente[c].faire(); }); }
  addEventListener('beforeunload', vider); addEventListener('pagehide', vider);

  function champ(o) {
    function adresse(l) { return typeof o.chemin === 'function' ? o.chemin(l) : o.chemin + (o.bilingue ? '.' + l : ''); }
    var ident = 'c' + (++numero), droit = o.droit === undefined ? (o.chemin && /^reglages/.test(adresse('fr')) ? 'reglages' : 'modifier') : o.droit;
    var type = o.type || 'texte', langue = T.langue, valeurs = {};
    var bi = !!o.bilingue;
    function lireChemin(l) {
      if (!o.chemin) return undefined;
      var a = adresse(l || langue), v = M.valeur(a, 'travail');
      return v === undefined || v === null ? origine(a) : v;
    }
    function depart(l) {
      var v = o.chemin ? lireChemin(l) : (bi ? (o.valeur || {})[l] : o.valeur);
      if (v === undefined || v === null) v = bi && o.defaut && typeof o.defaut === 'object' ? o.defaut[l] : o.defaut;
      return v === undefined || v === null ? (type === 'bascule' ? false : type === 'cases' ? [] : /^(choix|segments)$/.test(type) && o.options && o.options[0] ? o.options[0].v : '') : v;
    }
    if (bi) { valeurs.fr = depart('fr'); valeurs.en = depart('en'); } else valeurs.x = depart();
    function cle() { return bi ? langue : 'x'; }
    var el, controle, compteur;
    function change(v) {
      valeurs[cle()] = v; marquer();
      var err = o.controle ? o.controle(v) : (o.obligatoire && !String(v).trim() ? 'À renseigner' : '');
      if (!err && v && type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) err = 'Cette adresse semble incomplète';
      if (!err && v && type === 'url' && !/^https?:\/\/\S+\.\S+/.test(v)) err = 'Commencez par https://';
      el.erreur(err);
      if (o.chemin && !err) ecrire(adresse(langue), v, { action: o.action, delai: /^(texte|zone|email|url|tel|nombre)$/.test(type) ? 450 : 0 });
      if (o.surChange) o.surChange(v, bi ? langue : undefined, err);
    }
    var attributs = 'id="' + ident + '" ' + (droit ? 'data-droit="' + droit + '" ' : '') + (o.placeholder ? 'placeholder="' + e(o.placeholder) + '" ' : '') + (o.obligatoire ? 'required ' : '');
    if (type === 'zone') {
      controle = h('<textarea class="saisie" rows="' + (o.lignes || 4) + '" ' + attributs + '></textarea>');
    } else if (type === 'choix') {
      controle = h('<select class="saisie" ' + attributs + '>' + (o.options || []).map(function (x) { return '<option value="' + e(x.v) + '">' + e(x.t) + '</option>'; }).join('') + '</select>');
    } else if (type === 'segments') {
      controle = h`<div class="segments" role="group" id="${ident}">${(o.options || []).map(function (x) {
        return h`<button type="button" data-v="${x.v}" ${droit ? 'data-droit=' + droit : ''} onclick=${function () { poserControle(x.v); change(x.v); }}>${x.icone ? icone(x.icone, 16) : null}${x.t}</button>`;
      })}</div>`;
    } else if (type === 'bascule') {
      controle = h`<button type="button" class="bascule" role="switch" id="${ident}" ${droit ? 'data-droit=' + droit : ''} onclick=${function () { var v = controle.getAttribute('aria-checked') !== 'true'; poserControle(v); change(v); }}><span></span></button>`;
    } else if (type === 'cases') {
      controle = h`<div class="cases" id="${ident}">${(o.options || []).map(function (x) {
        return h`<label class="case"><input type="checkbox" class="coche" value="${x.v}" ${droit ? 'data-droit=' + droit : ''} onchange=${function () { change(qq('input:checked', controle).map(function (i) { return i.value; })); }}><span>${x.t}</span></label>`;
      })}</div>`;
    } else {
      var t = { texte: 'text', nombre: 'number', recherche: 'search' }[type] || type;
      controle = h('<input class="saisie" type="' + t + '" ' + (/email|url|tel/.test(type) ? 'spellcheck="false" autocapitalize="off" ' : '') + attributs + '>');
    }
    if (/^(texte|zone|email|url|tel|date|nombre|recherche)$/.test(type)) controle.addEventListener('input', function () { change(controle.value); });
    if (type === 'choix') controle.addEventListener('change', function () { change(controle.value); });
    function poserControle(v) {
      if (type === 'segments') qq('button', controle).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === String(v))); });
      else if (type === 'bascule') controle.setAttribute('aria-checked', String(!!v));
      else if (type === 'cases') qq('input', controle).forEach(function (i) { i.checked = (v || []).indexOf(i.value) >= 0; });
      else controle.value = v === undefined || v === null ? '' : v;
    }
    function marquer() {
      if (compteur) { var n = String(valeurs[cle()] || '').length; compteur.textContent = n + ' sur ' + o.max; compteur.classList.toggle('depasse', n > o.max); }
      qq('.champ__langue', el).forEach(function (b) {
        var l = b.getAttribute('data-l'); b.setAttribute('aria-pressed', String(l === langue)); b.classList.toggle('manque', !String(valeurs[l] || '').trim());
      });
    }
    function changer(l) { langue = l; poserControle(valeurs[l]); controle.setAttribute('lang', l); marquer(); el.erreur(''); }
    var enLigne = type === 'bascule';
    el = h`<div class="champ ${enLigne ? 'champ--ligne' : ''} ${o.classe || ''}">
      ${o.libelle ? h`<div class="champ__tete"><label class="champ__nom" for="${ident}">${o.libelle}</label>
        ${bi ? h`<span class="champ__langues" role="group" aria-label="Langue du champ">${['fr', 'en'].map(function (l) {
          return h`<button type="button" class="champ__langue" data-l="${l}" aria-label="${l === 'fr' ? 'Version française' : 'Version anglaise'}" onclick=${function () { changer(l); controle.focus(); }}>${l.toUpperCase()}</button>`;
        })}</span>` : null}${o.max ? h`<span class="champ__compte mono"></span>` : null}</div>` : null}
      ${enLigne && o.aide ? null : controle}
      ${o.aide ? h`<p class="champ__aide" id="${ident}a">${o.aide}</p>` : null}
      ${enLigne && o.aide ? controle : null}
      <p class="champ__erreur" id="${ident}e" role="alert" hidden></p></div>`;
    if (type === 'segments' || type === 'cases') { var nom = q('.champ__nom', el); if (nom) { nom.id = ident + 'n'; nom.removeAttribute('for'); controle.setAttribute('aria-labelledby', ident + 'n'); } }
    if (!o.libelle && o.nom) controle.setAttribute('aria-label', o.nom);
    compteur = q('.champ__compte', el);
    if (o.aide) controle.setAttribute('aria-describedby', ident + 'a');
    el.controle = controle;
    el.valeur = function (l) { return bi ? (l ? valeurs[l] : valeurs) : valeurs.x; };
    el.poser = function (v, l) { if (bi) { if (l) valeurs[l] = v; else valeurs = v || { fr: '', en: '' }; } else valeurs.x = v; poserControle(valeurs[cle()]); marquer(); };
    el.erreur = function (t) {
      var p = q('.champ__erreur', el); p.hidden = !t; p.textContent = t ? typo(t) : ''; el.classList.toggle('champ--erreur', !!t);
      if (t) controle.setAttribute('aria-invalid', 'true'); else controle.removeAttribute('aria-invalid');
    };
    el.changerLangue = changer;
    poserControle(valeurs[cle()]); if (bi) controle.setAttribute('lang', langue); marquer();
    if (bi) { el.classList.add('champ--bilingue'); el.addEventListener('tableau:langue', function (ev) { changer(ev.detail); }); }
    return el;
  }

  /* 5. Composants ------------------------------------------------------------------------------------------- */

  function entete(o) {
    return h`<header class="vue-tete">
      <div class="vue-tete__noms">
        ${o.retour ? h`<a class="vue-tete__retour" href="${o.retour}">${icone('fleche-gauche', 16)}${o.retourTexte || 'Retour'}</a>` : null}
        ${o.surtitre && !NAV.some(function (g) { return g.nom === o.surtitre; }) ? h`<p class="vue-tete__surtitre">${o.surtitre}</p>` : null}
        <h1 class="vue-tete__titre">${o.titre}</h1>
        ${o.texte ? h`<p class="vue-tete__texte">${o.texte}</p>` : null}
      </div>
      ${o.actions && o.actions.filter(Boolean).length ? h`<div class="vue-tete__actions">${o.actions}</div>` : null}</header>`;
  }
  function vide(o) {
    return h`<div class="vide"><span class="vide__signe" aria-hidden="true">${icone(o.icone || 'molecule', 22)}</span><p class="vide__titre">${o.titre}</p>${o.texte ? h`<p class="vide__texte">${o.texte}</p>` : null}${o.action || null}</div>`;
  }
  /* chaque chiffre glisse de l'ancienne valeur à la nouvelle ; le texte complet est posé d'emblée pour les lecteurs d'écran */
  function rouler(el, texte, avant) {
    el.textContent = texte;
    if (CALME || !avant || avant === texte || !/\d/.test(texte)) return;
    var f = h`<span class="roule" aria-hidden="true"></span>`, pistes = [], d = avant.replace(/\D/g, ''), n = texte.replace(/\D/g, ''), k = 0;
    texte.split('').forEach(function (c) {
      if (!/\d/.test(c)) { f.append(h`<span>${c}</span>`); return; }
      var de = +(d.charAt(d.length - n.length + k) || 0), vers = +c; k++;
      var s = h`<span>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (x) { return h`<i>${x}</i>`; })}</span>`; s.style.transform = 'translateY(-' + de + 'em)'; f.append(s); pistes.push([s, de, vers]);
    });
    el.replaceChildren(h`<span class="sr">${texte}</span>`, f);
    requestAnimationFrame(function () { Promise.all(pistes.map(function (x, i) { return x[0].animate([{ transform: 'translateY(-' + x[1] + 'em)' }, { transform: 'translateY(-' + x[2] + 'em)' }], { duration: 420 + i * 60, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }).finished; })).then(function () { if (el.contains(f)) el.textContent = texte; }, function () {}); });
  }
  var chiffresLus = {};
  function chiffre(o) {
    var ev = o.evolution, serie = h`<div class="cle__serie"></div>`;
    var signe = ev === undefined || ev === null || isNaN(ev) ? null : h`<span class="cle__evolution cle__evolution--${ev > 0 ? 'hausse' : ev < 0 ? 'baisse' : 'stable'}">${icone(ev > 0 ? 'fleche-haut' : ev < 0 ? 'fleche-bas' : 'moins', 12)}<span class="sr">${ev > 0 ? 'en hausse de' : ev < 0 ? 'en baisse de' : 'stable,'} </span>${nombre(Math.abs(ev))} %</span>`;
    var el = h`<${brut(o.lien ? 'a href="' + e(o.lien) + '"' : 'div')} class="cle">
      <span class="cle__tete"><span class="cle__nom">${o.libelle}</span>${o.icone ? icone(o.icone, 16) : null}</span>
      <span class="cle__valeur"><span class="cle__nombre">${typeof o.valeur === 'number' ? nombre(o.valeur) : o.valeur}</span>${o.unite ? h`<span class="cle__unite">${o.unite}</span>` : null}</span>
      ${o.serie ? serie : null}
      <span class="cle__pied">${signe}<span class="cle__note">${o.note || ''}</span></span>
    </${brut(o.lien ? 'a' : 'div')}>`;
    var ecrit = q('.cle__nombre', el), cleVue = (courante ? courante.nom : '') + '/' + o.libelle; rouler(ecrit, ecrit.textContent, chiffresLus[cleVue]); chiffresLus[cleVue] = typeof o.valeur === 'number' ? nombre(o.valeur) : String(o.valeur);
    if (o.serie) requestAnimationFrame(function () { if (T.graphe) T.graphe.etincelle(serie, o.serie, { titre: o.libelle }); });
    return el;
  }

  /* 6. Contenus, exemples, différences ---------------------------------------------------------------------- */

  var amorceLue = { pages: [], actualites: [], postes: [], reglages: {}, absente: true };
  T.amorce = fetch('../assets/data/contenu.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
    amorceLue = Object.assign({ pages: [], actualites: [], postes: [], reglages: {} }, j); return amorceLue;
  }).catch(function () { return amorceLue; });

  var contenus = {
    amorce: function () { return amorceLue; },
    pages: function () {
      return amorceLue.pages.concat((M.valeur('pages', 'travail') || []).map(function (p) {
        return { id: p.id, groupe: 'Applications', creee: true, statut: p.statut, chemin: 'application.html?p=' + p.slug, titre: { fr: (p.fr || {}).nom || 'Sans nom', en: (p.en || {}).nom || 'Untitled' }, sections: [], objet: p };
      }));
    },
    page: function (ident) { return contenus.pages().filter(function (p) { return p.id === ident; })[0] || null; },
    actualites: function () { return M.valeur('actualites', 'travail') || JSON.parse(JSON.stringify(amorceLue.actualites || [])); },
    postes: function () { return M.valeur('postes', 'travail') || JSON.parse(JSON.stringify(amorceLue.postes || [])); },
    champ: function (page, cle) {
      var p = amorceLue.pages.filter(function (x) { return x.id === page; })[0], r = null;
      if (p) (p.sections || []).forEach(function (s) { (s.champs || []).forEach(function (c) { if (c.cle === cle) r = { page: p, section: s, champ: c }; }); });
      return r;
    },
    texte: function (page, cle, langue, etage) {
      var l = langue || T.langue, v = M.valeur(['textes', page, cle, l], etage || 'travail');
      if (v !== undefined && v !== null) return v;
      var c = contenus.champ(page, cle); return c ? c.champ[l] || '' : '';
    }
  };

  /* exemples */
  function exemples() {
    var d = M.lire();
    return ['demandes', 'inscrits', 'campagnes', 'equipe', 'journal'].some(function (k) { return (d[k] || []).some(function (x) { return x.exemple; }); });
  }
  function avecExemples() { return M.pref('sansExemples') !== true; }
  function retirerExemples() {
    vider(); var avant = M.exporter(), d = JSON.parse(avant);
    ['demandes', 'inscrits', 'campagnes', 'equipe', 'journal'].forEach(function (k) { d[k] = (d[k] || []).filter(function (x) { return !x.exemple; }); });
    d.prefs.sansExemples = true; M.importer(JSON.stringify(d)); toutRedessiner();
    message('Les exemples sont retirés', { annuler: function () { M.importer(avant); toutRedessiner(); } });
  }
  function visites(o) {
    var jours = (o && o.jours) || 30, seuil = new Date(); seuil.setHours(0, 0, 0, 0); seuil.setDate(seuil.getDate() - jours + 1);
    var r = M.visites().filter(function (v) { return v.t >= seuil.getTime(); }), X = window.TableauExemples;
    if (avecExemples() && X && X.evenements) { try { r = r.concat(X.evenements(jours)); } catch (x) { /* exemples indisponibles */ } }
    return r.sort(function (a, b) { return a.t - b.t; });
  }

  /* différences entre deux contenus, en clair */
  var NOMS_CHAMPS = {
    titre: 'Titre', texte: 'Texte', nom: 'Nom', accroche: 'Accroche', chapo: 'Chapô', usages: 'Usages', description: 'Description', missions: 'Missions', statut: 'Statut', date: 'Date', type: 'Type', lien: 'Lien',
    equipe: 'Équipe', contrat: 'Contrat', lieu: 'Lieu', debut: 'Début', image: 'Image', familles: 'Familles', slug: 'Adresse', ordre: 'Ordre', publication: 'Date de publication', etiquette: 'Étiquette', lienTexte: 'Texte du lien', forte: 'Mise en avant'
  };
  var NOMS_REGLAGES = {
    theme: 'Thème par défaut', themeBouton: 'Bouton de thème', contact: 'Coordonnées', annonce: 'Bandeau d’annonce', masquees: 'Pages masquées', linkedin: 'LinkedIn', seo: 'Référencement général',
    email: 'Adresse e-mail', emploi: 'Adresse des candidatures', telephone: 'Téléphone', adresse: 'Adresse', active: 'Affichage', ville: 'Ville', pays: 'Pays', lienTexte: 'Texte du lien', texte: 'Texte', lien: 'Lien', ton: 'Couleur', titre: 'Titre', description: 'Description', indexer: 'Moteurs de recherche', fin: 'Date de fin'
  };
  var VALEURS = { publie: 'Publiée', brouillon: 'Brouillon', programme: 'Programmée', ouvert: 'Ouvert', pourvu: 'Pourvu', clair: 'Clair', sombre: 'Sombre', auto: 'Automatique' };
  function egal(a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); }
  function lisible(v) {
    if (v === null || v === undefined || v === '') return '';
    if (v === true) return 'Oui'; if (v === false) return 'Non';
    if (Array.isArray(v)) return v.map(function (x) { return typeof x === 'object' && x ? (x.titre || x.nom || '') : x; }).filter(Boolean).join(', ');
    if (typeof v === 'object') return v.titre || v.nom || (v.media ? 'Image de la médiathèque' : v.src ? String(v.src).split('/').pop() : '');
    return VALEURS[v] || texteDe(v);
  }
  /* parcourt deux objets et rend les feuilles qui changent */
  function feuilles(a, b, chemin, r) {
    if (egal(a, b)) return r;
    var oa = a && typeof a === 'object' && !Array.isArray(a), ob = b && typeof b === 'object' && !Array.isArray(b);
    if ((oa || ob) && (oa || a === undefined || a === null) && (ob || b === undefined || b === null)) {
      var k = {}; Object.keys(a || {}).concat(Object.keys(b || {})).forEach(function (x) { k[x] = 1; });
      Object.keys(k).forEach(function (x) { feuilles((a || {})[x], (b || {})[x], chemin.concat(x), r); });
      return r;
    }
    r.push({ chemin: chemin, avant: a, apres: b }); return r;
  }
  function differences(a, b) {
    a = a || {}; b = b || {};
    var r = [], L = { fr: 'français', en: 'anglais' };
    function nomPage(i) { var p = amorceLue.pages.filter(function (x) { return x.id === i; })[0]; if (p) return p.titre.fr || i; var c = (b.pages || []).concat(a.pages || []).filter(function (x) { return x.id === i; })[0]; return c && c.fr ? c.fr.nom : i; }
    function pousser(o) { r.push(o); }
    /* textes */
    feuilles(a.textes, b.textes, [], []).forEach(function (f) {
      var page = f.chemin[0], cle = f.chemin[1], l = f.chemin[2], c = contenus.champ(page, cle);
      if (cle === undefined) return;
      var origine = c && l ? c.champ[l] : '';
      pousser({ nature: 'texte', groupe: nomPage(page), titre: c ? (texteDe(c.section.titre && c.section.titre.fr) || 'Texte') : 'Texte', langue: l, detail: l ? L[l] : '', avant: lisible(f.avant === undefined ? origine : f.avant), apres: lisible(f.apres === undefined ? origine : f.apres), chemin: ['textes'].concat(f.chemin), lien: '#/pages/' + page + '/' + cle });
    });
    /* images : une entrée par image */
    var pi = {}; [a.images, b.images].forEach(function (x) { Object.keys(x || {}).forEach(function (p) { Object.keys(x[p] || {}).forEach(function (k) { pi[p + '\n' + k] = [p, k]; }); }); });
    Object.keys(pi).forEach(function (x) {
      var p = pi[x][0], k = pi[x][1], av = ((a.images || {})[p] || {})[k], ap = ((b.images || {})[p] || {})[k]; if (egal(av, ap)) return;
      var c = contenus.champ(p, k), o = c ? { src: c.champ.src } : null;
      pousser({ nature: 'image', groupe: nomPage(p), titre: 'Image', detail: c ? texteDe(c.section.titre && c.section.titre.fr) : '', avant: lisible(av || o), apres: lisible(ap || o), chemin: ['images', p, k], imageAvant: av || o, imageApres: ap || o, lien: '#/pages/' + p + '/' + k });
    });
    /* référencement */
    feuilles(a.seo, b.seo, [], []).forEach(function (f) {
      var p = f.chemin[0], l = f.chemin[1], c = f.chemin[2], o = amorceLue.pages.filter(function (x) { return x.id === p; })[0], or = o && o.seo && o.seo[l] ? o.seo[l][c] : '';
      pousser({ nature: 'seo', groupe: nomPage(p), titre: 'Référencement, ' + (NOMS_CHAMPS[c] || 'fiche').toLowerCase(), langue: l, detail: L[l] || '', avant: lisible(f.avant === undefined ? or : f.avant), apres: lisible(f.apres === undefined ? or : f.apres), chemin: ['seo'].concat(f.chemin), lien: '#/pages/' + p });
    });
    /* listes */
    function liste(cle, nom, vue, titreDe, origine) {
      var la = a[cle] || origine, lb = b[cle] || origine; if (egal(la, lb)) return;
      var ia = {}, ib = {}; la.forEach(function (x) { ia[x.id] = x; }); lb.forEach(function (x) { ib[x.id] = x; });
      var avant = r.length;
      lb.forEach(function (x) {
        if (!ia[x.id]) { pousser({ nature: 'ajout', groupe: nom, titre: titreDe(x), detail: 'Ajout', avant: '', apres: lisible(x.statut) || 'Ajouté', chemin: [cle], ident: x.id, lien: '#/' + vue + '/' + x.id }); return; }
        if (egal(ia[x.id], x)) return;
        feuilles(ia[x.id], x, [], []).forEach(function (f) {
          var l = f.chemin[0] === 'fr' || f.chemin[0] === 'en' ? f.chemin[0] : '', c = l ? f.chemin[1] : f.chemin[0];
          pousser({ nature: 'modif', groupe: nom, titre: titreDe(x), langue: l, detail: (NOMS_CHAMPS[c] || c || '') + (l ? ', ' + L[l] : ''), avant: lisible(f.avant), apres: lisible(f.apres), chemin: [cle], ident: x.id, champ: f.chemin, lien: '#/' + vue + '/' + x.id });
        });
      });
      la.forEach(function (x) { if (!ib[x.id]) pousser({ nature: 'retrait', groupe: nom, titre: titreDe(x), detail: 'Suppression', avant: titreDe(x), apres: '', chemin: [cle], ident: x.id, lien: '#/' + vue }); });
      if (r.length === avant) pousser({ nature: 'ordre', groupe: nom, titre: 'Ordre d’affichage', detail: '', avant: la.map(titreDe).join(', '), apres: lb.map(titreDe).join(', '), chemin: [cle], lien: '#/' + vue });
    }
    liste('pages', 'Pages Applications', 'pages', function (x) { return (x.fr && x.fr.nom) || (x.en && x.en.nom) || 'Sans nom'; }, []);
    liste('actualites', 'Actualités', 'actualites', function (x) { return texteDe((x.fr && x.fr.titre) || (x.en && x.en.titre)) || 'Sans titre'; }, amorceLue.actualites || []);
    liste('postes', 'Postes', 'postes', function (x) { return texteDe((x.fr && x.fr.titre) || (x.en && x.en.titre)) || 'Sans titre'; }, amorceLue.postes || []);
    /* réglages */
    var og = amorceLue.reglages || {};
    feuilles(a.reglages, b.reglages, [], []).forEach(function (f) {
      var d = f.chemin[f.chemin.length - 1], l = d === 'fr' || d === 'en' ? d : '', c = l ? f.chemin[f.chemin.length - 2] : d, tete = f.chemin[0];
      var or = f.chemin.reduce(function (o, k) { return o && typeof o === 'object' ? o[k] : undefined; }, og);
      if (c === 'masquees') { f = { chemin: f.chemin, avant: (f.avant || []).map(nomPage), apres: (f.apres || []).map(nomPage) }; }
      pousser({ nature: 'reglage', groupe: 'Réglages', titre: NOMS_REGLAGES[tete] || tete, langue: l, detail: (f.chemin.length > 1 && c !== tete ? NOMS_REGLAGES[c] || c : '') + (l ? (c !== tete ? ', ' : '') + L[l] : ''), avant: lisible(f.avant === undefined ? or : f.avant), apres: lisible(f.apres === undefined ? or : f.apres), chemin: ['reglages'].concat(f.chemin), lien: '#/reglages' });
    });
    return r;
  }
  /* remet une seule modification dans l'état en ligne */
  function defaire(d) {
    var en = M.contenu('enligne');
    if (d.ident || d.nature === 'ordre') {
      var cle = d.chemin[0], origine = cle === 'pages' ? [] : amorceLue[cle] || [], l = M.valeur(cle, 'travail') || origine, le = en[cle] || origine, n;
      var vieux = le.filter(function (x) { return x.id === d.ident; })[0];
      if (d.nature === 'ordre') n = le;
      else if (d.nature === 'ajout') n = l.filter(function (x) { return x.id !== d.ident; });
      else if (d.nature === 'retrait') { n = l.slice(); n.splice(Math.min(le.indexOf(vieux), n.length), 0, vieux); }
      else n = l.map(function (x) {
        if (x.id !== d.ident) return x;
        var y = JSON.parse(JSON.stringify(x)), o = y, v = vieux;
        d.champ.slice(0, -1).forEach(function (k) { o = o[k] = o[k] || {}; v = v ? v[k] : undefined; });
        var k = d.champ[d.champ.length - 1]; if (v && v[k] !== undefined) o[k] = v[k]; else delete o[k];
        return y;
      });
      M.definir(cle, egal(n, le) && en[cle] === undefined ? null : n); return;
    }
    var v = d.chemin.reduce(function (o, k) { return o && typeof o === 'object' ? o[k] : undefined; }, en);
    M.definir(d.chemin, v === undefined ? null : v);
    elaguer(d.chemin);
  }

  /* retire les objets devenus vides, pour qu'un contenu revenu à l'origine ne compte plus comme modifié */
  function elaguer(chemin) {
    var en = M.contenu('enligne'), c = chemin.slice(0, -1);
    while (c.length) {
      var o = M.valeur(c, 'travail'), oe = c.reduce(function (x, k) { return x && typeof x === 'object' ? x[k] : undefined; }, en);
      if (o && typeof o === 'object' && !Array.isArray(o) && !Object.keys(o).length && oe === undefined) M.definir(c, null); else return;
      c = c.slice(0, -1);
    }
  }
  /* écriture directe dans le magasin, pour les gestes qui touchent plusieurs parties à la fois */
  function remanier(f) { var d = M.lire(); f(d); M.importer(JSON.stringify(d)); etatBarre(); dessinerNav(); }

  /* mots ajoutés et retirés */
  function motsCompares(a, b) {
    var x = String(a || '').split(/(\s+)/).filter(Boolean).slice(0, 400), y = String(b || '').split(/(\s+)/).filter(Boolean).slice(0, 400), n = x.length, m = y.length, t = [], i, j;
    for (i = 0; i <= n; i++) { t[i] = new Uint16Array(m + 1); }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    var g = '', d = ''; i = j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && x[i] === y[j]) { g += e(x[i]); d += e(y[j]); i++; j++; }
      else if (j < m && (i >= n || t[i][j + 1] >= t[i + 1][j])) { d += '<ins>' + e(y[j]) + '</ins>'; j++; }
      else { g += '<del>' + e(x[i]) + '</del>'; i++; }
    }
    return { avant: brut(g.replace(/<\/del>(\s*)<del>/g, '$1')), apres: brut(d.replace(/<\/ins>(\s*)<ins>/g, '$1')) };
  }
  /* liste de différences groupées, partagée par la publication, l'accueil et les versions */
  function listeDifferences(l, o) {
    o = o || {}; var groupes = {}, ordre = [];
    l.forEach(function (d) { if (!groupes[d.groupe]) { groupes[d.groupe] = []; ordre.push(d.groupe); } groupes[d.groupe].push(d); });
    return h`<div class="diffs">${ordre.map(function (g) {
      return h`<section class="diffs__groupe"><h3 class="diffs__nom">${g}<span class="compte">${groupes[g].length}</span></h3><ul class="diffs__liste">${groupes[g].map(function (d) {
        var m = motsCompares(d.avant, d.apres), signe = { ajout: ['Ajout', 'vert'], retrait: ['Suppression', 'carmin'] }[d.nature];
        return h`<li class="diff"><div class="diff__tete"><span class="diff__titre">${d.titre}</span>${signe ? badge(signe[0], signe[1]) : d.detail ? h`<span class="diff__detail">${d.detail}</span>` : null}
          ${o.defaire ? h`<button type="button" class="bt bt--mini bt--nu" data-droit="${d.chemin[0] === 'reglages' ? 'reglages' : 'modifier'}" onclick=${function () { o.defaire(d); }}>${icone('annuler', 14)}Rétablir</button>` : null}</div>
          ${signe ? null : h`<div class="diff__corps"><p class="diff__avant"><span class="sr">Avant : </span>${d.avant ? m.avant : h`<em>Vide</em>`}</p><p class="diff__apres"><span class="sr">Après : </span>${d.apres ? m.apres : h`<em>Vide</em>`}</p></div>`}</li>`;
      })}</ul></section>`;
    })}</div>`;
  }
  function resumer(l) {
    if (!l.length) return 'Aucune modification';
    var g = {}; l.forEach(function (d) { g[d.groupe] = (g[d.groupe] || 0) + 1; });
    var k = Object.keys(g);
    return k.slice(0, 3).join(', ') + (k.length > 3 ? ' et ' + (k.length - 3) + ' autre' + (k.length > 4 ? 's' : '') : '');
  }

  /* 7. Navigation et vues ----------------------------------------------------------------------------------- */

  var vues = {}, courante = null, elVue = null, pret = false;
  var NAV = [
    { items: [{ id: 'accueil', nom: 'Vue d’ensemble', touche: 'A' }] },
    { nom: 'Contenu', items: [{ id: 'pages', nom: 'Pages', touche: 'P' }, { id: 'actualites', nom: 'Actualités', touche: 'N' }, { id: 'postes', nom: 'Postes', touche: 'O' }, { id: 'medias', nom: 'Médias', touche: 'M' }] },
    { nom: 'Relations', items: [{ id: 'demandes', nom: 'Demandes', touche: 'D' }, { id: 'newsletter', nom: 'Newsletter', touche: 'L' }] },
    { nom: 'Pilotage', items: [{ id: 'statistiques', nom: 'Statistiques', touche: 'S' }, { id: 'versions', nom: 'Versions', touche: 'V' }] },
    { nom: 'Réglages', items: [{ id: 'reglages', nom: 'Réglages du site', touche: 'R' }, { id: 'equipe', nom: 'Équipe', touche: 'E' }, { id: 'aide', nom: 'Aide', touche: 'H' }] }
  ];
  function itemsNav() { return NAV.reduce(function (r, g) { return r.concat(g.items); }, []); }
  function nomVue(v) { var i = itemsNav().filter(function (x) { return x.id === v; })[0]; return (vues[v] && vues[v].titre) || (i && i.nom) || 'Page introuvable'; }

  function route() {
    var t = decodeURI(location.hash.replace(/^#\/?/, '')), i = t.indexOf('?'), requete = {};
    if (i >= 0) { new URLSearchParams(t.slice(i + 1)).forEach(function (v, k) { requete[k] = v; }); t = t.slice(0, i); }
    var p = t.split('/').filter(Boolean).map(function (x) { try { return decodeURIComponent(x); } catch (x2) { return x; } });
    return { vue: p[0] || 'accueil', params: p.slice(1), requete: requete };
  }
  function aller(a, remplacer) {
    a = a.charAt(0) === '#' ? a : '#/' + a.replace(/^\//, '');
    if (location.hash === a) { afficher(true); return; }
    if (remplacer) { history.replaceState(null, '', a); afficher(); } else location.hash = a;
  }
  function vue(nom, def) { vues[nom] = def; if (pret && route().vue === nom && (!courante || courante.nom !== nom || courante.manquante)) afficher(true); }
  function sortir() {
    vider(); if (menuOuvert) menuOuvert.fermer();
    if (!courante) return;
    var def = courante.def; if (def && def.quitter) { try { def.quitter(); } catch (x) { setTimeout(function () { throw x; }); } }
    (T._quitter || []).splice(0).forEach(function (f) { try { f(); } catch (x) { setTimeout(function () { throw x; }); } });
    courante = null;
  }
  T._quitter = [];
  function afficher(forcer) {
    if (!pret) return;
    var r = route(), def = vues[r.vue], connue = itemsNav().some(function (i) { return i.id === r.vue; });
    if (!forcer && courante && courante.nom === r.vue && !courante.manquante && def && def.params) { courante.route = r; marquerNav(r.vue); def.params(r.params, r.requete); titrer(r.vue); return; }
    sortir();
    var pleine = !!(def && (def.pleine || def.large)) && peut(DROIT_VUE[r.vue]);
    var neuf = h`<div class="vue vue--${r.vue} ${pleine ? 'est-pleine' : ''}"></div>`;
    elVue.replaceChildren(neuf); elVue.classList.toggle('contenu--plein', pleine); elVue.scrollTop = 0;
    courante = { nom: r.vue, def: def, el: neuf, route: r, manquante: !def };
    marquerNav(r.vue); titrer(r.vue); fermerTiroir();
    if (!connue && !def) neuf.append(vide({ icone: 'boussole', titre: 'Cette adresse ne mène à aucune vue', texte: 'Elle a peut être changé de nom', action: h`<a class="bt bt--plein" href="#/accueil">Revenir à la vue d'ensemble</a>` }));
    else if (!peut(DROIT_VUE[r.vue])) neuf.append(vide({ icone: 'cadenas', titre: 'Accès réservé', texte: 'Le rôle ' + ROLES[role()].nom + ' n’ouvre pas cette partie du tableau de bord', action: h`<div class="rang">${role() !== 'administrateur' ? h`<button type="button" class="bt bt--plein" onclick=${function () { voirComme('administrateur'); }}>Quitter cet aperçu</button>` : null}<a class="bt" href="#/accueil">Vue d'ensemble</a></div>` }));
    else if (!def) neuf.append(vide({ icone: r.vue, titre: nomVue(r.vue), texte: 'Cette vue se charge' }));
    else {
      try { def.monter(neuf, r.params, r.requete); } catch (x) {
        neuf.replaceChildren(vide({ icone: 'alerte', titre: 'Cette vue n’a pas pu s’afficher', texte: 'Vos contenus sont intacts, rechargez la page pour reprendre', action: h`<button type="button" class="bt bt--plein" onclick=${function () { location.reload(); }}>${icone('recharger', 16)}Recharger</button>` }));
        setTimeout(function () { throw x; });
      }
    }
    setTimeout(placerAvis, 60);
    if (demarree) { elVue.focus({ preventScroll: true }); annoncer(nomVue(r.vue)); }
  }
  var demarree = false;
  function titrer(v) {
    D.title = nomVue(v) + ', tableau de bord Synboli';
    var f = q('#fil'); if (!f) return;
    var g = NAV.filter(function (x) { return x.items.some(function (i) { return i.id === v; }); })[0];
    f.replaceChildren(h`<span class="fil"><span class="fil__groupe">${g && g.nom && g.nom !== nomVue(v) ? g.nom : 'Synboli'}</span><span class="fil__barre" aria-hidden="true"></span><span class="fil__vue">${nomVue(v)}</span></span>`);
  }
  function annoncer(t) { var z = q('#annonce'); if (z) { z.textContent = ''; setTimeout(function () { z.textContent = t; }, 60); } }
  function rafraichir() { afficher(true); }
  function toutRedessiner() { dessinerNav(); etatBarre(); rafraichir(); }

  /* compteurs vivants de la barre latérale */
  function compteurs() {
    var d = M.lire();
    return {
      pages: contenus.pages().length, actualites: contenus.actualites().length, postes: contenus.postes().filter(function (p) { return p.statut !== 'pourvu'; }).length, medias: null,
      demandes: { n: d.demandes.filter(function (x) { return !x.lue && x.statut !== 'archivee'; }).length, vif: true, mot: 'non lues' },
      newsletter: d.inscrits.filter(function (x) { return x.statut !== 'desinscrit'; }).length, versions: d.versions.length || null
    };
  }
  function dessinerNav() {
    var nav = q('#nav'); if (!nav) return;
    var c = compteurs(), actif = courante ? courante.nom : route().vue;
    nav.replaceChildren.apply(nav, NAV.map(function (g, n) {
      var items = g.items.filter(function (i) { return peut(DROIT_VUE[i.id]); }); if (!items.length) return '';
      return h`<div class="nav__groupe">${g.nom ? h`<p class="nav__nom" id="nav${n}">${g.nom}</p>` : null}<ul ${g.nom ? 'aria-labelledby=nav' + n : ''}>${items.map(function (i) {
        var k = c[i.id], vif = k && typeof k === 'object', v = vif ? k.n : k;
        return h`<li><a class="nav__lien" href="#/${i.id}" data-vue="${i.id}" ${i.id === actif ? 'aria-current=page' : ''}>${icone(i.id)}<span class="nav__texte">${i.nom}</span>${v ? h`<span class="nav__compte ${vif ? 'nav__compte--vif' : ''}">${nombre(v)}${vif ? h`<span class="sr"> ${k.mot}</span>` : null}</span>` : null}</a></li>`;
      })}</ul></div>`;
    }).filter(Boolean));
    if (R.classList.contains('cote-replie')) bullesNav(true);
    dessinerRole();
  }
  function bullesNav(oui) { qq('.nav__lien').forEach(function (a) { if (oui) { a.setAttribute('data-bulle', q('.nav__texte', a).textContent); a.setAttribute('data-bulle-cote', 'droite'); } else a.removeAttribute('data-bulle'); }); }
  function marquerNav(v) { qq('.nav__lien').forEach(function (a) { if (a.getAttribute('data-vue') === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  function replier(oui) {
    R.classList.toggle('cote-replie', oui); try { localStorage.setItem('synboli.tableau.cote', oui ? 'replie' : 'ouvert'); } catch (x) { /* refusé */ }
    var b = q('#replier'); if (b) { b.setAttribute('aria-expanded', String(!oui)); b.setAttribute('aria-label', oui ? 'Déplier la barre latérale' : 'Replier la barre latérale'); b.setAttribute('data-bulle', oui ? 'Déplier' : 'Replier'); }
    bullesNav(oui);
  }
  function ouvrirTiroir() { R.classList.add('tiroir'); q('#cote').removeAttribute('inert'); q('#tiroir').setAttribute('aria-expanded', 'true'); var a = q('.nav__lien[aria-current]') || q('.nav__lien'); if (a) a.focus({ preventScroll: true }); }
  function fermerTiroir(rendre) { if (!R.classList.contains('tiroir')) return; R.classList.remove('tiroir'); largeurCote(); q('#tiroir').setAttribute('aria-expanded', 'false'); if (rendre) q('#tiroir').focus(); }
  function largeurCote() { var c = q('#cote'); if (!c) return; if (innerWidth < 960 && !R.classList.contains('tiroir')) c.setAttribute('inert', ''); else c.removeAttribute('inert'); }

  /* rôle affiché en bas de la barre latérale */
  function dessinerRole() {
    var z = q('#role'); if (!z) return; var r = role();
    z.replaceChildren(h`<button type="button" class="compte-role ${r !== 'administrateur' ? 'compte-role--apercu' : ''}" aria-label="Rôle affiché : ${ROLES[r].nom}" onclick=${function (ev) {
      menu(ev.currentTarget, [{ entete: 'Voir comme' }].concat(Object.keys(ROLES).map(function (k) { return { texte: ROLES[k].nom, note: ROLES[k].texte, coche: k === r, faire: function () { if (k !== role()) voirComme(k); } }; }), ['-', { texte: 'Écran de connexion', icone: 'deconnexion', faire: function () { location.href = 'connexion.html'; } }]));
    }}><span class="compte-role__signe" aria-hidden="true">${icone(r === 'administrateur' ? 'bouclier' : r === 'editeur' ? 'crayon' : 'oeil', 16)}</span><span class="compte-role__noms"><strong>${ROLES[r].nom}</strong><small>${r === 'administrateur' ? 'Accès complet' : 'Aperçu du rôle'}</small></span>${icone('chevron-haut', 16)}</button>`);
    R.classList.toggle('role-apercu', r !== 'administrateur'); appliquerDroits(D.body);
    var d = q('#vu-comme'), autre = r !== 'administrateur'; if (!d || d.dataset.role === r) return;
    d.dataset.role = r; d.hidden = !autre;
    d.replaceChildren(autre ? h`<p>${icone('oeil', 16)}<span><strong>Vu comme ${ROLES[r].nom}</strong><span class="vu-comme__long"> : l'interface se limite à ses droits</span></span></p><button type="button" class="bt bt--mini" onclick=${function () { voirComme('administrateur'); }}>Quitter cet aperçu</button>` : '');
  }

  /* 8. Barre haute, publication ----------------------------------------------------------------------------- */

  var minEnregistre = null;
  function etatEnregistrement(e2) {
    var z = q('#enregistre'); if (!z) return; clearTimeout(minEnregistre);
    if (e2 === 'cours') { z.dataset.etat = 'cours'; z.lastElementChild.textContent = 'Enregistrement'; return; }
    minEnregistre = setTimeout(function () { z.dataset.etat = 'ok'; z.lastElementChild.textContent = 'Enregistré à ' + date(new Date().toISOString(), 'heure'); z.dataset.bulle = z.lastElementChild.textContent + ' dans ce navigateur'; }, 260);
  }
  var nbDiff = 0;
  function etatBarre() {
    var modif = M.modifie(), l = modif ? differences(M.contenu('enligne'), M.contenu('travail')) : [];
    nbDiff = l.length;
    var b = q('#publier'), k = q('#compte-modifs'), avant = +b.dataset.n || 0, mots = nbDiff ? nombre(nbDiff) + (nbDiff > 1 ? ' modifications non publiées' : ' modification non publiée') : 'Site à jour';
    b.dataset.n = nbDiff; k.hidden = !nbDiff; k.textContent = nbDiff > 99 ? '99+' : nbDiff; b.dataset.bulle = mots;
    b.classList.toggle('bt--cuivre', nbDiff > 0); b.setAttribute('aria-label', nbDiff ? 'Mettre en ligne, ' + mots : 'Mettre en ligne');
    if (demarree && nbDiff > avant && !CALME) { k.classList.remove('vient'); void k.offsetWidth; k.classList.add('vient'); }
    D.dispatchEvent(new CustomEvent('tableau:modifs', { detail: nbDiff }));
  }

  function publier() {
    vider();
    if (!peut('publier')) { refus(); return; }
    var l = differences(M.contenu('enligne'), M.contenu('travail'));
    if (!l.length) {
      modale({ surtitre: 'Mise en ligne', titre: 'Le site est à jour', texte: 'Aucune modification n’attend d’être publiée', classe: 'fenetre--courte', actions: [{ texte: 'Voir le site', icone: 'externe', faire: voirSite }, { texte: 'Fermer', principal: true }] });
      return;
    }
    var corps = h`<div class="pile"></div>`;
    var nom = champ({ libelle: 'Nom de cette version', valeur: resumer(l), aide: 'Il vous aidera à la retrouver dans l’historique', droit: null, max: 80 });
    function dessiner() {
      l = differences(M.contenu('enligne'), M.contenu('travail'));
      if (!l.length) { f.fermer(); message('Toutes les modifications ont été rétablies', { ton: 'info' }); return; }
      var pages = {}; l.forEach(function (d) { pages[d.groupe] = 1; });
      if (scene && nScene !== Math.min(6, l.length)) { scene.detruire(); toile.remove(); scene = null; }
      if (!scene) { nScene = Math.min(6, l.length); toile = h`<div class="publication__scene" aria-hidden="true"></div>`; scene = window.Matiere.assemblage(toile, nScene); }
      resume.replaceChildren(h`<p class="publication__resume"><strong class="chiffre-l">${nombre(l.length)}</strong><span>${l.length > 1 ? 'modifications' : 'modification'} dans ${nombre(Object.keys(pages).length)} ${Object.keys(pages).length > 1 ? 'parties' : 'partie'} du site</span></p>`); resume.append(toile);
      zoneListe.replaceChildren(listeDifferences(l, { defaire: function (d) { defaire(d); dessiner(); } }));
    }
    var zoneListe = h`<div class="publication__liste"></div>`, resume = h`<div class="publication__tete"></div>`, scene = null, toile = null, nScene = 0, partie = false;
    corps.append(resume, zoneListe, nom);
    var f = modale({
      surtitre: 'Mise en ligne', titre: 'Vérifier puis publier', contenu: corps, large: true, classe: 'publication',
      actions: [{ texte: 'Aperçu du site', icone: 'oeil', ferme: false, faire: function () { voirSite(true); } }, { texte: 'Mettre en ligne', icone: 'publier', cuivre: true, principal: true, faire: function () { var titre = nom.valeur().trim() || resumer(l), place = toile && toile.getBoundingClientRect(); partie = true; f.fermer(); mettreEnLigne(titre, scene && { scene: scene, toile: toile, place: place }); } }],
      surFermer: function () { if (!partie && scene) setTimeout(function () { scene.detruire(); }, 220); }
    });
    dessiner();
    var b = q('[data-principal]', f.el); if (b) b.focus();
  }
  /* les billes en attente quittent la fenêtre, rejoignent la chaîne dans l'avis et passent au vert ; rien n'attend la fin du mouvement */
  function mettreEnLigne(titre, matiere) {
    var avant = M.contenu('enligne');
    if (!M.publier(titre)) { if (matiere) matiere.scene.detruire(); message('Le navigateur refuse d’enregistrer, son espace est peut être plein', { ton: 'alerte' }); return; }
    q('#publier').classList.add('bt--parti'); setTimeout(function () { q('#publier').classList.remove('bt--parti'); }, 900);
    message('Le site est en ligne avec vos modifications', {
      scene: matiere ? matiere.toile : null, surFermer: function () { if (matiere) matiere.scene.detruire(); },
      action: { texte: 'Voir le site', faire: voirSite },
      annuler: function () {
        var d = M.lire(); d.enligne = avant; d.versions.shift();
        d.journal.unshift({ id: M.id('j'), date: new Date().toISOString(), texte: 'Mise en ligne annulée : ' + titre });
        M.importer(JSON.stringify(d)); etatBarre(); dessinerNav(); rafraichir();
        message('Mise en ligne annulée, vos modifications restent à publier', { ton: 'info' });
      }
    });
    if (!matiere) return;
    var t = matiere.toile, p = matiere.place, n = t.getBoundingClientRect();
    if (!CALME && p && p.width && n.width) t.animate([{ transform: 'translate(' + (p.left - n.left) + 'px,' + (p.top - n.top) + 'px) scale(' + p.width / n.width + ')' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    matiere.scene.partir();
  }
  function adressePage(apercu) {
    var r = route(), p = r.vue === 'pages' && r.params[0] ? contenus.page(r.params[0]) : null, c = p ? p.chemin || p.id + '.html' : { actualites: 'news.html', postes: 'careers.html', demandes: 'contact.html', newsletter: 'news.html' }[r.vue] || 'index.html';
    c = c.replace(/^fr\//, '');
    if (p && p.creee && p.statut !== 'publie') apercu = true;
    return '../' + (T.langue === 'fr' ? 'fr/' : '') + c + (apercu ? (c.indexOf('?') > 0 ? '&' : '?') + 'apercu=1' : '');
  }
  function voirSite(apercu) { vider(); window.open(adressePage(apercu === true), '_blank'); }

  function basculerTheme() { A.basculer(); }
  D.addEventListener('tableau:theme', function (ev) { T.theme = ev.detail; });
  function changerLangue(l) {
    if (l !== 'fr' && l !== 'en' || l === T.langue) return;
    vider(); T.langue = l; try { localStorage.setItem('synboli.tableau.langue', l); } catch (x) { /* refusé */ }
    marquerLangue();
    qq('.champ--bilingue').forEach(function (c) { c.dispatchEvent(new CustomEvent('tableau:langue', { detail: l })); });
    if (courante && courante.def && courante.def.langue) courante.def.langue(l); else if (courante && !courante.manquante) rafraichir();
    D.dispatchEvent(new CustomEvent('tableau:langue', { detail: l }));
    annoncer(l === 'fr' ? 'Contenu en français' : 'Contenu en anglais');
  }
  function marquerLangue() { qq('#langue button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.l === T.langue)); }); }

  function toutRemettre() {
    return confirmer({ surtitre: 'Démonstration', titre: 'Tout remettre à zéro ?', texte: 'Vos modifications, médias, versions et réglages gardés dans ce navigateur seront effacés, puis les exemples reviendront', action: 'Tout effacer', danger: true }).then(function (ok) {
      if (!ok) return false;
      if (!peut('reglages')) { refus(); return false; }
      vider();
      return M.remettre().then(amorcerExemples).then(function () { toutRedessiner(); message('Le tableau de bord est revenu à son état de départ'); return true; });
    });
  }

  /* 9. Palette de commandes et raccourcis ------------------------------------------------------------------- */

  var actions = [
    { id: 'publier', titre: 'Mettre en ligne', icone: 'publier', mots: 'publier envoyer déployer', droit: 'publier', faire: publier },
    { id: 'site', titre: 'Voir le site', icone: 'externe', mots: 'ouvrir page', faire: function () { voirSite(); } },
    { id: 'apercu', titre: 'Voir l’aperçu avec les modifications', icone: 'oeil', mots: 'brouillon prévisualiser', faire: function () { voirSite(true); } },
    { id: 'actu', titre: 'Écrire une actualité', icone: 'plus', mots: 'nouvelle news ajouter article', droit: 'modifier', faire: function () { aller('#/actualites/nouvelle'); } },
    { id: 'poste', titre: 'Ajouter un poste', icone: 'plus', mots: 'emploi recrutement offre nouveau', droit: 'modifier', faire: function () { aller('#/postes/nouveau'); } },
    { id: 'appli', titre: 'Créer une page Application', icone: 'plus', mots: 'nouvelle secteur modèle ajouter', droit: 'modifier', faire: function () { aller('#/pages/nouvelle'); } },
    { id: 'lettre', titre: 'Préparer une newsletter', icone: 'newsletter', mots: 'campagne lettre envoi', droit: 'newsletter', faire: function () { aller('#/newsletter/nouvelle'); } },
    { id: 'theme', titre: 'Changer le thème du tableau de bord', icone: 'lune', mots: 'sombre clair nuit jour', touche: 'T', faire: function () { basculerTheme(); } },
    { id: 'langue', titre: 'Changer la langue du contenu', icone: 'langue', mots: 'français anglais', faire: function () { changerLangue(T.langue === 'fr' ? 'en' : 'fr'); } },
    { id: 'sauver', titre: 'Télécharger une sauvegarde', icone: 'sauvegarde', mots: 'exporter fichier', droit: 'exporter', faire: function () { sauvegarder(); } },
    { id: 'maquette', titre: 'À propos de cette maquette', icone: 'info', mots: 'proposition démonstration', faire: function () { A.maquette(); } },
    { id: 'raccourcis', titre: 'Raccourcis clavier', icone: 'clavier', mots: 'touches aide', touche: '?', faire: function () { raccourcis(); } },
    { id: 'exemples', titre: 'Retirer les données d’exemple', icone: 'corbeille', mots: 'démonstration vider', droit: 'reglages', si: exemples, faire: function () { retirerExemples(); } },
    { id: 'zero', titre: 'Tout remettre à zéro', icone: 'recharger', mots: 'démonstration effacer réinitialiser', droit: 'reglages', faire: function () { toutRemettre(); } }
  ];
  /* sauvegarde complète : le magasin et les fichiers de la médiathèque, dans un seul fichier */
  function fichiers(mode, faire) {
    return new Promise(function (ok, non) {
      var r = indexedDB.open('synboli', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('medias'); }; r.onerror = function () { non(r.error); };
      r.onsuccess = function () { var b = r.result, t = b.transaction('medias', mode), x = faire(t.objectStore('medias')); t.oncomplete = function () { b.close(); ok(x && x.result); }; t.onerror = function () { b.close(); non(t.error); }; };
    });
  }
  function enTexte(blob) { return new Promise(function (ok) { var l = new FileReader(); l.onload = function () { ok(l.result); }; l.onerror = function () { ok(null); }; l.readAsDataURL(blob); }); }
  function sauvegarder() {
    vider(); if (!peut('exporter')) { refus(); return Promise.resolve(); }
    var d = M.lire(), images = {};
    return Promise.all(d.medias.map(function (m) { return fichiers('readonly', function (s2) { return s2.get(m.id); }).then(function (b) { return b ? enTexte(b) : null; }).then(function (t) { if (t) images[m.id] = t; }).catch(function () { /* fichier absent */ }); })).then(function () {
      d.fichiers = images; d.sauvegarde = new Date().toISOString();
      telecharger('synboli_' + d.sauvegarde.slice(0, 10) + '.json', JSON.stringify(d, null, 1), 'application/json'); message('Sauvegarde téléchargée');
    });
  }
  /* reprend une sauvegarde ; rend une fonction qui revient à l'état d'avant */
  function reprendre(d) {
    vider(); var avant = M.exporter(), images = d.fichiers || {}; d = JSON.parse(JSON.stringify(d)); delete d.fichiers; delete d.sauvegarde;
    var l = Object.keys(images);
    return Promise.all(l.map(function (k) { return fetch(images[k]).then(function (r) { return r.blob(); }).then(function (b) { return fichiers('readwrite', function (s2) { return s2.put(b, k); }); }); })).then(function () {
      M.importer(JSON.stringify(d)); toutRedessiner();
      return function () { M.importer(avant); toutRedessiner(); };
    });
  }

  function note(texte, requete) {
    /* mots de la requête tous présents ; un début de mot vaut plus qu'un milieu */
    var t = sansAccent(texte), s = 0, ok = requete.every(function (m) {
      var i = t.indexOf(m); if (i < 0) return false;
      s += i === 0 ? 6 : /[^a-z0-9]/.test(t.charAt(i - 1)) ? 4 : 1; return true;
    });
    return ok ? s + Math.max(0, 3 - t.length / 40) : 0;
  }
  function surligner(texte, requete) {
    var t = String(texte), base = sansAccent(t); if (base.length !== t.length || !requete.length) return h('<span>' + e(t) + '</span>');
    var marque = new Array(t.length); requete.forEach(function (m) { var i = base.indexOf(m); while (i >= 0) { for (var k = 0; k < m.length; k++) marque[i + k] = 1; i = base.indexOf(m, i + m.length); } });
    var r = '', dans = false;
    for (var i = 0; i < t.length; i++) { if (marque[i] && !dans) { r += '<mark>'; dans = true; } if (!marque[i] && dans) { r += '</mark>'; dans = false; } r += e(t.charAt(i)); }
    return h('<span>' + r + (dans ? '</mark>' : '') + '</span>');
  }
  function extrait(t, requete, n) {
    n = n || 90; if (t.length <= n) return t; var b = sansAccent(t), i = requete.length ? Math.max(0, b.indexOf(requete[0])) : 0, d = Math.max(0, i - 24);
    if (d) { var s = t.indexOf(' ', d); if (s > 0 && s < i) d = s + 1; }
    var x = t.slice(d, d + n); return d + n < t.length ? x.replace(/\s+\S*$/, '') : x;
  }
  var recents = [];
  try { recents = JSON.parse(localStorage.getItem('synboli.tableau.recents') || '[]'); } catch (x) { recents = []; }
  function retenir(i) { if (!i.lien) return; recents = [{ titre: i.titre, detail: i.detail || '', icone: i.icone, lien: i.lien }].concat(recents.filter(function (x) { return x.lien !== i.lien; })).slice(0, 5); try { localStorage.setItem('synboli.tableau.recents', JSON.stringify(recents)); } catch (x) { /* refusé */ } }

  function chercher(texte) {
    var rq = sansAccent(texte).split(/\s+/).filter(Boolean), g = [];
    function groupe(nom, l, max) { l = l.filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, max); if (l.length) g.push({ nom: nom, items: l, s: l[0].s }); }
    var acts = actions.filter(function (a) { return peut(a.droit) && (!a.si || a.si()); }).map(function (a) { return { titre: a.titre, icone: a.icone, faire: a.faire, touche: a.touche, s: rq.length ? note(a.titre + ' ' + (a.mots || ''), rq) : 1 }; });
    var navs = itemsNav().filter(function (i) { return peut(DROIT_VUE[i.id]); }).map(function (i) { return { titre: i.nom, icone: i.id, lien: '#/' + i.id, touche: 'G ' + i.touche, s: rq.length ? note(i.nom, rq) * 1.2 : 1 }; });
    if (!rq.length) {
      if (recents.length) g.push({ nom: 'Récents', items: recents.map(function (x) { return Object.assign({ s: 1 }, x); }) });
      groupe('Actions', acts, 6); groupe('Aller à', navs, 20); return { groupes: g, requete: rq };
    }
    groupe('Aller à', navs, 5); groupe('Actions', acts, 5);
    groupe('Pages', contenus.pages().map(function (p) { return { titre: p.titre.fr || p.id, detail: p.creee ? 'Page créée' : p.titre.en, icone: 'pages', lien: '#/pages/' + p.id, s: note((p.titre.fr || '') + ' ' + (p.titre.en || '') + ' ' + p.id, rq) }; }), 6);
    if (texte.trim().length > 1) {
      var textes = [];
      amorceLue.pages.forEach(function (p) {
        (p.sections || []).forEach(function (s) {
          (s.champs || []).forEach(function (c) {
            if (c.type === 'image' || c.type === 'img') return;
            [T.langue, T.langue === 'fr' ? 'en' : 'fr'].some(function (l) {
              var t = texteDe(contenus.texte(p.id, c.cle, l)), n = note(t, rq);
              if (n) textes.push({ titre: extrait(t, rq), detail: (p.titre.fr || p.id) + (l !== T.langue ? ', ' + (l === 'fr' ? 'français' : 'anglais') : ''), icone: c.type === 'titre' ? 'titre' : 'texte', lien: '#/pages/' + p.id + '/' + c.cle, s: n * .8 });
              return n > 0;
            });
          });
        });
      });
      /* un même texte n'apparaît qu'une fois par page */
      var vus = {}; textes = textes.sort(function (x, y) { return y.s - x.s; }).filter(function (x) { var k = x.titre + '|' + x.detail; if (vus[k]) return false; vus[k] = 1; return true; });
      groupe('Textes du site', textes, 7);
    }
    if (peut('demandes')) groupe('Demandes', M.liste('demandes').map(function (x) { return { titre: [x.nom, x.societe].filter(Boolean).join(', '), detail: x.sujet, icone: 'demandes', lien: '#/demandes/' + x.id, s: note([x.nom, x.societe, x.sujet, x.email, x.message].join(' '), rq) }; }), 5);
    groupe('Actualités', contenus.actualites().map(function (x) { var t = texteDe((x.fr || {}).titre || (x.en || {}).titre); return { titre: t, detail: date(x.date), icone: 'actualites', lien: '#/actualites/' + x.id, s: note(t + ' ' + texteDe((x.fr || {}).texte), rq) }; }), 5);
    groupe('Postes', contenus.postes().map(function (x) { var t = texteDe((x.fr || {}).titre || (x.en || {}).titre); return { titre: t, detail: lisible(x.statut), icone: 'postes', lien: '#/postes/' + x.id, s: note(t, rq) }; }), 5);
    if (peut('newsletter')) groupe('Newsletter', M.liste('campagnes').map(function (x) { return { titre: x.nom || (x.objet || {}).fr || 'Lettre', detail: lisible(x.statut), icone: 'newsletter', lien: '#/newsletter/' + x.id, s: note((x.nom || '') + ' ' + JSON.stringify(x.objet || ''), rq) }; }), 4);
    groupe('Versions', M.liste('versions').map(function (x) { return { titre: x.titre, detail: date(x.date, 'complet'), icone: 'versions', lien: '#/versions/' + x.id, s: note(x.titre, rq) * .7 }; }), 4);
    g.sort(function (a, b) { return b.s - a.s; });
    return { groupes: g, requete: rq };
  }

  var paletteOuverte = null;
  function palette(depart) {
    if (paletteOuverte) { paletteOuverte.fermer(); return; }
    var saisie = h`<input class="palette__saisie" type="text" role="combobox" aria-expanded="true" aria-controls="palette-liste" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Rechercher une page, un texte, une demande, une action" aria-label="Rechercher dans le tableau de bord" autofocus>`;
    var liste = h`<div class="palette__liste" id="palette-liste" role="listbox" aria-label="Résultats"></div>`;
    var boite = h`<div class="palette__boite"><div class="palette__tete">${icone('recherche', 20)}${saisie}<button type="button" class="touche palette__echap" aria-label="Fermer la recherche" onclick=${function () { f.fermer(); }}>Échap</button></div>${liste}
      <footer class="palette__pied"><span><kbd class="touche">↑</kbd><kbd class="touche">↓</kbd> choisir</span><span><kbd class="touche">Entrée</kbd> ouvrir</span><span class="palette__compte" aria-live="polite"></span></footer></div>`;
    var plats = [], actif = 0;
    function marquer(i, defiler) {
      actif = Math.max(0, Math.min(i, plats.length - 1));
      qq('[role=option]', liste).forEach(function (o, k) { o.setAttribute('aria-selected', String(k === actif)); if (k === actif) { saisie.setAttribute('aria-activedescendant', o.id); if (defiler) o.scrollIntoView({ block: 'nearest' }); } });
    }
    function choisir(i) { var x = plats[i]; if (!x) return; retenir(x); f.fermer(); setTimeout(function () { if (x.faire) x.faire(); else aller(x.lien); }, 0); }
    function dessiner() {
      var r = chercher(saisie.value); plats = [];
      liste.replaceChildren.apply(liste, r.groupes.map(function (g) {
        return h`<div class="palette__groupe" role="group" aria-label="${g.nom}"><p class="palette__nom" aria-hidden="true">${g.nom}</p>${g.items.map(function (x) {
          var i = plats.push(x) - 1;
          return h`<div class="palette__item" role="option" id="po${i}" aria-selected="false" onpointermove=${function () { if (actif !== i) marquer(i); }} onclick=${function () { choisir(i); }}>${icone(x.icone, 18)}<span class="palette__titre">${surligner(x.titre, r.requete)}</span>${x.detail ? h`<span class="palette__detail">${x.detail}</span>` : null}${x.touche ? h`<kbd class="touche">${x.touche}</kbd>` : null}${icone('entree', 16)}</div>`;
        })}</div>`;
      }));
      if (!plats.length) liste.append(vide({ icone: 'recherche', titre: 'Rien ne correspond à « ' + saisie.value.trim() + ' »', texte: 'Essayez un mot d’un titre, un nom de société ou une action' }));
      q('.palette__compte', boite).textContent = saisie.value.trim() ? nombre(plats.length) + (plats.length > 1 ? ' résultats' : ' résultat') : '';
      liste.scrollTop = 0; marquer(0);
    }
    saisie.addEventListener('input', dessiner);
    saisie.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); marquer(actif + 1 >= plats.length ? 0 : actif + 1, true); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); marquer(actif ? actif - 1 : plats.length - 1, true); }
      else if (ev.key === 'Enter') { ev.preventDefault(); choisir(actif); }
    });
    var f = paletteOuverte = dialogue('palette', boite, { surFermer: function () { paletteOuverte = null; } });
    f.el.setAttribute('aria-label', 'Recherche et commandes');
    if (typeof depart === 'string') saisie.value = depart;
    dessiner(); saisie.focus();
  }

  function raccourcis() {
    var l = [['Rechercher ou lancer une commande', ['Ctrl', 'K']], ['Rechercher', ['/']], ['Mettre en ligne', ['Ctrl', 'Entrée']], ['Changer de thème', ['T']], ['Replier la barre latérale', ['B']], ['Fermer une fenêtre', ['Échap']], ['Cette aide', ['?']]];
    modale({
      surtitre: 'Aide', titre: 'Raccourcis clavier', large: true,
      contenu: h`<div class="raccourcis"><div><h3>Partout</h3><dl>${l.map(function (x) { return h`<div><dt>${x[0]}</dt><dd>${x[1].map(function (k) { return h`<kbd class="touche">${k}</kbd>`; })}</dd></div>`; })}</dl></div>
        <div><h3>Aller à, touche G puis</h3><dl>${itemsNav().filter(function (i) { return peut(DROIT_VUE[i.id]); }).map(function (i) { return h`<div><dt>${i.nom}</dt><dd><kbd class="touche">G</kbd><kbd class="touche">${i.touche}</kbd></dd></div>`; })}</dl></div></div>`
    });
  }
  var attendG = 0;
  D.addEventListener('keydown', function (ev) {
    var mod = ev.ctrlKey || ev.metaKey;
    if (mod && !ev.altKey && ev.key.toLowerCase() === 'k') { ev.preventDefault(); if (!dialogueOuvert() || paletteOuverte) palette(); return; }
    if (mod && ev.key.toLowerCase() === 's') { ev.preventDefault(); vider(); message('Vos modifications sont déjà enregistrées', { ton: 'ok', duree: 2600 }); return; }
    if (ev.key === 'Escape' && R.classList.contains('tiroir')) { fermerTiroir(true); return; }
    if (dialogueOuvert() || menuOuvert) return;
    if (mod && ev.key === 'Enter') { ev.preventDefault(); publier(); return; }
    var a = D.activeElement; if (mod || ev.altKey || (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT|IFRAME)$/.test(a.nodeName)))) return;
    if (attendG && Date.now() - attendG < 1400) {
      attendG = 0; var i = itemsNav().filter(function (x) { return x.touche.toLowerCase() === ev.key.toLowerCase(); })[0];
      if (i && peut(DROIT_VUE[i.id])) { ev.preventDefault(); aller('#/' + i.id); } return;
    }
    if (ev.key === 'g' || ev.key === 'G') attendG = Date.now();
    else if (ev.key === '/') { ev.preventDefault(); palette(); }
    else if (ev.key === '?') { ev.preventDefault(); raccourcis(); }
    else if (ev.key === 't' || ev.key === 'T') basculerTheme();
    else if ((ev.key === 'b' || ev.key === 'B') && innerWidth >= 960) replier(!R.classList.contains('cote-replie'));
  });

  /* 10. Démarrage ------------------------------------------------------------------------------------------- */

  function dater(o) {
    if (Array.isArray(o)) return o.map(dater);
    if (!o || typeof o !== 'object') return o;
    var r = {}; Object.keys(o).forEach(function (k) { if (k === 'ilya') r.date = new Date(Date.now() - o.ilya * 60000).toISOString(); else r[k] = dater(o[k]); });
    return r;
  }
  function amorcerExemples() {
    if (M.lire().amorce) return Promise.resolve(false);
    var X = window.TableauExemples;
    return (X && X.charger ? X.charger() : fetch('donnees/exemples.json').then(function (r) { return r.json(); }).then(function (j) {
      var r = {}; Object.keys(j).forEach(function (k) { if (Array.isArray(j[k])) r[k] = j[k].map(function (x) { var y = dater(x); y.exemple = true; return y; }); }); return r;
    })).then(function (j) { delete j.visites; return M.amorcer(j); }).catch(function () { return false; });
  }

  var minMaj = null;
  function brancher() {
    q('#recherche').addEventListener('click', function () { palette(); });
    q('#recherche-mobile').addEventListener('click', function () { palette(); });
    q('#publier').addEventListener('click', publier);
    q('#site').addEventListener('click', function (ev) {
      menu(ev.currentTarget, [
        { texte: 'Site en ligne', note: 'Ce que voient vos visiteurs', icone: 'globe', faire: function () { voirSite(); } },
        { texte: 'Aperçu', note: 'Avec les modifications non publiées', icone: 'oeil', faire: function () { voirSite(true); } }
      ]);
    });
    qq('#langue button').forEach(function (b) { b.addEventListener('click', function () { changerLangue(b.dataset.l); }); });
    q('#replier').addEventListener('click', function () { replier(!R.classList.contains('cote-replie')); });
    q('#tiroir').addEventListener('click', function () { if (R.classList.contains('tiroir')) fermerTiroir(true); else ouvrirTiroir(); });
    q('#voile').addEventListener('click', function () { fermerTiroir(true); });
    q('#zero').addEventListener('click', toutRemettre);
    q('#plus').addEventListener('click', function (ev) {
      menu(ev.currentTarget, [
        { texte: 'Site en ligne', icone: 'globe', faire: function () { voirSite(); } }, { texte: 'Aperçu des modifications', icone: 'oeil', faire: function () { voirSite(true); } }, '-',
        { entete: 'Langue du contenu' }, { texte: 'Français', coche: T.langue === 'fr', faire: function () { changerLangue('fr'); } }, { texte: 'Anglais', coche: T.langue === 'en', faire: function () { changerLangue('en'); } }, '-',
        { texte: 'À propos de cette maquette', icone: 'info', faire: A.maquette }
      ]);
    });
    addEventListener('resize', largeurCote); largeurCote();
    addEventListener('hashchange', function () { qq('dialog[open]').forEach(function (d) { if (!d.classList.contains('palette')) d.dispatchEvent(new Event('cancel')); }); afficher(); });
    M.ecouter(function (m) {
      if (m.sujet === 'travail') etatEnregistrement('ok');
      clearTimeout(minMaj); minMaj = setTimeout(function () { etatBarre(); dessinerNav(); }, 60);
    });
  }

  function demarrer() {
    elVue = q('#contenu');
    try { T.langue = localStorage.getItem('synboli.tableau.langue') === 'en' ? 'en' : 'fr'; } catch (x) { T.langue = 'fr'; }
    try { if (localStorage.getItem('synboli.tableau.cote') === 'replie') replier(true); } catch (x) { /* refusé */ }
    brancher(); marquerLangue(); dessinerNav();
    Promise.all([T.amorce, amorcerExemples()]).then(function () {
      pret = true; dessinerNav(); etatBarre(); afficher(true); demarree = true; R.classList.add('pret');
      D.dispatchEvent(new Event('tableau:pret')); A.premiere();
    });
  }

  Object.assign(T, {
    vue: vue, aller: aller, route: route, rafraichir: rafraichir, h: h, brut: brut, e: e, typo: typo, texteDe: texteDe, sansAccent: sansAccent, q: q, qq: qq, icone: icone,
    message: message, confirmer: confirmer, panneau: panneau, modale: modale, menu: menu, date: date, nombre: nombre, octets: octets, duree: duree, telecharger: telecharger, csv: csv, copier: copier, badge: badge,
    langue: 'fr', theme: A.valeur(), changerLangue: changerLangue, basculerTheme: basculerTheme, contenus: contenus, ecrire: ecrire, vider: vider,
    ecouter: function (f) { var s = M.ecouter(f); T._quitter.push(s); return s; }, surQuitter: function (f) { T._quitter.push(f); },
    peut: peut, role: role, voirComme: voirComme, roles: ROLES, droits: DROITS, droitsDe: droitsDe, champ: champ, entete: entete, vide: vide, chiffre: chiffre, rouler: rouler,
    visites: visites, exemples: exemples, avecExemples: avecExemples, retirerExemples: retirerExemples, differences: differences, listeDifferences: listeDifferences, motsCompares: motsCompares, defaire: defaire, resumer: resumer,
    publier: publier, voirSite: voirSite, sauvegarder: sauvegarder, reprendre: reprendre, remanier: remanier, origine: origine, poserValeur: poserValeur, toutRemettre: toutRemettre, palette: palette, raccourcis: raccourcis, action: function (a) { actions.push(a); }, annoncer: annoncer, calme: CALME, nav: NAV
  });

  /* DOMContentLoaded attend tous les scripts différés : aucune vue ne manque au départ, même sur un réseau lent */
  if (D.readyState !== 'complete') D.addEventListener('DOMContentLoaded', demarrer, { once: true }); else demarrer();
})();
