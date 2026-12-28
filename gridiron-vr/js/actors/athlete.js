// One AI-controlled player: physics-ish movement, steering, animation state.
import * as THREE from 'three';
import { randomName } from '../core/names.js';
export { randomName };
import { animPose } from './humanoid.js';
import { clamp, rand, angleWrap } from '../core/util.js';

const HN = 160; // position history slots: a second and a bit at up to 144 fps

// Turn yaw toward target: eases into the new heading (no dead stop on arrival), never faster
// than maxRate (rad/s).
function easeTurn(yaw, target, maxRate, dt, k = 14) {
  const d = angleWrap(target - yaw);
  const step = d * (1 - Math.exp(-dt * k)), cap = maxRate * dt;
  return yaw + (step > cap ? cap : step < -cap ? -cap : step);
}
import { randomBody } from '../game/body.js';

let NEXT_ID = 1;

export class Athlete {
  constructor(o) {
    this.id = NEXT_ID++;
    this.side = o.side;           // 0 = your team, 1 = opponent
    this.role = o.role;           // OL QB RB WR TE DL LB CB S K P ST
    this.slot = o.slot || o.role; // formation slot label
    this.name = o.name || '';
    this.number = o.number || 0;
    const r = o.ratings || {};
    this.maxSpeed = r.speed || 8.0;    // m/s
    this.accel = r.accel || 9;         // m/s^2
    this.strength = r.strength || 75;
    this.hands = r.hands || 75;
    this.tackle = r.tackle || 75;
    this.agility = r.agility || 75;
    this.scale = o.scale || 1;
    this.width = o.width || 1;
    this.colors = o.colors;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.lookYaw = 0;
    this.mode = 'idle';
    this.t = Math.random() * 10;
    this.phase = Math.random() * 6;
    this.fallTimer = 0; this.fall = 0; this.fallDir = 1;
    this.down = false;           // on the ground
    this.engaged = null;         // athlete we're locked in a block with
    this.beaten = 0;             // can't re-engage timer
    this.shed = 0; this.shedTime = 3;
    this.cooldown = 0;           // tackle attempt cooldown
    this.stumble = 0;
    this.held = 0;               // wrapped up by you: barely moving while he fights it (play.js hold)
    this.dive = 0;
    this.hasBall = false;
    this.route = null; this.routeIdx = 0; this.settled = false;
    this.job = null;             // assignment object, set by the play
    this.react = 0.25;
    // recent positions for delayed reactions, in a fixed ring (nothing allocated per frame)
    this.hT = new Float64Array(HN); this.hX = new Float32Array(HN); this.hZ = new Float32Array(HN);
    this.hHead = 0; this.hLen = 0;
    this.histT = 0;
    this.faceYaw = NaN; this.spinYaw = NaN; // NaN = none (a number field the engine updates in place)
    this.slotIdx = -1;
    this.pose = {};
    this.celebrate = 0;
    this.speedMul = 1;
  }

  place(x, z, yaw) {
    this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = yaw;
    this.hLen = 0; this.down = false; this.fall = 0; this.fallTimer = 0;
    this.engaged = null; this.beaten = 0; this.shed = 0; this.stumble = 0; this.dive = 0; this.held = 0;
    this.hasBall = false; this.settled = false; this.routeIdx = 0; this.cooldown = 0; this.celebrate = 0;
    this.cmove = null; this.cmoveCD = 0; this.spinYaw = NaN; this.catchT = 0; this.lookBall = false;
  }

  // Position `delay` seconds ago (for reaction lag in coverage).
  delayed(delay, out) {
    if (!this.hLen) return out.copy(this.pos);
    const target = this.histT - delay;
    let k = 0;
    for (let i = 0; i < this.hLen; i++) { // newest to oldest
      k = (this.hHead - 1 - i + HN) % HN;
      if (this.hT[k] <= target) return out.set(this.hX[k], 0, this.hZ[k]);
    }
    return out.set(this.hX[k], 0, this.hZ[k]);
  }

  // Steer toward (tx, tz). frac = fraction of max speed. arrive = slow near target.
  steer(tx, tz, frac, dt, arrive = true) {
    if (this.down) return;
    if (this.fall > 0.35) { this.stop(dt); return; } // still getting up
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    let sp = this.maxSpeed * frac * this.speedMul * (this.stumble > 0 ? 0.45 : 1) * (this.held > 0 ? 0.2 : 1);
    if (arrive && d < 2.5) sp *= d / 2.5;
    const dvx = (d > 1e-3 ? dx / d : 0) * sp - this.vel.x;
    const dvz = (d > 1e-3 ? dz / d : 0) * sp - this.vel.z;
    const dv = Math.hypot(dvx, dvz);
    const maxDv = this.accel * dt * (this.stumble > 0 ? 0.5 : 1) * (this.held > 0 ? 1.6 : 1);
    const k = dv > maxDv ? maxDv / dv : 1;
    this.vel.x += dvx * k; this.vel.z += dvz * k;
  }

  stop(dt) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const dec = this.accel * 1.4 * dt;
    if (sp <= dec) { this.vel.x = 0; this.vel.z = 0; } else { this.vel.x -= (this.vel.x / sp) * dec; this.vel.z -= (this.vel.z / sp) * dec; }
  }

  face(x, z) { this.faceYaw = Math.atan2(x - this.pos.x, z - this.pos.z); }

  knockDown(dirSign = 1, time = 2.2) {
    if (this.down) return;
    this.down = true; this.fallTimer = time; this.fallDir = dirSign; this.rushMove = null; this.engaged && (this.engaged.engaged = null); this.engaged = null;
    this.vel.multiplyScalar(0.3);
  }

  update(dt) {
    this.t += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.beaten = Math.max(0, this.beaten - dt);
    this.stumble = Math.max(0, this.stumble - dt);
    this.held = Math.max(0, this.held - dt);
    this.dive = Math.max(0, this.dive - dt);
    if (this.down) {
      this.fall = Math.min(1, this.fall + dt * 3.5);
      this.vel.multiplyScalar(Math.pow(0.02, dt));
      this.fallTimer -= dt;
      if (this.fallTimer <= 0 && this.fallTimer > -50) { this.down = false; }
    } else {
      this.fall = Math.max(0, this.fall - dt * 1.5); // get-up animation
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.phase += dt * (2.5 + sp * 1.55);
    if (!this.down) {
      const spin = this.spinYaw === this.spinYaw; // not NaN
      if ((this.rushMove && this.rushMove.type === 'spin') || spin) { if (spin) this.yaw = this.spinYaw; }
      else if (sp > 0.6 && !this.engaged && this.faceYaw !== this.faceYaw) this.yaw = easeTurn(this.yaw, Math.atan2(this.vel.x, this.vel.z), 9, dt, 6 + Math.min(sp, 8));
      else if (this.faceYaw === this.faceYaw) this.yaw = easeTurn(this.yaw, this.faceYaw, 8, dt, 10);
    }
    this.faceYaw = NaN;
    this.recordPos(dt);
  }

  // remember where I am now (for delayed())
  recordPos(dt) {
    this.histT += dt;
    this.hT[this.hHead] = this.histT; this.hX[this.hHead] = this.pos.x; this.hZ[this.hHead] = this.pos.z;
    this.hHead = (this.hHead + 1) % HN; if (this.hLen < HN) this.hLen++;
  }

  speed() { return Math.hypot(this.vel.x, this.vel.z); }

  // Hand position for carrying / catching the ball, from the animated arm (stored in body
  // space by the last solved pose, so it follows the player without a frame of lag).
  handPos(out) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const inf = this.pose.info;
    if (inf && inf.carry) {
      let lx, ly, lz;
      if (this.mode === 'catch') { lx = (inf.handL[0] + inf.handR[0]) / 2; ly = (inf.handL[1] + inf.handR[1]) / 2; lz = (inf.handL[2] + inf.handR[2]) / 2 + 0.06; }
      else if (this.mode === 'throw') {
        // two hands on it at the start of the motion, then in the throwing (right) hand
        const k = Math.min(1, (this.throwK || 0) / 0.25);
        lx = inf.handR[0] + (inf.handL[0] - inf.handR[0]) * 0.5 * (1 - k); ly = inf.handR[1] + (inf.handL[1] - inf.handR[1]) * 0.5 * (1 - k); lz = inf.handR[2] + 0.02;
      }
      else [lx, ly, lz] = inf.carry;
      return out.set(this.pos.x + lx * c + lz * s, this.pos.y + ly, this.pos.z - lx * s + lz * c);
    }
    if (this.mode === 'catch') return out.set(this.pos.x + s * 0.35, 1.85 * this.scale, this.pos.z + c * 0.35);
    return out.set(this.pos.x + s * 0.18 + c * 0.22, 1.1 * this.scale, this.pos.z + c * 0.18 - s * 0.22);
  }

  render(renderer) {
    if (this.slotIdx < 0) return;
    let mode = this.mode;
    if (this.down || this.fall > 0.05) mode = 'fallen';
    else if (this.dive > 0) mode = 'dive';
    else if (this.celebrate > 0) mode = 'celebrate';
    const a = this._a || (this._a = {});
    a.x = this.pos.x; a.y = this.pos.y; a.z = this.pos.z; a.yaw = this.yaw;
    a.speed = this.speed(); a.vx = this.vel.x; a.vz = this.vel.z;
    a.mode = mode; a.throwK = this.throwK || 0; a.t = this.t; a.fall = this.fall; a.fallDir = this.fallDir; a.down = this.down; a.dive = this.dive;
    a.scale = this.scale; a.width = this.width; a.role = this.role; a.id = this.id; a.side = this.side; a.look = this.look || null;
    const m = this.rushMove || this.cmove;
    a.lock = !!this.engaged; a.lookBall = !!this.lookBall; a.catchH = this.catchH || 0; a.toeTap = this.toeTap || 0;
    a.move = m ? m.type : null; a.moveK = m ? Math.min(1, m.t / m.dur) : 0;
    // a carrier's cut is stored as a field side (+x); the pose wants the runner's own left
    a.moveDir = !m ? 1 : m === this.cmove ? m.dir * (Math.cos(this.yaw) >= 0 ? 1 : -1) : m.dir;
    renderer.setPose(this.slotIdx, animPose(a, this.pose));
  }
}

// Generic fictional player names

// Ratings by role, scaled by team strength (≈75-90) and a difficulty factor.
export function roleRatings(role, teamRating = 82, speedMul = 1) {
  const k = (teamRating - 82) / 40; // -0.2 .. +0.2
  const R = {
    OL: { speed: 5.9, accel: 6, strength: 88, hands: 30, tackle: 50, agility: 50, scale: 1.04, width: 1.28 },
    QB: { speed: 7.5, accel: 8, strength: 70, hands: 60, tackle: 40, agility: 75, scale: 1.0, width: 1.0 },
    RB: { speed: 8.8, accel: 10.5, strength: 78, hands: 72, tackle: 50, agility: 88, scale: 0.97, width: 1.05 },
    WR: { speed: 9.2, accel: 10.5, strength: 62, hands: 86, tackle: 45, agility: 88, scale: 1.0, width: 0.95 },
    TE: { speed: 8.0, accel: 8.5, strength: 80, hands: 80, tackle: 55, agility: 70, scale: 1.03, width: 1.12 },
    DL: { speed: 7.2, accel: 8, strength: 88, hands: 35, tackle: 82, agility: 65, scale: 1.03, width: 1.25 },
    LB: { speed: 8.2, accel: 9, strength: 80, hands: 55, tackle: 86, agility: 76, scale: 1.0, width: 1.12 },
    CB: { speed: 9.0, accel: 10.5, strength: 62, hands: 62, tackle: 72, agility: 90, scale: 0.97, width: 0.95 },
    S: { speed: 8.7, accel: 10, strength: 70, hands: 64, tackle: 80, agility: 82, scale: 0.99, width: 1.0 },
    K: { speed: 6.5, accel: 7, strength: 50, hands: 40, tackle: 40, agility: 60, scale: 0.97, width: 0.95 },
    ST: { speed: 8.6, accel: 9.5, strength: 74, hands: 60, tackle: 76, agility: 78, scale: 1.0, width: 1.05 },
  }[role] || { speed: 8, accel: 9, strength: 75, hands: 60, tackle: 70, agility: 75, scale: 1, width: 1 };
  const j = () => rand(0.94, 1.06);
  return {
    speed: R.speed * (1 + k * 0.25) * speedMul * j(),
    accel: R.accel * (1 + k * 0.2) * j(),
    strength: clamp(R.strength * (1 + k) * j(), 30, 99),
    hands: clamp(R.hands * (1 + k) * j(), 20, 99),
    tackle: clamp(R.tackle * (1 + k) * j(), 20, 99),
    agility: clamp(R.agility * (1 + k) * j(), 20, 99),
    // size and shape from a height and weight typical of the position
    ...(() => { const b = randomBody(role); return { scale: b.scale, width: b.width, build: b.build, heightIn: b.heightIn, weightLb: b.weightLb }; })(),
  };
}
