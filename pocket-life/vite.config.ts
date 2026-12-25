import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 4_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 6000 },
});
