// The football: model, flight physics with a tight spiral, bounces.
import * as THREE from 'three';

export const GRAVITY = 9.81;

function buildBallMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 16, 12).scale(1, 1, 1.65),
    new THREE.MeshLambertMaterial({ color: 0x7a3e1d }));
  g.add(body);
  const white = new THREE.MeshLambertMaterial({ color: 0xf4f0e8 });
  const lace = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.09), white);
  lace.position.set(0, 0.084, 0);
  g.add(lace);
  for (let i = -2; i <= 2; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.007, 0.007), white);
    s.position.set(0, 0.085, i * 0.018);
    g.add(s);
  }
  // end stripes
  for (const z of [-0.105, 0.105]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.006, 4, 16), white);
    ring.position.z = z;
    g.add(ring);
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
