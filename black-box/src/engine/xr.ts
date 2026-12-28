import * as THREE from 'three';
import { Hand, type Interactions } from './interact';
import type { Nav } from './nav';

const FINGERS = [[0.024, 0.0, -0.03, 0.036], [0.009, 0.004, -0.045, 0.043], [-0.007, 0.003, -0.043, 0.04], [-0.022, 0.0, -0.036, 0.032]];
const JOINTS = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip', ...['index', 'middle', 'ring', 'pinky'].flatMap(f => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(j => `${f}-finger-${j}`))];

/** A gloved hand made of capsules. Follows tracked joints, or curls with the controller grip. */
class Glove {
  readonly mesh: THREE.InstancedMesh; private a = new THREE.Vector3(); private b = new THREE.Vector3(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private i = 0;
  constructor(mat: THREE.Material) { this.mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1, 1, 5, 10), mat, 26); this.mesh.frustumCulled = false; this.mesh.visible = false; }
  private bone(r: number, wide = 1) { const d = this.b.clone().sub(this.a), l = d.length(); this.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); this.s.set(r * wide, Math.max(r, l * 0.62), r); this.m.compose(this.a.clone().add(this.b).multiplyScalar(0.5), this.q, this.s); this.mesh.setMatrixAt(this.i++, this.m); }
  private end() { this.m.makeScale(0, 0, 0); while (this.i < 26) this.mesh.setMatrixAt(this.i++, this.m); this.i = 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = true; }
  /** Controller pose: finger curl 0 open .. 1 fist, index separately. */
  curl(pos: THREE.Vector3, quat: THREE.Quaternion, side: number, grip: number, index: number) {
    const W = (x: number, y: number, z: number, o: THREE.Vector3) => o.set(x * side, y, z).applyQuaternion(quat).add(pos);
    for (let k = 0; k < 4; k++) { W(FINGERS[k][0] * 0.55, -0.004, 0.045, this.a); W(FINGERS[k][0], FINGERS[k][1], FINGERS[k][2], this.b); this.bone(0.0115); }
    FINGERS.forEach(([x, y, z, len], k) => { const c = k ? grip : index; let ang = 0.15 + c * 1.25, py = y, pz = z; W(x, py, pz, this.a); for (let j = 0; j < 3; j++) { const l = len * [1, 0.68, 0.55][j]; py -= Math.sin(ang) * l; pz -= Math.cos(ang) * l; W(x, py, pz, this.b); this.bone(0.0088 - j * 0.0009); this.a.copy(this.b); ang += 0.2 + c * 0.95; } });
    W(0.018, -0.006, 0.03, this.a); W(0.043, -0.012, -0.002, this.b); this.bone(0.0115); this.a.copy(this.b); W(0.044 - grip * 0.02, -0.022, -0.034, this.b); this.bone(0.0098); this.a.copy(this.b); W(0.037 - grip * 0.028, -0.026 - grip * 0.012, -0.055, this.b); this.bone(0.009);
    W(0, -0.003, 0.05, this.a); W(0, -0.004, 0.095, this.b); this.bone(0.024, 1.15); this.end();
  }
  joints(get: (n: string) => THREE.Object3D | undefined) {
    const pair = (p: string, q: string, r: number) => { const x = get(p), y = get(q); if (!x || !y) return; x.getWorldPosition(this.a); y.getWorldPosition(this.b); if (this.a.distanceToSquared(this.b) > 1e-8) this.bone(r); };
    for (let i = 1; i < JOINTS.length - 1; i++) if (!JOINTS[i].endsWith('tip')) pair(JOINTS[i], JOINTS[i + 1], JOINTS[i].includes('metacarpal') ? 0.0115 : 0.0085);
    pair('wrist', 'middle-finger-metacarpal', 0.021); this.end();
  }
}

/** Headset session: controllers, tracked hands, turning, walking, teleporting, comfort. */
export class XRInput {
  readonly rig = new THREE.Group();
  readonly hands = [new Hand('left'), new Hand('right')];
  leftHanded = false; seated = false; smooth = true; snap = true; vignette = true;
  onMenu: () => void = () => {}; onTray: () => void = () => {}; onHint: () => void = () => {}; onStep: () => void = () => {};
  /** Lets an open panel take the pointer. Return true when it did. */
  panel: (h: Hand) => boolean = () => false;
  private src: { ray: THREE.Object3D; grip: THREE.Object3D; hand: THREE.Object3D & { joints?: Record<string, THREE.Object3D> }; input: XRInputSource | null; glove: Glove; line: THREE.Line; prev: boolean[]; by: number; sel: boolean; was: boolean }[] = [];
  private aim = { from: -1, ok: false, at: new THREE.Vector3() }; private marker = new THREE.Group(); private arc: THREE.Line; private turned = false; private stickUp = [false, false];
  private tunnel: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private stride = 0;
  private nav!: Nav; private ix!: Interactions; private loose: THREE.Object3D[] = [];
  /** Enters a room. The session, the controllers and the player's hands carry on. */
  attach(scene: THREE.Scene, nav: Nav, ix: Interactions, gloveMat: THREE.Material) {
    this.nav = nav; this.ix = ix; this.rig.userData.keep = true; this.cam.userData.keep = true; scene.add(this.rig, ...this.loose); for (const s of this.src) s.glove.mesh.material = gloveMat;
    for (const h of this.hands) { h.held = h.hover = null; h.drag = null; h.pushing = null; } this.marker.visible = this.arc.visible = false;
  }
  constructor(r: THREE.WebGLRenderer, private cam: THREE.PerspectiveCamera) {
    const scene = { add: (...o: THREE.Object3D[]) => { for (const x of o) x.userData.keep = true; this.loose.push(...o); } }, gloveMat = new THREE.MeshBasicMaterial();
    for (let i = 0; i < 2; i++) {
      const ray = r.xr.getController(i), grip = r.xr.getControllerGrip(i), hand = r.xr.getHand(i) as never, glove = new Glove(gloveMat);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: '#d9b978', transparent: true, opacity: 0.35 })); line.visible = false; line.frustumCulled = false; scene.add(line);
      const s = { ray, grip, hand, input: null as XRInputSource | null, glove, line, prev: [] as boolean[], by: -1, sel: false, was: false }; this.src.push(s);
      this.rig.add(ray, grip, hand); scene.add(glove.mesh);
      const evs = ray as unknown as THREE.Object3D<THREE.Object3DEventMap & Record<string, { data?: XRInputSource }>>;
      evs.addEventListener('connected', e => { s.input = (e as { data?: XRInputSource }).data ?? null; }); evs.addEventListener('disconnected', () => { s.input = null; glove.mesh.visible = false; line.visible = false; });
      evs.addEventListener('selectstart', () => { s.sel = true; }); evs.addEventListener('selectend', () => { s.sel = false; });
    }
    this.arc = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(31 * 3), 3)), new THREE.LineBasicMaterial({ color: '#ffd08a' })); this.arc.frustumCulled = false;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.2, 40), new THREE.MeshBasicMaterial({ color: '#ffd08a', transparent: true, opacity: 0.9 })); ring.rotation.x = -Math.PI / 2; this.marker.add(ring); this.marker.visible = this.arc.visible = false; scene.add(this.marker, this.arc);
    const tg = new THREE.RingGeometry(0.105, 0.9, 40, 1), al = new Float32Array(tg.attributes.position.count * 4); for (let i = 0; i < al.length / 4; i++) al[i * 4 + 3] = Math.hypot(tg.attributes.position.getX(i), tg.attributes.position.getY(i)) > 0.2 ? 1 : 0; tg.setAttribute('color', new THREE.BufferAttribute(al, 4));
    this.tunnel = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, opacity: 0 })); this.tunnel.position.z = -0.15; this.tunnel.renderOrder = 999; this.tunnel.visible = false; cam.add(this.tunnel);
  }
  get head() { return this.cam.getWorldPosition(new THREE.Vector3()); }
  /** Puts the player's head over a floor spot, facing yaw. */
  placeAt(x: number, z: number, yaw?: number) {
    if (yaw !== undefined) { const d = new THREE.Euler().setFromQuaternion(this.cam.quaternion, 'YXZ').y; this.rig.rotation.y = yaw - d; }
    this.rig.position.set(0, 0, 0); this.rig.updateMatrixWorld(true); const h = this.head; this.rig.position.set(x - h.x, 0, z - h.z); this.rig.updateMatrixWorld(true); this.floor();
    if (this.nav) this.nav.safe = { x, z };
  }
  /** Stands on whatever floor is under the head. */
  floor() { const h = this.head; this.rig.position.y = (this.seated ? 0.42 : 0) + (this.nav?.height(h.x, h.z) ?? 0); this.rig.updateMatrixWorld(true); }
  private turn(a: number) { const h = this.head; this.rig.rotation.y += a; this.placeAt(h.x, h.z); }

  update(dt: number) {
    this.rig.updateMatrixWorld(true); let moving = 0; const head = this.head, back = this.nav.hold(head.x, head.z); // whoever steps through a wall in their own room stays on this side of it here
    if (back) { this.rig.position.x += back.x - head.x; this.rig.position.z += back.z - head.z; head.x = back.x; head.z = back.z; } this.floor(); head.copy(this.head); this.aim.from = -1;
    const q = new THREE.Quaternion();
    this.src.forEach((s, i) => {
      const inp = s.input; if (!inp || inp.handedness === 'none') return;
      const left = inp.handedness === 'left', h = this.hands[left ? 0 : 1], pad = inp.gamepad, tracked = !!inp.hand && !!s.hand.joints?.wrist;
      h.active = true; s.ray.getWorldPosition(h.origin); s.ray.getWorldQuaternion(q); h.dir.set(0, 0, -1).applyQuaternion(q);
      h.pulse = (a, ms) => { const act = (pad as unknown as { hapticActuators?: { pulse(a: number, m: number): void }[] })?.hapticActuators?.[0]; act?.pulse(a, ms); };
      let prim: boolean, use = false; const grab = !!h.held || !!h.drag;
      if (tracked) {
        const j = s.hand.joints!, tip = j['index-finger-tip'], th = j['thumb-tip'];
        th.getWorldPosition(h.pos).lerp(tip.getWorldPosition(new THREE.Vector3()), 0.5); j.wrist.getWorldQuaternion(h.quat); h.tip = tip.getWorldPosition(h.tip ?? new THREE.Vector3());
        prim = s.sel; s.glove.joints(n => j[n]);
      } else {
        s.grip.getWorldPosition(h.pos); s.ray.getWorldQuaternion(h.quat);
        const trig = !!pad?.buttons[0]?.pressed, grip = !!pad?.buttons[1]?.pressed;
        const busy = grab || (!!h.pushing && !h.poked); if (!busy) s.by = grip ? 1 : 0; // remember which button is doing the holding
        prim = busy ? (s.by ? grip : trig) : trig || grip; use = !!h.held && s.by === 1 && trig && !s.prev[0];
        const btn = (n: number) => !!pad?.buttons[n]?.pressed && !s.prev[n], main = left === this.leftHanded;
        if (btn(5)) main ? this.onMenu() : this.onTray(); if (btn(4)) main ? this.onHint() : this.onTray();
        s.prev = pad ? pad.buttons.map(b => b.pressed) : [];
        h.tip = new THREE.Vector3((left ? 1 : -1) * -0.024, -0.012, -0.125).applyQuaternion(h.quat).add(h.pos);
        s.glove.curl(h.pos, h.quat, left ? -1 : 1, h.held ? 0.85 : pad?.buttons[1]?.value ?? 0, h.held ? 0.7 : pad?.buttons[0]?.value ?? 0);
        // sticks: the main hand turns, the other walks (pushed in: runs). The main one pushed forward points a teleport; without walking, both do
        const ax = pad?.axes[2] ?? 0, ay = pad?.axes[3] ?? 0;
        if (main) { if (this.snap) { if (Math.abs(ax) > 0.7 && !this.turned) { this.turn(-Math.sign(ax) * Math.PI / 6); this.turned = true; } else if (Math.abs(ax) < 0.4) this.turned = false; } else if (Math.abs(ax) > 0.15) { this.turn(-ax * dt * 1.9); moving = Math.abs(ax); } }
        const tele = ay < -0.7 && Math.abs(ax) < 0.6 && (main || !this.smooth);
        if (tele) { this.point(h, head); this.aim.from = i; this.stickUp[i] = true; } else if (this.stickUp[i]) { this.stickUp[i] = false; this.jump(); }
        const push = Math.min(1, Math.hypot(ax, ay)), dead = 0.15; if (!main && this.smooth && push > dead) {
          const yaw = new THREE.Euler().setFromQuaternion(this.cam.getWorldQuaternion(q), 'YXZ').y, v = (pad?.buttons[3]?.pressed ? 2.6 : 1.6) * dt * (push - dead) / (1 - dead) / push, p = { x: head.x, z: head.z };
          this.nav.move(p, (Math.cos(yaw) * ax + Math.sin(yaw) * ay) * v, (-Math.sin(yaw) * ax + Math.cos(yaw) * ay) * v); this.rig.position.x += p.x - head.x; this.rig.position.z += p.z - head.z; moving = Math.hypot(p.x - head.x, p.z - head.z) > 0.0005 ? 1 : 0;
          this.stride += Math.hypot(p.x - head.x, p.z - head.z); if (this.stride > 0.72) { this.stride = 0; this.onStep(); }
        }
      }
      h.pressed = prim && !s.was; h.released = !prim && s.was; h.down = prim; s.was = prim; h.use = use;
      if (this.panel(h)) { h.pressed = h.down = false; h.use = false; s.line.visible = true; this.stretch(s.line, h, 1.4); return; }
      if (tracked && !h.held && !h.drag && !h.pushing && !h.hover) { if (h.down && h.dir.y < -0.12) { this.point(h, head); this.aim.from = i; this.stickUp[i] = true; } else if (this.stickUp[i]) { this.stickUp[i] = false; if (h.released) this.jump(); } }
      s.line.visible = !h.held && !!h.hover && h.hoverPoint.distanceTo(h.pos) > 0.1; if (s.line.visible) this.stretch(s.line, h, h.hoverPoint.distanceTo(h.origin));
    });
    this.hands.forEach((h, k) => { if (!this.src.some(s => s.input?.handedness === (k ? 'right' : 'left'))) h.active = false; });
    this.marker.visible = this.arc.visible = this.aim.from >= 0; if (this.aim.from >= 0) { const c = this.aim.ok ? '#ffd08a' : '#a33a30'; (this.arc.material as THREE.LineBasicMaterial).color.set(c); this.marker.visible = this.aim.ok; this.marker.position.copy(this.aim.at); }
    const t = this.tunnel.material; t.opacity += ((moving && this.vignette ? 0.92 : 0) - t.opacity) * Math.min(1, dt * 8); this.tunnel.visible = t.opacity > 0.01;
    // belt tray floats at waist height in front of the player
    if (this.ix.tray.visible) { const yaw = new THREE.Euler().setFromQuaternion(this.cam.getWorldQuaternion(q), 'YXZ').y, to = new THREE.Vector3(-Math.sin(yaw) * 0.42, 0, -Math.cos(yaw) * 0.42).add(head); to.y = head.y - 0.42; if (this.ix.tray.position.distanceTo(to) > 0.35) this.ix.tray.position.lerp(to, Math.min(1, dt * 6)); this.ix.tray.rotation.set(0, yaw, 0); }
  }
  openTray(on: boolean) { if (!this.ix) return; this.ix.tray.visible = on; if (on) { const h = this.head; this.ix.tray.position.set(h.x, h.y - 5, h.z); } }
  private stretch(l: THREE.Line, h: Hand, d: number) { l.position.copy(h.origin); l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), h.dir); l.scale.set(1, 1, d); }
  private point(h: Hand, head: THREE.Vector3) {
    const p = h.origin.clone(), v = h.dir.clone().multiplyScalar(5.2), a = this.arc.geometry.attributes.position as THREE.BufferAttribute; let end = false;
    for (let i = 0; i <= 30; i++) { a.setXYZ(i, p.x, end ? p.y : Math.max(p.y, this.nav.height(p.x, p.z) + 0.01), p.z); if (!end) { p.addScaledVector(v, 0.04); v.y -= 9.8 * 0.04; const f = this.nav.height(p.x, p.z); if (p.y <= f) { end = true; p.y = f + 0.01; } } }
    a.needsUpdate = true; this.aim.at.copy(p); this.aim.ok = end && this.nav.free(p.x, p.z) && this.nav.clear(head.x, head.z, p.x, p.z);
  }
  private jump() { if (!this.aim.ok) return; this.placeAt(this.aim.at.x, this.aim.at.z); this.aim.ok = false; this.onStep(); }
}
