// Target Range: throw through glowing rings at 10-50 yards to learn the VR throw.
import * as THREE from 'three';
import { YD, zOfYard, clamp } from '../core/util.js';

function labelTex(text, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96;
  const g = cv.getContext('2d');
  g.font = '900 72px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = '#000'; g.strokeText(text, 128, 50);
  g.fillStyle = color; g.fillText(text, 128, 50);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TargetRange {
  constructor(app) {
    this.app = app;
    this.group = new THREE.Group();
    app.scene.add(this.group);
    this.level = 1;
    this.best = (app.save.records && app.save.records.targetBest) || 0;
    this.prev = new THREE.Vector3();
  }

  reset(level = this.level) {
    this.app.ui.hideAll();
    this.level = level;
    this.group.clear();
    this.rings = [];
    this.throws = 0; this.hits = 0; this.score = 0;
    this.maxThrows = 10;
    this.done = false;
    this.ballLive = false;
    const start = 20;
    this.origin = zOfYard(start);
    const dists = [10, 18, 26, 34, 42, 50];
    const colors = [0x38d996, 0x3ddcff, 0xffd400, 0xff8a3d, 0xff5ad1, 0xff3b30];
    dists.forEach((d, i) => {
      const r = clamp(1.35 - (level - 1) * 0.25 - i * 0.05, 0.55, 1.4);
      const x = (i % 2 ? 1 : -1) * (2 + i * 1.6) * (level > 1 ? 1 : 0.6);
      const y = 1.8 + (i % 3) * 0.7;
      const z = this.origin - d * YD;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 10, 40), new THREE.MeshBasicMaterial({ color: colors[i], toneMapped: false }));
      ring.position.set(x, y, z);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
      ring.add(disc);
      const bull = new THREE.Mesh(new THREE.RingGeometry(r * 0.3, r * 0.36, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, toneMapped: false }));
      ring.add(bull);
      const pts = 10 + i * 10;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshBasicMaterial({ map: labelTex(String(pts), '#' + colors[i].toString(16).padStart(6, '0')), transparent: true, depthWrite: false, toneMapped: false }));
      label.position.set(0, r + 0.6, 0);
      ring.add(label);
      // pole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, y - r, 6), new THREE.MeshLambertMaterial({ color: 0x555555 }));
      pole.position.set(0, -(r + (y - r) / 2), 0);
      ring.add(pole);
      this.group.add(ring);
      this.rings.push({ mesh: ring, r, pts, base: new THREE.Vector3(x, y, z), amp: level > 1 ? (level - 1) * 3.5 : 0, speed: 0.6 + i * 0.15, flash: 0 });
    });
    this.app.user.placeAt(0, this.origin, 0);
    this.app.user.giveBall();
    this.app.ball.hold();
    this.app.hud.toast('TARGET RANGE', `Level ${level}: ${this.maxThrows} throws. Hit the rings!`, '#38d996', 3);
    this.app.hud.hint(this.app.input.xr ? 'Hold GRIP, swing, let go to throw' : this.app.input.touchMode ? 'Hold THROW, drag to aim, let go' : 'Hold left click to power up, release to throw');
    this.app.field.setLines(start, start + 10, false);
  }

  update(dt) {
    const app = this.app, user = app.user, ball = app.ball;
    const t = app.time;
    for (const r of this.rings) {
      r.mesh.position.x = r.base.x + Math.sin(t * r.speed) * r.amp;
      r.flash = Math.max(0, r.flash - dt);
      r.mesh.scale.setScalar(1 + r.flash * 0.4);
      r.mesh.lookAt(user.head.x, r.mesh.position.y, user.head.z);
    }
    user.update(dt, { live: true, canMove: !this.done, canThrow: !this.done, canJump: true }, user.hasBall ? ball.mesh : null);
    user.events.length = 0;
    const th = user.consumeThrow();
    if (th && !this.done) {
      const st = app.profile.stats;
      const vel = th.vel.clone();
      if (!th.preScaled) vel.multiplyScalar(2.0 + 0.6 * (st.power - 50) / 49);
      const maxV = 17 + 10 * (st.power - 50) / 49;
      if (vel.length() > maxV) vel.setLength(maxV);
      if (vel.length() < 4) { user.giveBall(); }
      else {
        vel.add(th.addVel || new THREE.Vector3());
        ball.launch(th.pos, vel, 'user', 0.05);
        ball.onGround = null;
        this.ballLive = true; this.flightT = 0;
        this.prev.copy(ball.pos);
        this.throws++;
        app.audio.whoosh();
        app.hud.clearHint();
      }
    }
    if (this.ballLive) {
      this.flightT += dt;
      this.prev.copy(ball.pos);
      ball.update(dt);
      // ring crossings
      for (const r of this.rings) {
        if (r.hitThisThrow === this.throws) continue;
        const n = new THREE.Vector3(0, 0, 1).applyQuaternion(r.mesh.quaternion);
        const c = r.mesh.position;
        const d0 = n.dot(new THREE.Vector3().subVectors(this.prev, c));
        const d1 = n.dot(new THREE.Vector3().subVectors(ball.pos, c));
        if (d0 * d1 < 0) {
          const k = d0 / (d0 - d1);
          const hit = new THREE.Vector3().lerpVectors(this.prev, ball.pos, k);
          const off = hit.distanceTo(c);
          if (off < r.r) {
            const bull = off < r.r * 0.36;
            const pts = r.pts * (bull ? 2 : 1);
            this.score += pts; this.hits++;
            r.hitThisThrow = this.throws; r.flash = 0.6;
            app.audio.tone(880 + r.pts * 8, 0.25, 'triangle', 0.35);
            app.audio.cheer(0.5 + r.pts / 120, 2);
            app.stadium.crowd.cheer(0.9, null, 2);
            app.hud.toast(bull ? `BULLSEYE +${pts}` : `+${pts}`, '', bull ? '#ffd400' : '#38d996', 1.2);
            app.input.pulseBoth(0.6, 80);
          }
        }
      }
      if (ball.state === 'ground' || this.flightT > 4) {
        this.ballLive = false;
        if (this.throws >= this.maxThrows) this.finish();
        else { user.giveBall(); ball.hold(); }
      }
    }
    app.hud.setWrist({ practice: true, title: `RANGE LV ${this.level}`, line1: `${this.score} PTS`, line2: `Throw ${Math.min(this.throws + 1, this.maxThrows)}/${this.maxThrows}` });
  }

  finish() {
    this.done = true;
    const app = this.app;
    if (this.score > this.best) { this.best = this.score; app.save.records.targetBest = this.best; app.persist(); }
    app.ball.hide();
    app.screens.open('targetDone', {
      score: this.score, hits: this.hits, throws: this.throws, best: this.best, level: this.level,
      onAgain: () => { app.ui.hideAll(); this.reset(this.level); },
      onNext: () => { app.ui.hideAll(); this.reset(Math.min(3, this.level + 1)); },
      onMenu: () => app.quitToMenu(),
    });
  }

  dispose() { this.app.scene.remove(this.group); }
}
