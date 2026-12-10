import { defineConfig } from 'vite';

/** Test bench: `pnpm --filter @e3d/scene3d dev` (port 5311), built to dist/bench for size checks. */
export default defineConfig({
  root: 'dev',
  server: { port: 5311, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5312, strictPort: true, host: '127.0.0.1' },
  build: { outDir: '../dist/bench', emptyOutDir: true, target: 'es2022' },
});
