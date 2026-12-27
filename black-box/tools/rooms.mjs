// Plays the arcade rooms from arriving to the end card with real mouse and key events, every way out, every secret.
// --night plays it as one room of the whole game: it starts from a night in progress and has to run on into the next room
// node tools/rooms.mjs <room> <route> [--shots dir] [--slow] [--night]    --slow thinks for a while before each step, so the room's own events land in the middle of puzzles
import { check, drive, failures, finish, open } from './lib.mjs';
import { PLAYS } from './plays.mjs';
const args = process.argv.slice(2), ni = args.indexOf('--night'), night = ni >= 0 && !!args.splice(ni, 1), sl = args.indexOf('--slow'), slow = sl >= 0 && !!args.splice(sl, 1), sa = args.indexOf('--shots'), shots = sa >= 0 ? args.splice(sa, 2)[1] : null, [room, route] = args, P = PLAYS[room];
const port = 5300 + [...room + route].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 499, night ? 500 : 0), g = await open(port, { query: '&room=' + room, size: shots ? [1280, 760] : [320, 200] }), { page } = g;
const E = (f, a) => page.evaluate(f, a), t0 = Date.now(), D = await drive(page, { draw: !!shots });
if (slow) { const use = D.use; D.use = async (...a) => { await D.step(11); return use(...a); }; }
let pics = 0; const press = async k => { await page.keyboard.press(k); await D.step(0.05); };
const x = {
  ...D, E, press, check, has: f => E(f => __game.engine.has(f), f), done: a => E(a => __game.engine.done.has(a), a),
  snap: async n => { if (shots) { await D.step(0.02, true); await page.screenshot({ path: `${shots}/${room}-${String(pics++).padStart(2, '0')}-${n}.png` }); } },
  /** Did this step happen? */
  did: async (a, what) => { const ok = await E(a => __game.engine.done.has(a), a); check(ok, what ?? a); return ok; },
  /** Pick a thing up, wherever it is now. */
  take: async (id, keep = true) => { await D.use(id); check(await E(i => __game.desktop.hand.held?.id === i || __game.ix.items.get(i).state === 'used', id), `took ${id}`); if (keep) await press('KeyQ'); },
  hold: async id => { if (await E(i => __game.desktop.hand.held?.id === i, id)) return; const s = await E(i => __game.ix.items.get(i).slot, id); if (s >= 0) await press('Digit' + (s + 1)); else await D.use(id); await D.step(0.4); check(await E(i => __game.desktop.hand.held?.id === i, id), `holding ${id}`); },
  stow: async () => { if (await E(() => !!__game.desktop.hand.held)) await press('KeyQ'); if (await E(() => !!__game.desktop.hand.held)) await press('KeyG'); },
  /** Walk along a line on the floor by holding a key. */
  walk: async (fx, fz, tx, tz, s = 2) => { check(await E(([a, b]) => walkable()(a, b), [fx, fz]), `can walk to ${fx}, ${fz}`); await E(([a, b, c, d]) => { const G = __game; G.desktop.pos.set(a, 0, b); G.desktop.yaw = Math.atan2(-(c - a), -(d - b)); G.desktop.pitch = 0; }, [fx, fz, tx, tz]); await page.keyboard.down('KeyW'); await D.step(s); await page.keyboard.up('KeyW'); await D.step(0.05); },
  /** Look at a point and click, for shooting and throwing. */
  aim: async (p, from) => { await E(([p, f]) => { const d = __game.desktop; if (f) d.pos.set(f[0], 0, f[1]); const o = [d.pos.x, 1.62, d.pos.z], v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; d.keys.delete('KeyC'); d.yaw = Math.atan2(-v[0], -v[2]); d.pitch = Math.atan2(v[1], Math.hypot(v[0], v[2])); }, [p, from]); await D.step(0.4); },
  egg: async (id, act) => { if (act) await act(); await D.use('egg.' + id); await D.step(0.3); check(await E(([r, i]) => (JSON.parse(localStorage.getItem('blackbox.profile') ?? '{}').eggs?.[r] ?? []).includes(i), [room, id]), `secret found: ${id}`); await D.step(2.6); await x.stow(); },
};
const ORDER = ['room614', 'western', 'tech', 'funhouse', 'train', 'ward'], WAY = ['answered', 'honest', 'free', 'slide', 'ghost'], at = ORDER.indexOf(room);
if (night) { await E(([o, w, n]) => localStorage.setItem('blackbox.night', JSON.stringify({ version: 1, difficulty: 'medium', seed: null, at: n, hints: 1, seconds: 100, paid: [], parts: w.slice(0, n).map((route, i) => ({ room: o[i], route, seconds: 20, hints: 0 })), eggs: [] })), [ORDER, WAY, at]); await g.go(''); await page.click('text=/^Continue the game/'); await page.waitForFunction(r => __game.id === r && __game.phase === 'play' && !__app.busy, room, { timeout: 40000 }); await drive(page, { draw: !!shots }); check(await E(() => __game.hints.left === 2), 'one hint spent in an earlier room is still spent'); }
else { await x.snap('arrive'); await page.click('text=/^Begin/'); } await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 20000 });
await E(() => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); window.__game.pause(false); });
await D.step(1); await P.common?.(x); 
// Half way: save, reload the page, carry on.
const saved = await E(() => { __game.autosave(); return { f: [...__game.engine.facts].sort().join(), h: __game.ix.slots.map(s => s?.id ?? '').join() }; });
await g.go(night ? '' : undefined); if (!night) await drive(page, { draw: !!shots }); await page.click('text=/^Continue/'); if (night) { await page.waitForFunction(r => __game.id === r && __game.phase === 'play' && !__app.busy, room, { timeout: 40000 }); await drive(page, { draw: !!shots }); } await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 20000 }); await E(() => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); window.__game.pause(false); }); await D.step(0.3);
const back = await E(() => ({ f: [...__game.engine.facts].sort().join(), h: __game.ix.slots.map(s => s?.id ?? '').join() })); check(back.f === saved.f && back.h === saved.h, 'saved progress comes back exactly');
await P[route](x); if (slow) console.log('events that went off:', await E(() => [...(__game.show?.fired ?? [])].join(' ')), '| tension', await E(() => __game.show.tension.toFixed(2)), '| time', await E(() => Math.round(__game.elapsed)), '| caught', await E(() => __game.catches ?? '-')); check(await E(r => __game.phase === 'ending' || (__game.phase === 'done'), route), 'the way out worked'); await D.step(12, true); if (night) { const to = ORDER[at + 1] ?? 'arcade'; await page.waitForTimeout(300); check(await E(() => document.querySelector('#menu').hidden && document.querySelectorAll('#load .story').length > 0), 'no menu: the story goes on'); if (shots) await page.screenshot({ path: `${shots}/${room}-bridge.png` }); await page.waitForFunction(r => __game.id === r && __game.phase === 'play' && !__app.busy, to, { timeout: 60000 }); check(true, `straight into ${to}`); const n = await E(() => JSON.parse(localStorage.getItem('blackbox.night'))); check(n.at === at + 1 && n.parts[at].route === route && n.seconds > 100 && n.eggs.length === (await E(r => (JSON.parse(localStorage.getItem("blackbox.profile")).eggs[r] ?? []).length, room)), `the night remembers: ${JSON.stringify(n.parts[at])}, ${n.eggs.length} secrets`); check(!(await E(r => localStorage.getItem('blackbox.game.night.' + r), room)), 'the finished room is not saved any more'); }
else { check(await E(() => __game.phase === 'done'), 'end card'); await x.snap('end'); }
check(await E(([r, q]) => { const p = JSON.parse(localStorage.getItem('blackbox.profile')); return p.records.some(x => x.room === r && x.ending === q); }, [room, route]), `recorded: ${room} by ${route}`);
check(!g.errors.length, 'no errors in the console' + (g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : ''));
await g.close(); console.log(`${room}/${route} ${((Date.now() - t0) / 1000).toFixed(0)} s`); if (failures.length) console.log('FAILED', failures); finish();
