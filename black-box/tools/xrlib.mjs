// An emulated Meta Quest 3 (IWER) with helpers to move the controllers like a person.
import { resolve } from 'node:path';
import { open } from './lib.mjs';
export async function openXR(port, query, { size = [240, 140], unlocked = false } = {}) {
  const g = await open(port, { query, size, init: async page => {
    await page.addInitScript({ path: resolve(import.meta.dirname, '../node_modules/iwer/build/iwer.min.js') });
    await page.addInitScript(() => { const d = new IWER.XRDevice(IWER.metaQuest3); d.stereoEnabled = false; d.installRuntime({ forceInstall: true }); d.position.set(0, 1.62, 0); window.__xr = d; });
    if (unlocked) await page.addInitScript(() => { if (!localStorage.getItem('blackbox.profile')) localStorage.setItem('blackbox.profile', JSON.stringify({ eggs: {}, records: ['room614', 'western', 'tech', 'funhouse', 'train', 'ward'].map(room => ({ when: '', seconds: 700, hints: 1, ending: 'x', seed: null, room, difficulty: 'medium', free: false })) })); });
  } }), { page } = g;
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
    q.premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert()); d.quaternion.set(q.x, q.y, q.z, q.w); const w = p.clone(); if (part === 'tip') w.addScaledVector(dir, -0.16); // the finger is in front of the controller: do not overshoot into things
    for (let i = 0; i < 3; i++) { const l = rig.worldToLocal(w.clone()); d.position.set(l.x, l.y, l.z); await fr(part === 'tip' ? 4 : 2); w.add(p.clone().sub(H(s)[part])); } const l = rig.worldToLocal(w.clone()); d.position.set(l.x, l.y, l.z); await fr(2); };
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
` });  return g;
}
