import { defineConfig } from 'vitest/config';

/**
 * Unit tests run in parallel; the chain test (`tests/chain.e2e.test.ts`) builds a fictitious client,
 * starts `wrangler pages dev` and drives Chromium, on the ports of this package only
 * (5370 to 5379, plus `E3D_PORT_OFFSET`).
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 240_000,
    fileParallelism: false,
  },
});
