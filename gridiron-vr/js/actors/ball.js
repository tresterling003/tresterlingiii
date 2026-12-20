// The football: model, flight physics with a tight spiral, bounces.
import * as THREE from 'three';

export const GRAVITY = 9.81;

// Pebbled leather with four panel seams and white end stripes. u = around, v = tip to tip.
function leatherTexture() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#6e3518'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 2600; i++) {
    const v = Math.random();
    g.fillStyle = v < 0.5 ? `rgba(40,16,6,${0.25 + v * 0.3})` : `rgba(150,80,40,${(v - 0.5) * 0.35})`;
    g.beginPath(); g.arc(Math.random() * 256, Math.random() * 128, 0.6 + Math.random() * 1.1, 0, Math.PI * 2); g.fill();
  }
  // darker toward the tips (handled/worn)
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(20,8,2,0.35)'); gr.addColorStop(0.2, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(20,8,2,0.35)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(25,10,4,0.9)';
  for (const u of [0, 64, 128, 192]) g.fillRect(u - 1, 0, 2.5, 128);
  g.fillStyle = '#f1ece2';
  for (const v of [17, 104]) { g.fillRect(96, v, 64, 6); g.fillRect(224, v, 32, 6); g.fillRect(0, v, 32, 6); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildBallMesh() {
  const g = new THREE.Group();
  // prolate, pointed profile: r(z) = R (1 - (z/L)^2)^0.72
  const R = 0.085, L = 0.142, pts = [];
  for (let i = 0; i <= 24; i++) {
    const z = -L + (i / 24) * L * 2;
    pts.push(new THREE.Vector2(Math.max(0.0005, R * Math.pow(Math.max(0, 1 - (z / L) * (z / L)), 0.72)), z));
  }
  const geo = new THREE.LatheGeometry(pts, 28).rotateX(Math.PI / 2);
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: leatherTexture(), roughness: 0.62, metalness: 0 }));
  body.castShadow = true;
  g.add(body);
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.5 });
  const lace = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.007, 0.095), white);
  lace.position.set(0, 0.084, 0);
  g.add(lace);
  for (let i = -3; i <= 3; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.006, 0.0065), white);
    st.position.set(0, 0.0845, i * 0.0135);
    g.add(st);
  }
  return g;
}

export class Ball {
  constructor(scene) {
    this.mesh = buildBallMesh();
    scene.add(this.mesh);
    this.pos = new THREE.Vector3(0, -10, 0);
    this.vel = new THREE.Vector3();
    this.state = 'hidden';  // hidden | held | air | ground | carried | snap
    this.carrier = null;    // Athlete when carried
    this.spin = 0;
    this.airTime = 0;
    this.thrower = null;
    this.trail = [];
    this.q = new THREE.Quaternion();
    this.q2 = new THREE.Quaternion();
    this.fwd = new THREE.Vector3(0, 0, 1);
    this.tmp = new THREE.Vector3();
    this.onGround = null;   // callback(ball)
    this.wobble = 0;
    this.mesh.visible = false;
  }

  hide() { this.state = 'hidden'; this.mesh.visible = false; this.carrier = null; }

  launch(pos, vel, thrower, wobble = 0) {
    this.pos.copy(pos); this.vel.copy(vel);
    this.state = 'air'; this.carrier = null; this.thrower = thrower;
    this.airTime = 0; this.wobble = wobble;
    this.mesh.visible = true;
    this.groundHits = 0;
  }

  carry(athlete) { this.state = 'carried'; this.carrier = athlete; this.mesh.visible = true; }
  hold() { this.state = 'held'; this.carrier = null; this.mesh.visible = true; }

  // Predict where the ball crosses height h on the way down. Returns {x, z, t} or null.
  predictAt(h) {
    const y0 = this.pos.y - h, vy = this.vel.y;
    const disc = vy * vy + 2 * GRAVITY * y0;
    if (disc < 0) return null;
    const t = (vy + Math.sqrt(disc)) / GRAVITY;
    return { x: this.pos.x + this.vel.x * t, z: this.pos.z + this.vel.z * t, t };
  }

  update(dt) {
    if (this.state === 'air' || this.state === 'ground') {
      this.airTime += dt;
      this.vel.y -= GRAVITY * dt;
      this.pos.addScaledVector(this.vel, dt);
      if (this.pos.y < 0.09) {
        this.pos.y = 0.09;
        if (this.state === 'air' && this.onGround) this.onGround(this);
        this.state = 'ground';
        this.vel.y = Math.abs(this.vel.y) * 0.35;
        this.vel.x *= 0.55; this.vel.z *= 0.55;
        this.spin *= 0.5;
        if (Math.abs(this.vel.y) < 0.4) this.vel.y = 0;
      }
      // orientation: nose along velocity, spiral spin
      const sp = this.vel.length();
      if (sp > 0.5 && this.state === 'air') {
        this.tmp.copy(this.vel).normalize();
        this.q.setFromUnitVectors(this.fwd, this.tmp);
        this.spin += dt * 38;
        this.q2.setFromAxisAngle(this.fwd, this.spin + Math.sin(this.airTime * 9) * this.wobble);
        this.q.multiply(this.q2);
        this.mesh.quaternion.copy(this.q);
      } else if (this.state === 'ground') {
        this.mesh.rotation.x += dt * Math.hypot(this.vel.x, this.vel.z) * 3;
      }
      this.mesh.position.copy(this.pos);
    } else if (this.state === 'carried' && this.carrier) {
      this.carrier.handPos(this.pos);
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.set(0.3, this.carrier.yaw, 0);
    }
  }
}
