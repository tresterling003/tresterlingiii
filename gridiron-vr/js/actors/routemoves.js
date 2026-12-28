// Route running without the ball: reads stems, fakes and cuts from how you move.
//
// - A stem: running a straight line at speed. The longer you sell it, the more a cut out of it
//   is worth (a burst out of the break, and the man on you is a step late).
// - A fake: a jab step one way (head lean or the juke button) or a quick flick of the stick one
//   way. Break the other way soon after and the cut is "sold": he bites on the fake.
// - A cut: the way you want to go swings 40°+ off the way you're moving, held a beat.
//
// Pure logic (no three.js), so it's unit-tested. Directions: +1 is to your right, -1 your left.
// Yaw: atan2(x, z) like the rest of the game, so a turn to the right lowers the yaw.

import { angleWrap } from '../core/util.js';

const D = Math.PI / 180;
export const ROUTEMOVES = {
  stemSpeed: 4,       // m/s: faster than this in a straight line is a stem
  stemCone: 20 * D,   // still "straight"
  stemSold: 0.3,      // s of stem before a cut earns the burst
  cutAngle: 40 * D,   // want vs. moving: a cut
  cutHold: 0.1,       // s the new way has to be held (shorter is a flick: a fake)
  cutCool: 0.55,
  fakeLife: 0.9,      // s a fake stays live
};

export class RouteMoves {
  constructor() { this.reset(); }

  reset() {
    this.stemT = 0; this.candT = 0; this.candDir = 0; this.cool = 0; this.settle = false;
    this.fakeDir = 0; this.fakeAge = 99;
  }

  // a jab step (head lean or the juke button) toward dir
  fake(dir) { this.fakeDir = dir; this.fakeAge = 0; }

  // speed: how fast you're moving. velYaw: which way. wantYaw: which way the stick (and head)
  // say to go; wanting: the stick is pushed. Returns null or { dir, sold, stem, angle }.
  update(dt, speed, velYaw, wantYaw, wanting) {
    const C = ROUTEMOVES;
    this.cool = Math.max(0, this.cool - dt);
    this.fakeAge += dt;
    if (!wanting || speed < 3) {
      // easing off, stopping or standing: no cut, and the stem is gone
      this.candT = 0; this.settle = false; if (speed < 3) this.stemT = 0;
      return null;
    }
    const off = angleWrap(wantYaw - velYaw), a = Math.abs(off);
    if (a < C.stemCone && speed > C.stemSpeed) this.stemT += dt;
    // just cut: wait for your feet to come around to the new line before reading another
    if (this.settle) { if (a < C.cutAngle) this.settle = false; return null; }
    if (a < C.cutAngle || speed < C.stemSpeed) {
      // back on the line before the cut took: that was a flick, a fake
      if (this.candT > 0) this.fake(this.candDir);
      this.candT = 0;
      return null;
    }
    const dir = off < 0 ? 1 : -1; // turning right lowers the yaw
    if (this.candT > 0 && dir !== this.candDir) this.fake(this.candDir); // flicked one way, now the other
    if (this.candT === 0 || dir !== this.candDir) { this.candDir = dir; this.candT = 0; }
    this.candT += dt;
    if (this.candT < C.cutHold || this.cool > 0) return null;
    const sold = this.fakeAge < C.fakeLife && this.fakeDir === -dir;
    const ev = { dir, sold, stem: this.stemT >= C.stemSold, angle: a };
    this.cool = C.cutCool; this.stemT = 0; this.candT = 0; this.settle = true;
    if (sold) { this.fakeAge = 99; this.fakeDir = 0; }
    return ev;
  }
}
