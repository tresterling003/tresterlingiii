// Can anybody get out of the building? Walks into every wall at random, leaning over it the way a head does in a headset,
// with doors opening and shutting, and checks that there is always a floor below
// (a door sill or the gap at a platform edge is fine). node tools/outside.mjs <room> [floor of the hotel, or s0 s1 s2 for its stairs]
import { check, drive, finish, open } from './lib.mjs';
const [room, fl = '0'] = process.argv.slice(2), g = await open(5600 + [...room + fl].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 97, 0), { query: room === 'arcade' ? '' : room === 'prologue' ? '&shot=1&room=prologue' : '&room=' + room, size: [160, 100] }), { page } = g; await drive(page); if (room !== 'prologue') await page.click(room === 'arcade' ? 'text=Arcade: play' : 'text=/^Begin/'); await page.waitForFunction(r => r === 'prologue' ? __game.id === r : __game.phase === 'play', room, { timeout: 20000 });
const r = await page.evaluate(([fl]) => {
  const G = __game, T = __THREE, nav = G.nav, solid = [], shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; }; for (let i = 0; i < 20; i++) G.update(1 / 60); if (G.id === 'hotel') { G.all = true; G.frame(0, G.cam.getWorldPosition(new T.Vector3())); }
  for (const z of Object.values(G.stage.zones)) z.visible = true; G.scene.updateMatrixWorld(true); G.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && (shown(o) || G.id === 'train') && o.geometry.boundingSphere !== undefined) solid.push(o); }); const ray = new T.Raycaster(), cache = new Map(), Y = (x, z) => nav.height?.(x, z) ?? 0;
  const floor = (x, z) => { const k = Math.round(x * 5) + ',' + Math.round(z * 5); if (!cache.has(k)) { ray.set(new T.Vector3(x, Y(x, z) + 1, z), new T.Vector3(0, -1, 0)); ray.far = 1.4; cache.set(k, ray.intersectObjects(solid, false).length > 0); } return cache.get(k); };
  const home = G.id === 'hotel' ? { 0: [-5.2, 0.35], 1: [0, 20], 2: [-5, -19], s0: [1.8, 1.96], s1: [-4.8, 24.26], s2: [-4.6, -11.14] }[fl] : [G.startAt.x, G.startAt.z], out = []; let steps = 0, seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, t0 = performance.now();
  for (let n = 0; n < 400 && performance.now() - t0 < 35000 && out.length < 8; n++) { const p = { x: home[0], z: home[1] }; nav.safe = null; let a = R() * 6.28;
    if (n % 5 === 0) for (const m of G.ix.movers.values()) m.set(R() < 0.6 ? m.max : 0, true);
    for (let i = 0; i < 1500; i++) { if (R() < 0.02) a += (R() - 0.5) * 3; nav.move(p, Math.cos(a) * 0.04, Math.sin(a) * 0.04); if (R() < 0.1) { const b = R() * 6.28, l = R() * 0.12; p.x += Math.cos(b) * l; p.z += Math.sin(b) * l; } const q = nav.hold?.(p.x, p.z); if (q) { p.x = q.x; p.z = q.z; } steps++; if (i % 5 === 0 && ![[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].some(([a, b]) => floor(p.x + a, p.z + b))) { out.push([+p.x.toFixed(2), +p.z.toFixed(2)]); break; } } }
  return { steps, out, places: cache.size };
}, [fl]);
check(!r.out.length, `${room} ${fl}: ${r.steps} steps over ${r.places} places, never outside ${r.out.length ? 'BUT ' + JSON.stringify(r.out) : ''}`); await g.close(); finish();
