import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The dashboard test starts a local server and a Chromium page.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
