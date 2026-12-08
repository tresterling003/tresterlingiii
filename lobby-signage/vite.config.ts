import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleJoin, serverEnv } from './api/join';

const root = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string };

/** /tv/482915 -> /tv/index.html (Vercel does the same with vercel.json rewrites). */
function tvRoutes(): Plugin {
  const rewrite = (req: { url?: string }) => {
    if (!req.url) return;
    const [path, query] = req.url.split('?');
    if (/^\/tv\/[0-9]{6}\/?$/.test(path)) req.url = '/tv/index.html' + (query ? `?${query}` : '');
  };
  return {
    name: 'lobbytv-tv-routes',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
  };
}

/**
 * /api/join on the local dev and preview servers (Vercel runs api/join.ts as a function).
 * Uses SUPABASE_URL and SUPABASE_SECRET_KEY from the environment, like Vercel does.
 */
function apiRoutes(): Plugin {
  const join = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if ((req.url || '').split('?')[0] !== '/api/join') return next();
    const send = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return send(405, { error: 'Use POST.' });
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      raw += chunk;
    });
    req.on('end', () => {
      let input: unknown = null;
      try {
        input = JSON.parse(raw);
      } catch {
        return send(400, { error: 'Send JSON.' });
      }
      handleJoin(input, serverEnv(process.env)).then(
        (result) => send(result.status, result.body),
        () => send(502, { error: 'Lobby TV could not finish this. Please try again in a minute.' }),
      );
    });
  };
  return {
    name: 'lobbytv-api-routes',
    configureServer(server) {
      server.middlewares.use(join);
    },
    configurePreviewServer(server) {
      server.middlewares.use(join);
    },
  };
}

/**
 * Emits /tv/sw.js: the TV's service worker, with the exact list of files the TV page
 * needs (HTML, JS, CSS, fonts) so the display can start with no internet at all.
 */
function tvServiceWorker(): Plugin {
  return {
    name: 'lobbytv-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = new Set<string>(['/tv/index.html']);
      const seen = new Set<string>();
      const cssFiles = new Set<string>();

      const visit = (fileName: string) => {
        if (seen.has(fileName)) return;
        seen.add(fileName);
        const out = bundle[fileName];
        if (!out || out.type !== 'chunk') return;
        files.add('/' + fileName);
        out.imports.forEach(visit);
        out.dynamicImports.forEach(visit);
        out.viteMetadata?.importedCss.forEach((css) => cssFiles.add(css));
        out.viteMetadata?.importedAssets.forEach((asset) => files.add('/' + asset));
      };

      for (const [fileName, out] of Object.entries(bundle)) {
        if (out.type === 'chunk' && out.isEntry && out.facadeModuleId?.replace(/\\/g, '/').endsWith('/tv/index.html')) {
          visit(fileName);
        }
      }
      if (seen.size === 0) this.error('Could not find the TV page entry in the bundle');

      for (const css of cssFiles) {
        files.add('/' + css);
        const asset = bundle[css];
        if (asset?.type === 'asset') {
          const source = typeof asset.source === 'string' ? asset.source : new TextDecoder().decode(asset.source);
          for (const match of source.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
            const url = match[1];
            if (url.startsWith('data:') || /\.woff$/.test(url)) continue; // every TV browser reads .woff2
            files.add(url.startsWith('/') ? url : '/assets/' + url.replace(/^\.\//, ''));
          }
        }
      }

      for (const file of files) if (/\.woff$/.test(file)) files.delete(file); // every TV browser reads .woff2

      const template = readFileSync(resolve(root, 'src/display/sw.js'), 'utf8');
      const buildId = `${pkg.version}-${Date.now().toString(36)}`;
      const source = template
        .replace("'__BUILD_ID__'", JSON.stringify(buildId))
        .replace("'__PRECACHE__'", JSON.stringify([...files].sort(), null, 2));
      this.emitFile({ type: 'asset', fileName: 'tv/sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [react(), tvRoutes(), apiRoutes(), tvServiceWorker()],
  // Only these prefixes reach the browser. NEXT_PUBLIC_SUPABASE_* holds just the public project
  // address and publishable/anon key; never widen this to SUPABASE_ (that would include the secret key).
  envPrefix: ['VITE_', 'NEXT_PUBLIC_SUPABASE_'],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    // Fire TV sticks can have an older built-in browser engine; keep the output conservative.
    target: ['es2019', 'chrome70', 'safari13'],
    rollupOptions: {
      input: {
        admin: resolve(root, 'index.html'),
        tv: resolve(root, 'tv/index.html'),
      },
    },
  },
  server: { port: 5173, host: '127.0.0.1' },
});
