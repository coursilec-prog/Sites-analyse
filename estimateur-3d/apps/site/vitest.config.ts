import { defineConfig } from 'vitest/config';

/**
 * Unit tests (`tests/`) render the site in memory. End-to-end tests (`e2e/`) drive the built site
 * in Chromium: `e2e/global-setup.ts` builds the demonstrations and a draft of the site, then serves
 * them on the ports of the suite (5364 and 5365, plus `E3D_PORT_OFFSET`).
 */
export default defineConfig({
  test: {
    include: ['tests/**/*.test.{ts,tsx}', 'e2e/**/*.e2e.test.ts'],
    environment: 'node',
    globalSetup: ['e2e/global-setup.ts'],
    testTimeout: 90_000,
    hookTimeout: 240_000,
    fileParallelism: false,
  },
});
