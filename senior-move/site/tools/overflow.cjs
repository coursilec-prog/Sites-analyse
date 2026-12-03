// Repère les éléments qui dépassent en largeur : node tools/overflow.cjs <chemin> [largeur]
const { chromium } = require('playwright');
(async () => {
  const [path = '/', w = '390'] = process.argv.slice(2);
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: Number(w), height: 844 } });
  await page.goto((process.env.BASE || 'http://localhost:4180') + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const res = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = [];
    document.querySelectorAll('body *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0) return;
      if (r.right > vw + 1 || r.left < -1) {
        let p = el.parentElement, clipped = false;
        while (p && p !== document.body) { const s = getComputedStyle(p); if (/(hidden|clip|auto|scroll)/.test(s.overflowX)) { clipped = true; break; } p = p.parentElement; }
        if (!clipped) out.push(`${el.tagName}.${String(el.className.baseVal ?? el.className).split(' ').join('.')} L${Math.round(r.left)} R${Math.round(r.right)} pos:${getComputedStyle(el).position}`);
      }
    });
    return { vw, sw: document.documentElement.scrollWidth, out: out.slice(0, 25) };
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close();
})();
