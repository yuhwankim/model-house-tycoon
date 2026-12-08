import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: './',
  publicDir: false,
  build: {
    outDir: 'dist-release',
    rollupOptions: {
      input: {play:fileURLToPath(new URL('play/index.html', import.meta.url))},
    },
  },
});
