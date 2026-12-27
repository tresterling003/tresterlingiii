import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uGrain: { value: 0.035 } },
  vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float uT, uGrain;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT) * 43758.5453); }
    void main() {
      vec3 c = texture2D(tDiffuse, v).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c * vec3(0.94, 1.0, 1.06), c * vec3(1.04, 1.0, 0.95), smoothstep(0.05, 0.7, l)); // cool shadows, warm lights
      vec2 q = v - 0.5; c *= 1.0 - dot(q, q) * 0.62; c += (h(gl_FragCoord.xy) - 0.5) * uGrain * (1.0 - l * 0.7);
      gl_FragColor = vec4(c, 1.0);
    }`,
};
/** Screens only: light that spills over its edges, and the look of film. Headsets draw straight to the display, because every extra pass costs them frames. */
export class Film {
  private c: EffectComposer; private pass: RenderPass; private grade: ShaderPass; private size = new THREE.Vector2(); private slow = 0; private seen = 0;
  /** Off for the rest of the visit when this computer cannot keep up. */
  tired = false;
  constructor(private r: THREE.WebGLRenderer) {
    r.getDrawingBufferSize(this.size); this.c = new EffectComposer(r, new THREE.WebGLRenderTarget(this.size.x, this.size.y, { type: THREE.HalfFloatType, samples: 4 })); this.c.setPixelRatio(1);
    this.pass = new RenderPass(new THREE.Scene(), new THREE.Camera()); this.grade = new ShaderPass(GRADE); this.c.addPass(this.pass); this.c.addPass(new UnrealBloomPass(this.size.clone().multiplyScalar(0.5), 0.32, 0.55, 0.92)); this.c.addPass(new OutputPass()); this.c.addPass(this.grade);
  }
  /** dt is the real time since the last picture. */
  render(scene: THREE.Scene, cam: THREE.Camera, dt: number) {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()); if (!s.equals(this.size)) { this.size.copy(s); this.c.setSize(s.x, s.y); }
    this.pass.scene = scene; this.pass.camera = cam; this.grade.uniforms.uT.value = (this.grade.uniforms.uT.value + 0.37) % 10; this.c.render(dt);
    // Half a second of loading is not a slow computer. Three slow seconds in a row are.
    if (dt > 0 && dt < 0.2) { this.seen += dt; this.slow = dt > 1 / 38 ? this.slow + dt : Math.max(0, this.slow - dt * 2); if (this.slow > 3 && this.seen > 5) this.tired = true; }
  }
}
