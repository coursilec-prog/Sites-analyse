// Contrôle qualité de toutes les pages à toutes les largeurs
// BASE=http://localhost:4180 node tools/qa.cjs [largeurs séparées par des virgules]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const base = process.env.BASE || 'http://localhost:4180';
  const out = process.env.SM_OUT || path.join(__dirname, '..', 'dist');
  const widths = (process.argv[2] || '360,390,768,1024,1280,1440,1920').split(',').map(Number);
  const walk = (d) => fs.readdirSync(d).flatMap((f) => { const p = path.join(d, f); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
  const routes = walk(out).filter((f) => f.endsWith('.html')).map((f) => { const r = '/' + path.relative(out, f).replace(/\\/g, '/').replace(/\.html$/, ''); return r === '/index' ? '/' : r; }).sort();
  const b = await chromium.launch();
  let bad = 0;
  for (const w of widths) {
    const mobile = w < 700;
    const ctx = await b.newContext({ viewport: { width: w, height: mobile ? 780 : 900 }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { sessionStorage.setItem('sm', '1'); } catch (e) {} });
    for (const r of routes) {
      const page = await ctx.newPage();
      const errors = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 140)));
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
      page.on('response', (res) => { if (res.status() >= 400 && !(r === '/404' && res.url().endsWith('/404'))) errors.push(res.status() + ' ' + res.url()); });
      await page.goto(base + r, { waitUntil: 'load' });
      await page.waitForTimeout(350);
      // débordement dès le chargement, avant tout défilement (un élément agrandi avant son apparition peut dépasser)
      const early = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= h; y += 600) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(70); }
      await page.waitForTimeout(1300);
      const res = await page.evaluate((mobile) => {
        const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
        const o = {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          stuck: document.querySelectorAll('[data-reveal]:not(.is-in)').length,
          h1: document.querySelectorAll('h1').length,
          broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src),
          noalt: [...document.images].filter((i) => !i.hasAttribute('alt')).length,
          nolabel: [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((f) => !(f.labels && f.labels.length) && !f.getAttribute('aria-label')).length,
        };
        const wide = [];
        if (o.overflow > 0) for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (r.right > innerWidth + 1 && r.width > 0 && r.width < innerWidth * 3) { wide.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(r.right)}`); if (wide.length > 3) break; } }
        o.wide = wide;
        if (mobile) {
          let small = 0; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const ex = [];
          while (w.nextNode()) { const t = w.currentNode.nodeValue.trim(); const p = w.currentNode.parentElement; if (!t || !p || p.closest('script,style,svg,[aria-hidden="true"],.menu,[hidden]') || !vis(p)) continue; if (parseFloat(getComputedStyle(p).fontSize) < 16) { small += t.length; if (ex.length < 3) ex.push(`${p.tagName.toLowerCase()}.${String(p.className).split(' ')[0]}`); } }
          o.smallText = small; o.smallTextEx = ex;
          o.smallTargets = [...document.querySelectorAll('a[href],button,input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea,summary')].filter((e) => { if (e.closest('.menu,[hidden],.prose p,.prose li,.skip') || !vis(e)) return false; const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`; }).slice(0, 5);
        }
        return o;
      }, mobile);
      const pb = [];
      if (res.overflow > 0) pb.push(`débordement ${res.overflow}px (${res.wide.join(', ')})`);
      if (early > 0) pb.push(`débordement au chargement ${early}px`);
      if (res.stuck) pb.push(`${res.stuck} apparition(s) bloquée(s)`);
      if (res.h1 !== 1) pb.push(`${res.h1} h1`);
      if (res.broken.length) pb.push(`images cassées ${res.broken.join(' ')}`);
      if (res.noalt) pb.push(`${res.noalt} image(s) sans alt`);
      if (res.nolabel) pb.push(`${res.nolabel} champ(s) sans étiquette`);
      if (errors.length) pb.push(`erreurs ${[...new Set(errors)].slice(0, 3).join(' | ')}`);
      if (mobile && w === 390) { if (res.smallText) pb.push(`${res.smallText} caractères sous 16px (${res.smallTextEx.join(', ')})`); if (res.smallTargets.length) pb.push(`cibles sous 44px : ${res.smallTargets.join(', ')}`); }
      if (pb.length) { bad++; console.log(`${w} ${r} : ${pb.join(' ; ')}`); }
      await page.close();
    }
    await ctx.close();
  }
  await b.close();
  console.log(`${routes.length} pages x ${widths.length} largeurs : ${bad} cas en défaut`);
  process.exit(bad ? 1 : 0);
})();
