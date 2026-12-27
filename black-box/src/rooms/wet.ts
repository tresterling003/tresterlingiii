import * as THREE from 'three';

const N = 10;
/** Ground after hours of rain. Lamps and signs are mirrored in it, long and smeared where it is rough and sharp in the puddles, and drops keep breaking the picture.
 *  Worked out per pixel from where the lights are, so it is right for each eye and costs no second drawing of the scene. */
export class Wet {
  readonly pos = Array.from({ length: N }, () => new THREE.Vector3()); readonly col = Array.from({ length: N }, () => new THREE.Vector3()); private t = { value: 0 }; private n = 0;
  /** A light to mirror. Returns its number, for moving or switching it later. */
  add(pos: number[], color: string, power = 1) { const i = this.n++; if (i >= N) throw new Error('Too many lights in the wet'); this.pos[i].fromArray(pos); this.set(i, color, power); return i; }
  set(i: number, color: string, power: number) { const c = new THREE.Color(color); this.col[i].set(c.r, c.g, c.b).multiplyScalar(power); }
  update(dt: number) { this.t.value = (this.t.value + dt) % 600; }
  soak(m: THREE.MeshStandardMaterial) {
    const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (s, r) => {
      before(s, r); Object.assign(s.uniforms, { uWp: { value: this.pos }, uWc: { value: this.col }, uWt: this.t });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWet;').replace('#include <project_vertex>', '#include <project_vertex>\nvWet = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWet; uniform vec3 uWp[${N}], uWc[${N}]; uniform float uWt;
        float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
        vec2 drops(vec2 p) { vec2 o = vec2(0.0); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 5.0 : 7.3) + float(k) * 3.7, i = floor(q); float h = wh(i), t = fract(uWt * (0.9 + h * 0.5) + h * 9.0); vec2 d = fract(q) - 0.5 - (vec2(wh(i + 2.0), wh(i + 5.0)) - 0.5) * 0.4; float r = length(d), w = sin((r - t * 0.45) * 60.0) * smoothstep(0.07, 0.0, abs(r - t * 0.45)) * (1.0 - t); o += d / max(r, 0.01) * w; } return o; }
        float pool; vec3 wetN;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          pool = smoothstep(0.52, 0.66, wn(vWet.xz * 0.55 + 7.0) * 0.7 + wn(vWet.xz * 1.9) * 0.3); diffuseColor.rgb *= mix(0.6, 0.3, pool);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * 0.55, 0.06, pool);')
        .replace('#include <opaque_fragment>', `
          { vec3 v = cameraPosition - vWet; float far = length(v); v /= far; vec3 n = inverseTransformDirection(normal, viewMatrix), up = vec3(0.0, 1.0, 0.0); float near = smoothstep(9.0, 2.0, far); vec2 rip = drops(vWet.xz);
            wetN = normalize(mix(mix(up, n, 0.35), up, pool) + vec3(rip.x, 0.0, rip.y) * 0.09 * near * (0.35 + pool * 0.65));
            float s = mix(90.0, 1500.0, pool); vec3 sum = vec3(0.0);
            for (int i = 0; i < ${N}; i++) { vec3 l = uWp[i] - vWet; float d = length(l); l /= d; vec3 h = normalize(l + v); float hv = max(dot(h, v), 0.0); sum += uWc[i] * pow(max(dot(wetN, h), 0.0), s) * (s + 8.0) * 0.012 * (0.03 + 0.97 * pow(1.0 - hv, 5.0)) / (1.0 + 0.02 * d * d) * step(0.0, l.y); }
            outgoingLight += min(sum, vec3(5.0)); }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => key() + '-wet'; m.needsUpdate = true; return m;
  }
}

/** Falling rain around the player, but never indoors: everything with z below roofZ stays dry. */
export class Rain {
  readonly mesh: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>; private u;
  constructor(roofZ: number, count = 1500) {
    const p = new Float32Array(count * 6), e = new Float32Array(count * 2); for (let i = 0; i < count; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.set(a, i * 6); p.set(a, i * 6 + 3); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1));
    this.u = { uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uRoof: { value: roofZ }, uA: { value: 0.2 } };
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float end; uniform float uT, uRoof; uniform vec3 uEye; varying float a; void main() { vec3 S = vec3(16.0, 9.0, 16.0), p = position * S; p.y -= uT * (8.5 + position.x * 2.0); p.x += uT * 0.5; p = mod(p - uEye + S * 0.5, S) - S * 0.5 + uEye; p.y += end * 0.28; p.x -= end * 0.016; a = p.z > uRoof && p.y > -0.1 ? smoothstep(8.0, 3.0, length(p.xz - uEye.xz)) * (0.5 + 0.5 * position.z) : 0.0; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'uniform float uA; varying float a; void main() { if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.62, 0.72, 0.85) * a * uA, 1.0); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  update(dt: number, eye: THREE.Vector3) { this.u.uT.value += dt; this.u.uEye.value.copy(eye); }
}
