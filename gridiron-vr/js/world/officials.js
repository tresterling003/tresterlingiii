// The officiating crew: five officials in stripes. Before the snap they stand where real crews
// stand (referee behind the offense, umpire behind the defensive line, the two linesmen on the
// sidelines at the line of scrimmage, the back judge deep), during the play they run with the
// ball, after it they walk to the spot. They signal touchdowns, throw yellow flags, and the game
// asks them how close one is: trash talk or a celebration right next to an official draws flags
// (trashtalk.js).
import * as THREE from 'three';
import { animPose } from '../actors/humanoid.js';
import { FIELD, zOfYard } from '../core/util.js';

const SPEED = 6.2; // m/s, a little slower than the players
// where each official sets up: x offset from the ball (or a sideline), depth from the line
// (positive = downfield, in front of the defense)
const CREW = [
  { id: 'R', x: 4.2, d: -11, cap: 0xf4f4f4 },          // referee, behind the offense
  { id: 'U', x: -1.5, d: 5.5, cap: 0x15171c },         // umpire, behind the defensive line
  { id: 'H', side: 1, d: 0, cap: 0x15171c },           // head linesman
  { id: 'L', side: -1, d: 0, cap: 0x15171c },          // line judge
  { id: 'B', x: 0, d: 21, cap: 0x15171c, deep: true }, // back judge
];

export class Officials {
  constructor(app, humanoids) {
    this.app = app;
    this.h = humanoids;
    this.crew = [];
    this.t = 0;
    this.flags = [];
    this.flagGeo = new THREE.PlaneGeometry(0.34, 0.26);
    this.flagMat = new THREE.MeshStandardMaterial({ color: 0xffd21a, roughness: 0.8, side: THREE.DoubleSide });
  }

  build(skins) {
    this.clear();
    CREW.forEach((c, i) => {
      const slot = this.h.alloc(this);
      if (slot < 0) return;
      const skin = skins[(i * 5 + 2) % skins.length];
      // white shirt (striped by the shader), black collar, pants, socks and shoes; cap and headset
      this.h.setColors(slot, { jersey: c.cap, trim: 0x15171c, trim2: 0x15171c, pants: 0x1a1b1f, helmet: 0x15171c, socks: 0x111214, cleats: 0x111214,
        sleeve: 0xf4f4f4, skin, gloves: skin, number: -1, coach: true, ref: true, wordmark: null });
      this.crew.push({ ...c, slot, x: 0, z: 0, yaw: 0, speed: 0, vx: 0, vz: 0, pose: {}, signal: null, signalT: 0, phase: Math.random() * 10, pid: 900 + i });
    });
    this.placed = false;
  }

  clear() {
    for (const o of this.crew) this.h.free(o.slot);
    this.crew = [];
    this.clearFlags();
  }

  clearFlags() {
    for (const f of this.flags) { this.app.scene.remove(f.mesh); }
    this.flags = [];
  }

  // distance from (x, z) to the nearest official
  nearest(x, z) {
    let best = null, bd = Infinity;
    for (const o of this.crew) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = o; } }
    return { o: best, d: bd };
  }

  // touchdown: the official nearest the goal line puts both arms up
  signalTD(x, z) {
    const n = this.nearest(x, z);
    for (const o of this.crew) if (o === n.o || (o.side && Math.abs(o.z - z) < 12)) { o.signal = 'signalTD'; o.signalT = 3.2; }
  }

  // a foul at (x, z): the nearest official throws his flag there, then signals
  throwFlag(x, z) {
    const n = this.nearest(x, z);
    if (!n.o) return null;
    const o = n.o;
    const mesh = new THREE.Mesh(this.flagGeo, this.flagMat);
    mesh.position.set(o.x, 1.7, o.z);
    this.app.scene.add(mesh);
    this.flags.push({ mesh, t: 0, from: new THREE.Vector3(o.x, 1.7, o.z), to: new THREE.Vector3(x + (Math.random() - 0.5), 0.02, z + (Math.random() - 0.5)) });
    o.signal = 'signalFlag'; o.signalT = 2.4;
    const r = this.crew.find((c) => c.id === 'R');
    if (r && r !== o) { r.signal = 'signalFlag'; r.signalT = 2.4; }
    return o;
  }

  // where the play is: line of scrimmage, ball, direction the offense is going
  situation() {
    const m = this.app.match;
    if (!m) return null;
    const play = m.play;
    const losZ = play ? play.losZ : zOfYard(m.los);
    const ballX = m.ballX || 0;
    let dir = -1; // the user's offense goes toward -Z
    if (play && play.offense.length && play.defense.length) {
      const oz = play.offense.reduce((s, a) => s + a.pos.z, 0) / play.offense.length;
      const dz = play.defense.reduce((s, a) => s + a.pos.z, 0) / play.defense.length;
      if (Math.abs(dz - oz) > 0.5) dir = Math.sign(dz - oz);
    }
    let ball = null;
    const live = !!(play && play.phase === 'live' && m.state === 'live');
    if (play) {
      if (play.carrier === 'user') { const h = this.app.user.head; ball = { x: h.x, z: h.z }; }
      else if (play.carrier && play.carrier.pos) ball = { x: play.carrier.pos.x, z: play.carrier.pos.z };
      else if (this.app.ball.mesh.visible) ball = { x: this.app.ball.pos.x, z: this.app.ball.pos.z };
    }
    return { losZ, ballX, dir, ball, live, dead: !!(play && play.phase === 'dead') };
  }

  // the spot an official sets up on before the snap
  home(o, s) {
    const x = o.side ? o.side * (FIELD.halfWidth + 1.3) : s.ballX + o.x * (o.id === 'R' ? -s.dir : 1);
    return { x, z: s.losZ + o.d * s.dir };
  }

  update(dt) {
    if (!this.crew.length) return;
    this.t += dt;
    const s = this.situation();
    if (!s) return;
    // a new play starts behind a fade: the crew is already on its spots
    const m = this.app.match;
    if (m.play !== this.lastPlay) { this.lastPlay = m.play; if (m.play) { this.placed = false; this.clearFlags(); } }
    if (!this.placed) { for (const o of this.crew) { const p = this.home(o, s); o.x = p.x; o.z = p.z; } this.placed = true; }
    for (const o of this.crew) {
      let tx, tz;
      const hp = this.home(o, s);
      if (s.ball && (s.live || s.dead)) {
        const b = s.ball;
        if (o.side) { tx = hp.x; tz = b.z; }                                   // linesmen: up and down the sideline with the ball
        else if (o.deep) { tx = b.x * 0.5; tz = s.dir > 0 ? Math.max(hp.z, b.z + 9) : Math.min(hp.z, b.z - 9); } // stay in front of the ball
        else if (o.id === 'R') { tx = b.x + 4; tz = b.z - s.dir * 9; }       // trail the play
        else { tx = b.x - 3; tz = b.z - s.dir * 4; }                          // umpire: close, out of the pile
        if (s.dead && o.id === 'U') { tx = b.x + 1.2; tz = b.z - s.dir * 1.2; } // walks to the spot
      } else { tx = hp.x; tz = hp.z; }
      tx = Math.max(-FIELD.halfWidth - 3, Math.min(FIELD.halfWidth + 3, tx));
      const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
      const v = d > 0.15 ? Math.min(SPEED * (s.live ? 1 : 0.45), d * 3) : 0;
      o.vx = d > 1e-4 ? dx / d * v : 0; o.vz = d > 1e-4 ? dz / d * v : 0;
      o.x += o.vx * dt; o.z += o.vz * dt;
      o.speed = v;
      // face where they are going, or the ball
      const look = s.ball || { x: s.ballX, z: s.losZ };
      const fy = v > 0.6 ? Math.atan2(o.vx, o.vz) : Math.atan2(look.x - o.x, look.z - o.z);
      let dy = fy - o.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      o.yaw += dy * Math.min(1, dt * 6);
      if (o.signalT > 0) { o.signalT -= dt; if (o.signalT <= 0) o.signal = null; }
      const mode = o.signal || (v > 0.6 ? 'run' : 'idle');
      const a = { x: o.x, z: o.z, yaw: o.yaw, speed: v, vx: o.vx, vz: o.vz, mode, t: this.t + o.phase, dt, id: o.pid, look: null };
      this.h.setPose(o.slot, animPose(a, o.pose));
    }
    // flags in flight
    for (const f of this.flags) {
      if (f.t >= 1) continue;
      f.t = Math.min(1, f.t + dt / 0.7);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 1.6 * (1 - f.t * 0.3);
      f.mesh.rotation.set(f.t >= 1 ? -Math.PI / 2 : f.t * 9, f.t * 5, 0);
    }
  }
}
