// Plays Room 614 inside an emulated Meta Quest 3 (IWER): controllers for the whole escape, then tracked hands.
// This proves the VR code paths work. It says nothing about comfort or frame rate on a real headset.
// node tools/xrtest.mjs [--hands | --tour] [--shots dir]
// --tour starts in the arcade and visits every room in one headset session, never leaving VR.
import { resolve } from 'node:path';
import { check, finish, open } from './lib.mjs';
const args = process.argv.slice(2), hands = args.includes('--hands'), tour = args.includes('--tour'), sa = args.indexOf('--shots'), shots = sa >= 0 ? args[sa + 1] : null;
const g = await open(tour ? 5332 + (parseInt(args[args.indexOf('--tour') + 1]) || 0) : // so that parts can run side by side
   hands ? 5331 : 5330, { query: tour ? '' : '&room=room614', size: shots ? [1100, 620] : [240, 140], init: async page => {
  await page.addInitScript({ path: resolve(import.meta.dirname, '../node_modules/iwer/build/iwer.min.js') });
  await page.addInitScript(() => { const d = new IWER.XRDevice(IWER.metaQuest3); d.stereoEnabled = false; d.installRuntime({ forceInstall: true }); d.position.set(0, 1.62, 0); window.__xr = d; });
  if (tour) await page.addInitScript(() => { if (!localStorage.getItem('blackbox.profile')) localStorage.setItem('blackbox.profile', JSON.stringify({ eggs: {}, records: ['room614', 'western', 'tech', 'funhouse', 'train', 'ward'].map(room => ({ when: '', seconds: 700, hints: 1, ending: 'x', seed: null, room, difficulty: 'medium', free: false })) })); });
} }), { page } = g, E = (f, a) => page.evaluate(f, a), snap = async n => { if (shots) await E(async () => { window.wantFrame = true; await window.fr(4); }); if (shots) { await page.screenshot({ path: `${shots}/${n}.png` }); await E(() => { window.wantFrame = false; }); } };
await page.addScriptTag({ content: `
  let G, frames = 0; const T = window.__THREE, X = window.__xr; window.hook = () => { if (G === window.__game) return; G = window.__game; const up = G.update.bind(G); G.update = dt => { frames++; up(dt); }; }; window.hook();
  // Software drawing is the slow part: draw one frame in 40 (or on request) and only update poses on the rest.
  const R0 = G.r, draw = R0.render.bind(R0); window.wantFrame = false; R0.render = (s, c) => { if (!R0.xr.isPresenting || window.wantFrame || frames % 40 === 0) { draw(s, c); } else { s.updateMatrixWorld(); G.r.xr.updateCamera(c); } };
  window.fr = n => new Promise(r => { const to = frames + n, t0 = performance.now(), f = () => (frames >= to || performance.now() - t0 > 20000 ? r() : setTimeout(f, 2)); f(); });
  window.secs = async s => { for (let i = 0; i < s * 60; i++) { G.update(1 / 60); } await fr(2); };
  window.dev = s => (X.primaryInputMode === 'hand' ? X.hands[s] : X.controllers[s]);
  window.H = s => G.xr.hands[s === 'left' ? 0 : 1];
  window.at = id => { const t = G.ix.movers.get(id) || G.ix.items.get(id) || G.ix.buttons.get(id) || G.ix.sockets.get(id), m = t.hits[0]; m.updateWorldMatrix(true, false); return new T.Vector3().setFromMatrixPosition(m.matrixWorld); };
  // Pose a controller in the world: 'part' (pos, tip) ends up at p, pointing along dir.
  window.pose = async (s, p, dir, part = 'pos') => { const d = dev(s), rig = G.xr.rig, q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(), dir, Math.abs(dir.y) > 0.98 ? new T.Vector3(0, 0, -1) : new T.Vector3(0, 1, 0)));
    q.premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert()); d.quaternion.set(q.x, q.y, q.z, q.w); const w = p.clone();
    for (let i = 0; i < 3; i++) { const l = rig.worldToLocal(w.clone()); d.position.set(l.x, l.y, l.z); await fr(2); w.add(p.clone().sub(H(s)[part])); } const l = rig.worldToLocal(w.clone()); d.position.set(l.x, l.y, l.z); await fr(2); };
  // Stand at the nearest free floor that sees the thing. Returns the horizontal direction from the player to it.
  window.stand = async (id, r0 = 0.45) => { const p = at(id); let b = null; for (let r = r0; r < 1.5 && !b; r += 0.08) for (let a = 0; a < 6.28; a += 0.2) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, o = new T.Vector3(x, 1.5, z), v = p.clone().sub(o); if (G.nav.free(x, z) && (G.id !== 'room614' || (x > -3 && x < 3.1 && z > -2.6 && z < 8)) && G.ix.physics.sight(o, v.clone().normalize(), v.length() + 0.1) > v.length() - 0.1) { b = [x, z]; break; } }
    if (!b) return null; G.xr.placeAt(b[0], b[1], Math.atan2(-(p.x - b[0]), -(p.z - b[1]))); await fr(3); return new T.Vector3(p.x - b[0], 0, p.z - b[1]).normalize(); };
  window.hold = async (s, on) => { if (X.primaryInputMode === 'hand') X.hands[s].updatePinchValue(on ? 1 : 0); else X.controllers[s].updateButtonValue('squeeze', on ? 1 : 0); await fr(4); };
  window.trigger = async (s, on) => { X.controllers[s].updateButtonValue('trigger', on ? 1 : 0); await fr(3); };
  // Aim the right controller at a line of the floating menu and pull the trigger.
  window.choose = async label => { const h = G.hud, m = h.panelMesh.m; for (let i = 0; i < 40 && !(m.visible && h.rowsAt.length); i++) await fr(2); await fr(6); const k = h.menu ? h.menu.rows.findIndex(r => r.label.startsWith(label)) : -1; if (k < 0) return 'no line: ' + label; const y = (h.rowsAt[k][0] + h.rowsAt[k][1]) / 2, s = m.geometry.parameters, p = m.localToWorld(new T.Vector3(0, (0.5 - y) * s.height, 0)), o = G.xr.head.clone().add(new T.Vector3(0, -0.35, 0)); const d = p.clone().sub(o); o.addScaledVector(d, 0.2); await pose('right', o, p.clone().sub(o).normalize()); await trigger('right', true); await trigger('right', false); return 'ok'; };
  window.reach = async (id, s = 'right') => { const d = await stand(id); if (!d) return false; await pose(s, at(id), d.clone().add(new T.Vector3(0, -0.35, 0)).normalize()); return H(s).hover?.id ?? 'nothing'; };
  // Line the finger up well clear of the panel, then move straight in and straight out, as a person would.
  window.shift = async (s, v, m) => { const d = dev(s), k = v.clone().applyQuaternion(G.xr.rig.getWorldQuaternion(new T.Quaternion()).invert()).multiplyScalar(m); d.position.set(d.position.x + k.x, d.position.y + k.y, d.position.z + k.z); await fr(3); };
  window.poke = async (id, n = 1, s = 'right') => { const d = await stand(id); if (!d) return 0; const v = d.clone().add(new T.Vector3(0, -0.5, 0)).normalize(); await pose(s, at(id).addScaledVector(v, -0.24), v, 'tip'); for (let i = 0; i < n; i++) { await shift(s, v, 0.24); await shift(s, v, -0.24); } return n; };
` });
const has = f => E(x => window.__game.engine.has(x), f), held = s => E(x => window.H(x).held?.id ?? null, s), D = await E(() => ({ ...(window.__game.data ?? {}), code: window.__game.data?.code }));
check(await page.locator('text=Enter VR').count() === 1, 'the menu offers VR when a headset is present');
await page.click('text=Enter VR'); await page.waitForFunction(() => window.__game.inXR, null, { timeout: 25000 }); await E(() => window.fr(8)); await snap('xr-card');
{ const c = await E(l => window.choose(l), tour ? 'Come in' : 'Begin'); check(c === 'ok', `trigger picks a line on the floating card (${c})`); } await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 25000 }); await E(() => window.fr(6));
check(await E(() => { const h = window.__game.xr.head; return Math.abs(h.y - 1.62) < 0.05 && window.__game.nav.free(h.x, h.z); }), 'starts standing on free floor at real height'); await snap('xr-start');

if (tour) {
  const to = async id => { await page.waitForFunction(r => window.__game.id === r && !window.__app.busy, id, { timeout: 40000 }).catch(() => {}); await E(() => window.hook()); await E(() => window.fr(10)); check(await E(r => window.__game.id === r && window.__game.inXR && window.__app.r.xr.isPresenting, id), `in ${id}, still in the headset`); };
  const PICK = { room614: 'note', western: 'slat', tech: 'memo', funhouse: 'cake', train: 'news', ward: 'torch' }, only = args.find(a => /^\d+-\d+$/.test(a))?.split('-').map(Number) ?? [0, 5];
  for (const [i, [id, item]] of Object.entries(PICK).entries()) { if (i < only[0] || i > only[1]) continue;
    await E(n => window.poke('start' + n), i); await to(id); const c = await E(() => window.choose('Begin')); check(c === 'ok', `${id}: the card is in front of you (${c})`); await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 15000 }); await E(() => window.fr(8));
    check(await E(() => { const h = window.__game.xr.head; return Math.abs(h.y - 1.62) < 0.06 && window.__game.nav.free(h.x, h.z); }), `${id}: standing on free floor at real height`); await snap('xr-' + id);
    const r = await E(x => window.reach(x), item); await E(() => window.hold('right', true)); check(await held('right') === item, `${id}: grip takes ${item} (${r})`); await E(() => window.hold('right', false));
    await E(async () => { window.__xr.controllers.right.updateButtonValue('a-button', 1); await window.fr(4); window.__xr.controllers.right.updateButtonValue('a-button', 0); await window.fr(4); }); check(await E(() => window.__game.hints.used) === 1, `${id}: A gives a hint`);
    await E(async () => { window.__xr.controllers.right.updateButtonValue('b-button', 1); await window.fr(4); window.__xr.controllers.right.updateButtonValue('b-button', 0); await window.fr(6); }); const b = await E(() => window.choose('Back to the arcade')); check(b === 'ok', `${id}: menu, back to the arcade (${b})`); await to('arcade'); await page.waitForFunction(() => window.__game.phase === 'play', null, { timeout: 15000 }); await E(() => window.fr(6)); }
  check(g.errors.length === 0, 'no errors' + (g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : '')); await g.close(); finish();
} else if (hands) {
  await E(async () => { window.__xr.primaryInputMode = 'hand'; await window.fr(10); });
  check(await E(() => window.H('right').active && !!window.H('right').tip), 'tracked hands are picked up');
  const r = await E(() => window.reach('note')); check(r === 'note', `bare hand can touch the note (${r})`); await E(() => window.hold('right', true)); check(await held('right') === 'note', 'pinch picks it up'); await snap('xr-hand');
  await E(() => window.hold('right', false)); check(await held('right') === null && await E(() => window.__game.ix.items.get('note').state === 'world'), 'opening the hand lets go');
  const l0 = await E(() => window.__game.clock); await E(() => window.poke('clockHour')); check(await E(() => window.__game.clock) === (l0 + 60) % 1440, 'a fingertip presses the clock');
  await g.close(); finish();
} else {
  // Movement
  const h0 = await E(() => window.__game.xr.head.toArray());
  await E(async () => { const G = window.__game; G.xr.placeAt(0.6, 0.6, Math.PI * 0.75); await window.fr(3); const h = G.xr.head, d = new window.__THREE.Vector3(0.5, -0.5, 0.7).normalize(); await window.pose('right', h.clone().add(new window.__THREE.Vector3(0.1, -0.4, 0.1)), d); window.__xr.controllers.right.updateAxes('thumbstick', 0, -1); await window.fr(4); window.aimOk = G.xr.aim.ok; }); await snap('xr-teleport');
  await E(async () => { window.p0 = window.__game.xr.head; window.__xr.controllers.right.updateAxes('thumbstick', 0, 0); await window.fr(4); });
  check(await E(() => window.aimOk && window.__game.xr.head.distanceTo(window.p0) > 0.4 && window.__game.nav.free(window.__game.xr.head.x, window.__game.xr.head.z)), 'thumbstick teleports to free floor'); void h0;
  check(await E(async () => { const G = window.__game, y = () => new window.__THREE.Euler().setFromQuaternion(G.cam.getWorldQuaternion(new window.__THREE.Quaternion()), 'YXZ').y, a = y(), p = G.xr.head; window.__xr.controllers.right.updateAxes('thumbstick', 1, 0); await window.fr(4); window.__xr.controllers.right.updateAxes('thumbstick', 0, 0); await window.fr(3); const d = Math.abs(Math.atan2(Math.sin(y() - a), Math.cos(y() - a))); return Math.abs(d - Math.PI / 6) < 0.01 && G.xr.head.distanceTo(p) < 0.02; }), 'snap turn is 30 degrees around the head');
  const take = async (id, stow = true) => { const r = await E(x => window.reach(x), id); await E(() => window.hold('right', true)); const ok = await held('right') === id; check(ok, `grip takes ${id}${ok ? '' : ` (touching ${r})`}`); if (stow) { await E(async () => { const G = window.__game, i = window.H('right').held; if (i) G.ix.stash(i); await window.hold('right', false); }); } };
  const fromBelt = async id => { await E(async x => { const G = window.__game; window.H('right').held && G.ix.release(window.H('right')); await window.hold('right', false); G.ix.grab(window.H('right'), G.ix.items.get(x)); window.__xr.controllers.right.updateButtonValue('squeeze', 1); await window.fr(4); }, id); check(await held('right') === id, `holding ${id}`); };
  const bring = async id => { await E(async x => { await window.reach(x); await window.fr(8); }, id); }, drop = () => E(() => window.hold('right', false));
  // Phone
  await take('handset', false); check(await has('know:reservation'), 'P1 telephone answered'); await drop(); check(await E(() => window.__game.ix.items.get('handset').state === 'home'), 'handset returns to its cradle');
  await take('reservation', false); check(await has('know:time'), 'P1 reservation read'); await snap('xr-reservation');
  // Belt tray with the real button and a real release over a slot
  await E(async () => { window.__xr.controllers.left.updateButtonValue('x-button', 1); await window.fr(4); window.__xr.controllers.left.updateButtonValue('x-button', 0); await window.fr(40); });
  check(await E(() => window.__game.ix.tray.visible), 'X opens the belt tray'); await snap('xr-tray');
  await E(async () => { const p = window.at('slot3'), G = window.__game, f = p.clone().sub(G.xr.head).setY(-0.1).normalize(); await window.pose('right', p, f); await window.fr(4); await window.hold('right', false); }); check(await E(() => window.__game.ix.slots.some(s => s?.id === 'reservation')), 'letting go over a slot stows the item');
  await E(async () => { window.__xr.controllers.left.updateButtonValue('x-button', 1); await window.fr(4); window.__xr.controllers.left.updateButtonValue('x-button', 0); await window.fr(4); });
  // Clock with a fingertip
  const h24 = D.time.hour % 12 + (D.time.pm ? 12 : 0), want = h24 * 60 + D.time.minute, now = await E(() => window.__game.clock);
  await E(n => window.poke('clockHour', n), (Math.floor(want / 60) - Math.floor(now / 60) + 24) % 24); await E(n => window.poke('clockMinute', n), ((want % 60 - now % 60 + 60) % 60) / 5); await E(() => window.secs(3)); check(await has('open:drawer'), 'P2 clock set by poking its buttons');
  await take('key', false); await bring('suitcaseLock'); await E(() => window.secs(2)); check(await has('open:suitcase'), 'P3 key in the lock opens the suitcase'); await drop();
  await take('uv'); await take('photo'); await take('message');
  await fromBelt('uv'); await E(async () => { const G = window.__game, T = window.__THREE; G.xr.placeAt(-0.25, 4.0, Math.PI / 2); await window.fr(3); for (const m of G.props.symbols) { const c = m.getWorldPosition(new T.Vector3()), o = new T.Vector3(-0.5, 1.35, 4.0); await window.pose('right', o, c.clone().sub(o).normalize()); await window.fr(5); await window.secs(0.8); } }); check(await has('know:order'), 'P4 torch in the hand reveals the mirror'); await snap('xr-mirror');
  await E(async () => { const G = window.__game; G.ix.stash(window.H('right').held); await window.hold('right', false); });
  // Doors and paintings: grab the edge and let go is a tap
  const tap = async id => { const r = await E(x => window.reach(x), id); await E(async () => { await window.hold('right', true); await window.hold('right', false); await window.secs(1.4); }); return r; };
  for (const s of D.order) { const r = await tap('painting.' + s); check(await has('know:number.' + s), `P5 painting of the ${s} swings open (${r})`); }
  await tap('wardrobe0'); await tap('wardrobe1'); await E(async c => { for (const k of c + 'E') await window.poke('safe' + k); await window.secs(1.5); }, D.code); check(await has('open:safe'), 'P6 safe code typed with a fingertip'); await snap('xr-safe');
  await take('keycard'); await take('cassette'); await take('photo2');
  await fromBelt('photo'); await bring('frame'); await E(() => window.secs(2)); check(await has('open:niche'), 'P7 photograph pushed into the frame'); await drop();
  await fromBelt('cassette'); await bring('deck'); await drop(); await E(() => window.poke('play')); await E(() => window.secs(30)); check(await has('tape:done'), 'P7 tape played');
  await fromBelt('keycard'); await bring('reader'); await E(() => window.secs(1)); check(await has('open:exit'), 'P8 card held to the reader'); await drop();
  await tap('exit'); await E(async () => { window.__game.xr.placeAt(2.2, 6.9, -Math.PI / 2); await window.fr(4); await window.secs(10); }); check(await has('escaped'), 'P8 out in the hallway'); await snap('xr-hall');
  // Pause panel and leaving VR
  await E(async () => { window.__xr.controllers.right.updateButtonValue('b-button', 1); await window.fr(4); window.__xr.controllers.right.updateButtonValue('b-button', 0); await window.fr(6); }); check(await E(() => window.__game.paused), 'B pauses'); await snap('xr-menu');
  await E(async () => { await window.__xr.activeSession.end(); await new Promise(r => setTimeout(r, 500)); }); check(await E(() => !window.__game.inXR), 'leaving VR returns to the desktop view');
  check(g.errors.length === 0, 'no errors' + (g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : '')); await g.close(); finish();
}
