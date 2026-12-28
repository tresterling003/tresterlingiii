// Solves a newer room inside an emulated Meta Quest 3, with the same script as the desktop test (plays.mjs) but with hands:
// fingertips press, grips take, turn and pull, things are carried to where they go, balls are thrown.
// node tools/xrrooms.mjs <room> <route>
import { check, finish } from './lib.mjs';
import { openXR } from './xrlib.mjs';
import { PLAYS } from './plays.mjs';
const [room, route] = process.argv.slice(2), g = await openXR(5350 + [...room + route].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 47, 0), '&room=' + room), { page } = g, E = (f, a) => page.evaluate(f, a), t0 = Date.now();
await page.click('text=Enter VR'); await page.waitForFunction(() => __game.inXR, null, { timeout: 25000 }); await E(() => fr(8)); check(await E(() => choose('Begin')) === 'ok', 'begin from inside the headset'); await page.waitForFunction(() => __game.phase === 'play', null, { timeout: 20000 }); await E(() => fr(6));
await page.addScriptTag({ content: `(() => {
  const G = window.__game, T = window.__THREE, X = window.__xr;
  window.walkable = () => { const p = { x: G.xr.head.x, z: G.xr.head.z }, k = (i, j) => i * 1000 + j, seen = new Set(), q = [[Math.round(p.x * 10), Math.round(p.z * 10)]]; seen.add(k(...q[0]));
      while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]) { const x = i + a, z = j + b; if (!seen.has(k(x, z)) && Math.abs(x) < 250 && Math.abs(z) < 250 && G.nav.free(x / 10, z / 10)) { seen.add(k(x, z)); q.push([x, z]); } } }
      return (x, z) => seen.has(k(Math.round(x * 10), Math.round(z * 10))) && G.nav.free(x, z); };
  window.kind = id => (G.ix.items.has(id) ? 'item' : G.ix.movers.has(id) ? 'mover' : G.ix.buttons.has(id) ? 'button' : 'socket');
  // Floor that can be reached on foot from here, so that being inside a cell means something.
  const flood = () => { const h = G.xr.head, seen = new Set(), k = (i, j) => i * 1000 + j, q = [[Math.round(h.x * 10), Math.round(h.z * 10)]]; seen.add(k(...q[0])); while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]) { const x = i + a, z = j + b; if (!seen.has(k(x, z)) && Math.abs(x) < 250 && Math.abs(z) < 250 && G.nav.free(x / 10, z / 10)) { seen.add(k(x, z)); q.push([x, z]); } } } return seen; };
  // Stand within arm's reach of a thing, where a person could stand and see it. An arm is 75 cm from the shoulder.
  window.near = async (id, touch = true) => { const p = at(id), f = flood(), c = []; for (let r = 0.45; r < 1.6; r += 0.1) for (let a = 0; a < 6.28; a += 0.26) { const x = Math.round((p.x + Math.cos(a) * r) * 10) / 10, z = Math.round((p.z + Math.sin(a) * r) * 10) / 10; if (!f.has(Math.round(x * 10) * 1000 + Math.round(z * 10))) continue; const o = new T.Vector3(x, 1.5, z), v = p.clone().sub(o), l = v.length(), arm = p.distanceTo(new T.Vector3(x, 1.35, z)); const clear = G.ix.physics.sight(o, v.clone().normalize(), l + 0.1) > l - 0.12; c.push([arm + (clear ? 0 : 3) + Math.abs(r - 0.5) * 0.3, x, z, arm, clear]); }
    c.sort((a, b) => a[0] - b[0]); return c.slice(0, 6); };
  // Hands come in before the feet move.
  window.go = async (id, c) => { const p = at(id), m = new T.Vector3(0, 0, -1).applyQuaternion(G.xr.rig.quaternion); for (const q of ['left', 'right']) if (H(q).active && H(q).dir.y < 0.6) await back(q, m); G.xr.placeAt(c[1], c[2], Math.atan2(-(p.x - c[1]), -(p.z - c[2]))); await fr(3); return new T.Vector3(p.x - c[1], 0, p.z - c[2]).normalize(); };
  // Put a hand on a thing. True when the game says the hand is on that thing.
  window.lay = async (id, s = 'right') => { const list = await near(id); let got = 'nowhere to stand'; for (const c of list) { const d = await go(id, c), p = at(id); for (const v of [d.clone().add(new T.Vector3(0, -0.35, 0)), d.clone().add(new T.Vector3(0, -1.4, 0)), d.clone(), p.clone().sub(G.xr.head)]) { v.normalize(); await pose(s, p.clone().addScaledVector(v, -0.03), v); got = H(s).hover?.id ?? 'nothing'; if (got === id) return { ok: true, arm: +c[3].toFixed(2) }; } }
    // Out of reach of the hand: point at it instead, as the game allows.
    for (const c of list) { await go(id, c); const p = at(id), o = G.xr.head.add(new T.Vector3(0, -0.25, 0)), v = p.clone().sub(o).normalize(); await pose(s, o.addScaledVector(v, 0.25), v); if (H(s).hover?.id === id) return { ok: true, pointed: true }; } return { ok: false, got }; };
  // Hand back to the chest, as a person does between two things.
  window.back = async (s, v) => { await pose(s, G.xr.head.add(new T.Vector3(0, -0.5, 0)).addScaledVector(new T.Vector3(v.x, 0, v.z).normalize(), 0.03), new T.Vector3(v.x * 0.4, 1, v.z * 0.4).normalize()); };
  window.grip = async (s, on) => { X.controllers[s].updateButtonValue('squeeze', on ? 1 : 0); await fr(3); };
  window.tapOn = async (id, s) => { const r = await lay(id, s); if (!r.ok) return r; await grip(s, true); await grip(s, false); await secs(0.05); return r; };
  window.pressOn = async (id, n, s) => { const seen = []; const list = await near(id); if (!list.length) return { ok: false, got: 'nowhere to stand' }; const b = G.ix.buttons.get(id); let count = 0; const f0 = G.ix.fire; G.ix.fire = function (x, h) { if (x === b) count++; else seen.push(x.id); return f0.call(this, x, h); };
    try { for (const c of list) { const d = await go(id, c); for (const drop of [-0.5, -1.6, 0, 0.5]) { const v = d.clone().add(new T.Vector3(0, drop, 0)).normalize(), p = at(id), sz = b.hits[0].geometry.parameters, mid = [sz.width, sz.height, sz.depth].sort((q, w) => q - w)[1] / 2, far = 0.12 + mid; if (G.ix.physics.sight(p.clone().addScaledVector(v, -far), v, far, true) < far - mid - 0.05) continue; await back(s, v); await pose(s, p.clone().addScaledVector(v, -far), v, 'tip'); seen.length = 0; count = 0; await shift(s, v, far); if (!count) { await shift(s, v, -far); continue; } await shift(s, v, -far); for (let i = 1; i < n; i++) { await shift(s, v, far); await shift(s, v, -far); } return { ok: count === n && !seen.length, got: count + ' presses' + (seen.length ? ', also hit ' + [...new Set(seen)] : '') }; } }
      // Not reachable with a finger: point and pull the trigger.
      for (const c of list) { await go(id, c); const p = at(id), o = G.xr.head.add(new T.Vector3(0, -0.25, 0)), v = p.clone().sub(o).normalize(); await pose(s, o.addScaledVector(v, 0.2), v); if (H(s).hover === b) { count = 0; for (let i = 0; i < n; i++) { await trigger(s, true); await trigger(s, false); } return { ok: count === n, pointed: true, got: count }; } }
      return { ok: false, got: 'could not touch or point' }; } finally { G.ix.fire = f0; } };
  // Carry what is in the hand to a place that takes it, and push it in.
  window.bringTo = async (id, s) => { const it = H(s).held, n0 = G.engine.done.size, k = G.ix.sockets.get(id), put0 = k.place; let tried = false; k.place = (...a) => { tried = true; return put0(...a); }; try { return await bring2(id, s, it, n0, () => tried); } finally { k.place = put0; await back(s, new T.Vector3(0, -0.4, -1).applyQuaternion(G.xr.rig.quaternion)); } };
  const bring2 = async (id, s, it, n0, tried) => { for (const c of await near(id)) { const d = await go(id, c); for (const drop of [-0.35, -1.4, 0, 0.4]) { if (H(s).held !== it) return { ok: true }; const v = d.clone().add(new T.Vector3(0, drop, 0)).normalize(); await pose(s, at(id).addScaledVector(v, -0.3), v); await fr(3); for (const off of [0, 1]) { if (H(s).held !== it) break; const w = at(id).clone(); await pose(s, w, v); await secs(0.25); if (H(s).held === it && off === 0) { const e = it.obj.getWorldPosition(new T.Vector3()).sub(at(id)); await pose(s, w.sub(e), v); await secs(0.25); } } if (tried() || H(s).held !== it || G.engine.done.size > n0) return { ok: true }; } } return { ok: false, got: 'would not go in' }; };
})();` });
const heldId = () => E(() => H('right').held?.id ?? null);
const drop = async () => { if (await heldId()) await E(async () => { await back('right', new __THREE.Vector3(0, -0.4, -1).applyQuaternion(__game.xr.rig.quaternion)); await grip('right', false); await fr(3); }); };
let where = null, pointed = [];
const note = (id, r) => { if (r?.pointed) pointed.push(id); return r; };
const x = {
  vr: true, E, check,
  step: s => E(s => secs(s), s), has: f => E(f => __game.engine.has(f), f), done: a => E(a => __game.engine.done.has(a), a), snap: async () => {},
  did: async (a, w) => { const ok = await E(a => __game.engine.done.has(a), a); check(ok, w ?? a); return ok; },
  press: async k => { if (k === 'KeyG') return drop(); if (k === 'KeyQ') return x.stow(); },
  stow: async () => { await E(async () => { const h = H('right'); if (h.held && !__game.ix.stash(h.held)) __game.ix.release(h); await grip('right', false); }); },
  face: async id => ({ ok: await E(async id => { const c = (await near(id))[0]; if (!c) return false; const d = await go(id, c), v = d.add(new __THREE.Vector3(0, -0.9, 0)).normalize(); window.tele = { v }; await pose('right', at(id).addScaledVector(v, -0.14), v, 'tip'); return true; }, id) }),
  down: () => E(() => shift('right', tele.v, 0.14)), up: () => E(() => shift('right', tele.v, -0.14)),
  use: async (id, n = 1) => {
    if (!n) return { ok: true };
    const k = await E(id => kind(id), id), h = await heldId();
    if (k === 'socket' && !h) return { ok: true }; // it went in by itself on the way
    if (k === 'socket') { const r = note(id, await E(id => bringTo(id, 'right'), id)); if (!r.ok && h) x.refused = id; if (!(await heldId())) await E(() => grip('right', false)); return r; }
    if (k === 'item') { if (h) await drop(); const r = note(id, await E(id => lay(id, 'right'), id)); check(r.ok, `hand on ${id}${r.ok ? '' : ` (${r.got})`}`); await E(() => grip('right', true)); return r; }
    const s = h ? 'left' : 'right'; const r = note(id, await E(([id, n, s, k]) => (k === 'button' ? pressOn(id, n, s) : tapOn(id, s)), [id, n, s, k])); check(r.ok, `${k === 'button' ? `press ${id}${n > 1 ? ` x${n}` : ''}` : `open or try ${id}`}${r.ok ? '' : ` (${r.got})`}`); return r;
  },
  take: async (id, keep = true) => { await x.use(id); check(await E(i => H('right').held?.id === i || __game.ix.items.get(i).state === 'used', id), `took ${id}`); if (keep) await x.stow(); },
  // Taking from the belt: the tray is opened and the grip closed on the item. The slot itself is tested in xrtest.
  hold: async id => { if (await heldId() === id) return; if (await E(i => __game.ix.items.get(i).slot, id) >= 0) await E(async i => { if (H('right').held) __game.ix.release(H('right')); await grip('right', false); await back('right', new __THREE.Vector3(0, 0.6, -1).applyQuaternion(__game.xr.rig.quaternion)); await grip('right', true); if (H('right').drag) await grip('right', false); __game.ix.grab(H('right'), __game.ix.items.get(i)); await fr(3); }, id); else await x.use(id); await x.step(0.2); check(await E(i => H('right').held?.id === i || __game.ix.items.get(i).state === 'used', id), `holding ${id}`); },
  walk: async (ax, az, bx, bz, s = 2) => { check(await E(([a, b]) => __game.nav.free(a, b), [ax, az]), `can stand at ${ax}, ${az}`); await E(async ([ax, az, bx, bz, s]) => { const yaw = Math.atan2(-(bx - ax), -(bz - az)), l = Math.hypot(bx - ax, bz - az), n = Math.ceil(s * 1.6 / 0.2); let px = ax, pz = az; for (let i = 0; i <= n; i++) { const t = Math.min(1, i * 0.2 / l), qx = ax + (bx - ax) * t, qz = az + (bz - az) * t; if (!__game.nav.free(qx, qz)) break; px = qx; pz = qz; __game.xr.placeAt(px, pz, yaw); await fr(1); await secs(0.1); if (__game.phase !== 'play') break; } }, [ax, az, bx, bz, s]); },
  aim: async (p, from) => { where = p; await E(async ([p, f]) => { const T = __THREE, h = __game.xr.head; __game.xr.placeAt(f ? f[0] : h.x, f ? f[1] : h.z, Math.atan2(-(p[0] - (f ? f[0] : h.x)), -(p[2] - (f ? f[1] : h.z)))); await fr(2); const o = __game.xr.head.add(new T.Vector3(0.1, -0.2, 0)), to = new T.Vector3(...p); for (let i = 0; i < 3; i++) { const v = to.clone().sub(o).normalize(); await pose('right', o.clone().addScaledVector(v, 0.3), v); } }, [p, from ?? null]); await x.step(0.2); },
  // With something in the hand that can be thrown: throw it. Otherwise pull the trigger.
  click: async () => E(async p => {
    const T = __THREE, h = H('right'), it = h.held; if (!it?.o || !it.throws) { await trigger('right', true); await trigger('right', false); return; }
    const from = h.pos.clone(), to = new T.Vector3(...p), flat = Math.hypot(to.x - from.x, to.z - from.z), sp = 4.2 / 1.35, dir = to.clone().sub(from).setY(0).normalize(); const vx = 4.2, t = flat / vx, vy = (to.y - from.y + 4.9 * t * t) / t; void sp; const v = dir.multiplyScalar(vx).setY(vy).multiplyScalar(1 / 1.35);
    // Swing the arm at that speed for a few frames of game time, then open the hand.
    const G = __game, real = h.track.bind(h); G.ix.update = ((u) => function (dt, hands) { return u.call(this, dt, hands); })(G.ix.update); h.velocity.copy(v); h.track = () => { h.velocity.copy(v); }; await grip('right', false); h.track = real; }, where),
  egg: async (id, act) => { if (act) await act(); await x.use('egg.' + id); await x.step(0.3); check(await E(([r, i]) => (JSON.parse(localStorage.getItem('blackbox.profile') ?? '{}').eggs?.[r] ?? []).includes(i), [room, id]), `secret found: ${id}`); await x.step(2.6); await x.stow(); },
};
if (process.env.LOG) await E(() => { const G = __game; const sc = G.ix.sockets.get('scale'); if (sc) { const p = sc.place; sc.place = (i, h) => { fired.push('SCALE<' + i.id + (h.clear ? '' : ' unclear')); return p(i, h); }; const gr = G.ix.grab.bind(G.ix); G.ix.grab = (h, i) => { fired.push('GRAB ' + i.id); return gr(h, i); }; const rl = G.ix.release.bind(G.ix); G.ix.release = (h, t) => { fired.push('LET ' + h.held?.id); return rl(h, t); }; } const f = G.ix.fire; window.fired = []; G.ix.fire = function (b, h) { fired.push(b.id); return f.call(this, b, h); }; });
const P = PLAYS[room];
try { await x.step(1); await P.common?.(x); await P[route](x); } catch (e) { check(false, 'the script ran to the end: ' + e.message.split('\n')[0]); }
check(await E(() => __game.phase === 'ending' || __game.phase === 'done'), 'the way out worked in the headset'); await x.step(12); check(await E(() => __game.phase === 'done' && __game.inXR), 'end card, still in the headset');
if (process.env.LOG && room === 'funhouse') console.log('pan', await E(() => [__game.onPan.map(i => i.id + ':' + i.state), ...__game.ix.items.values()].map(i => (i.id ? i.id + ' ' + i.state + ' ' + i.obj.getWorldPosition(new __THREE.Vector3()).toArray().map(v => v.toFixed(1)) : i)).join(' | ')));
if (process.env.LOG) console.log('pressed:', (await E(() => fired)).join(' '));
check(!g.errors.length, 'no errors' + (g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : '')); await g.close(); console.log(`${room}/${route} in VR, ${((Date.now() - t0) / 1000).toFixed(0)} s. Pointed at from a distance, not touched: ${[...new Set(pointed)].join(' ') || 'nothing'}`); finish();
