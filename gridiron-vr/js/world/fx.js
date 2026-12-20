// Celebration effects: fireworks over the stadium, confetti, end-zone flame jets.
import * as THREE from 'three';
import { FIELD } from '../core/util.js';

function dotTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(cv);
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    const tex = dotTexture();
    // Fireworks / flames share one particle pool
    this.N = 3000;
    this.p = new Float32Array(this.N * 3);
    this.v = new Float32Array(this.N * 3);
    this.c = new Float32Array(this.N * 3);
    this.life = new Float32Array(this.N);
    this.drag = new Float32Array(this.N);
    this.grav = new Float32Array(this.N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.c, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 1.6, map: tex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
    this.cursor = 0;
    for (let i = 0; i < this.N; i++) this.p[i * 3 + 1] = -999;

    // Confetti
    this.CN = 700;
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), this.CN);
    this.confetti.frustumCulled = false;
    this.cState = [];
    const col = new THREE.Color();
    for (let i = 0; i < this.CN; i++) {
      col.setHSL(Math.random(), 0.9, 0.6);
      this.confetti.setColorAt(i, col);
      this.cState.push({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: Math.random() * 6 });
    }
    this.confetti.visible = false;
    scene.add(this.confetti);
    this.confettiTime = 0;
    this.shows = [];
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.one = new THREE.Vector3(1, 1, 1);
  }

  spawn(x, y, z, vx, vy, vz, r, g, b, life, drag = 0.98, grav = 1) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.N;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.c[i * 3] = r; this.c[i * 3 + 1] = g; this.c[i * 3 + 2] = b;
    this.life[i] = life; this.drag[i] = drag; this.grav[i] = grav;
  }

  burst(x, y, z, color) {
    const c = new THREE.Color(color);
    const n = 160;
    for (let k = 0; k < n; k++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u), sp = 14 + Math.random() * 6;
      this.spawn(x, y, z, s * Math.cos(th) * sp, u * sp, s * Math.sin(th) * sp, c.r, c.g, c.b, 1.6 + Math.random() * 0.8, 0.965, 0.5);
    }
  }

  // Fireworks show for `seconds` using the given colours.
  fireworks(colors, seconds = 6) {
    this.shows.push({ t: seconds, next: 0, colors });
  }

  flames(zSign) {
    const z = zSign * FIELD.goalZ;
    for (const x of [-FIELD.halfWidth - 3, FIELD.halfWidth + 3]) {
      for (let k = 0; k < 140; k++) {
        this.spawn(x + (Math.random() - 0.5) * 0.6, 0.5, z + (Math.random() - 0.5) * 0.6,
          (Math.random() - 0.5) * 1.5, 10 + Math.random() * 8, (Math.random() - 0.5) * 1.5,
          1, 0.45 + Math.random() * 0.3, 0.1, 0.5 + Math.random() * 0.6, 0.92, 0.2);
      }
    }
  }

  confettiAt(center) {
    this.confetti.visible = true;
    this.confettiTime = 9;
    for (const s of this.cState) {
      s.p.set(center.x + (Math.random() - 0.5) * 30, 12 + Math.random() * 14, center.z + (Math.random() - 0.5) * 30);
      s.v.set((Math.random() - 0.5) * 0.6, -0.8 - Math.random() * 0.8, (Math.random() - 0.5) * 0.6);
    }
  }

  update(dt) {
    for (const sh of this.shows) {
      sh.t -= dt; sh.next -= dt;
      if (sh.next <= 0 && sh.t > 0) {
        sh.next = 0.25 + Math.random() * 0.35;
        const ang = Math.random() * Math.PI * 2, rad = 60 + Math.random() * 50;
        this.burst(Math.sin(ang) * rad * 0.7, 85 + Math.random() * 35, Math.cos(ang) * rad, sh.colors[Math.floor(Math.random() * sh.colors.length)]);
      }
    }
    this.shows = this.shows.filter((s) => s.t > 0);
    const P = this.p, V = this.v;
    let any = false;
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      const d = Math.pow(this.drag[i], dt * 60);
      V[i * 3] *= d; V[i * 3 + 1] = V[i * 3 + 1] * d - 9.8 * this.grav[i] * dt; V[i * 3 + 2] *= d;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      if (this.life[i] <= 0) P[i * 3 + 1] = -999;
      else if (this.life[i] < 0.5) { this.c[i * 3] *= 0.95; this.c[i * 3 + 1] *= 0.95; this.c[i * 3 + 2] *= 0.95; }
    }
    if (any || this._wasAny) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
    }
    this._wasAny = any;

    if (this.confettiTime > 0) {
      this.confettiTime -= dt;
      for (let i = 0; i < this.CN; i++) {
        const s = this.cState[i];
        s.p.addScaledVector(s.v, dt);
        s.p.x += Math.sin(this.confettiTime * 2 + s.w) * dt * 0.4;
        s.r.x += dt * s.w; s.r.y += dt * (s.w * 0.7);
        if (s.p.y < 0.02) s.v.set(0, 0, 0);
        this.q.setFromEuler(s.r);
        this.m.compose(s.p, this.q, this.one);
        this.confetti.setMatrixAt(i, this.m);
      }
      this.confetti.instanceMatrix.needsUpdate = true;
      if (this.confettiTime <= 0) this.confetti.visible = false;
    }
  }
}
