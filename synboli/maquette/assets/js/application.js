/* Synboli, page modèle d'une application créée depuis le tableau de bord (application.html?p=<slug>)
   Chargée dans l'en tête avec defer ; contenu.js appelle rendre(contenu, api) avant main.js et motion.js, puis suite(api)
   Les libellés et la fiche d'un usage viennent du HTML ; les textes de la page, du magasin
   Clés data-e : chemin dans l'objet de langue (nom, titre, chapo, usages.0.titre, usages.0.proprietes.1.nom), image pour la photo d'ouverture
   ?p=<slug>&apercu=1 montre un brouillon ; une adresse inconnue affiche la zone data-app-absente */
(function () {
  'use strict';

  var doc = document, slug = '';
  try { slug = new URLSearchParams(window.location.search).get('p') || ''; } catch (e) { slug = ''; }
  function tous(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function un(s, r) { return (r || doc).querySelector(s); }
  function deux(n) { return String(n).padStart(2, '0'); }
  function remplir(t, v) { return String(t || '').replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }); }

  function trouver(c) {
    return (Array.isArray(c.pages) ? c.pages : []).filter(function (p) { return p && (p.slug === slug || p.id === slug); })[0] || null;
  }

  function rendre(c, api) {
    var p = trouver(c), visible = !!p && ((p.statut || 'publie') === 'publie' || api.etage === 'travail') && !!p[api.langue];
    tous('[data-app-page]').forEach(function (s) { s.hidden = !visible; });
    var absente = un('[data-app-absente]');
    absente.hidden = visible;
    /* le sélecteur de langue garde la page demandée */
    tous('.langues a[href]').forEach(function (a) { a.setAttribute('href', a.getAttribute('href').split('?')[0] + (slug ? '?p=' + encodeURIComponent(slug) : '')); });
    if (!visible) {
      doc.title = un('[data-titre]', absente).getAttribute('data-titre') + ' | Synboli';
      return null;
    }
    var t = p[api.langue], familles = familleDe(p, t), usages = (Array.isArray(t.usages) ? t.usages : []).filter(Boolean);
    function poser(cle, v) {
      tous('[data-e="' + cle + '"]').forEach(function (el) { api.poserTexte(el, api.propre(v, el)); });
      tous('[data-e-copie="' + cle + '"]').forEach(function (el) { api.poserTexte(el, api.brutHtml(v)); });
    }
    ['nom', 'chapo', 'accroche'].forEach(function (k) { poser(k, t[k] || ''); });
    poser('titre', t.titre || t.nom);
    un('[data-app-accroche]').hidden = !api.brut(t.accroche) && !api.edition;
    un('.chapo[data-e="chapo"]').hidden = !api.brut(t.chapo) && !api.edition;
    doc.title = api.brut(t.nom) + ' | Synboli';
    [['meta[name="description"]', t.chapo || t.accroche], ['meta[property="og:description"]', t.accroche || t.chapo], ['meta[property="og:title"]', doc.title]].forEach(function (m) {
      var el = un(m[0]);
      if (el && m[1]) el.content = api.brut(m[1]);
    });

    var img = un('[data-ei="image"]');
    if (p.image && (p.image.media || p.image.src)) api.remplacerImage(img, p.image); else api.rendreImage(img);

    un('[data-app-familles]').replaceChildren.apply(un('[data-app-familles]'), familles.map(pastille));
    un('[data-app-nombre="usages"]').textContent = deux(usages.length);
    un('[data-app-nombre="familles"]').textContent = deux(familles.length);
    un('[data-app-nombre="familles"]').parentNode.hidden = !familles.length;
    un('[data-app-familles]').closest('.fait').hidden = !familles.length;
    un('[data-app-faits]').hidden = !usages.length && !familles.length;
    un('[data-app-section-usages]').hidden = !usages.length;
    un('[data-app-vers-usages]').hidden = !usages.length;
    /* la numérotation des surtitres suit les sections affichées */
    var rang = 0;
    tous('[data-app-page]:not([hidden]) .entete-section .surtitre__num, [data-app-page]:not([hidden]) .ind-galerie__tete .surtitre__num').forEach(function (n) { rang += 1; n.textContent = deux(rang); });
    rendreUsages(usages, api);
    return p;
  }

  function familleDe(p, t) {
    var l = Array.isArray(t.familles) && t.familles.length ? t.familles : p.familles;
    if (!Array.isArray(l) || !l.length) {
      l = [];
      (t.usages || []).forEach(function (u) { (u && u.familles || []).forEach(function (f) { if (l.indexOf(f) < 0) l.push(f); }); });
    }
    return l.map(nomFamille).filter(Boolean);
  }
  function nomFamille(f) { return f && typeof f === 'object' ? f[doc.documentElement.lang === 'fr' ? 'fr' : 'en'] || f.nom || '' : String(f || ''); }
  function pastille(f) { var li = doc.createElement('li'); li.className = 'pastille'; li.textContent = nomFamille(f); return li; }

  var precedent = '';
  function rendreUsages(usages, api) {
    var zone = un('[data-app-usages]'), forme = un('template[data-app-usage]');
    /* même nombre de fiches, de familles et de propriétés : on met les textes à jour sans défaire la fiche ouverte ni la frappe en cours */
    var structure = usages.map(function (u) { return (u.proprietes || []).length + ':' + (u.familles || []).map(nomFamille).join('|'); }).join('/') + '#' + usages.length;
    if (structure !== precedent || !zone.children.length) {
      precedent = structure;
      zone.textContent = '';
      zone.classList.remove('est-pret');
      zone.style.setProperty('--n', usages.length);
      usages.forEach(function (u, i) { zone.appendChild(fiche(u, i, usages.length, forme, zone)); });
    }
    usages.forEach(function (u, i) {
      var tete = un('#app-' + (i + 1) + '-tete'), panneau = un('#app-' + (i + 1)), cle = 'usages.' + i + '.';
      api.poserTexte(un('[data-app-champ="titre"]', tete), api.propre(u.titre, tete));
      api.poserTexte(un('[data-app-double]', panneau), api.brutHtml(u.titre));
      var besoin = un('[data-app-champ="texte"]', panneau);
      api.poserTexte(besoin, api.propre(u.texte, besoin));
      (u.proprietes || []).forEach(function (q, k) {
        api.poserTexte(un('[data-e="' + cle + 'proprietes.' + k + '.nom"]', panneau), api.propre(q.nom));
        api.poserTexte(un('[data-e="' + cle + 'proprietes.' + k + '.texte"]', panneau), api.propre(q.texte));
      });
    });
  }
  function fiche(u, i, total, forme, zone) {
    var f = forme.content.cloneNode(true), n = i + 1, cle = 'usages.' + i + '.', familles = (u.familles || []).map(nomFamille).filter(Boolean);
    var bouton = un('.ind-app__bouton', f), panneau = un('.ind-app__panneau', f);
    bouton.id = 'app-' + n + '-tete';
    bouton.setAttribute('aria-controls', 'app-' + n);
    panneau.id = 'app-' + n;
    panneau.setAttribute('aria-labelledby', bouton.id);
    un('.ind-app__num', f).textContent = deux(n);
    un('[data-app-champ="titre"]', bouton).setAttribute('data-e', cle + 'titre');
    un('[data-app-double]', f).setAttribute('data-e-copie', cle + 'titre');
    un('[data-app-champ="texte"]', panneau).setAttribute('data-e', cle + 'texte');
    un('[data-app-meta]', f).textContent = familles.length ? remplir(zone.getAttribute(familles.length > 1 ? 'data-familles' : 'data-famille'), { n: familles.length }) : zone.getAttribute('data-sans-famille');
    un('[data-app-reference]', f).textContent = remplir(zone.getAttribute('data-reference'), { n: deux(n), total: deux(total) });
    var ligne = un('[data-app-ligne="familles"]', f), sans = un('[data-app-ligne="sansfamille"]', f), props = un('[data-app-ligne="proprietes"]', f);
    if (familles.length) { sans.remove(); var ul = un('ul', ligne); familles.forEach(function (x) { ul.appendChild(pastille(x)); }); } else ligne.remove();
    if (!(u.proprietes || []).length) props.remove();
    else {
      var liste = un('ul', props);
      u.proprietes.forEach(function (q, k) {
        var li = doc.createElement('li');
        ['nom', 'texte'].forEach(function (c) {
          var s = doc.createElement('span');
          s.className = c === 'nom' ? 'ind-propriete__nom' : 'ind-propriete__aide';
          s.setAttribute('data-e', cle + 'proprietes.' + k + '.' + c);
          li.appendChild(s);
        });
        liste.appendChild(li);
      });
    }
    return f;
  }

  /* une fois les menus complétés : numéro de l'application, voisines, et liste du message d'absence */
  function suite(api) {
    var liens = tous('.pied__nav a[href]').filter(function (a) { var ul = a.closest('ul'); return ul && un('a[href^="cosmetics"]', ul); });
    if (!liens.length) return;
    var i = liens.map(function (a) { return a.getAttribute('aria-current') === 'page'; }).indexOf(true);
    var numero = un('[data-app-rang]');
    if (numero) { numero.textContent = i >= 0 ? deux(i + 1) : ''; numero.hidden = i < 0; }
    var voisines = [liens[(i < 0 ? liens.length : i) - 1] || liens[liens.length - 1], liens[(i + 1) % liens.length]];
    tous('[data-app-suite] a').forEach(function (a, k) {
      a.setAttribute('href', voisines[k].getAttribute('href'));
      un('.suite__nom', a).textContent = voisines[k].textContent;
    });
    var absente = un('[data-app-absente]'), ul = un('[data-app-liste]');
    if (absente.hidden || !ul) return;
    var forme = ul.children[0];
    var cartes = tous('#panneau-applications .mega__liste > li a');
    ul.replaceChildren.apply(ul, cartes.map(function (c, k) {
      var li = forme.cloneNode(true);
      un('a', li).setAttribute('href', c.getAttribute('href'));
      un('.err-liens__num', li).textContent = deux(k + 1);
      un('.err-liens__nom', li).textContent = un('.mega__nom', c).textContent.trim();
      un('.err-liens__resume', li).textContent = un('.mega__resume', c).textContent.trim();
      return li;
    }));
  }

  window.SynboliApplication = { rendre: rendre, suite: suite, trouver: trouver, slug: slug };
})();
