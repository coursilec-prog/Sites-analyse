// Lance un lot complet : sourcing → audit → sélection → maquettes → e-mails.
//
// Usage :
//   node scripts/run.js                       → lot complet (toutes les villes de config.json)
//   node scripts/run.js --villes "Nîmes,Avignon"
//   node scripts/run.js --sans-sourcing       → réutilise data/leads.json
//
// Résultat : data/lots/AAAA-MM-JJ/ (rapport.md, emails.md, import-envoi.csv, a-appeler.csv)
//            maquettes/<entreprise>/ (à déployer sur Vercel)
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { chemins, lireJSON, ecrireJSON, config, aujourdhui } = require('./lib/util');
const { details, urlPhoto } = require('./1-sourcing');
const { auditer } = require('./2-audit');
const { genererMaquette } = require('./3-maquettes');
const { ecrireLot } = require('./4-emails');

const SCORE_MIN = 25;

async function main() {
  const cfg = config();
  const args = process.argv.slice(2);

  if (!args.includes('--sans-sourcing')) {
    const { execFileSync } = require('child_process');
    const passer = args.filter((a) => a !== '--sans-sourcing');
    execFileSync(process.execPath, [path.join(__dirname, '1-sourcing.js'), ...passer], { stdio: 'inherit', env: process.env });
  }

  const leads = lireJSON(chemins.leads, {});
  const audits = lireJSON(chemins.audits, {});
  const contactes = lireJSON(chemins.contactes, {});
  const f = cfg.filtres || {};

  const qualifies = Object.values(leads).filter((l) => !contactes[l.id]
    && l.statut !== 'CLOSED_PERMANENTLY'
    && (l.note ?? 0) >= (f.note_min ?? 0)
    && (l.nb_avis ?? 0) >= (f.avis_min ?? 0));

  // 1. Audit des sites pas encore audités
  const navigateur = await chromium.launch();
  const aAuditer = qualifies.filter((l) => l.site && !audits[l.id]);
  console.log(`\nAudit de ${aAuditer.length} sites…`);
  for (const [i, l] of aAuditer.entries()) {
    audits[l.id] = await auditer(navigateur, l.site, l.id, l);
    ecrireJSON(chemins.audits, audits);
    console.log(`  ${i + 1}/${aAuditer.length} ${audits[l.id].ok ? `score ${audits[l.id].score}` : '✗ ' + audits[l.id].erreur} — ${l.nom}`);
  }
  await navigateur.close();

  // 2. Sélection : bons avis + site qui a besoin d'une refonte + e-mail trouvé en priorité
  const candidats = qualifies
    .filter((l) => l.site && audits[l.id]?.ok && audits[l.id].score >= SCORE_MIN)
    .map((l) => ({
      lead: l,
      audit: audits[l.id],
      priorite: audits[l.id].score + Math.min(30, l.nb_avis / 2) + ((audits[l.id].releve?.emails || []).length ? 25 : 0),
    }))
    .sort((a, b) => b.priorite - a.priorite)
    .slice(0, cfg.lot_hebdo || 20);

  // 3. Maquettes (avec avis et photos Google)
  const items = [];
  for (const c of candidats) {
    let det = null;
    try {
      det = await details(c.lead.id);
      det.photos_urls = [];
      for (const ph of (det.photos || []).slice(0, 6)) {
        const u = await urlPhoto(ph.name);
        if (u) det.photos_urls.push(u);
      }
    } catch (e) {
      console.log(`  (détails Google indisponibles pour ${c.lead.nom} : ${e.message.slice(0, 80)})`);
    }
    const maquette = genererMaquette(c.lead, c.audit, det);
    items.push({ ...c, maquette });
    console.log(`  ✓ maquette ${c.lead.nom}`);
  }

  // 4. E-mails + rapport du lot
  const dossierLot = path.join(chemins.lots, aujourdhui());
  ecrireLot(dossierLot, items, cfg);

  const sansSite = qualifies.filter((l) => !l.site);
  const csv = ['entreprise,ville,telephone,note,nb_avis,maps']
    .concat(sansSite.map((l) => [l.nom, l.ville, l.telephone, l.note, l.nb_avis, l.maps].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')));
  fs.writeFileSync(path.join(dossierLot, 'a-appeler.csv'), '﻿' + csv.join('\n') + '\n');

  const rapport = [
    `# Lot du ${aujourdhui()}`,
    '',
    `- Prospects dans la base : ${Object.keys(leads).length}`,
    `- Qualifiés (note ≥ ${f.note_min}, ≥ ${f.avis_min} avis, jamais contactés) : ${qualifies.length}`,
    `- Sites audités : ${Object.values(audits).filter((a) => a.ok).length}`,
    `- **Retenus pour ce lot : ${items.length}** (score ≥ ${SCORE_MIN})`,
    `- Sans site (à appeler, voir a-appeler.csv) : ${sansSite.length}`,
    '',
    '| Entreprise | Ville | Note | Score | E-mail trouvé | Maquette |',
    '|---|---|---|---|---|---|',
    ...items.map(({ lead, audit, maquette }) => `| ${lead.nom} | ${lead.ville} | ${lead.note ?? '—'} (${lead.nb_avis}) | ${audit.score} | ${(audit.releve?.emails || [])[0] ? 'oui' : 'non'} | ${maquette.url} |`),
    '',
    'Étapes suivantes : déployer `maquettes/` sur Vercel, relire `emails.md`, importer `import-envoi.csv` dans l\'outil d\'envoi.',
  ].join('\n');
  fs.writeFileSync(path.join(dossierLot, 'rapport.md'), rapport + '\n');

  for (const { lead } of items) contactes[lead.id] = { lot: aujourdhui(), nom: lead.nom };
  ecrireJSON(chemins.contactes, contactes);

  console.log(`\n✓ Lot prêt : ${path.relative(chemins.racine, dossierLot)}/ (${items.length} prospects)`);
}

main().catch((e) => { console.error('✗', e.message); process.exit(1); });
