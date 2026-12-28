import * as THREE from 'three';
import { Hand, type Interactions } from './interact';
import type { Nav } from './nav';

/** Mouse and keyboard. Feeds the same Hand the VR controllers use. */
export class Desktop {
  readonly hand = new Hand('desktop');
  yaw = 0.62; pitch = -0.12; eye = 1.62;
  sensitivity = 1;
  /** Metres a second while bent down. Rooms where somebody listens make it slower. */
  crouchSpeed = 1.55;
  enabled = false;
  onKey: (code: string) => void = () => {};
  onStep: () => void = () => {};
  onUnlock: () => void = () => {};
  private keys = new Set<string>(); private wasDown = false; private down = false; private useEdge = false; private stride = 0; private bob = 0;
  pos = new THREE.Vector3(); private nav!: Nav; private ix!: Interactions;
  /** Enters a room. */
  attach(pos: THREE.Vector3, nav: Nav, ix: Interactions) { this.pos = pos; this.nav = nav; this.ix = ix; this.crouchSpeed = 1.55; const h = this.hand; h.held = h.hover = null; h.drag = null; h.pushing = null; h.down = h.pressed = h.released = false; this.down = this.wasDown = false; this.keys.clear(); }
  constructor(private cam: THREE.PerspectiveCamera, private el: HTMLElement) {
    this.hand.reach = 1.9;
    addEventListener('keydown', e => {
      if (!this.enabled || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return; this.keys.add(e.code); if (e.code === 'KeyE') this.down = true; if (e.code === 'KeyF') this.useEdge = true; this.onKey(e.code);
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code === 'KeyE') this.down = false; });
    addEventListener('blur', () => { this.keys.clear(); this.down = false; });
    document.addEventListener('mousemove', e => {
      if (!this.enabled || document.pointerLockElement !== el) return;
      const k = 0.0021 * this.sensitivity, dx = THREE.MathUtils.clamp(e.movementX, -250, 250), dy = THREE.MathUtils.clamp(e.movementY, -250, 250);
      if (this.ix.inspect.on) { this.ix.inspect.yaw += dx * 0.006; this.ix.inspect.pitch += dy * 0.006; } else this.look(-dx * k, -dy * k);
    });
    el.addEventListener('mousedown', e => {
      if (!this.enabled) return;
      if (document.pointerLockElement !== el) { this.lock(); return; }
      if (e.button === 0) this.down = true;
      if (e.button === 2 && this.hand.held) { const i = this.ix.inspect; i.on = true; i.yaw = i.pitch = 0; i.dist = Math.max(0.2, Math.max(...this.hand.held.o.half) * 2.6); }
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.down = false; if (e.button === 2) this.ix.inspect.on = false; });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { if (this.ix.inspect.on) this.ix.inspect.dist = THREE.MathUtils.clamp(this.ix.inspect.dist + e.deltaY * 0.0003, 0.14, 0.6); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (this.enabled && document.pointerLockElement !== el) { this.keys.clear(); this.down = false; this.onUnlock(); } });
  }
  lock() { try { const r = this.el.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); } catch { /* not available */ } }
  look(dy: number, dp: number) { this.yaw += dy; this.pitch = THREE.MathUtils.clamp(this.pitch + dp, -1.45, 1.45); }
  /** For automated tests: the same signal a mouse button gives. */
  setPrimary(d: boolean) { this.down = d; }
  update(dt: number) {
    const k = (c: string) => (this.keys.has(c) ? 1 : 0), on = this.enabled ? 1 : 0;
    this.look((k('ArrowLeft') - k('ArrowRight')) * dt * 1.8 * on, (k('ArrowUp') - k('ArrowDown')) * dt * 1.3 * on);
    const f = (k('KeyW') - k('KeyS')) * on, s = (k('KeyD') - k('KeyA')) * on, l = Math.hypot(f, s) || 1, v = (k('KeyC') || k('ControlLeft') ? this.crouchSpeed : k('ShiftLeft') ? 2.6 : 1.55) * dt;
    if (f || s) {
      const x0 = this.pos.x, z0 = this.pos.z;
      this.nav.move(this.pos, (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) / l * v, (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) / l * v);
      const d = Math.hypot(this.pos.x - x0, this.pos.z - z0); this.stride += d; this.bob += d;
      if (this.stride > 0.72) { this.stride = 0; this.onStep(); }
    }
    const want = k('KeyC') || k('ControlLeft') ? 0.95 : 1.62; this.eye += (want - this.eye) * Math.min(1, dt * 9);
    this.cam.position.set(this.pos.x, this.nav.height(this.pos.x, this.pos.z) + this.eye + Math.sin(this.bob * 8.7) * 0.008, this.pos.z); this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); this.cam.updateMatrixWorld();
    const h = this.hand; h.active = this.enabled; h.pos.copy(this.cam.position); h.quat.copy(this.cam.quaternion); h.origin.copy(h.pos); this.cam.getWorldDirection(h.dir);
    const d = this.down && this.enabled; h.pressed = d && !this.wasDown; h.released = !d && this.wasDown; h.down = d; this.wasDown = d; h.use = this.useEdge; this.useEdge = false;
  }
}
