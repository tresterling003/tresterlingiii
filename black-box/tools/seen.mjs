// "Take: ..." must never be offered for something the player cannot see. Aims at every item from
// everywhere around it, through whatever is in the way, and for each one the game then offers checks that a line from the eye to the item is really clear of everything drawn.
// Run once with everything shut and once with every door and drawer open. node tools/seen.mjs <room>, or hotel <floor 0-2>
import { check, drive, finish, open } from './lib.mjs';
const room = process.argv[2], g = await open(5400 + [...room].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 199, 0), { query: '&room=' + room, size: [320, 200] }), { page } = g, E = (f, a) => page.evaluate(f, a), D = await drive(page);
await page.click('#menu button'); await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 20000 }); await E(() => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); window.__game.pause(false); }); await D.step(0.5);
const FLOOR = Number(process.argv.slice(2).find(a => /^[012]$/.test(a)) ?? 0), hotel = room === 'hotel';
if (hotel) await E(([f, all]) => { const G = __game; for (const k of ['open:613', 'open:desk', 'steam:off', ...(all ? ['open:zero'] : [])]) G.engine.facts.add(k); G.grace = 1e6; for (let i = 0; i < 540; i++) G.update(1 / 60); G.after = () => {}; G.mode = 'away'; G.spawnT = -1; G.stamps = 0; G.stale = [true, true, true]; G.floor = f; G.mover('wardrobe').set(1.2, true); G.desktop.pos.set([-3, 7, 7][f], 0, [0, 16, -16][f]); G.last.copy(G.desktop.pos); for (let i = 0; i < 10; i++) G.update(1 / 60); G.mode = 'away'; G.spawnT = -1; }, [FLOOR, true]);
const scan = () => E(([X, z0, z1]) => {
  const G = __game, T = __THREE, d = G.desktop, ok = walkable(), seen = {}, bad = {}, shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }, solid = [];
  G.scene.updateMatrixWorld(true); G.scene.traverse(o => { if (!o.isMesh || !shown(o) || !o.geometry?.attributes.position) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.visible === false || m.colorWrite === false || m.transparent || m.opacity < 0.9) return; solid.push(o); });
  const ray = new T.Raycaster(), v = new T.Vector3(), under = (o, r) => { for (let p = o; p; p = p.parent) if (p === r) return true; return false; };
  // Can any part of the item be seen from here?
  const visible = (it, eye) => { const ms = []; it.obj.traverse(o => { if (o.isMesh && shown(o) && o.geometry?.attributes.position && o.material?.visible !== false && o.material?.colorWrite !== false) ms.push(o); }); if (!ms.length) return false;
    for (let k = 0; k < 60; k++) { const m = ms[k % ms.length], p = m.geometry.attributes.position; v.fromBufferAttribute(p, Math.floor(((k * 0.618) % 1) * p.count)).applyMatrix4(m.matrixWorld); const dir = v.clone().sub(eye), l = dir.length(); ray.set(eye, dir.normalize()); ray.far = l - 0.004; const hit = ray.intersectObjects(solid, false).find(h => !under(h.object, it.obj)); if (!hit) return true; } return false; };
  const b = { x: d.pos.x, z: d.pos.z }, h = d.hand, spots = []; for (let x = -X; x < X; x += 0.2) for (let z = z0; z < z1; z += 0.2) if (ok(x, z)) spots.push([x, z]);
  let looks = 0; const home = [], c = new T.Vector3(), t0 = performance.now();
  for (const it of G.ix.items.values()) {
    it.hits[0].updateWorldMatrix(true, false); c.setFromMatrixPosition(it.hits[0].matrixWorld); if (c.z < z0 || c.z > z1) continue; home.push(it.id); const near = spots.filter(q => Math.hypot(q[0] - c.x, q[1] - c.z) < 1.9), st = Math.max(1, near.length / 16);
    for (let i = 0; i < near.length && performance.now() - t0 < 26000; i += st) { const q = near[Math.floor(i)]; for (const e of [1.62, 0.95]) for (let k = 0; k < 9; k++) { const o = k ? 0.12 : 0, w = k * 0.785; h.origin.set(q[0], e, q[1]); h.dir.set(c.x - q[0], c.y - e, c.z - q[1]); const l = h.dir.length(); h.dir.normalize(); const sx = Math.cos(w) * o, sy = Math.sin(w) * o; h.dir.x += -h.dir.z * sx / l; h.dir.z += h.dir.x * sx / l; h.dir.y += sy / l; h.dir.normalize(); h.pos.copy(h.origin); G.ix.find(h); looks++; const t = h.hover; if (!t || G.ix.items.get(t.id) !== t) continue; seen[t.id] = (seen[t.id] ?? 0) + 1; if (seen[t.id] % 2 !== 1 || (bad[t.id]?.length ?? 0) > 9) continue; if (!visible(t, h.origin.clone())) (bad[t.id] ??= []).push([...h.origin.toArray().map(q => +q.toFixed(2)), ...h.dir.toArray().map(q => +q.toFixed(2))]); } }
  }
  d.pos.set(b.x, 0, b.z); h.hover = null; return { cut: performance.now() - t0 >= 26000, spots: spots.length, looks, seen, bad, never: home.filter(i => !seen[i]) };
}, hotel ? [15, [-7, 9, -26][FLOOR], [7, 26, -9][FLOOR]] : [12, -12, 12]);
for (const state of ['shut', 'open']) {
  if (state === 'open') await E(() => { const G = __game; for (const m of G.ix.movers.values()) { m.goal = null; m.set(m.max); m.sync(); } for (let i = 0; i < 6; i++) G.physics?.step?.(1 / 30) ?? G.ix.physics.step(1 / 30); }), await E(() => __game.scene.updateMatrixWorld(true));
  const r = await scan(), n = Object.keys(r.seen).length; console.log(`     ${room}, all ${state}: ${r.spots} places, ${r.looks} looks, offered ${n}, not offered: ${r.never.join(' ')}`);
  for (const [id, l] of Object.entries(r.bad)) console.log(`     ${id}: hidden in ${l.length} of ${r.seen[id]} offers, e.g. from`, JSON.stringify(l[0])); check(!r.cut, `${room}, all ${state}: had time to look at everything`); const blind = Object.keys(r.bad).filter(i => r.bad[i].length > 1 && r.bad[i].length > 0.1 * r.seen[i] / 2); check(!blind.length, `${room}, all ${state}: none of the ${n} things offered is hidden (over one checked look in ten) ${blind.join(' ')}`);
}
await g.close(); finish();
