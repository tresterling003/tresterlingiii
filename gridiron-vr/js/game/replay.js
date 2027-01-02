// Instant replays. Every live play is recorded (each player's pose, the ball and you) and a big
// play is shown again from TV cameras: full screen on a flat screen; in a headset on a floating
// screen in front of you and on the stadium video boards. Your own view never moves in VR.
import * as THREE from 'three';
import { NB } from '../actors/rig.js';
import { animPose, THROW_RELEASE } from '../actors/anim.js';
import { FIELD, clamp } from '../core/util.js';
import { profileBody } from './body.js';

const HZ = 30, STEP = 1 / HZ;
const MAXF = HZ * 14;   // keep the last 14 s of a play
const MAXS = 28;        // player slots recorded
const BW = NB * 12;     // bone floats per player
const UF = 9;           // your state per frame: x, z, yaw, vx, vz, hasBall, jumpY, tackled, present

const FONT = '"Jost", system-ui, Arial, sans-serif';
const DISPLAY = '"Teko", Impact, "Arial Narrow", sans-serif';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();

export class Replay {
  constructor(app) {
    this.app = app;
    this.bones = new Float32Array(MAXF * MAXS * BW);
    this.shd = new Float32Array(MAXF * MAXS * 16);
    this.spr = new Float32Array(MAXF * MAXS * 64);
    this.ballF = new Float32Array(MAXF * 8);
    this.userF = new Float32Array(MAXF * UF);
    this.slots = [];
    this.n = 0; this.head = 0;
    this.play = null;
    this.active = false; this.pending = null;
    this.cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.3, 1500);
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.focus = new THREE.Vector3();
    this.travel = new THREE.Vector3(0, 0, -1);
    this.ball = app.ball.mesh.clone();
    this.ball.visible = false;
    app.scene.add(this.ball);
    // saved live data while a replay frame is drawn
    this.saveB = new Float32Array((MAXS + 1) * BW);
    this.saveS = new Float32Array((MAXS + 1) * 16);
    this.saveP = new Float32Array((MAXS + 1) * 64);
    this.hidden = [];
    this.upose = {};
    this.rt = null; this.screen = null; this.boardPlanes = [];
    this.frameN = 0;
  }

  // ---------- recording ----------
  reset() {
    this.stop();
    this.pending = null;
    this.play = null; this.n = 0;
  }

  begin(play) {
    this.play = play;
    this.slots = play.athletes.filter((a) => a.slotIdx >= 0).map((a) => a.slotIdx).slice(0, MAXS);
    this.n = 0; this.head = 0; this.base = 0; this.acc = STEP; this.t = 0;
    this.throwT = null; this.userThrowT = null; this.catchT = null; this.deadT = null; this.tackleT = null;
    this.lastBall = this.app.ball.state; this.lastHas = this.app.user.hasBall;
    this.hasUser = true; // you're on the field in every live play (QB, back, receiver, defender, returner)
  }

  // Called once a frame after everyone's been posed, before drawing.
  capture(dt) {
    if (this.active) return;
    const m = this.app.match, P = m && m.play;
    if (!P || !P.athletes) return;
    if (P !== this.play) { if (P.phase !== 'live') return; this.begin(P); }
    if (P.phase === 'dead') { if (this.deadT === null) this.deadT = this.t; if (this.t - this.deadT > 1.3) return; } else if (P.phase !== 'live') return;
    this.t += dt;
    const b = this.app.ball, u = this.app.user;
    if (this.lastBall !== 'air' && b.state === 'air' && this.throwT === null) { this.throwT = this.t; if (this.lastHas) this.userThrowT = this.t; }
    if (this.lastBall === 'air' && (b.state === 'carried' || b.state === 'held') && this.throwT !== null && this.catchT === null) this.catchT = this.t;
    if (u.tackled && this.tackleT === null) this.tackleT = this.t;
    this.lastBall = b.state; this.lastHas = u.hasBall;
    this.acc += dt;
    if (this.acc < STEP) return;
    this.acc = Math.min(STEP, this.acc - STEP);
    this.write();
  }

  idx(j) { return (this.head + j) % MAXF; }

  write() {
    let i;
    if (this.n < MAXF) i = this.idx(this.n++);
    else { i = this.head; this.head = (this.head + 1) % MAXF; this.base += STEP; }
    const H = this.app.humanoids, sh = H.shadows.instanceMatrix.array, sp = H.spread.instanceMatrix.array;
    for (let k = 0; k < this.slots.length; k++) {
      const s = this.slots[k], o = i * MAXS + k;
      this.bones.set(H.bones.subarray(s * BW, s * BW + BW), o * BW);
      this.shd.set(sh.subarray(s * 16, s * 16 + 16), o * 16);
      this.spr.set(sp.subarray(s * 64, s * 64 + 64), o * 64);
    }
    const bm = this.app.ball.mesh, B = this.ballF, bo = i * 8;
    B[bo] = bm.position.x; B[bo + 1] = bm.position.y; B[bo + 2] = bm.position.z;
    B[bo + 3] = bm.quaternion.x; B[bo + 4] = bm.quaternion.y; B[bo + 5] = bm.quaternion.z; B[bo + 6] = bm.quaternion.w;
    B[bo + 7] = bm.visible ? 1 : 0;
    const u = this.app.user, U = this.userF, uo = i * UF;
    U[uo] = u.head.x - u.fwd.x * 0.22; U[uo + 1] = u.head.z - u.fwd.z * 0.22;
    U[uo + 2] = Math.atan2(u.fwd.x, u.fwd.z);
    U[uo + 3] = u.locoVel.x; U[uo + 4] = u.locoVel.z;
    U[uo + 5] = u.hasBall ? 1 : 0; U[uo + 6] = Math.max(0, u.jumpY || 0); U[uo + 7] = u.tackled ? 1 : 0;
    U[uo + 8] = this.hasUser ? 1 : 0;
  }

  // ---------- starting one ----------
  // Shown `delay` seconds after the whistle, if that play is still the one on the field.
  queue(info, delay = 1.5) {
    if (this.n < HZ * 1.5) return;
    this.pending = { info, t: delay, play: this.play };
  }

  start(info) {
    const app = this.app;
    const first = this.base, end = this.base + (this.n - 1) * STEP;
    const dead = this.deadT !== null ? Math.min(this.deadT, end) : end;
    const key = this.catchT !== null && this.catchT >= first && dead - this.catchT < 3 ? this.catchT : Math.max(first, dead - 0.15);
    const segs = [];
    const t0 = Math.max(first, dead - 6.2), t1 = Math.min(end, dead + 0.8);
    segs.push({ t0, t1, cam: 'side', slowAt: info.double ? null : key });
    if (info.double) segs.push({ t0: Math.max(first, key - 1.7), t1: Math.min(end, key + 1.1), cam: key === this.catchT ? 'end' : 'sky', rate: 0.55 });
    this.segs = segs; this.si = 0; this.info = info;
    this.active = true; this.age = 0; this.frameN = 0;
    this.enterSeg();
    if (app.input.xr) { this.ensureVR(); this.showScreen(true); }
    else this.showBanner(true);
    if (app.audio && app.audio.whoosh) app.audio.whoosh();
  }

  enterSeg() {
    const s = this.segs[this.si];
    this.pt = s.t0; this.upose = {}; this.snapCam = true; this.segAge = 0;
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.showScreen(false); this.showBanner(false);
    this.app.hud.follow.visible = true;
    this.ball.visible = false;
  }

  // ---------- per frame ----------
  update(dt) {
    const app = this.app;
    if (this.pending) {
      const p = this.pending;
      p.t -= dt;
      const m = app.match;
      if (!m || m.play !== p.play || m.state !== 'post') this.pending = null;
      else if (p.t <= 0 && !app.paused) { this.pending = null; this.start(p.info); }
    }
    if (!this.active) return;
    // only between plays: anything else (a pause, the next snap) ends it
    if (!app.match || app.paused || app.match.state !== 'post') { this.stop(); return; }
    this.age += dt; this.segAge += dt;
    if (this.age > 0.5 && this.skipPressed()) { this.stop(); return; }
    const s = this.segs[this.si];
    const cv = app.renderer.domElement;
    this.cam.aspect = app.input.xr ? 16 / 9 : (cv.clientWidth || innerWidth) / (cv.clientHeight || innerHeight);
    let rate = s.rate || 1;
    if (s.slowAt !== null && s.slowAt !== undefined && Math.abs(this.pt - s.slowAt) < 0.7) rate = 0.45;
    this.step = dt * rate;
    this.pt += this.step;
    if (this.pt >= s.t1) {
      if (++this.si >= this.segs.length) { this.stop(); return; }
      this.enterSeg();
    }
    this.aimCamera();
    // the replay screen has its own label: floating toasts would sit on top of it
    if (app.input.xr) app.hud.follow.visible = false;
    if (this.screen && this.screen.visible) {
      const sc = Math.min(1, this.age / 0.25);
      this.screen.scale.setScalar(0.6 + 0.4 * sc);
    }
  }

  skipPressed() {
    const inp = this.app.input;
    if (inp.xr) {
      const R = inp.hands.right, L = inp.hands.left;
      return R.pressed('a') || R.pressed('b') || R.pressed('trigger') || L.pressed('a') || L.pressed('trigger');
    }
    if (this.tapped) { this.tapped = false; return true; }
    return inp.keyPressed('Space') || inp.keyPressed('Enter') || inp.keyPressed('KeyR');
  }

  // frame position for a replay time
  at(t) {
    const f = clamp((t - this.base) / STEP, 0, this.n - 1);
    const j0 = Math.floor(f), j1 = Math.min(this.n - 1, j0 + 1);
    return [this.idx(j0), this.idx(j1), f - j0];
  }

  ballAt(t, out) {
    const [i0, i1, w] = this.at(t), B = this.ballF;
    out.set(B[i0 * 8] + (B[i1 * 8] - B[i0 * 8]) * w, B[i0 * 8 + 1] + (B[i1 * 8 + 1] - B[i0 * 8 + 1]) * w, B[i0 * 8 + 2] + (B[i1 * 8 + 2] - B[i0 * 8 + 2]) * w);
    return B[i0 * 8 + 7] > 0.5;
  }

  // What the camera follows: the ball, or you if it's hidden.
  focusAt(t, out) {
    if (this.ballAt(t, out)) return out;
    const [i0] = this.at(t), U = this.userF;
    if (U[i0 * UF + 8] > 0.5) return out.set(U[i0 * UF], 1, U[i0 * UF + 1]);
    return out;
  }

  aimCamera() {
    const s = this.segs[this.si];
    const F = this.focusAt(this.pt, v1);
    const ahead = this.focusAt(Math.min(s.t1, this.pt + 0.5), v2).sub(F);
    ahead.y = 0;
    const k = this.snapCam ? 1 : 1 - Math.exp(-this.step * 3.2);
    const kd = this.snapCam ? 1 : 1 - Math.exp(-this.step * 1.2);
    if (ahead.lengthSq() > 0.04) this.travel.lerp(ahead.normalize(), kd).normalize();
    this.focus.lerp(F, k);
    if (this.focus.y < 0.6) this.focus.y = 0.6;
    const f = this.focus, d = this.travel;
    const want = v2;
    let fovW = 30;
    if (s.cam === 'side') {
      // high on the press-box side, trailing the play a little
      want.set(-(FIELD.halfWidth + 17), 15, f.z - d.z * 4);
      fovW = 32;
    } else if (s.cam === 'sky') {
      // the cable camera: up and behind the runner
      want.set(f.x - d.x * 10, 7.5, f.z - d.z * 10);
      fovW = 20;
    } else {
      // end zone camera, looking back up the field at the catch
      const ez = d.z <= 0 ? -(FIELD.goalZ + 14) : FIELD.goalZ + 14;
      want.set(f.x * 0.4, 9, ez);
      fovW = 18;
    }
    this.camPos.lerp(want, this.snapCam ? 1 : 1 - Math.exp(-this.step * 2.4));
    this.camLook.copy(f); this.camLook.y = f.y * 0.5 + 0.5;
    if (this.snapCam) this.camLook.copy(f);
    this.cam.position.copy(this.camPos);
    this.cam.lookAt(this.camLook);
    // keep about `fovW` metres of field across the frame
    const dist = this.camPos.distanceTo(this.camLook);
    const hf = 2 * Math.atan(fovW / 2 / Math.max(1, dist));
    const vf = 2 * Math.atan(Math.tan(hf / 2) / this.cam.aspect) * 180 / Math.PI;
    this.cam.fov = clamp(vf, 8, 45);
    this.cam.updateProjectionMatrix();
    this.snapCam = false;
  }

  // ---------- drawing ----------
  // Put the recorded frame into the player renderer (saving the live one), hide what only you
  // see in first person, and show the replay ball and your recorded body.
  apply() {
    const app = this.app, H = app.humanoids;
    const [i0, i1, w] = this.at(this.pt);
    this.userBall = null;
    const sh = H.shadows.instanceMatrix.array, sp = H.spread.instanceMatrix.array;
    const lerpInto = (dst, d0, src, a0, b0, n) => { for (let j = 0; j < n; j++) dst[d0 + j] = src[a0 + j] + (src[b0 + j] - src[a0 + j]) * w; };
    for (let k = 0; k < this.slots.length; k++) {
      const s = this.slots[k];
      this.saveB.set(H.bones.subarray(s * BW, s * BW + BW), k * BW);
      this.saveS.set(sh.subarray(s * 16, s * 16 + 16), k * 16);
      this.saveP.set(sp.subarray(s * 64, s * 64 + 64), k * 64);
      lerpInto(H.bones, s * BW, this.bones, (i0 * MAXS + k) * BW, (i1 * MAXS + k) * BW, BW);
      lerpInto(sh, s * 16, this.shd, (i0 * MAXS + k) * 16, (i1 * MAXS + k) * 16, 16);
      lerpInto(sp, s * 64, this.spr, (i0 * MAXS + k) * 64, (i1 * MAXS + k) * 64, 64);
    }
    // you
    const us = app.user.bodySlot, U = this.userF;
    this.userShown = us >= 0;
    if (us >= 0) {
      const ks = MAXS;
      this.saveB.set(H.bones.subarray(us * BW, us * BW + BW), ks * BW);
      this.saveS.set(sh.subarray(us * 16, us * 16 + 16), ks * 16);
      this.saveP.set(sp.subarray(us * 64, us * 64 + 64), ks * 64);
      if (U[i0 * UF + 8] > 0.5) this.poseUser(i0, i1, w);
      else H.hideSlot(us); // not in this play: keep your live first-person body out of the shot
    }
    H.boneTex.needsUpdate = true; H.shadows.instanceMatrix.needsUpdate = true; H.spread.instanceMatrix.needsUpdate = true;
    // ball
    const B = this.ballF, bo0 = i0 * 8, bo1 = i1 * 8;
    this.ball.visible = B[bo0 + 7] > 0.5;
    if (this.userBall) this.ball.position.copy(this.userBall);
    else this.ball.position.set(B[bo0] + (B[bo1] - B[bo0]) * w, B[bo0 + 1] + (B[bo1 + 1] - B[bo0 + 1]) * w, B[bo0 + 2] + (B[bo1 + 2] - B[bo0 + 2]) * w);
    q1.set(B[bo0 + 3], B[bo0 + 4], B[bo0 + 5], B[bo0 + 6]); q2.set(B[bo1 + 3], B[bo1 + 4], B[bo1 + 5], B[bo1 + 6]);
    this.ball.quaternion.copy(q1).slerp(q2, w);
    // first-person things off
    this.hidden.length = 0;
    const hide = (o) => { if (o && o.visible) { o.visible = false; this.hidden.push(o); } };
    hide(app.ball.mesh); hide(app.rig); hide(app.hud.follow);
    for (const g of app.ball.ghosts || []) hide(g);
    for (const k in app.hud.lasers) hide(app.hud.lasers[k].dot);
    hide(app.ballMarker.group); hide(app.targetCue.group);
    if (app.match && app.match.assign) hide(app.match.assign.group);
    for (const p of app.ui.open) hide(p.mesh);
    hide(this.screen);
    for (const p of this.boardPlanes) hide(p);
  }

  restore() {
    const app = this.app, H = app.humanoids;
    const sh = H.shadows.instanceMatrix.array, sp = H.spread.instanceMatrix.array;
    for (let k = 0; k < this.slots.length; k++) {
      const s = this.slots[k];
      H.bones.set(this.saveB.subarray(k * BW, k * BW + BW), s * BW);
      sh.set(this.saveS.subarray(k * 16, k * 16 + 16), s * 16);
      sp.set(this.saveP.subarray(k * 64, k * 64 + 64), s * 64);
    }
    if (this.userShown) {
      const us = app.user.bodySlot, ks = MAXS;
      H.bones.set(this.saveB.subarray(ks * BW, ks * BW + BW), us * BW);
      sh.set(this.saveS.subarray(ks * 16, ks * 16 + 16), us * 16);
      sp.set(this.saveP.subarray(ks * 64, ks * 64 + 64), us * 64);
    }
    H.boneTex.needsUpdate = true; H.shadows.instanceMatrix.needsUpdate = true; H.spread.instanceMatrix.needsUpdate = true;
    for (const o of this.hidden) o.visible = true;
    this.hidden.length = 0;
    this.ball.visible = false;
  }

  // Your recorded run, as a full body (no first-person cut-outs).
  poseUser(i0, i1, w) {
    const app = this.app, U = this.userF, a = this._ua || (this._ua = {});
    const g = (f) => U[i0 * UF + f] + (U[i1 * UF + f] - U[i0 * UF + f]) * w;
    a.x = g(0); a.z = g(1); a.y = g(6);
    let yaw0 = U[i0 * UF + 2], yaw1 = U[i1 * UF + 2], dy = yaw1 - yaw0;
    if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2;
    a.yaw = yaw0 + dy * w;
    a.vx = g(3); a.vz = g(4); a.speed = Math.hypot(a.vx, a.vz);
    const has = U[i0 * UF + 5] > 0.5, down = U[i0 * UF + 7] > 0.5;
    const t = this.pt;
    a.mode = has ? 'carry' : 'run'; a.throwK = 0; a.down = false; a.fall = 0; a.dive = 0;
    const tt = this.userThrowT;
    if (tt !== null && t > tt - 0.42 && t < tt + 0.35) {
      a.mode = 'throw';
      a.throwK = t < tt ? THROW_RELEASE * clamp((t - (tt - 0.42)) / 0.42, 0, 1) : THROW_RELEASE + (1 - THROW_RELEASE) * clamp((t - tt) / 0.35, 0, 1);
    }
    if (down) { a.mode = 'fallen'; a.down = true; a.fall = this.tackleT !== null ? clamp((t - this.tackleT) / 0.6, 0, 1) : 1; a.fallDir = 1; }
    a.t = t; a.dt = this.step || 0;
    const p = app.profile || {};
    const bd = profileBody(p, 'QB');
    a.scale = bd.scale; a.width = bd.width;
    a.role = 'QB'; a.id = 7; a.look = null; a.hideHead = false; a.hideArms = false;
    const P = animPose(a, this.upose);
    app.humanoids.setShadowOnly(app.user.bodySlot, false); // drawn in full in replays
    app.humanoids.setPose(app.user.bodySlot, P);
    // the ball rides in your replay hand
    this.userBall = null;
    const inf = P.info;
    if ((has || a.mode === 'throw') && inf && inf.carry) {
      const s = Math.sin(a.yaw), c = Math.cos(a.yaw);
      let lx, ly, lz;
      if (a.mode === 'throw') { if (t >= tt) return; [lx, ly, lz] = inf.handR; lz += 0.02; } else [lx, ly, lz] = inf.carry;
      this.userBall = (this._ub || (this._ub = new THREE.Vector3())).set(a.x + lx * c + lz * s, a.y + ly, a.z - lx * s + lz * c);
    }
  }

  // Flat screen: the replay is the whole picture.
  renderFlat(render) {
    this.apply();
    render(this.cam);
    this.restore();
  }

  // Headset: draw the replay into a texture shown on the floating screen and the video boards.
  renderTarget(renderer, scene) {
    this.ensureVR();
    // a Quest draws it at half rate; the rest of the game keeps its frame rate
    if (this.app.quest && (this.frameN++ & 1)) return;
    this.apply();
    const prevRT = renderer.getRenderTarget(), xrOn = renderer.xr.enabled, shAuto = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, this.cam);
    renderer.setRenderTarget(prevRT);
    renderer.xr.enabled = xrOn; renderer.shadowMap.autoUpdate = shAuto;
    this.restore();
  }

  ensureVR() {
    const app = this.app;
    if (!this.rt) {
      const quest = app.quest;
      this.rt = new THREE.WebGLRenderTarget(quest ? 640 : 960, quest ? 360 : 540, { type: THREE.HalfFloatType, samples: quest ? 0 : 4 });
      this.mat = new THREE.MeshBasicMaterial({ map: this.rt.texture, fog: false });
      this.buildScreen();
    }
    // the stadium's video boards show it too, under the score bar
    if (this.boardsFor !== app.stadium) {
      for (const p of this.boardPlanes) if (p.parent) p.parent.remove(p);
      this.boardPlanes = [];
      this.boardsFor = app.stadium;
      for (const b of (app.stadium && app.stadium.boards) || []) {
        const sz = b.userData.screen;
        if (!sz) continue;
        const h = sz.h * 0.66, wd = h * 16 / 9;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(wd, h), this.mat);
        p.position.set(0, -sz.h / 2 + h / 2 + 0.6, 1.1);
        p.visible = false;
        b.add(p);
        this.boardPlanes.push(p);
      }
    }
  }

  buildScreen() {
    const app = this.app, mat = this.mat;
    // floating screen with a broadcast frame
    const g = new THREE.Group();
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 640;
    this.frameCv = cv;
    this.frameTex = new THREE.CanvasTexture(cv); this.frameTex.colorSpace = THREE.SRGBColorSpace;
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 1.3), new THREE.MeshBasicMaterial({ map: this.frameTex, transparent: true, toneMapped: false, fog: false }));
    const video = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), mat);
    video.position.set(0, -0.03, 0.004);
    g.add(frame, video);
    g.visible = false;
    app.scene.add(g);
    this.screen = g;
  }

  drawFrame() {
    const cv = this.frameCv, g = cv.getContext('2d'), W = cv.width, H = cv.height;
    const team = this.app.match ? this.app.match.userTeam : null;
    const col = team ? `#${team.primary.toString(16).padStart(6, '0')}` : '#c8102e';
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(8,10,14,0.92)'; g.fillRect(0, 0, W, H);
    g.fillStyle = col; g.fillRect(0, 0, W, 44);
    g.fillStyle = '#ffd400'; g.fillRect(0, 44, W, 4);
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = `600 ${Math.round(40 * 1.14)}px ${DISPLAY}`;
    g.fillText(this.info.review ? 'BOOTH REVIEW' : 'INSTANT REPLAY', 22, 25);
    g.textAlign = 'right'; g.fillStyle = '#ffd400';
    g.fillText(this.info.label || 'HIGHLIGHT', W - 22, 25);
    g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = `600 20px ${FONT}`;
    g.fillText('A / trigger: skip', W / 2, H - 13);
    this.frameTex.needsUpdate = true;
  }

  showScreen(on) {
    if (!this.screen) return;
    this.screen.visible = on;
    for (const p of this.boardPlanes) p.visible = on;
    if (!on) return;
    this.drawFrame();
    // a couple of metres in front of you, at eye height, facing you
    const u = this.app.user, h = u.head;
    const fx = u.fwd.x, fz = u.fwd.z, l = Math.hypot(fx, fz) || 1;
    this.screen.position.set(h.x + fx / l * 2.3, h.y - 0.05, h.z + fz / l * 2.3);
    this.screen.lookAt(h.x, h.y - 0.05, h.z);
    this.screen.scale.setScalar(0.6);
  }

  // Flat screens get a TV-style "REPLAY" bug in the corner.
  showBanner(on) {
    let el = this.banner;
    if (!el && on) {
      el = this.banner = document.createElement('div');
      el.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;pointer-events:none;z-index:40;font-family:Jost,system-ui,Arial,sans-serif;';
      el.innerHTML = '<div style="position:absolute;left:3vw;top:3vh;display:flex;align-items:stretch;box-shadow:0 4px 18px rgba(0,0,0,.45)">'
        + '<div class="rp-tag" style="background:#ffd400;color:#111;font:600 clamp(18px,3.4vw,40px) Teko,Impact,sans-serif;padding:.05em .45em;letter-spacing:.04em">REPLAY</div>'
        + '<div class="rp-label" style="background:rgba(10,12,16,.88);color:#fff;font:600 clamp(16px,3vw,34px) Teko,Impact,sans-serif;padding:.1em .6em;letter-spacing:.03em"></div></div>'
        + '<div class="rp-skip" style="position:absolute;left:0;right:0;bottom:4vh;text-align:center;color:rgba(255,255,255,.85);font-size:clamp(12px,1.8vw,18px);text-shadow:0 1px 4px #000"></div>';
      document.body.appendChild(el);
      this.onTap = () => { if (this.active) this.tapped = true; };
      this.app.renderer.domElement.addEventListener('pointerdown', this.onTap);
    }
    if (!el) return;
    el.style.display = on ? 'block' : 'none';
    if (on) {
      el.querySelector('.rp-label').textContent = this.info.label || 'HIGHLIGHT';
      el.querySelector('.rp-tag').textContent = this.info.review ? 'REVIEW' : 'REPLAY';
      el.querySelector('.rp-skip').textContent = this.app.input.touchMode ? 'Tap to skip' : 'SPACE: skip';
      this.tapped = false;
    }
  }
}
