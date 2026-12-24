import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 200_000, cssCodeSplit: false, chunkSizeWarningLimit: 1200 },
});
