// Shared by the automated playthroughs: starts the game in headless Chromium.
import { createServer } from 'vite';
import { resolve } from 'node:path';
import { chromium, GL_ARGS } from './pw.mjs';
export async function open(port, { query = '', size = [640, 400], init, https = false } = {}) {
  void https;
  const server = await createServer({ root: resolve(import.meta.dirname, '..'), server: { port }, logLevel: 'error' }); await server.listen();
  const browser = await chromium.launch({ args: GL_ARGS }), ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /black box/.test(m.text()))) errors.push(m.text().slice(0, 700)); });
  if (init) await init(page);
  const go = async (qq = query) => { await page.goto(`http://localhost:${port}/?test=1${qq}`); for (let i = 0; ; i++) { if (await page.evaluate(() => !!window.__game && (!!window.__shot || !document.querySelector('#menu').hidden))) break; if (i > 120 || (errors.length && i > 20)) { console.error('did not start', errors); process.exit(1); } await page.waitForTimeout(250); } };
  await go();
  return { page, errors, go, close: async () => { await browser.close(); await server.close(); } };
}
let n = 0; export const failures = [];
export const check = (ok, what) => { n++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
export const finish = () => { console.log(`\n${n - failures.length}/${n} checks passed`); process.exitCode = failures.length ? 1 : 0; };
