import { describe, expect, it } from 'vitest';
import { validateClientConfig } from '../src/index';
import { loadClient, loadTemplate, TODAY } from './helpers';

/** `domain.embedOrigins`: https origins, plus loopback origins to frame a real build from a local page. */
function withOrigins(origins: string[]) {
  const client = structuredClone(loadClient('demo-pergola'));
  client.domain.embedOrigins = origins;
  return validateClientConfig(client, { template: loadTemplate('pergola'), today: TODAY });
}

describe('domain.embedOrigins', () => {
  it('accepte les origines https, jokers compris', () => {
    expect(withOrigins(['https://www.client.example', 'https://*.filesusr.com']).ok).toBe(true);
  });

  it('accepte une origine locale en http (localhost ou 127.0.0.1, avec ou sans port)', () => {
    for (const origin of ['http://localhost', 'http://localhost:5360', 'http://127.0.0.1:5364']) {
      expect(withOrigins([origin]).ok, origin).toBe(true);
    }
  });

  it('refuse toute autre origine en http, et tout ce qui imite une origine locale', () => {
    for (const origin of [
      'http://www.client.example',
      'http://localhost.client.example',
      'http://127.0.0.1.client.example:80',
      'http://localhost:5360/page',
      'http://localhost:abc',
      'javascript:alert(1)',
      'ftp://localhost',
    ]) {
      const result = withOrigins([origin]);
      expect(result.ok, origin).toBe(false);
      if (!result.ok) expect(result.issues[0]?.path).toBe('domain.embedOrigins.0');
    }
  });
});
