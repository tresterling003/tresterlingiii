import * as THREE from 'three';
import { LOOK } from './look';

const VERT = 'varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `precision highp float; varying vec2 uv0;\n${frag}`, uniforms, depthTest: false, depthWrite: false, toneMapped: true });
const GLOWS = 5;

/** The camera on a computer: contact shadows, glow round bright things, a lens that blurs near and far, and a gentle grade. Never used in a headset. */
export class Lens {
  private main: THREE.WebGLRenderTarget;
  private ao: THREE.WebGLRenderTarget;
  private aoSoft: THREE.WebGLRenderTarget;
  private glow: THREE.WebGLRenderTarget[] = [];
  private quad = new THREE.Mesh(new THREE.BufferGeometry());
  private stageScene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private size = new THREE.Vector2();
  private px = { value: new THREE.Vector2() };
  private aoMat; private softMat; private downMat; private upMat; private endMat;
  /** Contact shadows are the dearest part, so they are the first to go on a slow machine. */
  contact = true;

  constructor(private renderer: THREE.WebGLRenderer) {
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.aoSoft = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    for (let i = 0; i < GLOWS; i++) this.glow.push(new THREE.WebGLRenderTarget(4, 4, half));
    // One triangle that covers the screen.
    this.quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad.frustumCulled = false;
    this.stageScene.add(this.quad);
    const depth = { value: this.main.depthTexture }, lens = /* glsl */ `uniform highp sampler2D depth; uniform vec2 px, clip; uniform vec2 tanh2;
      float away(vec2 u){ float z = texture2D(depth, u).r * 2.0 - 1.0; return 2.0 * clip.x * clip.y / (clip.y + clip.x - z * (clip.y - clip.x)); }
      vec3 at(vec2 u){ float d = away(u); return vec3((u * 2.0 - 1.0) * tanh2 * d, -d); }`;
    const view = { depth, px: this.px, clip: { value: new THREE.Vector2() }, tanh2: { value: new THREE.Vector2() } };
    this.aoMat = pass(`${lens} uniform float reach;
      float rnd(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){
        vec3 p = at(uv0); if (-p.z > clip.y * 0.9) { gl_FragColor = vec4(1.0); return; }
        vec3 a = at(uv0 + vec2(px.x, 0.0)) - p, b = p - at(uv0 - vec2(px.x, 0.0)), c = at(uv0 + vec2(0.0, px.y)) - p, e = p - at(uv0 - vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(e.z) ? c : e));
        float r = reach / (-p.z * tanh2.y * 2.0), turn = rnd(gl_FragCoord.xy) * 6.2832, sum = 0.0; r = clamp(r, 0.004, 0.16);
        for (int i = 0; i < 14; i++) {
          float t = (float(i) + 0.5) / 14.0, g = turn + float(i) * 2.39996; vec2 o = vec2(cos(g), sin(g)) * t * r; o.x *= tanh2.y / tanh2.x;
          vec3 q = at(uv0 + o) - p; float l = length(q);
          sum += max(0.0, dot(n, q) / (l + 1e-5) - 0.12) * smoothstep(reach * 1.6, reach * 0.4, l);
        }
        gl_FragColor = vec4(vec3(clamp(1.0 - sum / 14.0 * 1.7, 0.0, 1.0)), 1.0);
      }`, { ...view, reach: { value: 1 } });
    this.softMat = pass(`${lens} uniform sampler2D src;
      void main(){ float d = away(uv0), s = 0.0, w = 0.0;
        for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 u = uv0 + (vec2(x, y) + 0.5) * px * 2.0; float k = 1.0 / (0.02 + abs(away(u) - d) / d); s += texture2D(src, u).r * k; w += k; }
        gl_FragColor = vec4(vec3(s / w), 1.0); }`, { ...view, src: { value: this.ao.texture } });
    this.downMat = pass(`uniform sampler2D src; uniform vec2 px; uniform float cut;
      void main(){ vec3 c = vec3(0.0); 
        c += texture2D(src, uv0 + px * vec2(-1.0, -1.0)).rgb + texture2D(src, uv0 + px * vec2(1.0, -1.0)).rgb + texture2D(src, uv0 + px * vec2(-1.0, 1.0)).rgb + texture2D(src, uv0 + px * vec2(1.0, 1.0)).rgb; c = min(c * 0.25, vec3(12.0));
        if (cut > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(cut, cut + 1.4, l); }
        gl_FragColor = vec4(c, 1.0); }`, { src: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } });
    this.upMat = pass(`uniform sampler2D src; uniform vec2 px;
      void main(){ vec3 c = texture2D(src, uv0).rgb * 4.0;
        c += (texture2D(src, uv0 + vec2(px.x, 0.0)).rgb + texture2D(src, uv0 - vec2(px.x, 0.0)).rgb + texture2D(src, uv0 + vec2(0.0, px.y)).rgb + texture2D(src, uv0 - vec2(0.0, px.y)).rgb) * 2.0;
        c += texture2D(src, uv0 + px).rgb + texture2D(src, uv0 - px).rgb + texture2D(src, uv0 + vec2(px.x, -px.y)).rgb + texture2D(src, uv0 + vec2(-px.x, px.y)).rgb;
        gl_FragColor = vec4(c / 16.0, 1.0); }`, { src: { value: null }, px: { value: new THREE.Vector2() } });
    this.upMat.blending = THREE.AdditiveBlending; this.upMat.transparent = true;
    this.endMat = pass(`${lens} uniform sampler2D src, shade, bloom; uniform float focus, blur, dim, contact;
      float coc(float d){ return clamp(abs(d - focus) / d * 1.3 - 0.2, 0.0, 1.0) * blur; }
      vec3 light(vec2 u){ return min(texture2D(src, u).rgb, vec3(16.0)); }
      void main(){
        float d = away(uv0), r = coc(d); vec3 c = light(uv0);
        if (r > 0.6) { vec3 s = c; float w = 1.0; for (int i = 0; i < 28; i++) { float g = float(i) * 2.39996, t = sqrt((float(i) + 0.5) / 28.0) * r; vec2 u = uv0 + vec2(cos(g), sin(g)) * t * px; float o = coc(away(u)), k = smoothstep(0.0, 1.0, o - t + 1.5); s += light(u) * k; w += k; } c = s / w; }
        else {
          // A touch of crispness where the lens is sharp.
          vec3 e = (light(uv0 + vec2(px.x, 0.0)) + light(uv0 - vec2(px.x, 0.0)) + light(uv0 + vec2(0.0, px.y)) + light(uv0 - vec2(0.0, px.y))) * 0.25;
          c = max(vec3(0.0), c + clamp(c - e, -0.06, 0.06) * 0.35);
        }
        if (contact > 0.0) { float a = texture2D(shade, uv0).r; a = mix(1.0, a, contact * exp(-d * dim)); c *= mix(vec3(1.0), pow(vec3(a), vec3(1.0, 1.08, 1.16)), 1.0); }
        c += texture2D(bloom, uv0).rgb * 0.16;
        // Warm lights, cool shadows, slightly richer colour.
        float l = dot(c, vec3(0.25, 0.65, 0.1)); c = max(vec3(0.0), mix(vec3(l), c, 1.04)); c *= mix(vec3(0.955, 0.99, 1.06), vec3(1.03, 1.0, 0.965), smoothstep(0.0, 0.55, l));
        vec2 q = uv0 - 0.5; c *= 1.0 - dot(q, q) * 0.42;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 o = gl_FragColor.rgb; o = mix(o, o * o * (3.0 - 2.0 * o), 0.2);
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        gl_FragColor = vec4(o + grain / 255.0, 1.0);
      }`, { ...view, src: { value: this.main.texture }, shade: { value: this.aoSoft.texture }, bloom: { value: this.glow[0]!.texture }, focus: { value: 1 }, blur: { value: 0 }, dim: { value: 0 }, contact: { value: 1 } });
  }

  private fit(): void {
    const s = this.renderer.getDrawingBufferSize(this.size);
    if (this.main.width === s.x && this.main.height === s.y) return;
    this.main.setSize(s.x, s.y);
    const w = Math.max(2, s.x >> 1), h = Math.max(2, s.y >> 1);
    this.ao.setSize(w, h); this.aoSoft.setSize(w, h);
    this.glow.forEach((g, i) => g.setSize(Math.max(2, s.x >> (i + 1)), Math.max(2, s.y >> (i + 1))));
    this.px.value.set(1 / s.x, 1 / s.y);
  }
  private run(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.quad.material = mat; this.renderer.setRenderTarget(to); this.renderer.render(this.stageScene, this.cam); }

  /** `focus` metres are sharp; `soft` 0..1 blurs the rest; `scale` is the island's size, so contact shadows match it. */
  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: number, soft: number, scale: number): void {
    const r = this.renderer;
    this.fit();
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    const shadows = r.shadowMap.needsUpdate, clear = r.autoClear;
    const e = this.endMat.uniforms;
    e.clip!.value.set(camera.near, camera.far); e.tanh2!.value.set(Math.tan(camera.fov * Math.PI / 360) * camera.aspect, Math.tan(camera.fov * Math.PI / 360));
    if (this.contact) { this.aoMat.uniforms.reach!.value = 1.7 * scale; this.run(this.aoMat, this.ao); this.run(this.softMat, this.aoSoft); }
    let from = this.main;
    this.glow.forEach((g, i) => { const u = this.downMat.uniforms; u.src!.value = from.texture; u.px!.value.set(0.5 / from.width * 2, 0.5 / from.height * 2); u.cut!.value = i ? 0 : 0.9; this.run(this.downMat, g); from = g; });
    r.autoClear = false;
    for (let i = GLOWS - 1; i > 0; i--) { const g = this.glow[i]!, u = this.upMat.uniforms; u.src!.value = g.texture; u.px!.value.set(1 / g.width, 1 / g.height); this.run(this.upMat, this.glow[i - 1]!); }
    r.autoClear = clear;
    e.focus!.value = focus; e.blur!.value = soft * this.main.height / 175; e.contact!.value = this.contact ? 0.95 : 0; e.dim!.value = 0.02;
    this.run(this.endMat, null);
    r.shadowMap.needsUpdate = shadows;
  }
}

/** Watches how long frames really take and eases the picture off until it runs smoothly. */
export class Governor {
  private times: number[] = [];
  /** The first frames are slow everywhere, while pictures and shaders load. */
  private warm = 4;
  step = 0;
  constructor(private steps: (() => void)[]) {}
  frame(ms: number): void {
    // Long gaps are a hidden tab, not a slow machine.
    if (LOOK.fixed || ms > 4000 || this.step >= this.steps.length || document.hidden) { return; }
    if (this.warm > 0) { this.warm--; return; }
    this.times.push(ms);
    const n = this.times.length;
    if (n < 45 && (n < 4 || this.times.reduce((a, b) => a + b, 0) < 2200)) return;
    const mid = this.times.sort((a, b) => a - b)[n >> 1]!;
    this.times.length = 0; this.warm = 2;
    // Take bigger strides the further behind it is.
    if (mid > 27) for (let k = mid > 120 ? 3 : mid > 55 ? 2 : 1; k > 0 && this.step < this.steps.length; k--) this.steps[this.step++]!();
  }
}
