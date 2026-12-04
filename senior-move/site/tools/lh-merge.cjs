// Ajoute à src/data/mesures.json la médiane de plusieurs rapports Lighthouse (JSON) du nouvel accueil
// node tools/lh-merge.cjs rapport1.json rapport2.json rapport3.json
const fs = require('fs');
const path = require('path');
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const rs = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const f = path.join(__dirname, '..', 'src', 'data', 'mesures.json');
const m = JSON.parse(fs.readFileSync(f, 'utf8'));
Object.assign(m, {
  lh_version: rs[0].lighthouseVersion,
  lh_passes: rs.length,
  lh_performance: med(rs.map((r) => Math.round(r.categories.performance.score * 100))),
  lh_accessibilite: med(rs.map((r) => Math.round(r.categories.accessibility.score * 100))),
  lh_bonnes_pratiques: med(rs.map((r) => Math.round(r.categories['best-practices'].score * 100))),
  lh_lcp_s: Math.round(med(rs.map((r) => r.audits['largest-contentful-paint'].numericValue)) / 100) / 10,
  lh_tbt_ms: Math.round(med(rs.map((r) => r.audits['total-blocking-time'].numericValue))),
  lh_interactif_s: Math.round(med(rs.map((r) => r.audits.interactive.numericValue)) / 100) / 10,
  lh_requetes: med(rs.map((r) => r.audits['network-requests'].details.items.length)),
  lh_poids_mo: Math.round(med(rs.map((r) => r.audits['total-byte-weight'].numericValue)) / 10000) / 100,
});
fs.writeFileSync(f, JSON.stringify(m, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith('lh_')))));
