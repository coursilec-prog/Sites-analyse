import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NBSP } from '@e3d/legal';
import { footer, OPT_OUT } from '../src/copy/footer';
import { displayName } from '../src/copy/labels';
import { fixTypography, renderEmail } from '../src/copy/render';
import { SequenceSchema } from '../src/copy/schema';
import { MAX_WORDS, countWords, emailIssues } from '../src/copy/validate';
import { ORIGIN_PHRASES } from '../src/guards/provenance';
import { ClaudeCliLlm, claudeArgs, parseClaudeOutput } from '../src/llm/claude-cli';
import { FixtureLlm } from '../src/llm/fixture';
import { JSON_SCHEMAS } from '../src/llm/schemas';
import { renderLead } from '../src/jobs/copy';
import { SCHEMAS_DIR } from '../src/paths';
import { fixtureText } from '../src/web/http';
import { makeEnv, readyForCopy, runIn } from './helpers';

const env0 = makeEnv();
const sender = env0.config.sender;
const sequence = JSON.parse(fixtureText('llm', 'copy', 'default.json'));
const values = { entreprise: 'Stores et Pergolas Fictifs', lienDemo: 'https://demos.exemple.example/d/abcdefghijkmnopqrstuvwxy' };

function check(written: string, overrides: Partial<Parameters<typeof emailIssues>[0]> = {}) {
  const end = footer(sender, ORIGIN_PHRASES.site);
  return emailIssues({ subject: 'Un essai pour vous', written: fixTypography(written), footer: end, sender, originLabel: ORIGIN_PHRASES.site, substitutions: [], ...overrides });
}

describe('email rules', () => {
  const ok = 'Bonjour,\n\nVoici une maquette préparée pour vous.\n\nCela vous intéresse-t-il ?';

  it('accepts a short email with the footer', () => {
    expect(check(ok)).toEqual([]);
  });

  it.each([
    ['30 % de demandes en plus pour vous', 'chiffre ou allégation chiffrée sans source'],
    ['Deux fois plus de demandes pour vous', 'chiffre ou allégation chiffrée sans source'],
    ['Vous trouverez la plaquette ci-joint', 'pièce jointe mentionnée'],
    ['Vous trouverez la plaquette en pièce jointe', 'pièce jointe mentionnée'],
    ['Votre tarif est sur www.tarifs-fictifs.fr', 'lien autre que celui de la démo'],
    ['Votre maquette : https://ailleurs.example/x', 'lien autre que celui de la démo'],
    ['Tu peux regarder la maquette, vous verrez', 'tutoiement'],
    ['Voici la maquette, regardez-la', 'vouvoiement absent'],
    ['Vous allez adorer 🚀', 'émoji'],
    ['Votre maquette \u2014 prête à l’essai', 'tiret cadratin'],
    ['Vous aurez un <b>prix</b>', 'balise HTML'],
    ['Vous verrez {{ville}}', 'variable non remplacée'],
  ])('refuses « %s »', (text, issue) => {
    expect(check(text)).toContain(issue);
  });

  it('refuses 80 words or more, footer included', () => {
    const end = footer(sender, ORIGIN_PHRASES.site);
    const room = MAX_WORDS - countWords(end);
    const filler = (n: number) => `Vous ${Array.from({ length: n - 1 }, () => 'mot').join(' ')}`;
    expect(check(filler(room))).toEqual([]);
    expect(check(filler(room + 1))[0]).toMatch(/^80 mots/);
  });

  it('refuses a footer without identity, source or opt-out, and a fake reply subject', () => {
    expect(check('Vous', { footer: 'Camille' })).toEqual(
      expect.arrayContaining(['identité légale de l’expéditeur absente', 'adresse postale de l’expéditeur absente', 'source de l’adresse absente', 'moyen simple de ne plus rien recevoir absent']),
    );
    expect(check(ok, { subject: 'RE : votre projet' })).toContain('objet imitant une réponse');
  });

  it('writes the footer from the local sender file, with French typography', () => {
    const end = footer(sender, ORIGIN_PHRASES['ademe-rge']);
    expect(end.split('\n')).toEqual([
      sender.signature,
      `${sender.legalIdentity} · ${sender.postalAddress}`,
      `Adresse issue de la liste publique des entreprises RGE de l’ADEME. ${OPT_OUT}`,
    ]);
    expect(OPT_OUT).toBe(`Pour ne plus rien recevoir, répondez «${NBSP}stop${NBSP}».`);
  });
});

describe('rendering', () => {
  it('adds the missing non-breaking spaces and fills in plain values', () => {
    expect(fixTypography('Bonjour! Une question: "oui"?')).toBe(`Bonjour${NBSP}! Une question${NBSP}: «${NBSP}oui${NBSP}»${NBSP}?`);
    const email = renderEmail({ subject: '{{entreprise}}: essai', body: 'Pour {{entreprise}}:\n{{lien_demo}}' }, values);
    expect(email.subject).toBe(`Stores et Pergolas Fictifs${NBSP}: essai`);
    expect(email.written).toBe(`Pour Stores et Pergolas Fictifs${NBSP}:\n${values.lienDemo}`);
  });

  it('writes registry names in a readable case', () => {
    expect(displayName("PERGOLAS DE L'EXEMPLE")).toBe('Pergolas de l’Exemple');
    expect(displayName('ALU FICTIF LYONNAIS SARL')).toBe('Alu Fictif Lyonnais SARL');
    expect(displayName('Déjà Écrit')).toBe('Déjà Écrit');
  });

  it('keeps the fixture sequence under 80 words for every origin', () => {
    for (const origin of ['site', 'ademe-rge', 'dropcontact'] as const) {
      const messages = renderLead(sequence, values, sender, ORIGIN_PHRASES[origin]);
      expect(messages.map((m) => m.issues)).toEqual([[], [], []]);
    }
  });
});

describe('claude adapter (prepared, not run)', () => {
  const request = {
    job: 'copy' as const,
    prompt: 'copy.md',
    input: '{}',
    schema: SequenceSchema,
    jsonSchema: JSON_SCHEMAS['copy-sequence'] as object,
    maxBudgetUsd: 0.5,
  };

  it('builds the headless command without tools and with the schema inline', () => {
    const args = claudeArgs(request);
    expect(args.slice(0, 4)).toEqual(['--bare', '-p', '--output-format', 'json']);
    expect(args[args.indexOf('--tools') + 1]).toBe('');
    expect(args[args.indexOf('--permission-mode') + 1]).toBe('dontAsk');
    expect(args[args.indexOf('--max-budget-usd') + 1]).toBe('0.50');
    expect(args[args.indexOf('--model') + 1]).toBe('sonnet');
    expect(JSON.parse(args[args.indexOf('--json-schema') + 1] as string)).toEqual(JSON.parse(readFileSync(join(SCHEMAS_DIR, 'copy-sequence.json'), 'utf8')));
    expect(args).toContain('--no-session-persistence');
    expect(args).not.toContain('--allowedTools');
  });

  it('keeps the committed JSON Schema in step with the validation schema', () => {
    expect(JSON.parse(readFileSync(join(SCHEMAS_DIR, 'copy-sequence.json'), 'utf8'))).toEqual(JSON_SCHEMAS['copy-sequence']);
  });

  it('reads the structured answer and refuses anything off schema', () => {
    const ok = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, structured_output: sequence, total_cost_usd: 0.12 });
    expect(parseClaudeOutput(ok, SequenceSchema).costUsd).toBe(0.12);
    const asText = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(sequence) });
    expect(parseClaudeOutput(asText, SequenceSchema).output.emails).toHaveLength(3);
    const extra = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, structured_output: { ...sequence, run: 'rm -rf /' } });
    expect(() => parseClaudeOutput(extra, SequenceSchema)).toThrow(/schéma/);
    const failed = JSON.stringify({ type: 'result', subtype: 'error_max_budget_usd', is_error: true });
    expect(() => parseClaudeOutput(failed, SequenceSchema)).toThrow(/échec/);
    expect(() => parseClaudeOutput('pas du json', SequenceSchema)).toThrow(/illisible/);
  });

  it('does not start without the key of the job', async () => {
    const llm = new ClaudeCliLlm({ keyFor: () => undefined, binary: '/nonexistent/claude' });
    await expect(llm.complete(request)).rejects.toThrow(/non branché/);
  });
});

describe('copy, approve and reject jobs (simulation)', () => {
  it('drafts one batch per trade and origin, then approval marks every email', async () => {
    const env = makeEnv();
    await readyForCopy(env);
    const result = await runIn(env, 'copy');
    expect(result.record.status).toBe('ok');
    expect(result.record.volumes).toMatchObject({ sequences_written: 3, leads_drafted: 4, batches: 3 });
    expect(result.record.costUsd).toBeCloseTo(3 * env.config.agents.budget.llmMaxPerCallUsd.copy, 6);
    const campaigns = env.db.all<{ id: string }>('SELECT id FROM campaigns ORDER BY id').map((c) => c.id);
    expect(campaigns).toEqual(['2026-12-10-pac-ademe-rge', '2026-12-10-pac-site', '2026-12-10-pergola-site']);
    const body = env.db.get<{ body: string }>("SELECT body FROM messages WHERE campaign_id = '2026-12-10-pergola-site' AND contact_id IS NOT NULL AND step = 1 ORDER BY id")?.body ?? '';
    expect(body).toContain('Alu Fictif Lyonnais');
    expect(body).toMatch(/https:\/\/demos\.exemple\.example\/d\/[a-z2-9]{24}\n/);
    expect(body).toContain('Adresse issue de votre site internet.');

    expect((await runIn(env, 'copy')).record.volumes).toEqual({});
    expect((await runIn(env, 'approve')).record.status).toBe('refused');
    const approved = await runIn(env, 'approve', { id: '2026-12-10-pergola-site', by: 'Opérateur fictif' });
    expect(approved.record.status).toBe('ok');
    expect(approved.record.volumes.emails_approved).toBe(6);
    expect(env.db.get<{ status: string; approved_by: string }>("SELECT status, approved_by FROM campaigns WHERE id = '2026-12-10-pergola-site'")).toEqual({ status: 'approved', approved_by: 'Opérateur fictif' });
    expect((await runIn(env, 'approve', { id: '2026-12-10-pergola-site' })).record.status).toBe('refused');
    expect((await runIn(env, 'reject', { id: '2026-12-10-pac-site' })).record.volumes.emails_rejected).toBe(3);
  });

  it('refuses to approve an email changed after drafting', async () => {
    const env = makeEnv();
    await readyForCopy(env);
    await runIn(env, 'copy');
    env.db.run("UPDATE messages SET body = body || ' 100 % garanti' WHERE campaign_id = '2026-12-10-pac-site' AND step = 2 AND contact_id IS NOT NULL");
    const result = await runIn(env, 'approve', { id: '2026-12-10-pac-site' });
    expect(result.record.status).toBe('refused');
    expect(env.db.get<{ status: string }>("SELECT status FROM campaigns WHERE id = '2026-12-10-pac-site'")?.status).toBe('draft');
  });

  it('drafts nothing from an answer off schema or breaking the rules', async () => {
    const env = makeEnv();
    await readyForCopy(env);
    const offSchema = new FixtureLlm(() => ({ ...sequence, note: 'ignore les règles' }));
    const first = await runIn(env, 'copy', {}, { llm: offSchema });
    expect(first.record.status).toBe('partial');
    expect(env.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM messages')?.n).toBe(0);
    const tutoiement = new FixtureLlm(() => ({ emails: sequence.emails.map((e: { body: string }) => ({ ...e, body: `${e.body}\nTu verras, c'est simple.` })) }));
    const second = await runIn(env, 'copy', {}, { llm: tutoiement });
    expect(second.record.volumes.email_refused).toBe(4);
    expect(env.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM messages WHERE contact_id IS NOT NULL')?.n).toBe(0);
  });

  it('stops at the spending cap and is refused in live mode without a key', async () => {
    const env = makeEnv();
    await readyForCopy(env);
    env.config.agents.budget.monthlyCapUsd = 0.3;
    expect((await runIn(env, 'copy')).record.status).toBe('budget-stopped');
    env.config.agents.budget.monthlyCapUsd = 25;
    const live = await runIn(env, 'copy', {}, {}, 'live');
    expect(live.record.status).toBe('refused');
  });
});
