// Opens everything that opens, stands all over the room and looks for places where the picture is simply missing.
// node tools/holes.mjs <room> [dir]     saves the worst views when a folder is given
import { writeFileSync } from 'node:fs';
import { check, drive, finish, open } from './lib.mjs';
const [room, dir] = process.argv.slice(2).filter(a => !/^[012]$/.test(a)), g = await open(6100 + [...room].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 97, 0), { query: '&room=' + room, size: [240, 150] }), { page } = g;
await page.click('text=/^Begin/'); await page.waitForFunction(() => __game.phase === 'play', null, { timeout: 20000 }); await drive(page);
const E = (f, a) => page.evaluate(f, a);
const FLOOR = Number(process.argv.slice(2).find(a => /^[012]$/.test(a)) ?? 0), hotel = room === 'hotel';
if (hotel) await E(([f, all]) => { const G = __game; for (const k of ['open:613', 'open:desk', 'steam:off', ...(all ? ['open:zero'] : [])]) G.engine.facts.add(k); G.grace = 1e6; for (let i = 0; i < 540; i++) G.update(1 / 60); G.after = () => {}; G.mode = 'away'; G.spawnT = -1; G.stamps = 0; G.stale = [true, true, true]; G.floor = f; G.mover('wardrobe').set(1.2, true); G.desktop.pos.set([-3, 7, 7][f], 0, [0, 16, -16][f]); G.last.copy(G.desktop.pos); for (let i = 0; i < 10; i++) G.update(1 / 60); G.mode = 'away'; G.spawnT = -1; }, [FLOOR, true]);
const out = await page.evaluate(([X0, X1, Z0, Z1]) => {
  const G = __game, T = __THREE, spots = []; if (G.id === 'western') G.pos.set(0, 0, 0); for (const m of G.ix.movers.values()) if (!/^front/.test(m.id) || G.id !== 'hotel') m.set(m.max, true); /* the hotel's front doors open on the night sky */ for (let i = 0; i < 20; i++) G.update(1 / 60); const ok = walkable(), ray = new T.Raycaster(), seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; }, solid = []; G.scene.updateMatrixWorld(); G.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && seen(o) && o.material?.visible !== false) solid.push(o); });
  // Only places with a floor are places.
  const floor = (x, z) => { ray.set(new T.Vector3(x, 1, z), new T.Vector3(0, -1, 0)); ray.far = 1.3; return ray.intersectObjects(solid, false).some(h => h.point.y < 0.05); };
  for (let x = X0; x < X1; x += 0.8) for (let z = Z0; z < Z1; z += 0.8) if (ok(x, z) && floor(x, z)) spots.push([x, z]);
  while (spots.length > 26) spots.splice(Math.floor(spots.length / 2 + Math.sin(spots.length) * spots.length / 2.1), 1);
  G.scene.background = new T.Color('#ff00ff'); G.scene.fog = null; const gl = G.r.getContext(), w = G.r.domElement.width, h = G.r.domElement.height, px = new Uint8Array(w * h * 4), cam = new T.PerspectiveCamera(80, w / h, 0.03, 200), res = []; G.r.toneMapping = T.NoToneMapping; G.scene.updateMatrixWorld();
  for (const [x, z] of spots) { G.desktop.pos.set(x, 0, z); G.pos.set(x, 0, z); G.update(1 / 60); G.scene.background = new T.Color('#ff00ff'); G.scene.updateMatrixWorld(); for (let a = 0; a < 6; a++) for (const pitch of a % 2 ? [-0.5] : [0.35]) { cam.position.set(x, 1.6, z); cam.rotation.set(pitch, a * 1.047, 0, 'YXZ'); cam.updateMatrixWorld(); __app.dark(0); G.r.render(G.scene, cam); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 235 && px[i + 1] < 25 && px[i + 2] > 235) n++; const f = n / (w * h); if (f > 0.002) res.push({ f, x, z, a, pitch, pic: G.r.domElement.toDataURL('image/png') }); } }
  return { n: spots.length, res: res.sort((p, q) => q.f - p.f).slice(0, 4), count: res.length };
}, hotel ? [-14, 9, [-7, 9, -25][FLOOR], [7, 25, -9][FLOOR]] : [-6, 9, -7, 8]);
if (dir) out.res.forEach((r, i) => writeFileSync(`${dir}/hole-${room}-${i}.png`, Buffer.from(r.pic.split(',')[1], 'base64')));
check(!out.count, `${room}: nothing missing from ${out.n} spots, 6 ways each${out.count ? `: ${out.count} views with holes, worst ${(out.res[0].f * 100).toFixed(1)}% at ${out.res.map(r => [r.x, r.z, r.a].map(v => +v.toFixed(1))).join(' | ')}` : ''}`);
await g.close(); finish();
