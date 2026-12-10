import { defineConfig } from 'vitest/config';

/** Unit tests of the pure layout code. Separate from vite.config.ts, whose root is the bench (dev/). */
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
