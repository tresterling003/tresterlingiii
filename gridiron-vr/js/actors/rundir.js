// Which way you run in VR when you steer with your head.
//
// Steering by where you look is natural until you look back for the ball: a receiver on a fade
// watching the quarterback over his shoulder would curl back toward him. So the run direction
// follows your head only while it turns slowly and stays roughly where you're going. A fast head
// turn is a look, not a steer, so it's never followed; if it ends up more than ~45° off (over your
// shoulder at the ball or the QB), the line you were running is locked and the stick steers from there.
// The lock lets go when you look forward again, when you hold your head steady somewhere less than
// ~85° off (a real cut: you turned and kept looking that way), or when you stop running.
//
// Yaw is atan2(x, z) of a horizontal direction, matching the rig's rotation.y.
import { angleWrap, clamp } from '../core/util.js';

const D = Math.PI / 180;
export const RUNDIR = {
  follow: 6,         // how quickly the run direction catches up with your head (1/s)
  maxRate: 200 * D,  // ...but never faster than this (rad/s)
  swing: 250 * D,    // the head turning faster than this is a look, not a steer (rad/s)
  lock: 45 * D,      // head this far off the run direction = looking away, hold the line
  unlock: 25 * D,    // looked forward again
  turnMax: 85 * D,   // a steady head within this = you meant to turn that way
  turnHold: 0.3,     // ...held this long (s)
  steadyRate: 60 * D, // head turning slower than this counts as steady (rad/s)
  lookback: 0.3,     // on a lock, go back to the run direction from this long ago (s)
};

export class RunDir {
  constructor() {
    this.yaw = 0; this.locked = false; this.turning = false; this.steady = 0; this.lastHead = null; this.t = 0;
    // recent run directions, in a fixed ring so nothing is allocated per frame
    this.ht = new Float64Array(128); this.hy = new Float64Array(128); this.hn = 0; this.hi = 0;
  }

  reset(headYaw) { this.yaw = headYaw; this.locked = false; this.turning = false; this.hn = 0; this.steady = 0; }

  // the rig turned (smooth or snap turning): everything turns with it
  rotate(a) {
    this.yaw = angleWrap(this.yaw + a);
    for (let i = 0; i < this.hn; i++) { const k = (this.hi - 1 - i + 128) % 128; this.hy[k] = angleWrap(this.hy[k] + a); }
    if (this.lastHead !== null) this.lastHead = angleWrap(this.lastHead + a);
  }

  // headYaw: where you're looking. running: pushing the stick and moving. Returns the run yaw.
  update(dt, headYaw, running) {
    const C = RUNDIR;
    this.t += dt;
    const rate = this.lastHead === null || dt <= 0 ? 0 : Math.abs(angleWrap(headYaw - this.lastHead)) / dt;
    this.lastHead = headYaw;
    if (!running) { this.reset(headYaw); return this.yaw; }
    this.steady = rate < C.steadyRate ? this.steady + dt : 0;
    const d = angleWrap(headYaw - this.yaw);
    if (!this.locked) {
      if (rate > C.swing) {
        // mid-swing: hold the line until the head settles (a fast look also ends a turn)
        this.turning = false;
      } else if (Math.abs(d) > C.lock && !this.turning) {
        this.locked = true;
        // the head swung around faster than we followed: go back to the line from before the swing
        for (let i = this.hn - 1; i >= 0; i--) {
          const k = (this.hi - 1 - i + 128) % 128; // oldest first
          if (this.t - this.ht[k] <= C.lookback) { this.yaw = this.hy[k]; break; }
        }
      } else {
        const step = d * (1 - Math.exp(-dt * C.follow));
        this.yaw = angleWrap(this.yaw + clamp(step, -C.maxRate * dt, C.maxRate * dt));
        if (Math.abs(d) < C.unlock) this.turning = false;
      }
    } else if (Math.abs(d) < C.unlock) this.locked = false;
    else if (Math.abs(d) < C.turnMax && this.steady >= C.turnHold) { this.locked = false; this.turning = true; } // a real cut: turn with it
    this.ht[this.hi] = this.t; this.hy[this.hi] = this.yaw;
    this.hi = (this.hi + 1) % 128; this.hn = Math.min(128, this.hn + 1);
    return this.yaw;
  }
}
