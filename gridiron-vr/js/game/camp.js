// The showcase camp after your high school season: a 40-yard dash, a 5-10-5 shuttle, and for
// quarterbacks a throwing test. Your times (and how your season went) decide the college offers.
import * as THREE from 'three';
import { YD, zOfYard } from '../core/util.js';
import { TargetRange } from './targets.js';

const SHUTTLE_X = 5 * YD;

// The game's run speeds aren't real-world speeds, so the laser timer converts to a realistic
// official time: a starting high school receiver runs about a 4.75, a maxed-out burner a 4.35.
export function officialTime(drill, raw) {
  const t = drill === 'forty' ? 4.35 + (raw - 4.3) * 0.45 : 4.0 + (raw - 5.3) * 1.4;
  return Math.round(Math.min(6.0, Math.max(drill === 'forty' ? 4.22 : 3.85, t)) * 100) / 100;
}

export class Camp {
  constructor(app, opts) {
    this.app = app;
    this.opts = opts; // { qb, onDone(res) }
    this.group = new THREE.Group();
    app.scene.add(this.group);
    this.drills = ['forty', 'shuttle'].concat(opts.qb ? ['throw'] : []);
    this.di = -1;
    this.res = {};
    this.coneMat = new THREE.MeshLambertMaterial({ color: 0xff6a13, emissive: 0x000000 });
    this.coneGeo = new THREE.ConeGeometry(0.22, 0.55, 12).translate(0, 0.275, 0);
    app.field.setLines(10, 50, false);
    this.next();
  }

  cone(x, z, mat = this.coneMat) {
    const c = new THREE.Mesh(this.coneGeo, mat);
    c.position.set(x, 0, z);
    this.group.add(c);
    return c;
  }

  // a line of tape across the field with a pole at each end
  gate(z, color) {
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(12, 0.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    tape.position.set(0, 0.02, z);
    this.group.add(tape);
    for (const x of [-6, 6]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), new THREE.MeshLambertMaterial({ color }));
      pole.position.set(x, 1.1, z);
      this.group.add(pole);
    }
  }

  next() {
    if (this.disposed) return; // quit from the pause menu while a timer was pending
    const app = this.app;
    this.group.clear();
    if (this.tr) { this.tr.dispose(); this.tr = null; }
    this.di++;
    const d = this.drills[this.di];
    if (!d) { this.done = true; app.hud.clearHint(); this.opts.onDone(this.res); return; }
    this.drill = d;
    this.state = 'set';
    this.t = 0;
    app.user.takeBall();
    app.ball.hide();
    app.user.stamina = 1;
    if (d === 'forty') {
      this.startZ = zOfYard(10); this.endZ = zOfYard(50);
      this.gate(this.startZ, 0xffffff); this.gate(this.endZ, 0xffd400);
      this.cone(-6, this.startZ); this.cone(6, this.startZ); this.cone(-6, this.endZ); this.cone(6, this.endZ);
      app.user.placeAt(0, this.startZ + 0.6, 0);
      app.hud.toast('40-YARD DASH', 'Sprint through the yellow gate', '#ffd400', 2.6);
    } else if (d === 'shuttle') {
      this.z0 = zOfYard(30);
      this.gate(this.z0, 0xffffff);
      this.hot = new THREE.MeshLambertMaterial({ color: 0xffd400, emissive: 0xb08a00 });
      this.cones = { L: this.cone(-SHUTTLE_X, this.z0), R: this.cone(SHUTTLE_X, this.z0) };
      this.cone(0, this.z0 - 1.2);
      app.user.placeAt(0, this.z0 + 0.4, 0);
      this.leg = 0; // 0: go right, 1: go left, 2: back through the middle
      app.hud.toast('SHUTTLE', 'Right cone, left cone, back through the middle', '#ffd400', 2.6);
    } else if (d === 'throw') {
      this.tr = new TargetRange(app);
      this.tr.reset(1);
      this.tr.maxThrows = 6;
      this.tr.finish = () => { this.tr.done = true; this.res.acc = this.tr.hits / this.tr.maxThrows; this.res.throwPts = this.tr.score; this.app.after(1.2, () => this.next()); };
      app.hud.toast('THROWING TEST', '6 throws: hit as many rings as you can', '#ffd400', 2.6);
      this.state = 'throw';
      return;
    }
    // countdown, then go
    const beep = (f) => app.audio.tone(f, 0.12, 'square', 0.25);
    app.hud.hint('Get set...', this.drill === 'forty' ? 'Run on GO' : 'Go right first');
    app.after(1.4, () => { if (this.state === 'set') { app.hud.hint('3'); beep(660); } });
    app.after(2.0, () => { if (this.state === 'set') { app.hud.hint('2'); beep(660); } });
    app.after(2.6, () => { if (this.state === 'set') { app.hud.hint('1'); beep(660); } });
    app.after(3.2, () => { if (this.state === 'set') { this.state = 'run'; this.t = 0; app.hud.hint('GO!'); beep(1320); app.audio.whistle(); } });
  }

  update(dt) {
    const app = this.app, user = app.user;
    if (this.state === 'throw' && this.tr) { this.tr.update(dt); return; }
    const running = this.state === 'run';
    user.update(dt, { live: running, canMove: running, canThrow: false, canJump: false }, null);
    user.events.length = 0;
    user.consumeThrow();
    if (running) {
      this.t += dt;
      const h = user.head;
      if (this.drill === 'forty') {
        app.hud.hint('RUN!', 'Through the yellow gate');
        if (h.z <= this.endZ || this.t > 9) this.finishDrill(this.t);
      } else if (this.drill === 'shuttle') {
        if (this.t > 10) this.finishDrill(this.t);
        else if (this.leg === 0 && h.x >= SHUTTLE_X - 0.35) { this.leg = 1; app.audio.tone(990, 0.08, 'triangle', 0.25); }
        else if (this.leg === 1 && h.x <= -SHUTTLE_X + 0.35) { this.leg = 2; app.audio.tone(990, 0.08, 'triangle', 0.25); }
        else if (this.leg === 2 && h.x >= 0) this.finishDrill(this.t);
        this.cones.R.material = this.leg === 0 ? this.hot : this.coneMat;
        this.cones.L.material = this.leg === 1 ? this.hot : this.coneMat;
        if (this.state === 'run') app.hud.hint(['RIGHT CONE', 'LEFT CONE', 'BACK TO THE MIDDLE!'][this.leg], ['Touch the right cone', 'All the way to the left cone', 'Finish through the start line'][this.leg]);
      }
    }
    const names = { forty: '40-YARD DASH', shuttle: 'SHUTTLE', throw: 'THROWING' };
    const line2 = [this.res.forty ? `40: ${this.res.forty.toFixed(2)}` : '', this.res.shuttle ? `SH: ${this.res.shuttle.toFixed(2)}` : ''].filter(Boolean).join('  ');
    app.hud.setWrist({ practice: true, title: 'SHOWCASE CAMP', line1: names[this.drill] || '', line2: line2 || `Drill ${this.di + 1} of ${this.drills.length}` });
  }

  finishDrill(raw) {
    const app = this.app;
    this.state = 'done';
    const time = officialTime(this.drill, raw);
    this.res[this.drill] = time;
    const good = this.drill === 'forty' ? time < 4.7 : time < 4.45;
    app.hud.toast(`OFFICIAL: ${time.toFixed(2)}`, good ? 'The scouts are writing that down' : 'Not bad. The season counts too.', good ? '#38d996' : '#ffb38a', 2.4);
    app.audio.cheer(good ? 0.6 : 0.3, 2);
    app.hud.clearHint();
    app.after(2.6, () => this.next());
  }

  dispose() {
    this.disposed = true;
    this.state = 'gone';
    if (this.tr) this.tr.dispose();
    this.app.scene.remove(this.group);
  }
}
