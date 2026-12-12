import * as THREE from 'three';
import type { SkyDef, Weather } from './zone';
import { tex } from '../three/toon';

export class Sky {
  readonly group = new THREE.Group();
  private dome: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private clouds: THREE.Group;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uBottom: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSun: { value: new THREE.Color() },
        uStars: { value: 0 },
        uMoon: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `
        uniform vec3 uTop, uHorizon, uBottom, uSun, uSunDir; uniform float uStars, uMoon, uTime;
        varying vec3 vDir;
        float hash(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 c = h > 0.0 ? mix(uHorizon, uTop, pow(clamp(h,0.0,1.0), 0.55)) : mix(uHorizon, uBottom, clamp(-h*4.0,0.0,1.0));
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          if (uMoon > 0.5) {
            c += vec3(0.85,0.9,1.0) * smoothstep(0.9993, 0.9996, sd);
            c += vec3(0.25,0.3,0.45) * pow(sd, 60.0);
          } else {
            c += uSun * (smoothstep(0.9985, 0.999, sd) * 1.5 + pow(sd, 200.0) * 0.6 + pow(sd, 8.0) * 0.12);
          }
          if (uStars > 0.0 && h > 0.0) {
            vec3 q = floor(d * 260.0);
            float s = step(0.996, hash(q)) * (0.6 + 0.4*sin(uTime*2.0 + hash(q+1.0)*40.0));
            c += vec3(s) * uStars * smoothstep(0.0, 0.3, h);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.group.add(this.dome);
    this.clouds = new THREE.Group();
    this.group.add(this.clouds);
  }

  apply(s: SkyDef) {
    const u = this.mat.uniforms;
    u.uTop.value.set(s.top);
    u.uHorizon.value.set(s.horizon);
    u.uBottom.value.set(s.bottom);
    u.uSun.value.set(s.sun);
    u.uSunDir.value.copy(s.sunDir);
    u.uStars.value = s.stars ? 1 : 0;
    u.uMoon.value = s.moon ? 1 : 0;
    // clouds: soft billboards scattered around the horizon
    for (const c of [...this.clouds.children]) {
      c.removeFromParent();
      ((c as THREE.Sprite).material as THREE.SpriteMaterial).dispose();
    }
    const n = s.clouds ?? 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      const r = 500 + Math.random() * 250;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.smoke(), color: s.stars ? 0x3a3a5a : 0xffffff, transparent: true, opacity: s.stars ? 0.5 : 0.85, depthWrite: false, fog: false }));
      sp.position.set(Math.cos(a) * r, 90 + Math.random() * 120, Math.sin(a) * r);
      const sc = 160 + Math.random() * 180;
      sp.scale.set(sc, sc * 0.45, 1);
      this.clouds.add(sp);
    }
  }

  update(dt: number, camPos: THREE.Vector3) {
    this.group.position.copy(camPos);
    this.mat.uniforms.uTime.value += dt;
    this.clouds.rotation.y += dt * 0.004;
  }
}

// ---------------------------------------------------------------------------
// Toon water
// ---------------------------------------------------------------------------
export function waterMaterial(deep: number, shallow: number, foam = 0xffffff): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uTime: { value: 0 }, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uFoam: { value: new THREE.Color(foam) } },
    ]),
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec2 vXZ; varying float vEdge;
      uniform float uTime;
      void main(){
        vec3 p = position;
        vXZ = (modelMatrix * vec4(p,1.0)).xz;
        vEdge = uv.y;
        p.z += sin(vXZ.x*0.3 + uTime*1.3)*0.05 + cos(vXZ.y*0.25 + uTime)*0.05;
        vec4 mvPosition = modelViewMatrix * vec4(p,1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float uTime; uniform vec3 uDeep, uShallow, uFoam;
      varying vec2 vXZ; varying float vEdge;
      float n(vec2 p){ return sin(p.x)*sin(p.y); }
      void main(){
        vec2 p = vXZ * 0.18;
        float w = n(p*1.3 + vec2(uTime*0.4, uTime*0.3)) + n(p*2.7 - vec2(uTime*0.5, -uTime*0.2))*0.5;
        float band = smoothstep(0.55, 0.6, w);
        vec3 c = mix(uDeep, uShallow, 0.35 + 0.25*sin(p.x*0.7+p.y*0.4));
        c = mix(c, uFoam, band*0.55);
        float edge = smoothstep(0.85, 1.0, vEdge);
        c = mix(c, uFoam, edge*0.7);
        gl_FragColor = vec4(c, 0.86);
        #include <fog_fragment>
      }`,
  });
}

/** Disc of water; uv.y runs 0 at centre to 1 at the shore (for foam). */
export function waterDisc(r: number, rz: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.CircleGeometry(1, 48, 0, Math.PI * 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const d = Math.hypot(pos.getX(i), pos.getY(i));
    uv.setXY(i, 0, d);
  }
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(r, rz, 1);
  return m;
}

export function waterStrip(len: number, width: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.PlaneGeometry(len, width, 16, 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, Math.abs(uv.getY(i) - 0.5) * 2);
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Falling-water sheet with scrolling streaks. */
export function waterfall(width: number, height: number, color = 0xbfe8ff): { mesh: THREE.Mesh; update: (dt: number) => void } {
  const t = tex.swirl().clone();
  t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(width / 6, height / 10);
  t.rotation = Math.PI / 2;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height, 4, 8),
    new THREE.MeshBasicMaterial({ color, map: t, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
  );
  const back = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: 0x4a9ad8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  back.position.z = -0.3;
  m.add(back);
  return { mesh: m, update: (dt) => { t.offset.x -= dt * 1.6; } };
}

// ---------------------------------------------------------------------------
// Weather particles that follow the camera
// ---------------------------------------------------------------------------
export class WeatherFx {
  readonly obj: THREE.Object3D;
  private kind: Weather;
  private pos: Float32Array;
  private vel: Float32Array;
  private n: number;
  private area = 50;

  constructor(kind: Weather, quality: 'low' | 'medium' | 'high') {
    this.kind = kind;
    const base = { none: 0, petals: 260, sand: 500, rain: 1600, mist: 70, embers: 220 }[kind];
    this.n = Math.round(base * (quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1));
    const n = this.n;
    const g = new THREE.BufferGeometry();
    if (kind === 'rain') {
      this.pos = new Float32Array(n * 6);
      this.vel = new Float32Array(n);
      for (let i = 0; i < n; i++) this.reset(i, true);
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      this.obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.45, depthWrite: false }));
    } else {
      this.pos = new Float32Array(n * 3);
      this.vel = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) this.reset(i, true);
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      const conf = {
        petals: { color: 0xffa8c8, size: 0.32, map: tex.spark(), opacity: 0.95, blend: THREE.NormalBlending },
        sand: { color: 0xe8c890, size: 0.22, map: tex.spark(), opacity: 0.6, blend: THREE.NormalBlending },
        mist: { color: 0xdff2ff, size: 18, map: tex.smoke(), opacity: 0.22, blend: THREE.NormalBlending },
        embers: { color: 0xff8a3a, size: 0.25, map: tex.spark(), opacity: 1, blend: THREE.AdditiveBlending },
        none: { color: 0xffffff, size: 0.1, map: tex.spark(), opacity: 0, blend: THREE.NormalBlending },
        rain: { color: 0xffffff, size: 0.1, map: tex.spark(), opacity: 0, blend: THREE.NormalBlending },
      }[kind];
      this.obj = new THREE.Points(g, new THREE.PointsMaterial({ color: conf.color, size: conf.size, map: conf.map, transparent: true, opacity: conf.opacity, depthWrite: false, blending: conf.blend, sizeAttenuation: true }));
    }
    this.obj.frustumCulled = false;
  }

  private reset(i: number, init: boolean) {
    const A = this.area;
    const x = (Math.random() - 0.5) * A * 2, z = (Math.random() - 0.5) * A * 2;
    const y = init ? Math.random() * 30 - 5 : 25 + Math.random() * 5;
    if (this.kind === 'rain') {
      const k = i * 6;
      this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
      this.pos[k + 3] = x + 0.12; this.pos[k + 4] = y + 1.1; this.pos[k + 5] = z;
      this.vel[i] = 32 + Math.random() * 10;
      return;
    }
    const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = this.kind === 'mist' ? Math.random() * 4 : y; this.pos[k + 2] = z;
    if (this.kind === 'petals') { this.vel[k] = 1.2 + Math.random(); this.vel[k + 1] = -0.8 - Math.random() * 0.6; this.vel[k + 2] = 0.6; }
    else if (this.kind === 'sand') { this.vel[k] = 9 + Math.random() * 5; this.vel[k + 1] = -0.4 + Math.random() * 0.8; this.vel[k + 2] = 2 + Math.random() * 2; }
    else if (this.kind === 'embers') { this.vel[k] = Math.random() - 0.5; this.vel[k + 1] = 1 + Math.random() * 2; this.vel[k + 2] = Math.random() - 0.5; if (!init) this.pos[k + 1] = -2; }
    else { this.vel[k] = 0.6; this.vel[k + 1] = 0; this.vel[k + 2] = 0.3; }
  }

  update(dt: number, cam: THREE.Vector3, t: number) {
    if (this.kind === 'none') return;
    this.obj.position.set(Math.floor(cam.x), 0, Math.floor(cam.z));
    const A = this.area;
    const yBase = cam.y - 10;
    if (this.kind === 'rain') {
      for (let i = 0; i < this.n; i++) {
        const k = i * 6;
        const dy = this.vel[i] * dt;
        this.pos[k + 1] -= dy;
        this.pos[k + 4] -= dy;
        this.pos[k] -= dy * 0.1;
        this.pos[k + 3] -= dy * 0.1;
        if (this.pos[k + 1] < yBase) {
          const x = (Math.random() - 0.5) * A * 2, z = (Math.random() - 0.5) * A * 2, y = cam.y + 15 + Math.random() * 10;
          this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
          this.pos[k + 3] = x + 0.12; this.pos[k + 4] = y + 1.1; this.pos[k + 5] = z;
        }
      }
    } else {
      for (let i = 0; i < this.n; i++) {
        const k = i * 3;
        const sway = this.kind === 'petals' ? Math.sin(t * 2 + i) * 0.8 : 0;
        this.pos[k] += (this.vel[k] + sway) * dt;
        this.pos[k + 1] += this.vel[k + 1] * dt;
        this.pos[k + 2] += this.vel[k + 2] * dt;
        const out = this.pos[k] > A || this.pos[k] < -A || this.pos[k + 2] > A || this.pos[k + 2] < -A || this.pos[k + 1] < yBase || this.pos[k + 1] > cam.y + 30;
        if (out) {
          this.reset(i, false);
          if (this.kind === 'sand' || this.kind === 'petals') this.pos[k] = -A + 0.1;
          this.pos[k + 1] += this.kind === 'mist' ? cam.y - 2 : this.kind === 'embers' ? cam.y - 6 : cam.y - 5;
        }
      }
    }
    (this.obj as THREE.Points).geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    (this.obj as THREE.Points).geometry.dispose();
    ((this.obj as THREE.Points).material as THREE.Material).dispose();
    this.obj.removeFromParent();
  }
}
