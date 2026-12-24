import * as THREE from 'three';
import { Rng } from '../core/rng';
import { L } from './layout';
import { canvas, texture } from './textures';

/** Night skyline painted once: hundreds of lit windows, haze, aircraft lights. */
function skyline(): HTMLCanvasElement {
  const W = 2048, H = 1024, [c, g] = canvas(W, H), r = new Rng('skyline');
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0b111c'); sky.addColorStop(0.55, '#1a2536'); sky.addColorStop(0.8, '#33394a'); sky.addColorStop(1, '#4a4148');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { // cloud banks lit from below
    const x = r.range(0, W), y = r.range(0, H * 0.5), R = r.range(120, 380), q = g.createRadialGradient(x, y, 0, x, y, R);
    q.addColorStop(0, `rgba(${r.pick(['70,84,110', '96,84,92', '48,60,84'])},0.10)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  const layers = [{ n: 46, h: [0.2, 0.42], w: [40, 90], body: '#1a2230', lit: 0.2, a: 0.5 }, { n: 30, h: [0.28, 0.6], w: [60, 130], body: '#111824', lit: 0.3, a: 0.8 }, { n: 15, h: [0.22, 0.7], w: [100, 210], body: '#090d14', lit: 0.34, a: 1 }];
  layers.forEach((l, li) => {
    for (let i = 0; i < l.n; i++) {
      const w = r.range(l.w[0], l.w[1]), h = r.range(l.h[0], l.h[1]) * H, x = r.range(-60, W), y = H - h;
      g.fillStyle = l.body; g.fillRect(x, y, w, h);
      if (r.next() < 0.4) { g.fillRect(x + w * 0.2, y - 24, w * 0.6, 26); if (r.next() < 0.6) { g.fillRect(x + w / 2 - 2, y - 80, 4, 80); g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(x + w / 2, y - 80, 4, 0, 7); g.fill(); } }
      const px = 7 + li * 3, py = 10 + li * 4, warm = r.next() < 0.7;
      for (let yy = y + 10; yy < H; yy += py) {
        const floorLit = r.next() < 0.08;
        for (let xx = x + 6; xx < x + w - px; xx += px) if (r.next() < (floorLit ? 0.85 : l.lit * 0.55)) {
          g.fillStyle = warm ? r.pick(['#ffca7a', '#ffb45a', '#ffe0a8', '#e8a050']) : r.pick(['#cfe2ff', '#a8c8f0', '#fff2d8']);
          g.globalAlpha = l.a * r.range(0.35, 1); g.fillRect(xx, yy, px * 0.55, py * 0.55);
        }
        g.globalAlpha = 1;
      }
    }
    g.fillStyle = 'rgba(70,72,92,0.13)'; g.fillRect(0, 0, W, H);
  });
  const glow = g.createLinearGradient(0, H * 0.75, 0, H); glow.addColorStop(0, 'rgba(255,150,70,0)'); glow.addColorStop(1, 'rgba(255,150,70,0.28)');
  g.fillStyle = glow; g.fillRect(0, H * 0.75, W, H * 0.25);
  return c;
}

/**
 * Rain on glass. The pane looks straight through to a skyline far outside, computed per eye, so the
 * city has true depth in a headset while drops bend it like tiny lenses.
 */
export class RainWindow {
  readonly mesh: THREE.Mesh;
  private u;
  private next = 9; private strike = -1; private t = 0;
  /** 0..1 brightness of the current lightning flash. */
  flash = 0;
  onThunder: (delay: number, power: number) => void = () => {};
  reduceFlash = false;
  constructor() {
    const w = L.window, tex = texture(skyline(), true, 4);
    this.u = { uSky: { value: tex }, uTime: { value: 0 }, uFlash: { value: 0 }, uWarm: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform sampler2D uSky; uniform float uTime, uFlash, uWarm; varying vec3 vW;
        float h1(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        vec3 h3(float p){ vec3 q = fract(vec3(p) * vec3(.1031,.11369,.13787)); q += dot(q, q.yzx + 19.19); return fract(vec3((q.x+q.y)*q.z,(q.x+q.z)*q.y,(q.y+q.z)*q.x)); }
        // Running drops with trails: xy = lens offset, z = wetness
        vec3 runners(vec2 uv, float t){
          vec2 g = vec2(9.0, 1.6), st = uv * g; float col = floor(st.x), sh = h1(vec2(col, 3.7));
          st.y += t * (0.12 + sh * 0.2) + sh * 9.0; vec2 id = floor(st), f = fract(st); vec3 n = h3(id.x * 35.2 + id.y * 2376.1);
          if (n.z < 0.45) return vec3(0.0);
          float x = n.x - 0.5, w = uv.y * 22.0, wig = sin(w + sin(w)) * (0.5 - abs(x)) * (n.z - 0.5); x = (x + wig) * 0.7;
          float ti = fract(t * 0.35 + n.z), y = (smoothstep(0.0, 0.85, ti) * smoothstep(1.0, 0.85, ti) - 0.5) * 0.9 + 0.5;
          vec2 p = vec2(f.x - 0.5 - x, (f.y - y) * g.x / g.y);
          float drop = smoothstep(0.34, 0.0, length(p)), r = sqrt(smoothstep(1.0, y, f.y)), cd = abs(f.x - 0.5 - x);
          float trail = smoothstep(0.2 * r, 0.12 * r * r, cd) * smoothstep(-0.02, 0.02, f.y - y) * r;
          float yy = fract(uv.y * 12.0) + (f.y - 0.5), bead = smoothstep(0.26, 0.0, length(vec2(f.x - 0.5 - x, yy - 0.5))) * trail;
          return vec3(p * drop + vec2(f.x - 0.5 - x, yy - 0.5) * bead * 0.6, trail);
        }
        vec3 beads(vec2 uv, float t, float s){
          vec2 st = uv * s, id = floor(st), f = fract(st) - 0.5; vec3 n = h3(id.x * 107.45 + id.y * 3543.654);
          vec2 p = f - (n.xy - 0.5) * 0.7; float life = fract(t * 0.05 + n.z), r = 0.12 + 0.22 * fract(n.z * 7.0);
          float d = smoothstep(r, r * 0.25, length(p)) * smoothstep(0.0, 0.02, life) * smoothstep(1.0, 0.7, life) * step(0.35, fract(n.z * 13.0));
          return vec3(p * d, d);
        }
        void main(){
          vec2 uv = vW.xy; float t = uTime;
          vec3 a = runners(uv, t), b = runners(uv * 1.7 + 3.1, t * 1.2), c = beads(uv, t, 34.0), d = beads(uv + 7.3, t, 70.0);
          vec2 bend = a.xy * 1.1 + b.xy * 0.8 + c.xy * 0.9 + d.xy * 0.6;
          float wet = clamp(a.z + b.z, 0.0, 1.0), drop = clamp(length(bend) * 5.0, 0.0, 1.0);
          vec3 ray = normalize(vW - cameraPosition);
          vec3 hit = vW + ray * (26.0 / max(0.12, -ray.z));          // skyline sits 26 m out
          vec2 s = vec2(hit.x / 74.0 + 0.5, (hit.y + 9.0) / 37.0) - bend * 0.55;
          float fog = mix(3.6, 1.2, wet) * (1.0 - drop * 0.8);        // condensation blurs, water clears
          s.x = abs(fract(s.x * 0.5) * 2.0 - 1.0);
          vec3 col = textureLod(uSky, clamp(s, 0.002, 0.998), fog).rgb;
          col += textureLod(uSky, clamp(s, 0.002, 0.998), fog + 2.5).rgb * 0.5;
          float up = smoothstep(0.15, 0.95, s.y);
          col += vec3(0.62, 0.72, 1.0) * uFlash * (0.25 + 1.5 * up) * (0.8 + 0.4 * sin(s.x * 17.0) * up);
          col += vec3(1.0, 0.62, 0.34) * uWarm * (0.012 + 0.05 * drop * drop);  // lamplight caught in the drops
          col = mix(col, col * 1.25 + 0.012, wet * 0.4);
          gl_FragColor = vec4(col * 1.15, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w.x1 - w.x0, w.y1 - w.y0), mat);
    this.mesh.position.set((w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, L.main.z0 - 0.17);
  }
  get warm() { return this.u.uWarm; }
  update(dt: number) {
    this.t += dt; this.u.uTime.value = this.t;
    if (this.t > this.next) { this.strike = 0; this.next = this.t + 14 + Math.random() * 24; this.onThunder(0.7 + Math.random() * 2.2, 0.5 + Math.random() * 0.5); }
    let f = 0;
    if (this.strike >= 0) {
      this.strike += dt; const s = this.strike;
      if (this.reduceFlash) f = 0.22 * Math.sin(Math.min(1, s / 1.6) * Math.PI);
      else f = Math.exp(-s * 16) + 0.8 * Math.exp(-Math.abs(s - 0.16) * 22) + 0.5 * Math.exp(-Math.abs(s - 0.33) * 11);
      if (s > 1.6) { this.strike = -1; f = 0; }
    }
    this.flash = f; this.u.uFlash.value = f;
  }
}
