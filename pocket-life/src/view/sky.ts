import * as THREE from 'three';
import { matter } from './look';
import { clamp, smoothstep } from '../sim/rng';
import { WORLD_R } from '../sim/terrain';
import { NOISE_GLSL, blob } from './geo';
import { LOOK } from './look';

interface Key { h: number; sun: string; power: number; fill: number; top: string; mid: string; low: string; ground: string }
/** Hand-picked light through the day. */
const KEYS: Key[] = [
  { h: 0, sun: '#9db4ee', power: 1.1, fill: 1.15, top: '#141d42', mid: '#27376a', low: '#445488', ground: '#3b4258' },
  { h: 5, sun: '#9db4ee', power: 1.0, fill: 1.15, top: '#141c40', mid: '#333c6b', low: '#77628a', ground: '#4a4a5e' },
  { h: 6.4, sun: '#ffb27a', power: 2.2, fill: 1.4, top: '#4a6aa6', mid: '#d9a3a0', low: '#ffcf9c', ground: '#8a7868' },
  { h: 8.5, sun: '#ffe3b8', power: 2.7, fill: 1.35, top: '#5b9bd0', mid: '#a9d3e6', low: '#f3ead2', ground: '#a69a78' },
  { h: 12.5, sun: '#fff2da', power: 3.1, fill: 1.5, top: '#4b93cf', mid: '#97cbe6', low: '#e2f0ee', ground: '#a9a27e' },
  { h: 16.5, sun: '#ffe0ad', power: 2.8, fill: 1.35, top: '#5292c6', mid: '#add0dc', low: '#f8e6c4', ground: '#a69474' },
  { h: 18.3, sun: '#ff9a55', power: 3.0, fill: 1.5, top: '#4a5f9e', mid: '#e29a8c', low: '#ffbd78', ground: '#8f7264' },
  { h: 19.4, sun: '#e08a8a', power: 1.5, fill: 1.3, top: '#26305f', mid: '#7a5a8a', low: '#d9826f', ground: '#5c5468' },
  { h: 20.6, sun: '#9db4ee', power: 1.1, fill: 1.15, top: '#121a3c', mid: '#28335f', low: '#4d5080', ground: '#40465e' },
  { h: 24, sun: '#9db4ee', power: 1.1, fill: 1.15, top: '#141d42', mid: '#27376a', low: '#445488', ground: '#3b4258' },
];
const UP = new THREE.Vector3(0, 1, 0), c1 = new THREE.Color(), c2 = new THREE.Color();

/** Sun, moon, sky dome and drifting clouds, all driven by the simulated hour. */
export class SkyView {
  readonly dome: THREE.Mesh;
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly fill = new THREE.HemisphereLight(0xffffff, 0x888888, 1.3);
  readonly clouds = new THREE.Group();
  /** Direction towards whichever light is up. */
  readonly dir = new THREE.Vector3();
  readonly sunColor = new THREE.Color();
  readonly horizon = new THREE.Color();
  get top(): THREE.Color { return this.mat.uniforms.top!.value; }
  get low(): THREE.Color { return this.mat.uniforms.low!.value; }
  daylight = 1;
  night = 0;
  private mat: THREE.ShaderMaterial;
  private cloudMat = matter({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.2 }, true);

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, night: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `precision highp float; varying vec3 d; uniform vec3 top, mid, low, sunC, sun; uniform float night, time; ${NOISE_GLSL}
        void main(){
          vec3 v = normalize(d); float h = v.y;
          vec3 c = mix(low, mid, smoothstep(-0.02, 0.28, h)); c = mix(c, top, smoothstep(0.2, 0.85, h));
          c = mix(c, mix(mid, top, 0.3), smoothstep(0.03, -0.35, h));
          float s = max(dot(v, sun), 0.0);
          c += sunC * (pow(s, 1400.0) * (3.0 - night * 1.5) + pow(s, 10.0) * 0.16 * (1.0 - night));
          vec2 q = v.xz / (abs(h) + 0.22);
          float haze = vnoise(q * 1.7 + time * 0.006) * 0.62 + vnoise(q * 4.3 - time * 0.008) * 0.38;
          c = mix(c, mix(low, vec3(1.0), 0.35 * (1.0 - night)), smoothstep(0.52, 0.86, haze) * 0.42 * (1.0 - night * 0.75));
          if (night > 0.01 && h > -0.4) { vec2 g = vec2(atan(v.z, v.x) * 46.0, h * 62.0), id = floor(g); float r = hash21(id);
            vec2 o = fract(g) - vec2(0.3 + 0.4 * fract(r * 91.0), 0.3 + 0.4 * fract(r * 57.0));
            c += night * step(0.93, r) * smoothstep(0.12, 0.0, length(o)) * (0.4 + 0.6 * fract(r * 311.0)); }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), this.mat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    // Puffs sit around the rim, so the village is never hidden.
    const puff = blob(1, 2, 0.12, 3), at = new THREE.Matrix4();
    for (let k = 0; k < 7; k++) {
      const n = 5 + (k % 3), cloud = new THREE.InstancedMesh(puff, this.cloudMat, n);
      for (let i = 0; i < n; i++) {
        const r = 4.6 - Math.abs(i - (n - 1) / 2) * 1.1 + ((i * 7 + k * 3) % 5) * 0.22;
        cloud.setMatrixAt(i, at.makeScale(r * 1.2, r * 0.72, r).setPosition((i - (n - 1) / 2) * 4.4, r * 0.3, ((i * 5 + k) % 4) * 1.3 - 2));
      }
      const holder = new THREE.Group();
      holder.rotation.y = k * 0.93;
      cloud.position.set(0, k % 2 ? 26 + k * 3 : -12 - k * 2.6, WORLD_R * (k % 2 ? 1.42 : 1.2));
      cloud.scale.setScalar(k % 2 ? 1 : 1.5);
      holder.add(cloud);
      this.clouds.add(holder);
    }
  }

  private pmrem: THREE.PMREMGenerator | null = null;
  private around: { scene: THREE.Scene; target: THREE.WebGLRenderTarget | null; stamp: string } | null = null;
  /** Bake the sky and ground into the light every surface reflects. Redone as the light changes, not every frame. */
  reflect(scene: THREE.Scene, renderer: THREE.WebGLRenderer, hour: number): void {
    if (!LOOK.rich) return;
    const stamp = `${Math.floor(hour * 5)}|${Math.round(this.gloom * 6)}|${this.indoors}|${Math.round(this.heading * 4)}`;
    scene.environmentIntensity = (this.indoors ? 0.55 : 0.78 + this.night * 1.5 + 0.55 * Math.max(0, 1 - Math.abs(hour - 18.6) / 1.4)) * (1 + this.flash * 2);
    if (this.around?.stamp === stamp) return;
    if (!this.around) {
      const u = this.mat.uniforms, mat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: { top: u.top!, mid: u.mid!, low: u.low!, sunC: u.sunC!, sun: u.sun!, night: u.night!, ground: { value: new THREE.Color() }, inside: { value: 0 } },
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 d; uniform vec3 top, mid, low, sunC, sun, ground; uniform float night, inside;
          void main(){ vec3 v = normalize(d); float h = v.y; vec3 c = mix(low, mid, smoothstep(-0.02, 0.28, h)); c = mix(c, top, smoothstep(0.2, 0.85, h));
            c += sunC * pow(max(dot(v, sun), 0.0), 12.0) * 0.5 * (1.0 - night);
            c = mix(c, ground, smoothstep(0.06, -0.12, h)); c = mix(c, ground * (0.9 + 0.5 * h), inside); gl_FragColor = vec4(c, 1.0); }`,
      });
      const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 20), mat));
      this.around = { scene: s, target: null, stamp }; this.pmrem = new THREE.PMREMGenerator(renderer);
    }
    const mat = (this.around.scene.children[0] as THREE.Mesh).material as THREE.ShaderMaterial;
    mat.uniforms.ground!.value.copy(this.fill.groundColor).multiplyScalar(this.indoors ? 1 : 0.55 + 0.1 * this.daylight); mat.uniforms.inside!.value = this.indoors;
    const was = this.around.target;
    this.around.target = this.pmrem!.fromScene(this.around.scene, 0.02, 0.1, 20, { size: 64 });
    this.around.stamp = stamp;
    scene.environment = this.around.target.texture;
    was?.dispose();
  }

  /** 0 in clear weather, 1 under a full storm. Eases so weather rolls in. */
  gloom = 0;
  flash = 0;
  /** Turn of the world in the room, so the sun keeps its place over the land while you turn in a headset. */
  heading = 0;
  /** 1 with a roof over you: light bounces off walls instead of grass. */
  indoors = 0;
  update(hour: number, seconds: number, dt: number, gloomy = 0): void {
    this.gloom += (gloomy - this.gloom) * (1 - Math.exp(-dt * 1.2));
    this.flash *= Math.exp(-dt * 7);
    let i = 0;
    while (KEYS[i + 1]!.h < hour) i++;
    const a = KEYS[i]!, b = KEYS[i + 1]!, t = smoothstep(a.h, b.h, hour), mix = (x: string, y: string, out: THREE.Color) => out.copy(c1.set(x)).lerp(c2.set(y), t);
    const u = this.mat.uniforms;
    mix(a.top, b.top, u.top!.value); mix(a.mid, b.mid, u.mid!.value); mix(a.low, b.low, u.low!.value);
    mix(a.sun, b.sun, this.sunColor);
    for (const k of ['top', 'mid', 'low'] as const) { const c: THREE.Color = u[k]!.value, l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.lerp(c1.setRGB(l * 0.78, l * 0.84, l * 0.92), this.gloom * 0.88); }
    this.horizon.copy(u.mid!.value);
    const power = a.power + (b.power - a.power) * t;
    const arc = (hour - 6) / 13, day = arc > -0.02 && arc < 1.02, k = day ? clamp(arc, 0, 1) : (((hour - 19.3 + 24) % 24) / 10.6);
    // Low in the sky the sun swings behind the island, so mornings and evenings glow through it.
    const up = Math.sin(clamp(k, 0, 1) * Math.PI);
    this.dir.set(Math.cos(k * Math.PI) * 0.95, 0.12 + up * 0.95, -0.42 + up * 0.95).normalize();
    if (this.heading) this.dir.applyAxisAngle(UP, this.heading);
    // Fade through the hand-over from sun to moon so nothing pops.
    const swap = Math.min(Math.abs(hour - 5.75), Math.abs(hour - 19.28)), fade = smoothstep(0, 0.45, swap);
    this.sun.color.copy(this.sunColor);
    this.sun.intensity = power * (0.15 + 0.85 * fade) * (1 - 0.72 * this.gloom) + this.flash * 2;
    this.night = clamp(smoothstep(18.6, 20.2, hour) + 1 - smoothstep(5, 6.6, hour), 0, 1);
    this.daylight = 1 - this.night;
    this.fill.color.copy(u.mid!.value).lerp(c1.set('#ffffff'), 0.35);
    this.fill.groundColor.set(a.ground).lerp(c2.set(b.ground), t);
    this.fill.intensity = a.fill + (b.fill - a.fill) * t + this.gloom * 0.25 + this.flash * 5;
    if (this.indoors) { this.fill.groundColor.lerp(c1.set('#d8c3a0'), 0.85 * this.daylight).multiplyScalar(1 - 0.3 * this.night); this.fill.color.lerp(c1.set('#fff1dc'), 0.5 * this.daylight); this.fill.intensity *= 1.5; }
    if (LOOK.rich) this.fill.intensity *= this.indoors ? 0.42 : 0.42 + this.night * 0.5;
    u.sunC!.value.copy(this.sunColor).multiplyScalar(1 - this.gloom); u.sun!.value.copy(this.dir); u.night!.value = this.night; u.time!.value = seconds;
    this.cloudMat.emissive.copy(u.mid!.value).lerp(c1.set('#ffffff'), 0.4);
    this.cloudMat.emissiveIntensity = 0.42 * (1 - this.gloom * 0.5);
    this.cloudMat.color.setScalar(1 - this.gloom * 0.55);
    this.clouds.rotation.y += dt * 0.006;
  }

  /** Fit the shadow map to the visible part of the island, whatever size it is right now. */
  aim(centre: THREE.Vector3, half: number): void {
    const cam = this.sun.shadow.camera;
    this.sun.target.position.copy(centre);
    this.sun.position.copy(centre).addScaledVector(this.dir, half * 2.2);
    if (Math.abs(cam.right - half) > half * 0.02) {
      cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = half * 0.3; cam.far = half * 4.4;
      cam.updateProjectionMatrix();
      this.sun.shadow.normalBias = (half / this.sun.shadow.mapSize.x) * 2.4;
      this.sun.shadow.bias = -0.0006;
    }
    this.sun.target.updateMatrixWorld();
  }
}
