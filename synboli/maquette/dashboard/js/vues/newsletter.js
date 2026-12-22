/* Synboli, tableau de bord : lettre d'information (#/newsletter, #/newsletter/<idCampagne>, #/newsletter/nouvelle)

   1. Outils, inscrits, actualités visibles sur le site
   2. Courriel : HTML en tableaux et styles en ligne, lisible par toutes les messageries, et sa version texte
   3. Images et archive ZIP pour l'export
   4. Accueil de la vue : campagnes et inscrits
   5. Import CSV
   6. Composeur par blocs, aperçu, vérifications, envoi test et envoi simulés
   7. Vue

   Campagne : { id, date, maj, nom, statut: 'brouillon' | 'envoyee', objet: { fr, en }, apercu: { fr, en }, blocs: [], cible: { mode, langue, source, ids }, tests: [], envoi: { date, destinataires, simule }, resultats }
   Blocs    : titre { niveau, fr, en }, texte { fr, en }, image { image, alt, legende }, bouton { texte, lien: { page } ou { url } }, actualites { mode, nombre, ids }, filet */
(function () {
  'use strict';

  const T = window.Tableau, M = window.Magasin, h = T.h, C = () => window.Contenus;
  const MOTIF = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/;
  const LANGUES = ['fr', 'en'];
  const NOM_LANGUE = { fr: 'français', en: 'anglais' };
  const SOURCES = { pied: 'Pied de page', actualites: 'Page Actualités', import: 'Import CSV', ajout: 'Ajout manuel' };
  const SITE = new URL('../', location.href.split('#')[0]).href;
  const copie = (o) => JSON.parse(JSON.stringify(o));
  const brut = (t) => { const d = new DOMParser().parseFromString('<body>' + (t || '') + '</body>', 'text/html').body; d.querySelectorAll('br').forEach((b) => b.replaceWith(' ')); return d.textContent.replace(/\s+/g, ' ').trim(); };
  const combien = (n, un, plusieurs) => T.nombre(n) + '\u00a0' + (n > 1 ? plusieurs : un);
  const pourcent = (a, b) => (b ? Math.round(a / b * 100) : 0) + '\u00a0%';

  /* 1. Inscrits et actualités */

  const inscrits = () => M.liste('inscrits');
  const actifs = () => inscrits().filter((i) => i.statut !== 'desinscrit');
  const campagnes = () => M.liste('campagnes');
  const campagne = (id) => campagnes().filter((c) => c.id === id)[0] || null;
  let amorce = { actualites: [], pages: [] };

  /* seules les actualités en ligne sont proposées : publiées, ou programmées dont la date est passée */
  function enLigne(a) {
    if (a.statut === 'brouillon') return false;
    if (a.statut === 'programme') return !!a.publication && new Date(a.publication) <= new Date();
    return true;
  }
  function actualites() {
    const l = M.valeur('actualites', 'enligne');
    return (Array.isArray(l) ? l : amorce.actualites || []).filter(enLigne).sort((a, b) => (String(b.date) < String(a.date) ? -1 : 1));
  }
  function choisies(b) {
    const l = actualites();
    return b.mode === 'choix' ? l.filter((a) => (b.ids || []).indexOf(a.id) >= 0) : l.slice(0, b.nombre || 3);
  }
  const MOIS = { fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
  function dateLettre(d, l) {
    const p = String(d || '').slice(0, 10).split('-');
    if (p.length < 2) return p[0];
    const m = MOIS[l][+p[1] - 1];
    return (p[2] ? +p[2] + ' ' : '') + (l === 'fr' && !p[2] ? m.charAt(0).toUpperCase() + m.slice(1) : m) + ' ' + p[0];
  }

  /* pages du site pour les boutons, et leur adresse dans la langue de la lettre */
  function pages() {
    const l = (amorce.pages || []).filter((p) => p.id !== '404').map((p) => ({ id: p.id, nom: brut((p.titre || {}).fr || p.id).replace(/\s*\|.*$/, ''), chemin: p.chemin || p.id + '.html' }));
    (M.valeur('pages', 'enligne') || []).filter((p) => p.statut === 'publie').forEach((p) => l.push({ id: p.id, nom: brut((p.fr || {}).nom || (p.en || {}).nom), chemin: 'application.html?p=' + p.slug }));
    return l;
  }
  function adresse(lien, l) {
    if (!lien) return '';
    if (lien.url) return lien.url;
    if (!lien.page) return '';
    const p = pages().filter((x) => x.id === lien.page)[0];
    return SITE + (l === 'fr' ? 'fr/' : '') + (p ? p.chemin.replace(/^(fr\/)/, '') : lien.page + '.html');
  }
  function coordonnees() {
    const c = Object.assign({ email: 'contact@synboli.com', adresse: '10 rue Joule', ville: '33700 Mérignac', pays: 'France', linkedin: 'https://www.linkedin.com/company/synboli/' }, (amorce.reglages || {}).contact || {});
    const v = M.valeur('reglages.contact', 'enligne') || {};
    Object.keys(v).forEach((k) => { if (v[k]) c[k] = v[k]; });
    return c;
  }

  /* 2. Courriel */

  const SANS = "Figtree, 'Helvetica Neue', Helvetica, Arial, sans-serif", MONO = "'IBM Plex Mono', Consolas, Menlo, 'Courier New', monospace";
  const MOTS = {
    fr: { lettre: 'Lettre d’information', lire: 'Lire la suite', raison: 'Vous recevez ce message parce que vous êtes inscrit à la lettre d’information de Synboli', quitter: 'Se désinscrire', site: 'Voir le site', nouvelles: 'Dernières actualités' },
    en: { lettre: 'Newsletter', lire: 'Read more', raison: 'You receive this message because you subscribed to the Synboli newsletter', quitter: 'Unsubscribe', site: 'Visit the site', nouvelles: 'Latest news' }
  };
  const e = (t) => M.echapper(t);
  /* mise en forme d'un texte : liens et gras portent leur style, les classes disparaissent */
  function enLigneHtml(html) {
    const d = new DOMParser().parseFromString('<body>' + M.nettoyer(html || '') + '</body>', 'text/html').body;
    d.querySelectorAll('*').forEach((n) => {
      n.removeAttribute('class'); n.removeAttribute('rel');
      if (n.nodeName === 'A') { n.setAttribute('href', new URL(n.getAttribute('href') || '', SITE).href); n.setAttribute('target', '_blank'); n.setAttribute('style', 'color:#005348;text-decoration:underline;'); }
      if (n.nodeName === 'STRONG' || n.nodeName === 'B') n.setAttribute('style', 'font-weight:600;color:#272836;');
    });
    return d.innerHTML;
  }
  const lienNews = (a, l) => SITE + (l === 'fr' ? 'fr/' : '') + 'news.html#' + encodeURIComponent(a.id);

  /* images : { cle: adresse } pour l'export ; repere : attributs utilisés par l'aperçu seulement */
  function courriel(c, l, o) {
    o = o || {};
    const w = MOTS[l], k = coordonnees(), img = o.images || {}, marque = (b) => (o.repere ? ' data-bloc="' + e(b.id) + '"' : '');
    const rang = (b, style, corps) => '<tr' + marque(b) + '><td class="marge" style="' + style + '">' + corps + '</td></tr>';
    const corps = (c.blocs || []).map((b) => {
      if (b.type === 'titre') {
        const t = enLigneHtml(b[l]);
        if (!brut(t)) return o.repere ? rang(b, 'padding:22px 40px 0;font:400 14px/1.5 ' + SANS + ';color:#625D5D;', 'Titre à écrire en ' + NOM_LANGUE[l]) : '';
        return b.niveau === 2
          ? rang(b, 'padding:30px 40px 0;', '<h2 style="margin:0;font:600 21px/1.25 ' + SANS + ';letter-spacing:-.01em;color:#272836;">' + t + '</h2>')
          : rang(b, 'padding:36px 40px 0;', '<h1 class="grand" style="margin:0;font:600 32px/1.12 ' + SANS + ';letter-spacing:-.02em;color:#272836;">' + t + '</h1>');
      }
      if (b.type === 'texte') {
        const t = enLigneHtml(b[l]);
        if (!brut(t)) return o.repere ? rang(b, 'padding:14px 40px 0;font:400 14px/1.5 ' + SANS + ';color:#625D5D;', 'Texte à écrire en ' + NOM_LANGUE[l]) : '';
        return rang(b, 'padding:14px 40px 0;', '<p style="margin:0;font:400 16px/1.6 ' + SANS + ';color:#363537;">' + t + '</p>');
      }
      if (b.type === 'image') {
        const src = img[b.id], leg = (b.legende || {})[l];
        if (!src) return o.repere ? rang(b, 'padding:26px 40px 0;font:400 14px/1.5 ' + SANS + ';color:#625D5D;', 'Image à choisir') : '';
        return rang(b, 'padding:26px 40px 0;', '<img src="' + e(src) + '" width="520" alt="' + e((b.alt || {})[l] || '') + '" style="display:block;width:100%;max-width:520px;height:auto;border:0;border-radius:4px;">' +
          (leg ? '<p style="margin:8px 0 0;font:400 11px/1.5 ' + MONO + ';letter-spacing:.04em;text-transform:uppercase;color:#625D5D;">' + e(leg) + '</p>' : ''));
      }
      if (b.type === 'bouton') {
        const t = (b.texte || {})[l], a = adresse(b.lien, l);
        if (!t) return o.repere ? rang(b, 'padding:24px 40px 0;font:400 14px/1.5 ' + SANS + ';color:#625D5D;', 'Texte du bouton à écrire en ' + NOM_LANGUE[l]) : '';
        return rang(b, 'padding:24px 40px 0;', '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#005348" style="border-radius:999px;background:#005348;mso-padding-alt:13px 26px;"><a href="' + e(a) + '" target="_blank" style="display:inline-block;padding:13px 26px;font:600 15px/1.2 ' + SANS + ';color:#ffffff;text-decoration:none;border-radius:999px;">' + e(t) + '</a></td></tr></table>');
      }
      if (b.type === 'filet') return rang(b, 'padding:30px 40px 0;', '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="height:1px;line-height:1px;font-size:1px;background:#D6D5D7;">&nbsp;</td></tr></table>');
      if (b.type === 'actualites') {
        const n = choisies(b);
        if (!n.length) return o.repere ? rang(b, 'padding:24px 40px 0;font:400 14px/1.5 ' + SANS + ';color:#625D5D;', 'Aucune actualité choisie') : '';
        return rang(b, 'padding:34px 40px 0;', '<p style="margin:0;padding:0 0 10px;font:400 11px/1.5 ' + MONO + ';letter-spacing:.08em;text-transform:uppercase;color:#625D5D;">' + w.nouvelles + '</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + n.map((a) => {
          const x = a[l] && a[l].titre ? a[l] : a[l === 'fr' ? 'en' : 'fr'] || {};
          return '<tr><td style="padding:16px 0 18px;border-top:1px solid #D6D5D7;"><p style="margin:0;font:400 11px/1.5 ' + MONO + ';letter-spacing:.04em;text-transform:uppercase;color:#625D5D;">' + e(dateLettre(a.date, l)) + '</p>' +
            '<p style="margin:4px 0 0;font:600 17px/1.35 ' + SANS + ';color:#272836;">' + e(brut(x.titre)) + '</p>' + (brut(x.texte) ? '<p style="margin:5px 0 0;font:400 15px/1.55 ' + SANS + ';color:#363537;">' + e(brut(x.texte)) + '</p>' : '') +
            '<p style="margin:8px 0 0;font:600 14px/1.4 ' + SANS + ';"><a href="' + e(lienNews(a, l)) + '" target="_blank" style="color:#005348;text-decoration:underline;">' + w.lire + '</a></p></td></tr>';
        }).join('') + '</table>');
      }
      return '';
    }).join('\n');
    return '<!DOCTYPE html>\n<html lang="' + l + '" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Type" content="text/html; charset=utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="x-apple-disable-message-reformatting">\n<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">\n<meta name="color-scheme" content="light">\n<meta name="supported-color-schemes" content="light">\n<title>' + e((c.objet || {})[l] || 'Synboli') + '</title>\n' +
      '<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><style>*{font-family:Arial,sans-serif !important}</style><![endif]-->\n' +
      '<style>\nbody,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}\ntable,td{mso-table-lspace:0;mso-table-rspace:0}\nimg{-ms-interpolation-mode:bicubic}\n@media only screen and (max-width:620px){.marge{padding-left:24px !important;padding-right:24px !important}.grand{font-size:27px !important}.dehors{padding:0 !important}}\n' + (o.repere ? "@font-face{font-family:Figtree;src:url('" + SITE + "assets/fonts/figtree-latin.woff2') format('woff2');font-weight:300 900}@font-face{font-family:'IBM Plex Mono';src:url('" + SITE + "assets/fonts/plex-mono-400.woff2') format('woff2')}[data-bloc]{cursor:pointer}[data-bloc]:hover td.marge,[data-bloc].est-vise td.marge{box-shadow:inset 2px 0 0 #759AAB}html{overflow:hidden}" : '') + '</style>\n</head>\n' +
      '<body style="margin:0;padding:0;width:100%;background:#EFEDEA;">\n<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#EFEDEA;">' + e((c.apercu || {})[l] || '') + '&#8199;&#847;'.repeat(40) + '</div>\n' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EFEDEA" style="background:#EFEDEA;">\n<tr><td class="dehors" align="center" style="padding:28px 12px;">\n<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->\n' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:600px;margin:0 auto;background:#ffffff;">\n' +
      '<tr><td class="marge" bgcolor="#272836" style="padding:22px 40px;background:#272836;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="left"><a href="' + e(SITE + (l === 'fr' ? 'fr/' : '')) + 'index.html" target="_blank"><img src="' + e(img.logo || '') + '" width="112" height="33" alt="Synboli" style="display:block;border:0;color:#ffffff;font:600 20px/1.2 ' + SANS + ';"></a></td><td align="right" style="font:400 11px/1.4 ' + MONO + ';letter-spacing:.06em;text-transform:uppercase;color:#D6D5D7;">' + w.lettre + '</td></tr></table></td></tr>\n' +
      corps + '\n<tr><td style="height:40px;line-height:40px;font-size:1px;">&nbsp;</td></tr>\n' +
      '<tr><td class="marge" bgcolor="#F6F2EC" style="padding:24px 40px 28px;background:#F6F2EC;font:400 13px/1.6 ' + SANS + ';color:#625D5D;"><p style="margin:0;">' + w.raison + '</p><p style="margin:8px 0 0;">Synboli, ' + e([k.adresse, k.ville].filter(Boolean).join(', ')) + '</p>' +
      '<p style="margin:12px 0 0;"><a href="{{lien_desinscription}}" style="color:#363537;text-decoration:underline;">' + w.quitter + '</a> &nbsp; <a href="' + e(SITE + (l === 'fr' ? 'fr/' : '')) + 'index.html" target="_blank" style="color:#363537;text-decoration:underline;">' + w.site + '</a> &nbsp; <a href="' + e(k.linkedin) + '" target="_blank" style="color:#363537;text-decoration:underline;">LinkedIn</a></p></td></tr>\n' +
      '</table>\n<!--[if mso]></td></tr></table><![endif]-->\n</td></tr>\n</table>\n</body>\n</html>\n';
  }
  function versionTexte(c, l) {
    const w = MOTS[l], k = coordonnees(), r = [];
    (c.blocs || []).forEach((b) => {
      if (b.type === 'titre' && brut(b[l])) r.push(b.niveau === 2 ? brut(b[l]) : brut(b[l]).toUpperCase());
      if (b.type === 'texte' && brut(b[l])) r.push(brut(b[l]));
      if (b.type === 'image' && (b.legende || {})[l]) r.push('[' + b.legende[l] + ']');
      if (b.type === 'bouton' && (b.texte || {})[l]) r.push(b.texte[l] + '\n' + adresse(b.lien, l));
      if (b.type === 'filet') r.push('________________');
      if (b.type === 'actualites') choisies(b).forEach((a) => { const x = a[l] && a[l].titre ? a[l] : a.fr || a.en || {}; r.push(dateLettre(a.date, l) + '\n' + brut(x.titre) + '\n' + brut(x.texte) + '\n' + lienNews(a, l)); });
    });
    r.push(w.raison, w.quitter + '\n{{lien_desinscription}}', 'Synboli, ' + [k.adresse, k.ville].filter(Boolean).join(', '));
    return r.join('\n\n').replace(/\n/g, '\r\n');
  }

  /* 3. Images et archive */

  function adresseImage(ref) {
    if (!ref) return Promise.resolve(null);
    if (ref.media) return M.urlMedia(ref.media);
    return Promise.resolve(ref.src ? (/^(https?:|data:|blob:)/.test(ref.src) ? ref.src : new URL(ref.src.replace(/^(\.\.\/)+/, ''), SITE).href) : null);
  }
  let logo = null;
  /* les messageries ne lisent ni SVG ni WebP partout : le logo devient un PNG, les photos des JPEG de 1040 px */
  function peindre(adr, l, H, type, fond) {
    return new Promise((ok, non) => {
      const i = new Image();
      i.onload = () => {
        const L = Math.min(l, i.naturalWidth || l), c = document.createElement('canvas');
        c.width = L; c.height = H || Math.round(L * i.naturalHeight / i.naturalWidth);
        const x = c.getContext('2d');
        if (fond) { x.fillStyle = fond; x.fillRect(0, 0, c.width, c.height); }
        x.drawImage(i, 0, 0, c.width, c.height);
        c.toBlob((b) => (b ? ok(b) : non(new Error('image'))), type, .84);
      };
      i.onerror = () => non(new Error('image'));
      i.src = adr;
    });
  }
  const lireLogo = () => (logo = logo || peindre(SITE + 'assets/img/logo-synboli-clair.svg', 336, 99, 'image/png').then((b) => ({ blob: b, url: URL.createObjectURL(b) })).catch(() => { logo = null; return { blob: null, url: SITE + 'assets/img/logo-synboli-clair.svg' }; }));
  function imagesPour(c) {
    const r = {};
    return Promise.all([lireLogo().then((x) => { r.logo = x.url; })].concat((c.blocs || []).filter((b) => b.type === 'image').map((b) => adresseImage(b.image).then((u) => { r[b.id] = u; })))).then(() => r);
  }
  const TABLE = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc(o) { let c = 0xFFFFFFFF; for (let i = 0; i < o.length; i++) c = TABLE[(c ^ o[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  /* archive ZIP sans compression : [{ nom, octets }] */
  function zip(fichiers) {
    const enc = new TextEncoder(), morceaux = [], table = [], d = new Date();
    const heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), jour = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let place = 0;
    fichiers.forEach((f) => {
      const n = enc.encode(f.nom), s = crc(f.octets), commun = [20, 0x0800, 0, heure, jour];
      const t = new DataView(new ArrayBuffer(30)); t.setUint32(0, 0x04034b50, true); commun.forEach((v, i) => t.setUint16(4 + i * 2, v, true));
      t.setUint32(14, s, true); t.setUint32(18, f.octets.length, true); t.setUint32(22, f.octets.length, true); t.setUint16(26, n.length, true);
      const q = new DataView(new ArrayBuffer(46)); q.setUint32(0, 0x02014b50, true); q.setUint16(4, 20, true); commun.forEach((v, i) => q.setUint16(6 + i * 2, v, true));
      q.setUint32(16, s, true); q.setUint32(20, f.octets.length, true); q.setUint32(24, f.octets.length, true); q.setUint16(28, n.length, true); q.setUint32(42, place, true);
      morceaux.push(t.buffer, n, f.octets); table.push(q.buffer, n); place += 30 + n.length + f.octets.length;
    });
    const taille = table.reduce((s, x) => s + (x.byteLength || x.length), 0), fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, fichiers.length, true); fin.setUint16(10, fichiers.length, true); fin.setUint32(12, taille, true); fin.setUint32(16, place, true);
    return new Blob(morceaux.concat(table, [fin.buffer]), { type: 'application/zip' });
  }
  function enregistrer(nom, blob) {
    const a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
  function exporterHtml(c, l) {
    const noms = { logo: 'images/synboli.png' }, fichiers = [], enc = new TextEncoder();
    const octets = (b) => b.arrayBuffer().then((x) => new Uint8Array(x));
    let perdues = 0;
    return lireLogo().then((x) => x.blob && octets(x.blob).then((o) => fichiers.push({ nom: noms.logo, octets: o })))
      .then(() => Promise.all((c.blocs || []).filter((b) => b.type === 'image' && b.image).map((b, i) => adresseImage(b.image).then((u) => peindre(u, 1040, 0, 'image/jpeg', '#ffffff')).then(octets).then((o) => {
        noms[b.id] = 'images/image-' + (i + 1) + '.jpg'; fichiers.push({ nom: noms[b.id], octets: o });
      }).catch(() => { perdues++; }))))
      .then(() => {
        fichiers.unshift({ nom: 'index.html', octets: enc.encode(courriel(c, l, { images: noms })) }, { nom: 'texte.txt', octets: enc.encode(versionTexte(c, l)) });
        enregistrer('synboli-lettre-' + M.slug(c.nom) + '-' + l + '.zip', zip(fichiers));
        T.message(perdues ? 'Lettre exportée, ' + combien(perdues, 'image introuvable', 'images introuvables') : 'Lettre exportée en ' + NOM_LANGUE[l] + ' : HTML, version texte et images', perdues ? { ton: 'alerte' } : {});
      });
  }

  /* 4. Accueil de la vue */

  let onglet = 'campagnes', filtre = { q: '', langue: '', statut: '', source: '' }, coches = {}, page = 0;
  const PAR_PAGE = 25;
  let vue = null;

  function accueil(el, params, requete) {
    if (requete && /^(inscrits|campagnes)$/.test(requete.onglet)) onglet = requete.onglet;
    const racine = h`<div class="nl"></div>`;
    racine.append(T.entete({
      surtitre: 'Relations', titre: 'Newsletter', texte: 'Les inscrits du site et les lettres que vous leur préparez',
      actions: [
        h`<button class="bt" type="button" data-droit="newsletter" onclick=${ajouter}>${T.icone('plus', 16)}Ajouter une adresse</button>`,
        h`<button class="bt bt--plein" type="button" data-droit="newsletter" onclick=${() => creer()}>${T.icone('crayon', 16)}Nouvelle lettre</button>`
      ]
    }));
    const tuiles = h`<div class="nl-tuiles"></div>`, onglets = h`<div class="onglets" role="tablist" aria-label="Lettre d'information"><button type="button" role="tab" id="nl-t-campagnes" aria-controls="nl-corps" data-onglet="campagnes">Lettres <span class="compte"></span></button><button type="button" role="tab" id="nl-t-inscrits" aria-controls="nl-corps" data-onglet="inscrits">Inscrits <span class="compte"></span></button></div>`;
    const corps = h`<div class="nl-corps" id="nl-corps" role="tabpanel"></div>`;
    racine.append(tuiles, onglets, corps);
    el.append(racine);
    const b = T.qq('[role=tab]', onglets);
    b.forEach((x, i) => {
      x.addEventListener('click', () => { onglet = x.dataset.onglet; history.replaceState(null, '', '#/newsletter?onglet=' + onglet); dessiner(true); });
      x.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); const n = b[(i + 1) % 2]; n.click(); n.focus(); } });
    });
    function dessiner(change) {
      b.forEach((x) => { const s = x.dataset.onglet === onglet; x.setAttribute('aria-selected', String(s)); x.tabIndex = s ? 0 : -1; T.q('.compte', x).textContent = x.dataset.onglet === 'inscrits' ? actifs().length : campagnes().length; });
      corps.setAttribute('aria-labelledby', 'nl-t-' + onglet);
      chiffres(tuiles);
      if (onglet === 'inscrits') ongletInscrits(corps, change); else ongletCampagnes(corps);
    }
    vue = { dessiner };
    dessiner(true);
  }

  function chiffres(boite) {
    const l = inscrits(), a = l.filter((i) => i.statut !== 'desinscrit'), jourPres = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n + 1); return +d; }, mois = jourPres(30), avant = jourPres(60);
    /* trente jours de calendrier et adresses actives, comme sur la vue d'ensemble */
    const neufs = a.filter((i) => +new Date(i.date) >= mois).length, precedents = a.filter((i) => +new Date(i.date) >= avant && +new Date(i.date) < mois).length;
    const fr = a.filter((i) => i.langue !== 'en').length, serie = [];
    for (let s = 11; s >= 0; s--) { const t = Date.now() - s * 7 * 86400000; serie.push(l.filter((i) => +new Date(i.date) <= t && i.statut !== 'desinscrit').length); }
    const ex = l.some((i) => i.exemple) ? 'exemples compris' : '';
    boite.textContent = '';
    [
      { libelle: 'Inscrits actifs', valeur: T.nombre(a.length), note: ex || 'depuis 12 semaines', serie: serie },
      { libelle: 'Nouveaux inscrits', valeur: T.nombre(neufs), note: 'en 30 jours, ' + T.nombre(precedents) + ' avant' },
      { libelle: 'Langues', valeur: T.nombre(fr) + ' et ' + T.nombre(a.length - fr), note: 'français et anglais' },
      { libelle: 'Désinscrits', valeur: T.nombre(l.length - a.length), note: 'plus aucun envoi' }
    ].forEach((x) => boite.append(T.chiffre(x)));
  }

  /* Lettres : une vignette vivante, l'état, les résultats */
  function ongletCampagnes(corps) {
    const l = campagnes().sort((a, b) => (a.statut === b.statut ? (dateDe(b) < dateDe(a) ? -1 : 1) : a.statut === 'brouillon' ? -1 : 1));
    corps.textContent = '';
    if (!l.length) { corps.append(T.vide({ icone: 'newsletter', titre: 'Aucune lettre pour le moment', texte: 'Partez du modèle Synboli : titre, texte, image, bouton et dernières actualités du site', action: h`<button class="bt bt--plein" type="button" data-droit="newsletter" onclick=${() => creer()}>Écrire la première lettre</button>` })); return; }
    const grille = h`<ul class="nl-lettres"></ul>`;
    l.forEach((c) => {
      const fini = c.statut === 'envoyee', r = c.resultats;
      const li = h`<li class="nl-lettre"><a class="nl-lettre__lien" href="${'#/newsletter/' + c.id}">
          <span class="nl-lettre__vignette" aria-hidden="true"></span>
          <span class="nl-lettre__etat">${fini ? T.badge(c.envoi && c.envoi.simule ? 'Envoi simulé' : 'Envoyée', 'vert') : T.badge('Brouillon', 'attente')}${c.exemple ? T.badge('Exemple', 'exemple') : ''}</span>
          <span class="nl-lettre__nom">${c.nom || 'Lettre sans nom'}</span>
          <span class="nl-lettre__objet coupe">${(c.objet || {}).fr || (c.objet || {}).en || 'Objet à écrire'}</span></a>
        <div class="nl-lettre__pied">${fini && r ? h`<dl><div><dt>Envoyées</dt><dd>${T.nombre(r.envoyes)}</dd></div><div><dt>Ouvertes</dt><dd>${pourcent(r.ouvertures, r.envoyes)}</dd></div><div><dt>Clics</dt><dd>${pourcent(r.clics, r.envoyes)}</dd></div></dl>`
          : h`<p class="mono">${fini ? 'Envoi simulé le ' + T.date(dateDe(c), 'court') : 'Modifiée ' + T.date(dateDe(c), 'relatif')}</p>`}
          <button class="bt bt--icone bt--nu" type="button" aria-label="${'Actions pour ' + (c.nom || 'cette lettre')}">${T.icone('points', 16)}</button></div></li>`;
      T.q('button', li).addEventListener('click', (ev) => T.menu(ev.currentTarget, [
        { texte: fini ? 'Voir la lettre' : 'Modifier', icone: fini ? 'oeil' : 'crayon', faire: () => T.aller('#/newsletter/' + c.id) },
        { texte: 'Dupliquer', icone: 'copie', droit: 'newsletter', faire: () => dupliquer(c) },
        { texte: 'Exporter en français', icone: 'telecharger', droit: 'exporter', faire: () => exporterHtml(c, 'fr') },
        { texte: 'Exporter en anglais', icone: 'telecharger', droit: 'exporter', faire: () => exporterHtml(c, 'en') },
        '-', { texte: 'Supprimer', icone: 'corbeille', danger: true, droit: 'supprimer', faire: () => supprimerCampagne(c) }
      ]));
      imagesPour(c).then((i) => {
        const f = document.createElement('iframe');
        f.setAttribute('sandbox', 'allow-same-origin'); f.tabIndex = -1; f.title = 'Vignette de la lettre'; f.loading = 'lazy';
        f.srcdoc = courriel(c, 'fr', { images: i }).replace('</style>\n</head>', 'html{overflow:hidden}</style>\n</head>');
        T.q('.nl-lettre__vignette', li).append(f);
      });
      grille.append(li);
    });
    corps.append(grille);
  }
  const dateDe = (c) => (c.envoi && c.envoi.date) || c.maj || c.date;
  function dupliquer(c) {
    const n = copie(c);
    ['id', 'date', 'maj', 'envoi', 'resultats', 'tests', 'exemple'].forEach((k) => delete n[k]);
    n.nom = 'Copie de ' + (c.nom || 'lettre'); n.statut = 'brouillon';
    const r = M.ajouter('campagnes', n);
    T.message('Lettre dupliquée', { action: { texte: 'Ouvrir', faire: () => T.aller('#/newsletter/' + r.id) } });
    return r;
  }
  function supprimerCampagne(c) {
    return T.confirmer({ titre: 'Supprimer cette lettre ?', texte: 'La lettre « ' + (c.nom || 'sans nom') + ' » et ses résultats seront effacés', action: 'Supprimer', danger: true }).then((oui) => {
      if (!oui) return;
      if (T.route().params[0] === c.id) T.aller('#/newsletter?onglet=campagnes', true);
      M.retirer('campagnes', c.id);
      T.message('Lettre supprimée', { annuler: () => M.ajouter('campagnes', c) });
    });
  }

  /* Inscrits */
  const plat = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function filtrer() {
    return inscrits().filter((i) => (!filtre.q || plat(i.email + ' ' + (i.nom || '')).indexOf(plat(filtre.q)) >= 0) && (!filtre.langue || (i.langue === 'en' ? 'en' : 'fr') === filtre.langue) && (!filtre.statut || (i.statut === 'desinscrit' ? 'desinscrit' : 'actif') === filtre.statut) && (!filtre.source || i.source === filtre.source)).sort((a, b) => (b.date < a.date ? -1 : 1));
  }
  function ongletInscrits(corps, tout) {
    if (tout || !T.q('.nl-inscrits', corps)) {
      corps.textContent = '';
      const o = h`<div class="nl-inscrits">
        <div class="outils"><label class="recherche">${T.icone('recherche')}<input class="saisie" type="search" placeholder="Rechercher une adresse" aria-label="Rechercher une adresse"></label>
          <select class="saisie" data-f="langue" aria-label="Filtrer par langue"><option value="">Toutes les langues</option><option value="fr">Français</option><option value="en">Anglais</option></select>
          <select class="saisie" data-f="statut" aria-label="Filtrer par statut"><option value="">Tous les statuts</option><option value="actif">Actifs</option><option value="desinscrit">Désinscrits</option></select>
          <select class="saisie" data-f="source" aria-label="Filtrer par origine"><option value="">Toutes les origines</option>${Object.keys(SOURCES).map((s) => h`<option value="${s}">${SOURCES[s]}</option>`)}</select>
          <div class="outils__fin rang"><button class="bt" type="button" data-droit="newsletter" data-a="import">${T.icone('televerser', 16)}Importer un CSV</button><button class="bt" type="button" data-droit="exporter" data-a="export">${T.icone('telecharger', 16)}Exporter</button></div></div>
        <div class="nl-lot" role="group" aria-label="Actions sur la sélection" hidden><span class="mono" role="status"></span><button class="bt bt--mini" type="button" data-droit="newsletter" data-l="ecrire">Écrire à la sélection</button><button class="bt bt--mini" type="button" data-droit="newsletter" data-l="fr">Passer en français</button><button class="bt bt--mini" type="button" data-droit="newsletter" data-l="en">Passer en anglais</button><button class="bt bt--mini" type="button" data-droit="newsletter" data-l="quitter">Désinscrire</button><button class="bt bt--mini bt--danger" type="button" data-droit="supprimer" data-l="supprimer">Effacer</button></div>
        <div class="nl-table"></div></div>`;
      const q = T.q('input[type=search]', o); q.value = filtre.q;
      q.addEventListener('input', () => { filtre.q = q.value; page = 0; table(o); });
      T.qq('[data-f]', o).forEach((s) => { s.value = filtre[s.dataset.f]; s.addEventListener('change', () => { filtre[s.dataset.f] = s.value; page = 0; table(o); }); });
      T.q('[data-a=import]', o).addEventListener('click', importer);
      T.q('[data-a=export]', o).addEventListener('click', () => exporterInscrits(filtrer()));
      T.qq('[data-l]', o).forEach((x) => x.addEventListener('click', () => lot(x.dataset.l)));
      corps.append(o);
    }
    table(T.q('.nl-inscrits', corps));
  }
  function table(o) {
    const l = filtrer(), pagesN = Math.max(1, Math.ceil(l.length / PAR_PAGE)), boite = T.q('.nl-table', o);
    page = Math.min(page, pagesN - 1);
    const ici = l.slice(page * PAR_PAGE, (page + 1) * PAR_PAGE);
    Object.keys(coches).forEach((id) => { if (!l.some((i) => i.id === id)) delete coches[id]; });
    boite.textContent = '';
    if (!l.length) {
      boite.append(inscrits().length ? T.vide({ icone: 'filtre', titre: 'Aucune adresse avec ces filtres', texte: 'Élargissez la recherche ou retirez un filtre' })
        : T.vide({ icone: 'newsletter', titre: 'Aucun inscrit pour le moment', texte: 'Les inscriptions faites sur le site arrivent ici aussitôt, vous pouvez aussi importer une liste' }));
      majLot(o); return;
    }
    const t = h`<div class="table-cadre"><table class="table table--cartes nl-tab"><thead><tr><th scope="col" class="nl-coche"><input type="checkbox" class="coche" aria-label="Tout sélectionner"></th><th scope="col">Adresse</th><th scope="col">Langue</th><th scope="col">Statut</th><th scope="col">Origine</th><th scope="col">Inscription</th><th scope="col"><span class="sr">Actions</span></th></tr></thead><tbody></tbody></table></div>`;
    const tb = T.q('tbody', t);
    ici.forEach((i) => {
      const off = i.statut === 'desinscrit';
      const tr = h`<table><tbody><tr class="${off ? 'est-parti' : ''}"><td class="nl-coche"><input type="checkbox" class="coche" aria-label="${'Sélectionner ' + i.email}"></td><td data-nom="Adresse"><span class="nl-adresse" data-brut>${i.email}</span>${i.exemple ? T.badge('Exemple', 'exemple') : ''}</td><td data-nom="Langue"><button class="nl-langue mono" type="button" data-droit="newsletter" aria-label="${'Langue : ' + (i.langue === 'en' ? 'anglais, passer en français' : 'français, passer en anglais')}">${i.langue === 'en' ? 'EN' : 'FR'}</button></td><td data-nom="Statut">${off ? T.badge('Désinscrit', 'neutre') : T.badge('Actif', 'vert')}</td><td data-nom="Origine" class="doux">${SOURCES[i.source] || i.source || 'Site'}</td><td data-nom="Inscription" class="doux">${T.date(i.date, 'court')}</td><td class="nl-action"><button class="bt bt--icone bt--nu" type="button" aria-label="${'Actions pour ' + i.email}">${T.icone('points', 16)}</button></td></tr></tbody></table>`.querySelector('tr');
      const c = T.q('.coche', tr);
      c.checked = !!coches[i.id];
      c.addEventListener('change', () => { if (c.checked) coches[i.id] = 1; else delete coches[i.id]; majLot(o); });
      T.q('.nl-langue', tr).addEventListener('click', () => M.changer('inscrits', i.id, { langue: i.langue === 'en' ? 'fr' : 'en' }));
      T.q('.nl-action button', tr).addEventListener('click', (ev) => T.menu(ev.currentTarget, [
        { texte: 'Copier l’adresse', icone: 'copie', faire: () => T.copier(i.email, 'Adresse copiée') },
        off ? { texte: 'Réinscrire', icone: 'recharger', droit: 'newsletter', faire: () => reinscrire(i) } : { texte: 'Désinscrire', icone: 'fermer', droit: 'newsletter', faire: () => desinscrire([i.id]) },
        '-', { texte: 'Effacer cette adresse', icone: 'corbeille', danger: true, droit: 'supprimer', faire: () => effacer([i.id]) }
      ]));
      tb.append(tr);
    });
    const tete = T.q('thead .coche', t), n = ici.filter((i) => coches[i.id]).length;
    tete.checked = n === ici.length; tete.indeterminate = n > 0 && n < ici.length;
    tete.addEventListener('change', () => { ici.forEach((i) => { if (tete.checked) coches[i.id] = 1; else delete coches[i.id]; }); table(o); });
    boite.append(t);
    boite.append(h`<div class="nl-pages"><span class="mono">${combien(l.length, 'adresse', 'adresses')}${pagesN > 1 ? ', page ' + (page + 1) + ' sur ' + pagesN : ''}</span>${pagesN > 1 ? h`<span class="rang"><button class="bt bt--mini" type="button" ${page ? '' : 'disabled'} onclick=${() => { page--; table(o); }}>Précédentes</button><button class="bt bt--mini" type="button" onclick=${() => { page++; table(o); }}>Suivantes</button></span>` : ''}</div>`);
    if (pagesN > 1) { const bs = T.qq('.nl-pages button', boite); bs[0].disabled = !page; bs[1].disabled = page >= pagesN - 1; }
    majLot(o);
  }
  function majLot(o) {
    const n = Object.keys(coches).length, b = T.q('.nl-lot', o);
    b.hidden = !n; T.q('span', b).textContent = combien(n, 'sélectionnée', 'sélectionnées');
  }
  /* plusieurs écritures, un seul rafraîchissement */
  let lotEnCours = false;
  function enLot(f) { lotEnCours = true; try { f(); } finally { lotEnCours = false; } if (vue) vue.dessiner(); }
  function lot(quoi) {
    const ids = Object.keys(coches);
    if (quoi === 'quitter') desinscrire(ids);
    else if (quoi === 'supprimer') effacer(ids);
    else if (quoi === 'ecrire') creer({ mode: 'choix', langue: 'toutes', source: 'toutes', ids: ids });
    else { enLot(() => ids.forEach((id) => M.changer('inscrits', id, { langue: quoi }))); T.message(combien(ids.length, 'adresse passée', 'adresses passées') + ' en ' + NOM_LANGUE[quoi]); }
  }
  function desinscrire(ids) {
    const l = inscrits().filter((i) => ids.indexOf(i.id) >= 0 && i.statut !== 'desinscrit');
    if (!l.length) { T.message('Ces adresses sont déjà désinscrites', { ton: 'info' }); return; }
    enLot(() => { l.forEach((i) => M.changer('inscrits', i.id, { statut: 'desinscrit', depart: new Date().toISOString() })); coches = {}; });
    T.message(l.length > 1 ? combien(l.length, 'adresse désinscrite', 'adresses désinscrites') : 'Adresse désinscrite', { annuler: () => enLot(() => l.forEach((i) => M.changer('inscrits', i.id, { statut: 'actif', depart: null }))) });
  }
  function reinscrire(i) {
    T.confirmer({ titre: 'Réinscrire cette adresse ?', texte: 'Cette personne s’est désinscrite, ne la réinscrivez que si elle vous l’a demandé', action: 'Réinscrire' }).then((oui) => { if (oui) { M.changer('inscrits', i.id, { statut: 'actif', depart: null }); T.message('Adresse réinscrite'); } });
  }
  function effacer(ids) {
    const l = inscrits().filter((i) => ids.indexOf(i.id) >= 0);
    T.confirmer({ titre: l.length > 1 ? 'Effacer ' + l.length + ' adresses ?' : 'Effacer cette adresse ?', texte: 'Les données sont effacées, y compris la trace d’une désinscription : à réserver aux demandes d’effacement', action: 'Effacer', danger: true }).then((oui) => {
      if (!oui) return;
      enLot(() => { l.forEach((i) => M.retirer('inscrits', i.id)); coches = {}; });
      T.message(l.length > 1 ? combien(l.length, 'adresse effacée', 'adresses effacées') : 'Adresse effacée', { annuler: () => enLot(() => l.slice().reverse().forEach((i) => M.ajouter('inscrits', i))) });
    });
  }
  function exporterInscrits(l) {
    if (!l.length) { T.message('Aucune adresse à exporter', { ton: 'info' }); return; }
    T.telecharger('synboli-inscrits-' + new Date().toISOString().slice(0, 10) + '.csv', T.csv([['Adresse e-mail', 'Langue', 'Statut', 'Origine', 'Date', 'Exemple']].concat(l.map((i) => [i.email, i.langue === 'en' ? 'en' : 'fr', i.statut === 'desinscrit' ? 'desinscrit' : 'actif', SOURCES[i.source] || i.source || '', String(i.date).slice(0, 10), i.exemple ? 'oui' : 'non']))), 'text/csv');
    T.message(combien(l.length, 'adresse exportée', 'adresses exportées'));
  }
  function ajouter() {
    const f = h`<form class="pile" novalidate><label class="champ"><span class="champ__nom">Adresse e-mail</span><input class="saisie" name="email" type="email" autocomplete="off" placeholder="nom@entreprise.com"></label><p class="nl-erreur petit" role="alert" hidden></p><label class="champ"><span class="champ__nom">Langue de la lettre</span><select class="saisie" name="langue"><option value="fr">Français</option><option value="en">Anglais</option></select></label><label class="nl-accord"><input type="checkbox" class="coche" name="accord"><span>Cette personne a accepté de recevoir la lettre d'information</span></label></form>`;
    const dit = (t) => { const p = T.q('.nl-erreur', f); p.textContent = t; p.hidden = !t; };
    let fen;
    function valider() {
      const v = f.elements.email.value.trim(), d = inscrits().filter((i) => plat(i.email) === plat(v))[0];
      if (!MOTIF.test(v)) { dit('Saisissez une adresse de la forme nom@entreprise.com'); f.elements.email.focus(); return false; }
      if (d) { dit(d.statut === 'desinscrit' ? 'Cette adresse s’est désinscrite, vous pouvez la réinscrire depuis la liste si elle vous l’a demandé' : 'Cette adresse est déjà inscrite'); return false; }
      if (!f.elements.accord.checked) { dit('Confirmez l’accord de cette personne'); f.elements.accord.focus(); return false; }
      M.ajouter('inscrits', { email: v.toLowerCase(), langue: f.elements.langue.value, source: 'ajout', statut: 'actif', exemple: false });
      onglet = 'inscrits'; fen.fermer(); if (vue) vue.dessiner(true);
      T.message('Adresse ajoutée');
      return false;
    }
    f.addEventListener('submit', (ev) => { ev.preventDefault(); valider(); });
    fen = T.modale({ surtitre: 'Inscrits', titre: 'Ajouter une adresse', contenu: f, actions: [{ texte: 'Annuler', ferme: true }, { texte: 'Ajouter', principal: true, ferme: false, faire: valider }] });
    setTimeout(() => f.elements.email.focus(), 60);
  }

  /* 5. Import CSV */

  function lireCsv(t) {
    t = t.replace(/^\ufeff/, '');
    const premiere = t.split(/\r?\n/)[0] || '', sep = [';', '\t', ','].map((s) => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const r = []; let l = [], c = '', dans = false;
    for (let i = 0; i < t.length; i++) {
      const x = t[i];
      if (dans) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else dans = false; } else c += x; } else if (x === '"' && !c) dans = true; else if (x === sep) { l.push(c); c = ''; } else if (x === '\n' || x === '\r') { if (x === '\r' && t[i + 1] === '\n') i++; l.push(c); if (l.some((y) => y.trim())) r.push(l); l = []; c = ''; } else c += x;
    }
    l.push(c); if (l.some((y) => y.trim())) r.push(l);
    return r;
  }
  function analyser(lignes) {
    const large = Math.max.apply(null, lignes.map((l) => l.length)), tete = !lignes[0].some((c) => MOTIF.test(c.trim()));
    const corps = tete ? lignes.slice(1) : lignes, noms = tete ? lignes[0].map((c) => c.trim()) : [];
    const cols = []; for (let i = 0; i < large; i++) cols.push(noms[i] || 'Colonne ' + (i + 1));
    let email = -1, mieux = 0;
    cols.forEach((n, i) => { const k = corps.filter((l) => MOTIF.test((l[i] || '').trim())).length; if (k > mieux) { mieux = k; email = i; } });
    const cherche = (m) => cols.findIndex((n) => m.test(plat(n)));
    return { cols, corps, email, langue: cherche(/lang|locale/), date: cherche(/date|inscri/), statut: cherche(/statut|status|etat/) };
  }
  function lireDate(t) {
    t = String(t || '').trim();
    let m = t.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/), d = null;
    if (m) d = new Date(+m[3], +m[2] - 1, +m[1], 12); else if (/^\d{4}-\d{2}-\d{2}/.test(t)) d = new Date(t.length === 10 ? t + 'T12:00:00' : t);
    return d && !isNaN(d) && d <= new Date() ? d.toISOString() : new Date().toISOString();
  }
  function importer() {
    let a = null, bilan = null, fen;
    const f = h`<div class="nl-import pile"><label class="nl-depot"><input type="file" accept=".csv,.txt,text/csv,text/plain" class="sr">${T.icone('televerser', 24)}<strong>Déposez un fichier CSV ou cliquez pour le choisir</strong><span class="doux petit">Une adresse par ligne, colonnes langue et date facultatives</span></label>
      <div class="nl-import__suite pile" hidden><p class="nl-import__nom mono"></p><div class="nl-import__colonnes"></div><div class="nl-import__bilan"></div><label class="nl-accord"><input type="checkbox" class="coche"><span>Ces personnes ont accepté de recevoir la lettre d'information</span></label></div></div>`;
    const fichier = T.q('input[type=file]', f), depot = T.q('.nl-depot', f), suite = T.q('.nl-import__suite', f), accord = T.q('.nl-accord input', f);
    function prendre(x) {
      if (!x) return;
      x.arrayBuffer().then((b) => {
        let t = new TextDecoder('utf-8').decode(b);
        if (t.indexOf('\ufffd') >= 0) t = new TextDecoder('windows-1252').decode(b);
        const l = lireCsv(t);
        if (!l.length) { T.message('Ce fichier est vide', { ton: 'alerte' }); return; }
        a = analyser(l);
        T.q('.nl-import__nom', f).textContent = x.name + ', ' + combien(a.corps.length, 'ligne', 'lignes');
        colonnes(); suite.hidden = false; bilanter();
      });
    }
    function colonnes() {
      const z = T.q('.nl-import__colonnes', f); z.textContent = '';
      [['email', 'Adresse', ''], ['langue', 'Langue', 'Français par défaut'], ['date', 'Date', 'Date du jour'], ['statut', 'Statut', 'Tous actifs']].forEach((p) => {
        const s = h`<label class="champ"><span class="champ__nom">${p[1]}</span><select class="saisie">${p[2] ? h`<option value="-1">${p[2]}</option>` : h`<option value="-1">Choisir la colonne</option>`}${a.cols.map((c, i) => h`<option value="${i}">${c}</option>`)}</select></label>`;
        const sel = T.q('select', s); sel.value = String(a[p[0]]);
        sel.addEventListener('change', () => { a[p[0]] = +sel.value; bilanter(); });
        z.append(s);
      });
    }
    function bilanter() {
      const connus = {}, vus = {};
      inscrits().forEach((i) => { connus[plat(i.email)] = i; });
      bilan = { bons: [], deja: 0, partis: 0, faux: 0, doubles: 0 };
      a.corps.forEach((l) => {
        const m = a.email < 0 ? '' : (l[a.email] || '').trim(), k = plat(m);
        if (!MOTIF.test(m)) { bilan.faux++; return; }
        if (vus[k]) { bilan.doubles++; return; }
        vus[k] = 1;
        if (connus[k]) { if (connus[k].statut === 'desinscrit') bilan.partis++; else bilan.deja++; return; }
        const s = a.statut < 0 ? '' : plat(l[a.statut]);
        bilan.bons.push({ email: m, langue: a.langue >= 0 && /^(en|ang|uk|gb|us)/.test(plat(l[a.langue]).trim()) ? 'en' : 'fr', source: 'import', statut: /desin|unsub|retir/.test(s) ? 'desinscrit' : 'actif', date: a.date >= 0 ? lireDate(l[a.date]) : new Date().toISOString(), exemple: false });
      });
      const z = T.q('.nl-import__bilan', f); z.textContent = '';
      z.append(h`<ul class="nl-bilan"><li class="est-bon"><strong>${T.nombre(bilan.bons.length)}</strong> à ajouter</li><li><strong>${T.nombre(bilan.deja)}</strong> déjà dans la liste</li><li><strong>${T.nombre(bilan.partis)}</strong> ${bilan.partis > 1 ? 'désinscrites, laissées telles quelles' : 'désinscrite, laissée telle quelle'}</li><li><strong>${T.nombre(bilan.doubles)}</strong> en double dans le fichier</li><li><strong>${T.nombre(bilan.faux)}</strong> sans adresse valable</li></ul>`);
      if (bilan.bons.length) z.append(h`<div class="table-cadre"><table class="table"><thead><tr><th scope="col">Adresse</th><th scope="col">Langue</th><th scope="col">Date</th></tr></thead><tbody>${T.brut(bilan.bons.slice(0, 5).map((i) => '<tr><td data-brut>' + e(i.email) + '</td><td>' + (i.langue === 'en' ? 'Anglais' : 'Français') + '</td><td class="doux">' + T.e(T.date(i.date, 'court')) + '</td></tr>').join(''))}</tbody></table></div>`);
      etat();
    }
    function etat() { const b = fen && T.q('.bt--plein', fen.el); if (!b) return; const n = bilan ? bilan.bons.length : 0; b.disabled = !n || !accord.checked; b.textContent = n ? 'Importer ' + combien(n, 'adresse', 'adresses') : 'Importer'; }
    fichier.addEventListener('change', () => prendre(fichier.files[0]));
    accord.addEventListener('change', etat);
    ['dragenter', 'dragover'].forEach((n) => depot.addEventListener(n, (ev) => { ev.preventDefault(); depot.classList.add('est-survolee'); }));
    ['dragleave', 'drop'].forEach((n) => depot.addEventListener(n, (ev) => { ev.preventDefault(); depot.classList.remove('est-survolee'); }));
    depot.addEventListener('drop', (ev) => prendre(ev.dataTransfer.files[0]));
    fen = T.modale({ surtitre: 'Inscrits', titre: 'Importer des adresses', contenu: f, large: true, actions: [{ texte: 'Annuler', ferme: true }, {
      texte: 'Importer', principal: true, ferme: false, faire: () => {
        const l = bilan ? bilan.bons : [];
        if (!l.length || !accord.checked) return false;
        const ids = l.map(() => M.id('in'));
        if (l.length > 150) { const d = M.lire(); d.inscrits = l.map((i, k) => Object.assign({ id: ids[k] }, i)).concat(d.inscrits); M.importer(JSON.stringify(d)); } else enLot(() => l.forEach((i, k) => M.ajouter('inscrits', Object.assign({ id: ids[k] }, i))));
        onglet = 'inscrits'; fen.fermer(); if (vue) vue.dessiner(true);
        T.message(combien(l.length, 'adresse importée', 'adresses importées'), { annuler: () => { const x = {}; ids.forEach((i) => { x[i] = 1; }); enLot(() => inscrits().forEach((i) => { if (x[i.id]) M.retirer('inscrits', i.id); })); } });
        return false;
      }
    }] });
    etat();
  }

  /* 6. Composeur */

  const TYPES = { titre: ['Titre', 'titre'], texte: ['Texte', 'texte'], image: ['Image', 'image'], bouton: ['Bouton', 'bouton'], actualites: ['Actualités', 'actualites'], filet: ['Séparation', 'moins'] };
  const idBloc = () => 'b' + Math.random().toString(36).slice(2, 8);
  function neuf(type) {
    const b = { id: idBloc(), type: type };
    if (type === 'titre') Object.assign(b, { niveau: 2, fr: '', en: '' });
    if (type === 'texte') Object.assign(b, { fr: '', en: '' });
    if (type === 'image') Object.assign(b, { image: null, alt: { fr: '', en: '' }, legende: { fr: '', en: '' } });
    if (type === 'bouton') Object.assign(b, { texte: { fr: '', en: '' }, lien: { page: 'challenge' } });
    if (type === 'actualites') Object.assign(b, { mode: 'recentes', nombre: 3, ids: [] });
    return b;
  }
  function creer(cible) {
    const r = M.ajouter('campagnes', {
      nom: 'Lettre du ' + T.date(new Date().toISOString(), 'jour'), statut: 'brouillon', maj: new Date().toISOString(), exemple: false,
      objet: { fr: '', en: '' }, apercu: { fr: '', en: '' }, cible: cible || { mode: 'filtre', langue: 'toutes', source: 'toutes', ids: [] },
      blocs: [
        Object.assign(neuf('titre'), { niveau: 1, fr: 'Les nouvelles du laboratoire', en: 'News from the lab' }), neuf('texte'),
        Object.assign(neuf('bouton'), { texte: { fr: 'Décrire un défi matériau', en: 'Submit a material challenge' } }), neuf('actualites')
      ]
    });
    T.aller('#/newsletter/' + r.id, location.hash.indexOf('/nouvelle') >= 0);
  }

  function destinataires(c) {
    const x = c.cible || {};
    return actifs().filter((i) => (x.mode === 'choix' ? (x.ids || []).indexOf(i.id) >= 0 : (!x.langue || x.langue === 'toutes' || (i.langue === 'en' ? 'en' : 'fr') === x.langue) && (!x.source || x.source === 'toutes' || i.source === x.source)));
  }
  /* ce qui manque avant un envoi : { ton: 'bloquant' | 'conseil' | 'bon', texte, vers } */
  function verifier(c) {
    const d = destinataires(c), r = [], langues = LANGUES.filter((l) => d.some((i) => (i.langue === 'en' ? 'en' : 'fr') === l));
    r.push(d.length ? { ton: 'bon', texte: combien(d.length, 'destinataire', 'destinataires') } : { ton: 'bloquant', texte: 'Aucun destinataire', vers: 'cible' });
    (langues.length ? langues : LANGUES).forEach((l) => {
      const v = NOM_LANGUE[l];
      r.push(((c.objet || {})[l] || '').trim() ? { ton: 'bon', texte: 'Objet écrit en ' + v } : { ton: 'bloquant', texte: 'Objet à écrire en ' + v, vers: 'objet', langue: l });
      if (!((c.apercu || {})[l] || '').trim()) r.push({ ton: 'conseil', texte: 'Texte d’aperçu à écrire en ' + v, vers: 'apercu', langue: l });
      (c.blocs || []).forEach((b) => {
        if ((b.type === 'titre' || b.type === 'texte') && !brut(b[l])) r.push({ ton: 'bloquant', texte: TYPES[b.type][0] + ' à écrire en ' + v, vers: b.id, langue: l });
        if (b.type === 'bouton' && !((b.texte || {})[l] || '').trim()) r.push({ ton: 'bloquant', texte: 'Texte du bouton à écrire en ' + v, vers: b.id, langue: l });
        if (b.type === 'image' && b.image && !((b.alt || {})[l] || '').trim()) r.push({ ton: 'conseil', texte: 'Description de l’image à écrire en ' + v, vers: b.id, langue: l });
      });
    });
    (c.blocs || []).forEach((b) => {
      if (b.type === 'image' && !b.image) r.push({ ton: 'bloquant', texte: 'Image à choisir', vers: b.id });
      if (b.type === 'bouton' && !/^(https?:|mailto:)/.test(adresse(b.lien, 'fr'))) r.push({ ton: 'bloquant', texte: 'Lien du bouton à compléter', vers: b.id });
      if (b.type === 'actualites' && !choisies(b).length) r.push({ ton: 'bloquant', texte: 'Actualités à choisir', vers: b.id });
      if (b.type === 'actualites' && b.mode === 'choix' && choisies(b).length < (b.ids || []).length) r.push({ ton: 'conseil', texte: 'Une actualité choisie n’est plus en ligne, elle ne sera pas reprise', vers: b.id });
    });
    if (!(c.blocs || []).length) r.push({ ton: 'bloquant', texte: 'La lettre est vide', vers: 'blocs' });
    const poids = new TextEncoder().encode(courriel(c, 'fr', { images: {} })).length;
    r.push(poids < 100 * 1024 ? { ton: 'bon', texte: 'Poids du message : ' + T.octets(poids) } : { ton: 'conseil', texte: 'Message lourd, ' + T.octets(poids) + ' : Gmail coupe au delà de 100 Ko', vers: 'blocs' });
    return r;
  }

  function composeur(el, id) {
    let c = campagne(id);
    if (!c) { el.append(T.entete({ retour: '#/newsletter', surtitre: 'Newsletter', titre: 'Lettre introuvable' }), T.vide({ icone: 'newsletter', titre: 'Cette lettre n’existe plus', texte: 'Elle a été supprimée de ce navigateur', action: h`<a class="bt" href="#/newsletter">Toutes les lettres</a>` })); return; }
    const fini = c.statut === 'envoyee';
    let ecran = M.pref('newsletter.ecran') || (matchMedia('(max-width: 720px)').matches ? 'telephone' : 'ordinateur'), moi = false, minuteur = null, rendu = null, numero = 0;
    const l = () => (T.langue === 'en' ? 'en' : 'fr');

    const racine = h`<div class="nl nl--composeur"></div>`;
    const actions = fini
      ? [h`<button class="bt" type="button" data-droit="exporter" onclick=${(ev) => menuExport(ev.currentTarget)}>${T.icone('telecharger', 16)}Exporter</button>`, h`<button class="bt bt--plein" type="button" data-droit="newsletter" onclick=${() => { const n = dupliquer(c); T.aller('#/newsletter/' + n.id); }}>${T.icone('copie', 16)}Reprendre cette lettre</button>`]
      : [h`<button class="bt" type="button" data-droit="exporter" onclick=${(ev) => menuExport(ev.currentTarget)}>${T.icone('telecharger', 16)}Exporter</button>`, h`<button class="bt" type="button" data-droit="newsletter" onclick=${essai}>${T.icone('envoyer', 16)}Envoi test</button>`, h`<button class="bt bt--plein" type="button" data-droit="newsletter" onclick=${envoyer}>Vérifier et envoyer</button>`];
    racine.append(T.entete({ retour: '#/newsletter?onglet=campagnes', retourTexte: 'Newsletter', surtitre: fini ? (c.envoi && c.envoi.simule ? 'Envoi simulé' : 'Lettre envoyée') : 'Brouillon', titre: c.nom || 'Lettre sans nom', texte: fini ? (c.envoi && c.envoi.simule ? 'Envoi simulé le ' + T.date(c.envoi.date, 'complet') + ', aucun courriel n’est parti' : 'Lettre d’exemple, envoi fictif du ' + T.date(dateDe(c), 'court')) : 'Chaque modification est gardée aussitôt', actions }));
    const titre = T.q('h1, h2', racine);
    const zone = h`<div class="nl-atelier" data-volet="ecrire">
      <div class="segments nl-volets" role="group" aria-label="Volet affiché"><button type="button" data-v="ecrire" aria-pressed="true">${fini ? 'Résultats' : 'Écrire'}</button><button type="button" data-v="voir" aria-pressed="false">Aperçu</button></div>
      <div class="nl-atelier__saisie"></div>
      <aside class="nl-atelier__apercu" aria-label="Aperçu de la lettre">
        <div class="nl-apercu__barre"><div class="segments" role="group" aria-label="Langue de la lettre"><button type="button" data-langue="fr">Français</button><button type="button" data-langue="en">Anglais</button></div><div class="segments" role="group" aria-label="Écran de l'aperçu"><button type="button" data-ecran="ordinateur">${T.icone('ordinateur', 16)}<span>Ordinateur</span></button><button type="button" data-ecran="telephone">${T.icone('mobile', 16)}<span>Téléphone</span></button></div></div>
        <div class="nl-apercu__scene"><div class="nl-courrier"><header class="nl-courrier__tete"><img class="nl-courrier__rond" src="../assets/img/symbole-synboli.svg" width="40" height="40" alt=""><span class="nl-courrier__de"><strong>Synboli</strong><span data-brut></span></span><span class="nl-courrier__objet"></span><span class="nl-courrier__apercu"></span></header><div class="nl-courrier__cadre"><iframe title="Aperçu de la lettre" sandbox="allow-same-origin"></iframe></div></div></div>
      </aside></div>`;
    racine.append(zone);
    el.append(racine);
    const saisie = T.q('.nl-atelier__saisie', zone), cadre = T.q('iframe', zone), scene = T.q('.nl-apercu__scene', zone), courrier = T.q('.nl-courrier', zone);
    T.q('.nl-courrier__de span', zone).textContent = coordonnees().email;
    T.qq('[data-v]', zone).forEach((b) => b.addEventListener('click', () => { zone.dataset.volet = b.dataset.v; T.qq('[data-v]', zone).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); mesurer(); }));
    T.qq('[data-langue]', zone).forEach((b) => b.addEventListener('click', () => { if (l() !== b.dataset.langue) T.changerLangue(b.dataset.langue); }));
    T.qq('[data-ecran]', zone).forEach((b) => b.addEventListener('click', () => { ecran = b.dataset.ecran; M.pref('newsletter.ecran', ecran); etat(); mesurer(); }));

    function etat() {
      T.qq('[data-langue]', zone).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.langue === l())));
      T.qq('[data-ecran]', zone).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ecran === ecran)));
      zone.dataset.ecran = ecran;
    }
    /* l'aperçu garde sa vraie largeur et se réduit à l'échelle du volet */
    function mesurer() {
      const L = ecran === 'telephone' ? 375 : 680, place = scene.clientWidth;
      if (!place) return;
      const k = Math.min(1, place / (L + 2));
      courrier.style.width = L + 'px';
      const d = cadre.contentDocument;
      if (d && d.body) { cadre.style.height = '10px'; cadre.style.height = Math.max(200, d.documentElement.scrollHeight) + 'px'; }
      courrier.style.transform = k < 1 ? 'scale(' + k + ')' : '';
      T.q('.nl-apercu__scene', zone).style.height = Math.ceil(courrier.offsetHeight * k) + 'px';
      courrier.style.marginLeft = Math.max(0, (place - L * k) / 2) + 'px';
    }
    function apercu() {
      const n = ++numero;
      T.q('.nl-courrier__objet', zone).textContent = (c.objet || {})[l()] || 'Objet à écrire en ' + NOM_LANGUE[l()];
      T.q('.nl-courrier__objet', zone).classList.toggle('est-vide', !(c.objet || {})[l()]);
      T.q('.nl-courrier__apercu', zone).textContent = (c.apercu || {})[l()] || '';
      imagesPour(c).then((i) => {
        if (n !== numero || !cadre.isConnected) return;
        const s = courriel(c, l(), { images: i, repere: !fini });
        if (s === rendu) return;
        rendu = s;
        const d = cadre.contentDocument;
        if (d && d.body && d.body.childElementCount && d.documentElement.lang) {
          const x = new DOMParser().parseFromString(s, 'text/html');
          d.documentElement.lang = l(); d.head.innerHTML = x.head.innerHTML; d.body.innerHTML = x.body.innerHTML; d.body.setAttribute('style', x.body.getAttribute('style'));
          suivre(d);
        } else cadre.srcdoc = s;
      });
    }
    function suivre(d) {
      d.querySelectorAll('img').forEach((i) => { if (!i.complete) i.addEventListener('load', mesurer); });
      mesurer();
      if (d.fonts && d.fonts.ready) d.fonts.ready.then(mesurer);
    }
    cadre.addEventListener('load', () => {
      const d = cadre.contentDocument;
      if (!d) return;
      d.addEventListener('click', (ev) => {
        ev.preventDefault();
        const b = ev.target.closest && ev.target.closest('[data-bloc]');
        if (b && !fini) viser(b.getAttribute('data-bloc'));
      });
      suivre(d);
    });
    function viser(cle) {
      const cible = T.q('[data-cle="' + cle + '"]', saisie);
      if (!cible) return;
      if (zone.dataset.volet !== 'ecrire') T.q('[data-v=ecrire]', zone).click();
      cible.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      const f = T.q('[contenteditable], input:not([type=hidden]), textarea, select, .bt', cible) || cible;
      f.focus({ preventScroll: true });
      cible.classList.add('est-vise'); setTimeout(() => cible.classList.remove('est-vise'), 1400);
    }
    function garder(tout) {
      clearTimeout(minuteur);
      minuteur = setTimeout(vider, 300);
      apercu();
      if (tout) controles();
    }
    function vider() {
      clearTimeout(minuteur); minuteur = null;
      if (!campagne(id)) return;
      moi = true;
      M.changer('campagnes', id, { nom: c.nom, objet: c.objet, apercu: c.apercu, blocs: c.blocs, cible: c.cible, tests: c.tests || [], maj: new Date().toISOString() });
      moi = false;
    }
    T.surQuitter(() => { if (minuteur) vider(); });

    /* champs simples, dans la langue en cours */
    function ligne(o) {
      const i = h`<label class="champ" ${o.cle ? 'data-cle' : 'data-x'}="${o.cle || ''}"><span class="champ__nom">${o.nom}${o.langue === false ? '' : h`<span class="nl-langue-champ mono">${l().toUpperCase()}</span>`}</span><input class="saisie" type="${o.type || 'text'}" maxlength="${o.max || 200}" data-droit="newsletter">${o.aide ? h`<span class="champ__aide">${o.aide}</span>` : ''}</label>`;
      const s = T.q('input', i);
      s.value = o.valeur || ''; if (o.langue !== false) s.lang = l(); if (o.exemple) s.placeholder = o.exemple;
      s.addEventListener('input', () => { o.sur(s.value); garder(true); });
      return i;
    }
    function manque(b) {
      const autre = l() === 'fr' ? 'en' : 'fr', v = b.type === 'bouton' ? b.texte || {} : b.type === 'image' ? b.alt || {} : b;
      const vide = (x) => !brut(v[x]);
      return /^(titre|texte|bouton|image)$/.test(b.type) && !(b.type === 'image' && !b.image) && vide(autre) && !vide(l()) ? autre : '';
    }
    function editeur(b, i) {
      const li = h`<li class="nl-bloc" data-cle="${b.id}"><header class="nl-bloc__tete"><button class="nl-bloc__poignee" type="button" data-droit="newsletter" aria-label="${'Déplacer le bloc ' + TYPES[b.type][0] + ', flèches haut et bas'}">${T.icone('glisser', 16)}</button><span class="mono">${T.icone(TYPES[b.type][1], 14)}${TYPES[b.type][0]}</span><span class="nl-bloc__alerte"></span><button class="bt bt--icone bt--nu" type="button" data-droit="newsletter" data-a="copie" aria-label="Dupliquer le bloc" data-bulle="Dupliquer">${T.icone('copie', 14)}</button><button class="bt bt--icone bt--nu" type="button" data-droit="newsletter" data-a="retirer" aria-label="Retirer le bloc" data-bulle="Retirer">${T.icone('corbeille', 14)}</button></header><div class="nl-bloc__corps"></div></li>`;
      const corps = T.q('.nl-bloc__corps', li);
      const alerter = () => { const m = manque(b), z = T.q('.nl-bloc__alerte', li); z.textContent = ''; if (m) z.append(h`<button class="nl-manque mono" type="button" onclick=${() => T.changerLangue(m)}>${'À traduire en ' + NOM_LANGUE[m]}</button>`); };
      const change = () => { alerter(); garder(true); };
      T.q('[data-a=copie]', li).addEventListener('click', () => { const n = copie(b); n.id = idBloc(); c.blocs.splice(c.blocs.indexOf(b) + 1, 0, n); blocs(); garder(true); viser(n.id); });
      T.q('[data-a=retirer]', li).addEventListener('click', () => { const k = c.blocs.indexOf(b); c.blocs.splice(k, 1); blocs(); garder(true); T.message('Bloc retiré', { annuler: () => { c.blocs.splice(k, 0, b); blocs(); garder(true); } }); });
      if (b.type === 'titre' || b.type === 'texte') {
        const s = C().saisieRiche({ valeur: b[l()] || '', langue: l(), nom: TYPES[b.type][0] + ' en ' + NOM_LANGUE[l()], exemple: b.type === 'titre' ? 'Écrivez le titre' : 'Écrivez le texte', sur: (v) => { b[l()] = v; change(); } });
        s.el.classList.add(b.type === 'titre' ? 'nl-saisie--titre' : 'nl-saisie--texte');
        s.el.setAttribute('data-droit', 'newsletter');
        corps.append(s.el);
        const o = h`<div class="nl-bloc__outils"></div>`;
        if (b.type === 'titre') {
          const g = h`<div class="segments" role="group" aria-label="Taille du titre"><button type="button" data-droit="newsletter" data-n="1">Grand</button><button type="button" data-droit="newsletter" data-n="2">Moyen</button></div>`;
          const pose = () => T.qq('[data-n]', g).forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.n === (b.niveau === 2 ? 2 : 1))));
          T.qq('[data-n]', g).forEach((x) => x.addEventListener('click', () => { b.niveau = +x.dataset.n; pose(); garder(); })); pose();
          o.append(g);
        } else {
          [['gras', 'Gras', 'strong'], ['italique', 'Italique', 'em']].forEach((x) => { const y = h`<button class="bt bt--icone bt--nu" type="button" data-droit="newsletter" aria-label="${x[1]}" data-bulle="${x[1]}">${T.icone(x[0], 16)}</button>`; y.addEventListener('pointerdown', (ev) => ev.preventDefault()); y.addEventListener('click', () => s.formater(x[2])); o.append(y); });
          const y = h`<button class="bt bt--icone bt--nu" type="button" data-droit="newsletter" aria-label="Lien" data-bulle="Lien">${T.icone('lien', 16)}</button>`;
          y.addEventListener('pointerdown', (ev) => ev.preventDefault()); y.addEventListener('click', () => poserLien(s, (v) => { b[l()] = v; change(); })); o.append(y);
        }
        corps.append(o);
      }
      if (b.type === 'image') {
        const v = h`<button class="nl-image" type="button" data-droit="newsletter"><span class="nl-image__vue">${T.icone('image', 22)}</span><span>${b.image ? 'Changer d’image' : 'Choisir une image'}</span></button>`;
        if (b.image) adresseImage(b.image).then((u) => { if (u) { const im = new Image(); im.alt = ''; im.src = u; T.q('.nl-image__vue', v).replaceChildren(im); } });
        v.addEventListener('click', () => C().choisirImage({ titre: 'Image de la lettre', courant: b.image ? Object.assign({ alt: b.alt }, b.image) : null }).then((x) => {
          if (!x) return;
          /* la légende décrivait l'ancienne photo : elle part avec elle, sauf si seule la taille du fichier change */
          const photo = (i) => (i ? i.media || String(i.src).replace(/-\d+(\.\w+)$/, '$1') : ''), avant = photo(b.image), legende = b.legende;
          b.image = x.media ? { media: x.media } : { src: x.src }; b.alt = Object.assign({ fr: '', en: '' }, x.alt);
          if (avant && avant !== photo(b.image) && legende && (legende.fr || legende.en)) {
            b.legende = { fr: '', en: '' };
            T.message('Légende retirée, elle décrivait l’ancienne photo', { ton: 'info', annuler: () => { b.legende = legende; blocs(); garder(true); } });
          }
          blocs(); garder(true);
        }));
        corps.append(v, ligne({ nom: 'Description, lue quand l’image ne s’affiche pas', valeur: (b.alt || {})[l()], sur: (x) => { b.alt = b.alt || {}; b.alt[l()] = x; alerter(); } }), ligne({ nom: 'Légende, facultative', valeur: (b.legende || {})[l()], sur: (x) => { b.legende = b.legende || {}; b.legende[l()] = x; } }));
      }
      if (b.type === 'bouton') {
        corps.append(ligne({ nom: 'Texte du bouton', max: 60, valeur: (b.texte || {})[l()], sur: (x) => { b.texte = b.texte || {}; b.texte[l()] = x; alerter(); } }));
        const s = h`<label class="champ"><span class="champ__nom">Page ouverte</span><select class="saisie" data-droit="newsletter">${pages().map((p) => h`<option value="${p.id}">${p.nom}</option>`)}<option value="*">Autre adresse</option></select></label>`, sel = T.q('select', s);
        const u = ligne({ nom: 'Adresse complète', langue: false, type: 'url', exemple: 'https://', valeur: (b.lien || {}).url, sur: (x) => { b.lien = { url: x.trim() }; } });
        sel.value = b.lien && b.lien.url != null ? '*' : (b.lien || {}).page || 'index'; u.hidden = sel.value !== '*';
        sel.addEventListener('change', () => { b.lien = sel.value === '*' ? { url: '' } : { page: sel.value }; u.hidden = sel.value !== '*'; if (!u.hidden) { T.q('input', u).value = ''; T.q('input', u).focus(); } garder(true); });
        corps.append(s, u);
      }
      if (b.type === 'actualites') {
        const g = h`<div class="segments" role="group" aria-label="Actualités reprises"><button type="button" data-droit="newsletter" data-m="recentes">Les plus récentes</button><button type="button" data-droit="newsletter" data-m="choix">À choisir</button></div>`, z = h`<div class="nl-actus"></div>`;
        const pose = () => {
          T.qq('[data-m]', g).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.m === (b.mode === 'choix' ? 'choix' : 'recentes'))));
          z.textContent = '';
          const tous = actualites();
          if (b.mode === 'choix') {
            z.append(h`<ul class="nl-actus__liste">${tous.map((a) => {
              const x = a[l()] || a.fr || a.en || {}, li2 = h`<li><label><input type="checkbox" class="coche" data-droit="newsletter"><span><span class="mono">${dateLettre(a.date, 'fr')}</span><span>${brut(x.titre)}</span></span></label></li>`, k = T.q('input', li2);
              k.checked = (b.ids || []).indexOf(a.id) >= 0;
              k.addEventListener('change', () => { b.ids = (b.ids || []).filter((y) => y !== a.id); if (k.checked) b.ids.push(a.id); garder(true); });
              return li2;
            })}</ul>`);
          } else {
            const s = h`<label class="champ champ--ligne"><span class="champ__nom">Nombre d'actualités</span><select class="saisie" data-droit="newsletter">${[1, 2, 3, 4, 5].map((n) => h`<option value="${n}">${n}</option>`)}</select></label>`, sel = T.q('select', s);
            sel.value = String(b.nombre || 3); sel.addEventListener('change', () => { b.nombre = +sel.value; garder(true); });
            z.append(s);
          }
          z.append(h`<p class="petit doux">Seules les actualités en ligne sur le site sont proposées, dans la langue de chaque lecteur</p>`);
        };
        T.qq('[data-m]', g).forEach((x) => x.addEventListener('click', () => { b.mode = x.dataset.m; if (b.mode === 'choix' && !(b.ids || []).length) b.ids = actualites().slice(0, b.nombre || 3).map((a) => a.id); pose(); garder(true); }));
        corps.append(g, z); pose();
      }
      if (b.type === 'filet') corps.append(h`<p class="petit doux">Un filet fin entre deux parties de la lettre</p>`);
      alerter();
      return li;
    }
    function poserLien(s, fait) {
      const sel = getSelection();
      if (!sel.rangeCount || sel.isCollapsed || !s.el.contains(sel.anchorNode)) { T.message('Sélectionnez d’abord les mots du lien', { ton: 'info' }); return; }
      const r = sel.getRangeAt(0).cloneRange(), deja = (sel.anchorNode.parentElement || s.el).closest('a');
      const f = h`<label class="champ"><span class="champ__nom">Adresse du lien</span><input class="saisie" type="url" placeholder="https://"></label>`, i = T.q('input', f);
      if (deja && s.el.contains(deja)) i.value = deja.getAttribute('href') || '';
      let fen;
      const poser = () => {
        const v = i.value.trim(), u = /^(https?:\/\/|mailto:)\S+$/i.test(v) ? v : /^[^\s@]+@[^\s@]+\.\w+$/.test(v) ? 'mailto:' + v : /^[\w-]+(\.[\w-]+)+/.test(v) ? 'https://' + v : '';
        if (v && !u) { i.setAttribute('aria-invalid', 'true'); i.focus(); return false; }
        fen.fermer();
        s.el.focus(); const x = getSelection(); x.removeAllRanges(); x.addRange(r);
        document.execCommand('unlink'); if (u) document.execCommand('createLink', false, u);
        fait(s.lire());
        return false;
      };
      i.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); poser(); } });
      fen = T.modale({ surtitre: 'Texte', titre: 'Poser un lien', contenu: f, actions: [{ texte: 'Annuler', ferme: true }, { texte: 'Poser le lien', principal: true, ferme: false, faire: poser }] });
      setTimeout(() => i.focus(), 60);
    }

    let liste = null;
    function blocs() {
      const boite = T.q('.nl-blocs', saisie);
      boite.textContent = '';
      liste = h`<ol class="nl-liste-blocs"></ol>`;
      (c.blocs = c.blocs || []).forEach((b, i) => { b.id = b.id || idBloc(); liste.append(editeur(b, i)); });
      boite.append(liste);
      C().reordonner(liste, { items: '.nl-bloc', poignee: '.nl-bloc__poignee', nom: (li) => T.q('.nl-bloc__tete .mono', li).textContent.trim(), sur: (de, vers) => { c.blocs.splice(vers, 0, c.blocs.splice(de, 1)[0]); garder(true); } });
      if (!c.blocs.length) boite.append(h`<p class="nl-aucun doux">La lettre est vide, ajoutez un premier bloc</p>`);
    }
    function cible() {
      const z = T.q('.nl-cible', saisie), x = c.cible = Object.assign({ mode: 'filtre', langue: 'toutes', source: 'toutes', ids: [] }, c.cible);
      z.textContent = '';
      const g = h`<div class="segments" role="group" aria-label="Choix des destinataires"><button type="button" data-droit="newsletter" data-m="filtre">Par langue et origine</button><button type="button" data-droit="newsletter" data-m="choix">À la main</button></div>`;
      T.qq('[data-m]', g).forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.m === (x.mode === 'choix' ? 'choix' : 'filtre'))); b.addEventListener('click', () => { if (b.dataset.m === 'choix' && !(x.ids || []).length) x.ids = destinataires(c).map((i) => i.id); x.mode = b.dataset.m; cible(); garder(true); }); });
      z.append(g);
      if (x.mode === 'choix') {
        const l2 = actifs(), u = h`<ul class="nl-choix">${l2.map((i) => { const li = h`<li><label><input type="checkbox" class="coche" data-droit="newsletter"><span data-brut>${i.email}</span><span class="mono pale">${i.langue === 'en' ? 'EN' : 'FR'}</span></label></li>`, k = T.q('input', li); k.checked = x.ids.indexOf(i.id) >= 0; k.addEventListener('change', () => { x.ids = x.ids.filter((y) => y !== i.id); if (k.checked) x.ids.push(i.id); compter(); garder(true); }); return li; })}</ul>`;
        z.append(h`<div class="rang"><button class="bt bt--mini" type="button" data-droit="newsletter" onclick=${() => { x.ids = l2.map((i) => i.id); cible(); garder(true); }}>Tout cocher</button><button class="bt bt--mini" type="button" data-droit="newsletter" onclick=${() => { x.ids = []; cible(); garder(true); }}>Tout décocher</button></div>`, u);
      } else {
        const d = h`<div class="nl-deux"><label class="champ"><span class="champ__nom">Langue</span><select class="saisie" data-droit="newsletter"><option value="toutes">Toutes</option><option value="fr">Français</option><option value="en">Anglais</option></select></label><label class="champ"><span class="champ__nom">Origine</span><select class="saisie" data-droit="newsletter"><option value="toutes">Toutes</option>${Object.keys(SOURCES).map((s) => h`<option value="${s}">${SOURCES[s]}</option>`)}</select></label></div>`, s = T.qq('select', d);
        s[0].value = x.langue || 'toutes'; s[1].value = x.source || 'toutes';
        s[0].addEventListener('change', () => { x.langue = s[0].value; compter(); garder(true); }); s[1].addEventListener('change', () => { x.source = s[1].value; compter(); garder(true); });
        z.append(d);
      }
      const p = h`<p class="nl-compte" role="status"></p>`; z.append(p);
      const compter = () => { const d = destinataires(c), en = d.filter((i) => i.langue === 'en').length; p.textContent = ''; p.append(h`<strong>${T.nombre(d.length)}</strong> <span>${(d.length > 1 ? 'destinataires' : 'destinataire') + ', ' + T.nombre(d.length - en) + ' en français et ' + T.nombre(en) + ' en anglais'}</span>`); };
      compter();
    }
    function controles() {
      const z = T.q('.nl-controles', saisie);
      if (!z) return;
      const r = verifier(c), n = r.filter((x) => x.ton === 'bloquant').length;
      z.textContent = '';
      z.append(h`<ul>${r.sort((a, b) => ['bloquant', 'conseil', 'bon'].indexOf(a.ton) - ['bloquant', 'conseil', 'bon'].indexOf(b.ton)).map((x) => h`<li class="${'est-' + x.ton}">${T.icone(x.ton === 'bon' ? 'coche' : x.ton === 'bloquant' ? 'alerte' : 'info', 16)}${x.vers ? h`<button type="button" onclick=${() => { if (x.langue && x.langue !== l()) { T.changerLangue(x.langue); setTimeout(() => viser(x.vers), 80); } else viser(x.vers); }}>${x.texte}</button>` : h`<span>${x.texte}</span>`}</li>`)}</ul>`);
      T.q('.nl-controles__etat', saisie).textContent = n ? combien(n, 'point à régler', 'points à régler') : 'Prête à envoyer';
    }
    function ecrire() {
      const haut = saisie.scrollTop;
      saisie.textContent = '';
      if (fini) { resultats(saisie, c); return; }
      saisie.append(
        h`<section class="fiche"><header class="fiche__tete"><h2 class="fiche__titre">Enveloppe</h2></header><div class="fiche__corps pile nl-enveloppe"></div></section>`,
        h`<section class="fiche" data-cle="blocs"><header class="fiche__tete"><h2 class="fiche__titre">Contenu</h2><span class="fiche__num">${l() === 'en' ? 'Version anglaise' : 'Version française'}</span></header><div class="fiche__corps"><div class="nl-blocs"></div><div class="nl-ajout" role="group" aria-label="Ajouter un bloc"><span class="mono">Ajouter</span>${Object.keys(TYPES).map((t) => h`<button class="bt bt--mini" type="button" data-droit="newsletter" onclick=${() => { const b = neuf(t); c.blocs.push(b); blocs(); garder(true); viser(b.id); }}>${T.icone(TYPES[t][1], 14)}${TYPES[t][0]}</button>`)}</div></div></section>`,
        h`<section class="fiche" data-cle="cible"><header class="fiche__tete"><h2 class="fiche__titre">Destinataires</h2></header><div class="fiche__corps pile nl-cible"></div></section>`,
        h`<section class="fiche"><header class="fiche__tete"><h2 class="fiche__titre">Vérifications</h2><span class="fiche__num nl-controles__etat" role="status"></span></header><div class="fiche__corps nl-controles"></div></section>`
      );
      T.q('.nl-enveloppe', saisie).append(
        ligne({ nom: 'Nom de la lettre, visible par vous seulement', langue: false, max: 80, valeur: c.nom, sur: (v) => { c.nom = v; if (titre) titre.textContent = v || 'Lettre sans nom'; } }),
        ligne({ cle: 'objet', nom: 'Objet', max: 120, valeur: (c.objet || {})[l()], sur: (v) => { c.objet = c.objet || {}; c.objet[l()] = v; } }),
        ligne({ cle: 'apercu', nom: 'Texte d’aperçu', max: 140, aide: 'La ligne grise lue après l’objet dans la boîte de réception', valeur: (c.apercu || {})[l()], sur: (v) => { c.apercu = c.apercu || {}; c.apercu[l()] = v; } })
      );
      blocs(); cible(); controles();
      saisie.scrollTop = haut;
    }
    function menuExport(b) {
      T.menu(b, [
        { texte: 'Archive en français', icone: 'telecharger', note: 'HTML, texte et images', droit: 'exporter', faire: () => exporterHtml(c, 'fr') },
        { texte: 'Archive en anglais', icone: 'telecharger', note: 'HTML, texte et images', droit: 'exporter', faire: () => exporterHtml(c, 'en') },
        '-', { texte: 'Copier le HTML affiché', icone: 'code', faire: () => imagesPour(c).then((i) => T.copier(courriel(c, l(), { images: i }), 'HTML copié')) },
        { texte: 'Ouvrir dans un onglet', icone: 'externe', faire: ouvrirOnglet }
      ]);
    }
    function ouvrirOnglet() {
      const w = window.open('', '_blank');
      imagesPour(c).then((i) => { const u = URL.createObjectURL(new Blob([courriel(c, l(), { images: i })], { type: 'text/html;charset=utf-8' })); if (w) w.location.href = u; else T.message('Votre navigateur a bloqué l’ouverture de l’onglet', { ton: 'alerte' }); });
    }
    function essai() {
      vider();
      const f = h`<form class="pile" novalidate><p class="nl-demo">${T.icone('info', 18)}<span>En démonstration, aucun courriel ne part : l'envoi test est simulé, vous voyez exactement le message qui serait reçu</span></p><label class="champ"><span class="champ__nom">Adresse de test</span><input class="saisie" type="email" name="a" placeholder="nom@entreprise.com"></label><p class="nl-erreur petit" role="alert" hidden></p><div class="champ"><span class="champ__nom">Version</span><div class="segments" role="group" aria-label="Version de la lettre"><button type="button" data-l="fr">Français</button><button type="button" data-l="en">Anglais</button></div></div></form>`;
      let v = l(), fen; const a = f.elements.a, bs = T.qq('[data-l]', f), pose = () => bs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === v)));
      bs.forEach((b) => b.addEventListener('click', () => { v = b.dataset.l; pose(); })); pose();
      a.value = M.pref('newsletter.test') || '';
      const faire = () => {
        if (!MOTIF.test(a.value.trim())) { const p = T.q('.nl-erreur', f); p.textContent = 'Saisissez une adresse de la forme nom@entreprise.com'; p.hidden = false; a.focus(); return false; }
        M.pref('newsletter.test', a.value.trim());
        c.tests = (c.tests || []).concat([{ date: new Date().toISOString(), a: a.value.trim(), langue: v }]).slice(-10); vider();
        const poids = new TextEncoder().encode(courriel(c, v, { images: {} })).length;
        fen.fermer();
        T.modale({ surtitre: 'Envoi test simulé', titre: 'Aucun courriel n’est parti', contenu: h`<div class="pile"><dl class="nl-recap"><div><dt>Destinataire</dt><dd data-brut>${a.value.trim()}</dd></div><div><dt>Objet</dt><dd>${(c.objet || {})[v] || 'Objet à écrire'}</dd></div><div><dt>Version</dt><dd>${v === 'en' ? 'Anglaise' : 'Française'}</dd></div><div><dt>Poids</dt><dd>${T.octets(poids)}</dd></div></dl><p class="doux">Une fois le service d'envoi relié, ce message arriverait dans cette boîte</p></div>`, actions: [{ texte: 'Fermer', ferme: true }, { texte: 'Voir le message', principal: true, faire: () => { if (v !== l()) T.changerLangue(v); ouvrirOnglet(); } }] });
        return false;
      };
      f.addEventListener('submit', (ev) => { ev.preventDefault(); faire(); });
      fen = T.modale({ surtitre: 'Newsletter', titre: 'Envoi test', contenu: f, actions: [{ texte: 'Annuler', ferme: true }, { texte: 'Simuler l’envoi test', principal: true, ferme: false, faire }] });
      setTimeout(() => a.focus(), 60);
    }
    function envoyer() {
      vider();
      const r = verifier(c), non = r.filter((x) => x.ton === 'bloquant'), d = destinataires(c), en = d.filter((i) => i.langue === 'en').length;
      if (non.length) {
        const f2 = T.modale({ surtitre: 'Newsletter', titre: combien(non.length, 'point à régler', 'points à régler') + ' avant l’envoi', contenu: h`<ul class="nl-controles nl-controles--modale">${non.map((x) => h`<li class="est-bloquant">${T.icone('alerte', 16)}<button type="button" onclick=${() => { f2.fermer(); if (x.langue && x.langue !== l()) T.changerLangue(x.langue); setTimeout(() => viser(x.vers), 120); }}>${x.texte}</button></li>`)}</ul>`, actions: [{ texte: 'Reprendre la lettre', principal: true, ferme: true }] });
        return;
      }
      const f = h`<div class="pile"><p class="nl-demo">${T.icone('info', 18)}<span>En démonstration, aucun courriel ne part : l'envoi est simulé et la lettre passe dans l'historique</span></p><dl class="nl-recap"><div><dt>Objet en français</dt><dd>${(c.objet || {}).fr || 'Non utilisé'}</dd></div><div><dt>Objet en anglais</dt><dd>${(c.objet || {}).en || 'Non utilisé'}</dd></div><div><dt>Destinataires</dt><dd>${T.nombre(d.length - en) + ' en français, ' + T.nombre(en) + ' en anglais'}</dd></div></dl><div class="nl-progres" hidden><div class="nl-progres__barre"><span></span></div><p class="mono" role="status"></p></div></div>`;
      let lance = false;
      const fen = T.modale({ surtitre: 'Newsletter', titre: 'Envoyer à ' + combien(d.length, 'personne', 'personnes') + ' ?', contenu: f, actions: [{ texte: 'Annuler', ferme: true }, {
        texte: 'Simuler l’envoi', principal: true, ferme: false, faire: () => {
          if (lance) return false;
          lance = true;
          const p = T.q('.nl-progres', f), s = T.q('span', p), t = T.q('p', p); p.hidden = false;
          T.qq('button', fen.el).forEach((b) => { b.disabled = true; });
          const calme = matchMedia('(prefers-reduced-motion: reduce)').matches, debut = performance.now(), duree = calme ? 60 : 1500;
          const pas = (m) => {
            const k = Math.min(1, (m - debut) / duree);
            s.style.transform = 'scaleX(' + k + ')'; t.textContent = T.nombre(Math.round(k * d.length)) + ' sur ' + T.nombre(d.length) + ', envoi simulé';
            if (k < 1) { requestAnimationFrame(pas); return; }
            const maintenant = new Date().toISOString();
            moi = true;
            M.changer('campagnes', id, { statut: 'envoyee', maj: maintenant, envoi: { date: maintenant, destinataires: d.length, fr: d.length - en, en: en, simule: true }, resultats: null }, 'Lettre « ' + (c.nom || 'sans nom') + ' » : envoi simulé');
            moi = false;
            setTimeout(() => { fen.fermer(); T.message('Envoi simulé, aucun courriel n’est parti'); redessiner(); }, calme ? 0 : 350);
          };
          requestAnimationFrame(pas);
          return false;
        }
      }] });
    }
    function redessiner() { racine.remove(); composeur(el, id); }

    etat(); ecrire(); apercu();
    const ro = window.ResizeObserver ? new ResizeObserver(() => mesurer()) : null;
    if (ro) { ro.observe(scene.parentNode); T.surQuitter(() => ro.disconnect()); }
    vue = {
      dessiner() { if (moi || minuteur) return; const n = campagne(id); if (!n) { T.aller('#/newsletter?onglet=campagnes', true); return; } if (n.statut !== c.statut) { redessiner(); return; } if (JSON.stringify(n.blocs) !== JSON.stringify(c.blocs) || JSON.stringify(n.objet) !== JSON.stringify(c.objet)) { c = n; ecrire(); } apercu(); },
      langue() { rendu = null; etat(); ecrire(); apercu(); }
    };
  }

  /* résultats d'une lettre partie */
  function resultats(z, c) {
    const r = c.resultats, envoi = c.envoi || {};
    if (!r) {
      z.append(h`<section class="fiche"><header class="fiche__tete"><h2 class="fiche__titre">Résultats</h2>${T.badge('Envoi simulé', 'vert')}</header><div class="fiche__corps pile"><p class="nl-grand"><strong>${T.nombre(envoi.destinataires || 0)}</strong> <span>${(envoi.destinataires > 1 ? 'destinataires' : 'destinataire') + ', ' + T.nombre(envoi.fr || 0) + ' en français et ' + T.nombre(envoi.en || 0) + ' en anglais'}</span></p><p class="nl-demo">${T.icone('info', 18)}<span>Aucun courriel n'est parti, il n'y a donc rien à mesurer : une fois le service d'envoi relié, les ouvertures, les clics et les désinscriptions s'affichent ici</span></p></div></section>`);
      return;
    }
    z.append(h`<section class="fiche"><header class="fiche__tete"><h2 class="fiche__titre">Résultats</h2>${c.exemple ? T.badge('Exemple', 'exemple') : ''}</header><div class="fiche__corps pile"><p class="doux petit">${c.exemple ? 'Chiffres fictifs, pour montrer la présentation des résultats' : ''}</p>
      <ol class="nl-entonnoir">${[['Envoyées', r.envoyes], ['Ouvertes', r.ouvertures], ['Avec un clic', r.clics]].map((x) => h`<li><span class="nl-entonnoir__nom">${x[0]}</span><span class="nl-entonnoir__rail" aria-hidden="true"><span style="${'width:' + (r.envoyes ? x[1] / r.envoyes * 100 : 0) + '%'}"></span></span><span class="nl-entonnoir__val"><strong>${T.nombre(x[1])}</strong><span class="mono">${pourcent(x[1], r.envoyes)}</span></span></li>`)}</ol>
      <dl class="nl-recap"><div><dt>Désinscriptions</dt><dd>${T.nombre(r.desinscriptions || 0)}</dd></div>${(r.liens || []).map((x) => h`<div><dt>${x.nom}</dt><dd>${combien(x.clics, 'clic', 'clics')}</dd></div>`)}</dl></div></section>`);
  }

  /* 7. Vue */

  let element = null;
  function monter(el, params, requete) {
    element = el; vue = null;
    return Promise.all([T.amorce, C() ? C().pret : null]).then((r) => {
      amorce = r[0] || amorce;
      if (element !== el) return;
      ouvrir(el, params, requete);
      T.ecouter((m) => { if (lotEnCours || !vue) return; if (/^(inscrits|campagnes|tout|enligne|medias)$/.test(m.sujet)) vue.dessiner(); });
    });
  }
  function ouvrir(el, params, requete) {
    el.textContent = '';
    if (params[0] === 'nouvelle') { creer(); return; }
    if (params[0] === 'inscrits' || params[0] === 'campagnes') { onglet = params[0]; accueil(el, params, requete); return; }
    if (params[0]) composeur(el, params[0]); else accueil(el, params, requete);
  }

  T.vue('newsletter', { titre: 'Newsletter', monter, langue: () => { if (vue && vue.langue) vue.langue(); }, quitter: () => { element = null; vue = null; } });
  window.TableauCourriel = { html: courriel, texte: versionTexte, actualites: actualites };
})();
