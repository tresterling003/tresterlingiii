// Plays Room 614 from waking up to the end card with real mouse and key events, then checks saving.
// node tools/playtest.mjs [seed] [--shots dir] [--walk]
import { check, finish, open } from './lib.mjs';
const args = process.argv.slice(2), shotAt = args.indexOf('--shots'), shots = shotAt >= 0 ? args[shotAt + 1] : null, walk = args.includes('--walk'), seed = args[0] && !args[0].startsWith('--') ? args[0] : null;
const g = await open(5200 + (seed ? 1 + (seed.length + seed.charCodeAt(0)) % 50 : 0) + (walk ? 60 : 0), { query: '&room=room614' + (seed ? '&seed=' + seed : ''), size: shots ? [1280, 760] : [320, 200] }), { page } = g;
const E = (f, a) => page.evaluate(f, a), snap = async n => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
await page.addScriptTag({ content: `
  const G = window.__game, T = window.__THREE;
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
let frames = 0; const step = (s, draw) => E(([a, b]) => window.step(a, b), [s, !!draw && (!!shots || frames++ % 8 === 0)]);
const down = async () => { await E(() => document.getElementById('view').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }))); }, up = async () => { await E(() => dispatchEvent(new MouseEvent('mouseup', { button: 0 }))); };
const click = async () => { await down(); await step(0.05); await up(); await step(0.05); };
const face = (id, from, off) => E(([a, b, c]) => window.face(a, b, c), [id, from, off]);
const use = async (id, times = 1, from) => { const r = await face(id, from); check(r.ok, `can reach ${id}${r.ok ? '' : ` (pointing at ${r.best}, target at ${r.at})`}`); for (let i = 0; i < times; i++) await click(); await E(() => { window.__game.desktop.keys.delete('KeyC'); }); return r; };
const has = f => E(x => window.__game.engine.has(x), f), press = async k => { await page.keyboard.press(k); await step(0.05); };
const D = await E(() => { const d = window.__game.data; return { code: d.code, time: d.time, order: d.order, contents: d.contents, paintings: d.paintings }; });
console.log('case', seed ?? 'handcrafted', JSON.stringify(D.contents), D.code);

await snap('00-title');
await page.click('text=/^Begin|Start over/'); await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 20000 });
// Pointer lock is unreliable in headless browsers; accept mouse buttons without it.
await E(() => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); window.__game.pause(false); });
await step(5, true); await snap('01-wake');
check(await E(() => window.__game.ringing), 'telephone rings');
await use('exit'); check(!(await has('open:exit')), 'entrance starts locked');
await use('note'); await step(0.8, true); await snap('02-note'); await press('KeyG'); await step(1.5);
check(await E(() => window.__game.ix.items.get('note').state === 'world' && window.__game.ix.items.get('note').obj.position.y > 0), 'dropped note lands in the room');
await use('handset'); check(await has('know:reservation'), 'P1 telephone answered'); await step(6.5, true); await snap('03-phone'); await press('KeyG');
check(await E(() => window.__game.ix.items.get('handset').state === 'home'), 'handset returns to its cradle');
await use('reservation'); check(await has('know:time'), 'P1 reservation read'); await step(0.6, true); await snap('04-reservation'); await press('KeyQ');
check(await E(() => window.__game.ix.slots[0]?.id === 'reservation'), 'pocketing works');
const h24 = D.time.hour % 12 + (D.time.pm ? 12 : 0);
await use('clockHour', h24); await use('clockMinute', D.time.minute / 5); await step(2.2, true); check(await has('open:drawer'), 'P2 clock opens the hidden compartment'); await snap('05-clock');

// Empty containers as they open, then do whatever has become possible. Works for every generated layout.
const taken = new Set(), take = async id => { await use(id); check(await has('have:' + id) || (await E(x => window.__game.engine.done.has('take.' + x), id)), `took ${id}`); taken.add(id); await step(0.5, true); if (['photo', 'message', 'photo2', 'cassette'].includes(id)) await snap('item-' + id); await press('KeyQ'); if (await E(() => !!window.__game.desktop.hand.held)) await press('KeyG'); };
const hold = async id => { const s = await E(x => window.__game.ix.items.get(x).slot, id); if (s >= 0) await press('Digit' + (s + 1)); else await use(id); await step(0.4); check(await E(x => window.__game.desktop.hand.held?.id === x, id), `holding ${id}`); };
const stow = async () => { if (await E(() => !!window.__game.desktop.hand.held)) await press('KeyQ'); };
const open_ = new Set(['drawer']), done = new Set();
for (let guard = 0; guard < 12 && !(done.has('safe') && open_.has('suitcase')); guard++) {
  for (const c of open_) for (const i of D.contents[c]) if (!taken.has(i)) await take(i);
  if (taken.has('key') && !open_.has('suitcase')) { await hold('key'); await use('suitcaseLock'); await step(1.5, true); check(await has('open:suitcase'), 'P3 suitcase opens'); await snap('06-suitcase'); open_.add('suitcase'); continue; }
  if (taken.has('uv') && open_.size && !done.has('mirror')) {
    await hold('uv'); await E(() => { const G = window.__game, p = G.props.symbols; for (let i = 0; i < 200; i++) { const c = p[Math.floor(i / 50)].getWorldPosition(new window.__THREE.Vector3()), d = G.desktop; if (!i) window.bathOk = walkable()(-0.25, 4.0); d.pos.set(-0.25, 0, 4.0); const v = c.clone().sub(new window.__THREE.Vector3(-0.25, 1.62, 4.0)); d.yaw = Math.atan2(-v.x, -v.z) ; d.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); window.step(1 / 60); } });
    check(await E(() => window.bathOk), 'can walk to the bathroom mirror'); await step(0.1, true); check(await has('know:order'), 'P4 mirror symbols revealed'); await snap('07-mirror'); await stow(); done.add('mirror');
    for (const s of D.order) { await use('painting.' + s); await step(1.2, true); check(await has('know:number.' + s), `P5 number behind the ${s}`); if (s === D.order[0]) await snap('08-painting'); }
    await use('wardrobe0'); await step(1.2); await use('wardrobe1'); await step(1.2, true); await snap('09-wardrobe');
    for (const k of '0000E') await use('safe' + k); check(!(await has('open:safe')), 'wrong code refused'); await step(1.5);
    for (const k of D.code + 'E') await use('safe' + k); await step(1.4, true); check(await has('open:safe'), 'P6 safe opens'); await snap('10-safe'); open_.add('safe'); done.add('safe');
  }
}
for (const c of ['suitcase', 'safe']) for (const i of D.contents[c]) if (!taken.has(i)) await take(i);

// Save in the middle, reload the page, continue.
const before = await E(() => { const G = window.__game; G.autosave(); return { facts: [...G.engine.facts].sort(), slots: G.ix.slots.map(s => s?.id ?? null) }; });
await stow();
await hold('photo'); await use('frame'); await step(1.6, true); check(await has('open:niche'), 'P7 photograph opens the niche'); await snap('11-frame');
await hold('cassette'); await use('deck'); await step(0.3); await use('play'); await step(12, true); await snap('12-tape'); await step(18); check(await has('tape:done'), 'P7 tape played to the end');
await hold('keycard'); await use('reader'); await step(1, true); check(await has('open:exit'), 'P8 keycard unlocks the entrance'); await snap('13-reader'); await stow();
await use('exit', 1, [1.75, 4.55]); await step(1.5, true); await snap('14-door');
check(await E(() => window.walkable()(2.2, 5.2)), 'can walk to the doorway'); await E(() => { const G = window.__game; G.desktop.pos.set(2.2, 0, 5.2); G.desktop.yaw = Math.PI; G.desktop.pitch = 0; }); await page.keyboard.down('KeyW'); await step(1.1); await page.keyboard.up('KeyW'); await step(1.2);
check(await has('escaped'), 'P8 walked out into the hallway'); await E(() => { window.__game.desktop.yaw = -2.0; }); await step(0.2, true); await snap('15-hall'); await step(9); check(await E(() => window.__game.ringing), 'telephone rings again behind you');
if (walk) { await E(() => { const G = window.__game; G.desktop.pos.set(6, 0, 6.9); G.desktop.yaw = -Math.PI / 2; }); await page.keyboard.down('KeyW'); await step(1.5); await page.keyboard.up('KeyW'); await step(10); }
else { await use('handset'); await step(5, true); await snap('16-answer'); await step(11); }
check(await E(() => window.__game.phase === 'done'), `ending reached (${walk ? 'walked' : 'answered'})`); await step(0.1, true); await snap('17-end');
check(await E(() => { const p = JSON.parse(localStorage.getItem('blackbox.profile')); return p?.records.length === 1 && p.records[0].room === 'room614'; }), 'completion recorded in the profile');

// Restore the mid-game save in a fresh page.
await E(s => localStorage.setItem('blackbox.game', s), JSON.stringify({ version: 1, seed, done: before.facts.length ? await E(() => { const o = [...window.__game.engine.done]; return o.filter(x => !['photo.place', 'tape.play', 'exit.unlock', 'exit.leave'].includes(x)); }) : [], items: Object.fromEntries(before.slots.map((s, i) => [s, { at: 'inventory', slot: i }]).filter(x => x[0])), clock: h24 * 60 + D.time.minute, lamps: { bed: false, room: true, bath: true }, elapsed: 300, hintsUsed: 2, player: [0, 1.6, 0] }));
await g.go(); await page.click('text=/^Continue/'); await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 20000 });
check(JSON.stringify(await E(() => [...window.__game.engine.facts].sort())) === JSON.stringify(before.facts), 'saved progress restores exactly');
check(await E(() => Math.abs(window.__game.ix.movers.get('safe').value) > 1 && window.__game.ix.movers.get('hidden').value > 0.1), 'opened containers are still open after loading');
check(g.errors.length === 0, 'no errors in the console' + (g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : ''));
await g.close(); finish();
