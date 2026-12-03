const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
  await page.goto((process.env.BASE || 'http://localhost:4180') + (process.argv[2] || '/'), { waitUntil: 'networkidle' });
  const r = await page.evaluate(() => {
    const m = {};
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const t = w.currentNode.nodeValue.replace(/\s+/g, ' ').trim(); const p = w.currentNode.parentElement;
      if (!t || !p || p.closest('script,style,svg,[aria-hidden="true"],.menu,[hidden]')) continue;
      const s = getComputedStyle(p); const r = p.getBoundingClientRect(); if (!r.width) continue;
      const fs = parseFloat(s.fontSize); if (fs >= 16) continue;
      const k = `${fs}px ${p.tagName.toLowerCase()}.${String(p.className).split(' ').join('.')} < .${String(p.parentElement.className).split(' ')[0]}`;
      m[k] = (m[k] || 0) + t.length;
    }
    const els = [...document.querySelectorAll('a[href],button,input,select,textarea,summary')].filter((e) => { const r = e.getBoundingClientRect(); return !e.closest('.menu,[hidden]') && r.width > 0 && (r.width < 44 || r.height < 44); });
    return { m, small: els.map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${String(e.className).split(' ').join('.')} < .${String(e.parentElement.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`; }) };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
