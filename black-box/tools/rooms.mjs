// Plays the arcade rooms from arriving to the end card with real mouse and key events, every way out, every secret.
// node tools/rooms.mjs <room> <route> [--shots dir] [--slow]    --slow thinks for a while before each step, so the room's own events land in the middle of puzzles
import { check, drive, failures, finish, open } from './lib.mjs';
import { PLAYS } from './plays.mjs';
const args = process.argv.slice(2), sl = args.indexOf('--slow'), slow = sl >= 0 && !!args.splice(sl, 1), sa = args.indexOf('--shots'), shots = sa >= 0 ? args.splice(sa, 2)[1] : null, [room, route] = args, P = PLAYS[room];
const port = 5300 + [...room + route].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 499, 0), g = await open(port, { query: '&room=' + room, size: shots ? [1280, 760] : [320, 200] }), { page } = g;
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
await x.snap('arrive'); await page.click('text=/^Begin/'); await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 20000 });
await E(() => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); window.__game.pause(false); });
await D.step(1); await P.common?.(x); 
// Half way: save, reload the page, carry on.
const saved = await E(() => { __game.autosave(); return { f: [...__game.engine.facts].sort().join(), h: __game.ix.slots.map(s => s?.id ?? '').join() }; });
await g.go(); await drive(page, { draw: !!shots }); await page.click('text=/^Continue/'); await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 20000 }); await E(() => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); window.__game.pause(false); }); await D.step(0.3);
const back = await E(() => ({ f: [...__game.engine.facts].sort().join(), h: __game.ix.slots.map(s => s?.id ?? '').join() })); check(back.f === saved.f && back.h === saved.h, 'saved progress comes back exactly');
await P[route](x); if (slow) console.log('events that went off:', await E(() => [...(__game.show?.fired ?? [])].join(' ')), '| tension', await E(() => __game.show.tension.toFixed(2)), '| time', await E(() => Math.round(__game.elapsed)), '| caught', await E(() => __game.catches ?? '-')); check(await E(r => __game.phase === 'ending' || (__game.phase === 'done'), route), 'the way out worked'); await D.step(12, true); check(await E(() => __game.phase === 'done'), 'end card'); await x.snap('end');
check(await E(([r, q]) => { const p = JSON.parse(localStorage.getItem('blackbox.profile')); return p.records.some(x => x.room === r && x.ending === q); }, [room, route]), `recorded: ${room} by ${route}`);
check(!g.errors.length, 'no errors in the console' + (g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : ''));
await g.close(); console.log(`${room}/${route} ${((Date.now() - t0) / 1000).toFixed(0)} s`); if (failures.length) console.log('FAILED', failures); finish();
