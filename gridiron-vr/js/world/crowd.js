// 100,000-fan crowd in a single draw call.
// Each instance is one quad showing TWO fans from a procedurally painted atlas.
// Colours are decoded in the shader from mask channels, so every fan gets their own
// shirt, skin and hair colour, and poses animate with crowd excitement, the wave and
// camera flashes.
import * as THREE from 'three';
import { SKIN_TONES } from '../game/data.js';

// Atlas mask colours: R = shirt, G = skin, B = hair, RG = white (signs/towels),
// RB = team secondary (hats/foam fingers), GB = dark (pants/seat back). Black = empty.
const DARK = [0x16181c, 0x2a2d33, 0x1c2a44, 0x3b3f46, 0x4a3a2c];
const C = { shirt: '#ff0000', skin: '#00ff00', hair: '#0000ff', white: '#ffff00', sec: '#ff00ff', dark: '#00ffff' };

function drawFan(g, ox, pose, variant, P = C) {
  // 64x128 cell. Head centre at (32, 42).
  const hx = ox + 32, hy = 44;
  const C = typeof P.shirt === 'function' ? { shirt: P.shirt(hx), skin: P.skin(hx, hy), hair: P.hair, white: P.white, sec: P.sec, dark: P.dark } : P;
  const arm = (x0, y0, x1, y1, w = 9) => {
    g.strokeStyle = C.shirt; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.fillStyle = C.skin; g.beginPath(); g.arc(x1, y1, 4.5, 0, Math.PI * 2); g.fill();
  };
  // torso
  g.fillStyle = C.shirt;
  g.beginPath();
  g.moveTo(hx - 22, 128); g.lineTo(hx - 21, 66); g.quadraticCurveTo(hx - 20, 58, hx - 10, 57);
  g.lineTo(hx + 10, 57); g.quadraticCurveTo(hx + 20, 58, hx + 21, 66); g.lineTo(hx + 22, 128);
  g.closePath(); g.fill();
  // neck + head
  g.fillStyle = C.skin;
  g.fillRect(hx - 5, 50, 10, 9);
  g.beginPath(); g.ellipse(hx, hy, 11, 13, 0, 0, Math.PI * 2); g.fill();
  // hair or hat
  if (variant % 3 === 0) {
    g.fillStyle = C.sec;
    g.beginPath(); g.ellipse(hx, hy - 7, 12, 8, 0, Math.PI, 0); g.fill();
    g.fillRect(hx - 13, hy - 8, 26, 4);
  } else {
    g.fillStyle = C.hair;
    g.beginPath(); g.ellipse(hx, hy - 6, 11.5, 8, 0, Math.PI, 0); g.fill();
    if (variant % 3 === 2) { g.fillRect(hx - 12, hy - 6, 4, 14); g.fillRect(hx + 8, hy - 6, 4, 14); }
  }
  // eyes (dark dots) to read as faces up close
  g.fillStyle = C.dark;
  g.fillRect(hx - 5, hy, 3, 3); g.fillRect(hx + 2, hy, 3, 3);

  const sL = [hx - 18, 64], sR = [hx + 18, 64];
  switch (pose) {
    case 0: // seated, hands in lap
      arm(sL[0], sL[1], hx - 12, 100); arm(sR[0], sR[1], hx + 12, 100); break;
    case 1: // clap
      arm(sL[0], sL[1], hx - 2, 80); arm(sR[0], sR[1], hx + 2, 80); break;
    case 2: // both arms up
      arm(sL[0], sL[1], hx - 26, 10); arm(sR[0], sR[1], hx + 26, 10); break;
    case 3: // fist pump
      arm(sL[0], sL[1], hx - 14, 96); arm(sR[0], sR[1], hx + 22, 6); break;
    case 4: // sign over head
      arm(sL[0], sL[1], hx - 22, 16); arm(sR[0], sR[1], hx + 22, 16);
      g.fillStyle = C.white; g.fillRect(hx - 30, 2, 60, 22);
      g.fillStyle = C.sec; g.fillRect(hx - 26, 9, 52, 7); break;
    case 5: // foam finger
      arm(sL[0], sL[1], hx - 14, 96); arm(sR[0], sR[1], hx + 20, 22);
      g.fillStyle = C.sec; g.fillRect(hx + 13, 8, 15, 18); g.fillRect(hx + 17, 0, 6, 10); break;
    case 6: // towel wave
      arm(sL[0], sL[1], hx - 14, 96); arm(sR[0], sR[1], hx + 16, 8);
      g.fillStyle = C.white; g.beginPath(); g.moveTo(hx + 16, 8); g.lineTo(hx + 32, 2); g.lineTo(hx + 30, 22); g.closePath(); g.fill(); break;
    case 7: // hands on head (oh no!)
      arm(sL[0], sL[1], hx - 12, 30); arm(sR[0], sR[1], hx + 12, 30); break;
  }
}

// shade = true paints the same fans as a grey light/shadow pass instead of colour masks.
function buildAtlas(shade = false) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = shade ? '#fff' : '#000'; g.fillRect(0, 0, 512, 256);
  const paint = shade ? {
    shirt: (hx) => { const gr = g.createLinearGradient(hx, 56, hx, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, '#e6e6e6'); gr.addColorStop(1, '#8a8a8a'); return gr; },
    skin: (hx, hy) => { const gr = g.createRadialGradient(hx - 3, hy - 5, 1, hx, hy, 15); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#9a9a9a'); return gr; },
    hair: '#c8c8c8', white: '#f4f4f4', sec: '#dcdcdc', dark: '#9a9a9a',
  } : C;
  for (let pose = 0; pose < 8; pose++) {
    const col = pose % 4, row = Math.floor(pose / 4);
    g.save();
    g.translate(col * 128, row * 128);
    g.beginPath(); g.rect(0, 0, 128, 128); g.clip();
    drawFan(g, 0, pose, pose, paint);
    drawFan(g, 64, pose === 3 ? 5 : pose === 5 ? 3 : pose, pose + 1, paint);
    if (shade) {
      // soft shadow under each head and darker silhouette edges
      g.globalCompositeOperation = 'multiply';
      for (const ox of [0, 64]) {
        const gr = g.createLinearGradient(ox, 0, ox + 64, 0);
        gr.addColorStop(0, '#b0b0b0'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#b0b0b0');
        g.fillStyle = gr; g.fillRect(ox, 0, 64, 128);
        const sh = g.createRadialGradient(ox + 32, 62, 2, ox + 32, 62, 16);
        sh.addColorStop(0, '#9a9a9a'); sh.addColorStop(1, '#ffffff');
        g.fillStyle = sh; g.fillRect(ox, 46, 64, 32);
      }
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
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
    float col = mod(pose, 4.0);
    float row = floor(pose / 4.0);
    vCell = vec3(col, 1.0 - (row + 1.0 - uv.y) / 2.0, uv.x * aWide);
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
  varying float vDist;
  varying vec3 vCell;
  varying vec3 vShirt1; varying vec3 vShirt2;
  varying vec3 vSkin1; varying vec3 vSkin2;
  varying vec3 vHair; varying vec3 vSec;
  varying float vLight;
  void main(){
    // a wide quad repeats the two-fan cell; derivatives come from the unwrapped coordinate
    float lx = fract(vCell.z);
    float pair = floor(vCell.z);
    vec2 vUv = vec2((vCell.x + lx) / 4.0, vCell.y);
    vec2 cont = vec2((vCell.x + vCell.z) / 4.0, vCell.y);
    vec2 gx = dFdx(cont), gy = dFdy(cont);
    vec4 t = textureGrad(uAtlas, vUv, gx, gy);
    float cov = max(t.r, max(t.g, t.b));
    if (cov < 0.12) discard;
    float r = t.r, g = t.g, b = t.b;
    bool left = (lx < 0.5) != (pair > 0.5);
    vec3 shirt = left ? vShirt1 : vShirt2;
    vec3 skin = left ? vSkin1 : vSkin2;
    if (pair > 0.5) { shirt *= 0.86; skin = left ? vSkin2 : vSkin1; }
    float w1 = r*(1.0-g)*(1.0-b), w2 = g*(1.0-r)*(1.0-b), w3 = b*(1.0-r)*(1.0-g);
    float w4 = r*g*(1.0-b), w5 = r*b*(1.0-g), w6 = g*b*(1.0-r);
    vec3 c = shirt*w1 + skin*w2 + vHair*w3 + vec3(0.95)*w4 + vSec*w5 + vec3(0.1)*w6;
    c /= max(w1+w2+w3+w4+w5+w6, 0.001);
    c *= uBright * min(vLight, 1.7) * textureGrad(uShade, vUv, gx, gy).r;
    float fogF = 1.0 - exp(-uFogD * uFogD * vDist * vDist);
    c = mix(c, uFogColor, fogF);
    if (vLight > 2.0) c = vec3(1.4);
    gl_FragColor = vec4(c, smoothstep(0.25, 0.6, cov));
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
    const quad = new THREE.PlaneGeometry(1.0, 1.0);
    quad.translate(0, 0.5, 0);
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
      uAtlas: { value: buildAtlas() },
      uShade: { value: buildAtlas(true) },
      uFogColor: { value: new THREE.Color(0x1c2333) },
      uFogD: { value: 0 },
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
    if (!fog) { this.uniforms.uFogD.value = 0; return; }
    this.uniforms.uFogColor.value.copy(fog.color);
    this.uniforms.uFogD.value = fog.density;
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
