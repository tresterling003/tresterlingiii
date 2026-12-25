import * as THREE from 'three';
import type { Life } from '../life/life';
import { clamp } from '../sim/rng';
import type { Stage } from '../view/stage';

const WALK = 1.9, RUN = 4.4, DIVE = 2.4, FOV = 68;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** First-person mouse, keyboard and touch, plus the flight between the miniature and full size. */
export class Walker {
  /** 'dive' and 'rise' are the flights in and out. */
  mode: 'off' | 'dive' | 'walk' | 'rise' = 'off';
  onArrive: () => void = () => {};
  onLeft: () => void = () => {};
  onGoals: () => void = () => {};
  /** Left thumb on a touch screen, for drawing the stick. */
  stick: { x: number; y: number; dx: number; dy: number } | null = null;
  locked = false;
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private look = new Map<number, { x: number; y: number; moved: number; t: number; thumb: boolean }>();
  private from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 38 };
  private back: { x: number; y: number; z: number; yaw: number; scale: number } | null = null;
  private t = 0;
  private bob = 0;
  private eye = 1.6;

  constructor(private stage: Stage, private camera: THREE.PerspectiveCamera, private el: HTMLCanvasElement, private life: Life) {
    addEventListener('keydown', (e) => {
      if (this.mode !== 'walk' || e.target instanceof HTMLInputElement || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (e.repeat) return;
      const p = life.panel;
      if (p) {
        const n = Number(k);
        if (n >= 1 && n <= p.choices.length) p.choices[n - 1]!.run();
        else if (k === 'escape' || k === 'b' || k === 'e') life.close();
      } else if (k === 'e') life.use();
      else if (k === 'f') life.use(true);
      else if (k === 'b') life.bag();
      else if (k === 'r') life.bicycle();
      else if (k === 'g') { this.release(); this.onGoals(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; });
    el.addEventListener('mousemove', (e) => { if (this.locked && this.mode === 'walk') this.turn(e.movementX * 0.0023, e.movementY * 0.0023); });
    el.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'walk') return;
      if (this.locked) { life.use(e.button === 2); return; }
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers cannot be captured */ }
      const thumb = e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && !this.stick;
      this.look.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0, t: performance.now(), thumb });
      if (thumb) this.stick = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.look.get(e.pointerId);
      if (!p || this.locked) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.moved += Math.abs(dx) + Math.abs(dy);
      if (p.thumb && this.stick) {
        const l = Math.hypot(e.clientX - this.stick.x, e.clientY - this.stick.y), k = Math.min(1, l / 52) / (l || 1);
        this.stick.dx = (e.clientX - this.stick.x) * k; this.stick.dy = (e.clientY - this.stick.y) * k;
      } else this.turn(-dx * 0.0045, -dy * 0.0045);
      p.x = e.clientX; p.y = e.clientY;
    });
    for (const n of ['pointerup', 'pointercancel'] as const) el.addEventListener(n, (e) => {
      const p = this.look.get(e.pointerId);
      if (!p) return;
      this.look.delete(e.pointerId);
      if (p.thumb) this.stick = null;
      if (this.mode !== 'walk' || n === 'pointercancel' || p.moved > 8 || performance.now() - p.t > 400) return;
      if (e.pointerType === 'mouse') this.lock();
      if (life.target) life.use();
    });
  }
  /** Hide the cursor and look with the mouse. Where that is not allowed, dragging still works. */
  lock(): void { try { void (this.el.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not allowed here */ } }
  tilt(pitch: number): void { this.pitch = clamp(pitch, -1.35, 1.35); this.keepTilt = true; }
  private keepTilt = false;
  release(): void { if (document.pointerLockElement) document.exitPointerLock(); this.look.clear(); this.stick = null; this.keys.clear(); }
  private turn(dx: number, dy: number): void { if (this.life.panel) return; this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.35, 1.35); }

  /** World yaw that the camera looks along. */
  private get heading(): number { return this.yaw + Math.PI - this.stage.place.yaw; }
  private set heading(ry: number) { this.yaw = ry + this.stage.place.yaw + Math.PI; }
  private pose(pos: THREE.Vector3, quat: THREE.Quaternion): void {
    const L = this.life, s = L.seat, me = L.me;
    this.stage.toRoom(s?.x ?? me.x, L.floor + this.eye + Math.sin(this.bob) * 0.018, s?.z ?? me.z, pos);
    quat.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
  }
  /** Shrink into the island. The picture does not jump: the same view is simply rebuilt at full size. */
  get home() { return this.mode === 'off' ? null : this.back; }
  dive(): void {
    const { stage, camera } = this, p = stage.place;
    this.back = { ...p };
    const at = stage.toWorld(camera.position.x, camera.position.y, camera.position.z).clone();
    Object.assign(p, { x: 0, y: 0, z: 0, scale: 1 });
    stage.applyPlacement(true);
    stage.toRoom(at.x, at.y, at.z, this.from.pos);
    this.from.quat.copy(camera.quaternion); this.from.fov = camera.fov;
    this.life.start();
    this.pitch = -0.05;
    this.eye = this.life.eye;
    this.heading = this.life.me.ry;
    this.mode = 'dive'; this.t = 0;
    camera.near = 0.3; camera.far = 900;
  }
  /** Grow back to where the island was sitting. */
  rise(): void {
    this.release();
    this.pose(this.from.pos, this.from.quat); this.from.fov = this.camera.fov;
    this.life.stop();
    this.mode = 'rise'; this.t = 0;
    this.camera.near = 0.3;
  }
  /** Leave at once, for example when a headset session begins. */
  abort(): void { if (this.mode === 'off') return; this.release(); if (this.life.active) this.life.stop(); this.t = 1; this.mode = 'rise'; this.fly(0); }

  private fly(dt: number): void {
    const { stage, camera, back } = this, up = this.mode === 'rise';
    this.t = Math.min(1, this.t + dt / DIVE);
    const k = smooth(this.t), a = new THREE.Vector3(), qa = new THREE.Quaternion();
    if (up) {
      // Where the desk camera stood, measured in this full-size frame.
      const place = { ...stage.place };
      const cam = this.deskCamera();
      Object.assign(stage.place, back!); stage.applyPlacement(true);
      const w = stage.toWorld(cam.pos.x, cam.pos.y, cam.pos.z).clone();
      Object.assign(stage.place, place); stage.applyPlacement(true);
      stage.toRoom(w.x, w.y, w.z, a); qa.copy(cam.quat);
    } else this.pose(a, qa);
    // Cover most of the height quickly, then settle.
    const near = up ? this.from.pos : a, far = up ? a : this.from.pos, q0 = this.from.quat, d = far.distanceTo(near), left = up ? k : 1 - k, r = (Math.pow(d + 1, left) - 1) / d;
    camera.position.copy(near).lerp(far, r);
    camera.quaternion.copy(q0).slerp(qa, k);
    camera.fov = this.from.fov + ((up ? 38 : FOV) - this.from.fov) * k;
    stage.depth = up ? 1 - k : k;
    if (this.t < 1) return;
    if (up) {
      Object.assign(stage.place, back!);
      stage.applyPlacement();
      stage.depth = 0;
      camera.near = 0.02; camera.far = 90; camera.fov = 38;
      this.mode = 'off';
      camera.updateProjectionMatrix();
      this.onLeft();
    } else { this.mode = 'walk'; camera.near = 0.05; stage.lamp.visible = true; this.onArrive(); }
  }
  deskCamera: () => { pos: THREE.Vector3; quat: THREE.Quaternion } = () => ({ pos: new THREE.Vector3(0, 2, 1.6), quat: new THREE.Quaternion() });

  update(dt: number): void {
    const { camera, life, stage } = this;
    if (this.mode === 'off') return;
    if (this.mode !== 'walk') { stage.lamp.visible = false; if (life.active) life.update(dt); this.fly(dt); }
    else {
      if (life.turned) { this.heading = life.me.ry; if (!this.keepTilt) this.pitch = -0.05; this.keepTilt = life.turned = false; }
      const k = this.keys, down = (...n: string[]) => n.some((x) => k.has(x)), stick = this.stick;
      let f = +down('w', 'arrowup') - +down('s', 'arrowdown') - (stick?.dy ?? 0), s = +down('d') - +down('a') + (stick?.dx ?? 0);
      if (!life.panel) this.yaw += (+down('arrowleft', 'q') - +down('arrowright')) * dt * 2.1;
      const len = Math.hypot(f, s);
      if (len > 1) { f /= len; s /= len; }
      const speed = life.riding ? (k.has('shift') || (stick && len > 0.97) ? 8.6 : 5.5) : k.has('shift') || (stick && len > 0.97) ? RUN : WALK, h = this.heading, m = speed * dt;
      if (len > 0.05 && !life.panel) { life.move((Math.sin(h) * f - Math.cos(h) * s) * m, (Math.cos(h) * f + Math.sin(h) * s) * m); this.bob += life.riding ? 0 : dt * speed * 4; }
      const ride = life.ride && this.stage.world.entities.get(life.ride.id);
      if (ride) this.heading += this.stage.village.turning(ride) * dt;
      life.face(this.heading);
      life.update(dt);
      if (life.panel && document.pointerLockElement) document.exitPointerLock();
      this.eye += (life.eye - this.eye) * (1 - Math.exp(-dt * 9));
      const q = new THREE.Quaternion();
      this.pose(camera.position, q);
      camera.quaternion.copy(q);
      camera.fov = FOV;
      const o = stage.toWorld(camera.position.x, camera.position.y, camera.position.z).clone(), d = new THREE.Vector3(0, 0, -1).applyQuaternion(q).applyAxisAngle(new THREE.Vector3(0, 1, 0), -stage.place.yaw);
      life.aim(o, d);
      if (life.hand.parent !== camera) camera.add(life.hand);
      life.hand.position.set(life.job ? 0 : 0.17, life.job ? -0.23 : -0.17 + Math.sin(this.bob) * 0.004, life.job ? -0.46 : -0.38);
      life.hand.rotation.set(life.job ? 0.25 : 0.15, 0.3, 0);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    stage.shadowCentre = camera.position;
  }
}
