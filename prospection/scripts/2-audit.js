// Étape 2 — Auditer automatiquement le site de chaque prospect.
//
// Ouvre le site dans un vrai navigateur (Chromium), en version téléphone puis ordinateur,
// relève les problèmes qui font perdre des demandes de devis, et calcule un score
// d'opportunité (0-100 : plus c'est haut, plus le site a besoin d'une refonte).
//
// Usage :
//   node scripts/2-audit.js                 → audite les prospects de data/leads.json pas encore audités
//   node scripts/2-audit.js https://site.fr → audite une URL précise (test)
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { chemins, lireJSON, ecrireJSON, slug, config } = require('./lib/util');

const ANNEE = new Date().getFullYear();
const DELAI = 30000;

// Ce que le navigateur relève dans la page (exécuté dans la page).
function releverPage() {
  const txt = document.body ? document.body.innerText : '';
  const html = document.documentElement.outerHTML;
  const lien = (sel) => Array.from(document.querySelectorAll(sel));
  const visibles = (els) => els.filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });

  const annees = (txt.match(/(?:©|copyright|tous droits)[^\n]{0,40}?(20\d\d)/gi) || [])
    .map((s) => Number(s.match(/20\d\d/g).pop()));
  const imgs = Array.from(document.images)
    .filter((i) => i.naturalWidth >= 400 && i.naturalHeight >= 250)
    .map((i) => ({ src: i.currentSrc || i.src, w: i.naturalWidth, h: i.naturalHeight, alt: i.alt || '' }))
    .filter((i) => /^https?:/.test(i.src) && !/logo|icon|picto|sprite/i.test(i.src + i.alt));

  const logoEl = document.querySelector(
    'header img[src*="logo" i], img[class*="logo" i], img[id*="logo" i], img[alt*="logo" i], img[src*="logo" i], .logo img, #logo img, header img',
  );

  const emails = Array.from(new Set([
    ...lien('a[href^="mailto:"]').map((a) => a.getAttribute('href').replace(/^mailto:/i, '').split('?')[0]),
    ...(txt.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []),
  ].map((e) => decodeURIComponent(e).trim().toLowerCase())))
    .filter((e) => !/\.(png|jpe?g|webp|gif|svg)$/.test(e) && !/example|sentry|wixpress|domain\.com/.test(e));

  const ctaDevis = visibles(lien('a, button, input[type="submit"]'))
    .some((e) => /devis|estimation|contactez|être rappel|etre rappel|demande/i.test(e.innerText || e.value || ''));

  const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.getAttribute('content') || '';
  const couleurTheme = meta('theme-color');

  let plateforme = '';
  const gen = meta('generator');
  if (/wix\.com|wixstatic/i.test(html)) plateforme = 'Wix';
  else if (/jimdo/i.test(html)) plateforme = 'Jimdo';
  else if (/solocal|pagesjaunes|site-pj|pj\.fr/i.test(html)) plateforme = 'Solocal (PagesJaunes)';
  else if (/e-monsite/i.test(html)) plateforme = 'e-monsite';
  else if (/webself/i.test(html)) plateforme = 'WebSelf';
  else if (/squarespace/i.test(html)) plateforme = 'Squarespace';
  else if (/shopify/i.test(html)) plateforme = 'Shopify';
  else if (/wp-content|wordpress/i.test(html)) plateforme = 'WordPress';
  else if (/joomla/i.test(html)) plateforme = 'Joomla';
  if (gen && !plateforme) plateforme = gen;

  return {
    titre: document.title || '',
    description: meta('description'),
    viewport: !!document.querySelector('meta[name="viewport"]'),
    h1: lien('h1').map((h) => h.innerText.trim()).filter(Boolean).slice(0, 3),
    tel_cliquable: lien('a[href^="tel:"]').length > 0,
    formulaire: lien('form').some((f) => f.querySelectorAll('input, textarea').length >= 2)
      || lien('iframe').some((f) => /form|typeform|tally|jotform|hubspot/i.test(f.src || '')),
    cta_devis: ctaDevis,
    annee_copyright: annees.length ? Math.max(...annees) : null,
    parle_avis: /avis|témoignage|temoignage|ils nous font confiance|note de|étoiles/i.test(txt),
    nb_photos: imgs.length,
    photos: imgs.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 12).map((i) => i.src),
    logo: logoEl ? (logoEl.currentSrc || logoEl.src) : null,
    emails: emails.slice(0, 5),
    plateforme,
    couleur_theme: couleurTheme,
    nb_mots: txt.split(/\s+/).filter(Boolean).length,
    flash_ou_vieux: /swfobject|\.swf|<frameset|<marquee|<font /i.test(html),
  };
}

async function mesurer(contexte, url, capture) {
  const page = await contexte.newPage();
  let octets = 0;
  page.on('response', async (r) => {
    const l = Number(r.headers()['content-length'] || 0);
    if (l) octets += l;
  });
  const debut = Date.now();
  const rep = await page.goto(url, { waitUntil: 'load', timeout: DELAI });
  const tempsChargement = (Date.now() - debut) / 1000;
  await page.waitForTimeout(1000);
  // Fait défiler la page pour charger les images "lazy", puis remonte en haut.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight && y < 20000; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(800);
  const largeur = await page.evaluate(() => ({
    contenu: document.documentElement.scrollWidth,
    ecran: window.innerWidth,
  }));
  const releve = await page.evaluate(releverPage);
  const texte = await page.evaluate(() => (document.body?.innerText || '').trim().slice(0, 400));
  if (capture) await page.screenshot({ path: capture, type: 'jpeg', quality: 70 });
  const finale = page.url();
  await page.close();
  const statut = rep ? rep.status() : null;
  return { statut, url_finale: finale, temps_s: tempsChargement, mo: +(octets / 1e6).toFixed(1), largeur, releve, page_ko: pageEnEchec(statut, texte) };
}

// Page d'erreur du proxy, protection anti-robot ou page vide : on ne note pas un site qu'on n'a pas vraiment vu
const TEXTES_ECHEC = /upstream request failed|request blocked|no rule allows host|bad gateway|service unavailable|gateway time-?out|access denied|attention required|just a moment|checking your browser|enable javascript and cookies|vérification de sécurité|403 forbidden|404 not found|site (en|under) (construction|maintenance)/i;
// Domaine expiré, racheté ou parqué : l'entreprise n'a plus de site (prospect très chaud, à appeler)
const DOMAINE_PERDU = /domain (is |may be )?for sale|buy this domain|this domain (was|has been|is) (successfully )?registered|domainorder|sedo(parking)?|hugedomains|afternic|dan\.com|domain has expired|domaine (a )?expir|nom de domaine (est )?(à|a) vendre|ce domaine (est )?(à|a) vendre|parked (free|domain)|godaddy\.com\/domainsearch|this page is parked/i;
function pageEnEchec(statut, texte) {
  if (DOMAINE_PERDU.test(texte)) return 'domaine expiré ou en vente';
  if (statut && statut >= 400) return `réponse HTTP ${statut}`;
  if (texte.length < 400 && TEXTES_ECHEC.test(texte)) return `page d'erreur : « ${texte.slice(0, 60)} »`;
  if (texte.length < 20) return 'page vide';
  return null;
}

// Transforme les mesures en constats compréhensibles par un artisan + score.
function analyser(mobile, ordi, lead, psi) {
  const r = mobile.releve;
  const constats = []; // { poids, texte, email } — email = formulation pour le mail de prospection
  const ajouter = (poids, texte, email) => constats.push({ poids, texte, email: email || texte });

  if (!mobile.url_finale.startsWith('https://')) {
    ajouter(15, 'Pas de HTTPS', 'le navigateur affiche votre site comme « non sécurisé »');
  }
  if (!r.viewport || mobile.largeur.contenu > mobile.largeur.ecran + 10) {
    ajouter(20, 'Site non adapté au mobile (déborde de l\'écran)', 'sur téléphone, le site déborde de l\'écran et oblige à zoomer');
  }
  // Vitesse : seule la mesure Google PageSpeed (si disponible) est citée dans les e-mails.
  // Le temps mesuré ici passe par le proxy de l'environnement : il reste indicatif.
  if (psi && psi.score != null) {
    const lcp = psi.lcp_s != null ? `${String(psi.lcp_s).replace('.', ',')} s` : null;
    if (psi.score < 50) {
      ajouter(15, `Google PageSpeed mobile : ${psi.score}/100`, `Google donne à votre site une note de vitesse de ${psi.score}/100 sur mobile${lcp ? ` (contenu principal affiché en ${lcp})` : ''}`);
    } else if (psi.score < 75) {
      ajouter(7, `Google PageSpeed mobile : ${psi.score}/100`, `Google donne à votre site une note de vitesse de ${psi.score}/100 sur mobile`);
    }
  } else if (mobile.temps_s > 8) {
    ajouter(5, `Chargement lent (≈${mobile.temps_s.toFixed(1)} s, mesure indicative)`, null);
  }
  if (!r.tel_cliquable) {
    ajouter(10, 'Numéro de téléphone non cliquable', 'le numéro de téléphone n\'est pas cliquable sur mobile');
  }
  if (!r.formulaire && !r.cta_devis) {
    ajouter(15, 'Aucun bouton ni formulaire de demande de devis', 'il n\'y a pas de bouton « demander un devis » visible');
  } else if (!r.formulaire) {
    ajouter(6, 'Pas de formulaire de devis sur la page d\'accueil', 'il n\'y a pas de formulaire de devis directement sur la page d\'accueil');
  }
  if (r.annee_copyright && r.annee_copyright < ANNEE - 1) {
    ajouter(10, `Pied de page daté de ${r.annee_copyright}`, `le bas de page affiche encore « ${r.annee_copyright} », ce qui donne l'impression d'un site abandonné`);
  }
  if (r.nb_photos < 6) {
    ajouter(10, `Peu de photos de réalisations (${r.nb_photos})`, 'on voit très peu de photos de vos réalisations, alors que c\'est ce que vos clients veulent voir');
  }
  if (lead?.nb_avis >= 10 && !r.parle_avis) {
    ajouter(10, `Les ${lead.nb_avis} avis Google ne sont pas mis en avant`, `vos ${lead.nb_avis} avis Google (${String(lead.note).replace('.', ',')}/5) n'apparaissent nulle part sur le site`);
  }
  if (!r.description) {
    ajouter(5, 'Pas de description pour Google', 'votre page n\'a pas de description pour Google, qui choisit donc lui-même le texte affiché dans les résultats');
  }
  if (r.h1.length === 0) {
    ajouter(4, 'Pas de titre principal (H1)', null);
  }
  if (r.flash_ou_vieux) {
    ajouter(10, 'Technologies obsolètes détectées', 'le site utilise des technologies d\'une autre époque');
  }
  if (/Solocal|Jimdo|e-monsite|WebSelf/.test(r.plateforme)) {
    ajouter(5, `Site sur une plateforme limitée (${r.plateforme})`, null);
  }

  const score = Math.min(100, constats.reduce((s, c) => s + c.poids, 0));
  constats.sort((a, b) => b.poids - a.poids);
  return { score, constats };
}

// Note de vitesse officielle Google (PageSpeed Insights), si l'API répond.
// Clé : secret réseau sur www.googleapis.com (X-Goog-Api-Key) ou variable PAGESPEED_API_KEY.
async function pageSpeed(url) {
  // Pour les gros volumes (liste France) : PageSpeed sans clé est lent et limité, on peut s'en passer
  if (process.env.AUDIT_SANS_PAGESPEED) return null;
  try {
    const cle = process.env.PAGESPEED_API_KEY ? `&key=${process.env.PAGESPEED_API_KEY}` : '';
    const rep = await fetch(
      `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=mobile&category=performance${cle}`,
      { signal: AbortSignal.timeout(90000) },
    );
    if (!rep.ok) return null;
    const j = await rep.json();
    const lh = j.lighthouseResult;
    return {
      score: Math.round((lh?.categories?.performance?.score ?? NaN) * 100),
      lcp_s: lh?.audits?.['largest-contentful-paint']?.numericValue
        ? +(lh.audits['largest-contentful-paint'].numericValue / 1000).toFixed(1) : null,
    };
  } catch { return null; }
}

async function auditer(navigateur, url, id, lead) {
  fs.mkdirSync(chemins.captures, { recursive: true });
  const base = path.join(chemins.captures, id);
  const ctxMobile = await navigateur.newContext({ ...devices['iPhone 13'], locale: 'fr-FR', ignoreHTTPSErrors: true });
  const ctxOrdi = await navigateur.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', ignoreHTTPSErrors: true });
  try {
    // Une page d'erreur passagère (proxy, protection) est retentée une fois avant d'abandonner
    let mobile = await mesurer(ctxMobile, url, `${base}-mobile.jpg`);
    if (mobile.page_ko && mobile.page_ko !== 'domaine expiré ou en vente') { await new Promise((r) => setTimeout(r, 4000)); mobile = await mesurer(ctxMobile, url, `${base}-mobile.jpg`); }
    if (mobile.page_ko) throw new Error(`Site non audité (${mobile.page_ko})`);
    let ordi = await mesurer(ctxOrdi, url, `${base}-ordi.jpg`);
    if (ordi.page_ko) { await new Promise((r) => setTimeout(r, 4000)); ordi = await mesurer(ctxOrdi, url, `${base}-ordi.jpg`); }
    if (ordi.page_ko) throw new Error(`Site non audité (${ordi.page_ko})`);
    const psi = await pageSpeed(mobile.url_finale);
    const { score, constats } = analyser(mobile, ordi, lead, psi);
    return {
      id, url, ok: true, audite_le: new Date().toISOString().slice(0, 10),
      score, constats,
      mesures: { pagespeed_mobile: psi?.score ?? null, lcp_s: psi?.lcp_s ?? null, mobile_s: mobile.temps_s, ordi_s: ordi.temps_s, poids_mo: mobile.mo, statut: mobile.statut, url_finale: mobile.url_finale },
      releve: { ...ordi.releve, photos: ordi.releve.photos.length >= mobile.releve.photos.length ? ordi.releve.photos : mobile.releve.photos },
      captures: { mobile: `${base}-mobile.jpg`, ordi: `${base}-ordi.jpg` },
    };
  } catch (e) {
    return { id, url, ok: false, erreur: e.message.split('\n')[0], audite_le: new Date().toISOString().slice(0, 10), score: 0, constats: [] };
  } finally {
    await ctxMobile.close();
    await ctxOrdi.close();
  }
}

async function main() {
  const urlTest = process.argv[2];
  const navigateur = await chromium.launch();
  const audits = lireJSON(chemins.audits, {});

  if (urlTest) {
    const id = slug(new URL(urlTest).hostname);
    const res = await auditer(navigateur, urlTest, id, null);
    audits[id] = res;
    ecrireJSON(chemins.audits, audits);
    console.log(JSON.stringify({ ...res, releve: { ...res.releve, photos: `${res.releve?.photos?.length || 0} photos` } }, null, 2));
  } else {
    const cfg = config();
    const leads = Object.values(lireJSON(chemins.leads, {}));
    const aFaire = leads.filter((l) => l.site && !audits[l.id]
      && l.statut !== 'CLOSED_PERMANENTLY'
      && (l.note ?? 0) >= (cfg.filtres?.note_min ?? 0)
      && (l.nb_avis ?? 0) >= (cfg.filtres?.avis_min ?? 0));
    console.log(`${aFaire.length} sites à auditer…`);
    for (const [i, l] of aFaire.entries()) {
      const res = await auditer(navigateur, l.site, l.id, l);
      audits[l.id] = res;
      ecrireJSON(chemins.audits, audits);
      console.log(`${i + 1}/${aFaire.length} ${res.ok ? `score ${res.score}` : `✗ ${res.erreur}`} — ${l.nom}`);
    }
  }
  await navigateur.close();
}

module.exports = { auditer, analyser };

if (require.main === module) {
  main().catch((e) => { console.error('✗', e.message); process.exit(1); });
}
