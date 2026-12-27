import * as THREE from 'three';
import type { Shell } from './shell';

/** Where the camera is at a moment, what it looks at, and how wide it sees. hard: a cut, not a move. */
export interface Key { t: number; pos: number[]; look: number[]; fov?: number; hard?: boolean }
export interface CutPlan {
  /** Seconds. */ length: number; keys: Key[];
  /** Things that happen, in order. Every one of them runs, even when the scene is skipped: skipped is true then, and it should jump to its result. */
  events: { t: number; run: (skipped: boolean) => void }[];
  /** Glide into the player's own eyes over the last seconds, so that playing starts without a cut. */
  land?: number; canSkip?: boolean; done?: () => void;
}
const ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

/** A scene that plays by itself. On a screen it moves the camera. In a headset the player stays where they are and it happens around them. */
export class Cut {
  t = 0; over = false; private next = 0; private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private q = new THREE.Quaternion(); private m = new THREE.Matrix4(); private off = new AbortController();
  constructor(private s: Shell, private plan: CutPlan) { plan.events.sort((a, b) => a.t - b.t); s.hud.cine(true, plan.canSkip !== false && !s.inXR); const o = { signal: this.off.signal };
    addEventListener('keydown', e => { if (s.paused) return; if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); this.skip(); } else if (e.code === 'Escape' || e.code === 'KeyP') s.pause(true); }, o);
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !s.inXR && !s.paused) s.pause(true); }, o); }
  /** Jumps to the end. The first moments cannot be skipped, so that the click that started the game does not end the scene. */
  skip() { if (this.plan.canSkip === false || this.over || this.t < 0.7) return; this.finish(true); }
  private finish(skipped: boolean) { if (this.over) return; const e = this.plan.events; while (this.next < e.length) e[this.next++].run(skipped); this.over = true; this.off.abort(); const c = this.s.cam; if (!this.s.inXR && this.plan.land) { c.fov = this.base; c.updateProjectionMatrix(); } this.s.hud.cine(false); this.plan.done?.(); }
  /** The room is being left before the end. */
  drop() { this.over = true; this.off.abort(); this.s.hud.cine(false); }
  private get base() { return this.s.cam.aspect < 1 ? 88 : 70; }
  /** Things that happen. */
  update(dt: number) { if (this.over) return; this.t += dt; const e = this.plan.events; while (this.next < e.length && e[this.next].t <= this.t) e[this.next++].run(false); if (this.t >= this.plan.length) this.finish(false); }
  /** Moves the camera, after the player's own view has been worked out for this frame. */
  camera() {
    const c = this.s.cam, k = this.plan.keys; if (this.over || this.s.inXR || !k.length) return;
    let i = 0; while (i + 1 < k.length && k[i + 1].t <= this.t) i++; const a = k[i], b = k[i + 1], f = b && !b.hard ? ease(Math.min(1, (this.t - a.t) / (b.t - a.t))) : 0, to = f && b ? b : a;
    this.pos.fromArray(a.pos).lerp(new THREE.Vector3().fromArray(to.pos), f); this.look.fromArray(a.look).lerp(new THREE.Vector3().fromArray(to.look), f); let fov = THREE.MathUtils.lerp(a.fov ?? this.base, to.fov ?? this.base, f);
    // Held in somebody's hands, not on rails.
    if (!this.s.settings.reduceSudden) { this.pos.x += Math.sin(this.t * 0.9) * 0.008; this.pos.y += Math.sin(this.t * 1.3 + 1) * 0.006; }
    this.m.lookAt(this.pos, this.look, c.up); this.q.setFromRotationMatrix(this.m); const land = this.plan.land ?? 0, g = land ? ease(THREE.MathUtils.clamp((this.t - (this.plan.length - land)) / land, 0, 1)) : 0;
    c.position.lerpVectors(this.pos, c.position.clone(), g); c.quaternion.slerpQuaternions(this.q, c.quaternion.clone(), g); fov = THREE.MathUtils.lerp(fov, this.base, g); if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
}
