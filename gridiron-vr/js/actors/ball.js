// The football: model, flight physics with a tight spiral, bounces.
import * as THREE from 'three';

export const GRAVITY = 9.81;

// Pebbled leather with four panel seams, white end stripes and the white laces. u = around,
// v = tip to tip. Also a height map of the same layout for the displacement: grooves at the
// seams, the lace standing proud (spine and cross stitches), the pebble grain.
const LACE = { v0: 0.33, v1: 0.67, n: 8 };
function ballTextures() {
  const W = 512, H = 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const hv = document.createElement('canvas'); hv.width = W; hv.height = H;
  const g = cv.getContext('2d'), h = hv.getContext('2d');
  g.fillStyle = '#6e3518'; g.fillRect(0, 0, W, H);
  h.fillStyle = '#808080'; h.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) {
    const v = Math.random(), x = Math.random() * W, y = Math.random() * H, r = 0.8 + Math.random() * 1.6;
    g.fillStyle = v < 0.5 ? `rgba(40,16,6,${0.22 + v * 0.3})` : `rgba(150,80,40,${(v - 0.5) * 0.3})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    h.fillStyle = `rgba(${v < 0.5 ? 100 : 160},${v < 0.5 ? 100 : 160},${v < 0.5 ? 100 : 160},0.5)`;
    h.beginPath(); h.arc(x, y, r, 0, Math.PI * 2); h.fill();
  }
  // darker toward the tips (handled/worn)
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, 'rgba(20,8,2,0.35)'); gr.addColorStop(0.2, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(20,8,2,0.35)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // panel seams: dark lines, deep grooves
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    g.fillStyle = 'rgba(25,10,4,0.9)'; g.fillRect(u * W - 2, 0, 5, H);
    h.fillStyle = '#303030'; h.fillRect(u * W - 3, 0, 6, H);
    h.fillStyle = '#5a5a5a'; h.fillRect(u * W - 5, 0, 2, H); h.fillRect(u * W + 3, 0, 2, H);
  }
  // end stripes (colour only, painted on)
  g.fillStyle = '#f1ece2';
  for (const v of [0.133, 0.812]) { g.fillRect(W * 0.375, v * H, W * 0.25, H * 0.047); g.fillRect(W * 0.875, v * H, W * 0.125, H * 0.047); g.fillRect(0, v * H, W * 0.125, H * 0.047); }
  // laces on top (u = 0.5): a spine along the seam and cross stitches over it
  const lx = W * 0.5, ly0 = LACE.v0 * H, ly1 = LACE.v1 * H;
  const paint = (ctx, fill) => {
    ctx.fillStyle = fill;
    ctx.fillRect(lx - 4, ly0, 8, ly1 - ly0);
    for (let k = 0; k < LACE.n; k++) {
      const y = ly0 + (ly1 - ly0) * (k + 0.5) / LACE.n;
      ctx.beginPath(); ctx.roundRect(lx - 24, y - 4.5, 48, 9, 4); ctx.fill();
    }
  };
  paint(g, '#f4f0e8');
  paint(h, '#ffffff');
  // stitch shading between the cross laces
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let k = 0; k < LACE.n; k++) { const y = ly0 + (ly1 - ly0) * (k + 0.5) / LACE.n; g.fillRect(lx - 24, y + 4.5, 48, 1.5); }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const height = new THREE.CanvasTexture(hv);
  return { map, height };
}

// A lathe (nose along Z) whose segments bunch up round the top, where the laces are, so the
// displacement has vertices to move: u stays proportional to the angle (no texture stretch).
function ballGeometry(NU, NV) {
  const R = 0.085, L = 0.142;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= NV; j++) {
    // along the ball: denser in the middle (the lace), rounder ends
    const s = j / NV, x = 2 * s - 1, w = 0.55 * x + 0.45 * x * x * x;
    const z = w * L, r = Math.max(0.0005, R * Math.pow(Math.max(0, 1 - w * w), 0.72));
    const v = (w + 1) / 2;
    for (let i = 0; i <= NU; i++) {
      const t = 2 * (i / NU) - 1, wa = 0.3 * t + 0.7 * t * t * t;   // 1/0.3 = 3.3x denser at the top
      const phi = Math.PI + Math.PI * wa;
      // top of the ball (+Y) is phi = pi: y = -r cos(phi)
      pos.push(r * Math.sin(phi), -r * Math.cos(phi), z);
      uv.push(phi / (Math.PI * 2), v);
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildBallMesh(gfx) {
  const g = new THREE.Group();
  const T = ballTextures();
  // displacement mapping: the height map moves the vertices (laces up 3.5 mm, seams down 1 mm),
  // and the same map bumps the shading for the pebble grain too fine for any vertex
  const mat = new THREE.MeshStandardMaterial({
    map: T.map, roughness: 0.62, metalness: 0,
    displacementMap: T.height, displacementScale: 0.007, displacementBias: -0.0035,
    bumpMap: T.height, bumpScale: 0.9,
  });
  // per-object motion blur, part 1: in a fast spiral the leather smears round the ball (the
  // colour is averaged over the turn made during one frame: uSpin, in u)
  mat.userData.spin = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSpin = mat.userData.spin;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform float uSpin;')
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 sampledDiffuseColor = vec4(0.0);
          for (int i = 0; i < 6; i++) sampledDiffuseColor += texture2D(map, vMapUv + vec2(uSpin * (float(i) / 5.0 - 0.5), 0.0));
          sampledDiffuseColor /= 6.0;
          diffuseColor *= sampledDiffuseColor;
        #endif`);
  };
  const hi = !gfx || gfx.name === 'high';
  const body = new THREE.Mesh(hi ? ballGeometry(84, 60) : ballGeometry(56, 40), mat);
  body.castShadow = true;
  g.add(body);
  g.userData.body = body;
  return g;
}

export class Ball {
  constructor(scene, gfx) {
    this.mesh = buildBallMesh(gfx);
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
    // per-object motion blur, part 2: faint copies strung back along the flight path over
    // about one frame's travel, so a fast throw streaks instead of strobing
    this.ghosts = [];
    const body = this.mesh.userData.body;
    for (let k = 0; k < 3; k++) {
      const gm = new THREE.MeshStandardMaterial({ map: body.material.map, roughness: 0.62, transparent: true, opacity: 0.22 - k * 0.05, depthWrite: false });
      const gh = new THREE.Mesh(body.geometry, gm);
      gh.visible = false;
      gh.renderOrder = 3;
      scene.add(gh);
      this.ghosts.push(gh);
    }
  }

  // the motion blur: smear the spiral, trail ghosts behind a fast ball
  blur(dt) {
    const sp = this.vel.length(), fast = this.state === 'air' && this.mesh.visible && sp > 6;
    // turn per frame (38 rad/s spin) in texture u, held to about a quarter turn
    this.mesh.userData.body.material.userData.spin.value = fast ? Math.min(0.25, 38 * dt / (Math.PI * 2)) : 0;
    this.ghosts.forEach((g, k) => {
      g.visible = fast;
      if (!fast) return;
      g.position.copy(this.pos).addScaledVector(this.vel, -dt * (k + 1) / 3.2);
      g.quaternion.copy(this.mesh.quaternion);
    });
  }

  hide() { this.state = 'hidden'; this.mesh.visible = false; this.carrier = null; for (const g of this.ghosts) g.visible = false; }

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
    this.blur(dt);
  }
}
