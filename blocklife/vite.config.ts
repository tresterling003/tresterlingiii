import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// One id per build: baked into the app and written to version.json, so a running copy can tell
// when a newer one has been published.
const BUILD_ID = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12) + '-' + Math.random().toString(36).slice(2, 6);

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

/**
 * After the build, write the service worker (sw.js) with the list of files to keep offline, and
 * version.json with the build id. The worker source lives in src/sw.js; this fills in its placeholders.
 */
function offline(): Plugin {
  let root = '';
  let outDir = '';
  return {
    name: 'blocklife-offline',
    apply: 'build',
    configResolved(c) {
      root = c.root;
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const skip = /(^|\/)(sw\.js|version\.json|blocklife\.html)$|\.woff$|maskable|favicon/;
      const files = listFiles(outDir)
        .map((f) => relative(outDir, f).split('\\').join('/'))
        .filter((f) => !skip.test(f))
        .sort();
      const hash = createHash('sha1');
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const precache = ['./', ...files.filter((f) => f !== 'index.html').map((f) => './' + f)];
      const sw = readFileSync(resolve(root, 'src/sw.js'), 'utf8')
        .replace('__BUILD_ID__', BUILD_ID + '-' + hash.digest('hex').slice(0, 8))
        .replace('__PRECACHE__', JSON.stringify(precache));
      writeFileSync(join(outDir, 'sw.js'), sw);
      writeFileSync(join(outDir, 'version.json'), JSON.stringify({ version: BUILD_ID, built: new Date().toISOString() }) + '\n');
    },
  };
}

// base './' lets the built game run from any folder (GitHub Pages subpath, artifact preview, any static host).
export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: 'es' },
  server: { host: true },
  plugins: [offline()],
});
