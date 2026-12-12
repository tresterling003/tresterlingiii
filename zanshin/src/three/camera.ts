import * as THREE from 'three';
import { clamp, damp, dampAngle, angleDiff } from '../core/math';
import type { Collision } from '../world/collision';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

/** Third-person orbit camera with lock-on, collision, shake and FOV kicks. */
export class CameraRig {
  readonly cam: THREE.PerspectiveCamera;
  yaw = Math.PI;
  pitch = 0.32;
  dist = 6.2;
  baseDist = 6.2;
  distMul = 1;
  readonly focus = new THREE.Vector3();
  private trauma = 0;
  private fovKick = 0;
  baseFov = 62;
  private lastManual = 0;
  lockTarget: THREE.Vector3 | null = null;
  private smoothedDist = 6.2;
  cinematic: { pos: THREE.Vector3; look: THREE.Vector3; t: number } | null = null;

  constructor(aspect: number) {
    this.cam = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.3, 2400);
  }

  shake(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }
  kick(fov: number) {
    this.fovKick = Math.max(this.fovKick, fov);
  }

  addLook(dx: number, dy: number, time: number) {
    if (dx || dy) this.lastManual = time;
    this.yaw -= dx;
    this.pitch = clamp(this.pitch + dy, -0.6, 1.25);
  }

  /** Points the camera behind the given yaw (used on spawn / recenter). */
  snapBehind(yaw: number) {
    this.yaw = yaw + Math.PI;
  }

  update(dt: number, time: number, target: THREE.Vector3, moveYaw: number | null, speed: number, col: Collision | null, wheel: number) {
    if (this.cinematic) {
      this.cam.position.lerp(this.cinematic.pos, 1 - Math.exp(-4 * dt));
      this.cam.lookAt(this.cinematic.look);
      this.applyFov(dt);
      return;
    }
    if (wheel) this.baseDist = clamp(this.baseDist + wheel * 0.6, 3, 14);
    this.focus.x = damp(this.focus.x, target.x, 16, dt);
    this.focus.z = damp(this.focus.z, target.z, 16, dt);
    this.focus.y = damp(this.focus.y, target.y + 1.55, 9, dt);

    if (this.lockTarget) {
      const want = Math.atan2(this.lockTarget.x - target.x, this.lockTarget.z - target.z) + Math.PI;
      this.yaw = dampAngle(this.yaw, want, 6, dt);
      const dy = this.lockTarget.y - target.y;
      this.pitch = damp(this.pitch, clamp(0.28 - dy * 0.05, 0.05, 0.9), 3, dt);
    } else if (moveYaw !== null && time - this.lastManual > 1.2 && speed > 3) {
      // gently swing behind the direction of travel (helps on touch screens)
      const behind = moveYaw + Math.PI;
      const d = angleDiff(this.yaw, behind);
      if (Math.abs(d) < 2.6) this.yaw += d * (1 - Math.exp(-0.9 * dt)) * clamp(speed / 10, 0, 1);
    }
    const want = this.baseDist * this.distMul * (1 + clamp(speed - 9, 0, 10) * 0.03);
    this.smoothedDist = damp(this.smoothedDist, want, 4, dt);
    this.dist = this.smoothedDist;

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    tmp.set(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp).multiplyScalar(this.dist).add(this.focus);
    if (col) {
      const f = col.raycast(this.focus, tmp);
      if (f < 1) tmp.lerpVectors(this.focus, tmp, Math.max(0.15, f - 0.04));
      const gy = col.terrain(tmp.x, tmp.z) + 0.4;
      if (tmp.y < gy) tmp.y = gy;
    }
    this.cam.position.copy(tmp);
    // shake
    if (this.trauma > 0) {
      const s = this.trauma * this.trauma;
      const t = time * 60;
      this.cam.position.x += (Math.sin(t * 1.7) + Math.sin(t * 3.1)) * 0.12 * s;
      this.cam.position.y += (Math.sin(t * 2.3) + Math.sin(t * 2.9)) * 0.12 * s;
      this.trauma = Math.max(0, this.trauma - dt * 2.2);
    }
    tmp2.copy(this.focus);
    if (this.lockTarget) tmp2.lerp(this.lockTarget, 0.25);
    this.cam.lookAt(tmp2);
    this.applyFov(dt);
  }

  private applyFov(dt: number) {
    this.fovKick = damp(this.fovKick, 0, 5, dt);
    const fov = this.baseFov + this.fovKick;
    if (Math.abs(this.cam.fov - fov) > 0.01) {
      this.cam.fov = fov;
      this.cam.updateProjectionMatrix();
    }
  }

  /** Camera-relative movement direction from a stick vector. */
  moveDir(x: number, y: number, out: THREE.Vector3) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = -fz, rz = fx;
    return out.set(fx * y + rx * x, 0, fz * y + rz * x);
  }
}
