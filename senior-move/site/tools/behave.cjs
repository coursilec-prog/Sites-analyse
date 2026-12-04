// Tests de comportement réels : menu, bascule des tarifs, volets, formulaires, comparateur
// BASE=… node tools/behave.cjs
const { chromium, devices } = require('playwright');
(async () => {
  const base = process.env.BASE || 'http://localhost:4180';
  const b = await chromium.launch();
  const res = [];
  const ok = (name, cond, info = '') => { res.push(cond); console.log(`${cond ? 'OK   ' : 'ÉCHEC'} ${name}${info ? ' : ' + info : ''}`); };
  const init = async (ctx) => ctx.addInitScript(() => { try { sessionStorage.setItem('sm', '1'); } catch (e) {} });

  // Ordinateur
  let ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await init(ctx);
  let p = await ctx.newPage();
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  await p.locator('#offres').scrollIntoViewIfNeeded(); await p.waitForTimeout(1800);
  const prices = async () => p.$$eval('[data-half]', (n) => n.map((x) => x.textContent.trim()));
  const before = await prices();
  await p.locator('[data-price-mode]:not(.is-on)').first().click(); await p.waitForTimeout(1600);
  const after = await prices();
  ok('bascule des tarifs', before.join() !== after.join() && after.every((x, i) => Number(x) === Number(before[i]) * 2), `${before} → ${after}`);
  await p.locator('[data-price-mode]:not(.is-on)').first().click(); await p.waitForTimeout(1600);
  ok('retour au tarif avec avance immédiate', (await prices()).join() === before.join());
  await p.locator('#coachings').scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
  const panels = p.locator('[data-panels] .panel');
  await panels.nth(2).hover(); await p.waitForTimeout(500);
  ok('volet coaching au survol', await panels.nth(2).evaluate((e) => e.classList.contains('is-on')));
  const sticky = await p.evaluate(() => document.querySelector('.top').className);
  ok('en tête en pilule après défilement', /stuck|is-/.test(sticky), sticky);
  // Formulaire d'accueil
  await p.locator('#contact').scrollIntoViewIfNeeded();
  const form = p.locator('form[data-form]').first();
  await form.locator('button[type=submit]').click(); await p.waitForTimeout(300);
  ok('formulaire vide refusé', await form.locator('.form__err').isVisible());
  await form.locator('[name=nom]').fill('Test Démo'); await form.locator('[name=tel]').fill('06 00 00 00 00'); await form.locator('[name=ville]').selectOption({ index: 1 });
  let sent = 0; p.on('request', (r) => { if (r.method() !== 'GET') sent++; });
  await form.locator('button[type=submit]').click(); await p.waitForTimeout(600);
  ok('formulaire complet confirmé', await form.locator('.form__ok').isVisible());
  ok('aucun envoi réseau (démonstration)', sent === 0);
  // Comparateur de la proposition
  await p.goto(base + '/proposition', { waitUntil: 'networkidle' });
  await p.locator('[data-ba]').scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
  const wins = p.locator('[data-ba-view="bureau"] [data-ba-win]');
  await wins.nth(0).evaluate((e) => { e.scrollTop = (e.scrollHeight - e.clientHeight) / 2; }); await p.waitForTimeout(400);
  const r2 = await wins.nth(1).evaluate((e) => e.scrollTop / (e.scrollHeight - e.clientHeight));
  ok('défilement synchronisé du comparateur', Math.abs(r2 - 0.5) < 0.03, r2.toFixed(2));
  await p.locator('[data-ba-tab="mobile"]').click();
  ok('onglet téléphone du comparateur', await p.locator('[data-ba-view="mobile"]').isVisible() && !(await p.locator('[data-ba-view="bureau"]').isVisible()));
  // 404
  const r404 = await p.goto(base + '/une-page-qui-n-existe-pas');
  ok('page 404 servie', r404.status() === 404 && (await p.locator('h1').count()) === 1, String(r404.status()));
  await ctx.close();

  // Téléphone
  ctx = await b.newContext({ ...devices['iPhone 13'] }); await init(ctx);
  p = await ctx.newPage();
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  await p.locator('[data-menu-open]').first().tap(); await p.waitForTimeout(600);
  ok('menu mobile ouvert', await p.locator('[data-menu]').isVisible());
  const links = await p.locator('[data-menu] a').count();
  ok('menu mobile : liens présents', links >= 6, String(links));
  await p.locator('[data-menu-close]').first().tap(); await p.waitForTimeout(600);
  ok('menu mobile refermé', !(await p.locator('[data-menu]').isVisible()));
  await p.evaluate(() => window.scrollTo(0, 2400)); await p.waitForTimeout(900);
  ok('barre d’action mobile visible', await p.locator('.bar').evaluate((e) => e.classList.contains('is-on')));
  ok('barre mobile : lien d’appel', (await p.locator('.bar a[href^="tel:"]').count()) === 1);
  for (const path of ['/seance-decouverte', '/contact', '/etablissements']) {
    await p.goto(base + path, { waitUntil: 'networkidle' });
    const f = p.locator('form[data-form]').first();
    await f.scrollIntoViewIfNeeded();
    await f.locator('[name=nom]').fill('Test Démo'); await f.locator('[name=tel]').fill('06 00 00 00 00'); await f.locator('[name=ville]').selectOption({ index: 2 });
    if (await f.locator('[name=structure]').count()) await f.locator('[name=structure]').fill('Résidence test');
    await f.locator('button[type=submit]').tap(); await p.waitForTimeout(600);
    ok(`formulaire ${path} sur téléphone`, await f.locator('.form__ok').isVisible());
  }
  await ctx.close();
  await b.close();
  const bad = res.filter((x) => !x).length;
  console.log(`${res.length} vérifications, ${bad} échec(s)`);
  process.exit(bad ? 1 : 0);
})();
