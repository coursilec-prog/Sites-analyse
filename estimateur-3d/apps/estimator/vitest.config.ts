import { defineConfig } from 'vitest/config';

/**
 * End-to-end tests drive the built pages in a real browser: `pnpm test` builds the four
 * demonstrations first (see `e2e/global-setup.ts`), then serves each `dist` on its own port.
 */
export default defineConfig({
  test: {
    include: ['e2e/**/*.e2e.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['e2e/global-setup.ts'],
    testTimeout: 90_000,
    hookTimeout: 240_000,
    fileParallelism: false,
  },
});
