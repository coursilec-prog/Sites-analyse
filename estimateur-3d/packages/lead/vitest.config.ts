import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // `functions/api/lead.ts` imports the package by name, as it will once copied into the app.
    alias: { '@e3d/lead': new URL('./src/index.ts', import.meta.url).pathname },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
