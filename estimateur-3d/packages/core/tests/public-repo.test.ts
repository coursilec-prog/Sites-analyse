/**
 * The repository is public: real client configurations live in `data/` (ignored by git), never in
 * `configs/clients/`. Only demonstrations are committed, and every address they send to is on a
 * domain reserved for examples and tests (RFC 2606), so that no real inbox, hook or sheet leaks.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIGS_DIR, listClientSlugs, loadClient } from './helpers';

/** `x.example`, `x.invalid`, `x.test`, `x.localhost`, `example.com`, `example.net`, `example.org` and their subdomains. */
function isReservedHost(host: string): boolean {
  const name = host.toLowerCase().replace(/\.$/, '');
  return /(?:^|\.)(?:example|invalid|test|localhost)$/.test(name) || /(?:^|\.)example\.(?:com|net|org)$/.test(name);
}

describe('configurations committed to the public repository', () => {
  it('are demonstrations only', () => {
    const entries = readdirSync(resolve(CONFIGS_DIR, 'clients'), { withFileTypes: true });
    const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    expect(folders.length).toBeGreaterThan(0);
    for (const folder of folders) expect(folder, `configs/clients/${folder}`).toMatch(/^demo-[a-z0-9-]+$/);
  });

  it('send only to reserved domains: recipients, webhook and Sheet', () => {
    for (const slug of listClientSlugs()) {
      const { leads } = loadClient(slug);
      for (const recipient of leads.recipients) {
        expect(isReservedHost(recipient.split('@').pop() ?? ''), `${slug}: ${recipient}`).toBe(true);
      }
      for (const url of [leads.webhook?.url, leads.sheet?.url]) {
        if (url !== undefined) expect(isReservedHost(new URL(url).hostname), `${slug}: ${url}`).toBe(true);
      }
    }
  });

  it('keep the real configurations folder out of git', () => {
    const ignored = readFileSync(resolve(CONFIGS_DIR, '../.gitignore'), 'utf8').split('\n').map((line) => line.trim());
    expect(ignored).toContain('/data/');
  });

  it('recognise reserved domains only', () => {
    for (const host of ['entreprise-demo.example', 'hooks.crm.invalid', 'a.test', 'example.com', 'www.example.org']) {
      expect(isReservedHost(host), host).toBe(true);
    }
    for (const host of ['artisan.fr', 'example.fr', 'notexample.com', 'example.com.evil.fr', 'script.google.com']) {
      expect(isReservedHost(host), host).toBe(false);
    }
  });
});
