// Player physics: fixed timestep, swept AABB against voxels (axis by axis, no tunnelling),
// automatic step-up onto 1-block ledges, flying and swimming. No allocations per tick.
import { B } from '../world/blocks';
import { WORLD_SIZE } from '../world/constants';

export interface PhysWorld {
  isSolid(x: number, y: number, z: number): boolean;
  getBlock(x: number, y: number, z: number): number;
  isLoaded(x: number, z: number): boolean;
}

export interface MoveInput {
  /** -1..1 forward/back */
  fwd: number;
  /** -1..1 strafe right/left */
  right: number;
  jump: boolean;
  down: boolean;
}

// Sizes are in blocks; a block is 0.5 m, so the player is 1.8 m tall and 0.6 m wide.
export const HALF_W = 0.6;
export const HEIGHT = 3.6;
export const EYE = 3.24;
const EPS = 1e-4;
const GRAVITY = 56; // 28 m/s²
/** Highest ledge climbed automatically (1 block = 0.5 m). */
const STEP_UP = 1.02;

export class Player {
  x = 0;
  y = 0;
  z = 0;
  px = 0; // previous tick position (for render interpolation)
  py = 0;
  pz = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  yaw = 0;
  pitch = 0;
  onGround = false;
  flying = false;
  inWater = false;
  /** Camera offset that smooths out step-ups; decays to 0. */
  stepOffset = 0;
  speed = 8.8; // 4.4 m/s
  jumpHeight = 2.6; // 1.3 m
  flySpeed = 22;
  frozen = false;

  setPos(x: number, y: number, z: number): void {
    this.x = this.px = x;
    this.y = this.py = y;
    this.z = this.pz = z;
    this.vx = this.vy = this.vz = 0;
  }

  /** True when the player's box overlaps the given cell. */
  overlapsCell(cx: number, cy: number, cz: number): boolean {
    return (
      this.x + HALF_W > cx && this.x - HALF_W < cx + 1 &&
      this.y + HEIGHT > cy && this.y < cy + 1 &&
      this.z + HALF_W > cz && this.z - HALF_W < cz + 1
    );
  }

  /** Does the player's box (at its current position) collide with anything? */
  collides(w: PhysWorld): boolean {
    const x0 = Math.floor(this.x - HALF_W + EPS);
    const x1 = Math.floor(this.x + HALF_W - EPS);
    const y0 = Math.floor(this.y + EPS);
    const y1 = Math.floor(this.y + HEIGHT - EPS);
    const z0 = Math.floor(this.z - HALF_W + EPS);
    const z1 = Math.floor(this.z + HALF_W - EPS);
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (w.isSolid(x, y, z)) return true;
    return false;
  }

  /** Move straight up until the box is free (used when a kit is placed over the player). */
  pushUpToFree(w: PhysWorld): void {
    for (let i = 0; i < 120 && this.collides(w); i++) {
      this.y = Math.floor(this.y) + 1;
      this.stepOffset -= 1;
    }
    this.py = this.y;
    this.vy = Math.max(this.vy, 0);
  }

  /** Sweep the box along one axis and return the distance actually moved. */
  private sweep(w: PhysWorld, axis: number, delta: number): number {
    if (delta === 0) return 0;
    const minX = this.x - HALF_W;
    const maxX = this.x + HALF_W;
    const minY = this.y;
    const maxY = this.y + HEIGHT;
    const minZ = this.z - HALF_W;
    const maxZ = this.z + HALF_W;
    let a0: number, a1: number, b0: number, b1: number;
    if (axis === 0) {
      a0 = Math.floor(minY + EPS); a1 = Math.floor(maxY - EPS);
      b0 = Math.floor(minZ + EPS); b1 = Math.floor(maxZ - EPS);
    } else if (axis === 1) {
      a0 = Math.floor(minX + EPS); a1 = Math.floor(maxX - EPS);
      b0 = Math.floor(minZ + EPS); b1 = Math.floor(maxZ - EPS);
    } else {
      a0 = Math.floor(minX + EPS); a1 = Math.floor(maxX - EPS);
      b0 = Math.floor(minY + EPS); b1 = Math.floor(maxY - EPS);
    }
    const lo = axis === 0 ? minX : axis === 1 ? minY : minZ;
    const hi = axis === 0 ? maxX : axis === 1 ? maxY : maxZ;
    if (delta > 0) {
      const start = Math.ceil(hi - EPS);
      const end = Math.floor(hi + delta - EPS);
      for (let i = start; i <= end; i++) {
        if (this.layerSolid(w, axis, i, a0, a1, b0, b1)) return Math.max(0, i - hi - EPS);
      }
    } else {
      const start = Math.floor(lo + EPS) - 1;
      const end = Math.floor(lo + delta + EPS);
      for (let i = start; i >= end; i--) {
        if (this.layerSolid(w, axis, i, a0, a1, b0, b1)) return Math.min(0, i + 1 - lo + EPS);
      }
    }
    return delta;
  }

  private layerSolid(w: PhysWorld, axis: number, i: number, a0: number, a1: number, b0: number, b1: number): boolean {
    for (let a = a0; a <= a1; a++) {
      for (let b = b0; b <= b1; b++) {
        const solid = axis === 0 ? w.isSolid(i, a, b) : axis === 1 ? w.isSolid(a, i, b) : w.isSolid(a, b, i);
        if (solid) return true;
      }
    }
    return false;
  }

  tick(dt: number, inp: MoveInput, w: PhysWorld, speedMul: number): void {
    this.px = this.x;
    this.py = this.y;
    this.pz = this.z;
    if (this.frozen || !w.isLoaded(Math.floor(this.x), Math.floor(this.z))) return;

    const feet = w.getBlock(Math.floor(this.x), Math.floor(this.y + 0.4), Math.floor(this.z));
    const chest = w.getBlock(Math.floor(this.x), Math.floor(this.y + 1.2), Math.floor(this.z));
    this.inWater = feet === B.WATER || chest === B.WATER;

    // Desired horizontal velocity from input, relative to yaw (camera looks down -Z at yaw 0).
    let f = inp.fwd;
    let r = inp.right;
    const len = Math.hypot(f, r);
    if (len > 1) {
      f /= len;
      r /= len;
    }
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let spd = this.flying ? this.flySpeed : this.speed * speedMul;
    if (this.inWater && !this.flying) spd *= 0.6;
    const tx = (-sin * f + cos * r) * spd;
    const tz = (-cos * f - sin * r) * spd;
    const accel = this.flying ? 10 : this.onGround ? 14 : this.inWater ? 6 : 4;
    const k = 1 - Math.exp(-accel * dt);
    this.vx += (tx - this.vx) * k;
    this.vz += (tz - this.vz) * k;

    if (this.flying) {
      const tvy = (inp.jump ? 1 : 0) * 16 - (inp.down ? 1 : 0) * 16;
      this.vy += (tvy - this.vy) * (1 - Math.exp(-10 * dt));
    } else if (this.inWater) {
      this.vy -= GRAVITY * 0.3 * dt;
      if (inp.jump) this.vy = Math.min(this.vy + 60 * dt, 8);
      this.vy *= Math.exp(-2.5 * dt);
    } else {
      this.vy -= GRAVITY * dt;
      if (this.vy < -90) this.vy = -90;
      if (inp.jump && this.onGround) {
        this.vy = Math.sqrt(2 * GRAVITY * this.jumpHeight);
        this.onGround = false;
      }
    }

    // Horizontal sweep with step-up.
    const wantX = this.vx * dt;
    const wantZ = this.vz * dt;
    const ox = this.x;
    const oy = this.y;
    const oz = this.z;
    const mx = this.sweep(w, 0, wantX);
    this.x += mx;
    const mz = this.sweep(w, 2, wantZ);
    this.z += mz;
    const blocked = Math.abs(mx - wantX) > 1e-6 || Math.abs(mz - wantZ) > 1e-6;
    if (blocked && (this.onGround || this.inWater) && !this.flying) {
      const bx = this.x;
      const bz = this.z;
      this.x = ox;
      this.z = oz;
      const up = this.sweep(w, 1, STEP_UP);
      if (up > STEP_UP - 0.04) {
        this.y += up;
        const sx = this.sweep(w, 0, wantX);
        this.x += sx;
        const sz = this.sweep(w, 2, wantZ);
        this.z += sz;
        const down = this.sweep(w, 1, -up);
        this.y += down;
        const progress = Math.abs(sx) + Math.abs(sz);
        if (progress > Math.abs(mx) + Math.abs(mz) + 1e-4 && this.y > oy + 0.01) {
          this.stepOffset -= this.y - oy;
          this.py += this.y - oy; // avoid interpolating the jump; the step offset smooths it
          if (Math.abs(sx - wantX) > 1e-6) this.vx = 0;
          if (Math.abs(sz - wantZ) > 1e-6) this.vz = 0;
        } else {
          this.x = bx;
          this.z = bz;
          this.y = oy;
          if (Math.abs(mx - wantX) > 1e-6) this.vx = 0;
          if (Math.abs(mz - wantZ) > 1e-6) this.vz = 0;
        }
      } else {
        this.x = bx;
        this.z = bz;
        if (Math.abs(mx - wantX) > 1e-6) this.vx = 0;
        if (Math.abs(mz - wantZ) > 1e-6) this.vz = 0;
      }
    } else if (blocked) {
      if (Math.abs(mx - wantX) > 1e-6) this.vx = 0;
      if (Math.abs(mz - wantZ) > 1e-6) this.vz = 0;
    }

    // Vertical sweep.
    const wantY = this.vy * dt;
    const my = this.sweep(w, 1, wantY);
    this.y += my;
    if (Math.abs(my - wantY) > 1e-6) {
      if (wantY < 0) this.onGround = true;
      this.vy = 0;
    } else {
      this.onGround = wantY === 0 ? this.onGround : false;
      if (wantY === 0 && !this.flying) this.onGround = this.sweep(w, 1, -0.01) > -0.01;
    }
    if (this.flying) this.onGround = false;

    // Stay inside the world.
    const lim = WORLD_SIZE - HALF_W - 0.01;
    if (this.x < HALF_W) this.x = HALF_W;
    if (this.z < HALF_W) this.z = HALF_W;
    if (this.x > lim) this.x = lim;
    if (this.z > lim) this.z = lim;
    if (this.y > 140) {
      this.y = 140;
      this.vy = Math.min(this.vy, 0);
    }
    if (this.y < -20) {
      this.y = 100;
      this.vy = 0;
    }
  }

  /** Decay the step smoothing offset (call once per rendered frame). */
  smooth(dt: number): void {
    this.stepOffset *= Math.exp(-14 * dt);
    if (Math.abs(this.stepOffset) < 0.001) this.stepOffset = 0;
  }
}
