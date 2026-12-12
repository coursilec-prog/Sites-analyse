/**
 * The command that builds the site to publish, run as a maintainer would run it.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { siteRoot } from '../tools/demos';

describe('pnpm --filter @e3d/site build:production', () => {
  it('fails while the legal identity of the publisher is incomplete, and says what to complete', () => {
    const run = spawnSync(join(siteRoot, 'node_modules/.bin/tsx'), ['scripts/build.ts', '--production'], {
      cwd: siteRoot,
      encoding: 'utf8',
      timeout: 60_000,
    });
    expect(run.status).toBe(1);
    expect(run.stdout).not.toContain('pages dans');
    for (const line of [
      'Build de production refusé',
      'brand : nom de marque provisoire',
      'publisher.name : identité légale à compléter.',
      'publisher.address : identité légale à compléter.',
      'publisher.vat : identité légale à compléter.',
      '/mentions-legales/ : ',
      '/cgv/ : ',
    ]) {
      expect(run.stderr, line).toContain(line);
    }
  });
});
