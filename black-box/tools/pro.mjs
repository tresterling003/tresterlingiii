// Pictures of the opening. node tools/pro.mjs <dir> stills [view ...] | cut [seconds ...]
// stills: any viewpoint with every light on. cut: the arrival, exactly as a player sees it, at the given moments.
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, GL_ARGS } from './pw.mjs';
import { VIEWS } from './views.mjs';
const [out, mode, ...rest] = process.argv.slice(2), V = VIEWS.prologue; mkdirSync(out, { recursive: true });
const server = await createServer({ root: resolve(import.meta.dirname, '..'), server: { port: mode === 'cut' ? 5297 : 5298 }, logLevel: 'error' }); await server.listen();
const b = await chromium.launch({ args: GL_ARGS }), page = await b.newPage({ viewport: { width: 960, height: 540 } }); page.on('pageerror', e => console.error('page:', e.message)); page.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 1800)));
await page.goto(`http://localhost:${mode === 'cut' ? 5297 : 5298}/?shot=1&test=1&film=1&room=prologue`); await page.waitForFunction(() => window.__game?.cut && !window.__app.busy, null, { timeout: 40000 });
const save = async n => { const u = await page.evaluate(() => document.getElementById('view').toDataURL('image/jpeg', 0.92)); writeFileSync(`${out}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64')); };
if (mode === 'cut') for (const t of (rest.length ? rest : ['1.5', '4', '6.5', '8', '9', '11', '12.5', '14.5', '16.5', '18', '19.4']).map(Number)) {
  const u = await page.evaluate(t => { const G = __game; G.show.lull = 0; while (G.cut && G.cut.t < t) G.update(1 / 30); G.update(1 / 60); __app.draw(G.scene, 0, true); return document.getElementById('view').toDataURL('image/jpeg', 0.92); }, t); writeFileSync(`${out}/cut-${String(t).padStart(4, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
}
else {
  await page.evaluate(() => { const G = __game; G.cut.skip(); G.cut?.finish(true); G.cut = null; G.lit = 1; G.stage_ = 3; G.on = G.on.map((_, i) => (i < 4 ? 1 : 0)); G.place.target.splice(0, 4, 1, 1, 1, 1); for (let i = 0; i < 40; i++) G.update(1 / 30); G.timers = []; G.front.set(1.5, true); G.back.set(1.5, true); });
  for (const n of rest.length ? rest : Object.keys(V)) { const u = await page.evaluate(([p, t]) => { const G = __game; G.pos.set(p[0], 0, p[2]); window.__shot(p, t); return document.getElementById('view').toDataURL('image/jpeg', 0.92); }, V[n]); writeFileSync(`${out}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64')); }
}
await b.close(); await server.close();
