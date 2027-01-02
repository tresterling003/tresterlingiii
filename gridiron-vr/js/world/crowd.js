// 100,000-fan crowd in a single draw call.
// Each instance is one quad showing TWO fans. The fans are real 3D people (men and women of
// different builds, hair, caps and beanies, signs, foam fingers and towels) rendered offline by
// tools/assets/crowd-bake.mjs into two atlases: what each pixel wears (shirt, skin, hair, team
// colour, white, dark) and how it is lit. The shader dresses every fan in their own shirt, skin
// and hair colour, and poses animate with crowd excitement, the wave and camera flashes.
import * as THREE from 'three';
import { SKIN_TONES } from '../game/data.js';
import { SCATTER_GLSL } from './scatter.js';

const DARK = [0x16181c, 0x2a2d33, 0x1c2a44, 0x3b3f46, 0x4a3a2c];

// Atlas layout (see crowd-bake.mjs): 8 poses across, 4 rows of different people, two fans per
// cell; each fan is 0.5 m x 1.25 m.
const POSES = 8, PEOPLE_ROWS = 4, FAN_H = 1.25;
let ATLAS = null;
// aniso: anisotropic filtering (sharper stands at a slant; costs texture reads on a headset)
function atlas(aniso = 4) {
  if (ATLAS) {
    for (const t of [ATLAS.a, ATLAS.b]) if (t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = !!t.image; }
    return ATLAS;
  }
  const L = new THREE.TextureLoader();
  const load = (f) => {
    const t = L.load(`assets/textures/${f}`);
    t.colorSpace = THREE.NoColorSpace;
    t.premultiplyAlpha = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = aniso;
    return t;
  };
  ATLAS = { a: load('crowd_a.png'), b: load('crowd_b.png') };
  return ATLAS;
}

const VERT = /* glsl */`
  attribute vec3 aOffset;
  attribute vec2 aDir;
  attribute vec3 aShirt1;
  attribute vec3 aShirt2;
  attribute vec4 aMisc;   // phase, skin1, skin2, angle/PI
  attribute vec4 aMisc2;  // away, basePose, hair, shade
  attribute float aWide;  // 1 = two fans per quad, 2 = four (far decks on Quest)
  uniform float uTime;
  uniform float uExHome;
  uniform float uExAway;
  uniform float uWave;
  uniform float uWaveOn;
  uniform vec3 uSkins[6];
  uniform vec3 uSecHome;
  uniform vec3 uSecAway;
  uniform vec3 uAvgHome;
  uniform vec3 uAvgAway;
  varying vec3 vCell;      // atlas column, row, local u * width
  varying vec3 vShirt1; varying vec3 vShirt2;
  varying vec3 vSkin1; varying vec3 vSkin2;
  varying vec3 vHair; varying vec3 vSec;
  varying float vLight;
  varying float vDist;
  #ifdef SCATTER
    varying vec3 vRay;
  #endif
  float h1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
  void main(){
    float away = aMisc2.x;
    float ex = mix(uExHome, uExAway, away);
    float ph = aMisc.x;
    float dA = abs(mod(aMisc.w*3.14159 - uWave + 3.14159, 6.28318) - 3.14159);
    float wave = uWaveOn * smoothstep(0.32, 0.0, dA);
    float stand = clamp(ex*1.6 - 0.35, 0.0, 1.0);
    stand = max(stand, wave);
    float bounce = ex*ex * max(0.0, sin(uTime*(8.0+ph*4.0) + ph*40.0)) * 0.24;
    float idle = sin(uTime*1.3 + ph*30.0) * 0.012;
    float pose = aMisc2.y < 0.5 ? 0.0 : 1.0;
    if (ex > 0.25 && ex < 0.62) pose = sin(uTime*11.0 + ph*50.0) > 0.0 ? 1.0 : 0.0;
    if (ex >= 0.62) pose = 2.0 + floor(h1(ph*91.0 + floor(uTime*0.45 + ph*3.0)) * 5.0);
    if (ex < -0.2) pose = 7.0; // dejected
    if (wave > 0.5) pose = 2.0;
    // which of the baked people this seat holds (the same person in every pose)
    float who = floor(h1(ph * 57.0 + 3.0) * ${PEOPLE_ROWS}.0);
    vCell = vec3(pose, 1.0 - (who + 1.0 - uv.y) / ${PEOPLE_ROWS}.0, uv.x * aWide);
    vec3 right = vec3(aDir.y, 0.0, -aDir.x);
    float y = position.y + stand*0.42 + bounce + idle + wave*0.2;
    vec3 wp = aOffset + right*position.x*aWide + vec3(0.0, y, 0.0);
    vShirt1 = aShirt1; vShirt2 = aShirt2;
    vSkin1 = uSkins[int(aMisc.y)];
    vSkin2 = uSkins[int(aMisc.z)];
    vHair = mix(vec3(0.05,0.04,0.03), vec3(0.55,0.4,0.2), aMisc2.z);
    vSec = mix(uSecHome, uSecAway, away);
    float flash = step(0.99965 - max(ex,0.0)*0.0012, h1(aOffset.x*1.31 + aOffset.z*0.77 + floor(uTime*9.0)));
    vLight = aMisc2.w + flash*4.0;
    vec4 mv = modelViewMatrix * vec4(wp, 1.0);
    vDist = length(mv.xyz);
    #ifdef SCATTER
      vRay = (vec4(mv.xyz, 0.0) * viewMatrix).xyz;
    #endif
    // far away a fan is a pixel or two: blend toward the section's average colour so the
    // stands read as a crowd instead of shimmering noise
    float far = smoothstep(28.0, 115.0, vDist) * 0.6;
    vec3 avg = mix(uAvgHome, uAvgAway, away);
    vShirt1 = mix(vShirt1, avg, far); vShirt2 = mix(vShirt2, avg, far);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */`
  precision mediump float;
  uniform sampler2D uAtlas;
  uniform sampler2D uShade;
  uniform float uBright;
  uniform vec3 uFogColor;
  uniform float uFogD;
  #ifdef SCATTER
    uniform vec3 uFogSun; uniform float uFogMie; uniform float uFogWarm;
    ${SCATTER_GLSL}
  #endif
  varying float vDist;
  #ifdef SCATTER
    varying vec3 vRay;
  #endif
  varying vec3 vCell;
  varying vec3 vShirt1; varying vec3 vShirt2;
  varying vec3 vSkin1; varying vec3 vSkin2;
  varying vec3 vHair; varying vec3 vSec;
  varying float vLight;
  void main(){
    // a wide quad repeats the two-fan cell; derivatives come from the unwrapped coordinate
    float lx = fract(vCell.z);
    float pair = floor(vCell.z);
    vec2 vUv = vec2((vCell.x + lx) / ${POSES}.0, vCell.y);
    vec2 cont = vec2((vCell.x + vCell.z) / ${POSES}.0, vCell.y);
    vec2 gx = dFdx(cont), gy = dFdy(cont);
    // a: shirt, skin, hair, coverage; b: team colour, white, light. Shares of the pixel.
    vec4 a = textureGrad(uAtlas, vUv, gx, gy);
    vec4 b = textureGrad(uShade, vUv, gx, gy);
    float cov = a.a;
    if (cov < 0.1) discard;
    bool left = (lx < 0.5) != (pair > 0.5);
    vec3 shirt = left ? vShirt1 : vShirt2;
    vec3 skin = left ? vSkin1 : vSkin2;
    if (pair > 0.5) { shirt *= 0.86; skin = left ? vSkin2 : vSkin1; }
    float dark = max(cov - a.r - a.g - a.b - b.r - b.g, 0.0);
    vec3 c = (shirt * a.r + skin * a.g + vHair * a.b + vSec * b.r + vec3(0.92) * b.g + vec3(0.07) * dark) / cov;
    // the baked light: sky, sun, ambient occlusion and the shadows of arms, hats and props
    c *= uBright * min(vLight, 1.7) * (b.b / cov) * 1.4;
    #ifdef SCATTER
      c = scatterHaze(c, uFogColor, uFogD, uFogSun, uFogMie, uFogWarm, vRay / max(vDist, 1e-3), vDist, cameraPosition.y, cameraPosition.y + vRay.y);
    #else
      float fogF = 1.0 - exp(-uFogD * uFogD * vDist * vDist);
      c = mix(c, uFogColor, fogF);
    #endif
    if (vLight > 2.0) c = vec3(1.4);
    gl_FragColor = vec4(c, smoothstep(0.2, 0.55, cov));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Crowd {
  // seats: array of {x, y, z, dx, dz, angle, tier}
  constructor(seats, home, away, opts = {}) {
    const n = seats.length;
    this.count = n;
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1.0, FAN_H);
    quad.translate(0, FAN_H / 2 + 0.05, 0);
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    geo.setAttribute('uv', quad.attributes.uv);
    const off = new Float32Array(n * 3);
    const dir = new Float32Array(n * 2);
    const s1 = new Uint8Array(n * 3);
    const s2 = new Uint8Array(n * 3);
    const misc = new Float32Array(n * 4);
    const misc2 = new Float32Array(n * 4);
    const wide = new Float32Array(n);
    const homeC = [new THREE.Color(home.primary), new THREE.Color(home.secondary), new THREE.Color(0xffffff)];
    const awayC = [new THREE.Color(away.primary), new THREE.Color(away.secondary)];
    const tmp = new THREE.Color();
    // Away fans cluster in a couple of sections
    const awaySections = [Math.random() * Math.PI * 2, Math.random() * Math.PI * 2];
    // Big stadiums dress the home crowd by section: team colour and white, alternating like a
    // checkerboard around the bowl and from deck to deck.
    const lum = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    const checkB = lum(homeC[0]) > 0.6 ? new THREE.Color(home.secondary) : new THREE.Color(0xf4f4f2);
    let seat = null;
    const shirt = (isAway, out, o) => {
      const r = Math.random();
      if (opts.checker && !isAway && seat && seat.sec !== undefined && r < 0.84) {
        tmp.copy((seat.sec + seat.tier) % 2 ? checkB : homeC[0]);
        const v = 0.9 + Math.random() * 0.16;
        out[o] = Math.min(255, tmp.r * 255 * v); out[o + 1] = Math.min(255, tmp.g * 255 * v); out[o + 2] = Math.min(255, tmp.b * 255 * v);
        return;
      }
      // a home crowd mostly in the team colour, with some white, dark and everyday clothes
      if (isAway) tmp.copy(r < 0.66 ? awayC[0] : r < 0.84 ? awayC[1] : r < 0.92 ? homeC[2] : DARK[Math.floor(Math.random() * DARK.length)]);
      else if (r < 0.6) tmp.copy(homeC[0]);
      else if (r < 0.7) tmp.copy(homeC[1]);
      else if (r < 0.78) tmp.copy(homeC[2]);
      else if (r < 0.91) tmp.setHex(DARK[Math.floor(Math.random() * DARK.length)]);
      else tmp.setHSL(Math.random(), 0.3, 0.3 + Math.random() * 0.3);
      const v = 0.82 + Math.random() * 0.26;
      out[o] = Math.min(255, tmp.r * 255 * v); out[o + 1] = Math.min(255, tmp.g * 255 * v); out[o + 2] = Math.min(255, tmp.b * 255 * v);
    };
    for (let i = 0; i < n; i++) {
      const s = seats[i];
      off[i * 3] = s.x; off[i * 3 + 1] = s.y; off[i * 3 + 2] = s.z;
      dir[i * 2] = s.dx; dir[i * 2 + 1] = s.dz;
      let isAway = false;
      if (s.away != null) isAway = s.away && Math.random() < 0.9; // small stadiums: the visitors' bleachers
      else {
        for (const a of awaySections) {
          let d = Math.abs(s.angle - a); if (d > Math.PI) d = Math.PI * 2 - d;
          if (d < 0.12 && s.tier === 2) isAway = Math.random() < 0.85;
        }
      }
      seat = s;
      shirt(isAway, s1, i * 3); shirt(isAway, s2, i * 3);
      misc[i * 4] = Math.random();
      misc[i * 4 + 1] = Math.floor(Math.random() * SKIN_TONES.length);
      misc[i * 4 + 2] = Math.floor(Math.random() * SKIN_TONES.length);
      misc[i * 4 + 3] = s.angle / Math.PI;
      wide[i] = s.wide || 1;
      misc2[i * 4] = isAway ? 1 : 0;
      misc2[i * 4 + 1] = Math.random() < 0.15 ? 1 : 0;
      misc2[i * 4 + 2] = Math.random() < 0.8 ? 0 : Math.random();
      // light falls off toward the back rows, most of all under the overhangs
      const f = s.f || 0;
      const tierLight = s.tier === 1 ? 1.0 - f * 0.28 : s.tier === 2 ? 0.86 - f * 0.12 : 0.92 - f * 0.34;
      misc2[i * 4 + 3] = (0.86 + Math.random() * 0.14) * tierLight;
    }
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
    geo.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 2));
    geo.setAttribute('aShirt1', new THREE.InstancedBufferAttribute(s1, 3, true));
    geo.setAttribute('aShirt2', new THREE.InstancedBufferAttribute(s2, 3, true));
    geo.setAttribute('aMisc', new THREE.InstancedBufferAttribute(misc, 4));
    geo.setAttribute('aMisc2', new THREE.InstancedBufferAttribute(misc2, 4));
    this.baseLight = Float32Array.from({ length: n }, (_, i) => misc2[i * 4 + 3]);
    this.geometry = geo;
    geo.setAttribute('aWide', new THREE.InstancedBufferAttribute(wide, 1));
    this.fans = seats.reduce((a, q) => a + (q.wide || 1) * 2, 0);
    // average shirt colour of home and away fans (linear), for the far blend
    const avg = [[0, 0, 0, 0], [0, 0, 0, 0]];
    for (let i = 0; i < n; i++) {
      const A = avg[misc2[i * 4] > 0.5 ? 1 : 0];
      for (const S of [s1, s2]) for (let c = 0; c < 3; c++) A[c] += Math.pow(S[i * 3 + c] / 255, 2.2);
      A[3] += 2;
    }
    const avgCol = (A) => (A[3] ? new THREE.Color(A[0] / A[3], A[1] / A[3], A[2] / A[3]) : new THREE.Color(0.3, 0.3, 0.3));
    geo.instanceCount = n;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);

    this.uniforms = {
      uAtlas: { value: atlas(opts.aniso ?? 4).a },
      uShade: { value: atlas(opts.aniso ?? 4).b },
      uFogColor: { value: new THREE.Color(0x1c2333) },
      uFogD: { value: 0 },
      uFogSun: { value: new THREE.Vector3(0, 1, 0) }, uFogMie: { value: 0 }, uFogWarm: { value: 0 },
      uTime: { value: 0 },
      uExHome: { value: 0.2 },
      uExAway: { value: 0.1 },
      uWave: { value: 0 },
      uWaveOn: { value: 0 },
      uBright: { value: 1 },
      uSkins: { value: SKIN_TONES.map((c) => new THREE.Color(c)) },
      uSecHome: { value: new THREE.Color(home.secondary) },
      uSecAway: { value: new THREE.Color(away.secondary) },
      uAvgHome: { value: avgCol(avg[0]) },
      uAvgAway: { value: avgCol(avg[1]) },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, alphaToCoverage: !!opts.aa });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;

    this.exHome = 0.25; this.exAway = 0.1;
    this.targetHome = 0.25; this.targetAway = 0.1;
    this.waveTimer = 0;
    this.time = 0;
  }

  setFog(fog) {
    const U = this.uniforms, mat = this.mesh.material;
    // atmospheric scattering (world/scatter.js) when the scene's haze is a ScatterFog
    const scat = !!(fog && fog.isScatterFog);
    if (scat !== ('SCATTER' in mat.defines)) {
      if (scat) mat.defines.SCATTER = 1; else delete mat.defines.SCATTER;
      mat.needsUpdate = true;
    }
    if (!fog) { U.uFogD.value = 0; return; }
    U.uFogColor.value.copy(fog.color);
    U.uFogD.value = fog.density;
    if (scat) { U.uFogSun.value.copy(fog.sun); U.uFogMie.value = fog.mie; U.uFogWarm.value = fog.warm; }
  }

  // React: level -1 (dejected) .. 1 (going wild). Decays back to ambient.
  cheer(homeLevel, awayLevel = null, hold = 3) {
    this.targetHome = homeLevel;
    if (awayLevel !== null) this.targetAway = awayLevel;
    this.holdTimer = hold;
  }

  startWave(seconds = 14) { this.waveTimer = seconds; }

  update(dt, ambient = 0.22) {
    this.time += dt;
    if (this.holdTimer > 0) this.holdTimer -= dt;
    else { this.targetHome = ambient; this.targetAway = 0.12; }
    const k = Math.min(1, dt * 3);
    this.exHome += (this.targetHome - this.exHome) * k;
    this.exAway += (this.targetAway - this.exAway) * k;
    const u = this.uniforms;
    u.uTime.value = this.time;
    u.uExHome.value = this.exHome;
    u.uExAway.value = this.exAway;
    if (this.waveTimer > 0) {
      this.waveTimer -= dt;
      u.uWaveOn.value = Math.min(1, this.waveTimer, (14 - this.waveTimer) * 2);
      u.uWave.value = ((this.time * 0.9) % (Math.PI * 2)) - Math.PI;
    } else u.uWaveOn.value = 0;
  }
}
