import * as THREE from 'three';
import { clamp } from '../sim/rng';
import { WORLD_R } from '../sim/terrain';
import { MAX_SCALE, type Spot, type Stage } from '../view/stage';
import type { Toolbox } from './tools';

/** The island never leaves this point in the room; the camera orbits by tilting while the island turns. */
export const TARGET = new THREE.Vector3(0, 0.9, 0);
const DIST = 1.75, MIN = 1 / 260;

/** Mouse, touch and keyboard. Moves the same island placement that the headset controllers move. */
export class DesktopInput {
  pitch = 0.6;
  enabled = true;
  onPick: (origin: THREE.Vector3, dir: THREE.Vector3) => void = () => {};
  private pointers = new Map<number, { x: number; y: number }>();
  private mode: 'none' | 'turn' | 'pan' | 'tool' | 'pinch' = 'none';
  private moved = 0;
  private down = { x: 0, y: 0 };
  private hover: { x: number; y: number } | null = null;
  private grab: Spot | null = null;
  private pinch = { d: 1, a: 0, x: 0, y: 0 };
  private keys = new Set<string>();
  private spin = 0;
  private cast = new THREE.Raycaster();
  private goal: { x: number; z: number; scale: number } | null = null;

  constructor(private stage: Stage, private camera: THREE.PerspectiveCamera, private el: HTMLElement, private tools: Toolbox) {
    el.addEventListener('pointerdown', (e) => this.press(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel'] as const) el.addEventListener(t, (e) => this.release(e, t === 'pointercancel'));
    el.addEventListener('pointerleave', () => (this.hover = null));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.goal = null; this.zoom(Math.exp(-clamp(e.deltaY, -240, 240) * 0.0016), e.clientX, e.clientY); }, { passive: false });
    addEventListener('keydown', (e) => { if (!(e.target instanceof HTMLInputElement) && !e.metaKey && !e.ctrlKey) this.keys.add(e.key.toLowerCase()); });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
  }

  private aim(x: number, y: number): THREE.Ray {
    const r = this.el.getBoundingClientRect();
    this.cast.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera);
    return this.cast.ray;
  }
  private spotAt(x: number, y: number): Spot | null { const r = this.aim(x, y); return this.stage.ground(r.origin, r.direction); }

  private press(e: PointerEvent): void {
    if (!this.enabled) return;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers cannot be captured */ }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.goal = null; this.spin = 0; this.moved = 0;
    this.down = this.hover = { x: e.clientX, y: e.clientY };
    if (this.pointers.size === 2) { this.tools.cancel(); this.mode = 'pinch'; this.pinch = this.measure(); return; }
    if (this.pointers.size > 2) return;
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) this.mode = 'pan';
    else if (e.button === 2 || !this.tools.usesGround) this.mode = 'turn';
    else {
      const at = this.spotAt(e.clientX, e.clientY);
      this.mode = at ? 'tool' : 'turn';
      if (at) { this.grab = at; this.tools.begin(at); }
    }
  }
  private measure() {
    const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  private move(e: PointerEvent): void {
    this.hover = { x: e.clientX, y: e.clientY };
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.mode === 'pinch' && this.pointers.size >= 2) {
      const n = this.measure(), o = this.pinch;
      this.zoom(n.d / o.d, n.x, n.y);
      this.turn(-Math.atan2(Math.sin(n.a - o.a), Math.cos(n.a - o.a)));
      this.pan(n.x - o.x, n.y - o.y);
      this.pinch = n;
    } else if (this.mode === 'turn') { this.turn(dx * 0.006); this.spin = dx * 0.006; this.pitch = clamp(this.pitch + dy * 0.005, 0.08, 1.5); }
    else if (this.mode === 'pan') this.pan(dx, dy);
  }
  private release(e: PointerEvent, cancelled: boolean): void {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.mode === 'tool') this.tools.end();
    if (this.mode === 'turn' && !cancelled && this.moved < 7 && e.button === 0) { const r = this.aim(e.clientX, e.clientY); this.onPick(r.origin.clone(), r.direction.clone()); }
    if (this.mode === 'pinch' && this.pointers.size === 1) { this.mode = 'none'; return; }
    if (!this.pointers.size) this.mode = 'none';
  }

  private turn(by: number): void {
    const p = this.stage.place, c = Math.cos(by), s = Math.sin(by), x = p.x - TARGET.x, z = p.z - TARGET.z;
    p.x = TARGET.x + x * c + z * s; p.z = TARGET.z - x * s + z * c; p.yaw += by;
  }
  private pan(dx: number, dy: number): void {
    this.stage.followed = null;
    const k = (2 * DIST * Math.tan((this.camera.fov * Math.PI) / 360)) / this.el.clientHeight;
    this.stage.place.x += dx * k; this.stage.place.z += (dy * k) / Math.max(0.35, Math.sin(this.pitch));
  }
  private zoom(k: number, sx?: number, sy?: number): void {
    const p = this.stage.place, to = clamp(p.scale * k, MIN, MAX_SCALE), f = to / p.scale;
    let ax = TARGET.x, az = TARGET.z;
    if (sx !== undefined && !this.stage.followed) {
      const at = this.spotAt(sx, sy!);
      if (at) { const q = this.stage.toRoom(at.x, at.y, at.z); ax = q.x; az = q.z; }
    }
    p.x = ax + (p.x - ax) * f; p.z = az + (p.z - az) * f; p.scale = to;
  }
  zoomBy(k: number): void { this.goal = null; this.zoom(k); }

  /** Glide until this world point is centred. */
  focus(x: number, z: number, scale = Math.max(this.stage.place.scale, 1 / 34)): void { this.goal = { x, z, scale }; }
  home(): void { this.stage.followed = null; this.goal = { x: 0, z: 0, scale: this.homeScale() }; }
  /** Fit the whole island on narrow phone screens as well as wide ones. */
  homeScale(): number { return clamp((Math.min(1, this.camera.aspect * 0.68) * 0.74) / 100, MIN, 1 / 90); }

  /** Where the camera stands for the current tilt. */
  camPose(): { pos: THREE.Vector3; quat: THREE.Quaternion } {
    const c = new THREE.PerspectiveCamera();
    c.position.set(TARGET.x, TARGET.y + Math.sin(this.pitch) * DIST, TARGET.z + Math.cos(this.pitch) * DIST);
    c.lookAt(TARGET.x, TARGET.y - 0.07, TARGET.z);
    return { pos: c.position, quat: c.quaternion };
  }
  private centreOn(x: number, z: number, k: number): void {
    const p = this.stage.place, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    p.x += (TARGET.x - (x * c + z * s) * p.scale - p.x) * k;
    p.z += (TARGET.z - (-x * s + z * c) * p.scale - p.z) * k;
  }

  update(dt: number): void {
    const { stage } = this, p = stage.place, ease = 1 - Math.exp(-dt * 5);
    if (this.enabled) {
      const k = this.keys, step = dt * 700;
      if (k.has('a') || k.has('arrowleft')) this.pan(step, 0);
      if (k.has('d') || k.has('arrowright')) this.pan(-step, 0);
      if (k.has('w') || k.has('arrowup')) this.pan(0, step);
      if (k.has('s') || k.has('arrowdown')) this.pan(0, -step);
      if (k.has('q')) this.turn(-dt * 1.4);
      if (k.has('e')) this.turn(dt * 1.4);
      if (k.has('=') || k.has('+')) this.zoom(1 + dt * 1.5);
      if (k.has('-')) this.zoom(1 - dt * 1.5);
    }
    if (this.mode !== 'turn' && Math.abs(this.spin) > 0.0002) { this.turn(this.spin); this.spin *= Math.exp(-dt * 4); }
    const f = stage.world.entities.get(stage.followed);
    if (f) { const at = f.animal ? stage.herd.position(f) : stage.folk.position(f); if (this.goal) { this.goal.x = at.x; this.goal.z = at.z; } else this.centreOn(at.x, at.z, 1 - Math.exp(-dt * 8)); }
    if (this.goal) {
      p.scale *= Math.pow(this.goal.scale / p.scale, ease);
      this.centreOn(this.goal.x, this.goal.z, ease);
      if (Math.abs(Math.log(this.goal.scale / p.scale)) < 0.004 && !f) { const g = this.goal; this.centreOn(g.x, g.z, 1); this.goal = null; }
      else if (Math.abs(Math.log(this.goal.scale / p.scale)) < 0.004) this.goal = null;
    }
    // Keep some of the island in view, and keep its surface at the point the camera looks at.
    const reach = WORLD_R * p.scale, off = Math.hypot(p.x - TARGET.x, p.z - TARGET.z);
    if (off > reach) { p.x = TARGET.x + ((p.x - TARGET.x) * reach) / off; p.z = TARGET.z + ((p.z - TARGET.z) * reach) / off; }
    stage.applyPlacement();
    const under = stage.toWorld(TARGET.x, TARGET.y, TARGET.z), T = stage.world.terrain;
    if (this.mode !== 'tool') p.y += (TARGET.y - Math.max(0, T.heightAt(under.x, under.z)) * p.scale - p.y) * ease;
    stage.applyPlacement();

    // Narrow screens need the camera further back to fit the island's width.
    let tilt = this.pitch;
    for (let i = 0; i < 40; i++) {
      this.camera.position.set(TARGET.x, TARGET.y + Math.sin(tilt) * DIST, TARGET.z + Math.cos(tilt) * DIST);
      const c = stage.toWorld(this.camera.position.x, this.camera.position.y, this.camera.position.z);
      if (tilt > 1.5 || Math.hypot(c.x, c.z) > WORLD_R || c.y > Math.max(0, T.heightAt(c.x, c.z)) + 1.2) break;
      tilt += 0.04;
    }
    // Look slightly below centre so the toolbar does not cover the island.
    this.camera.lookAt(TARGET.x, TARGET.y - 0.07, TARGET.z);
    this.camera.updateMatrixWorld();
    stage.shadowCentre = TARGET;
    if (stage.place.scale * WORLD_R < 1.15) stage.shadowCentre = null;

    if (!this.enabled) return;
    const at = this.tools.usesGround && this.hover && this.mode !== 'turn' && this.mode !== 'pinch' ? this.spotAt(this.hover.x, this.hover.y) : null;
    if (this.mode === 'tool' && this.grab) {
      const perPixel = (2 * DIST * Math.tan((this.camera.fov * Math.PI) / 360)) / this.el.clientHeight / p.scale;
      this.tools.update(at, (this.down.y - (this.hover?.y ?? this.down.y)) * perPixel * 1.1, dt);
    }
    this.tools.preview(this.mode === 'tool' && this.tools.tool === 'pull' ? this.grab : at);
  }
}
