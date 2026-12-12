/**
 * The whole chain on the fictitious client, command by command as an operator types them: blank
 * questionnaire, config, bench, build, check, local acceptance run under `wrangler pages dev`
 * (Chromium, outgoing services replaced by a local stand-in), dry run of the deployment, handover,
 * seven-day report, board. Then the check must refuse a tampered deliverable.
 */
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import { plainSpaces } from '@e3d/legal';
import { afterAll, describe, expect, it } from 'vitest';
import { main } from '../src/cli';
import { EXIT } from '../src/context';
import { readJournal } from '../src/journal';
import { clientPaths, DELIVER_ROOT, portOf } from '../src/paths';
import { EXAMPLE_ID, printed, tempDir, testContext, writeQuestionnaire } from './helpers';

const work = tempDir('chaine');
const clients = join(work.dir, 'clients');
const paths = clientPaths(clients, EXAMPLE_ID);
const offset = Number(process.env.E3D_PORT_OFFSET ?? 0);
const env = { E3D_EDITEUR_CONTACT: 'contact@editeur.example', E3D_OPERATEUR: 'Opérateur de test' };

afterAll(() => work.remove());

async function deliver(...argv: string[]): Promise<{ code: number; out: string }> {
  const ctx = testContext(clients, { env });
  const code = await main(argv, ctx);
  return { code, out: printed(ctx) };
}

function last(step: string) {
  return readJournal(paths).filter((entry) => entry.step === step).at(-1);
}

function refused(port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      done(false);
    });
    socket.once('error', () => done(true));
  });
}

/** True when nothing listens on the port any more, within five seconds (workerd stops after wrangler). */
async function portIsFree(port: number): Promise<boolean> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (await refused(port)) return true;
    await new Promise((done) => setTimeout(done, 100));
  }
  return false;
}

describe('delivery chain of a fictitious client', () => {
  it('questionnaire, then config: a blank answer stops, the filled one passes', async () => {
    expect((await deliver('questionnaire', '--client', EXAMPLE_ID, '--metier', 'pergola')).code).toBe(EXIT.ok);
    const blank = await deliver('config', '--client', EXAMPLE_ID);
    expect(blank.code).toBe(EXIT.input);
    expect(blank.out).toMatch(/réponse manquante : questionnaire\.company\.name/);

    const filled = writeQuestionnaire(join(work.dir, 'reponses'));
    copyFileSync(filled, paths.questionnaire);
    copyFileSync(join(work.dir, 'reponses/logo.svg'), join(paths.root, 'logo.svg'));
    const config = await deliver('config', '--client', EXAMPLE_ID);
    expect(config.code, config.out).toBe(EXIT.ok);
    expect(config.out).toContain('9 prix de l\'entreprise');
  });

  it('build refused before the bench, then bench, build and check', async () => {
    const early = await deliver('build', '--client', EXAMPLE_ID);
    expect(early.code).toBe(EXIT.refused);
    expect(early.out).toMatch(/Pas de banc d'acceptation valable/);

    const bench = await deliver('acceptation', '--client', EXAMPLE_ID);
    expect(bench.code, bench.out).toBe(EXIT.ok);

    const build = await deliver('build', '--client', EXAMPLE_ID);
    expect(build.code, build.out).toBe(EXIT.ok);
    for (const file of ['dist/index.html', 'dist/_headers', 'dist/embed.js', 'dist/logo.svg', 'functions/api/lead.js', 'MANIFEST.json']) {
      expect(existsSync(join(paths.livrable, file)), file).toBe(true);
    }
    // The Function recomputes with the pergola module only (apps/estimator/build/trades.ts).
    const fn = readFileSync(join(paths.livrable, 'functions/api/lead.js'), 'utf8');
    expect(fn).toContain('pour un modèle en kit, puis 1 à 3 jours de pose');
    for (const other of ['Désembouage du circuit de chauffage', 'Batterie de stockage', 'Piscine en kit de blocs', 'Toit en panneaux solaires', 'Stationnement ou cave']) {
      expect(fn, other).not.toContain(other);
    }
    const manifest = JSON.parse(readFileSync(paths.manifest, 'utf8')) as { livrableSha256: string; acceptance: { outcome: string } };
    expect(manifest.acceptance.outcome).toBe('ok');

    const control = await deliver('controle', '--client', EXAMPLE_ID);
    expect(control.code, control.out).toBe(EXIT.ok);
    expect(last('controle')).toMatchObject({ outcome: 'ok', data: { livrableSha256: manifest.livrableSha256, failed: [], attention: ['fictif'] } });
  }, 180_000);

  it('local acceptance run: Function, headers, journey in Chromium, lead through the stubbed services', async () => {
    const recette = await deliver('recette', '--client', EXAMPLE_ID, '--local');
    expect(recette.code, recette.out).toBe(EXIT.ok);
    const entry = last('recette');
    expect(entry).toMatchObject({ outcome: 'ok', data: { mode: 'local', failed: [], testSubmission: true } });
    expect(String(entry?.data?.reference)).toMatch(/^EST-\d{6}-[2-9A-HJKMNP-Z]{6}$/);
    for (const label of [
      'Page de l’estimateur',
      'En-têtes de sécurité servis',
      'Chargement dans Chromium',
      'Largeur mobile (375 px)',
      'Demande de test',
      'Vérification Turnstile côté serveur',
      'Email de la demande (brevo)',
      'Aucun autre appel sortant de la Function',
    ]) {
      expect(recette.out).toMatch(new RegExp(`^ok {7}  ${label.replace(/[()]/g, '\\$&')} :`, 'm'));
    }
    expect(existsSync(join(paths.reports, 'recette-locale.md'))).toBe(true);
    // Nothing left running: wrangler, workerd and the stand-in have released their ports.
    for (const port of [portOf('pagesDev', offset), portOf('stub', offset), portOf('inspector', offset)]) {
      expect(await portIsFree(port), `port ${port}`).toBe(true);
    }
  }, 240_000);

  it('dry run of the deployment, handover, seven-day report, status and board', async () => {
    const deploy = await deliver('deploiement', '--client', EXAMPLE_ID);
    expect(deploy.code, deploy.out).toBe(EXIT.ok);
    expect(last('deploiement')).toMatchObject({ outcome: 'a-blanc' });

    const handover = await deliver('remise', '--client', EXAMPLE_ID, '--date', '2026-12-14', '--retrait-acces', '2026-12-14');
    expect(handover.code, handover.out).toBe(EXIT.ok);
    expect(readdirSync(paths.handover).sort()).toEqual(['fiche-de-remise.md', 'integration.md', 'mentions-legales.md', 'politique-de-confidentialite.md', 'revocation.md']);
    const sheet = plainSpaces(readFileSync(join(paths.handover, 'fiche-de-remise.md'), 'utf8'));
    expect(sheet).toContain('## Limiter les envois abusifs');
    expect(sheet).toContain('DNS chez OVH');
    expect(sheet).not.toMatch(/\[À COMPLÉTER : (?:procédure|contact de l)/);
    expect(handover.out).toMatch(/mentions-legales\.md : \d+ champ\(s\) à compléter/);

    const stats = join(DELIVER_ROOT, 'examples/statistiques.example.csv');
    const report = await deliver('bilan', '--client', EXAMPLE_ID, '--statistiques', stats, '--demandes', '4', '--date', '2026-12-22');
    expect(report.code, report.out).toBe(EXIT.ok);
    const bilan = plainSpaces(readFileSync(join(paths.reports, 'bilan-j7.md'), 'utf8'));
    expect(bilan).toContain('248');
    expect(bilan).toContain('1,6 %');

    const status = await deliver('etat', '--client', EXAMPLE_ID);
    expect(status.code).toBe(EXIT.ok);
    const board = await deliver('tableau');
    expect(board.code).toBe(EXIT.ok);
    expect(board.out).toContain(EXAMPLE_ID);
    expect((await deliver('journal', '--client', EXAMPLE_ID)).code).toBe(EXIT.ok);
  });

  it('keeps the log free of addresses, phone numbers and the test visitor', () => {
    const journal = readFileSync(paths.journal, 'utf8');
    expect(readJournal(paths).map((entry) => entry.step)).toEqual(
      expect.arrayContaining(['questionnaire', 'config', 'acceptation', 'build', 'controle', 'recette', 'deploiement', 'remise', 'bilan']),
    );
    for (const value of ['demandes@atelier-fictif.example', 'contact@atelier-fictif.example', '01 99 00 12 34', 'Camille', 'courriel.example']) {
      expect(journal).not.toContain(value);
    }
    expect(journal).toContain('"operator":"Opérateur de test"');
  });
});

describe('check of a tampered deliverable', () => {
  it('refuses each problem by name, and the acceptance run does not start', async () => {
    const assets = join(paths.dist, 'assets');
    const script = readdirSync(assets).find((file) => /^index-.*\.js$/.test(file));
    expect(script).toBeDefined();
    const target = join(assets, script as string);
    const original = readFileSync(target, 'utf8');
    const fakeBrevoKey = ['xkeysib', '0'.repeat(64), 'FAUSSECLEFICTIVE'].join('-');
    writeFileSync(target, `${original}\n/*demandes@atelier-fictif.example 1x00000000000000000000AA ${fakeBrevoKey}*/\n`);
    writeFileSync(join(paths.dist, '.dev.vars'), 'TURNSTILE_SECRET_KEY="valeur-fictive"\n');
    try {
      const control = await deliver('controle', '--client', EXAMPLE_ID);
      expect(control.code).toBe(EXIT.refused);
      expect(control.out).toMatch(/rien ne doit partir/);
      expect(last('controle')?.data?.failed).toEqual(expect.arrayContaining(['livrable', 'fichiers-interdits', 'secrets', 'turnstile', 'destinataires']));
      const recette = await deliver('recette', '--client', EXAMPLE_ID, '--local');
      expect(recette.code).toBe(EXIT.refused);
      expect(recette.out).toMatch(/Livrable modifié depuis le build/);
    } finally {
      writeFileSync(target, original);
      rmSync(join(paths.dist, '.dev.vars'), { force: true });
    }
    const again = await deliver('controle', '--client', EXAMPLE_ID);
    expect(again.code, again.out).toBe(EXIT.ok);
  }, 60_000);
});
