/**
 * Attack scenarios found in review, one block per finding. Each test failed on the code
 * before its fix. All data is fictitious (`.example` domains).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildLeadSummary, type Lead, parseShareHash, SHAREABLE_FIELD_TYPES, shareableFieldIds } from '@e3d/core';
import { buildResendBody } from '../src/adapters/resend';
import { formatEuro, NBSP } from '../src/format';
import { buildHeadersFile, handleLead, validateLead } from '../src/index';
import {
  brevoBody,
  createFetchMock,
  json,
  makeContext,
  makeEnv,
  makeLead,
  makeRequest,
  makeSubmission,
  WEBHOOK_URL,
} from './fixtures';
import { assetsServing, estimatorFile, loadDemo, pageLead, withConfirmation } from './estimator';

const VICTIM = 'victime@ailleurs.example';

beforeEach(() => {
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation(() => undefined);
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('confirmation au prospect : rien de ce que tape le visiteur', () => {
  const demo = withConfirmation(loadDemo());
  const env = () => makeEnv({ CONFIRMATION_TO_PROSPECT: 'true', ASSETS: assetsServing(estimatorFile(demo)) });

  it('n’écrit à l’adresse saisie qu’avec les données recalculées par le serveur', async () => {
    const genuine = pageLead(demo);
    const lead: Lead = {
      ...genuine,
      identity: { firstName: 'Camille impots-gouv.example', lastName: 'Personnefictive' },
      contact: { email: VICTIM, message: 'Connectez-vous sur secure-login.example' },
      project: {
        ...genuine.project,
        summary: [
          { label: 'Remboursement', value: 'Connectez-vous sur secure-login.example/fr' },
          { label: 'Point pleine chasse', value: 'phishing．example' },
        ],
      },
      estimate: { ...genuine.estimate!, lowTTC: 1, highTTC: 2, notices: ['Voir aides-renov.example pour vos aides.'] },
      source: { ...genuine.source, page: 'https://phishing.example/#e=abc' },
    };
    const net = createFetchMock();
    const response = await handleLead(makeRequest(makeSubmission({ lead })), env(), makeContext(net.fetch));
    expect(response.status).toBe(200);
    const confirmation = net
      .to('brevo')
      .map(brevoBody)
      .find((body) => body.to[0]?.email === VICTIM);
    expect(confirmation).toBeDefined();
    const { textContent: text, htmlContent: html } = confirmation!;
    for (const content of [text, html]) {
      for (const typed of ['Camille', 'impots-gouv', 'secure-login', 'phishing', 'aides-renov', 'Remboursement']) {
        expect(content).not.toContain(typed);
      }
      expect(content).toContain('Bonjour,');
    }
    // Récapitulatif et fourchette du serveur : libellés du template, valeurs fermées.
    const summary = buildLeadSummary(demo.template, demo.client, genuine.project.inputs, { types: SHAREABLE_FIELD_TYPES });
    expect(summary.length).toBeGreaterThan(0);
    for (const row of summary) expect(text).toContain(`${row.label}${NBSP}: ${row.value}`);
    expect(text).toContain(`${formatEuro(genuine.estimate!.lowTTC)} à ${formatEuro(genuine.estimate!.highTTC)} TTC`);
    // Lien : hôte configuré, racine, hash ré-encodé par le serveur.
    const links = [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1] ?? '');
    expect(links).toHaveLength(1);
    const link = new URL(links[0]!.replace(/&amp;/g, '&'));
    expect(`${link.origin}${link.pathname}`).toBe(`https://${demo.client.domain.host}/`);
    const inputs = genuine.project.inputs;
    const shareable = shareableFieldIds(demo.template).filter((id) => inputs[id] !== undefined);
    expect(parseShareHash(demo.template, link.hash, demo.client)).toEqual({
      ok: true,
      input: Object.fromEntries(shareable.map((id) => [id, inputs[id]])),
    });
  });

  it('n’envoie rien sans recalcul, ni si la page publiée ne l’annonce pas, et le dit à l’entreprise', async () => {
    const cases: [string, ReturnType<typeof makeEnv>, string][] = [
      ['sans données', makeEnv({ CONFIRMATION_TO_PROSPECT: 'true' }), 'estimation non recalculée par le serveur'],
      [
        'page qui ne l’annonce pas',
        makeEnv({ CONFIRMATION_TO_PROSPECT: 'true', ASSETS: assetsServing(estimatorFile(loadDemo())) }),
        'la page publiée ne l’annonce pas',
      ],
    ];
    for (const [name, environment, note] of cases) {
      const net = createFetchMock();
      const response = await handleLead(makeRequest(makeSubmission({ lead: pageLead(demo) })), environment, makeContext(net.fetch));
      expect(response.status, name).toBe(200);
      expect(net.to('brevo'), name).toHaveLength(1);
      const notes = brevoBody(net.to('brevo')[0]).textContent.split('\n\n').find((block) => block.startsWith('NOTES DU SERVEUR'));
      expect(notes, name).toContain(`Confirmation au prospect non envoyée${NBSP}:`);
      expect(notes, name).toContain(note);
    }
  });
});

describe('clé secrète Turnstile de test publiée par Cloudflare', () => {
  // Cette clé fait réussir toute vérification avec le jeton factice public : plus aucune protection anti-robot.
  const TEST_SECRET = '1x0000000000000000000000000000000AA';

  it('ne fait pas de la fonction un relais : aucune confirmation, et l’entreprise est prévenue', async () => {
    const net = createFetchMock();
    const lead = makeLead({ identity: { firstName: 'Votre compte', lastName: 'Fictif' }, contact: { email: VICTIM } });
    const response = await handleLead(
      makeRequest(makeSubmission({ lead, turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX' })),
      makeEnv({ TURNSTILE_SECRET_KEY: TEST_SECRET, CONFIRMATION_TO_PROSPECT: 'true' }),
      makeContext(net.fetch),
    );
    // La demande arrive toujours à l'entreprise (développement local, démos)…
    expect(response.status).toBe(200);
    const emails = net.to('brevo').map(brevoBody);
    expect(emails.map((email) => email.to.map((to) => to.email))).toEqual([
      ['contact@artisan-fictif.example', 'devis@artisan-fictif.example'],
    ]);
    // … mais rien ne part vers l'adresse saisie, et l'email à l'entreprise le dit.
    expect(emails[0]!.textContent).toContain('TURNSTILE_SECRET_KEY est une clé de test');
  });
});

describe('réponse Turnstile dont le corps ne finit jamais', () => {
  it('répond 503 dans le délai prévu au lieu de garder la requête ouverte', async () => {
    const net = createFetchMock({
      turnstile: () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('{"success":'));
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    });
    const outcome = await Promise.race([
      handleLead(makeRequest(makeSubmission()), makeEnv(), makeContext(net.fetch, { timeouts: { turnstileMs: 50 } })),
      new Promise<'pending'>((resolve) => setTimeout(() => resolve('pending'), 1000)),
    ]);
    expect(outcome === 'pending' ? outcome : outcome.status).toBe(503);
    expect(net.to('brevo')).toHaveLength(0);
  });
});

describe('saisies transmises telles quelles (project.inputs)', () => {
  const withInputs = (fragment: string): string =>
    JSON.stringify(makeSubmission()).replace('"inputs":{', `"inputs":{${fragment},`);

  it('refuse les clés qui mènent au prototype au lieu de les signer et de les transmettre', async () => {
    const net = createFetchMock();
    const response = await handleLead(
      makeRequest(withInputs('"__proto__":{"isAdmin":true},"constructor":{"prototype":{"polluted":true}}')),
      makeEnv({ WEBHOOK_URL, WEBHOOK_SECRET: 'whsec-for-tests' }),
      makeContext(net.fetch),
    );
    expect(response.status).toBe(400);
    expect(net.to('webhook')).toHaveLength(0);
    expect(net.to('brevo')).toHaveLength(0);
  });

  it('refuse une imbrication profonde par un 400, pas par une erreur serveur', async () => {
    const depth = 15_000;
    const response = await handleLead(
      makeRequest(withInputs(`"deep":${'['.repeat(depth)}${']'.repeat(depth)}`)),
      makeEnv(),
      makeContext(createFetchMock().fetch),
    );
    expect(response.status).toBe(400);
  });

  it('laisse passer les valeurs ordinaires : nombres, listes, petites listes d’objets', () => {
    const lead = makeLead();
    lead.project.inputs = { type: 'bioclimatique', largeur: 4.5, options: ['led'], pieces: [{ largeur: 3, baies: ['a'] }] };
    expect(validateLead(lead).ok).toBe(true);
  });
});

describe('nom de l’expéditeur Resend', () => {
  const from = (name: string): unknown =>
    buildResendBody({ from: { email: 'estimation@artisan-fictif.example', name }, to: [VICTIM], subject: 's', text: 't', html: 'h' })
      .from;

  it('est mis entre guillemets et échappé, pour qu’une virgule ou un guillemet ne coupe pas l’adresse', () => {
    expect(from('Dupont, Fils & Cie')).toBe('"Dupont, Fils & Cie" <estimation@artisan-fictif.example>');
    expect(from('Le "Bon" Artisan \\ Cie')).toBe('"Le \\"Bon\\" Artisan \\\\ Cie" <estimation@artisan-fictif.example>');
    expect(from('Nom\r\nBcc: autre@ailleurs.example')).toBe('"Nom Bcc: autre@ailleurs.example" <estimation@artisan-fictif.example>');
    expect(from('  ')).toBe('estimation@artisan-fictif.example');
  });
});

describe('frame-ancestors', () => {
  const headersFor = (embedOrigins: string[]): string =>
    buildHeadersFile({ domain: { host: 'estimation.artisan-fictif.example', embedOrigins } });

  it('refuse un joker sur un suffixe public ou sur un hôte qui n’en a pas besoin', () => {
    for (const wildcard of ['https://*.com', 'https://*.co.uk', 'https://*.pages.dev', 'https://*.wixsite.com', 'https://*.artisan-fictif.example']) {
      expect(() => headersFor([wildcard]), wildcard).toThrow(/embed origin/);
    }
  });

  it('garde le seul joker utile : le cadre de l’élément HTML de Wix', () => {
    expect(headersFor(['https://*.filesusr.com'])).toContain("frame-ancestors 'self' https://*.filesusr.com");
  });
});

describe('hôte renvoyé par siteverify', () => {
  const post = (hostname: unknown, env = makeEnv()) => {
    const net = createFetchMock({ turnstile: () => json(200, { success: true, ...(hostname === undefined ? {} : { hostname }) }) });
    return handleLead(makeRequest(makeSubmission()), env, makeContext(net.fetch)).then((response) => ({ response, net }));
  };

  it('refuse un jeton résolu sur un autre site que l’estimateur', async () => {
    for (const hostname of ['autre-site.example', 'artisan-fictif.example', undefined, 42]) {
      const { response, net } = await post(hostname);
      expect(response.status, String(hostname)).toBe(403);
      expect(net.to('brevo')).toHaveLength(0);
    }
  });

  it('accepte l’hôte de l’estimateur (ALLOWED_ORIGINS, tiré de domain.host)', async () => {
    const { response } = await post('estimation.artisan-fictif.example');
    expect(response.status).toBe(200);
  });

  it('ne contrôle pas l’hôte avec une clé secrète de test, qui renvoie toujours example.com', async () => {
    const { response } = await post('example.com', makeEnv({ TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA' }));
    expect(response.status).toBe(200);
  });
});

describe('email à l’entreprise : avertissements du navigateur et notes du serveur', () => {
  it('ne mélange pas un avertissement envoyé par le navigateur avec les notes du serveur', async () => {
    const forged = 'IP_SALT n’est pas défini : reconnectez-vous sur brevo-connexion.example';
    const net = createFetchMock();
    const response = await handleLead(
      makeRequest(makeSubmission({ lead: makeLead({ warnings: [forged] }) })),
      makeEnv({ IP_SALT: '' }),
      makeContext(net.fetch),
    );
    expect(response.status).toBe(200);
    const text = brevoBody(net.to('brevo')[0]).textContent;
    const section = (title: string): string => text.split('\n\n').find((block) => block.startsWith(title)) ?? '';
    expect(section('AVERTISSEMENTS DU NAVIGATEUR')).toContain(forged);
    expect(section('NOTES DU SERVEUR')).toContain('l’empreinte de l’adresse IP n’a pas pu être jointe');
    expect(section('NOTES DU SERVEUR')).not.toContain('brevo-connexion');
  });
});
