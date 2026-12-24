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
/** Plays like a person at a desk: walks to where a thing can be seen and reached, looks at it, and clicks. */
export async function drive(page, { draw: draw_ = false } = {}) {
  await page.addScriptTag({ content: `
    const T = window.__THREE; let G = window.__game; window.reG = () => { G = window.__game; G.r.setAnimationLoop(null); };
    // Software rendering is slow, so the test steps simulated time itself.
    G.r.setAnimationLoop(null);
    window.step = (s, draw) => { for (let t = 0; t < s; t += 1/60) G.update(1/60); G.scene.updateMatrixWorld(); if (draw) G.r.render(G.scene, G.cam); };
    window.where = id => { const t = G.ix.movers.get(id) || G.ix.items.get(id) || G.ix.buttons.get(id) || G.ix.sockets.get(id); const m = t.hits[0]; m.updateWorldMatrix(true, false); return new T.Vector3().setFromMatrixPosition(m.matrixWorld); };
    // Every spot that can be walked to from here, right now, on a 10 cm grid.
    window.walkable = () => { const p = G.desktop.pos, k = (i, j) => i * 1000 + j, seen = new Set(), q = [[Math.round(p.x * 10), Math.round(p.z * 10)]]; seen.add(k(...q[0]));
      while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]) { const x = i + a, z = j + b; if (!seen.has(k(x, z)) && Math.abs(x) < 250 && Math.abs(z) < 250 && G.nav.free(x / 10, z / 10)) { seen.add(k(x, z)); q.push([x, z]); } } }
      return (x, z) => seen.has(k(Math.round(x * 10), Math.round(z * 10))) && G.nav.free(x, z); };
    // Stand where a person would and look at the thing. Only spots that can be walked to count, so unreachable means failure.
    window.face = (id, from, off) => { G.desktop.keys.delete('KeyC'); const p = where(id); if (off) p.add(new T.Vector3(...off)); const d = G.desktop; let best = null;
      const spots = from ? [from] : [], ok = walkable(); if (!from) for (const r of [0.6, 0.72, 0.84, 0.48, 0.96, 1.08, 0.35, 1.2, 1.35, 1.5]) for (let a = 0; a < 6.28; a += 0.26) spots.push([p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]);
      for (const s of spots) { if (!ok(s[0], s[1])) continue; for (const eye of [1.62, 0.95]) { d.pos.set(s[0], 0, s[1]); d.eye = eye; const o = new T.Vector3(s[0], eye, s[1]), v = p.clone().sub(o); d.yaw = Math.atan2(-v.x, -v.z); d.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); const h0 = d.hand; h0.origin.copy(o); h0.dir.copy(v).normalize(); h0.pos.copy(o); G.ix.find(h0); if (h0.hover?.id !== id) { best = h0.hover && h0.hover.id; continue; } if (eye < 1) d.keys.add('KeyC'); step(0.05); const h = d.hand.hover; if (h && h.id === id) { return { ok: true, s, eye, id: h.id }; } best = h && h.id; d.keys.delete('KeyC'); } }
      return { ok: false, best, at: p.toArray().map(x => +x.toFixed(2)) }; };` });
  // Drawing is the slow part in software, so without --shots only every eighth requested frame is drawn (enough to compile every shader).
  let frames = 0; const step = (s, draw) => page.evaluate(([a, b]) => window.step(a, b), [s, !!draw && (draw_ || frames++ % 8 === 0)]);
  const down = async () => { await page.evaluate(() => document.getElementById('view').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }))); }, up = async () => { await page.evaluate(() => dispatchEvent(new MouseEvent('mouseup', { button: 0 }))); };
  const click = async () => { await down(); await step(0.05); await up(); await step(0.05); };
  const face = (id, from, off) => page.evaluate(([a, b, c]) => window.face(a, b, c), [id, from, off]);
  const use = async (id, times = 1, from) => { const r = await face(id, from); check(r.ok, `can reach ${id}${r.ok ? '' : ` (pointing at ${r.best}, target at ${r.at})`}`); for (let i = 0; i < times; i++) await click(); await page.evaluate(() => { window.__game.desktop.keys.delete('KeyC'); }); return r; };
  return { step, down, up, click, face, use };
}
let n = 0; export const failures = [];
export const check = (ok, what) => { n++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
export const finish = () => { console.log(`\n${n - failures.length}/${n} checks passed`); process.exitCode = failures.length ? 1 : 0; };
