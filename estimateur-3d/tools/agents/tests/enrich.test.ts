import { describe, expect, it } from 'vitest';
import { defaultAdapters, webFixtureRoute } from '../src/adapters-default';
import { FixtureBouncer, parseBouncer } from '../src/enrich/bouncer';
import { bestContact } from '../src/enrich/contacts';
import { FixtureDropcontact, dropcontactRequests } from '../src/enrich/dropcontact';
import { extractEmails } from '../src/enrich/extract-email';
import { suppress } from '../src/guards/suppression';
import { JOBS, findJob } from '../src/jobs/index';
import { runJob } from '../src/runner';
import { SiteFetcher, contactPageLinks } from '../src/web/fetcher';
import { FixtureTransport, htmlResponse } from '../src/web/http';
import type { FixtureRoute } from '../src/web/http';
import { decodeCloudflareEmail, parsePage } from '../src/web/html';
import { isPrivateAddress } from '../src/web/ip';
import { virtualTime } from '../src/web/rate-limit';
import { parseRobots, robotsFromResponse } from '../src/web/robots';
import type { TestEnv } from './helpers';
import { makeEnv } from './helpers';

const AGENT = 'E3D-Prospection';

function fetcher(routes: FixtureRoute[] = [webFixtureRoute], resolveHost?: (host: string) => Promise<string[]>) {
  const time = virtualTime(1_000_000);
  const transport = new FixtureTransport(routes);
  const web = new SiteFetcher(transport, { agentToken: AGENT, minDelayMs: 2000, maxPages: 4, sleep: time.sleep, now: time.now, resolveHost });
  return { web, transport, time };
}

async function run(env: TestEnv, job: string, options: Record<string, unknown> = {}, adapters = {}) {
  const definition = findJob(job);
  if (!definition) throw new Error(job);
  return runJob({ definition, mode: 'simulation', store: env.store, config: env.config, clock: env.clock, db: env.db, options, adapters, env: {}, log: () => {} });
}

function contactsOf(env: TestEnv, name: string) {
  return env.db.all<{ email: string; kind: string; origin: string; evidence: string; origin_url: string | null; verification: string }>(
    `SELECT ct.email, ct.kind, ct.origin, ct.evidence, ct.origin_url, ct.verification FROM contacts ct
     JOIN companies c ON c.id = ct.company_id WHERE c.name = ? ORDER BY ct.id`,
    [name],
  );
}

describe('robots.txt', () => {
  const text = [
    'User-agent: *',
    'Disallow: /',
    '',
    'User-agent: E3D-Prospection',
    'User-agent: autre-robot',
    'Disallow: /prive/',
    'Allow: /prive/contact$',
    'Disallow: /*.pdf$',
    'Crawl-delay: 5',
  ].join('\n');

  it('uses the group of our product token, the longest rule and the crawl delay', () => {
    const policy = parseRobots(text, AGENT);
    expect(policy.isAllowed('/')).toBe(true);
    expect(policy.isAllowed('/prive/devis')).toBe(false);
    expect(policy.isAllowed('/prive/contact')).toBe(true);
    expect(policy.isAllowed('/prive/contact/plus')).toBe(false);
    expect(policy.isAllowed('/tarifs.pdf')).toBe(false);
    expect(policy.crawlDelayMs).toBe(5000);
  });

  it('falls back on the * group, and always allows /robots.txt', () => {
    const policy = parseRobots(text, 'AutreRobot-X');
    expect(policy.isAllowed('/contact/')).toBe(false);
    expect(policy.isAllowed('/robots.txt')).toBe(true);
  });

  it('allows everything on 4xx and nothing on 5xx', () => {
    expect(robotsFromResponse(404, '', AGENT).isAllowed('/contact/')).toBe(true);
    expect(robotsFromResponse(503, '', AGENT).isAllowed('/contact/')).toBe(false);
  });
});

describe('HTML reading', () => {
  it('keeps hidden text, comments and scripts out of the visible text, and ignores <base>', () => {
    const page = parsePage(
      `<html><head><base href="https://ailleurs.example/"><script>var a = "x@y.example";</script></head><body>
       <p>Visible</p><div style="display:none">Caché un</div><p hidden>Caché deux</p><span aria-hidden="true">Caché trois</span>
       <p style="position:absolute;left:-9999px">Caché quatre</p><!-- Commentaire --><a href="contact.html">Contact</a></body></html>`,
      'https://site.example/accueil/',
    );
    expect(page.visibleText).toContain('Visible');
    expect(page.visibleText).not.toMatch(/Caché|Commentaire|x@y/);
    expect(page.hiddenText).toContain('Caché un');
    expect(page.comments).toEqual([' Commentaire ']);
    expect(page.links[0]?.href).toBe('https://site.example/accueil/contact.html');
  });

  it('decodes Cloudflare-protected addresses', () => {
    const key = 0x42;
    const hex = key.toString(16) + [...'devis@site.example'].map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, '0')).join('');
    expect(decodeCloudflareEmail(hex)).toBe('devis@site.example');
    expect(decodeCloudflareEmail('zz')).toBeNull();
  });
});

describe('address extraction', () => {
  const page = (body: string) => parsePage(`<html><body>${body}</body></html>`, 'https://site.example/contact/');

  it('reads mailto links, plain text and the usual masked forms', () => {
    const found = extractEmails(
      page(`<a href="mailto:Contact@Site.example?subject=Devis">écrire</a> <p>devis@site.example.</p>
            <p>info [at] site [dot] example</p><p>accueil arobase site point example</p><p>atelier (at) site (dot) example</p>`),
    );
    expect(found.map((f) => [f.email, f.evidence])).toEqual([
      ['contact@site.example', 'mailto'],
      ['devis@site.example', 'text'],
      ['info@site.example', 'obfuscated'],
      ['accueil@site.example', 'obfuscated'],
      ['atelier@site.example', 'obfuscated'],
    ]);
  });

  it('ignores image names and hidden links', () => {
    const found = extractEmails(page(`<p>logo@2x.png banniere@3x.webp</p><a hidden href="mailto:cache@site.example">x</a>`));
    expect(found).toEqual([]);
  });
});

describe('private addresses', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', 'pas-une-ip'])(
    '%s is not public',
    (ip) => expect(isPrivateAddress(ip)).toBe(true),
  );
  it.each(['93.184.216.34', '2a00:1450:4007:80b::200e'])('%s is public', (ip) => expect(isPrivateAddress(ip)).toBe(false));
});

describe('site fetcher', () => {
  it('reads robots.txt first, then the home page and its contact pages, 2 s apart at least', async () => {
    const { web, transport, time } = fetcher();
    const { pages, report } = await web.crawl('https://www.alu-fictif.example/', contactPageLinks);
    expect(transport.log.map((r) => new URL(r.url).pathname)).toEqual(['/robots.txt', '/', '/contact/', '/mentions-legales/']);
    expect(pages).toHaveLength(3);
    expect(report.errors).toEqual([]);
    expect(time.slept.every((ms) => ms >= 2000)).toBe(true);
    expect(time.slept).toHaveLength(3);
  });

  it('honours a longer Crawl-delay and the pages robots.txt refuses to our robot', async () => {
    const { web, transport, time } = fetcher();
    const { report } = await web.crawl('https://stores-fictifs.example/', (home) => home.links.map((l) => l.href));
    expect(report.robotsDisallowed).toBe(1);
    expect(transport.log.map((r) => new URL(r.url).pathname)).not.toContain('/devis-prive/');
    expect(time.slept.every((ms) => ms >= 5000)).toBe(true);
  });

  it('does not follow links or redirects to another site, nor javascript: and data: links', async () => {
    const { web, transport } = fetcher();
    const { pages, report } = await web.crawl('https://pompes-fictives.example/', contactPageLinks);
    const hosts = new Set(transport.log.map((r) => new URL(r.url).host));
    expect([...hosts]).toEqual(['pompes-fictives.example']);
    expect(pages.map((p) => new URL(p.url).pathname)).toEqual(['/', '/contact.html']);
    expect(report.offsite).toBeGreaterThanOrEqual(4);
  });

  it('refuses a host that resolves to a private address, and a forbidden source', async () => {
    const { web, transport } = fetcher([webFixtureRoute], async () => ['10.0.0.7']);
    const result = await web.crawl('https://www.alu-fictif.example/', contactPageLinks);
    expect(result.pages).toEqual([]);
    expect(transport.log).toEqual([]);
    const other = fetcher();
    expect((await other.web.crawl('https://www.pagesjaunes.fr/pros/1', contactPageLinks)).report.errors).toEqual(['site sur une source interdite']);
    expect(other.transport.log).toEqual([]);
  });

  it('reads nothing when robots.txt cannot be fetched, and stops after too many redirects', async () => {
    const down = fetcher([() => null]);
    expect((await down.web.crawl('https://inconnu.example/', contactPageLinks)).pages).toEqual([]);
    const loop: FixtureRoute = (url) =>
      url.pathname === '/robots.txt' ? htmlResponse(url.href, '', 404) : { status: 302, headers: { location: `${url.pathname}x` }, body: '', url: url.href };
    const looping = fetcher([loop]);
    const result = await looping.web.crawl('https://boucle.example/a', contactPageLinks);
    expect(result.report.errors).toEqual(['trop de redirections']);
  });
});

describe('external adapters (never called)', () => {
  it('maps Bouncer answers', () => {
    expect(parseBouncer({ email: 'a@b.example', status: 'deliverable', domain: { acceptAll: 'no' } }).verification).toBe('valid');
    expect(parseBouncer({ email: 'a@b.example', status: 'deliverable', domain: { acceptAll: 'yes' } }).verification).toBe('catch-all');
    expect(parseBouncer({ email: 'a@b.example', status: 'undeliverable' }).verification).toBe('invalid');
    expect(parseBouncer({ email: 'a@b.example', status: 'risky' }).verification).toBe('unknown');
    expect(() => parseBouncer({ status: 'ok' })).toThrow(/inattendue/);
  });

  it('prepares Dropcontact requests without a key, and is not connected in live mode', async () => {
    const [post, get] = dropcontactRequests({ siren: '000000026', company: 'CHALEUR DOUCE FICTIVE', website: 'https://chaleur-douce.example/' }, 'r1');
    expect(post.headers?.['x-access-token']).toBe('{clé}');
    expect(JSON.parse(post.body ?? '{}').data[0]).toEqual({ company: 'CHALEUR DOUCE FICTIVE', website: 'https://chaleur-douce.example/', num_siren: '000000026' });
    expect(get.url).toBe('https://api.dropcontact.io/batch/r1');
    const env = makeEnv();
    const live = defaultAdapters('live', env.config, env.clock);
    await expect(live.dropcontact().findNominative({ siren: '000000026', company: 'x', website: null })).rejects.toThrow(/non branché/);
    await expect(live.bouncer().verify('contact@site.example')).rejects.toThrow(/non branché/);
  });
});

describe('job registry', () => {
  it('gives no key and no sending adapter to the jobs that read web pages', () => {
    const readers = JOBS.filter((job) => job.readsUntrustedWeb);
    expect(readers.map((job) => job.name)).toContain('enrich');
    for (const job of readers) {
      expect(job.secrets).toEqual([]);
      expect(job.adapters.every((name) => ['web', 'pagespeed'].includes(name))).toBe(true);
    }
  });

  it('refuses to start a web-reading job when a sending key is in the environment', async () => {
    const env = makeEnv();
    const definition = findJob('enrich');
    if (!definition) throw new Error('enrich');
    const result = await runJob({ definition, mode: 'simulation', store: env.store, config: env.config, clock: env.clock, db: env.db, env: { SMARTLEAD_API_KEY: 'x' }, log: () => {} });
    expect(result.record.status).toBe('error');
  });
});

describe('enrich, verify and enrich-dropcontact jobs (simulation)', () => {
  async function sourced(): Promise<TestEnv> {
    const env = makeEnv();
    expect((await run(env, 'source', { trade: 'pergola', departement: '69' })).record.status).toBe('ok');
    expect((await run(env, 'source', { trade: 'pac', departement: '69' })).record.status).toBe('ok');
    return env;
  }

  it('keeps the generic address each site publishes, with its page, and nothing from traps', async () => {
    const env = await sourced();
    const result = await run(env, 'enrich');
    expect(result.record.status).toBe('ok');
    expect(contactsOf(env, 'ALU FICTIF LYONNAIS')).toEqual([
      { email: 'contact@alu-fictif.example', kind: 'generic', origin: 'site', evidence: 'mailto', origin_url: 'https://www.alu-fictif.example/contact/', verification: 'unverified' },
    ]);
    expect(contactsOf(env, "PERGOLAS DE L'EXEMPLE").map((c) => [c.email, c.evidence])).toEqual([['info@pergolas-exemple.example', 'obfuscated']]);
    expect(contactsOf(env, 'STORES ET PERGOLAS FICTIFS').map((c) => [c.email, c.evidence])).toEqual([
      ['contact@stores-fictifs.example', 'json-ld'],
      ['devis@stores-fictifs.example', 'cloudflare'],
    ]);
    expect(contactsOf(env, 'POMPES FICTIVES SUD').map((c) => [c.email, c.origin])).toEqual([
      ['jean.fictif@pompes-fictives.example', 'ademe-rge'],
      ['contact@pompes-fictives.example', 'site'],
    ]);
    expect(contactsOf(env, 'CHALEUR DOUCE FICTIVE')).toEqual([]);
    const all = env.db.all<{ email: string }>('SELECT email FROM contacts').map((r) => r.email);
    for (const planted of ['admin@', 'patron@', 'secret@', 'cache@', 'interne@', 'pirate@', 'direction@', 'user@example.com', 'agence-web-fictive', 'noreply@', 'paul.fictif@']) {
      expect(all.some((email) => email.includes(planted))).toBe(false);
    }
    expect(result.record.volumes).toMatchObject({ address_refused_third_party_domain: expect.any(Number), address_refused_role: expect.any(Number) });
    const second = await run(env, 'enrich');
    expect(second.record.volumes.sites_read).toBeUndefined();
  });

  it('verifies one address per company, generic first, and moves on after an invalid one', async () => {
    const env = await sourced();
    await run(env, 'enrich');
    const before = env.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM contacts')?.n ?? 0;
    const result = await run(env, 'verify');
    expect(result.record.status).toBe('ok');
    expect(contactsOf(env, 'STORES ET PERGOLAS FICTIFS').map((c) => [c.email, c.verification])).toEqual([
      ['contact@stores-fictifs.example', 'invalid'],
      ['devis@stores-fictifs.example', 'catch-all'],
    ]);
    // The generic site address is enough: the nominative ADEME one is not paid for.
    expect(contactsOf(env, 'POMPES FICTIVES SUD').map((c) => c.verification)).toEqual(['unverified', 'valid']);
    expect(contactsOf(env, 'THERMIQUE EXEMPLE').map((c) => c.verification)).toEqual(['unknown']);
    expect(env.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM contacts')?.n).toBe(before);
    const checked = Object.entries(result.record.volumes).filter(([key]) => key.startsWith('verification_')).reduce((sum, [, n]) => sum + n, 0);
    expect(result.record.costUsd).toBeCloseTo(checked * env.config.agents.unitCostsUsd.bouncer, 6);
    const stores = env.db.get<{ id: number }>("SELECT id FROM companies WHERE name = 'STORES ET PERGOLAS FICTIFS'")?.id as number;
    expect(bestContact(env.db, stores, false)).toBeUndefined();
    expect(bestContact(env.db, stores, true)?.email).toBe('devis@stores-fictifs.example');
    expect((await run(env, 'verify')).record.volumes).toEqual({});
  });

  it('skips a suppressed address and stops at the spending cap', async () => {
    const env = await sourced();
    await run(env, 'enrich');
    suppress(env.db, env.store, env.clock, 'email', 'contact@alu-fictif.example', 'opt-out');
    env.config.agents.budget.monthlyCapUsd = 0.01;
    const result = await run(env, 'verify');
    expect(result.record.status).toBe('budget-stopped');
    expect(result.record.volumes.suppressed).toBe(1);
    expect(contactsOf(env, 'ALU FICTIF LYONNAIS').map((c) => c.verification)).toEqual(['unverified']);
  });

  it('refuses Dropcontact while it is disabled, then queries only eligible companies', async () => {
    const env = await sourced();
    await run(env, 'enrich');
    expect((await run(env, 'enrich-dropcontact')).record.status).toBe('refused');
    env.config.agents.enrichment.dropcontactEnabled = true;
    const dropcontact = new FixtureDropcontact({
      '000000026': { success: true, data: [{ email: [{ email: 'dominique.fictif@chaleur-douce.example', qualification: 'nominative@pro' }] }] },
    });
    const result = await run(env, 'enrich-dropcontact', {}, { dropcontact });
    expect(result.record.status).toBe('ok');
    expect(dropcontact.calls.map((c) => c.siren)).toEqual(['000000026']);
    expect(contactsOf(env, 'CHALEUR DOUCE FICTIVE').map((c) => [c.email, c.kind, c.origin])).toEqual([
      ['dominique.fictif@chaleur-douce.example', 'nominative', 'dropcontact'],
    ]);
    expect(result.record.costUsd).toBeCloseTo(env.config.agents.unitCostsUsd.dropcontact, 6);
  });

  it('refuses a Dropcontact address on another domain', async () => {
    const env = await sourced();
    await run(env, 'enrich');
    env.config.agents.enrichment.dropcontactEnabled = true;
    const dropcontact = new FixtureDropcontact({
      '000000026': { success: true, data: [{ email: [{ email: 'quelquun@ailleurs-fictif.example', qualification: 'nominative@pro' }] }] },
    });
    const result = await run(env, 'enrich-dropcontact', {}, { dropcontact });
    expect(result.record.volumes.address_refused).toBe(1);
    expect(contactsOf(env, 'CHALEUR DOUCE FICTIVE')).toEqual([]);
  });

  it('is refused in live mode when Bouncer is not connected', async () => {
    const env = await sourced();
    await run(env, 'enrich');
    const definition = findJob('verify');
    if (!definition) throw new Error('verify');
    const result = await runJob({ definition, mode: 'live', store: env.store, config: env.config, clock: env.clock, db: env.db, env: {}, log: () => {} });
    expect(result.record.status).toBe('refused');
    expect(result.record.costUsd).toBe(0);
  });

  it('uses the default fixture Bouncer in simulation', async () => {
    const bouncer = new FixtureBouncer({});
    expect((await bouncer.verify('contact@site.example')).verification).toBe('valid');
  });
});
