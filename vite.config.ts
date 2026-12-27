import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        virus: resolve(__dirname, 'virus/index.html'),
        fortress: resolve(__dirname, 'fortress/index.html'),
        ghost: resolve(__dirname, 'ghost/index.html'),
      },
    },
  },
});
