// You: the first-person player. Locomotion, turning, sprint + stamina, jumping, VR
// throwing with tracked hand velocity, physical + button moves (juke, spin, truck,
// stiff arm), break-the-sack shaking, gloves and an optional visible body.
import * as THREE from 'three';
import { regressVelocity, clamp, angleWrap } from '../core/util.js';
import { animPose, BODY } from './humanoid.js';

const UP = new THREE.Vector3(0, 1, 0);
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tq = new THREE.Quaternion();

// Rounded box (for the palm and cuff pads).
function roundedBox(w, h, d, r, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const p = g.attributes.position, n = g.attributes.normal;
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    v.sub(c).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
  }
  return g;
}

// A finger segment: capsule from the pivot (z = 0) to z = -len.
function segment(r, len) {
  return new THREE.CapsuleGeometry(r, len, 3, 8).rotateX(Math.PI / 2).translate(0, 0, -len / 2);
}

// First-person glove in controller grip space: fingers point -Z, palm faces -X on the right
// hand (+X on the left). One skinned mesh (a single draw call): every part is rigidly bound
// to a bone, and the two-jointed fingers and thumb curl with the grip button.
function buildGlove(color, skin, sleeve, side) {
  const g = new THREE.Group();
  const root = new THREE.Bone();
  const bones = [root];
  const bone = (parent, x, y, z, rx = 0, ry = 0) => { const b = new THREE.Bone(); b.position.set(x, y, z); b.rotation.set(rx, ry, 0); parent.add(b); bones.push(b); return b; };
  const parts = [];
  const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const add = (geo, c, b, x = 0, y = 0, z = 0) => { geo.translate(x, y, z); parts.push({ geo, c, b }); };
  const glove = col(color), palmC = col(color, 0.86), team = col(sleeve), skinC = col(skin), white = col(0xf2f2f2);
  // palm, grippy palm face, padded back with a team-colour plate
  add(roundedBox(0.03, 0.088, 0.096, 0.012), glove, root, side * 0.008, -0.006, -0.004);
  add(roundedBox(0.006, 0.078, 0.084, 0.003, 2), palmC, root, side * -0.0075, -0.006, -0.006);
  add(roundedBox(0.008, 0.062, 0.06, 0.004, 2), team, root, side * 0.024, -0.004, -0.01);
  // fingers: index, middle, ring, pinky (knuckle bone -> middle joint bone)
  const fingers = [];
  const lens = [1.0, 1.08, 1.0, 0.8];
  for (let i = 0; i < 4; i++) {
    const L = lens[i];
    const pivot = bone(root, side * 0.004, 0.031 - i * 0.0205, -0.05);
    add(segment(0.0098, 0.038 * L), glove, pivot);
    const tip = bone(pivot, 0, 0, -0.038 * L - 0.004);
    add(segment(0.0091, 0.03 * L), glove, tip);
    pivot.userData.tip = tip;
    fingers.push(pivot);
  }
  // thumb: angled forward and in toward the palm
  const thumbPivot = bone(root, side * -0.012, 0.036, -0.018, 0.35, side * 0.65);
  add(segment(0.0115, 0.034), glove, thumbPivot);
  const thumbTip = bone(thumbPivot, 0, 0, -0.038, 0, side * 0.3);
  add(segment(0.0105, 0.028), glove, thumbTip);
  // cuff with a strap, wristband, forearm and the jersey sleeve at the elbow end
  add(new THREE.CylinderGeometry(0.046, 0.043, 0.055, 14).rotateX(Math.PI / 2), glove, root, side * 0.01, -0.008, 0.07);
  add(roundedBox(0.05, 0.02, 0.03, 0.006, 2), team, root, side * 0.03, -0.008, 0.07);
  add(new THREE.CylinderGeometry(0.047, 0.047, 0.05, 14).rotateX(Math.PI / 2), white, root, side * 0.01, -0.008, 0.12);
  add(new THREE.CylinderGeometry(0.044, 0.055, 0.22, 14).rotateX(Math.PI / 2), skinC, root, side * 0.01, -0.008, 0.25);
  add(new THREE.CylinderGeometry(0.06, 0.063, 0.07, 14).rotateX(Math.PI / 2), team, root, side * 0.01, -0.008, 0.38);

  // bake every part into bind-pose mesh space and merge
  root.updateMatrixWorld(true);
  let nv = 0, ni = 0;
  for (const p of parts) { if (!p.geo.index) p.geo = p.geo.toNonIndexed(); }
  for (const p of parts) { nv += p.geo.attributes.position.count; ni += p.geo.index ? p.geo.index.count : 0; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), cols = new Float32Array(nv * 3);
  const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const p of parts) {
    p.geo.applyMatrix4(p.b.matrixWorld);
    const n = p.geo.attributes.position.count, bi = bones.indexOf(p.b);
    pos.set(p.geo.attributes.position.array, vo * 3);
    nor.set(p.geo.attributes.normal.array, vo * 3);
    for (let i = 0; i < n; i++) { cols.set([p.c.r, p.c.g, p.c.b], (vo + i) * 3); si[(vo + i) * 4] = bi; sw[(vo + i) * 4] = 1; }
    const src = p.geo.index.array;
    for (let i = 0; i < src.length; i++) idx[io + i] = src[i] + vo;
    vo += n; io += src.length;
    p.geo.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.add(root);
  mesh.bind(new THREE.Skeleton(bones));
  g.add(mesh);
  g.userData = { fingers, thumbPivot, thumbTip, mats: { mat } };
  return g;
}

function disposeObject(o) {
  o.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
}

export class UserPlayer {
  constructor(o) {
    this.scene = o.scene; this.camera = o.camera; this.rig = o.rig; this.input = o.input;
    this.renderer = o.renderer; this.humanoids = o.humanoids; this.audio = o.audio;
    this.app = o.app;
    this.body = { x: 0, z: 0 };
    this.vel = new THREE.Vector3();
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.head = new THREE.Vector3();
    this.lastHead = null;
    this.locoVel = new THREE.Vector3();
    this.burst = new THREE.Vector3();
    this.jumpY = 0; this.vy = 0;
    this.stamina = 1;
    this.sprintLatch = false;
    this.hasBall = false;
    this.ballHand = 'right';
    this.moves = { spin: 0, juke: 0, truck: 0, stiff: 0 };
    this.cool = { spin: 0, juke: 0, truck: 0, stiff: 0 };
    this.stiffPos = { x: 0, z: 0 };
    this.jukeAlt = 1;
    this.wrap = null; this.wrapResult = null;
    this.tackled = false; this.fallT = 0;
    this.stumbleT = 0;
    this.throwEvent = null; this.handoffReq = false;
    this.fairCatch = false;
    this.standH = 1.6;
    this.headHist = [];
    this.snapTurnReady = true;
    this.desk = { yaw: 0, pitch: 0, charge: 0, charging: false };
    this.turning = 0;
    this.locoSpeed = 0;
    this.hike = false;
    this.events = [];
    this.bodySlot = -1;
    this.armed = { left: false, right: false };
    this.handsDesk = new THREE.Group();
    this.camera.add(this.handsDesk);
    this.gloves = {};
    this.buildGloves(0xffffff, 0xb57b52, 0xff5a1f);
  }

  // ---------- appearance ----------
  buildGloves(color, skin, sleeve) {
    for (const k of ['left', 'right']) {
      const old = this.gloves[k];
      if (old) { if (old.parent) old.parent.remove(old); disposeObject(old); }
    }
    this.gloves.left = buildGlove(color, skin, sleeve, -1);
    this.gloves.right = buildGlove(color, skin, sleeve, 1);
    this.attachGloves();
  }

  attachGloves() {
    const xr = this.input.xr;
    for (const k of ['left', 'right']) {
      const g = this.gloves[k];
      const h = this.input.hands[k];
      if (xr && h.grip) { h.grip.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); }
      else {
        this.handsDesk.add(g);
        g.position.set(k === 'right' ? 0.24 : -0.24, -0.26, -0.42);
        g.rotation.set(0.35, k === 'right' ? 0.2 : -0.2, 0);
      }
    }
    this.handsDesk.visible = !xr;
  }

  setAppearance(profile, team, skinHex, gloveHex) {
    this.profile = profile;
    this.team = team;
    this.buildGloves(gloveHex, skinHex, team.primary);
    if (this.bodySlot < 0) this.bodySlot = this.humanoids.alloc(this);
    this.humanoids.setColors(this.bodySlot, { jersey: team.primary, helmet: team.helmet, pants: team.pants, socks: team.secondary, trim: team.secondary, skin: skinHex, gloves: gloveHex, number: profile.number, visor: !!profile.visor });
    this.ballHand = profile.hand === 'left' ? 'left' : 'right';
  }

  // ---------- derived stats ----------
  get stats() { return (this.profile && this.profile.stats) || { speed: 80, agility: 80, strength: 80, power: 85, accuracy: 85, stamina: 75 }; }
  sprintSpeed() { return 5.8 + (this.stats.speed - 50) / 49 * 3.4; }

  // ---------- placement ----------
  headLocalYaw() {
    tv.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    return Math.atan2(-tv.x, -tv.z);
  }

  // Put your head at (x, z) facing `yaw` (0 = facing downfield, -Z).
  placeAt(x, z, yaw = 0) {
    const r = this.rig;
    const hl = this.camera.position;
    const desk = !this.input.xr;
    if (desk) { this.desk.yaw = yaw; r.rotation.y = yaw; }
    else r.rotation.y = yaw - this.headLocalYaw();
    tv.set(desk ? 0 : hl.x, 0, desk ? 0 : hl.z).applyAxisAngle(UP, r.rotation.y);
    r.position.set(x - tv.x, this.baseY(), z - tv.z);
    this.lastHead = null;
    this.locoVel.set(0, 0, 0); this.burst.set(0, 0, 0); this.vel.set(0, 0, 0);
    this.jumpY = 0; this.vy = 0;
    this.wrap = null; this.wrapResult = null; this.tackled = false; this.fallT = 0; this.stumbleT = 0;
    this.throwEvent = null; this.handoffReq = false; this.fairCatch = false;
    for (const k in this.moves) this.moves[k] = 0;
    this.body.x = x; this.body.z = z;
  }

  baseY() { return (this.app.settings.seated && this.input.xr) ? 0.5 : 0; }

  // ---------- ball API used by the play ----------
  giveBall(hand) {
    this.hasBall = true;
    if (hand) this.ballHand = hand;
    this.armed.left = this.armed.right = false;
    this.input.pulse(this.ballHand, 0.35, 50);
  }
  takeBall() { this.hasBall = false; }

  ballHandPos(out) {
    if (this.input.xr) {
      const h = this.input.hands[this.ballHand];
      const g = h.grip || this.gloves[this.ballHand];
      tv.set(this.ballHand === 'right' ? -0.045 : 0.045, -0.01, -0.03);
      return out.copy(tv).applyMatrix4(g.matrixWorld);
    }
    this.camera.updateMatrixWorld();
    return out.set(0.2, -0.24, -0.46).applyMatrix4(this.camera.matrixWorld);
  }

  // Ball pose for rendering while you hold it
  poseBall(ballMesh) {
    if (this.input.xr) {
      const h = this.input.hands[this.ballHand];
      if (!h.grip) return;
      this.ballHandPos(ballMesh.position);
      h.grip.getWorldQuaternion(tq);
      ballMesh.quaternion.copy(tq);
    } else {
      this.ballHandPos(ballMesh.position);
      this.camera.getWorldQuaternion(tq);
      ballMesh.quaternion.copy(tq).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.3, 0)));
    }
  }

  ballExtended() {
    if (!this.input.xr) return false;
    const h = this.input.hands[this.ballHand];
    return Math.hypot(h.pos.x - this.head.x, h.pos.z - this.head.z) > 0.38;
  }

  consumeThrow() { const t = this.throwEvent; this.throwEvent = null; return t; }
  consumeHandoff() { const h = this.handoffReq; this.handoffReq = false; return h; }

  tryCatch(ball) {
    if (this.hasBall) return false;
    if (this.input.xr) {
      let best = null, bd = 1e9;
      for (const k of ['left', 'right']) {
        const h = this.input.hands[k];
        if (!h.connected) continue;
        const d = h.pos.distanceTo(ball.pos);
        const r = h.held('grip') || h.held('trigger') ? 0.42 : 0.32;
        if (d < r && d < bd) { bd = d; best = k; }
      }
      if (!best) {
        tv.set(this.head.x + this.fwd.x * 0.15, this.head.y - 0.45, this.head.z + this.fwd.z * 0.15);
        if (tv.distanceTo(ball.pos) < 0.55) best = this.profile && this.profile.hand === 'left' ? 'left' : 'right';
      }
      if (best) { this.ballHand = best; this.input.pulse(best, 0.8, 90); return true; }
      return false;
    }
    tv.copy(this.head);
    return tv.distanceTo(ball.pos) < 1.6;
  }

  kneeling() {
    if (this.input.xr) return this.camera.position.y < this.standH * 0.6;
    return this.input.key('KeyK');
  }

  // ---------- tackles ----------
  beginWrap(need, window, nx, nz) {
    this.wrap = { need, have: 0, t: 0, window, nx, nz };
    this.wrapResult = null;
    this.input.pulseBoth(1.0, 120);
    this.events.push('wrap');
  }
  addWrapLoad(x) { if (this.wrap) { this.wrap.need += x; this.wrap.window = Math.max(0.3, this.wrap.window - 0.15); } }
  consumeWrapResult() { const r = this.wrapResult; this.wrapResult = null; return r; }
  isWrapped() { return !!this.wrap; }
  isDown() { return this.tackled; }
  moveActive(n) { return this.moves[n] > 0; }
  airborne() { return this.jumpY > 0.22; }
  stiffArmAt() { return this.moves.stiff > 0 ? this.stiffPos : null; }
  stumble(t) { this.stumbleT = Math.max(this.stumbleT, t); }
  speedNow() { return Math.hypot(this.vel.x, this.vel.z); }
  gripping() {
    if (this.input.xr) return this.input.hands.left.held('grip') || this.input.hands.right.held('grip');
    return this.input.mouse.right;
  }
  goDown() { this.tackled = true; this.fallT = 0; this.wrap = null; this.input.pulseBoth(1, 200); }

  // ---------- moves ----------
  doMove(name, dir = 0) {
    if (this.cool[name] > 0 || this.tackled) return false;
    const ag = this.stats.agility / 100;
    if (name === 'juke') {
      const side = dir || (this.jukeAlt = -this.jukeAlt);
      const rx = -this.fwd.z, rz = this.fwd.x; // right vector
      const p = 3.2 + ag * 2.6;
      this.burst.set(rx * side * p, 0, rz * side * p);
      this.moves.juke = 0.45; this.cool.juke = 0.75;
      this.input.pulse(side > 0 ? 'right' : 'left', 0.6, 60);
    } else if (name === 'spin') {
      this.moves.spin = 0.5 + ag * 0.15; this.cool.spin = 1.0;
      this.burst.set(this.fwd.x * 1.5, 0, this.fwd.z * 1.5);
      this.input.pulseBoth(0.4, 80);
    } else if (name === 'truck') {
      this.moves.truck = 0.7; this.cool.truck = 1.1;
      this.input.pulseBoth(0.5, 60);
    } else if (name === 'stiff') {
      this.moves.stiff = 0.4; this.cool.stiff = 0.8;
    }
    this.events.push(name);
    return true;
  }

  // ---------- per-frame ----------
  update(dt, ctx, ballMesh) {
    const input = this.input;
    const xr = input.xr;
    const cam = this.camera;
    const st = this.stats;
    for (const k in this.moves) this.moves[k] = Math.max(0, this.moves[k] - dt);
    for (const k in this.cool) this.cool[k] = Math.max(0, this.cool[k] - dt);
    this.stumbleT = Math.max(0, this.stumbleT - dt);

    // --- head tracking ---
    cam.updateMatrixWorld();
    cam.getWorldPosition(this.head);
    cam.getWorldQuaternion(tq);
    tv.set(0, 0, -1).applyQuaternion(tq);
    tv.y = 0;
    if (tv.lengthSq() > 1e-4) this.fwd.copy(tv.normalize());
    this.body.x = this.head.x; this.body.z = this.head.z;
    if (this.lastHead) {
      tv.subVectors(this.head, this.lastHead).divideScalar(Math.max(dt, 1e-3));
      this.vel.x += (tv.x - this.vel.x) * Math.min(1, dt * 10);
      this.vel.z += (tv.z - this.vel.z) * Math.min(1, dt * 10);
    }
    this.lastHead = (this.lastHead || new THREE.Vector3()).copy(this.head);
    const hl = cam.position;
    const lyaw = this.headLocalYaw();
    this.headHist.push({ t: input.time, x: hl.x, y: hl.y, z: hl.z, yaw: lyaw });
    while (this.headHist.length > 2 && input.time - this.headHist[0].t > 0.3) this.headHist.shift();
    if (xr) { this.standH = Math.max(this.standH - dt * 0.002, hl.y, 1.0); }

    const L = input.hands.left, R = input.hands.right;
    const canMove = ctx.canMove && !this.tackled;

    // --- desktop look ---
    if (!xr) {
      if (input.mouse.locked) {
        this.desk.yaw -= input.mouse.dx * 0.0022;
        this.desk.pitch = clamp(this.desk.pitch - input.mouse.dy * 0.0022, -1.3, 1.3);
      }
      if (input.key('ArrowLeft')) this.desk.yaw += dt * 2.2;
      if (input.key('ArrowRight')) this.desk.yaw -= dt * 2.2;
      this.rig.rotation.y = this.desk.yaw;
      const eye = 1.72 * ((this.profile && this.profile.heightCm) || 188) / 188;
      cam.position.set(0, eye - (this.tackled ? 0 : 0), 0);
      cam.rotation.set(this.desk.pitch, 0, 0, 'YXZ');
    }

    // --- turning (VR) ---
    this.turning = 0;
    if (xr && ctx.canTurn !== false) {
      const sx = R.axes.x;
      const mode = this.app.settings.turn;
      if (mode === 'smooth') {
        if (Math.abs(sx) > 0.25) { const a = -sx * 2.2 * dt; this.rotateAroundHead(a); this.turning = Math.abs(sx); }
      } else {
        const ang = mode === 'snap30' ? Math.PI / 6 : Math.PI / 4;
        if (this.snapTurnReady && Math.abs(sx) > 0.75) { this.rotateAroundHead(-Math.sign(sx) * ang); this.snapTurnReady = false; this.turning = 1; }
        if (Math.abs(sx) < 0.3) this.snapTurnReady = true;
      }
    }

    // --- locomotion ---
    let mx = 0, my = 0, sprint = false;
    if (xr) {
      mx = L.axes.x; my = L.axes.y;
      if (L.pressed('stick')) this.sprintLatch = !this.sprintLatch;
      if (Math.hypot(mx, my) < 0.2) this.sprintLatch = false;
      sprint = this.sprintLatch || L.held('trigger');
    } else {
      if (input.key('KeyW')) my -= 1; if (input.key('KeyS')) my += 1;
      if (input.key('KeyA')) mx -= 1; if (input.key('KeyD')) mx += 1;
      sprint = input.key('ShiftLeft') || input.key('ShiftRight');
    }
    const mag = Math.min(1, Math.hypot(mx, my));
    const dead = mag < 0.15;
    // direction basis: head (default) or left controller
    let bx = this.fwd.x, bz = this.fwd.z;
    if (xr && this.app.settings.moveDir === 'hand' && L.connected) {
      L.ray.getWorldQuaternion(tq); tv.set(0, 0, -1).applyQuaternion(tq); tv.y = 0;
      if (tv.lengthSq() > 1e-4) { tv.normalize(); bx = tv.x; bz = tv.z; }
    }
    const rx = -bz, rz = bx;
    let top = this.sprintSpeed() * (sprint && this.stamina > 0.05 ? 1 : 0.68);
    if (this.hasBall && !sprint) top *= 0.95;
    if (this.wrap) top = 0.5;
    if (this.stumbleT > 0) top *= 0.5;
    if (!canMove) top = 0;
    const tx = dead ? 0 : (bx * -my + rx * mx) / Math.max(1, Math.hypot(mx, my)) * top * mag;
    const tz = dead ? 0 : (bz * -my + rz * mx) / Math.max(1, Math.hypot(mx, my)) * top * mag;
    const acc = (5 + st.agility / 100 * 7) * (this.stumbleT > 0 ? 0.4 : 1);
    const dvx = tx - this.locoVel.x, dvz = tz - this.locoVel.z, dv = Math.hypot(dvx, dvz);
    const k = dv > acc * dt ? (acc * dt) / dv : 1;
    this.locoVel.x += dvx * k; this.locoVel.z += dvz * k;
    // stamina
    const moving = Math.hypot(this.locoVel.x, this.locoVel.z) > 3;
    if (sprint && moving && canMove) this.stamina = Math.max(0, this.stamina - dt * (0.09 + (99 - st.stamina) / 49 * 0.16));
    else this.stamina = Math.min(1, this.stamina + dt * 0.18);
    this.burst.multiplyScalar(Math.pow(0.002, dt));
    if (!canMove) this.burst.set(0, 0, 0);
    this.rig.position.x += (this.locoVel.x + this.burst.x) * dt;
    this.rig.position.z += (this.locoVel.z + this.burst.z) * dt;
    this.locoSpeed = Math.hypot(this.locoVel.x, this.locoVel.z) + this.burst.length();

    // --- jumping ---
    const jumpPressed = xr ? R.pressed('a') : input.keyPressed('Space');
    if (ctx.canJump && jumpPressed && this.jumpY <= 0.001 && !this.wrap && canMove) {
      this.vy = 3.1 + st.agility / 100 * 1.0;
      this.events.push('jump');
    }
    if (this.jumpY > 0 || this.vy > 0) {
      this.vy -= 9.81 * dt; this.jumpY += this.vy * dt;
      if (this.jumpY <= 0) { this.jumpY = 0; this.vy = 0; }
    }
    // tackled: drop toward the turf
    if (this.tackled) this.fallT = Math.min(1, this.fallT + dt * 3);
    this.rig.position.y = this.baseY() + this.jumpY - (this.tackled ? 0.45 * Math.sin(this.fallT * Math.PI / 2) : 0);

    // --- moves (buttons + physical gestures) ---
    if (ctx.live && canMove) {
      if (xr) {
        if (L.pressed('a')) this.doMove('juke', Math.abs(L.axes.x) > 0.3 ? Math.sign(L.axes.x) : 0);
        if (R.pressed('b')) this.doMove('spin');
        if (R.pressed('stick')) this.doMove('truck');
        this.detectGestures();
      } else {
        if (input.keyPressed('KeyQ')) this.doMove('juke', input.key('KeyA') ? -1 : input.key('KeyD') ? 1 : 0);
        if (input.keyPressed('KeyE')) this.doMove('spin');
        if (input.keyPressed('KeyF')) this.doMove('truck');
        if (input.keyPressed('KeyR') && this.doMove('stiff')) { this.stiffPos.x = this.head.x + this.fwd.x * 0.8; this.stiffPos.z = this.head.z + this.fwd.z * 0.8; }
      }
    }
    if (!xr && input.keyPressed('KeyH')) this.handoffReq = true;
    if (!xr && input.keyPressed('KeyC')) this.fairCatch = true;
    if (xr && ctx.live && !this.hasBall && (L.pos.y > this.head.y + 0.12 || R.pos.y > this.head.y + 0.12)) this.fairCatch = true;

    // --- break-the-sack ---
    if (this.wrap) {
      const w = this.wrap;
      w.t += dt;
      let e = 0;
      if (xr) {
        for (const h of [L, R]) {
          if (h.hist.length < 2) continue;
          const a = h.hist[h.hist.length - 1], b = h.hist[h.hist.length - 2];
          const s = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.max(1e-3, a.t - b.t);
          e += Math.max(0, s - 1.0) * dt * 0.5;
          for (const btn of ['a', 'b', 'trigger']) if (h.pressed(btn)) e += 0.1;
        }
      } else {
        if (input.keyPressed('Space')) e += 0.2;
        e += (Math.abs(input.mouse.dx) + Math.abs(input.mouse.dy)) * 0.0005;
      }
      w.have += e * (0.6 + st.strength / 100 * 0.8);
      if (w.have >= w.need) {
        this.wrap = null; this.wrapResult = 'free'; this.stumbleT = 0.3;
        this.input.pulseBoth(0.9, 150);
        if (this.profile) this.profile.career.brokenSacks++;
      } else if (w.t >= w.window) {
        this.wrapResult = 'down'; this.goDown();
      } else if (xr && Math.random() < 0.3) this.input.pulseBoth(0.25, 30);
    }

    // --- ball: hold / swap / throw ---
    if (this.hasBall) {
      if (xr) this.updateVRThrow(L, R, ctx);
      else this.updateDeskThrow(dt, ctx);
      if (ballMesh) this.poseBall(ballMesh);
    } else this.desk.charging = false;

    // gloves curl when gripping
    for (const k of ['left', 'right']) {
      const g = this.gloves[k];
      const h = input.hands[k];
      const curl = (xr ? (h.held('grip') ? 1 : 0) : (k === this.ballHand && this.hasBall ? 1 : 0.3)) || (this.hasBall && k === this.ballHand ? 0.8 : 0);
      const sd = k === 'right' ? 1 : -1, ease = Math.min(1, dt * 18);
      for (const f of g.userData.fingers) {
        f.rotation.y += (sd * curl * 1.25 - f.rotation.y) * ease;
        f.userData.tip.rotation.y = f.rotation.y * 1.15;
      }
      g.userData.thumbTip.rotation.y = sd * (0.3 + curl * 0.6);
    }

    this.renderBody(dt);
  }

  rotateAroundHead(a) {
    const r = this.rig;
    tv.subVectors(r.position, this.head); tv.y = 0;
    tv.applyAxisAngle(UP, a);
    r.position.x = this.head.x + tv.x; r.position.z = this.head.z + tv.z;
    r.rotation.y += a;
  }

  detectGestures() {
    const H = this.headHist;
    if (H.length < 4) return;
    const now = H[H.length - 1];
    // samples in the last 0.12 s
    const recent = H.filter((p) => now.t - p.t <= 0.12);
    if (recent.length >= 3) {
      const v = regressVelocity(recent);
      // lateral speed relative to head facing (rig space)
      const rx = Math.cos(now.yaw), rz = -Math.sin(now.yaw);
      const lat = v.x * rx + v.z * rz;
      if (Math.abs(lat) > 1.35 && this.doMove('juke', Math.sign(lat))) { /* physical juke */ }
      const first = recent[0];
      const yawRate = angleWrap(now.yaw - first.yaw) / Math.max(1e-3, now.t - first.t);
      if (Math.abs(yawRate) > 4.2) this.doMove('spin');
    }
    // duck + run = truck stance
    if (this.camera.position.y < this.standH - 0.28 && Math.hypot(this.locoVel.x, this.locoVel.z) > 3) this.doMove('truck');
    // stiff arm: free hand punched forward
    if (this.hasBall) {
      const free = this.ballHand === 'right' ? this.input.hands.left : this.input.hands.right;
      if (free.connected && free.hist.length > 3) {
        const v = regressVelocity(free.hist.filter((p) => now.t - p.t <= 0.08));
        // rig-space head forward
        const fx = -Math.sin(now.yaw), fz = -Math.cos(now.yaw);
        const fwdSpeed = v.x * fx + v.z * fz;
        const reach = (free.lpos.x - now.x) * fx + (free.lpos.z - now.z) * fz;
        if (fwdSpeed > 2.0 && reach > 0.3 && this.doMove('stiff')) {
          this.stiffPos.x = free.pos.x; this.stiffPos.z = free.pos.z;
          this.input.pulse(free.name, 0.7, 70);
        }
      }
    }
  }

  updateVRThrow(L, R, ctx) {
    const hand = this.input.hands[this.ballHand];
    const other = this.ballHand === 'right' ? L : R;
    // swap hands: grab it with the other hand
    if (other.pressed('grip') && other.pos.distanceTo(this.ballHandPos(tv2)) < 0.25) {
      this.ballHand = other.name; this.armed[other.name] = true;
      this.input.pulse(other.name, 0.4, 40);
      return;
    }
    if (hand.held('grip') || hand.held('trigger')) this.armed[hand.name] = true;
    const releasedBtn = (hand.released('grip') && !hand.held('trigger')) || (hand.released('trigger') && !hand.held('grip'));
    if (!(this.armed[hand.name] && releasedBtn)) return;
    this.armed[hand.name] = false;
    // release velocity: regression over ~90 ms, boosted by the peak speed in the last 120 ms
    const t = this.input.time;
    const win = hand.hist.filter((p) => t - p.t <= 0.09);
    const vr = regressVelocity(win.length >= 3 ? win : hand.hist.slice(-4));
    let peak = 0;
    const hs = hand.hist.filter((p) => t - p.t <= 0.13);
    for (let i = 1; i < hs.length; i++) {
      const a = hs[i], b = hs[i - 1];
      peak = Math.max(peak, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.max(1e-3, a.t - b.t));
    }
    const vLocal = new THREE.Vector3(vr.x, vr.y, vr.z); // own vector: helpers below reuse the scratch temps
    const sp = vLocal.length();
    if (sp > 1e-3) vLocal.multiplyScalar(Math.max(sp, peak * 0.85) / sp);
    vLocal.applyQuaternion(this.rig.quaternion);
    if (vLocal.length() < 2.8) {
      // soft release = handoff / pitch intent, keep the ball otherwise
      this.handoffReq = true;
      return;
    }
    if (!ctx.canThrow) return;
    const pos = this.ballHandPos(new THREE.Vector3());
    this.throwEvent = { pos, vel: vLocal, addVel: new THREE.Vector3(this.locoVel.x, 0, this.locoVel.z), duress: !!this.wrap, hand: hand.name };
    this.hasBall = false;
    this.input.pulse(hand.name, 0.6, 50);
    this.events.push('throw');
  }

  updateDeskThrow(dt, ctx) {
    const m = this.input;
    const pw = document.getElementById('power');
    if (m.mousePressed() && m.mouse.locked) { this.desk.charging = true; this.desk.charge = 0; }
    if (this.desk.charging) {
      this.desk.charge = Math.min(1, this.desk.charge + dt / 1.1);
      if (pw) { pw.style.display = 'block'; pw.firstElementChild.style.width = (this.desk.charge * 100) + '%'; }
      if (m.mouseReleased()) {
        this.desk.charging = false;
        if (pw) pw.style.display = 'none';
        if (!ctx.canThrow) return;
        const cam = this.camera;
        cam.getWorldQuaternion(tq);
        const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(tq);
        // add a little loft
        dir.y += 0.12; dir.normalize();
        const st = this.stats;
        const maxV = 17 + 10 * (st.power - 50) / 49;
        const speed = 8 + (maxV - 8) * this.desk.charge;
        const pos = this.ballHandPos(new THREE.Vector3());
        this.throwEvent = { pos, vel: dir.multiplyScalar(speed), preScaled: true, addVel: new THREE.Vector3(this.locoVel.x, 0, this.locoVel.z), duress: !!this.wrap, hand: 'right' };
        this.hasBall = false;
        this.events.push('throw');
      }
    } else if (pw) pw.style.display = 'none';
  }

  renderBody(dt) {
    if (this.bodySlot < 0) return;
    const show = this.app.settings.showBody && this.input.xr && !this.hideBody;
    if (!show) { this.humanoids.hideSlot(this.bodySlot); return; }
    // Fit the body to your real standing eye height: shoulder pads ~28 cm below the eyes.
    const scale = clamp((this.standH - 0.28) / (BODY.hip + BODY.torso + 0.1), 0.7, 1.25);
    const yaw = Math.atan2(this.fwd.x, this.fwd.z);
    this._phase = (this._phase || 0) + dt * (2.5 + this.speedNow() * 1.55);
    const sink = Math.min(0, this.camera.position.y - this.standH) + (this.rig.position.y);
    const a = { x: this.head.x - this.fwd.x * 0.26, y: sink, z: this.head.z - this.fwd.z * 0.26, yaw, speed: this.speedNow(), phase: this._phase, mode: this.hasBall ? 'carry' : 'run', t: 0, scale, hideHead: true, hideArms: true };
    this.humanoids.setPose(this.bodySlot, animPose(a, this._pose || (this._pose = {})));
  }
}
