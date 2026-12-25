// Sets off everything a room can do by itself and checks that it is seen or heard, ends, and leaves the room as it was.
// node tools/show.mjs <room> [--shots dir]      node tools/show.mjs sounds: measures the generated sounds
import { check, drive, finish, open } from './lib.mjs';
const args = process.argv.slice(2), sa = args.indexOf('--shots'), shots = sa >= 0 ? args.splice(sa, 2)[1] : null, room = args[0];
const g = await open(5900 + [...room].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 97, 0), { query: '&room=' + (room === 'sounds' ? 'western' : room), size: shots ? [960, 560] : [320, 200] }), { page } = g, E = (f, a) => page.evaluate(f, a), D = await drive(page, { draw: !!shots });
await page.click('text=/^Begin/'); await page.waitForFunction(() => __game.phase === 'play', null, { timeout: 20000 }); await E(() => { const v = document.getElementById('view'); Object.defineProperty(document, 'pointerLockElement', { get: () => v, configurable: true }); __game.pause(false); const a = __game.audio, p = a.play.bind(a); window.heard = []; a.play = (n, ...r) => { window.heard.push(n); return p(n, ...r); }; });
if (room === 'sounds') {
  const R = await E(() => { const a = __game.audio, out = []; for (const n of ['slam', 'giggle', 'rimshot', 'cheer', 'alarm', 'rush', 'hammer', 'm.drive', 'm.twang', 'm.dread']) { const d = a.sound(n).getChannelData(0); let pk = 0, sq = 0, bad = 0; for (const v of d) { if (!Number.isFinite(v)) bad++; pk = Math.max(pk, Math.abs(v)); sq += v * v; } let step = 0; for (let i = 1; i < d.length; i++) step = Math.max(step, Math.abs(d[i] - d[i - 1])); out.push({ n, pk, rms: Math.sqrt(sq / d.length), bad, seam: Math.abs(d[0] - d[d.length - 1]), step }); } return out; });
  for (const r of R) check(!r.bad && r.pk > 0.1 && r.pk < 1.9 && r.rms > 0.01 && (!r.n.startsWith('m.') || r.seam <= r.step + 0.02), `${r.n}: peak ${r.pk.toFixed(2)}, average ${r.rms.toFixed(3)}${r.n.startsWith('m.') ? `, seam ${r.seam.toFixed(3)}` : ''}`);
  await g.close(); finish();
} else {
  // Left alone, the room acts by itself, and not while somebody is talking.
  await D.step(1); let first = 0; for (let t = 0; t < 110 && !first; t += 2) { await D.step(2); if (await E(() => __game.show.fired.size)) first = t; } check(first > 0, `left alone, the room does something by itself (after about ${first} s)`);
  if (room === 'western' || room === 'train' || room === 'ward' || room === 'tech') check(await E(() => heard.some(n => n.startsWith('m.'))), 'tension music is playing');
  if (room === 'ward') { await E(() => { __game.engine.restore(['take.torch']); __game.awake = true; __game.matronTo(3.3, 1.35); }); }
  if (room === 'tech') await E(() => { __game.engine.restore(['take.red', 'plug.red', 'take.yellow', 'plug.yellow', 'take.blue', 'plug.blue', 'power.on']); });
  if (room === 'train') await E(() => { __game.engine.restore(['call.answer']); });
  await D.step(9); const ids = await E(() => __game.beats().map(b => b.id));
  for (const id of ids) {
    const r = await E(id => { const G = __game; if (id === 'slabs') { G.engine.restore(['morgue.open']); G.pos.set(1.7, 0, -4.2); } if ('grace' in G) G.grace = 9; G.hud.clearCaptions(); window.heard = []; const b = G.beats().find(x => x.id === id), fits = b.when?.() ?? true; if (fits) G.show.fire(b); return fits; }, id); if (!r) { check(false, `${id}: conditions can be met`); continue; }
    let said = '', dark = 1; for (let t = 0; t < 12; t += 0.5) { await D.step(0.5); if (shots && t === 2) { await D.step(0.02, true); await page.screenshot({ path: `${shots}/${room}-${id}-a.png` }); } if (shots && t === 3.5) { await D.step(0.02, true); await page.screenshot({ path: `${shots}/${room}-${id}-b.png` }); } const q = await E(() => ({ c: document.getElementById('cap').classList.contains('on') ? document.getElementById('cap').innerText : '', p: __game.place?.power ?? 1 })); said ||= q.c; dark = Math.min(dark, q.p); if (id === 'power' && t === 3) check(await E(() => { const m = __game.matron.position, p = __game.pos; return Math.hypot(m.x - p.x, m.z - p.z) < 2.6; }), 'the nurse is right there when the light comes back'); }
    const end = await E(() => ({ h: heard.length, p: __game.place?.power ?? 1, ok: __game.phase === 'play' })); check((said || id === 'weed' || id === 'power' || id === 'thunder') && end.h > 0 && end.p > 0.98 && end.ok, `${id}: ${end.h} sounds${dark < 0.2 ? ', lights out and back' : ''}, "${said.replace(/\s+/g, ' ').slice(0, 70)}"`);
  }
  if (room === 'western') {
    check(await E(() => /Noon in/.test(document.getElementById('stat').innerText)), 'the clock to noon shows'); await E(() => { __game.used = __game.total - 61; }); await D.step(2); check(await E(() => /One minute/.test(document.body.innerText)), 'one minute is called'); await D.step(62); check(await E(() => __game.phase === 'play' && __game.excuses === 1 && __game.left > 200), 'noon comes, and somebody forgot the rope');
    await E(() => { __game.difficulty = 'hard'; __game.used = __game.total - 1; }); await D.step(5); check(await E(() => __game.phase === 'done' && /NOON/.test(document.getElementById('menu').innerText)), 'on hard, noon is noon');
  }
  if (room === 'ward') { await E(() => { const G = __game; G.engine.restore(['morgue.open', 'slab.open', 'take.fuse', 'fuse.place']); G.pos.set(3.4, 0, 0.8); G.desktop.yaw = -Math.PI / 2; G.matronTo(-2.4, 0.9); G.grace = 9; G.engine.perform('lift.call'); }); const d = () => E(() => { const m = __game.matron.position, p = __game.pos; return Math.hypot(m.x - p.x, m.z - p.z); }), a = await d(); await D.step(2); const b = await d(); check(b < a - 1.5 && b > 1.5, `while the lift climbs she comes for you (${a.toFixed(1)} m to ${b.toFixed(1)} m)`); await D.step(9); check(await E(() => __game.liftGo && __game.phase === 'play'), 'and the lift arrives all the same'); }
  check(!g.errors.length, 'no errors in the console' + (g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : '')); await g.close(); finish();
}
