// Étape 4 — Rédiger la séquence de 3 e-mails personnalisés pour chaque prospect du lot.
//
// Produit dans le dossier du lot :
//   - emails.md          → tous les e-mails, prêts à relire
//   - import-envoi.csv   → fichier à importer dans lemlist / Brevo / La Growth Machine
//
// Règles respectées (prospection B2B en France, recommandations CNIL) : message lié à l'activité
// pro du destinataire, identité claire de l'expéditeur, possibilité de refuser en un mot.
const fs = require('fs');
const path = require('path');

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function dateFr(d) { return `${d.getDate()} ${MOIS[d.getMonth()]}`; }

function lienWhatsApp(cfg, nom) {
  const num = String(cfg.expediteur?.whatsapp || '').replace(/\D/g, '');
  const msg = encodeURIComponent(`Bonjour, je viens de voir la maquette pour ${nom}.`);
  return num ? `https://wa.me/${num}?text=${msg}` : '';
}

function signature(cfg) {
  const e = cfg.expediteur || {};
  const ok = (v) => v && !/REMPLIR/.test(v);
  return [
    [e.prenom, e.nom].filter(ok).join(' '),
    ok(e.activite) ? e.activite : '',
    ok(e.site) ? e.site : '',
  ].filter(Boolean).join('\n');
}

function preuveSociale(lead) {
  if (lead.note >= 4.5 && lead.nb_avis >= 10) {
    return ` : ${String(lead.note).replace('.', ',')}/5 sur ${lead.nb_avis} avis Google, vos clients sont visiblement ravis`;
  }
  if (lead.note >= 4 && lead.nb_avis >= 5) {
    return `, et vos ${lead.nb_avis} avis Google montrent un vrai savoir-faire`;
  }
  return '';
}

function sequence(item, cfg) {
  const { lead, audit, maquette } = item;
  const constats = (audit.constats || []).filter((c) => c.email).slice(0, 3).map((c) => c.email);
  const wa = lienWhatsApp(cfg, lead.nom);
  const sig = signature(cfg);
  const fin = new Date(Date.now() + 21 * 864e5);
  const ville = lead.ville || lead.ville_recherche;

  const e1 = {
    objet: `${lead.nom} : j'ai imaginé votre nouveau site`,
    corps: `Bonjour,

En cherchant un installateur de pergolas à ${ville}, j'ai découvert ${lead.nom}${preuveSociale(lead)}.

Votre site, lui, ne rend pas justice à ce travail. En le parcourant, notamment sur téléphone, j'ai remarqué que :
${constats.map((c) => `– ${c}`).join('\n')}

Plutôt que de vous faire une liste, j'ai préparé une maquette de ce à quoi il pourrait ressembler, avec vos photos et vos vrais avis clients :
${maquette.url}

Sur une pergola ou une véranda, un seul chantier signé en plus grâce au site suffit à le rentabiliser.

Ça vous dit d'en parler 10 minutes ? Répondez simplement à ce mail${wa ? `, ou écrivez-moi sur WhatsApp :\n${wa}` : '.'}

${sig}

—
Vous ne souhaitez plus recevoir de message de ma part ? Répondez « STOP » et je ne vous recontacterai pas.`,
  };

  const e2 = {
    delai_jours: 3,
    objet: `Re: ${e1.objet}`,
    corps: `Bonjour,

Je me permets de revenir vers vous : la maquette préparée pour ${lead.nom} est toujours en ligne.
${maquette.url}

Un détail qui compte : c'est dès l'hiver que les particuliers comparent les installateurs pour être équipés avant l'été. Un site prêt pour le printemps, c'est maintenant qu'il se prépare.

Un appel de 10 minutes cette semaine ?${wa ? ` Le plus simple : ${wa}` : ''}

${sig}

—
Répondez « STOP » pour ne plus recevoir de message.`,
  };

  const e3 = {
    delai_jours: 7,
    objet: `Je retire la maquette de ${lead.nom} ?`,
    corps: `Bonjour,

Dernier message de ma part. Je laisse la maquette de ${lead.nom} en ligne jusqu'au ${dateFr(fin)}, ensuite je la retire :
${maquette.url}

Si le moment n'est pas le bon, aucun souci. Et si vous voulez en discuter, je reste joignable${wa ? ` ici : ${wa}` : ' en réponse à ce mail'}.

Bonne continuation,
${sig}`,
  };

  return [e1, e2, e3];
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function ecrireLot(dossierLot, items, cfg) {
  fs.mkdirSync(dossierLot, { recursive: true });
  const md = [`# Lot du ${path.basename(dossierLot)} — ${items.length} prospects\n`,
    '> Relis, ajuste si besoin, puis importe `import-envoi.csv` dans ton outil d\'envoi (3 étapes : J0, J+3, J+7).\n'];
  const lignes = [[
    'email', 'entreprise', 'ville', 'telephone', 'site', 'note', 'nb_avis', 'score',
    'lien_maquette', 'lien_whatsapp',
    'objet_1', 'message_1', 'objet_2', 'message_2', 'objet_3', 'message_3',
  ].join(',')];

  for (const item of items) {
    const seq = sequence(item, cfg);
    const { lead, audit, maquette } = item;
    const email = (audit.releve?.emails || [])[0] || '';
    md.push(`\n---\n\n## ${lead.nom} — ${lead.ville || lead.ville_recherche}\n`);
    md.push(`- **E-mail :** ${email || '⚠️ aucun trouvé sur le site → appeler ou chercher sur la page contact'}`);
    md.push(`- **Téléphone :** ${lead.telephone || '—'} · **Note Google :** ${lead.note ?? '—'} (${lead.nb_avis} avis) · **Score d'opportunité :** ${audit.score}/100`);
    md.push(`- **Site actuel :** ${lead.site} · **Maquette :** ${maquette.url}`);
    md.push(`- **Constats :** ${(audit.constats || []).map((c) => c.texte).join(' · ')}\n`);
    seq.forEach((e, i) => {
      md.push(`### E-mail ${i + 1}${e.delai_jours ? ` (J+${e.delai_jours})` : ' (J0)'} — Objet : ${e.objet}\n`);
      md.push('```\n' + e.corps + '\n```\n');
    });
    lignes.push([
      email, lead.nom, lead.ville || lead.ville_recherche, lead.telephone, lead.site, lead.note, lead.nb_avis, audit.score,
      maquette.url, lienWhatsApp(cfg, lead.nom),
      seq[0].objet, seq[0].corps, seq[1].objet, seq[1].corps, seq[2].objet, seq[2].corps,
    ].map(csvCell).join(','));
  }

  fs.writeFileSync(path.join(dossierLot, 'emails.md'), md.join('\n') + '\n');
  fs.writeFileSync(path.join(dossierLot, 'import-envoi.csv'), '﻿' + lignes.join('\n') + '\n');
}

module.exports = { sequence, ecrireLot };
