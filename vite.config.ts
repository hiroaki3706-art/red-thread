import { resolve } from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  test: { exclude: [...configDefaults.exclude, 'iiwake/**'] },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        virus: resolve(__dirname, 'virus/index.html'),
        fortress: resolve(__dirname, 'fortress/index.html'),
        ghost: resolve(__dirname, 'ghost/index.html'),
        dive: resolve(__dirname, 'dive/index.html'),
      },
    },
  },
});
