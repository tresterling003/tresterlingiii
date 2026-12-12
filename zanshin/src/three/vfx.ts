import * as THREE from 'three';
import { tex } from './toon';
import { TAU, clamp, easeOutCubic } from '../core/math';

// ---------------------------------------------------------------------------
// GPU particle pool (one draw call per blend mode)
// ---------------------------------------------------------------------------
const PVERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
uniform float uScale;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const PFRAG = /* glsl */ `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
  if (gl_FragColor.a < 0.01) discard;
}`;

interface PState { life: number; max: number; vx: number; vy: number; vz: number; g: number; drag: number; s0: number; s1: number; a0: number; r: number; gr: number; b: number; r2: number; g2: number; b2: number }

export interface ParticleOpts {
  count?: number;
  color?: THREE.ColorRepresentation;
  color2?: THREE.ColorRepresentation;
  speed?: number;
  speedMin?: number;
  dir?: THREE.Vector3; // bias direction
  spread?: number; // 0..1 (1 = sphere)
  up?: number; // extra upward velocity
  life?: number;
  size?: number;
  sizeEnd?: number;
  gravity?: number;
  drag?: number;
  alpha?: number;
  radius?: number; // spawn radius
}

class ParticlePool {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private st: PState[] = [];
  private next = 0;
  private alive = 0;
  readonly cap: number;

  constructor(cap: number, map: THREE.Texture, blending: THREE.Blending) {
    this.cap = cap;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    for (let i = 0; i < cap; i++) {
      this.pos[i * 3 + 1] = -9999;
      this.st.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, s0: 1, s1: 1, a0: 1, r: 1, gr: 1, b: 1, r2: 1, g2: 1, b2: 1 });
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      vertexShader: PVERT,
      fragmentShader: PFRAG,
      uniforms: { uMap: { value: map }, uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  setScale(px: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = px;
  }

  emit(p: THREE.Vector3, o: ParticleOpts) {
    const n = o.count ?? 10;
    const c1 = new THREE.Color(o.color ?? 0xffffff);
    const c2 = new THREE.Color(o.color2 ?? o.color ?? 0xffffff);
    const sp = o.speed ?? 4, spMin = o.speedMin ?? sp * 0.3;
    const spread = o.spread ?? 1;
    const rad = o.radius ?? 0;
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.cap;
      const s = this.st[i];
      // random direction
      let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1, dz = Math.random() * 2 - 1;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      if (o.dir) {
        dx = o.dir.x * (1 - spread) + dx * spread;
        dy = o.dir.y * (1 - spread) + dy * spread;
        dz = o.dir.z * (1 - spread) + dz * spread;
        const l2 = Math.hypot(dx, dy, dz) || 1;
        dx /= l2; dy /= l2; dz /= l2;
      }
      const v = spMin + Math.random() * (sp - spMin);
      s.vx = dx * v;
      s.vy = dy * v + (o.up ?? 0);
      s.vz = dz * v;
      s.g = o.gravity ?? 0;
      s.drag = o.drag ?? 1.5;
      s.max = s.life = (o.life ?? 0.6) * (0.7 + Math.random() * 0.6);
      s.s0 = (o.size ?? 0.4) * (0.7 + Math.random() * 0.6);
      s.s1 = o.sizeEnd ?? 0;
      s.a0 = o.alpha ?? 1;
      s.r = c1.r; s.gr = c1.g; s.b = c1.b;
      s.r2 = c2.r; s.g2 = c2.g; s.b2 = c2.b;
      const rr = rad ? Math.random() * rad : 0;
      this.pos[i * 3] = p.x + dx * rr;
      this.pos[i * 3 + 1] = p.y + dy * rr * 0.5;
      this.pos[i * 3 + 2] = p.z + dz * rr;
    }
    this.alive = this.cap;
  }

  update(dt: number) {
    if (this.alive === 0) return;
    let any = 0;
    for (let i = 0; i < this.cap; i++) {
      const s = this.st[i];
      if (s.life <= 0) {
        if (this.alpha[i] !== 0) { this.alpha[i] = 0; this.pos[i * 3 + 1] = -9999; }
        continue;
      }
      any++;
      s.life -= dt;
      const f = Math.exp(-s.drag * dt);
      s.vx *= f; s.vz *= f; s.vy = s.vy * f - s.g * dt;
      this.pos[i * 3] += s.vx * dt;
      this.pos[i * 3 + 1] += s.vy * dt;
      this.pos[i * 3 + 2] += s.vz * dt;
      const t = 1 - Math.max(0, s.life) / s.max;
      this.size[i] = s.s0 + (s.s1 * s.s0 - s.s0) * t;
      this.alpha[i] = s.a0 * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9);
      this.col[i * 3] = s.r + (s.r2 - s.r) * t;
      this.col[i * 3 + 1] = s.gr + (s.g2 - s.gr) * t;
      this.col[i * 3 + 2] = s.b + (s.b2 - s.b) * t;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    if (!any) this.alive = 0;
  }
}

// ---------------------------------------------------------------------------
// Weapon trail ribbon
// ---------------------------------------------------------------------------
const TVERT = `attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `;
const TFRAG = `uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ float a = vA * uOpacity; gl_FragColor = vec4(mix(uColor, vec3(1.0), vA*vA*0.6) * a, a);} `;

export class Trail {
  readonly mesh: THREE.Mesh;
  private n: number;
  private base: THREE.Vector3[] = [];
  private tip: THREE.Vector3[] = [];
  private pos: Float32Array;
  private a: Float32Array;
  active = false;
  private fade = 0;
  private mat: THREE.ShaderMaterial;

  constructor(color: THREE.ColorRepresentation, segments = 14) {
    this.n = segments;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(segments * 2 * 3);
    this.a = new Float32Array(segments * 2);
    const idx: number[] = [];
    for (let i = 0; i < segments - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: TVERT,
      fragmentShader: TFRAG,
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    for (let i = 0; i < segments; i++) {
      this.base.push(new THREE.Vector3());
      this.tip.push(new THREE.Vector3());
    }
  }

  setColor(c: THREE.ColorRepresentation) {
    this.mat.uniforms.uColor.value.set(c);
  }

  reset(b: THREE.Vector3, t: THREE.Vector3) {
    for (let i = 0; i < this.n; i++) {
      this.base[i].copy(b);
      this.tip[i].copy(t);
    }
  }

  push(b: THREE.Vector3, t: THREE.Vector3, on: boolean, dt: number) {
    if (on && !this.active) this.reset(b, t);
    this.active = on;
    this.fade = on ? 1 : Math.max(0, this.fade - dt * 6);
    // shift history, then add sub-steps for smoother arcs
    for (let i = this.n - 1; i > 1; i--) {
      this.base[i].copy(this.base[i - 2]);
      this.tip[i].copy(this.tip[i - 2]);
    }
    this.base[1].lerpVectors(this.base[2], b, 0.5);
    this.tip[1].lerpVectors(this.tip[2], t, 0.5);
    this.base[0].copy(b);
    this.tip[0].copy(t);
    for (let i = 0; i < this.n; i++) {
      const k = i * 6;
      this.pos[k] = this.base[i].x; this.pos[k + 1] = this.base[i].y; this.pos[k + 2] = this.base[i].z;
      this.pos[k + 3] = this.tip[i].x; this.pos[k + 4] = this.tip[i].y; this.pos[k + 5] = this.tip[i].z;
      const f = 1 - i / (this.n - 1);
      this.a[i * 2] = f * 0.25;
      this.a[i * 2 + 1] = f;
    }
    this.mat.uniforms.uOpacity.value = this.fade;
    this.mesh.visible = this.fade > 0.01;
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aA.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// Timed mesh effects
// ---------------------------------------------------------------------------
interface Fx {
  obj: THREE.Object3D;
  t: number;
  dur: number;
  update: (k: number, dt: number) => void;
  done?: () => void;
}

const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();

function addMat(map: THREE.Texture | null, color: THREE.ColorRepresentation, opacity = 1, side: THREE.Side = THREE.DoubleSide) {
  return new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side, toneMapped: false });
}

export class VFX {
  readonly add: ParticlePool;
  readonly smoke: ParticlePool;
  private fx: Fx[] = [];
  private lights: { l: THREE.PointLight; t: number; dur: number; i0: number }[] = [];
  private geo = {
    plane: new THREE.PlaneGeometry(1, 1),
    ring: new THREE.RingGeometry(0.75, 1, 48),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 24, 1, true),
    cone: new THREE.ConeGeometry(1, 1, 18, 1, true),
    sphere: new THREE.SphereGeometry(1, 16, 12),
    spike: new THREE.ConeGeometry(0.35, 1.6, 5),
    rock: new THREE.DodecahedronGeometry(1, 0),
    arc: (() => {
      // crescent ribbon for slash smears: uv.x runs along the arc
      const g = new THREE.BufferGeometry();
      const seg = 24, pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const t = i / seg;
        const a = -Math.PI * 0.62 + t * Math.PI * 1.24;
        const w = Math.sin(t * Math.PI) * 0.42 + 0.02;
        pos.push(Math.sin(a) * (1 - w * 0.2), 0, Math.cos(a) * (1 - w * 0.2), Math.sin(a) * (1 + w * 0.6), 0, Math.cos(a) * (1 + w * 0.6));
        uv.push(t, 0, t, 1);
        if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    })(),
  };
  private scene: THREE.Scene;
  quality: 'low' | 'medium' | 'high';

  constructor(scene: THREE.Scene, quality: 'low' | 'medium' | 'high') {
    this.scene = scene;
    this.quality = quality;
    const cap = quality === 'low' ? 1200 : quality === 'medium' ? 2400 : 3600;
    this.add = new ParticlePool(cap, tex.spark(), THREE.AdditiveBlending);
    this.smoke = new ParticlePool(Math.round(cap / 3), tex.smoke(), THREE.NormalBlending);
    scene.add(this.add.points, this.smoke.points);
    const nl = quality === 'low' ? 1 : 3;
    for (let i = 0; i < nl; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 14, 2);
      l.position.set(0, -100, 0);
      scene.add(l);
      this.lights.push({ l, t: 0, dur: 0, i0: 0 });
    }
  }

  setViewport(h: number, fovDeg: number) {
    const px = h / (2 * Math.tan((fovDeg * Math.PI) / 360));
    this.add.setScale(px);
    this.smoke.setScale(px);
  }

  private push(f: Fx) {
    this.scene.add(f.obj);
    this.fx.push(f);
    f.update(0, 0);
  }

  light(p: THREE.Vector3, color: THREE.ColorRepresentation, intensity = 30, dur = 0.25) {
    let best = this.lights[0];
    for (const L of this.lights) if (L.t <= 0 || L.t < best.t) best = L;
    if (!best) return;
    best.l.position.copy(p);
    best.l.color.set(color);
    best.i0 = intensity;
    best.dur = best.t = dur;
  }

  // ---------------- particles ----------------
  burst(p: THREE.Vector3, o: ParticleOpts) {
    this.add.emit(p, o);
  }
  puff(p: THREE.Vector3, o: ParticleOpts) {
    this.smoke.emit(p, o);
  }

  sparks(p: THREE.Vector3, dir: THREE.Vector3, color: THREE.ColorRepresentation, n = 14) {
    this.add.emit(p, { count: n, color: 0xffffff, color2: color, speed: 14, dir, spread: 0.55, life: 0.32, size: 0.22, gravity: 14, drag: 3 });
  }

  // ---------------- meshes ----------------
  /** Anime impact star + flash ring + sparks. */
  impact(p: THREE.Vector3, color: THREE.ColorRepresentation, scale = 1, dir?: THREE.Vector3) {
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.star(), color, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false }));
    star.position.copy(p);
    star.material.rotation = Math.random() * TAU;
    star.renderOrder = 10;
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow(), color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false }));
    core.position.copy(p);
    core.renderOrder = 11;
    const grp = new THREE.Group();
    grp.add(star, core);
    this.push({
      obj: grp, t: 0, dur: 0.22,
      update: (k) => {
        const s = (0.6 + easeOutCubic(k) * 1.4) * scale;
        star.scale.setScalar(s * 1.6);
        core.scale.setScalar(s * (1.2 - k));
        star.material.opacity = 1 - k * k;
        core.material.opacity = 1 - k;
      },
    });
    this.sparks(p, dir ?? UP, color, Math.round(10 * scale) + 4);
    if (scale > 1.2) this.light(p, color, 20 * scale, 0.18);
  }

  /** Crescent slash smear. yaw = facing, tilt rotates the arc plane (0 = horizontal). */
  slash(center: THREE.Vector3, yaw: number, tilt: number, radius: number, color: THREE.ColorRepresentation, dur = 0.2, flip = false, thick = 1) {
    const m = new THREE.Mesh(this.geo.arc, addMat(tex.slash(), color, 1));
    m.position.copy(center);
    m.rotation.order = 'YZX';
    m.rotation.set(0, yaw, tilt);
    m.scale.set(flip ? -radius : radius, radius * thick, radius);
    m.renderOrder = 7;
    const inner = new THREE.Mesh(this.geo.arc, addMat(tex.slash(), 0xffffff, 1));
    inner.scale.set(0.97, 0.5, 0.97);
    m.add(inner);
    this.push({
      obj: m, t: 0, dur,
      update: (k) => {
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.opacity = 1 - k * k;
        (inner.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
        const s = radius * (0.85 + k * 0.3);
        m.scale.set(flip ? -s : s, s * thick, s);
      },
    });
  }

  /** Expanding ground ring (shockwave). */
  ring(p: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, dur = 0.45, y = 0.08, thick = false) {
    const m = new THREE.Mesh(this.geo.plane, addMat(tex.ring(), color, 1));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, p.y + y, p.z);
    m.renderOrder = 4;
    this.push({
      obj: m, t: 0, dur,
      update: (k) => {
        const s = radius * 2 * easeOutCubic(k) + 0.2;
        m.scale.set(s, s, 1);
        (m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * (thick ? 1 : 0.85);
      },
    });
  }

  /** Vertical shockwave ring (e.g. jump/air dash). */
  vring(p: THREE.Vector3, yaw: number, color: THREE.ColorRepresentation, radius: number, dur = 0.3) {
    const m = new THREE.Mesh(this.geo.plane, addMat(tex.ring(), color, 1));
    m.position.copy(p);
    m.rotation.y = yaw;
    this.push({
      obj: m, t: 0, dur,
      update: (k) => {
        const s = radius * 2 * easeOutCubic(k) + 0.1;
        m.scale.set(s, s, 1);
        (m.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      },
    });
  }

  /** Jutsu circle under the caster. */
  sigil(p: THREE.Vector3, glyph: string, cssColor: string, radius = 1.6, dur = 0.9) {
    const m = new THREE.Mesh(this.geo.plane, addMat(tex.sigil(glyph, cssColor), 0xffffff, 1));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, p.y + 0.06, p.z);
    m.renderOrder = 3;
    this.push({
      obj: m, t: 0, dur,
      update: (k) => {
        const appear = clamp(k / 0.15, 0, 1);
        const s = radius * 2 * (0.6 + 0.4 * easeOutCubic(appear));
        m.scale.set(s, s, 1);
        m.rotation.z = k * 2.4;
        (m.material as THREE.MeshBasicMaterial).opacity = k < 0.75 ? appear : 1 - (k - 0.75) / 0.25;
      },
    });
  }

  /** Column of swirling energy (fire pillar, water spout, tornado). */
  pillar(p: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, height: number, dur = 0.9, cone = false, spin = 6) {
    const grp = new THREE.Group();
    grp.position.copy(p);
    const t = tex.swirl().clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 1);
    const outer = new THREE.Mesh(cone ? this.geo.cone : this.geo.cyl, addMat(t, color, 1));
    const inner = new THREE.Mesh(cone ? this.geo.cone : this.geo.cyl, addMat(t, 0xffffff, 0.8));
    if (cone) {
      outer.rotation.x = Math.PI;
      inner.rotation.x = Math.PI;
    }
    inner.scale.set(0.55, 1, 0.55);
    grp.add(outer, inner);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    grp.add(core);
    this.push({
      obj: grp, t: 0, dur,
      update: (k, dt) => {
        const grow = easeOutCubic(clamp(k / 0.2, 0, 1));
        const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
        grp.scale.set(radius * (0.4 + 0.6 * grow), height * grow, radius * (0.4 + 0.6 * grow));
        outer.position.y = inner.position.y = 0.5;
        outer.rotation.y += dt * spin;
        inner.rotation.y -= dt * spin * 1.4;
        t.offset.y -= dt * 2.2;
        (outer.material as THREE.MeshBasicMaterial).opacity = fade;
        (inner.material as THREE.MeshBasicMaterial).opacity = fade * 0.8;
        core.position.y = 0.15;
        core.scale.set(2.5 / Math.max(0.2, radius), 0.4, 1);
        core.material.opacity = fade * 0.8;
      },
      done: () => t.dispose(),
    });
    return grp;
  }

  /** Glowing beam from a to b. */
  beam(a: THREE.Vector3, b: THREE.Vector3, color: THREE.ColorRepresentation, width = 0.6, dur = 0.5) {
    const len = a.distanceTo(b);
    const grp = new THREE.Group();
    grp.position.copy(a).lerp(b, 0.5);
    grp.lookAt(b);
    const t = tex.swirl().clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 3);
    const outer = new THREE.Mesh(this.geo.cyl, addMat(t, color, 1));
    outer.rotation.x = Math.PI / 2;
    const inner = new THREE.Mesh(this.geo.cyl, addMat(null, 0xffffff, 0.9));
    inner.rotation.x = Math.PI / 2;
    grp.add(outer, inner);
    this.push({
      obj: grp, t: 0, dur,
      update: (k, dt) => {
        const w = width * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
        outer.scale.set(w, len, w);
        inner.scale.set(w * 0.35, len, w * 0.35);
        t.offset.y -= dt * 6;
        (outer.material as THREE.MeshBasicMaterial).opacity = 1 - k * 0.5;
      },
      done: () => t.dispose(),
    });
  }

  /** Jagged lightning bolt. */
  lightning(a: THREE.Vector3, b: THREE.Vector3, color: THREE.ColorRepresentation = 0xbfa8ff, dur = 0.22, width = 0.12) {
    const segs = Math.max(6, Math.round(a.distanceTo(b) * 1.6));
    const mkPts = () => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const v = new THREE.Vector3().lerpVectors(a, b, t);
        if (i > 0 && i < segs) v.add(new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(0.9));
        pts.push(v);
      }
      return pts;
    };
    const build = () => {
      const pts = mkPts();
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0);
      return new THREE.TubeGeometry(curve, segs * 2, width, 4, false);
    };
    const grp = new THREE.Group();
    const m1 = new THREE.Mesh(build(), addMat(null, color, 1));
    const m2 = new THREE.Mesh(build(), addMat(null, 0xffffff, 1));
    m2.scale.setScalar(1);
    grp.add(m1, m2);
    let flick = 0;
    this.push({
      obj: grp, t: 0, dur,
      update: (k, dt) => {
        flick += dt;
        if (flick > 0.05) {
          flick = 0;
          m2.geometry.dispose();
          m2.geometry = build();
        }
        (m1.material as THREE.MeshBasicMaterial).opacity = 1 - k;
        (m2.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      },
      done: () => { m1.geometry.dispose(); m2.geometry.dispose(); },
    });
    this.light(b, color, 25, dur);
  }

  /** Stone spikes erupting from the ground. */
  spikes(p: THREE.Vector3, color: THREE.ColorRepresentation, scale = 1, dur = 1.1) {
    const grp = new THREE.Group();
    grp.position.copy(p);
    const mat = new THREE.MeshToonMaterial({ color });
    const n = 4;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(this.geo.spike, mat);
      const a = (i / n) * TAU + Math.random();
      s.position.set(Math.cos(a) * 0.35 * scale, 0, Math.sin(a) * 0.35 * scale);
      s.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      s.userData.h = (0.7 + Math.random() * 0.6) * scale;
      grp.add(s);
    }
    this.push({
      obj: grp, t: 0, dur,
      update: (k) => {
        const up = k < 0.12 ? easeOutCubic(k / 0.12) : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
        for (const c of grp.children) {
          const h = c.userData.h as number;
          c.scale.set(h * 0.9, h * up, h * 0.9);
          c.position.y = (1.6 * h * up) / 2 - 0.2;
        }
      },
      done: () => mat.dispose(),
    });
    this.puff(p, { count: 6, color: 0xc8a878, speed: 3, life: 0.8, size: 1.4, sizeEnd: 2, up: 1, alpha: 0.7, radius: 0.5 });
  }

  /** Smoke puff used by substitution and teleports. */
  smokePuff(p: THREE.Vector3, scale = 1) {
    this.puff(p, { count: Math.round(10 * scale), color: 0xd8d4e8, color2: 0x7a7690, speed: 3.5 * scale, life: 0.7, size: 1.0 * scale, sizeEnd: 1.5, drag: 3, up: 0.6, alpha: 0.6, radius: 0.35 });
  }

  /** Static afterimage that fades out. */
  afterimage(m: THREE.Mesh, dur = 0.35) {
    m.renderOrder = 3;
    const mat = m.material as THREE.MeshBasicMaterial;
    const o0 = mat.opacity;
    this.push({
      obj: m, t: 0, dur,
      update: (k) => { mat.opacity = o0 * (1 - k); },
      done: () => { m.geometry.dispose(); mat.dispose(); },
    });
  }

  /** Generic timed object hook (used by jutsu for custom meshes). */
  custom(obj: THREE.Object3D, dur: number, update: (k: number, dt: number) => void, done?: () => void) {
    this.push({ obj, t: 0, dur, update, done });
  }

  update(dt: number) {
    this.add.update(dt);
    this.smoke.update(dt);
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.update(k, dt);
      if (f.t >= f.dur) {
        f.obj.removeFromParent();
        f.obj.traverse((o) => {
          const mm = (o as THREE.Mesh).material as THREE.Material | undefined;
          if (mm && (mm as THREE.MeshBasicMaterial).isMaterial) mm.dispose();
        });
        f.done?.();
        this.fx.splice(i, 1);
      }
    }
    for (const L of this.lights) {
      if (L.t > 0) {
        L.t -= dt;
        L.l.intensity = L.i0 * Math.max(0, L.t / L.dur);
      } else if (L.l.intensity !== 0) L.l.intensity = 0;
    }
    void tmpV;
  }

  clear() {
    for (const f of this.fx) {
      f.obj.removeFromParent();
      f.done?.();
    }
    this.fx.length = 0;
  }
}
