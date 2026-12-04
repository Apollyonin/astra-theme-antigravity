import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  if (mode === 'overlay') {
    return {
      build: {
        outDir: resolve(__dirname, 'dist'),
        emptyOutDir: true,
        cssCodeSplit: false,
        lib: {
          entry: resolve(__dirname, 'src/main.ts'),
          name: 'AdAstraOverlay',
          formats: ['iife'],
          fileName: () => 'overlay.js',
        },
        rollupOptions: {
          output: {
            assetFileNames: (assetInfo) =>
              assetInfo.name && assetInfo.name.endsWith('.css')
                ? 'overlay.css'
                : 'assets/[name][extname]',
          },
        },
      },
    };
  }

  return {
    root: resolve(__dirname, 'playground'),
    base: './',
    build: {
      outDir: resolve(__dirname, 'dist-playground'),
      emptyOutDir: true,
    },
  };
});
