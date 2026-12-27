// GHOST PROCESS だけを単独で出力する（itch.io などに置く ZIP 用）。--mode full で製品版。
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  root: resolve(__dirname, 'ghost'),
  base: './',
  envDir: __dirname,
  define: mode === 'full' ? { 'import.meta.env.VITE_GHOST_FULL': JSON.stringify('1') } : {},
  build: { outDir: resolve(__dirname, `dist-ghost/${mode === 'full' ? 'full' : 'demo'}`), emptyOutDir: true },
}));
