// Is the night nurse fair? Solves the ward while she hunts, on each difficulty, as somebody who glances over a shoulder and as somebody who never looks.
// node tools/nurse.mjs <easy|medium|hard> <careful|careless>
import { check, drive, finish, open } from './lib.mjs';
const [diff, how] = process.argv.slice(2), g = await open(6200 + diff.length * 3 + how.length, { query: '&room=ward', size: [240, 150] }), { page } = g, E = (f, a) => page.evaluate(f, a), D = await drive(page);
await page.click('text=/^Begin/'); await page.waitForFunction(() => __game.phase === 'play', null, { timeout: 20000 }); await E(d => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); __game.pause(false); __game.difficulty = d; }, diff);
const yaw = () => E(() => { const d = __game.desktop, m = __game.matron.position; return { y: d.yaw, p: d.pitch, to: Math.atan2(-(m.x - d.pos.x), -(m.z - d.pos.z)) }; }), log = []; let busy = 0, last = 0;
const caught = async () => { const c = await E(() => __game.catches); if (c > last) { log.push(Math.round(await E(() => __game.elapsed))); last = c; return true; } return false; };
// Five seconds at each step: look at the job for a while, then, if careful, over the shoulder.
const work = async (id, s = 5) => { for (let t = 0; t < s; t += 2.4) { const r = await D.face(id); void r; await D.step(how === 'careful' ? 1.7 : 2.4); if (await caught()) { await D.step(1); continue; } if (how === 'careful') { const y = await yaw(); await E(t => { __game.desktop.yaw = t; __game.desktop.pitch = 0; }, y.to); await D.step(0.7); } busy += 2.4; } };
const doIt = async (id, n = 1) => { for (let k = 0; k < 4; k++) { await work(id); const r = await D.face(id); if (r.ok) { for (let i = 0; i < n; i++) await D.click(); await D.step(0.1); return; } await D.step(1); } check(false, `could not get to ${id}`); };
const hold = async id => { const s = await E(i => __game.ix.items.get(i).slot, id); if (s >= 0) { await page.keyboard.press('Digit' + (s + 1)); await D.step(0.3); } };
const held = () => E(() => __game.desktop.hand.held?.id ?? null), until = async (a, f) => { for (let i = 0; i < 6 && !(await E(a => __game.engine.done.has(a), a)); i++) await f(); check(await E(a => __game.engine.done.has(a), a), a); };
await doIt('torch'); await page.keyboard.press('KeyQ'); await D.step(6);
for (const f of ['film1', 'film2']) await until('hang.' + f, async () => { if (await held() !== f) { const s = await E(i => __game.ix.items.get(i).slot, f); if (s >= 0) await hold(f); else await doIt(f); } await doIt('clip'); });
await until('morgue.open', async () => { await work('pad5'); for (const k of 'C358') { const r = await D.face('pad' + k); if (r.ok) await D.click(); } });
await until('slab.open', async () => { await doIt('slab3'); await D.step(1.5); }); await until('fuse.place', async () => { if (await held() !== 'fuse') { if (await E(() => __game.ix.items.get('fuse').slot) >= 0) await hold('fuse'); else await doIt('fuse'); } await doIt('fusebox'); });
await until('lift.call', () => doIt('liftButton')); let n = 0; while (!(await E(() => __game.liftGo)) && n++ < 12) { if (how === 'careful') { const y = await yaw(); await E(t => { __game.desktop.yaw = t; }, y.to); await D.step(1); } else await D.step(1); await caught(); }
const time = await E(() => Math.round(__game.elapsed)), total = await E(() => __game.catches); console.log(`${diff}, ${how}: caught ${total} times in ${time} s, at ${log.join(', ') || '-'}`);
// Glancing should nearly always save you. Never looking should not.
if (how === 'careful') check(total <= (diff === 'hard' ? 4 : 2), 'somebody who keeps an eye on her is mostly left alone'); else check(total >= 1, 'somebody who never looks is caught'); check(!g.errors.length, 'no errors'); await g.close(); finish();
