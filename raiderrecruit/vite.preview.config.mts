// Builds a single self-contained HTML file (preview/dist/index.html) of the
// demo app for sharing as a static page. The Next.js app is unaffected.
import path from "node:path";
import tailwind from "@tailwindcss/postcss";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const here = path.dirname(new URL(import.meta.url).pathname);

export default defineConfig({
  root: path.join(here, "preview"),
  base: "./",
  plugins: [react(), viteSingleFile()],
  css: { postcss: { plugins: [tailwind({ base: here })] } },
  resolve: {
    alias: [
      { find: /^next\/link$/, replacement: path.join(here, "preview/shims/next-link.tsx") },
      { find: /^next\/navigation$/, replacement: path.join(here, "preview/shims/next-navigation.ts") },
      { find: /^@\//, replacement: path.join(here, "src") + "/" },
    ],
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: { outDir: path.join(here, "preview/dist"), emptyOutDir: true, chunkSizeWarningLimit: 4000, assetsInlineLimit: 100_000_000 },
});
