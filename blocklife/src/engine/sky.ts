// Sky dome, drifting clouds, the ocean around the island, and time-of-day lighting.
import * as THREE from 'three';
import { globals } from './materials';
import { SEA, WORLD_SIZE } from '../world/constants';

const skyVS = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;
const skyFS = `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uNight;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(smoothstep(-0.02, 0.6, h), 0.75));
  float sd = dot(d, uSunDir);
  col += uSunColor * (smoothstep(0.9975, 0.999, sd) * 1.2 + pow(max(sd, 0.0), 24.0) * 0.25);
  // moon opposite the sun
  float md = dot(d, -uSunDir);
  col = mix(col, vec3(0.92, 0.94, 1.0), smoothstep(0.9988, 0.9993, md) * uNight);
  if (uNight > 0.01 && h > 0.0) {
    vec3 g = floor(d * 260.0);
    float s = hash(g);
    col += vec3(step(0.9965, s) * uNight * smoothstep(0.0, 0.25, h));
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

const cloudVS = `
uniform vec3 uCam;
varying float vShade;
varying float vFade;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix * instanceMatrix) * normal);
  vShade = n.y > 0.5 ? 1.0 : (n.y < -0.5 ? 0.78 : 0.9);
  float d = length(world.xz - uCam.xz);
  vFade = 1.0 - smoothstep(520.0, 760.0, d);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
const cloudFS = `
uniform vec3 uCloud;
varying float vShade;
varying float vFade;
void main() {
  gl_FragColor = vec4(uCloud * vShade, 0.9 * vFade);
}
`;

const oceanVS = `
varying float vDist;
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vec4 mv = viewMatrix * w;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;
const oceanFS = `
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uWater;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uSkyTop;
varying float vDist;
varying vec3 vWorld;
void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  // the same ripples as the voxel water, calmer with distance so they don't shimmer
  vec2 g = cos(dot(p, vec2(0.85, 1.15)) + t * 1.3) * vec2(0.85, 1.15) * 0.05
         + cos(dot(p, vec2(-1.05, 0.55)) - t * 0.9) * vec2(-1.05, 0.55) * 0.045;
  g *= 1.0 - smoothstep(40.0, 220.0, vDist);
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 V = normalize(cameraPosition - vWorld);
  float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 r = reflect(-V, n);
  vec3 sky = mix(uFogColor, uSkyTop, smoothstep(-0.05, 0.6, r.y));
  vec3 col = uWater * (uSkyCol + uSunCol * max(dot(n, uSunDir), 0.0));
  col = mix(col, sky, fr * 0.85) + uSunCol * pow(max(dot(r, uSunDir), 0.0), 160.0) * 3.0;
  vec3 e = max(col - 0.8, 0.0);
  col = min(col, 0.8) + 0.2 * (1.0 - exp(-e * 5.0));
  float fog = smoothstep(uFogNear, uFogFar, vDist);
  gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
}
`;

interface SkyKey {
  t: number;
  top: number;
  horizon: number;
  sun: number;
  amb: number;
  sunK: number;
}
// Keyframes over the 24h day.
const KEYS: SkyKey[] = [
  { t: 0, top: 0x0b1030, horizon: 0x1c2550, sun: 0x8090c0, amb: 0.3, sunK: 0.05 },
  { t: 5, top: 0x10173d, horizon: 0x2b3466, sun: 0x8090c0, amb: 0.32, sunK: 0.05 },
  { t: 6.5, top: 0x4f79c4, horizon: 0xffb38a, sun: 0xffb070, amb: 0.62, sunK: 0.25 },
  { t: 8, top: 0x4fa6f0, horizon: 0xcfe9ff, sun: 0xfff0d0, amb: 0.8, sunK: 0.32 },
  { t: 12, top: 0x3d9cf0, horizon: 0xc6e6ff, sun: 0xfff6e0, amb: 0.82, sunK: 0.34 },
  { t: 16.5, top: 0x4aa0ec, horizon: 0xd2eaff, sun: 0xfff0d0, amb: 0.8, sunK: 0.32 },
  { t: 18.3, top: 0x5b6fb8, horizon: 0xffa07a, sun: 0xff9a5a, amb: 0.6, sunK: 0.22 },
  { t: 19.6, top: 0x182253, horizon: 0x3c3f78, sun: 0x8090c0, amb: 0.36, sunK: 0.06 },
  { t: 24, top: 0x0b1030, horizon: 0x1c2550, sun: 0x8090c0, amb: 0.3, sunK: 0.05 },
];

const ca = new THREE.Color();
const cb = new THREE.Color();
function lerpHex(a: number, b: number, t: number, out: THREE.Color): THREE.Color {
  ca.setHex(a);
  cb.setHex(b);
  return out.copy(ca).lerp(cb, t);
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Sky {
  readonly group = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial;
  private clouds: THREE.InstancedMesh;
  private cloudData: { x: number; z: number; y: number; sx: number; sz: number }[] = [];
  private dome: THREE.Mesh;
  private ocean: THREE.Mesh;
  private top = new THREE.Color();
  private horizon = new THREE.Color();
  private sunColor = new THREE.Color();
  private tmpM = new THREE.Matrix4();
  private tmpQ = new THREE.Quaternion();
  private tmpS = new THREE.Vector3();
  private tmpP = new THREE.Vector3();
  night = 0;
  /** How strongly the sun casts shadows right now (0 at night, fading in after sunrise). */
  shadowK = 0;

  constructor() {
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: skyVS,
      fragmentShader: skyFS,
      uniforms: {
        uTop: { value: this.top },
        uHorizon: { value: this.horizon },
        uSunDir: globals.uSunDir,
        uSunColor: { value: this.sunColor },
        uNight: globals.uNight,
      },
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), this.skyMat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // Clouds: flat toy blocks drifting slowly.
    this.cloudMat = new THREE.ShaderMaterial({
      vertexShader: cloudVS,
      fragmentShader: cloudFS,
      uniforms: { uCam: { value: new THREE.Vector3() }, uCloud: { value: new THREE.Color(0xffffff) } },
      transparent: true,
      depthWrite: false,
    });
    const N = 34;
    this.clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.cloudMat, N);
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = -5;
    let s = 12345;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      this.cloudData.push({ x: r() * 1600 - 800, z: r() * 1600 - 800, y: 190 + r() * 28, sx: 28 + r() * 52, sz: 20 + r() * 36 });
    }
    this.group.add(this.clouds);

    // Ocean: four big planes around the world square at sea level.
    const oceanMat = new THREE.ShaderMaterial({
      vertexShader: oceanVS,
      fragmentShader: oceanFS,
      uniforms: {
        uFogColor: globals.uFogColor,
        uFogNear: globals.uFogNear,
        uFogFar: globals.uFogFar,
        uSunDir: globals.uSunDir,
        uSunCol: globals.uSunCol,
        uSkyCol: globals.uSkyCol,
        uSkyTop: globals.uSkyTop,
        uTime: globals.uTime,
        uWater: { value: new THREE.Color(0x3a8fd2) },
      },
    });
    const E = 6000;
    const W = WORLD_SIZE;
    const y = SEA + 0.875;
    const quads: number[][] = [
      [-E, -E, W + E, 0],
      [-E, W, W + E, W + E],
      [-E, 0, 0, W],
      [W, 0, W + E, W],
    ];
    const pos: number[] = [];
    for (const [x0, z0, x1, z1] of quads) {
      pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
    }
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.ocean = new THREE.Mesh(og, oceanMat);
    this.ocean.frustumCulled = false;
    this.group.add(this.ocean);
  }

  /** Set the time of day in hours [0, 24). Updates sky colours, fog colour and the light. */
  setTime(hours: number): void {
    let i = 0;
    while (i < KEYS.length - 2 && hours >= KEYS[i + 1].t) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = (hours - a.t) / (b.t - a.t);
    lerpHex(a.top, b.top, t, this.top);
    lerpHex(a.horizon, b.horizon, t, this.horizon);
    lerpHex(a.sun, b.sun, t, this.sunColor);
    const amb = a.amb + (b.amb - a.amb) * t;
    const sunK = a.sunK + (b.sunK - a.sunK) * t;
    // Sun travels east -> west; 6h sunrise, 18h sunset.
    const ang = ((hours - 6) / 12) * Math.PI;
    const sd = globals.uSunDir.value;
    sd.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.35).normalize();
    this.shadowK = smoothstep(0.04, 0.22, sd.y);
    if (sd.y < -0.05) sd.multiplyScalar(-1); // moon light comes from above at night
    this.night = 1 - Math.min(1, Math.max(0, (amb - 0.34) / (0.62 - 0.34)));
    globals.uNight.value = this.night;
    globals.uFogColor.value.copy(this.horizon);
    globals.uSkyTop.value.copy(this.top);
    // Sky light: white tinted a little towards the sky colour, bluer at night.
    const sky = globals.uSkyCol.value;
    sky.setRGB(1, 1, 1).lerp(this.top, 0.2);
    sky.r *= amb * 0.9 * (1 - this.night * 0.35);
    sky.g *= amb * 0.9 * (1 - this.night * 0.22);
    sky.b *= amb * 0.9;
    // Light bounced off the ground: dimmer and warm.
    globals.uGroundCol.value.setRGB(amb * 0.58, amb * 0.55, amb * 0.5);
    globals.uSunCol.value.copy(this.sunColor).multiplyScalar(sunK * 1.6);
  }

  update(dt: number, cam: THREE.Vector3): void {
    this.dome.position.copy(cam);
    (this.cloudMat.uniforms.uCam.value as THREE.Vector3).copy(cam);
    const cc = this.cloudMat.uniforms.uCloud.value as THREE.Color;
    cc.setRGB(1, 1, 1).lerp(this.horizon, 0.25 + this.night * 0.5);
    for (let i = 0; i < this.cloudData.length; i++) {
      const c = this.cloudData[i];
      c.x += dt * 3.2;
      // wrap clouds around the camera in a 1600-block square
      let rx = c.x - cam.x;
      let rz = c.z - cam.z;
      if (rx > 800) c.x -= 1600;
      else if (rx < -800) c.x += 1600;
      if (rz > 800) c.z -= 1600;
      else if (rz < -800) c.z += 1600;
      rx = c.x;
      rz = c.z;
      this.tmpP.set(rx, c.y, rz);
      this.tmpS.set(c.sx, 6, c.sz);
      this.tmpM.compose(this.tmpP, this.tmpQ, this.tmpS);
      this.clouds.setMatrixAt(i, this.tmpM);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | undefined;
      if (mat) mat.dispose();
    });
  }
}
