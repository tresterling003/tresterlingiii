// Packs the built game (dist/) into one self-contained file, dist/blocklife.html: scripts, styles,
// fonts, icon and the mesh worker all inlined, so it opens straight from a download with no server.
// Run after `vite build` (npm run build does both). The hosted version in dist/ stays as it is.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const read = (p) => readFileSync(join(dist, p));
const fail = (msg) => {
  console.error('single.mjs: ' + msg);
  process.exit(1);
};

let html = read('index.html').toString();
const jsPath =
  html.match(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/)?.[1] ??
  fail('no module script in index.html');
const cssPath =
  html.match(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/)?.[1] ?? fail('no stylesheet in index.html');

// Inline code safely inside <script>: nothing in it may close the tag or open an HTML comment.
const scriptSafe = (s) => s.replace(/<(\/?script|!--)/gi, '\\x3C$1');

// fonts: woff2 as data URIs (every browser that runs the game reads woff2), drop the woff fallbacks
let css = read(cssPath).toString();
css = css.replace(/,url\(\.\/[^)]+\.woff\) format\("woff"\)/g, '');
css = css.replace(
  /url\(\.\/([^)]+\.woff2)\)/g,
  (_, f) => `url(data:font/woff2;base64,${read('assets/' + f).toString('base64')})`,
);
if (/url\(\.\//.test(css)) fail('a stylesheet url() was left pointing at a file');

// the mesh worker: shipped as text in the page and started from a blob URL. Pages opened from a
// file can only start classic (not module) workers from blobs; the worker bundle has no imports,
// so it runs as a classic script just the same.
let js = read(jsPath).toString();
const workerRef =
  /new Worker\(new URL\(""\+new URL\("(worker-[^"]+\.js)",import\.meta\.url\)\.href,import\.meta\.url\),\{type:"module"\}\)/;
const workerFile = js.match(workerRef)?.[1] ?? fail('worker construction not found in the bundle');
js = js.replace(workerRef, 'new Worker(self.__blWorkerUrl)');
if (/new URL\("[^"]+",import\.meta\.url\)/.test(js)) fail('the bundle loads another file by URL');
const worker = read('assets/' + workerFile).toString();
if (/(^|[;}])\s*(import\s*[{*"'\w]|export\s*[{*\w])/m.test(worker))
  fail('the worker bundle uses import/export, so it cannot run as a classic worker');

const favicon = `data:image/png;base64,${read('icons/favicon-64.png').toString('base64')}`;
html = html
  .replace(/\s*<link rel="manifest"[^>]*>/, '')
  .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
  .replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="image/png" href="${favicon}" />`)
  .replace(/\s*<script type="module" crossorigin src="[^"]+"><\/script>/, '')
  .replace(/\s*<link rel="stylesheet" crossorigin href="[^"]+">/, '')
  .replace('</head>', () => `    <style>${css}</style>\n  </head>`)
  .replace(
    '</body>',
    () =>
      `    <script type="text/plain" id="bl-worker">${scriptSafe(worker)}</script>\n` +
      `    <script>self.__blWorkerUrl = URL.createObjectURL(new Blob([document.getElementById('bl-worker').textContent], { type: 'text/javascript' }));</script>\n` +
      `    <script type="module">${scriptSafe(js)}</script>\n  </body>`,
  );
writeFileSync(join(dist, 'blocklife.html'), html);
console.log(`dist/blocklife.html  ${(html.length / 1024).toFixed(0)} kB (one file: game, styles, fonts and mesh worker)`);
