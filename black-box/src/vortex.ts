import * as THREE from 'three';

/** The inside of the machine, seen while being pulled through it. It hangs infinitely far away, so in a headset nothing seems to push the player around. */
export class Vortex {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; /** 0 not there, 1 everywhere. */ level = 0; goal = 0; private t = 0; private u;
  constructor() {
    this.u = { uT: { value: 0 }, uA: { value: 0 }, uTint: { value: new THREE.Color('#ff4ac8') }, uAxis: { value: new THREE.Vector3(0, 0, -1) }, uCalm: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform float uT, uA, uCalm; uniform vec3 uTint, uAxis;
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        void main() {
          vec3 n = normalize(d), up = vec3(0.0, 1.0, 0.0), r = normalize(cross(uAxis, up)); up = cross(r, uAxis);
          float c = dot(n, uAxis), s = length(vec2(dot(n, r), dot(n, up))), z = c / max(s, 0.001), a = atan(dot(n, up), dot(n, r)) / 6.28318;
          float speed = mix(5.0, 1.4, uCalm), depth = z + uT * speed; a += 0.05 * sin(depth * 0.35) + uT * 0.02 * (1.0 - uCalm);
          vec2 g = vec2(a * 28.0, depth * 2.2), cell = floor(g), f = fract(g); cell.x = mod(cell.x, 28.0);
          float on = step(0.72, h(cell)), box = smoothstep(0.0, 0.12, f.x) * smoothstep(1.0, 0.88, f.x) * smoothstep(0.0, 0.1, f.y) * smoothstep(1.0, 0.9, f.y);
          float ring = smoothstep(0.92, 1.0, fract(depth * 0.55)), lane = smoothstep(0.03, 0.0, abs(fract(a * 7.0) - 0.5));
          vec3 col = mix(uTint, vec3(0.2, 0.85, 1.0), h(cell + 3.1)) * on * box * 0.5 + uTint * ring * 0.8 + vec3(0.3, 0.9, 1.0) * lane * 0.25;
          float fade = smoothstep(9.0, 1.5, abs(z)); vec3 heart = vec3(1.0, 0.94, 0.86) * smoothstep(3.5, 14.0, z) * 1.6;
          gl_FragColor = vec4(col * fade * mix(1.0, 0.45, uCalm) + heart, uA);
          #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 997; this.mesh.visible = false;
  }
  /** Points it the way the player is looking. calm: slower and dimmer, for people who ask for less. */
  aim(dir: THREE.Vector3, tint: string, calm: boolean) { this.u.uAxis.value.copy(dir).setY(0).normalize(); this.u.uTint.value.set(tint); this.u.uCalm.value = calm ? 1 : 0; }
  update(dt: number) { this.t += dt; this.level += THREE.MathUtils.clamp(this.goal - this.level, -dt * 0.8, dt * 1.1); this.u.uT.value = this.t; this.u.uA.value = this.level; this.mesh.visible = this.level > 0.002; }
}
