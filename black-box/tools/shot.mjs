// Developer screenshots. node tools/shot.mjs <outdir> [name ...]
import { createServer } from 'vite';
import { resolve } from 'node:path';
import { chromium, GL_ARGS } from './pw.mjs';
const V = {
  start: [[1.05, 1.62, 1.95], [-1.3, 0.95, -1.6]], bed: [[-0.2, 1.5, -1.6], [-2.8, 0.8, 0.7]], desk: [[1.0, 1.5, -0.2], [2.9, 0.95, -1.5]],
  south: [[0.4, 1.55, -1.2], [-0.4, 1.1, 2.5]], east: [[-0.4, 1.5, 0.8], [3, 1.1, 0.8]], corridor: [[2.2, 1.6, 2.2], [2.2, 1.3, 5.7]],
  bath: [[1.1, 1.6, 3.6], [-1.0, 1.15, 4.1]], bath2: [[-0.3, 1.6, 3.3], [0.2, 0.9, 5.7]], ward: [[2.0, 1.55, 4.0], [3.5, 1.1, 4.15]], hall: [[2.2, 1.6, 6.9], [9, 1.3, 7.0]], hall2: [[1.0, 1.6, 7.4], [3.4, 1.3, 5.9]],
  phone: [[-1.9, 1.25, 1.6], [-2.9, 0.75, 1.55]], clock: [[-1.95, 1.25, -0.85], [-2.9, 0.65, -0.95]], window: [[0.2, 1.5, -0.6], [0, 1.4, -2.6]],
};
const args = process.argv.slice(2), ri = args.indexOf('--room'), room = ri >= 0 ? args.splice(ri, 2)[1] : 'room614', oi = args.indexOf('--on'), done = oi >= 0 ? args.splice(oi, 2)[1].split(',') : [], won = args.includes('--won') && args.splice(args.indexOf('--won'), 1).length > 0, [out, ...names] = args;
if (room !== 'room614') { for (const k in V) delete V[k]; Object.assign(V, (await import('./views.mjs')).VIEWS[room]); }
const port = 5150 + room.length + room.charCodeAt(0) % 40;
const server = await createServer({ root: resolve(import.meta.dirname, '..'), server: { port }, logLevel: 'error' }); await server.listen();
const b = await chromium.launch({ args: GL_ARGS }), page = await b.newPage({ viewport: { width: 1100, height: 700 } });
page.on('pageerror', e => { console.error('page:', e.message); process.exit(1); }); page.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && console.log(m.text().slice(0, 1500)));
if (won) await page.addInitScript(() => localStorage.setItem('blackbox.profile', JSON.stringify({ boxOpened: true, records: [['room614', 'answered'], ['western', 'honest'], ['tech', 'free'], ['funhouse', 'slide'], ['train', 'ghost'], ['ward', 'dawn']].map(([room, ending]) => ({ when: '', seconds: 754, hints: 1, ending, seed: null, room, difficulty: 'medium', free: false })), eggs: { room614: ['matchbook', 'key613', 'polaroid'], western: ['tooth', 'cards', 'silver'], tech: ['duck', 'floppy', 'pad'], funhouse: ['gnome', 'whoopee', 'golden'], train: ['rat', 'token', 'letter'], ward: ['watch', 'getwell', 'mask'] } })));
await page.goto(`http://localhost:${port}/?shot=1&test=1&room=${room}`); await page.waitForFunction(() => window.__shot || !document.querySelector('#load').hidden && /Could not/.test(document.querySelector('#load').innerText), null, { timeout: 40000 }); if (!(await page.evaluate(() => window.__game))) { console.error('room did not open'); process.exit(1); }
if (done.length) await page.evaluate(d => { __game.engine.restore(d); for (let i = 0; i < 90; i++) __game.update(1 / 30); }, done);
await page.evaluate(() => { for (const z of Object.values(__game.place?.stage.zones ?? {})) z.visible = true; const g = __game; g.all = true; if (g.guest) { g.storey = 1; g.dress(0, 1); g.mover('stair0').set(1.7, true); g.guest(-1.8, 0.3, 'wave', '', { for: 1e6 }); g.guest(3.0, -0.4, 'stand', 'LOST?', { for: 1e6 }); g.guests.forEach(q => { q.p.g.rotation.y = -1.5; }); } });
for (const n of names.length ? names : Object.keys(V)) {
  const r = await page.evaluate(([p, t]) => window.__shot(p, t), V[n]); // preserve: screenshot in the same frame
  const url = await page.evaluate(([p, t]) => { window.__shot(p, t); return document.getElementById('view').toDataURL('image/jpeg', 0.9); }, V[n]);
  (await import('node:fs')).mkdirSync(out, { recursive: true }); (await import('node:fs')).writeFileSync(`${out}/${n}.jpg`, Buffer.from(url.split(',')[1], 'base64')); console.log(n, r.join(' '));
}
await b.close(); await server.close();
