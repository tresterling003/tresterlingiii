// Builds a single self-contained HTML file of the demo app.
//   npm run build:preview → preview/dist/index.html (shareable page)
//   npm run build:app     → play/ (installable web app: index.html + manifest
//                           + icons), committed so GitHub Pages serves it.
// The Next.js app is unaffected.
import path from "node:path";
import tailwind from "@tailwindcss/postcss";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const here = path.dirname(new URL(import.meta.url).pathname);
const APP = process.env.RR_APP === "1";

/** Installable-app tags (manifest, icons, standalone display) for the app build. */
const appHead: Plugin = {
  name: "raiderrecruit-app-head",
  transformIndexHtml: (html) =>
    APP
      ? html
          .replace('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"')
          .replace("</title>", `</title>
    <link rel="manifest" href="manifest.webmanifest" />
    <link rel="icon" href="icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="apple-touch-icon.png" />
    <meta name="theme-color" content="#0a1a33" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="RaiderRecruit" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />`)
      : html,
};

export default defineConfig({
  root: path.join(here, "preview"),
  base: "./",
  plugins: [react(), viteSingleFile(), appHead],
  publicDir: APP ? path.join(here, "preview/app-public") : false,
  css: { postcss: { plugins: [tailwind({ base: here })] } },
  resolve: {
    alias: [
      { find: /^next\/link$/, replacement: path.join(here, "preview/shims/next-link.tsx") },
      { find: /^next\/navigation$/, replacement: path.join(here, "preview/shims/next-navigation.ts") },
      { find: /^@\//, replacement: path.join(here, "src") + "/" },
    ],
  },
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    // The static build has no server: it's always the demo.
    "process.env.NEXT_PUBLIC_RR_STATIC": JSON.stringify("1"),
    // The static build has no server, so school lookups go to the Vercel deployment.
    "process.env.NEXT_PUBLIC_LOOKUP_BASE": JSON.stringify(process.env.RR_LOOKUP_BASE ?? "https://raiderrecruit.vercel.app"),
  },
  build: { outDir: path.join(here, APP ? "play" : "preview/dist"), emptyOutDir: true, chunkSizeWarningLimit: 4000, assetsInlineLimit: 100_000_000 },
});
