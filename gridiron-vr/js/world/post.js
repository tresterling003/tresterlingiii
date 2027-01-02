// Post-processing for flat screens on the High profile, built from the three.js example
// add-ons (MIT, vendored in vendor/addons): the scene renders into a multisampled HDR buffer,
// ground-truth ambient occlusion (GTAO, from the depth buffer) darkens creases, contact points
// and the turf under and between players, bright things (stadium lights, light banks, video
// boards, ribbon boards, fireworks) bloom, then tone mapping and a light colour grade with a
// vignette. WebXR renders straight to the
// headset instead, so none of this runs in VR.
import * as THREE from 'three';
import { EffectComposer } from '../../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/addons/postprocessing/OutputPass.js';
import { ShaderPass } from '../../vendor/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from '../../vendor/addons/postprocessing/GTAOPass.js';

// Display-space grade toward a broadcast camera: colour held back a little (game colours are
// purer than a real stadium's), blacks lifted a hair, warm highlights, a soft vignette
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    contrast: { value: 1.03 },
    saturation: { value: 0.94 },
    vignette: { value: 0.24 },
    warm: { value: 0.022 },
    lift: { value: 0.012 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float contrast, saturation, vignette, warm, lift;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, saturation);
      col = (col - 0.5) * contrast + 0.5;
      col = col * (1.0 - lift) + lift * vec3(0.92, 0.96, 1.0);          // a little air in the shadows
      col += vec3(warm, warm * 0.35, -warm) * smoothstep(0.45, 1.0, l); // warm stadium-light highlights
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.82);
      col *= 1.0 - vignette * smoothstep(0.3, 0.78, length(d));
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    // HDR buffer with 4x MSAA so edges (yard lines, facemasks, the crowd) stay clean
    const w = Math.round(size.x * pr), h = Math.round(size.y * pr);
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    rt.depthTexture = new THREE.DepthTexture(w, h);   // read by the ambient occlusion
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(size.x, size.y);
    this.renderPass = new RenderPass(scene, camera);
    // AO from the scene's own depth (no second render: the players' and fans' custom shaders
    // would not survive an override material); normals come from the depth too
    // AO is soft, so it is worked out at half resolution and blended up (a quarter of the cost)
    this.ao = new GTAOPass(scene, camera, w >> 1, h >> 1, { depthTexture: rt.depthTexture });
    const aoSize = this.ao.setSize.bind(this.ao);
    this.ao.setSize = (aw, ah) => aoSize(Math.max(1, aw >> 1), Math.max(1, ah >> 1));
    this.ao.updateGtaoMaterial({ radius: 1.0, distanceExponent: 1.4, thickness: 1.5, scale: 2.4, samples: 12, distanceFallOff: 1.0 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 8 });
    this.ao.blendIntensity = 1.0;
    this.aoOn = true;
    // HDR bloom: only what is brighter than white blooms (lamps, the sun, fireworks: see
    // Stadium.setHDR, Environment.setHDR), not every sunlit white jersey or yard line
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.5, 0.6, 1.2);
    this.output = new OutputPass();
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.ao);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.output);
    this.composer.addPass(this.grade);
  }

  // Ambient occlusion on or off (core/perf.js turns it off on a slow device).
  setAO(on) { this.aoOn = on; this.ao.enabled = on; }

  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
  }

  render(scene, camera, dt) {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.ao.scene = scene;
    this.ao.camera = camera;
    // the scene renders into whichever buffer is the composer's read buffer this frame
    const depth = this.composer.readBuffer.depthTexture;
    this.ao.gtaoMaterial.uniforms.tDepth.value = depth;
    this.ao.pdMaterial.uniforms.tDepth.value = depth;
    this.composer.render(dt);
  }

  dispose() {
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();
    this.bloom.dispose();
    this.ao.dispose();
    this.output.dispose && this.output.dispose();
    this.grade.dispose && this.grade.dispose();
  }
}
