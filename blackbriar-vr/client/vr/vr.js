// VR for AFTER HOURS: BLACKBRIAR HIGH (WebXR).
// The headset drives its own camera on a rig. Every frame its world pose is copied into the game's normal camera, so all the
// game code that asks "where is the player looking?" keeps working unchanged. Game rules stay in shared/.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LITE, StdMat, PhysMat, liteMat, texFile, getGLB, loadBake, nextBake, bakeOut, breathe } from '../lite.js';
import { DomPanel, PW, PH } from './dompanel.js';

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const Y = new THREE.Vector3(0, 1, 0);
export const VR_DEFAULTS = { turn: 'snap', angle: 45, move: 'stick', dir: 'head', vignette: true, seated: false, lefty: false, soft: false, height: 0 };

// The flat game's cold film grade runs as a post effect; the headset draws directly, so the same colour split is folded into tone mapping.
export function patchGrade() {
  THREE.ShaderChunk.tonemapping_fragment = `#if defined( TONE_MAPPING )
    { float gl = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor.rgb = mix(vec3(gl), gl_FragColor.rgb, 0.86) * mix(vec3(0.86, 0.95, 1.1), vec3(1.04, 1.0, 0.94), smoothstep(0.0, 0.35, gl)); }
    gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
  #endif`;
}

export function createVR(G) { // G: the bridge to main.js (see "VR bridge" there)
  const { renderer, scene, camera, P, settings, saveSettings } = G;
  const opt = Object.assign({}, VR_DEFAULTS, settings.vr || {}); settings.vr = opt;
  const rig = new THREE.Group(), cam = new THREE.PerspectiveCamera(70, 1, 0.03, 120); rig.add(cam); rig.visible = false; rig.userData.noCull = true; scene.add(rig);
  const H = new THREE.Vector3(), HQ = new THREE.Quaternion(), HE = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion();
  const hands = {}; for (const h of ['left', 'right']) hands[h] = { name: h, aim: new THREE.Group(), src: null, ok: false, prev: [], b: [], v: [], ax: [0, 0], pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), quat: new THREE.Quaternion(), grab: false };
  for (const h of Object.values(hands)) { h.aim.visible = false; rig.add(h.aim); }
  const last = { x: 0, z: 0, yaw: 0 }; let session = null, ready = false, anchor = null, turnLock = false, crouchLock = false, tp = null, tpCool = 0, tpMoveT = 0, yHold = 0, yAt = 0, yLong = false, uiHand = 'right', acting = null, shakeT = 0, saved = null, wallK = 0, moveK = 0, panelFor = null, camYaw = 0;
  const VR = { on: false, supported: false, opt, rig, cam, hands, eHeld: false, crouch: false, title: false };

  // ---------------- things you see only in the headset ----------------
  // blackouts, dread, comfort vignette and the edge of a wall: one sphere around the head, coloured by viewing angle
  const veil = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 16), new THREE.ShaderMaterial({
    uniforms: { uBlack: { value: 1 }, uHurt: { value: 0 }, uVig: { value: 0 } }, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uBlack, uHurt, uVig; varying vec3 vD; void main(){ float c = -normalize(vD).z;
      float hv = uHurt * (1.0 - smoothstep(0.62, 0.98, c)) * 0.85, vg = uVig * (1.0 - smoothstep(0.70, 0.90, c));
      float a = max(max(uBlack, vg), hv); gl_FragColor = vec4(vec3(0.08, 0.0, 0.0) * hv * (1.0 - max(uBlack, vg)), a); }` }));
  veil.renderOrder = 990; veil.frustumCulled = false; cam.add(veil); const VU = veil.material.uniforms;
  const panel = new DomPanel(); rig.add(panel.mesh);
  const board = (w, h, m, order = 995) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const mesh = new THREE.Mesh(new THREE.PlaneGeometry(m, m * h / w), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); mesh.renderOrder = order; mesh.frustumCulled = false; mesh.visible = false; return { c, x: c.getContext('2d'), t, mesh, key: '' }; };
  const msg = board(1024, 512, 1.15), prompt = board(640, 72, 0.5, 996), watch = board(320, 224, 0.075, 1);
  watch.mesh.material.depthTest = true; watch.mesh.visible = true; rig.add(msg.mesh); scene.add(prompt.mesh);
  const line = (color, op) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, fog: false, toneMapped: false })); m.renderOrder = 1001; m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
  const laser = line(0xe3c25a, 0.7);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9fd6c0, transparent: true, opacity: 0.8, depthTest: false, fog: false, toneMapped: false })); ring.visible = false; ring.renderOrder = 980; scene.add(ring);
  // the inside of a locker: a thin steel door with real louvres you look out through
  const slats = new THREE.Group(); { const m = new StdMat({ color: 0x23282a, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide }); const box = (x, y, z, w, h, d) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); slats.add(b); return b; };
    box(0, 0.55, -0.2, 0.62, 0.78, 0.012); box(0, -0.86, -0.2, 0.62, 1.4, 0.012); box(-0.25, 0, -0.2, 0.13, 0.4, 0.012); box(0.25, 0, -0.2, 0.13, 0.4, 0.012);
    for (let i = 0; i < 8; i++) { const s = box(0, -0.15 + i * 0.044, -0.2, 0.4, 0.026, 0.004); s.rotation.x = 0.5; }
    box(-0.31, -0.3, 0.02, 0.012, 2.5, 0.46); box(0.31, -0.3, 0.02, 0.012, 2.5, 0.46); box(0, -0.3, 0.25, 0.62, 2.5, 0.012); box(0, 0.94, 0.02, 0.62, 0.012, 0.46); }
  slats.visible = false; scene.add(slats); for (const o of [slats, ring, laser, prompt.mesh]) o.userData.noCull = true;

  // ---------------- session ----------------
  const st = document.createElement('style'); st.textContent = `body.vr *{animation:none!important;transition:none!important}
    body.vr .vrp{position:fixed!important;left:0!important;top:0!important;right:auto!important;bottom:auto!important;width:${PW}px!important;height:${PH}px!important;padding:12px!important}
    body.vr .vrp#os{padding:0!important}body.vr .vrp .panel{max-width:940px;max-height:690px;font-size:19px}body.vr .vrp .panel p,body.vr .vrp .item,body.vr .vrp label.set,body.vr .vrp .btn{font-size:19px!important}body.vr .vrp .note,body.vr .vrp .clue p,body.vr .vrp .clue small{font-size:17px!important}
    body.vr .vrp .tmenu{padding:10px 60px;width:940px;height:690px;gap:10px;overflow:auto;justify-content:flex-start}body.vr .vrp .logo span{font-size:76px}body.vr .vrp .logo small{font-size:18px}body.vr .vrp .logo em{font-size:20px}body.vr .vrp .mi{font-size:31px}body.vr .vrp .mi.back{font-size:24px}body.vr .hints{display:none}
    body.vr .vrp#os .win{width:980px;max-height:600px;top:48%}body.vr .vrp#os .body{font-size:18px}body.vr .vrp#os .icon{width:140px;font-size:17px}body.vr .vrp#os .icon i{width:56px;height:56px;font-size:32px;line-height:50px}body.vr .vrp#os .task,body.vr .vrp#os button{font-size:18px}body.vr .vrp#os .title button{width:34px;height:30px}body.vr .vrp#os #cctvCanvas{width:560px;height:420px;display:block;margin:0 auto}
    .vrkb{display:flex;flex-wrap:wrap;gap:6px;max-width:760px}.vrkb button{width:62px;height:52px;font:700 22px var(--hud);background:#232521;color:#fff;border:1px solid #777}.vrkb button.w{width:130px}
    .vropt h3{font:400 28px var(--disp);letter-spacing:.1em;margin:12px 0 2px}.vropt select{font-size:16px;padding:4px}`; document.head.appendChild(st);
  const optEl = document.createElement('div'); optEl.className = 'vropt'; {
    const sel = (k, label, o) => `<label class="set">${label}<select data-vo="${k}">${Object.entries(o).map(([a, b]) => `<option value="${a}" ${String(opt[k]) === a ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`;
    const chk = (k, label) => `<label class="set">${label}<input type="checkbox" data-vo="${k}" ${opt[k] ? 'checked' : ''}></label>`;
    optEl.innerHTML = `<h3>VR comfort</h3>` + sel('turn', 'Turning', { snap: 'Snap', smooth: 'Smooth' }) + sel('angle', 'Snap angle', { 30: '30°', 45: '45°', 90: '90°' }) + sel('move', 'Moving', { stick: 'Walk with stick', teleport: 'Teleport' }) + sel('dir', 'Walk toward', { head: 'Where I look', hand: 'Where my left hand points' }) + chk('vignette', 'Darken edges while moving') + chk('seated', 'Seated play') + chk('lefty', 'Swap hands (tool left, flashlight right)') + chk('soft', 'Gentler jump scares') + `<label class="set">Height <span><button class="btn" data-h="-1">−</button> <button class="btn" data-h="1">+</button> <button class="btn" data-h="0">Recenter</button></span></label>`;
    optEl.querySelectorAll('[data-vo]').forEach(e => e.onchange = () => { const k = e.dataset.vo; opt[k] = e.type === 'checkbox' ? e.checked : k === 'angle' ? +e.value : e.value; if (k === 'seated') recenter(); saveSettings(); });
    optEl.querySelectorAll('[data-h]').forEach(e => e.onclick = () => { const d = +e.dataset.h; if (d) opt.height = clamp(opt.height + d * 0.05, -0.6, 0.8); else recenter(); saveSettings(); }); }
  const enterBtns = [];
  function mkEnter(cls) { const b = document.createElement('button'); b.className = cls; b.textContent = 'Enter VR'; b.onclick = (e) => { e.stopPropagation(); VR.on ? session.end() : enter(); }; enterBtns.push(b); return b; }
  (async () => {
    try { VR.supported = !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch { VR.supported = false; } // also false when the page that hosts the game does not allow VR
    if (!VR.supported && /Quest|OculusBrowser|PicoBrowser/i.test(navigator.userAgent)) { const n = document.createElement('p'); n.className = 'note warn'; n.textContent = 'This page is not allowed to start VR. Open the game from its own web address (see README) and an Enter VR button appears here.'; $('mMain').insertBefore(n, $('mMain').firstChild); }
    if (!VR.supported) return; G.crowd.prepare().catch(e => console.warn('crowd', e));
    $('mMain').insertBefore(mkEnter('mi'), $('mMain').firstChild); document.querySelector('#pause .row').appendChild(mkEnter('btn')); $('pause').querySelector('.panel').appendChild(optEl);
    const p = document.createElement('p'); p.className = 'note'; p.innerHTML = '<b>VR:</b> left stick walk (click to run) · right stick turn, pull down to crouch · squeeze to grab doors, lockers, switches · right trigger tool · left trigger flashlight · A use · B change tool · X hide · Y backpack, hold Y to pause · hold a hand on the office door to keep it shut.'; $('sHow').insertBefore(p, $('sHow').lastElementChild);
  })();
  async function enter() {
    if (session) return; G.audio.init(); G.score.init();
    try {
      renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); const quest = /Quest|OculusBrowser/i.test(navigator.userAgent);
      renderer.xr.setFramebufferScaleFactor(LITE === 1 ? 0.8 : LITE === 2 ? 0.95 : settings.quality === 0 ? 0.75 : 1); renderer.xr.setFoveation(1);
      const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      s.addEventListener('end', ended); s.addEventListener('visibilitychange', () => { if (s.visibilityState !== 'visible') { G.clearInputs(); release(); } });
      session = s; await renderer.xr.setSession(s); begin(quest);
    } catch (e) { session = null; renderer.xr.enabled = false; console.warn('VR', e); $('status').textContent = 'This page could not enter VR: ' + (e.message || e.name); G.toast('Could not enter VR: ' + (e.message || e.name)); }
  }
  // a glove is a couple of dozen little shapes; draw it as one per material
  function mergeHand(h) {
    if (h.userData.merged) return; h.userData.merged = true; h.updateMatrixWorld(true); const inv = h.matrixWorld.clone().invert(), by = new Map(), old = [];
    h.traverse(o => { if (!o.isMesh) return; old.push(o); const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inv.clone().multiply(o.matrixWorld)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g); });
    for (const o of old) o.removeFromParent(); for (const [m, l] of by) h.add(new THREE.Mesh(mergeGeometries(l), m));
  }
  function begin(quest) {
    VR.on = true; G.crowd.enable(true); G.cull.small = LITE === 1 ? 0.007 : LITE ? 0.004 : 0; G.cull.enable(true); if (LITE) { mergeHand(G.VM.handL); mergeHand(G.VM.handR); } ready = false; document.body.classList.add('vr'); rig.visible = true; $('press').hidden || G.pressStart();
    const { VM, flash, atmos } = G; saved = { shadow: flash.castShadow }; if (quest) flash.castShadow = false;
    const L = lightHand().aim, T = toolHand().aim; L.add(flash, flash.target, VM.torch, VM.handL); if (atmos) { atmos.vr = true; atmos.setPixelRatio(1.6); L.add(atmos.beam); atmos.beam.position.set(0, 0, -0.06); } T.add(VM.handR);
    watch.mesh.position.set(0, 0.035, 0.105); watch.mesh.rotation.set(-Math.PI / 2 + 0.25, 0, 0); hands.left.aim.add(watch.mesh);
    for (const b of enterBtns) b.textContent = 'Leave VR'; last.x = P.x; last.z = P.z; last.yaw = P.yaw; panelFor = null; VU.uBlack.value = 1;
    if (session.supportedFrameRates && session.updateTargetFrameRate) { const r = [...session.supportedFrameRates]; if (r.includes(72)) session.updateTargetFrameRate(72).catch(() => { }); }
  }
  let monSeen = true;
  VR.cullFor = (p) => { // p: a security camera about to draw, or null for the player's own eyes
    const x = p ? p.x : H.x, z = p ? p.z : H.z, y = G.groundY(x, z), sees = G.sees(x, z, y); G.crowd.show(sees); G.cull.all(!!p);
    const m = G.monitor; if (m) { const k = m.root.position; monSeen = !!p || G.scare || G.inDuct || Math.hypot(k.x - x, k.z - z) < 4 || sees({ x: k.x, z: k.z, y: G.groundY(k.x, k.z) }); m.root.visible = monSeen && !(G.settings.calm && G.playing); }
  };
  function ended() {
    VR.on = false; G.crowd.enable(false); G.cull.enable(false); session = null; renderer.xr.enabled = false; document.body.classList.remove('vr'); rig.visible = laser.visible = prompt.mesh.visible = ring.visible = slats.visible = false; panel.setRoot(null); release(); G.clearInputs();
    const { VM, flash, atmos } = G; camera.add(flash, flash.target, VM.torch, VM.handL, VM.handR); flash.castShadow = saved.shadow; if (atmos) { atmos.vr = false; atmos.setPixelRatio(renderer.getPixelRatio()); camera.add(atmos.beam); atmos.beam.position.set(-0.2, -0.2, 0); }
    camera.scale.set(1, 1, 1); for (const b of enterBtns) b.textContent = 'Enter VR'; G.resize(); if (G.playing && !G.ui) G.openPause();
  }
  const lightHand = () => hands[opt.lefty ? 'right' : 'left'], toolHand = () => hands[opt.lefty ? 'left' : 'right'];
  function release() { for (const h of Object.values(hands)) { h.grab = false; h.b = []; h.prev = []; } VR.eHeld = false; const t = G.touch; t.mx = t.my = 0; t.use = t.eHeld = t.revive = t.sprint = false; }

  // ---------------- pose ----------------
  function readHead() { rig.updateMatrixWorld(true); renderer.xr.updateCamera(cam); cam.matrixWorld.decompose(H, HQ, v); HE.setFromQuaternion(HQ); }
  function copyCam() { camera.position.copy(H); camera.quaternion.copy(HQ); camera.updateMatrixWorld(true); }
  function turnRig(a) { v.copy(H); rig.position.sub(v).applyAxisAngle(Y, a).add(v); rig.rotation.y = wrap(rig.rotation.y + a); }
  function recenter() { if (!VR.on) return; opt.height = 0; seatOff = opt.seated ? 1.62 - (H.y - rig.position.y) : 0; if (Math.abs(seatOff) > 0.9) seatOff = clamp(seatOff, -0.9, 0.9); rig.position.x += P.x - H.x; rig.position.z += P.z - H.z; panelFor = null; }
  let seatOff = 0;
  function dropY() { return (opt.seated ? seatOff : 0) + opt.height - (G.touch.crouch ? 0.57 : 0) - (P.downed ? 0.8 : 0); }
  VR.anchorAt = (x, y, z, yaw, headY) => { anchor = { x, y, z, fresh: true, yaw, headY }; };
  VR.anchorMove = (x, y, z) => { if (anchor) { rig.position.x += x - anchor.x; rig.position.y += y - anchor.y; rig.position.z += z - anchor.z; anchor.x = x; anchor.y = y; anchor.z = z; } };
  VR.unanchor = () => { if (!anchor) return; anchor = null; rig.position.x += P.x - H.x; rig.position.z += P.z - H.z; last.x = P.x; last.z = P.z; rig.position.y = (P.gy ?? 0) + dropY(); };
  function applyAnchor() { if (!anchor.fresh) return; anchor.fresh = false; turnRig(wrap(anchor.yaw - HE.y)); readHead(); rig.position.x += anchor.x - H.x; rig.position.z += anchor.z - H.z; if (anchor.headY) rig.position.y += anchor.y - H.y; else rig.position.y = anchor.y; readHead(); }

  // start of a frame: headset and hands -> player state
  VR.pre = (dt) => {
    if (!VR.on) return; readHead(); if (!ready) { if (!isFinite(H.x) || (Math.abs(cam.position.y) < 1e-4 && cam.position.lengthSq() < 1e-6)) return; ready = true; if (opt.seated) seatOff = clamp(1.62 - (H.y - rig.position.y), -0.9, 0.9); turnRig(wrap(P.yaw - HE.y)); readHead(); rig.position.x += P.x - H.x; rig.position.z += P.z - H.z; readHead(); }
    input(dt); readHead(); // turning moved the rig
    if (!G.playing) { if (!VR.title) { VR.title = true; VR.anchorAt(10.5, 0, 1.8, -Math.PI / 2, false); } rig.position.y = opt.seated ? seatOff : 0; }
    else if (VR.title) { VR.title = false; VR.unanchor(); readHead(); turnRig(wrap(P.yaw - HE.y)); readHead(); last.x = P.x; last.z = P.z; last.yaw = P.yaw; rig.position.x += P.x - H.x; rig.position.z += P.z - H.z; readHead(); }
    if (anchor) applyAnchor();
    else {
      if (Math.abs(P.x - last.x) > 1e-4 || Math.abs(P.z - last.z) > 1e-4) { rig.position.x += P.x - H.x; rig.position.z += P.z - H.z; if (Math.abs(wrap(P.yaw - last.yaw)) > 1e-4) turnRig2(P.yaw); readHead(); } // the game moved you: a respawn, a vent, a locker
      if (G.canMove) { // real steps: walls still stop you
        let dx = H.x - P.x, dz = H.z - P.z; const d = Math.hypot(dx, dz); if (d > 0.3) { dx *= 0.3 / d; dz *= 0.3 / d; }
        if (d > 1e-4) [P.x, P.z] = G.moveCircle(P.x, P.z, dx, dz);
        const r = Math.hypot(H.x - P.x, H.z - P.z); wallK = clamp((r - 0.1) / 0.18, 0, 1); if (r > 0.75) { rig.position.x += P.x - H.x; rig.position.z += P.z - H.z; readHead(); }
      }
    }
    P.yaw = HE.y; P.pitch = HE.x; last.x = P.x; last.z = P.z; last.yaw = P.yaw; copyCam(); readHands();
    VR.crouch = (H.y - rig.position.y) + (opt.seated ? seatOff : 0) + opt.height < 1.18; // really crouching counts
  };
  function turnRig2(yaw) { readHead(); turnRig(wrap(yaw - HE.y)); }
  // after the game moved the player: the rig follows, the head stays exactly where the headset says
  VR.place = () => {
    if (!VR.on) return; if (!anchor) { rig.position.x += P.x - last.x; rig.position.z += P.z - last.z; last.x = P.x; last.z = P.z; rig.position.y = (P.gy ?? 0) + lerp(rig.position.y - (P.gy ?? 0), dropY(), 0.2); }
    readHead(); copyCam(); readHands();
  };
  function readHands() { for (const h of Object.values(hands)) { h.aim.updateMatrixWorld(true); h.aim.matrixWorld.decompose(h.pos, h.quat, v); h.dir.set(0, 0, -1).applyQuaternion(h.quat); } }
  VR.moveYaw = () => { if (opt.dir === 'hand' && hands.left.ok) { const d = hands.left.dir; return Math.atan2(-d.x, -d.z); } return P.yaw; };
  // a cart follows the way you walk, not every glance
  VR.cartYaw = (dt) => { if (P.moving) camYaw = wrap(camYaw + wrap(VR.moveYaw() - camYaw) * Math.min(1, dt * 5)); else if (Math.abs(wrap(P.yaw - camYaw)) > 1.6) camYaw = P.yaw; return camYaw; };
  VR.setCartYaw = (y) => { camYaw = y; };
  // half of what both eyes together can see: this is what holds the Monitor still
  VR.viewHalf = () => {
    let m = 0; for (const c of renderer.xr.getCamera().cameras) { const e = c.projectionMatrix.elements; m = Math.max(m, Math.atan((1 - e[8]) / e[0]), Math.atan((1 + e[8]) / e[0])); }
    return +clamp((m || 0.89) + 0.06, 0.55, 1.4).toFixed(3);
  };
  VR.toolAim = () => { const h = toolHand(); const y = Math.atan2(-h.dir.x, -h.dir.z); return { x: h.pos.x, y: h.pos.y, z: h.pos.z, yaw: y, pitch: Math.asin(clamp(h.dir.y, -1, 1)) }; };
  VR.toolGrip = () => toolHand().aim.localToWorld(new THREE.Vector3(0, -0.02, 0.03));
  VR.poseHands = (tool) => {
    const { VM, flash } = G; const a = lightHand().aim, b = toolHand().aim; if (VM.torch.parent !== a) { a.add(flash, flash.target, VM.torch, VM.handL); if (G.atmos) a.add(G.atmos.beam); b.add(VM.handR); }
    VM.handL.visible = VM.torch.visible = VM.handR.visible = true; VM.torch.position.set(0, 0, -0.01); VM.torch.rotation.set(0, 0, 0); VM.handL.position.set(0, -0.018, 0.035); VM.handL.rotation.set(0.1, 0, -0.3);
    VM.handR.position.set(0, -0.01, 0.04); VM.handR.rotation.set(tool ? -0.4 : 0, 0, 0.25); flash.position.set(0, 0, -0.09); flash.target.position.set(0, 0, -1.2);
  };

  // ---------------- reaching for things ----------------
  // fn(origin, direction, near) -> target. Tries the acting hand, or both (tool hand first)
  VR.pick = (fn) => {
    const list = acting ? [acting] : [toolHand(), lightHand()]; let far = null;
    for (const h of list) { if (!h.ok) continue; if (G.blocked(H.x, H.z, h.pos.x, h.pos.z)) continue; const t = fn(h.pos, h.dir, true); if (!t) continue; if (t.x == null || h.pos.distanceTo(v2.set(t.x, t.y, t.z)) < 0.45) return t; far = far || t; }
    return far;
  };
  function act(h) { acting = h; try { G.pressA(); } finally { acting = null; } }

  // ---------------- controllers ----------------
  VR.rumble = (a, b, ms) => { if (!session) return; for (const s of session.inputSources) { const g = s.gamepad; try { const h = g && (g.hapticActuators?.[0]); if (h && h.pulse) h.pulse(clamp(Math.max(a, b), 0, 1), ms); else g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: a, weakMagnitude: b })?.catch?.(() => { }); } catch { } } };
  const pulse = (h, a, ms) => { try { h.src?.gamepad?.hapticActuators?.[0]?.pulse?.(a, ms); } catch { } };
  function input(dt) {
    const frame = renderer.xr.getFrame(), ref = renderer.xr.getReferenceSpace(), t = G.touch; for (const h of Object.values(hands)) { h.ok = false; h.prev = h.b; }
    for (const s of session.inputSources) {
      const h = hands[s.handedness]; if (!h || !s.targetRaySpace) continue; const p = frame && frame.getPose(s.targetRaySpace, ref); h.src = s;
      if (p) { h.ok = true; h.aim.position.copy(p.transform.position); h.aim.quaternion.copy(p.transform.orientation); }
      const g = s.gamepad; h.v = g ? g.buttons.map(b => b.value) : []; h.b = g ? g.buttons.map(b => b.pressed || b.value > 0.55) : []; h.ax = g ? [g.axes[2] || 0, g.axes[3] || 0] : [0, 0];
    }
    for (const h of Object.values(hands)) h.aim.visible = h.ok;
    const E = (h, i) => !!h.b[i] && !h.prev[i], L = hands.left, R = hands.right, dz = (k) => Math.abs(k) < 0.18 ? 0 : (k - Math.sign(k) * 0.18) / 0.82, ui = G.ui || !G.playing;
    // turning works everywhere, menus included
    const tx = dz(R.ax[0]), ty = dz(R.ax[1]);
    if (!anchor || VR.title || G.hidden) { if (opt.turn === 'smooth') { if (tx) turnRig(-tx * 2.1 * settings.sens * dt); } else if (Math.abs(tx) > 0.6) { if (!turnLock) { turnLock = true; turnRig(-Math.sign(tx) * opt.angle * Math.PI / 180); if (ui) panelFor = null; } } else if (Math.abs(tx) < 0.3) turnLock = false; }
    if (ui) {
      t.mx = t.my = 0; t.use = false; t.eHeld = false; tp = null; ring.visible = false; for (const h of [L, R]) if (E(h, 0)) uiHand = h.name; const h = hands[uiHand].ok ? hands[uiHand] : R.ok ? R : L; aimPanel(h);
      if (h.b[0]) { if (panel.press(!!h.prev[0]) && !h.prev[0]) { pulse(h, 0.3, 20); if (panel.focused) keyboard(panel.focused); } }
      if (ty) panel.scroll(ty * 700 * dt);
      if (E(R, 5) || E(L, 5)) { const u = G.ui; if (u === 'os') G.closeOS(); else if (u === 'duct') G.closeDuctPick(); else if (u && u !== 'gameover' && u !== 'summary') G.closeUI(); else if (!G.playing) G.showMenu('mMain'); yLong = true; }
      return;
    }
    laser.visible = false;
    // walking
    t.mx = dz(L.ax[0]); t.my = -dz(L.ax[1]); if (E(L, 3)) t.sprint = !t.sprint; if (!t.mx && !t.my) t.sprint = false; if (opt.move === 'teleport') { teleport(dt, t.my > 0.5); t.mx = t.my = 0; }
    if (ty > 0.7) { if (!crouchLock) { crouchLock = true; t.crouch = !t.crouch; } } else if (ty < 0.3) crouchLock = false; if (t.sprint) t.crouch = false;
    // hands
    const TH = toolHand(), LH = lightHand(); t.use = !!TH.b[0]; if (E(LH, 0)) G.toggleLight();
    if (t.use && P.tool === 'vacuum') pulse(TH, 0.12, 30);
    let held = false; for (const h of [L, R]) { if (E(h, 1)) { h.grab = true; pulse(h, 0.35, 25); act(h); } if (!h.b[1]) h.grab = false; if (h.grab && (!G.siege || G.handOnDoor(h.pos))) held = true; }
    if (E(R, 4)) act(null); if (R.b[4]) held = true; if (!held) t.revive = false; t.eHeld = VR.eHeld = held;
    if (E(R, 5)) G.nextTool(); if (E(L, 4)) G.toggleHide();
    if (L.b[5]) { const n = performance.now(); if (!yHold) yAt = n; yHold = Math.max(1e-3, (n - yAt) / 1000); if (yHold > 0.55 && !yLong) { yLong = true; G.openPause(); } } else { if (yHold > 0 && !yLong) G.openBag(); yHold = 0; yLong = false; }
  }
  // teleport walks the same distance through the same walls, and has to wait as long as the walk would take
  function teleport(dt, aim) {
    tpCool = Math.max(0, tpCool - dt); if (aim && G.canMove) {
      const h = hands.left; v.copy(h.pos); let vy = h.dir.y * 5, hx = v.x, hz = v.z; for (let i = 0; i < 60; i++) { v.x += h.dir.x * 5 * 0.03; v.z += h.dir.z * 5 * 0.03; v.y += vy * 0.03; vy -= 9.8 * 0.03; hx = v.x; hz = v.z; if (v.y < G.groundY(v.x, v.z)) break; }
      let dx = hx - P.x, dz = hz - P.z; const d = Math.hypot(dx, dz); if (d > 3.4) { dx *= 3.4 / d; dz *= 3.4 / d; } const [x, z] = G.moveCircle(P.x, P.z, dx, dz); tp = { x, z, d: Math.hypot(x - P.x, z - P.z) };
      ring.visible = true; ring.position.set(x, G.groundY(x, z) + 0.03, z); ring.material.color.setHex(tpCool > 0 ? 0x884444 : 0x9fd6c0);
    } else { ring.visible = false; if (tp && tpCool <= 0 && tp.d > 0.2 && G.canMove) { rig.position.x += tp.x - P.x; rig.position.z += tp.z - P.z; P.x = last.x = tp.x; P.z = last.z = tp.z; tpCool = tpMoveT = tp.d / 2.8; VU.uBlack.value = 1; } tp = null; }
    if (tpMoveT > 0) tpMoveT -= dt; VR.tpMoving = tpMoveT > 0;
  }
  // letters for the name and crew code boxes
  function keyboard(inp) {
    let k = $('vrkb'); if (!k) { k = document.createElement('div'); k.id = 'vrkb'; k.className = 'vrkb'; $('sCoop').insertBefore(k, $('sCoop').lastElementChild); }
    k.innerHTML = [...'QWERTYUIOPASDFGHJKLZXCVBNM'].map(c => `<button data-k="${c}">${c}</button>`).join('') + '<button class="w" data-k="del">Delete</button><button class="w" data-k="ok">Done</button>';
    k.querySelectorAll('button').forEach(b => b.onclick = () => { const c = b.dataset.k; if (c === 'ok') { k.remove(); panel.focused = null; } else if (c === 'del') inp.value = inp.value.slice(0, -1); else if (inp.value.length < inp.maxLength) inp.value += c; });
  }

  // ---------------- panels ----------------
  const ROOTS = { pause: 'pause', bag: 'bag', os: 'os', summary: 'summary', gameover: 'gameover', duct: 'ductPick' };
  function placePanel() {
    const os = G.ui === 'os'; let yaw = HE.y; if (os) yaw = Math.atan2(-(26.35 - H.x), -(5.5 - H.z)); const d = os ? 0.95 : 1.5, w = os ? 1.12 : 1.65;
    v.set(H.x - Math.sin(yaw) * d, H.y - (os ? 0.12 : 0.05), H.z - Math.cos(yaw) * d); rig.updateMatrixWorld(true); rig.worldToLocal(v); panel.mesh.position.copy(v); panel.mesh.rotation.set(0, wrap(yaw - rig.rotation.y), 0); panel.mesh.scale.setScalar(w);
  }
  function aimPanel(h) {
    panel.mesh.updateMatrixWorld(true); q.copy(h.quat); const o = v.copy(h.pos), d = h.dir; laser.visible = panel.mesh.visible && h.ok; if (!laser.visible) return panel.point(null);
    const inv = new THREE.Matrix4().copy(panel.mesh.matrixWorld).invert(), a = o.clone().applyMatrix4(inv), b = o.clone().add(d).applyMatrix4(inv).sub(a), k = -a.z / b.z, x = a.x + b.x * k, y = a.y + b.y * k, asp = PH / PW, hit = k > 0 && Math.abs(x) <= 0.5 && Math.abs(y) <= asp / 2;
    laser.position.copy(o); laser.quaternion.copy(q); laser.scale.z = hit ? k : 2; hit ? panel.point(x + 0.5, 0.5 - y / asp) : panel.point(null);
  }
  function rootEl() { if (G.ui) return $(ROOTS[G.ui]); if (!G.playing) return $('entry').hidden ? null : $('entry'); return null; }
  const wrapText = (x, s, w) => { const out = []; let l = ''; for (const k of s.split(/\s+/)) { const n = l ? l + ' ' + k : k; if (x.measureText(n).width > w && l) { out.push(l); l = k; } else l = n; } if (l) out.push(l); return out; };
  const keysOut = (s) => s.replace(/\[E\]|\bE\b/g, 'Grab').replace(/\[H\]|\bHIDE\b/g, 'X:').replace(/Hold Grab/g, 'Hold grip').replace(/^Grab (.)/, (m, c) => c.toUpperCase()).replace(/ · right mouse scrubs/, '');
  let slow = 0, cullT = 0;
  VR.post = (dt, dread) => { // end of a frame, before drawing
    if (!VR.on) return; const el = rootEl();
    if (el !== panel.root) { panel.setRoot(el); panelFor = null; } if (el && panelFor !== el) { panelFor = el; placePanel(); }
    if (el) { panel.t += dt; if (panel.t > (LITE === 1 ? 0.22 : G.ui === 'os' ? 0.1 : 0.08)) { panel.t = 0; panel.paint(); } } else laser.visible = false;
    // veil: the same signals the flat game's overlays use
    const b = ready ? Math.max(+$('blinkFx').style.opacity || 0, wallK) : 1; VU.uBlack.value += (b - VU.uBlack.value) * Math.min(1, dt * (b > VU.uBlack.value ? 30 : 10)); if (G.ui === 'gameover') VU.uBlack.value = 1;
    VU.uHurt.value = +$('hurt').style.opacity || 0; const mv = opt.vignette && G.playing && !G.ui && !anchor && Math.hypot(P.vx, P.vz) > 0.4 ? (P.sprint ? 0.95 : 0.7) : G.duct ? 0.8 : dread * 0.35; moveK += (mv - moveK) * Math.min(1, dt * 8); VU.uVig.value = moveK;
    if ((cullT -= dt) <= 0) { cullT = 0.2; if (!G.inDuct) VR.cullFor(null); }
    if (!G.inDuct) G.cull.update(H.x, H.z, P.gy ?? 0, LITE === 1 ? 30 : 90, G.doorKey); if (G.monitor && !monSeen && !G.scare && !G.inDuct) G.monitor.root.visible = false; // out of sight behind walls
    slats.visible = !!G.hidden && !G.ui; const sh = G.shake; if (sh > 0.1 && (shakeT -= dt) <= 0) { shakeT = 0.09; VR.rumble(clamp(sh * 0.5, 0, 1), 0, 70); }
    // messages float ahead of you and drift after your gaze
    v.set(H.x - Math.sin(HE.y) * 1.5, H.y - 0.22, H.z - Math.cos(HE.y) * 1.5); rig.worldToLocal(v); const m = msg.mesh; if (m.position.distanceTo(v) > 1.6) m.position.copy(v); else m.position.lerp(v, Math.min(1, dt * 2.5)); m.lookAt(H);
    if ((slow += dt) < 0.12) return; slow = 0; drawMsg(); drawPrompt(); drawWatch();
  };
  VR.setSlats = (x, y, z, yaw) => { slats.position.set(x, y, z); slats.rotation.y = yaw; };
  const cleanPA = () => $('pa').classList.contains('on') ? $('paText').textContent : '';
  function drawMsg() {
    const c = $('centerMsg').classList.contains('on') ? [$('centerMsg').firstChild?.textContent || '', $('centerMsg').querySelector('small')?.textContent || ''] : null, pa = cleanPA(), hold = !$('holdDoor').hidden, bar = hold ? $('holdBar').style.width : '', to = [...$('toasts').children].map(e => e.textContent).slice(-3);
    const key = JSON.stringify([c, pa, bar, hold && $('holdHint').textContent, to]); msg.mesh.visible = !G.ui && G.playing && !G.scare && !!(c || pa || hold || to.length); if (key === msg.key) return; msg.key = key;
    const x = msg.x; x.clearRect(0, 0, 1024, 512); x.textAlign = 'center'; x.shadowColor = '#000'; x.shadowBlur = 8; x.fillStyle = '#ecebe4';
    if (c) { x.font = '64px Bebas,Impact,sans-serif'; x.fillText(c[0], 512, 70); x.font = '26px Typewriter,monospace'; wrapText(x, c[1], 900).forEach((l, i) => x.fillText(l, 512, 112 + i * 30)); }
    if (hold) { x.fillStyle = '#f3e7d4'; x.font = '60px Bebas,Impact,sans-serif'; x.fillText('HOLD THE DOOR', 512, 200); x.font = '26px Helvetica,Arial'; x.fillText(/Hold/.test($('holdHint').textContent) ? 'Put a hand on the door and squeeze' : $('holdHint').textContent, 512, 236); x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(312, 252, 400, 12); x.fillStyle = '#e2463a'; x.fillRect(312, 252, 4 * parseFloat(bar || 0), 12); }
    x.fillStyle = '#f1e8c8'; x.font = 'italic 30px Georgia,serif'; if (pa) wrapText(x, pa, 820).forEach((l, i) => x.fillText(l, 512, 310 + i * 36));
    x.font = '26px Typewriter,monospace'; let y = 500; for (const s of to.reverse()) for (const l of wrapText(x, keysOut(s), 900).reverse()) { x.fillStyle = '#ecebe4'; x.fillText(l, 512, y); y -= 32; } msg.t.needsUpdate = true;
  }
  function drawPrompt() {
    const on = !$('prompt').hidden && !G.ui && G.playing, it = on ? G.pickTarget() : null; prompt.mesh.visible = on; if (!on) return; const s = keysOut($('prompt').textContent);
    if (s !== prompt.key) { prompt.key = s; const x = prompt.x; x.clearRect(0, 0, 640, 72); x.font = '600 28px Helvetica,Arial'; const w = Math.min(630, x.measureText(s).width + 40); x.fillStyle = 'rgba(0,0,0,.72)'; x.beginPath(); x.roundRect(320 - w / 2, 6, w, 60, 10); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(s, 320, 46, 600); prompt.t.needsUpdate = true; }
    if (it && it.x != null) v.set(it.x, it.y + 0.12, it.z); else v.set(H.x - Math.sin(HE.y) * 0.9, H.y - 0.3, H.z - Math.cos(HE.y) * 0.9); const d = v2.copy(v).sub(H), l = d.length(); prompt.mesh.position.copy(H).addScaledVector(d, Math.max(0.5, l - 0.25) / l); prompt.mesh.lookAt(H); prompt.mesh.scale.setScalar(clamp(l * 0.8, 0.6, 1.4));
  }
  function drawWatch() {
    const g = (i) => $(i).textContent, tool = g('toolName'), info = keysOut(g('toolInfo')).split(' · ')[0], prog = $('areaProg').textContent, fill = $('bagBar').hidden ? -1 : parseFloat($('bagFill').style.width) || 0, key = [g('clock'), g('phase'), g('money'), tool, info, g('area'), prog, fill | 0].join('|'); if (key === watch.key) return; watch.key = key;
    const x = watch.x; x.fillStyle = '#0b1310'; x.fillRect(0, 0, 320, 224); x.strokeStyle = '#4a5a52'; x.lineWidth = 6; x.strokeRect(3, 3, 314, 218); x.textAlign = 'left'; x.fillStyle = $('clock').style.color || '#b9ffd9'; x.font = '58px Bebas,Impact'; x.fillText(g('clock'), 18, 60); x.textAlign = 'right'; x.fillStyle = '#e3c25a'; x.font = '34px Bebas,Impact'; x.fillText(g('money'), 304, 56);
    x.textAlign = 'left'; x.fillStyle = '#9fc4b2'; x.font = '22px Bebas,Impact'; x.fillText(g('phase'), 18, 88); x.fillStyle = '#e8f4ee'; x.font = '27px Bebas,Impact'; x.fillText(g('area').slice(0, 24), 18, 122); x.font = '19px Helvetica,Arial'; x.fillStyle = '#9fc4b2'; x.fillText(prog.slice(0, 30), 18, 146); x.fillStyle = '#e8f4ee'; x.fillText(tool === 'Hands' ? 'Hands' : info, 18, 178); if (fill >= 0) { x.fillStyle = '#26352e'; x.fillRect(18, 190, 284, 14); x.fillStyle = fill > 75 ? '#e55' : '#7fd6a8'; x.fillRect(18, 190, 2.84 * fill, 14); } watch.t.needsUpdate = true;
  }
  VR.panel = panel; VR.enter = enter; VR.head = H; VR.headYaw = () => HE.y; VR.debug = () => ({ ready, anchor, rig: rig.position.toArray(), H: H.toArray(), yaw: HE.y, wallK, black: VU.uBlack.value, hits: panel.hits.length, session: !!session });
  return VR;
}
