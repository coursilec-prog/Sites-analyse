/**
 * Attack scenarios found in review, one block per finding. Each test failed on the code
 * before its fix. All data is fictitious (`.example` domains).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildResendBody } from '../src/adapters/resend';
import { buildHeadersFile, defang, handleLead, validateLead } from '../src/index';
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

const VICTIM = 'victime@ailleurs.example';

beforeEach(() => {
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation(() => undefined);
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('confirmation au prospect : aucun lien venu du visiteur', () => {
  it('retire les domaines nus, les adresses et les points pleine chasse avant d’écrire à l’adresse saisie', async () => {
    const base = makeLead();
    const lead = makeLead({
      identity: { firstName: 'Camille impots-gouv.example', lastName: 'Personnefictive' },
      contact: { email: VICTIM },
      project: {
        ...base.project,
        summary: [
          { label: 'Remboursement', value: 'Connectez-vous sur secure-login.example/fr' },
          { label: 'Contact', value: 'Écrivez à support@phishing.example' },
          { label: 'Lien court', value: 'bit.ly/abc' },
          { label: 'Autre schéma', value: 'ftp://phishing.example' },
          { label: 'Point idéographique', value: 'phishing。example' },
          { label: 'Point pleine chasse', value: 'phishing．example' },
          { label: 'Espace invisible', value: 'phishing\u200b.example' },
          { label: 'Dimensions', value: '4 m × 3,5 m' },
        ],
      },
      estimate: {
        ...base.estimate!,
        notices: ['Voir aides-renov.example pour vos aides.', 'Une déclaration préalable de travaux peut être nécessaire.'],
      },
    });
    const net = createFetchMock();
    const response = await handleLead(
      makeRequest(makeSubmission({ lead })),
      makeEnv({ CONFIRMATION_TO_PROSPECT: 'true' }),
      makeContext(net.fetch),
    );
    expect(response.status).toBe(200);
    const confirmation = net
      .to('brevo')
      .map(brevoBody)
      .find((body) => body.to[0]?.email === VICTIM);
    expect(confirmation).toBeDefined();
    for (const content of [confirmation!.textContent, confirmation!.htmlContent]) {
      for (const link of ['impots-gouv', 'secure-login', 'phishing', 'bit.ly', 'aides-renov']) {
        expect(content).not.toContain(link);
      }
      expect(content).toContain('Bonjour Camille [lien retiré],');
      expect(content).toContain('4 m × 3,5 m');
      expect(content).toContain('Une déclaration préalable de travaux peut être nécessaire.');
    }
  });

  it('laisse intact le texte ordinaire', () => {
    for (const text of ['4,5 m × 3 m', 'Prix 12 500 € TTC.', 'M. Dupont, S.A.R.L. Fictive', 'TVA à 10 % (art. 279-0 bis).', 'etc.']) {
      expect(defang(text)).toBe(text);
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
