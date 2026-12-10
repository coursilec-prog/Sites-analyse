import { defineConfig, type Plugin } from 'vite';

/**
 * A classic script without a charset is decoded with the encoding of the page that includes it.
 * Host sites are not all UTF-8: the loader is emitted in pure ASCII so that it reads the same everywhere.
 */
function asciiOnly(): Plugin {
  return {
    name: 'e3d-ascii-only',
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        chunk.code = chunk.code.replace(
          /[^\x00-\x7f]/g,
          (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
        );
      }
    },
  };
}

/** Builds the loader served to host sites: one self-contained IIFE with a stable name, `dist/embed.js`. */
export default defineConfig({
  plugins: [asciiOnly()],
  build: {
    lib: {
      entry: 'src/embed.ts',
      formats: ['iife'],
      name: 'E3DEmbed',
      fileName: () => 'embed.js',
    },
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2018',
    minify: true,
    sourcemap: false,
  },
});
