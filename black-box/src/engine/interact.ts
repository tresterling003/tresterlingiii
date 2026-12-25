import * as THREE from 'three';
import type { Body, Physics } from './physics';

/** Enough for every object that matters in one room, so nobody has to leave a clue on the floor. */
export const SLOTS = 8;
const V = () => new THREE.Vector3();
const tmpA = V(), tmpB = V(), tmpC = V(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4();

/** One pointing, grabbing thing: a controller, a tracked hand, or the desktop crosshair. */
export class Hand {
  readonly pos = V();
  readonly quat = new THREE.Quaternion();
  readonly origin = V();
  readonly dir = new THREE.Vector3(0, 0, -1);
  /** Fingertip, for poking buttons. Desktop has none. */
  tip: THREE.Vector3 | null = null;
  active = false;
  /** Primary: mouse button, grip, trigger on a target, or pinch. */
  down = false; pressed = false; released = false;
  /** Use the held item. */
  use = false;
  reach = 3;
  held: Item | null = null;
  hover: Target | null = null;
  hoverPoint = V();
  readonly velocity = V();
  drag: { m: Mover; p0: THREE.Vector3; v0: number; hand0: THREE.Vector3; dist: number; near: boolean; t: number; moved: number } | null = null;
  pushing: Button | null = null; pushT = 0;
  private last = V();
  constructor(readonly id: 'desktop' | 'left' | 'right') {}
  get desktop() { return this.id === 'desktop'; }
  pulse: (strength: number, ms: number) => void = () => {};
  /** What is held has been clear of any place it fits. */
  clear = true;
  /** The button is under a fingertip, not held with a trigger. The hand is then still free to take things. */
  poked = false;
  track(dt: number) { if (dt > 0) { tmpA.copy(this.pos).sub(this.last).divideScalar(dt); this.velocity.lerp(tmpA, 0.4); this.last.copy(this.pos); } }
}

export abstract class Target {
  hits: THREE.Mesh[] = [];
  enabled: () => boolean = () => true;
  label: () => string = () => '';
  constructor(readonly id: string) {}
}
const hitMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
/** Invisible box that makes part of an object touchable. */
export function hitBox(t: Target, parent: THREE.Object3D, size: number[], pos: number[] = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), hitMat);
  m.position.fromArray(pos); m.userData.target = t; parent.add(m); t.hits.push(m);
  return m;
}

export interface ItemOptions {
  name: string;
  half: number[];
  /** Pose in the desktop view: offset from the eye, and rotation. */
  view?: { pos: number[]; rot: number[] };
  /** Pose in a VR palm. */
  grip?: { pos: number[]; rot: number[] };
  /** Text read out by "use". */
  text?: string;
  density?: number;
  /** Springs back to its home when released, like a telephone handset. */
  tethered?: boolean;
  /** Just scenery you can pick up. Never glints. */
  dull?: boolean;
}
export type ItemState = 'home' | 'held' | 'inventory' | 'world' | 'used';

export class Item extends Target {
  state: ItemState = 'home';
  slot = -1;
  body: Body | null = null;
  onGrab: (first: boolean, h: Hand) => void = () => {};
  onRelease: () => void = () => {};
  onUse: ((h: Hand) => void) | null = null;
  /** The drawer, lid or door this item starts behind. Until that is open enough to see in, the item is not offered. */
  inside: { m: Mover; min: number } | null = null;
  /** A collectable secret. */
  egg = false;
  /** Speed when thrown on purpose, for things meant to be thrown. */
  throws = 0;
  touched = false;
  private homeParent: THREE.Object3D; private homePos: THREE.Vector3; private homeQuat: THREE.Quaternion;
  constructor(id: string, readonly obj: THREE.Object3D, readonly o: ItemOptions) {
    super(id);
    this.enabled = () => this.state !== 'home' || !this.inside || Math.abs(this.inside.m.value) >= this.inside.min;
    this.homeParent = obj.parent!; this.homePos = obj.position.clone(); this.homeQuat = obj.quaternion.clone();
    this.label = () => o.name;
    const p = 0.012;
    hitBox(this, obj, o.half.map(h => Math.max(0.03, h * 2 + p)));
  }
  goHome() { this.homeParent.add(this.obj); this.obj.position.copy(this.homePos); this.obj.quaternion.copy(this.homeQuat); this.obj.scale.setScalar(1); this.obj.visible = true; this.state = 'home'; }
  setHome(parent: THREE.Object3D, pos: number[], rot: number[]) { this.homeParent = parent; this.homePos.fromArray(pos); this.homeQuat.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])); this.goHome(); }
}

/** Something on a hinge or a rail. */
export class Mover extends Target {
  value = 0; goal: number | null = null;
  locked: () => boolean = () => false;
  onLocked: () => void = () => {};
  onMove: (v: number, speed: number) => void = () => {};
  onLimit: (open: boolean) => void = () => {};
  body: Body | null = null;
  /** What it holds, when it is a container the player might search. */
  contents: Item[] | null = null;
  get empty() { return !!this.contents && !this.contents.some(i => i.state === 'home' && i.obj.visible); }
  private p0: THREE.Vector3; private q0: THREE.Quaternion; private lastRattle = -9;
  constructor(id: string, readonly obj: THREE.Object3D, readonly kind: 'hinge' | 'slide', readonly axis: THREE.Vector3, readonly max: number, name: string) {
    super(id); this.p0 = obj.position.clone(); this.q0 = obj.quaternion.clone();
    this.label = () => name;
  }
  get open() { return Math.abs(this.value) > Math.abs(this.max) * 0.5; }
  set(v: number, quiet = false) {
    const lo = Math.min(0, this.max), hi = Math.max(0, this.max), n = THREE.MathUtils.clamp(v, lo, hi), d = n - this.value;
    if (!d) return;
    const was = this.value; this.value = n;
    if (this.kind === 'slide') this.obj.position.copy(this.p0).addScaledVector(tmpA.copy(this.axis).applyQuaternion(this.q0), n);
    else this.obj.quaternion.copy(this.q0).multiply(tmpQ.setFromAxisAngle(this.axis, n));
    if (!quiet) { this.onMove(n, Math.abs(d)); if ((n === 0 && was !== 0) || (n === this.max && was !== this.max)) this.onLimit(n !== 0); }
  }
  tryLocked(now: number) { if (!this.locked()) return false; if (now - this.lastRattle > 0.7) { this.lastRattle = now; this.onLocked(); } return true; }
  sync() { if (!this.body) return; this.obj.updateWorldMatrix(true, false); this.obj.matrixWorld.decompose(tmpA, tmpQ, tmpB); this.body.setNextKinematicTranslation(tmpA); this.body.setNextKinematicRotation(tmpQ); }
}

export class Button extends Target {
  /** Repeats while held. */
  repeat = false;
  private rest: THREE.Vector3; private pushed = 0;
  constructor(id: string, readonly obj: THREE.Object3D, readonly travel: THREE.Vector3, readonly press: (h: Hand) => void, name: string) { super(id); this.rest = obj.position.clone(); this.label = () => name; }
  poke() { this.pushed = 1; }
  update(dt: number, held: boolean) { const v = held ? 1 : 0; if (this.pushed === v && !v) return; this.pushed = held ? 1 : Math.max(0, this.pushed - dt * 9); this.obj.position.copy(this.rest).addScaledVector(this.travel, this.pushed); }
}

/** A place that accepts particular items: a lock, a frame, a card reader. */
export class Socket extends Target {
  constructor(id: string, readonly accepts: (i: Item) => boolean, readonly place: (i: Item, h: Hand) => void, name: string) { super(id); this.label = () => name; }
}

export class Interactions {
  readonly items = new Map<string, Item>();
  readonly movers = new Map<string, Mover>();
  readonly buttons = new Map<string, Button>();
  readonly sockets = new Map<string, Socket>();
  readonly slots: (Item | null)[] = Array(SLOTS).fill(null);
  /** Floating belt tray used in VR. */
  readonly tray = new THREE.Group();
  onInventory: () => void = () => {};
  onLost: (i: Item) => void = () => {};
  onLand: (i: Item, speed: number) => void = () => {};
  onGrabbed: (i: Item) => void = () => {};
  /** Where the eye is, so nothing can be dropped on the far side of a wall. */
  readonly eye = V();
  /** Desktop inspection: item centred and turned by the mouse. */
  readonly inspect = { on: false, yaw: 0, pitch: 0, dist: 0.42 };
  private ray = new THREE.Raycaster(); private now = 0;
  private falling = new Map<Item, number>();

  constructor(private scene: THREE.Scene, readonly physics: Physics, private bounds: THREE.Box3, private lostSpot: THREE.Vector3) {
    this.tray.visible = false; scene.add(this.tray);
    for (let i = 0; i < SLOTS; i++) {
      const s = new Socket(`slot${i}`, it => !it.o.tethered && !this.slots[i], it => this.stash(it, i), 'Belt slot');
      s.enabled = () => this.tray.visible && !this.slots[i];
      const g = new THREE.Group(); const a = (i - (SLOTS - 1) / 2) * 0.22; g.position.set(Math.sin(a) * 0.55, 0, 0.45 - Math.cos(a) * 0.55); g.name = `slot${i}`;
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0022, 8, 36), new THREE.MeshBasicMaterial({ color: '#c79a55' })));
      hitBox(s, g, [0.12, 0.12, 0.12]); this.tray.add(g); this.sockets.set(s.id, s);
    }
  }
  add<T extends Target>(t: T): T {
    if (t instanceof Item) this.items.set(t.id, t); else if (t instanceof Mover) this.movers.set(t.id, t); else if (t instanceof Button) this.buttons.set(t.id, t); else if (t instanceof Socket) this.sockets.set(t.id, t);
    return t;
  }

  // ---------- finding what a hand points at or touches ----------
  private candidates(h: Hand): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    const push = (t: Target) => { if (t.enabled()) out.push(...t.hits); };
    if (h.held) this.sockets.forEach(s => { if (s.accepts(h.held!)) push(s); });
    else this.items.forEach(i => { if (i.state === 'home' || i.state === 'world' || (i.state === 'inventory' && this.tray.visible)) push(i); });
    if (!h.held || h.desktop) { this.movers.forEach(push); this.buttons.forEach(push); }
    return out;
  }
  private find(h: Hand) {
    h.hover = null;
    const c = this.candidates(h);
    if (!h.desktop) { // touching beats pointing
      let best = 0.07;
      for (const m of c) {
        const t = m.userData.target as Target; if (t instanceof Button) continue;
        const d = this.distance(m, h.pos);
        if (d < best && t instanceof Item && t.state !== 'inventory' && this.hidden(h.pos, t)) continue;
        if (d < best) { best = d - (t instanceof Item ? 0.01 : 0); h.hover = t; h.hoverPoint.copy(h.pos); }
      }
      if (h.hover) return;
    }
    this.ray.set(h.origin, h.dir); this.ray.far = h.reach;
    const wall = this.physics.sight(h.origin, h.dir, h.reach + 0.1);
    const cover = this.physics.sight(h.origin, h.dir, h.reach + 0.1, true);
    for (const hit of this.ray.intersectObjects(c, false)) {
      const t = hit.object.userData.target as Target;
      if (hit.distance > (t instanceof Item ? cover + 0.015 : wall + 0.06)) continue; // never offer what cannot be seen
      h.hover = t; h.hoverPoint.copy(hit.point); return;
    }
  }
  /** Is there furniture between the hand and the middle of this item? */
  private hidden(p: THREE.Vector3, i: Item) { const c = i.obj.getWorldPosition(V()), d = c.clone().sub(p), l = d.length(); return l > 0.04 && this.physics.sight(p, d.divideScalar(l), l, true) < l - 0.06; }
  private distance(m: THREE.Mesh, p: THREE.Vector3) {
    m.updateWorldMatrix(true, false);
    const s = (m.geometry as THREE.BoxGeometry).parameters, q = tmpA.copy(p).applyMatrix4(tmpM.copy(m.matrixWorld).invert());
    return Math.hypot(Math.max(0, Math.abs(q.x) - s.width / 2), Math.max(0, Math.abs(q.y) - s.height / 2), Math.max(0, Math.abs(q.z) - s.depth / 2));
  }

  // ---------- per frame ----------
  update(dt: number, hands: Hand[]) {
    this.now += dt;
    for (const h of hands) if (h.active) { h.track(dt); this.updateHand(h, dt); } else if (h.held) this.release(h);
    for (const b of this.buttons.values()) b.update(dt, hands.some(h => h.pushing === b));
    for (const m of this.movers.values()) {
      if (m.goal !== null) { const d = m.goal - m.value, st = Math.abs(m.max) * dt * 2.1; m.set(m.value + THREE.MathUtils.clamp(d, -st, st)); if (Math.abs(m.goal - m.value) < 1e-5) m.goal = null; }
      m.sync();
    }
    this.physics.step(dt);
    for (const i of this.items.values()) {
      if (i.state !== 'world' || !i.body) continue;
      const p = i.body.translation(), q = i.body.rotation(), v = i.body.linvel(), sp = Math.hypot(v.x, v.y, v.z), prev = this.falling.get(i) ?? 0;
      if (prev - sp > 0.8) this.onLand(i, prev);
      this.falling.set(i, sp);
      i.obj.position.set(p.x, p.y, p.z); i.obj.quaternion.set(q.x, q.y, q.z, q.w);
      if (!this.bounds.containsPoint(i.obj.position)) this.recover(i);
    }
  }

  private updateHand(h: Hand, dt: number) {
    if (h.drag) {
      if (h.released || !h.down) this.endDrag(h); else { this.moveDrag(h, dt); return; }
    }
    if (h.held) this.carry(h, dt);
    this.find(h);
    // Pushing: poke with a fingertip, or press the primary while pointing.
    if (h.tip && !h.held) {
      let on: Button | null = null;
      for (const b of this.buttons.values()) if (b.enabled() && b.hits.some(m => this.distance(m, h.tip!) < 0.004)) { on = b; break; }
      // One press per approach: sliding onto a neighbouring key does nothing until the finger lifts.
      if (on && !h.pushing) { h.pushing = on; h.poked = true; h.pushT = -0.45; this.fire(on, h); }
      else if (!on && h.pushing && !h.down) h.pushing = null; // lifted
    }
    if (h.pushing) {
      if (h.pushing.repeat) { h.pushT += dt; if (h.pushT > 0.11) { h.pushT = 0; this.fire(h.pushing, h); } }
      if (h.released) h.pushing = null;
    }
    if (h.held) {
      const s = h.hover;
      // A real hand puts things in by touch. Something just lifted off a place must first come clear of it, or it would snap straight back.
      const at = !h.desktop && s instanceof Socket && !/^slot\d$/.test(s.id) && this.touching(s, h.held, 0.035); if (!at) h.clear = true;
      if (s instanceof Socket && (h.desktop ? h.pressed : at && h.clear)) { h.pulse(0.7, 60); s.place(h.held, h); return; }
      if (h.desktop && h.pressed && s) { this.begin(h, s); return; }
      if (h.use || (h.desktop && h.pressed && !s)) { h.held.onUse?.(h); return; }
      if (!h.desktop && h.released) {
        const slot = s instanceof Socket && h.hoverPoint.distanceTo(h.pos) < 0.3 ? s : null; // near, not just pointed at from across the room
        if (slot) slot.place(h.held, h); else this.release(h);
      }
      return;
    }
    if (h.pressed && h.hover) this.begin(h, h.hover);
  }
  private touching(s: Socket, i: Item, r: number) { i.obj.getWorldPosition(tmpC); const p = tmpC.clone(); return s.hits.some(m => this.distance(m, p) < r + Math.min(0.05, Math.max(...i.o.half))); }
  private fire(b: Button, h: Hand) { b.poke(); h.pulse(0.45, 25); b.press(h); }

  private begin(h: Hand, t: Target) {
    if (t instanceof Item) this.grab(h, t);
    else if (t instanceof Button) { h.pushing = t; h.poked = false; h.pushT = -0.45; this.fire(t, h); }
    else if (t instanceof Mover) {
      if (t.tryLocked(this.now)) { h.pulse(0.9, 50); return; }
      t.goal = null;
      h.drag = { m: t, p0: h.hoverPoint.clone(), v0: t.value, hand0: h.pos.clone(), dist: h.hoverPoint.distanceTo(h.origin), near: !h.desktop && h.hoverPoint.distanceTo(h.pos) < 0.12, t: 0, moved: 0 };
      h.pulse(0.3, 20);
    }
  }
  private moveDrag(h: Hand, dt: number) {
    const d = h.drag!, m = d.m; d.t += dt;
    const to = d.near ? tmpB.copy(d.p0).add(h.pos).sub(d.hand0) : tmpB.copy(h.origin).addScaledVector(h.dir, d.dist).addScaledVector(tmpC.copy(h.pos).sub(d.hand0), h.desktop ? 0 : 1);
    const parent = m.obj.parent!; parent.updateWorldMatrix(true, false);
    const inv = tmpM.copy(parent.matrixWorld).invert(), a = d.p0.clone().applyMatrix4(inv), b = to.clone().applyMatrix4(inv);
    const ax = m.axis.clone().applyQuaternion(tmpQ.setFromRotationMatrix(m.obj.matrix.clone()));
    let v: number;
    if (m.kind === 'slide') v = d.v0 + b.sub(a).dot(m.axis.clone().applyQuaternion(m.obj.quaternion));
    else {
      a.sub(m.obj.position); b.sub(m.obj.position); a.addScaledVector(ax, -a.dot(ax)); b.addScaledVector(ax, -b.dot(ax));
      v = d.v0 + Math.atan2(a.clone().cross(b).dot(ax), a.dot(b));
    }
    const before = m.value; m.set(m.value + (v - m.value) * Math.min(1, dt * 18)); d.moved += Math.abs(m.value - before);
    if (Math.abs(m.value - before) > Math.abs(m.max) * 0.01) h.pulse(0.12, 10);
  }
  private endDrag(h: Hand) {
    const d = h.drag!; h.drag = null;
    if (d.t < 0.3 && d.moved < Math.abs(d.m.max) * 0.12) d.m.goal = Math.abs(d.v0) > Math.abs(d.m.max) * 0.5 ? 0 : d.m.max; // a tap opens or closes
  }

  // ---------- items ----------
  grab(h: Hand, i: Item) {
    if (h.held) this.release(h);
    if (i.state === 'inventory') { this.slots[i.slot] = null; i.slot = -1; this.onInventory(); }
    if (i.body) { this.physics.remove(i.body); i.body = null; }
    this.scene.attach(i.obj); i.obj.scale.setScalar(1); i.obj.visible = true;
    const first = !i.touched; i.touched = true; i.state = 'held'; h.held = i; h.clear = false; h.pushing = null;
    h.pulse(0.5, 35); i.onGrab(first, h); this.onGrabbed(i);
  }
  private carry(h: Hand, dt: number) {
    const i = h.held!, k = 1 - Math.exp(-dt * (h.desktop ? 16 : 34)), pose = h.desktop ? i.o.view : i.o.grip;
    const p = pose?.pos ?? (h.desktop ? [0.17, -0.15, -0.42] : [0, 0, -0.03]), r = pose?.rot ?? [0, 0, 0];
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]));
    const to = tmpA.fromArray(p);
    if (h.desktop && this.inspect.on) { to.set(0, 0, -this.inspect.dist); q.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.inspect.pitch, this.inspect.yaw, 0, 'XYZ'))); }
    to.applyQuaternion(h.quat).add(h.pos); q.premultiply(h.quat);
    i.obj.position.lerp(to, k); i.obj.quaternion.slerp(q, k);
  }
  release(h: Hand, toss = 1) {
    const i = h.held; if (!i) return; h.held = null; i.onRelease();
    if (i.o.tethered) { i.goHome(); return; }
    const speed = h.desktop ? 0 : h.velocity.length();
    const dir = i.obj.position.clone().sub(this.eye), len = dir.length(); dir.normalize();
    const wall = this.physics.sight(this.eye, dir, len + 0.1);
    if (wall < len + 0.03) i.obj.position.copy(this.eye).addScaledVector(dir, Math.max(0.05, wall - 0.08));
    // Real throws get a little help, because tracked hands lose speed at the moment of letting go.
    this.toWorld(i, h.desktop ? h.dir.clone().multiplyScalar(0.5 * toss) : h.velocity.clone().multiplyScalar(i.throws && speed > 1 ? 1.35 : 1));
  }
  /** Lets go of something on purpose, hard, along the line of sight. */
  throwItem(h: Hand) { const i = h.held; if (!i || !i.throws) return; h.held = null; i.onRelease(); const v = h.dir.clone().multiplyScalar(i.throws); v.y += i.throws * 0.16; i.obj.position.copy(h.origin).addScaledVector(h.dir, 0.35); this.toWorld(i, v); }
  toWorld(i: Item, vel = V()) {
    this.scene.attach(i.obj); i.obj.scale.setScalar(1); i.obj.visible = true; i.state = 'world';
    i.body = this.physics.drop(i.obj.position, i.obj.quaternion, tmpA.fromArray(i.o.half), vel, i.o.density ?? 700);
  }
  stash(i: Item, at = this.slots.indexOf(null)): boolean {
    if (at < 0 || i.o.tethered || i.state === 'used') return false;
    if (i.body) { this.physics.remove(i.body); i.body = null; }
    for (const h of this.hands()) if (h.held === i) { h.held = null; i.onRelease(); }
    this.slots[at] = i; i.slot = at; i.state = 'inventory'; i.touched = true;
    this.tray.getObjectByName(`slot${at}`)!.add(i.obj);
    i.obj.position.set(0, 0, 0); i.obj.rotation.set(0.5, 0.4, 0); i.obj.scale.setScalar(Math.min(1, 0.045 / Math.max(...i.o.half)));
    this.onInventory(); return true;
  }
  hands: () => Hand[] = () => [];
  /** Removes an item from play, for example a photograph now fixed in its frame. */
  consume(i: Item) {
    for (const h of this.hands()) if (h.held === i) { h.held = null; i.onRelease(); }
    if (i.body) { this.physics.remove(i.body); i.body = null; }
    if (i.slot >= 0) { this.slots[i.slot] = null; i.slot = -1; this.onInventory(); }
    i.state = 'used'; i.obj.visible = false; i.touched = true;
  }
  recover(i: Item) {
    if (i.body) { this.physics.remove(i.body); i.body = null; }
    i.obj.position.copy(this.lostSpot).add(tmpA.set((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3)); i.obj.quaternion.identity();
    this.toWorld(i); this.onLost(i);
  }
}
