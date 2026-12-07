import { defineConfig } from 'vite';

// base './' lets the built game run from any folder (GitHub Pages subpath, artifact preview, any static host).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: 'es' },
  server: { host: true },
});
