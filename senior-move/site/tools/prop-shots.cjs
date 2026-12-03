// Captures pleine page du nouvel accueil pour le comparateur de /proposition
// node tools/prop-shots.cjs <dossier de sortie>   puis   python3 tools/prop-images.py <dossier>
const { chromium, devices } = require('playwright');
const fs = require('fs');

(async () => {
  const dir = process.argv[2] || '.cache/prop';
  const base = process.env.BASE || 'http://localhost:4180';
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  for (const [name, opt] of [
    ['apres-bureau', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }],
    ['apres-mobile', { ...devices['iPhone 13'] }],
  ]) {
    const page = await (await b.newContext({ ...opt, locale: 'fr-FR' })).newPage();
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2800);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += 300) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(140); }
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
    console.log(name, h);
  }
  await b.close();
})();
