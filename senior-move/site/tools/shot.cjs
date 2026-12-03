// Captures par écran avec un vrai défilement à la molette
// node tools/shot.cjs <chemin> <dossier> [largeur=1440] [hauteur=900] [max écrans]
const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const [path = '/', dir = 'shots', w = '1440', h = '900', max = '40'] = process.argv.slice(2);
  const base = process.env.BASE || 'http://localhost:4180';
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  const mobile = Number(w) < 700;
  const ctx = await b.newContext({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('requestfailed', (r) => errors.push('échec ' + r.url()));
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2600);
  const name = (path === '/' ? 'home' : path.replace(/\W+/g, '_')) + '-' + w;
  let i = 0;
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total && i < Number(max); y += Number(h) - 80, i++) {
    if (i > 0) {
      if (mobile) await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), y);
      else for (let k = 0; k < 4; k++) { await page.mouse.wheel(0, (Number(h) - 80) / 4); await page.waitForTimeout(90); }
      await page.waitForTimeout(900);
    }
    await page.screenshot({ path: `${dir}/${name}-${String(i).padStart(2, '0')}.png` });
  }
  const stuck = await page.evaluate(() => document.querySelectorAll('[data-reveal]:not(.is-in)').length);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(JSON.stringify({ path, w, screens: i, total, stuck, overflow, errors: errors.slice(0, 8) }));
  await b.close();
})();
