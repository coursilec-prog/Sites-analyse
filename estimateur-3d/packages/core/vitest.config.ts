import { defineConfig } from 'vitest/config';

const strict = { statements: 90, branches: 85, functions: 90, lines: 90 };

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // Fichiers de types purs ou de réexport : rien à exécuter.
      exclude: ['src/schema.ts', 'src/lead.ts', 'src/index.ts', 'src/trades/types.ts'],
      reporter: ['text', 'json-summary'],
      thresholds: {
        // Brief : au moins 90 % sur les métiers et les modules de prix.
        'src/trades/**/*.ts': strict,
        'src/engine.ts': strict,
        'src/grid.ts': strict,
        'src/vat.ts': strict,
        'src/regions.ts': strict,
        'src/money.ts': strict,
        'src/urbanism.ts': strict,
        'src/taxe-amenagement.ts': strict,
        'src/offers.ts': strict,
      },
    },
  },
});
