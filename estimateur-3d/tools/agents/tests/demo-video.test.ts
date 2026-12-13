import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { matchesRule, parseHeadersFile, serveSite } from '../src/demo/serve';
import { VIDEO_PORT, VIDEO_SECONDS } from '../src/demo/video';
import { addDays } from '../src/clock';
import type { TestEnv } from './helpers';
import { makeEnv, readyForCopy, runIn } from './helpers';

const FFPROBE = '/usr/bin/ffprobe';
const PORT = VIDEO_PORT + Number(process.env.E3D_PORT_OFFSET ?? '0');

interface Demo {
  slug: string;
  token: string;
  siren: string | null;
  siret: string | null;
  domain: string | null;
}

describe('serving a built demonstration', () => {
  it('matches the rules of _headers like Pages', () => {
    expect(matchesRule('/*', '/d/abc/')).toBe(true);
    expect(matchesRule('/d/:token/assets/*', '/d/abcdefghijkmnopqrstuvwxy/assets/index-x1.js')).toBe(true);
    expect(matchesRule('/d/:token/assets/*', '/d/abc/def/assets/x.js')).toBe(false);
    expect(matchesRule('/d/:token/assets/*', '/d/abc/index.html')).toBe(false);
    expect(matchesRule('/embed.js', '/embedXjs')).toBe(false);
    expect(parseHeadersFile('/*\n  X-Robots-Tag: noindex, nofollow\n  Content-Security-Policy: a; b\n')).toEqual([
      { pattern: '/*', headers: [['X-Robots-Tag', 'noindex, nofollow'], ['Content-Security-Policy', 'a; b']] },
    ]);
  });
});

describe('demo-build and video', () => {
  let env: TestEnv;
  let demo: Demo;

  beforeAll(async () => {
    env = makeEnv();
    await readyForCopy(env);
    const row = env.db.get<Demo>(
      `SELECT d.slug, d.token, c.siren, c.siret, c.domain FROM demos d JOIN companies c ON c.id = d.company_id
       WHERE c.trade = 'pergola' ORDER BY d.created_at, d.slug LIMIT 1`,
    );
    if (!row) throw new Error('no pergola demonstration in the fixtures');
    demo = row;
  });

  afterAll(() => {
    env?.db.close();
    // A few megabytes of video: not left in the temporary folder (E3D_KEEP_TEST_VIDEO=1 to look at it).
    if (env && !process.env.E3D_KEEP_TEST_VIDEO) rmSync(env.dir, { recursive: true, force: true });
  });

  it('builds the page of a demonstration from its manifest, and nothing else', async () => {
    const result = await runIn(env, 'demo-build', { trade: 'pergola', limit: 1 });
    expect(result.record.status).toBe('ok');
    expect(result.record.volumes).toEqual({ demo_sites_built: 1 });
    expect(result.summary).toContain('rien n’est mis en ligne');
    const site = env.store.path(`demos/${demo.slug}/site`);
    expect(readdirSync(site).sort()).toEqual(['404.html', '_headers', 'd', 'robots.txt']);
    expect(readdirSync(`${site}/d`)).toEqual([demo.token]);
    expect(readdirSync(`${site}/d/${demo.token}`).sort()).toEqual(['assets', 'index.html']);
    const html = readFileSync(`${site}/d/${demo.token}/index.html`, 'utf8');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(html).toContain(`/d/${demo.token}/assets/`);
    expect(readFileSync(`${site}/_headers`, 'utf8')).toContain('X-Robots-Tag: noindex, nofollow');
    expect(readFileSync(`${site}/robots.txt`, 'utf8')).not.toMatch(/Disallow:\s*\//);
    // The company's name is in the page, its identifiers and its website are not.
    const manifest = JSON.parse(env.store.read(`demos/${demo.slug}/demo.json`) ?? '{}') as { company: { name: string } };
    const scripts = readdirSync(`${site}/d/${demo.token}/assets`).filter((file) => file.endsWith('.js'));
    const output = [html, ...scripts.map((file) => readFileSync(`${site}/d/${demo.token}/assets/${file}`, 'utf8'))].join('\n');
    expect(output).toContain(manifest.company.name);
    const identifiers = [demo.siren, demo.siret, demo.domain].filter((value): value is string => Boolean(value));
    expect(identifiers.length).toBeGreaterThan(0);
    for (const value of identifiers) expect(output).not.toContain(value);

    const again = await runIn(env, 'demo-build', { trade: 'pergola', limit: 1 });
    expect(again.record.volumes).toEqual({ demo_sites_kept: 1 });
  }, 240_000);

  it('serves the built page the way Pages would, on 127.0.0.1 only', async () => {
    const server = await serveSite(env.store.path(`demos/${demo.slug}/site`), PORT);
    try {
      const page = await fetch(`${server.origin}/d/${demo.token}/`);
      expect(page.status).toBe(200);
      expect(page.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      expect(page.headers.get('content-security-policy')).toContain("frame-src 'none'");
      const folder = await fetch(`${server.origin}/d/${demo.token}`, { redirect: 'manual' });
      expect(folder.status).toBe(308);
      expect(folder.headers.get('location')).toBe(`/d/${demo.token}/`);
      for (const path of ['/_headers', '/d/autrejetonautrejetonautre/', '/../demo.json', '/api/lead']) {
        const missing = await fetch(`${server.origin}${path}`);
        expect(missing.status, path).toBe(404);
        expect(missing.headers.get('x-robots-tag'), path).toBe('noindex, nofollow');
      }
      expect((await fetch(`${server.origin}/d/${demo.token}/`, { method: 'POST', body: 'x' })).status).toBe(405);
    } finally {
      await server.close();
    }
  });

  it('refuses a manifest that was changed or that points elsewhere', async () => {
    const manifestPath = `demos/${demo.slug}/demo.json`;
    const original = env.store.read(manifestPath) ?? '';
    try {
      const manifest = JSON.parse(original) as Record<string, unknown>;
      env.store.write(manifestPath, JSON.stringify({ ...manifest, telephone: '01 99 00 00 00' }));
      const extra = await runIn(env, 'demo-build', { id: demo.slug, refresh: true });
      expect(extra.record.status).toBe('partial');
      expect(extra.record.errors[0]?.item).toBe(demo.slug);
      expect(env.store.exists(`demos/${demo.slug}/site`)).toBe(false);

      const url = String(manifest.url).replace(demo.token, 'zyxwvutsrqponmkjihgfedcb');
      env.store.write(manifestPath, JSON.stringify({ ...manifest, url }));
      const elsewhere = await runIn(env, 'demo-build', { id: demo.slug, refresh: true });
      expect(elsewhere.record.status).toBe('partial');
      expect(elsewhere.record.errors[0]?.message).toContain('adresse du manifeste');
    } finally {
      env.store.write(manifestPath, original);
    }
    const rebuilt = await runIn(env, 'demo-build', { id: demo.slug });
    expect(rebuilt.record.volumes).toEqual({ demo_sites_built: 1 });
  }, 240_000);

  it('films about 30 seconds of the journey, without sound, next to the demonstration', async () => {
    const result = await runIn(env, 'video', { id: demo.slug });
    expect(result.record.errors).toEqual([]);
    expect(result.record.status).toBe('ok');
    expect(result.record.volumes).toEqual({ videos_recorded: 1 });
    const dir = env.store.path(`demos/${demo.slug}/video`);
    expect(readdirSync(dir).sort()).toEqual(['parcours.gif', 'parcours.mp4']);

    const probe = JSON.parse(
      execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', `${dir}/parcours.mp4`], {
        encoding: 'utf8',
      }),
    ) as { streams: { codec_type: string; codec_name: string; width?: number; height?: number }[]; format: { duration: string } };
    expect(probe.streams).toEqual([{ codec_type: 'video', codec_name: 'h264', width: 1280, height: 720 }]);
    const seconds = Number(probe.format.duration);
    expect(seconds).toBeGreaterThan(VIDEO_SECONDS - 8);
    expect(seconds).toBeLessThanOrEqual(VIDEO_SECONDS + 2);

    const gif = JSON.parse(
      execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'json', `${dir}/parcours.gif`], { encoding: 'utf8' }),
    ) as { streams: { codec_name: string; width: number; height: number }[] };
    expect(gif.streams).toEqual([{ codec_name: 'gif', width: 640, height: 360 }]);
    expect(statSync(`${dir}/parcours.gif`).size).toBeLessThan(3_000_000);
    // The recording's working folder does not stay behind.
    expect(existsSync(`${dir}/.enregistrement`)).toBe(false);

    const again = await runIn(env, 'video', { id: demo.slug });
    expect(again.record.volumes).toEqual({ videos_kept: 1 });
  }, 240_000);

  it('neither builds nor films an expired demonstration', async () => {
    const row = env.db.get<{ expires_at: string }>('SELECT expires_at FROM demos WHERE slug = ?', [demo.slug]);
    env.clock.set(addDays(new Date(row?.expires_at ?? ''), 1).toISOString());
    const build = await runIn(env, 'demo-build', { id: demo.slug, refresh: true });
    expect(build.record.volumes).toEqual({});
    const video = await runIn(env, 'video', { id: demo.slug, refresh: true });
    expect(video.record.volumes).toEqual({});
  });
});
