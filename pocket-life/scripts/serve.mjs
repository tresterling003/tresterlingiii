import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
/** Serves the single-file build on a free local port. */
export async function serve(file = 'play/index.html') {
  const html = readFileSync(file), s = createServer((_, r) => { r.setHeader('content-type', 'text/html'); r.end(html); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() };
}
import { createRequire } from 'node:module';
/** Playwright is expected on the machine (npm i -g playwright), not in this project. */
export const { chromium } = createRequire(import.meta.url)('playwright');
