/**
 * The real mode of the deployment never runs without `--reel` and the typed confirmation.
 *
 * Test data is fictitious by rule (`.example` domains, SIRET 000…), and the real mode refuses a
 * fictitious client without exception. To walk the real path all the same, this file replaces
 * `loadClient` by a version that forgets the fictitious marks when `pretend.real` is set, and gives
 * `runDeploy` a fake gateway: nothing reaches Cloudflare, `fetch` fails the test if called.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { main } from '../src/cli';
import { DeliverError, EXIT, memoryIo } from '../src/context';
import { livrableDigest } from '../src/build-step';
import { authorizeRealDeploy, runDeploy } from '../src/deploy-step';
import type { Gateway, RealDeployState } from '../src/deploy-step';
import { writeJson, writeText } from '../src/files';
import { appendJournal, readJournal } from '../src/journal';
import { clientPaths } from '../src/paths';
import { plainSpaces } from '@e3d/legal';
import { EXAMPLE_ID, NOW, printed, tempDir, testContext, writeQuestionnaire } from './helpers';

const pretend = vi.hoisted(() => ({ real: false }));

vi.mock('../src/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/client')>();
  return {
    ...actual,
    loadClient: (...args: Parameters<typeof actual.loadClient>) => {
      const client = actual.loadClient(...args);
      return pretend.real ? { ...client, fictitious: [] } : client;
    },
  };
});

const PROJECT = 'estimateur-atelier-fictif-pergolas';
const PHRASE = `deployer ${PROJECT}`;
const TOKEN = 'jeton-fictif-de-test';
const REAL_ENV = { CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_ACCOUNT_ID: 'compte-fictif' };
const COMMAND = `pnpm deliver deploiement --client ${EXAMPLE_ID} --reel`;

const work = tempDir('deploy');
const clients = join(work.dir, 'clients');
const paths = clientPaths(clients, EXAMPLE_ID);
let fetchSpy: MockInstance<typeof fetch>;

beforeAll(async () => {
  const questionnaire = writeQuestionnaire(join(work.dir, 'reponses'));
  expect(await main(['config', '--client', EXAMPLE_ID, '--questionnaire', questionnaire], testContext(clients))).toBe(EXIT.ok);
  expect(await main(['acceptation', '--client', EXAMPLE_ID], testContext(clients))).toBe(EXIT.ok);
});
afterAll(() => work.remove());
beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.reject(new Error('aucun appel réseau dans ces tests')));
});
afterEach(() => {
  fetchSpy.mockRestore();
  pretend.real = false;
});

function lastDeployEntry() {
  return readJournal(paths).filter((entry) => entry.step === 'deploiement').at(-1);
}

interface Call {
  what: string;
  stdin?: string;
  interactive?: boolean;
  body?: unknown;
}

/** Answers like the Cloudflare API and wrangler would, and records every call. */
function fakeGateway(options: { failDeploy?: boolean } = {}): { gateway: Gateway; calls: Call[] } {
  const calls: Call[] = [];
  let created = false;
  const gateway: Gateway = {
    async api(method, path, body) {
      calls.push({ what: `${method} ${path.replace('/accounts/compte-fictif', '')}`, ...(body === undefined ? {} : { body }) });
      if (method === 'GET' && path.endsWith(`/projects/${PROJECT}`)) {
        return created ? { status: 200, body: { result: { subdomain: `${PROJECT}.pages.dev` } } } : { status: 404, body: null };
      }
      if (method === 'GET' && path.endsWith('/domains')) return { status: 200, body: { result: [] } };
      if (method === 'GET') return { status: 200, body: { result: { status: 'pending' } } };
      return { status: 200, body: { success: true } };
    },
    async wrangler(args, call) {
      calls.push({ what: `wrangler ${args.join(' ')}`, ...(call.stdin !== undefined ? { stdin: call.stdin } : {}), ...(call.interactive ? { interactive: true } : {}) });
      if (args[1] === 'project' && args[2] === 'create') created = true;
      return args[1] === 'deploy' && options.failDeploy ? 1 : 0;
    },
  };
  return { gateway, calls };
}

describe('dry run, the default', () => {
  it('prints and writes the exact sequence, creates no gateway, asks nothing, calls nothing', async () => {
    const createGateway = vi.fn(() => fakeGateway().gateway);
    const ctx = testContext(clients, { interactive: true, answers: [PHRASE], env: REAL_ENV });
    expect(await runDeploy(ctx, { clientId: EXAMPLE_ID, real: false, command: `pnpm deliver deploiement --client ${EXAMPLE_ID}` }, { createGateway })).toBe(EXIT.ok);
    expect(createGateway).not.toHaveBeenCalled();
    expect(ctx.io.questions).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    const out = printed(ctx);
    expect(out).toContain("Mise en ligne À BLANC de « atelier-fictif-pergolas » : rien n'est exécuté, rien n'est envoyé.");
    expect(out).toContain(`wrangler pages project create ${PROJECT} --production-branch main --compatibility-date 2026-12-01`);
    expect(out).toContain(`wrangler pages secret put BREVO_API_KEY --project-name ${PROJECT}`);
    expect(out).toContain(`wrangler pages deploy dist --project-name ${PROJECT} --branch main`);
    expect(out).not.toContain(TOKEN);
    const report = plainSpaces(readFileSync(join(paths.reports, 'deploiement-a-blanc.md'), 'utf8'));
    expect(report).toContain('## Limitation de débit de /api/lead');
    expect(report).toContain('DNS chez OVH : pas de règle WAF possible');
    expect(report).toContain('permission « Compte > Cloudflare Pages > Modifier »');
    expect(report).toContain("Il n'existe pas de rôle limité à un seul projet");
    expect(lastDeployEntry()).toMatchObject({ step: 'deploiement', outcome: 'a-blanc' });
  });

  it('is also what the command line does without --reel', async () => {
    const ctx = testContext(clients, { interactive: true, answers: [PHRASE], env: REAL_ENV });
    expect(await main(['deploiement', '--client', EXAMPLE_ID], ctx)).toBe(EXIT.ok);
    expect(ctx.io.questions).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(printed(ctx)).toMatch(/À BLANC/);
  });
});

describe('real mode refused', () => {
  it('for a fictitious client, even with --reel, the token and the right phrase', async () => {
    const createGateway = vi.fn(() => fakeGateway().gateway);
    const ctx = testContext(clients, { interactive: true, answers: [PHRASE], env: REAL_ENV });
    await expect(runDeploy(ctx, { clientId: EXAMPLE_ID, real: true, command: COMMAND }, { createGateway })).rejects.toMatchObject({ exitCode: EXIT.refused, message: expect.stringMatching(/Client fictif/) });
    expect(createGateway).not.toHaveBeenCalled();
    expect(ctx.io.questions).toEqual([]);
    expect(lastDeployEntry()).toMatchObject({ outcome: 'refus' });
    const cli = testContext(clients, { interactive: true, answers: [PHRASE], env: REAL_ENV });
    expect(await main(['deploiement', '--client', EXAMPLE_ID, '--reel'], cli)).toBe(EXIT.refused);
    expect(cli.io.questions).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('when the token or the confirmation is given as an argument', async () => {
    for (const argv of [
      ['deploiement', '--client', EXAMPLE_ID, '--reel', '--token', TOKEN],
      ['deploiement', '--client', EXAMPLE_ID, '--reel', `--jeton=${TOKEN}`],
      ['deploiement', '--client', EXAMPLE_ID, '--reel', '--confirmation', PHRASE],
      ['deploiement', '--client', EXAMPLE_ID, '--reel', '--oui'],
    ]) {
      const ctx = testContext(clients, { interactive: true, answers: [PHRASE], env: REAL_ENV });
      expect(await main(argv, ctx), argv.join(' ')).toBe(EXIT.input);
      expect(ctx.io.questions).toEqual([]);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('the gate of the real mode', () => {
  const ready: RealDeployState = {
    real: true,
    fictitious: [],
    livrable: { current: 'a'.repeat(64), manifest: 'a'.repeat(64), checked: 'a'.repeat(64) },
    source: '0b850ca',
    acceptance: true,
    env: REAL_ENV,
    project: PROJECT,
  };
  const cases: [string, Partial<RealDeployState>, number][] = [
    ['without --reel', { real: false }, EXIT.refused],
    ['for a fictitious client', { fictitious: ['domaine réservé (.example, .invalid, .test)'] }, EXIT.refused],
    ['without a deliverable', { livrable: { current: null, manifest: null, checked: null } }, EXIT.refused],
    ['when the deliverable changed after the build', { livrable: { current: 'b'.repeat(64), manifest: 'a'.repeat(64), checked: 'a'.repeat(64) } }, EXIT.refused],
    ['when the deliverable was not checked', { livrable: { current: 'a'.repeat(64), manifest: 'a'.repeat(64), checked: null } }, EXIT.refused],
    ['when another deliverable was checked', { livrable: { current: 'a'.repeat(64), manifest: 'a'.repeat(64), checked: 'c'.repeat(64) } }, EXIT.refused],
    ['when built from uncommitted code', { source: '0b850ca-modifie' }, EXIT.refused],
    ['without a valid bench', { acceptance: false }, EXIT.refused],
    ['without the token in the environment', { env: { CLOUDFLARE_ACCOUNT_ID: 'compte-fictif' } }, EXIT.input],
    ['without the account in the environment', { env: { CLOUDFLARE_API_TOKEN: TOKEN } }, EXIT.input],
  ];
  for (const [name, change, code] of cases) {
    it(`refuses ${name}, before asking anything`, async () => {
      const io = memoryIo({ interactive: true, answers: [PHRASE] });
      await expect(authorizeRealDeploy({ ...ready, ...change }, io)).rejects.toMatchObject({ exitCode: code });
      expect(io.questions).toEqual([]);
    });
  }

  it('refuses without a terminal to type the confirmation in', async () => {
    const io = memoryIo({ interactive: false, answers: [PHRASE] });
    await expect(authorizeRealDeploy(ready, io)).rejects.toBeInstanceOf(DeliverError);
    expect(io.questions).toEqual([]);
  });

  for (const answer of [null, '', 'oui', 'y', 'deployer', `deployer ${PROJECT}-bis`, `Deployer ${PROJECT}`]) {
    it(`refuses the answer ${JSON.stringify(answer)}`, async () => {
      const io = memoryIo({ interactive: true, answers: answer === null ? [] : [answer] });
      await expect(authorizeRealDeploy(ready, io)).rejects.toMatchObject({ exitCode: EXIT.refused, message: expect.stringMatching(/Confirmation incorrecte/) });
      expect(io.questions).toHaveLength(1);
    });
  }

  it('opens only with the exact phrase typed', async () => {
    const io = memoryIo({ interactive: true, answers: [`  ${PHRASE} `] });
    await expect(authorizeRealDeploy(ready, io)).resolves.toBeUndefined();
    expect(io.questions).toEqual([`Mise en ligne réelle sur le compte Cloudflare du client. Tapez « ${PHRASE} » pour confirmer : `]);
  });
});

describe('real mode, walked with a fake gateway', () => {
  let digest = '';

  beforeAll(() => {
    // A deliverable made by hand, recorded as built from a commit and checked.
    writeText(join(paths.dist, 'index.html'), '<!doctype html><title>Livrable de test</title>');
    writeText(paths.functionFile, 'export const onRequestPost = () => new Response(null, { status: 500 });\n');
    digest = livrableDigest(paths);
    writeJson(paths.manifest, { format: 'e3d-livrable/1', clientId: EXAMPLE_ID, source: '0b850ca', livrableSha256: digest });
    appendJournal(paths, { at: NOW.toISOString(), step: 'controle', command: `pnpm deliver controle --client ${EXAMPLE_ID}`, outcome: 'ok', summary: 'Contrôle (fabriqué pour le test).', data: { livrableSha256: digest } });
  });

  async function attempt(options: { env?: Record<string, string>; interactive?: boolean; answers?: readonly string[] }) {
    pretend.real = true;
    const fake = fakeGateway();
    const createGateway = vi.fn(() => fake.gateway);
    const ctx = testContext(clients, { interactive: options.interactive ?? true, answers: [...(options.answers ?? [])], env: options.env ?? REAL_ENV });
    const result = await runDeploy(ctx, { clientId: EXAMPLE_ID, real: true, command: COMMAND }, { createGateway }).then(
      (code) => code,
      (error: unknown) => (error instanceof DeliverError ? error.exitCode : Promise.reject(error)),
    );
    return { result, createGateway, ctx, calls: fake.calls };
  }

  it('creates nothing without the token, without a terminal or with a wrong phrase', async () => {
    for (const [options, code] of [
      [{ env: {} }, EXIT.input],
      [{ interactive: false, answers: [PHRASE] }, EXIT.input],
      [{ answers: ['oui'] }, EXIT.refused],
      [{ answers: [] }, EXIT.refused],
    ] as const) {
      const { result, createGateway, calls } = await attempt(options);
      expect(result, JSON.stringify(options)).toBe(code);
      expect(createGateway).not.toHaveBeenCalled();
      expect(calls).toEqual([]);
      expect(lastDeployEntry()).toMatchObject({ outcome: 'refus' });
    }
  });

  it('creates nothing when the deliverable changed after the check', async () => {
    const index = join(paths.dist, 'index.html');
    const original = readFileSync(index, 'utf8');
    writeFileSync(index, `${original}<!-- modifié -->`);
    try {
      const { result, createGateway } = await attempt({ answers: [PHRASE] });
      expect(result).toBe(EXIT.refused);
      expect(createGateway).not.toHaveBeenCalled();
    } finally {
      writeFileSync(index, original);
    }
  });

  it('with the phrase: runs the sequence, secrets never as arguments, nothing secret in the output or the log', async () => {
    const { result, createGateway, ctx, calls } = await attempt({ answers: [PHRASE] });
    expect(result).toBe(EXIT.ok);
    expect(createGateway).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    const project = `/pages/projects/${PROJECT}`;
    expect(calls.map((call) => call.what)).toEqual([
      `GET ${project}`,
      `wrangler pages project create ${PROJECT} --production-branch main --compatibility-date 2026-12-01`,
      `GET ${project}`,
      `PATCH ${project}`,
      `wrangler pages secret put TURNSTILE_SECRET_KEY --project-name ${PROJECT}`,
      `wrangler pages secret put IP_SALT --project-name ${PROJECT}`,
      `wrangler pages secret put BREVO_API_KEY --project-name ${PROJECT}`,
      `wrangler pages deploy dist --project-name ${PROJECT} --branch main --commit-dirty=true --commit-message livrable ${digest.slice(0, 12)}`,
      `GET ${project}/domains`,
      `POST ${project}/domains`,
      `GET ${project}/domains/estimation.atelier-fictif.example`,
    ]);
    const secret = (name: string) => calls.find((call) => call.what.includes(`secret put ${name} `));
    expect(secret('TURNSTILE_SECRET_KEY')).toMatchObject({ interactive: true });
    expect(secret('BREVO_API_KEY')).toMatchObject({ interactive: true });
    const salt = secret('IP_SALT')?.stdin ?? '';
    expect(salt).toMatch(/^[0-9a-f]{64}$/);
    const patch = calls.find((call) => call.what.startsWith('PATCH'))?.body as { deployment_configs: { production: { env_vars: Record<string, { type: string; value: string }> } } };
    const vars = patch.deployment_configs.production.env_vars;
    expect(Object.keys(vars).sort()).toEqual(['ALLOWED_ORIGINS', 'COMPANY_NAME', 'COMPANY_PHONE', 'CONFIRMATION_TO_PROSPECT', 'LEAD_CHANNEL', 'LEAD_FROM', 'LEAD_RECIPIENTS']);
    expect(vars.ALLOWED_ORIGINS).toEqual({ type: 'plain_text', value: 'https://estimation.atelier-fictif.example' });
    const everything = [JSON.stringify(calls.filter((call) => !call.what.includes('IP_SALT'))), printed(ctx), readFileSync(paths.journal, 'utf8'), readFileSync(join(paths.reports, 'deploiement.md'), 'utf8')].join('\n');
    expect(everything).not.toContain(TOKEN);
    expect(everything).not.toContain(salt);
    expect(lastDeployEntry()).toMatchObject({ outcome: 'ok', data: { project: PROJECT, livrableSha256: digest } });
  });

  it('stops at the first failure and logs what was done before it', async () => {
    pretend.real = true;
    const fake = fakeGateway({ failDeploy: true });
    const ctx = testContext(clients, { interactive: true, answers: [PHRASE], env: REAL_ENV });
    await expect(runDeploy(ctx, { clientId: EXAMPLE_ID, real: true, command: COMMAND }, { createGateway: () => fake.gateway })).rejects.toMatchObject({ exitCode: EXIT.refused, message: expect.stringMatching(/arrêtée à l'étape « deploiement »/) });
    expect(fake.calls.some((call) => call.what.includes('/domains'))).toBe(false);
    expect(lastDeployEntry()).toMatchObject({ outcome: 'echec', data: { done: ['projet', 'variables', 'secret-TURNSTILE_SECRET_KEY', 'secret-IP_SALT', 'secret-BREVO_API_KEY'] } });
  });
});
