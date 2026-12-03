// Mesure le nouveau site avec la même méthode que l'audit du site actuel (analyse/audit.json)
// BASE=https://… node tools/measure.cjs   → écrit src/data/mesures.json
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const base = process.env.BASE || 'http://localhost:4180';
  const b = await chromium.launch();
  const out = { base, date: new Date().toISOString().slice(0, 10) };

  // Téléphone : profil iPhone 13, comme l'audit
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'fr-FR' });
  const page = await ctx.newPage();
  let n = 0, bytes = 0;
  page.on('response', async (r) => {
    n++;
    try { const s = await r.request().sizes(); bytes += s.responseBodySize + s.responseHeadersSize; } catch (e) {}
  });
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForTimeout(6000);
  out.requetes_chargement = n;
  out.poids_chargement_mo = Math.round(bytes / 10000) / 100;
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(120); }
  await page.waitForTimeout(1500);
  out.requetes_apres_defilement = n;
  out.poids_apres_defilement_mo = Math.round(bytes / 10000) / 100;

  Object.assign(out, await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0; };
    // Texte visible par taille de police
    let total = 0, under16 = 0, under13 = 0;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const t = w.currentNode.nodeValue.replace(/\s+/g, ' ').trim();
      const p = w.currentNode.parentElement;
      if (!t || !p || p.closest('script,style,svg,[aria-hidden="true"],.menu,[hidden]') || !vis(p)) continue;
      const fs = parseFloat(getComputedStyle(p).fontSize);
      total += t.length; if (fs < 16) under16 += t.length; if (fs <= 13) under13 += t.length;
    }
    // Cibles tactiles
    const els = [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[role="button"],[role="tab"]')].filter((e) => !e.closest('.menu,[hidden]') && vis(e));
    const small = els.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; });
    return {
      h1: document.querySelectorAll('h1').length,
      titres: Object.fromEntries(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((t) => [t, document.querySelectorAll(t).length])),
      caracteres_visibles: total,
      part_texte_sous_16px: Math.round((under16 / total) * 100),
      part_texte_13px_ou_moins: Math.round((under13 / total) * 100),
      elements_cliquables: els.length,
      cibles_sous_44px: small.length,
      cibles_sous_44px_detail: small.slice(0, 12).map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)} ${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30)}`; }),
      liens_tel_mobile: document.querySelectorAll('a[href^="tel:"]').length,
      images: document.querySelectorAll('img').length,
      images_sans_alt: [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length,
      champs_sans_label: [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((f) => !(f.labels && f.labels.length) && !f.getAttribute('aria-label')).length,
    };
  }));
  await ctx.close();

  const d = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })).newPage();
  await d.goto(base + '/', { waitUntil: 'networkidle' });
  out.liens_tel_bureau = await d.evaluate(() => [...document.querySelectorAll('a[href^="tel:"]')].filter((a) => a.getBoundingClientRect().width > 0).length);
  await b.close();

  const f = path.join(__dirname, '..', 'src', 'data', 'mesures.json');
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {}
  fs.writeFileSync(f, JSON.stringify({ ...prev, ...out }, null, 1));
  console.log(JSON.stringify(out, null, 1));
})();
