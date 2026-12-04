// Fluidité : défile chaque page à la molette et mesure les images longues, les tâches longues et les décalages
// BASE=… node tools/fluid.cjs [chemins séparés par des virgules] [largeur]
const { chromium } = require('playwright');
(async () => {
  const base = process.env.BASE || 'http://localhost:4180';
  const paths = (process.argv[2] || '/,/avance-immediate,/etablissements,/seance-decouverte,/contact,/blog,/blog/sport-apres-50-ans,/proposition').split(',');
  const w = Number(process.argv[3] || 1440);
  const mobile = w < 700;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: w, height: mobile ? 780 : 900 }, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(() => {
    try { sessionStorage.setItem('sm', '1'); } catch (e) {}
    window.__f = { frames: [], long: [], cls: 0 };
    let last = performance.now();
    const tick = (t) => { window.__f.frames.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__f.long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__f.cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
  });
  let worst = 0;
  for (const p of paths) {
    const page = await ctx.newPage();
    await page.goto(base + p, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.evaluate(() => { window.__f.frames.length = 0; window.__f.long.length = 0; window.__f.cls = 0; });
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += 120) {
      if (mobile) await page.evaluate((yy) => window.scrollTo(0, yy), y); else await page.mouse.wheel(0, 120);
      await page.waitForTimeout(32);
    }
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => {
      const f = window.__f.frames.slice().sort((a, b) => a - b);
      const q = (k) => Math.round(f[Math.floor(f.length * k)] * 10) / 10;
      return { images: f.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: Math.round(f[f.length - 1]), sup33: f.filter((x) => x > 33.4).length, sup50: f.filter((x) => x > 50).length, taches_longues: window.__f.long.length, pire_tache: Math.max(0, ...window.__f.long), cls: Math.round(window.__f.cls * 1000) / 1000 };
    });
    worst = Math.max(worst, r.sup50);
    console.log(p.padEnd(28), JSON.stringify(r));
    await page.close();
  }
  await b.close();
})();
