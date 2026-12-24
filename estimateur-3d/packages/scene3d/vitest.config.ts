import { defineConfig } from 'vitest/config';

/** Unit tests of the pure layout code. Separate from vite.config.ts, whose root is the bench (dev/). */
export default defineConfig({
  test: {
    // The baking tests paint real textures: on a busy machine they need more than the default five seconds.
    testTimeout: 30_000, include: ['tests/**/*.test.ts'], environment: 'node' },
});
