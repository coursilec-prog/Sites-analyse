/* Synboli, tableau de bord : équipe, rôles et droits
   Les droits d'Éditeur et de Lecteur sont modifiables (prefs.droits) et s'appliquent aussitôt à tout le tableau de bord. */
(function () {
  'use strict';
  var T = window.Tableau, M = window.Magasin, h = T.h;
  var R = T.roles, ORDRE = ['administrateur', 'editeur', 'lecteur'], SIGNE = { administrateur: 'bouclier', editeur: 'crayon', lecteur: 'oeil' };
  var zone = null;

  function membres() { return M.liste('equipe').sort(function (a, b) { return ORDRE.indexOf(a.role) - ORDRE.indexOf(b.role) || String(a.nom).localeCompare(b.nom, 'fr'); }); }
  function admins() { return M.liste('equipe').filter(function (m) { return m.role === 'administrateur' && m.statut !== 'invite'; }); }
  function dernier(m) { return m.role === 'administrateur' && m.statut !== 'invite' && admins().length < 2; }
  function initiales(m) { var mots = String(m.nom || m.email || '').split(/[\s.@]+/).filter(Boolean); return ((mots[0] || '').charAt(0) + (mots.length > 1 ? mots[mots.length - 1].slice(/^\d+$/.test(mots[mots.length - 1]) ? -1 : 0).charAt(0) : '')).toUpperCase(); }
  function lettre(m) {
    return 'Bonjour,\n\nVous êtes invité à gérer le site de Synboli avec le rôle ' + R[m.role].nom + ' : ' + R[m.role].texte.charAt(0).toLowerCase() + R[m.role].texte.slice(1) + '.\n\nOuvrir le tableau de bord : ' + new URL('connexion.html', location.href).href.split('#')[0] + '\n';
  }

  function changerRole(m, r) {
    if (r === m.role) return true;
    if (dernier(m)) { T.message('Gardez au moins un administrateur', { ton: 'alerte' }); return false; }
    var avant = m.role; M.changer('equipe', m.id, { role: r }, 'Rôle de ' + m.nom + ' : ' + R[r].nom);
    T.message(m.nom + ' devient ' + R[r].nom, { annuler: function () { M.changer('equipe', m.id, { role: avant }, 'Rôle de ' + m.nom + ' : ' + R[avant].nom); } });
    return true;
  }
  function retirer(m) {
    if (dernier(m)) { T.message('Gardez au moins un administrateur', { ton: 'alerte' }); return; }
    T.confirmer({ titre: 'Retirer ' + m.nom + ' ?', texte: 'Cette personne n’aura plus accès au tableau de bord, son travail reste en place', action: 'Retirer', danger: true }).then(function (ok) {
      if (!ok) return; M.retirer('equipe', m.id, 'Membre retiré : ' + m.nom);
      T.message(m.nom + ' est retiré de l’équipe', { annuler: function () { M.ajouter('equipe', m, 'Membre rétabli : ' + m.nom); } });
    });
  }
  function envoyer(m) { location.href = 'mailto:' + encodeURIComponent(m.email) + '?subject=' + encodeURIComponent('Votre accès au site de Synboli') + '&body=' + encodeURIComponent(lettre(m)); }

  function inviter() {
    var nom = T.champ({ libelle: 'Nom', obligatoire: true, droit: 'equipe', placeholder: 'Prénom et nom' }), mail = T.champ({ libelle: 'Adresse e-mail', type: 'email', obligatoire: true, droit: 'equipe', placeholder: 'prenom@exemple.fr' });
    var role = 'editeur', choix = h`<fieldset class="choix-role"><legend class="champ__nom">Rôle</legend>${ORDRE.map(function (r) { return h`<label class="choix-role__ligne"><input type="radio" class="coche coche--ronde" name="role-invite" value="${r}" ${r === role ? 'checked' : ''} onchange=${function () { role = r; }}><span><strong>${R[r].nom}</strong><small>${R[r].texte}</small></span></label>`; })}</fieldset>`;
    var form = h`<form class="pile" novalidate onsubmit=${function (ev) { ev.preventDefault(); if (valider() !== false) f.fermer(); }}>${nom}${mail}${choix}<button type="submit" hidden></button></form>`;
    function valider() {
      var n = nom.valeur().trim(), a = mail.valeur().trim(), ok = true;
      if (!n) { nom.erreur('À renseigner'); ok = false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a)) { mail.erreur(a ? 'Cette adresse semble incomplète' : 'À renseigner'); ok = false; }
      else if (M.liste('equipe').some(function (m) { return m.email.toLowerCase() === a.toLowerCase(); })) { mail.erreur('Cette adresse fait déjà partie de l’équipe'); ok = false; }
      if (!ok) { T.q('[aria-invalid]', form).focus(); return false; }
      var m = M.ajouter('equipe', { nom: n, email: a, role: role, statut: 'invite' }, 'Invitation préparée : ' + n);
      T.message('Invitation prête pour ' + n, { action: { texte: 'L’envoyer', faire: function () { envoyer(m); } } });
    }
    var f = T.modale({ surtitre: 'Équipe', titre: 'Inviter un membre', texte: 'L’invitation s’ouvre dans votre messagerie, prête à partir', contenu: form, actions: [{ texte: 'Annuler' }, { texte: 'Préparer l’invitation', principal: true, faire: valider }] });
  }

  function ligne(m) {
    var fige = dernier(m), choix = h`<select class="saisie equipe__role" aria-label="Rôle de ${m.nom}" data-droit="equipe" ${fige ? 'disabled data-bulle="Dernier administrateur, son rôle ne change pas"' : ''}>${ORDRE.map(function (r) { return h`<option value="${r}" ${r === m.role ? 'selected' : ''}>${R[r].nom}</option>`; })}</select>`;
    choix.addEventListener('change', function () { if (!changerRole(m, choix.value)) choix.value = m.role; });
    return h`<li class="equipe__membre"><span class="equipe__signe" aria-hidden="true" data-brut>${initiales(m)}</span><span class="equipe__noms"><strong>${m.nom}${m.exemple ? T.badge('Exemple', 'exemple') : null}</strong><small data-brut>${m.email}</small></span>
      <span class="equipe__etat">${m.statut === 'invite' ? T.badge('Invité', 'attente') : T.badge('Actif', 'vert')}<small>${m.statut === 'invite' ? T.date(m.date, 'relatif') : 'depuis le ' + T.date(m.date, 'jour')}</small></span>${choix}
      <button type="button" class="bt bt--icone bt--nu" aria-label="Autres actions pour ${m.nom}" onclick=${function (ev) {
        T.menu(ev.currentTarget, [m.statut === 'invite' ? { texte: 'Envoyer l’invitation', note: 'Dans votre messagerie', icone: 'envoyer', droit: 'equipe', faire: function () { envoyer(m); } } : { texte: 'Écrire un e-mail', icone: 'courriel', faire: function () { location.href = 'mailto:' + encodeURIComponent(m.email); } },
          m.statut === 'invite' ? { texte: 'Copier l’invitation', icone: 'copie', faire: function () { T.copier(lettre(m), 'Invitation copiée'); } } : { texte: 'Copier l’adresse', icone: 'copie', faire: function () { T.copier(m.email, 'Adresse copiée'); } },
          m.statut === 'invite' ? { texte: 'Marquer comme actif', icone: 'coche', droit: 'equipe', faire: function () { M.changer('equipe', m.id, { statut: 'actif' }, 'Membre actif : ' + m.nom); } } : null,
          '-', { texte: 'Retirer de l’équipe', icone: 'corbeille', danger: true, droit: 'equipe', inactif: fige, faire: function () { retirer(m); } }]);
      }}>${T.icone('points', 18)}</button></li>`;
  }

  function dessiner() {
    var l = membres(), perso = M.pref('droits'), change = ['editeur', 'lecteur'].some(function (r) { return JSON.stringify(T.droitsDe(r).slice().sort()) !== JSON.stringify(R[r].droits.slice().sort()); });
    zone.replaceChildren(h`<div class="pile equipe">
      <section class="fiche"><header class="fiche__tete"><h2 class="fiche__titre">Membres</h2><span class="compte">${T.nombre(l.length)}</span></header>
        ${l.length ? h`<ul class="equipe__liste">${l.map(ligne)}</ul>` : T.vide({ icone: 'equipe', titre: 'Personne dans l’équipe', texte: 'Invitez les personnes qui gèrent le site avec vous', action: h`<button type="button" class="bt" data-droit="equipe" onclick=${inviter}>${T.icone('inviter', 16)}Inviter un membre</button>` })}</section>
      <div class="roles">${ORDRE.map(function (r) {
        var n = l.filter(function (m) { return m.role === r; }).length, d = T.droitsDe(r);
        return h`<section class="fiche role role--${r}"><div class="role__tete">${T.icone(SIGNE[r], 20)}<h2>${R[r].nom}</h2><span class="pale petit">${n ? T.nombre(n) + (n > 1 ? ' membres' : ' membre') : 'Aucun membre'}</span></div><p class="doux">${R[r].texte}</p>
          <div class="role__jauge" role="img" aria-label="${T.nombre(d.length) + ' droits sur ' + T.droits.length}">${T.droits.map(function (x) { return h`<span class="${d.indexOf(x.id) >= 0 ? 'plein' : ''}"></span>`; })}</div>
          <button type="button" class="bt bt--mini" ${r === 'administrateur' ? 'disabled' : ''} onclick=${function () { T.voirComme(r); T.aller('#/accueil'); }}>${r === 'administrateur' ? 'Rôle affiché en ce moment' : 'Voir le tableau de bord ainsi'}</button></section>`;
      })}</div>
      <section class="fiche"><header class="fiche__tete"><h2 class="fiche__titre">Droits de chaque rôle</h2><div class="fiche__outils">${change ? h`<button type="button" class="bt bt--mini bt--nu" data-droit="equipe" onclick=${function () { M.pref('droits', null); M.noter('Droits d’origine repris'); T.message('Droits d’origine repris', { annuler: function () { M.pref('droits', perso); } }); }}>${T.icone('retablir', 14)}Reprendre les droits d’origine</button>` : null}</div></header>
        <div class="table-cadre"><table class="table droits"><thead><tr><th scope="col">Droit</th>${ORDRE.map(function (r) { return h`<th scope="col" class="droits__col">${R[r].nom}</th>`; })}</tr></thead><tbody>${T.droits.map(function (d) {
          return h`<tr><th scope="row"><strong>${d.nom}</strong><small>${d.note}</small></th>${ORDRE.map(function (r) {
            var oui = T.droitsDe(r).indexOf(d.id) >= 0;
            return h`<td class="droits__col">${r === 'administrateur' ? h`<span class="droits__fixe">${T.icone('coche', 18)}<span class="sr">Toujours permis</span></span>` : h`<input type="checkbox" class="coche" aria-label="${R[r].nom} : ${d.nom}" data-droit="equipe" ${oui ? 'checked' : ''} onchange=${function (ev) {
              var n = { editeur: T.droitsDe('editeur'), lecteur: T.droitsDe('lecteur') }; n[r] = ev.currentTarget.checked ? n[r].concat(d.id) : n[r].filter(function (x) { return x !== d.id; });
              garderFocus = ev.currentTarget.getAttribute('aria-label'); M.pref('droits', n); M.noter('Droits du rôle ' + R[r].nom + ' : ' + d.nom + (ev.currentTarget.checked ? ' ajouté' : ' retiré'));
            }}>`}</td>`;
          })}</tr>`;
        })}</tbody></table></div></section></div>`);
    if (garderFocus) { var c = T.qq('input.coche', zone).filter(function (x) { return x.getAttribute('aria-label') === garderFocus; })[0]; garderFocus = null; if (c) c.focus({ preventScroll: true }); }
  }
  var garderFocus = null;

  T.vue('equipe', {
    titre: 'Équipe',
    monter: function (el, params) {
      zone = h`<div></div>`;
      el.append(T.entete({ surtitre: 'Réglages', titre: 'Équipe', texte: 'Qui gère le site, et ce que chacun peut y faire', actions: [h`<button type="button" class="bt bt--plein" data-droit="equipe" onclick=${inviter}>${T.icone('inviter', 16)}Inviter un membre</button>`] }), zone);
      dessiner(); if (params[0] === 'inviter') { T.aller('#/equipe', true); setTimeout(inviter, 0); }
      T.ecouter(function (m) { if (/^(equipe|prefs|tout)$/.test(m.sujet)) dessiner(); });
    },
    params: function (p) { if (p[0] === 'inviter') { T.aller('#/equipe', true); inviter(); } },
    langue: function () {}
  });
  T.action({ id: 'inviter', titre: 'Inviter un membre', icone: 'inviter', mots: 'équipe accès compte collègue', droit: 'equipe', faire: function () { T.aller('#/equipe/inviter'); } });
  ['editeur', 'lecteur'].forEach(function (r) { T.action({ id: 'voir-' + r, titre: 'Voir comme ' + R[r].nom, icone: SIGNE[r], mots: 'rôle aperçu droits', si: function () { return T.role() !== r; }, faire: function () { T.voirComme(r); } }); });
  T.action({ id: 'voir-admin', titre: 'Retrouver l’accès complet', icone: 'bouclier', mots: 'rôle administrateur quitter aperçu', si: function () { return T.role() !== 'administrateur'; }, faire: function () { T.voirComme('administrateur'); } });
})();
