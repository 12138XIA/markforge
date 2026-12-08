import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Electron bundles modern Chromium which natively supports WOFF2 fonts.
 * Dropping duplicate KaTeX .woff and .ttf fallback fonts saves ~800 KB and 40 asset files.
 */
function katexWoff2OnlyPlugin(): Plugin {
  return {
    name: 'katex-woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (id.includes('katex') && id.endsWith('.css')) {
        // Keep only the woff2 src entry inside @font-face declarations
        const cleaned = code.replace(
          /src:\s*url\(([^)]+\.woff2)\)\s*format\(["']woff2["']\)[^;]*/g,
          'src: url($1) format("woff2")'
        );
        return { code: cleaned, map: null };
      }
      return null;
    },
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (/KaTeX_.*\.(ttf|woff)$/i.test(fileName)) {
          delete bundle[fileName];
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [katexWoff2OnlyPlugin(), react()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    cssMinify: true,
    minify: 'esbuild',
  },
});
