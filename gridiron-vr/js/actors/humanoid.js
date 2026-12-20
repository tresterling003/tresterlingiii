// Instanced football players. Every body part type (torso, helmet, arms, legs, hands) is
// one InstancedMesh shared by all players, so ~70 animated players cost 7 draw calls.
// Parts are sculpted from lathe/ellipsoid/frustum pieces. Each piece carries a colour
// "slot" (jersey, trim, skin, helmet, facemask...) that the shader looks up in a per-player
// palette texture, so one mesh can show a whole uniform: glossy helmet with a facemask,
// stripe and logo, jersey with real front/back numbers, striped pants, socks and cleats.
// Poses are computed with simple forward kinematics each frame.
import * as THREE from 'three';

// Body dimensions (metres) for a 1.88 m player; scaled per player.
export const BODY = { hip: 0.95, torso: 0.6, thigh: 0.45, shin: 0.45, upper: 0.3, fore: 0.27, shoulder: 0.25, hipW: 0.11 };

// Palette columns (per player) and fixed slots.
const S = { jersey: 0, trim: 1, skin: 2, pants: 3, helmet: 4, mask: 5, socks: 6, gloves: 7, cleats: 8, numFill: 9, numLine: 10, sleeve: 11, visor: 12, digits: 13, white: 14, dark: 15, face: 16 };
const PAL_W = 16;

// ---------- geometry helpers ----------
function piece(geo, slot) {
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  if (!geo.index) {
    const n = geo.attributes.position.count, idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  const n = geo.attributes.position.count;
  geo.setAttribute('aSlot', new THREE.BufferAttribute(new Float32Array(n).fill(slot), 1));
  if (!geo.attributes.aNumUv) geo.setAttribute('aNumUv', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  return geo;
}

function merge(geos) {
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), slot = new Float32Array(nv), num = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const g of geos) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    slot.set(g.attributes.aSlot.array, vo);
    num.set(g.attributes.aNumUv.array, vo * 3);
    const src = g.index.array;
    for (let i = 0; i < src.length; i++) idx[io + i] = src[i] + vo;
    vo += n; io += src.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
  out.setAttribute('aNumUv', new THREE.BufferAttribute(num, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// Open frustum from y0 (top, radius r0) down to y1 (bottom, radius r1).
function frustum(r0, r1, y0, y1, seg, slot, sx = 1, sz = 1, t0 = 0, tl = Math.PI * 2) {
  const g = new THREE.CylinderGeometry(r0, r1, y0 - y1, seg, 1, true, t0, tl);
  g.translate(0, (y0 + y1) / 2, 0);
  if (sx !== 1 || sz !== 1) g.scale(sx, 1, sz);
  return piece(g, slot);
}
function ellip(rx, ry, rz, x, y, z, ws, hs, slot, t0 = 0, tl = Math.PI) {
  const g = new THREE.SphereGeometry(1, ws, hs, 0, Math.PI * 2, t0, tl);
  g.scale(rx, ry, rz); g.translate(x, y, z);
  return piece(g, slot);
}
function lathe(profile, seg, slot, sx = 1, sz = 1) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.scale(sx, 1, sz);
  return piece(g, slot);
}
function roundedBox(w, h, d, r, seg, slot) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const p = g.attributes.position, n = g.attributes.normal;
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    v.sub(c).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
  }
  return piece(g, slot);
}

// ---------- body parts ----------
// d = detail level: 0 (low), 1 (Quest), 2 (high).
function buildGeometries(d) {
  const R = [6, 8, 14][d];       // limb radial segments
  const RL = [10, 14, 22][d];    // torso radial segments
  const SW = [10, 14, 22][d], SH = [6, 8, 14][d];   // helmet shell / pads
  const EW = [5, 7, 12][d], EH = [3, 4, 8][d];      // small ellipsoids (caps, hands, pads)
  const BT = [5, 7, 12][d], BR = [3, 3, 5][d];

  // Torso: hips at the origin, jersey over shoulder pads, collar, neck.
  const prof = d === 2
    ? [[0.15, 0.1], [0.158, 0.14], [0.163, 0.22], [0.176, 0.32], [0.19, 0.4], [0.198, 0.46], [0.19, 0.52], [0.16, 0.565], [0.11, 0.595], [0.06, 0.61], [0.0, 0.615]]
    : [[0.15, 0.1], [0.163, 0.22], [0.19, 0.4], [0.197, 0.48], [0.165, 0.56], [0.09, 0.603], [0.0, 0.615]];
  const jersey = lathe(prof, RL, S.jersey, 1.12, 0.68);
  { // planar-projected number panels: front (w = +1) and a larger one on the back (w = -1)
    const p = jersey.attributes.position, n = jersey.attributes.normal, uv = jersey.attributes.aNumUv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      if (n.getZ(i) >= 0) uv.setXYZ(i, (x + 0.13) / 0.26, (y - 0.22) / 0.21, 1);
      else uv.setXYZ(i, (-x + 0.15) / 0.3, (y - 0.2) / 0.26, -1);
    }
  }
  const torso = merge([
    jersey,
    ellip(0.295, 0.1, 0.175, 0, 0.485, 0, SW, Math.max(4, SH - 2), S.jersey),                    // shoulder pads under the jersey
    ellip(0.085, 0.075, 0.11, -0.24, 0.47, 0, EW, EH, S.jersey),
    ellip(0.085, 0.075, 0.11, 0.24, 0.47, 0, EW, EH, S.jersey),
    piece(new THREE.TorusGeometry(0.068, 0.018, [3, 4, 6][d], RL).rotateX(Math.PI / 2).scale(1.1, 1, 0.95).translate(0, 0.588, 0.005), S.trim),
    frustum(0.056, 0.062, 0.69, 0.56, R, S.skin),
    frustum(0.16, 0.161, 0.115, 0.08, RL, S.dark, 1.1, 0.78),                 // belt
    lathe([[0.0, -0.13], [0.1, -0.125], [0.155, -0.08], [0.17, -0.01], [0.165, 0.06], [0.157, 0.1]], RL, S.pants, 1.1, 0.78),
  ]);

  // Helmet: neck base at the origin. Shell with an open face, facemask, stripe, logos, visor.
  const C = { y: 0.165, z: 0.005 }, HR = 0.135, ZS = 1.13;
  const thW = Math.acos(0.03 / HR);           // shell latitude where the face window starts
  const shTop = Math.max(4, Math.round(SH * 0.75));
  const alpha = 0.78;                          // half-width of the face window around +Z
  const shellTop = new THREE.SphereGeometry(HR, SW, shTop, 0, Math.PI * 2, 0, thW);
  const shellLow = new THREE.SphereGeometry(HR, SW, Math.max(2, SH >> 1), Math.PI / 2 + alpha, Math.PI * 2 - alpha * 2, thW, 0.74 * Math.PI - thW);
  for (const g of [shellTop, shellLow]) { g.scale(1, 1, ZS); g.translate(0, C.y, C.z); }
  const bar = (rb, yb, arc, slot = S.mask) => piece(new THREE.TorusGeometry(rb, 0.0068, BR, BT, arc)
    .rotateX(Math.PI / 2).rotateY(arc / 2 - Math.PI / 2).scale(1, 1, ZS).translate(0, C.y + yb, C.z), slot);
  const vbar = (ang, y0, y1, rb) => {
    const g = new THREE.CylinderGeometry(0.0066, 0.0066, y0 - y1, BR + 1);
    g.translate(Math.sin(ang) * rb, C.y + (y0 + y1) / 2, C.z + Math.cos(ang) * rb * ZS);
    return piece(g, S.mask);
  };
  // stripe: a ribbon over the crown in the YZ plane
  const stripe = (() => {
    const w = 0.017, steps = [6, 10, 20][d];
    const ry = Math.sqrt(HR * HR - w * w) * 1.006, rz = ry * ZS;
    const pos = [], nor = [], idx = [];
    for (let i = 0; i <= steps; i++) {
      const t = 1.31 - (i / steps) * (1.31 + 2.1);
      const y = Math.cos(t), z = Math.sin(t);
      for (const sx of [-1, 1]) {
        pos.push(sx * w, C.y + ry * y, C.z + rz * z);
        const nv = new THREE.Vector3(sx * w / (HR * HR), y / ry, z / rz).normalize();
        nor.push(nv.x, nv.y, nv.z);
      }
      if (i < steps) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return piece(g, S.trim);
  })();
  const logo = (sx, r, off, slot) => {
    const g = new THREE.CircleGeometry(r, [6, 10, 18][d]);
    g.rotateY(sx * Math.PI / 2); g.translate(sx * (HR + off), C.y + 0.008, C.z - 0.012);
    return piece(g, slot);
  };
  const visor = new THREE.SphereGeometry(0.131, [4, 6, 12][d], 1, Math.PI / 2 - 0.72, 1.44, 1.56, 0.34);
  visor.scale(1, 1, ZS); visor.translate(0, C.y, C.z);
  const helmet = merge([
    piece(shellTop, S.helmet), piece(shellLow, S.helmet),
    ellip(0.094, 0.115, 0.1, 0, C.y - 0.035, C.z + 0.022, EW + 2, EH + 1, S.face),
    piece(visor, S.visor),
    bar(0.143, 0.012, 1.75), bar(0.149, -0.035, 2.0), bar(0.149, -0.072, 1.9),
    vbar(0, 0.012, -0.075, 0.15), vbar(0.55, 0.0, -0.075, 0.15), vbar(-0.55, 0.0, -0.075, 0.15),
    stripe,
    logo(-1, 0.044, 0.002, S.trim), logo(1, 0.044, 0.002, S.trim),
    logo(-1, 0.027, 0.004, S.jersey), logo(1, 0.027, 0.004, S.jersey),
    roundedBox(0.06, 0.034, 0.03, 0.012, 1, S.white).translate(0, C.y - 0.105, C.z + 0.112),
  ]);

  const upper = merge([
    ellip(0.08, 0.075, 0.085, 0, -0.03, 0, EW, EH, S.jersey),
    frustum(0.076, 0.071, -0.03, -0.11, R, S.jersey),
    frustum(0.072, 0.07, -0.11, -0.13, R, S.trim),
    frustum(0.067, 0.056, -0.13, -0.3, R, S.sleeve),
    ellip(0.056, 0.038, 0.056, 0, -0.3, 0, EW, EH, S.sleeve),
  ]);
  const fore = merge([
    ellip(0.056, 0.038, 0.056, 0, 0, 0, EW, EH, S.sleeve),
    frustum(0.059, 0.045, 0, -0.21, R, S.sleeve),
    frustum(0.048, 0.047, -0.21, -0.262, R, S.white),
  ]);
  const hand = merge([
    frustum(0.046, 0.043, 0.0, -0.024, R, S.gloves),
    ellip(0.044, 0.054, 0.026, 0, -0.062, 0, EW, EH, S.gloves),
    ellip(0.041, 0.044, 0.024, 0, -0.113, 0.01, EW, EH, S.gloves),
    ellip(0.016, 0.038, 0.017, 0.035, -0.064, 0.017, EW - 1, EH, S.gloves),
  ]);
  const thigh = merge([
    ellip(0.096, 0.06, 0.098, 0, 0, 0, EW, EH, S.pants),
    frustum(0.096, 0.07, 0, -0.43, R, S.pants, 1, 1.05),
    frustum(0.0975, 0.0715, -0.02, -0.41, 3, S.trim, 1, 1.05, Math.PI / 2 - 0.13, 0.26),
    frustum(0.0975, 0.0715, -0.02, -0.41, 3, S.trim, 1, 1.05, Math.PI * 1.5 - 0.13, 0.26),
    ellip(0.07, 0.05, 0.072, 0, -0.43, 0, EW, EH, S.pants),
    ellip(0.062, 0.072, 0.05, 0, -0.42, 0.04, EW, EH, S.pants),            // knee pad
  ]);
  const shin = merge([
    frustum(0.07, 0.064, 0.0, -0.07, R, S.pants),
    frustum(0.064, 0.061, -0.07, -0.2, R, S.socks),
    frustum(0.061, 0.043, -0.2, -0.41, R, S.socks),
    frustum(0.045, 0.05, -0.41, -0.45, R, S.cleats),
    roundedBox(0.096, 0.075, 0.26, 0.032, [1, 2, 3][d], S.cleats).translate(0, -0.465, 0.045),
    roundedBox(0.1, 0.014, 0.265, 0.006, 1, S.dark).translate(0, -0.503, 0.045),
  ]);
  return { torso, helmet, upper, fore, hand, thigh, shin };
}

const PARTS = ['torso', 'helmet', 'upper', 'fore', 'hand', 'thigh', 'shin'];
const PER = { torso: 1, helmet: 1, upper: 2, fore: 2, hand: 2, thigh: 2, shin: 2 };

// Jersey digits atlas: 10 cells side by side. R = number fill, G = outline.
function digitAtlas() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 124px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
  for (let i = 0; i < 10; i++) {
    const cx = (i + 0.5) * 102.4;
    g.save();
    g.translate(cx, 68); g.scale(0.78, 1);
    g.lineJoin = 'round';
    g.strokeStyle = '#00ff00'; g.lineWidth = 16; g.strokeText(String(i), 0, 0);
    g.fillStyle = '#ff0000'; g.fillText(String(i), 0, 0);
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

function shadowTexture(soft) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  gr.addColorStop(0, `rgba(0,0,0,${soft ? 0.5 : 0.7})`);
  gr.addColorStop(soft ? 0.35 : 0.5, `rgba(0,0,0,${soft ? 0.3 : 0.45})`);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

// Standard (PBR) material whose colour, roughness and metalness come from the palette.
function makeMaterial(palette, digits, per) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPal = { value: palette };
    sh.uniforms.uDigits = { value: digits };
    sh.uniforms.uPer = { value: per };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aSlot;
        attribute vec3 aNumUv;
        uniform highp sampler2D uPal;
        uniform int uPer;
        varying vec3 vPal;
        varying vec2 vRM;
        varying vec3 vNumUv;
        varying vec3 vNumFill;
        varying vec3 vNumLine;
        varying vec3 vDigits;
        const float ROUGH[17] = float[17](0.74, 0.62, 0.58, 0.6, 0.2, 0.32, 0.88, 0.55, 0.38, 0.6, 0.6, 0.58, 0.06, 0.55, 0.6, 0.85, 0.7);
        const float METAL[17] = float[17](0.0, 0.0, 0.0, 0.0, 0.08, 0.45, 0.0, 0.0, 0.05, 0.0, 0.0, 0.0, 0.3, 0.0, 0.0, 0.0, 0.0);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        int pl = gl_InstanceID / uPer;
        int sl = int(aSlot + 0.5);
        if (sl == 14) vPal = vec3(0.82);
        else if (sl == 15) vPal = vec3(0.025);
        else if (sl == 16) vPal = texelFetch(uPal, ivec2(2, pl), 0).rgb * 0.5;
        else vPal = texelFetch(uPal, ivec2(sl, pl), 0).rgb;
        vRM = vec2(ROUGH[sl], METAL[sl]);
        vNumUv = aNumUv;
        vNumFill = texelFetch(uPal, ivec2(9, pl), 0).rgb;
        vNumLine = texelFetch(uPal, ivec2(10, pl), 0).rgb;
        vDigits = texelFetch(uPal, ivec2(13, pl), 0).rgb;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uDigits;
        varying vec3 vPal;
        varying vec2 vRM;
        varying vec3 vNumUv;
        varying vec3 vNumFill;
        varying vec3 vNumLine;
        varying vec3 vDigits;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = vPal;
        {
          vec2 nuv = vNumUv.xy;
          float cnt = vDigits.z;
          float inPanel = step(0.9, abs(vNumUv.z)) * step(0.0, nuv.x) * step(nuv.x, 1.0) * step(0.0, nuv.y) * step(nuv.y, 1.0) * step(0.5, cnt);
          float two = step(1.5, cnt);
          float sx = nuv.x * 2.0;
          float lx = mix(sx - 0.5, fract(sx), two);
          float dg = mix(vDigits.y, nuv.x < 0.5 ? vDigits.x : vDigits.y, two);
          float inDigit = step(0.0, lx) * step(lx, 1.0);
          vec2 tc = vec2((dg + clamp(lx, 0.02, 0.98)) / 10.0, nuv.y);
          vec4 t = textureGrad(uDigits, tc, dFdx(vec2(sx / 10.0, nuv.y)), dFdy(vec2(sx / 10.0, nuv.y)));
          float m = inPanel * inDigit;
          diffuseColor.rgb = mix(diffuseColor.rgb, vNumLine, t.g * m);
          diffuseColor.rgb = mix(diffuseColor.rgb, vNumFill, t.r * m);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
  };
  mat.customProgramCacheKey = () => 'gridiron-player-v1';
  return mat;
}

const lum = (hex) => { const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

export class HumanoidRenderer {
  // detail: 0 low, 1 Quest, 2 high. realShadows: the scene has a shadow-casting light.
  constructor(scene, capacity = 80, detail = 1) {
    this.scene = scene;
    this.capacity = capacity;
    this.detail = detail;
    this.pal = new Float32Array(PAL_W * capacity * 4);
    this.palTex = new THREE.DataTexture(this.pal, PAL_W, capacity, THREE.RGBAFormat, THREE.FloatType);
    this.palTex.minFilter = this.palTex.magFilter = THREE.NearestFilter;
    this.palTex.needsUpdate = true;
    this.digits = digitAtlas();
    const geos = buildGeometries(detail);
    this.meshes = {};
    for (const p of PARTS) {
      const m = new THREE.InstancedMesh(geos[p], makeMaterial(this.palTex, this.digits, PER[p]), capacity * PER[p]);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = true;
      scene.add(m);
      this.meshes[p] = m;
    }
    // Contact shadow under each player, plus four soft shadows thrown by the corner light banks.
    const blob = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const shOpts = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, toneMapped: false };
    this.shadows = new THREE.InstancedMesh(blob, new THREE.MeshBasicMaterial({ map: shadowTexture(false), ...shOpts }), capacity);
    this.spread = new THREE.InstancedMesh(blob, new THREE.MeshBasicMaterial({ map: shadowTexture(true), opacity: 0.55, ...shOpts }), capacity * 4);
    for (const m of [this.shadows, this.spread]) { m.frustumCulled = false; m.renderOrder = 1; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.realShadows = false;
    this.slots = new Array(capacity).fill(null);
    this.used = 0;
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) this.hideSlot(i);
    this.updateCounts();
    // scratch
    this.mRoot = new THREE.Matrix4(); this.mA = new THREE.Matrix4(); this.mB = new THREE.Matrix4();
    this.mC = new THREE.Matrix4(); this.mT = new THREE.Matrix4(); this.mR = new THREE.Matrix4();
    this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.e = new THREE.Euler();
    this.col = new THREE.Color();
  }

  // Swap in geometry of another detail level (graphics setting changed).
  setDetail(detail) {
    if (detail === this.detail) return;
    this.detail = detail;
    const geos = buildGeometries(detail);
    for (const p of PARTS) { this.meshes[p].geometry.dispose(); this.meshes[p].geometry = geos[p]; }
  }

  // With a real shadow map the four spread blobs are dropped and the contact shadow shrinks.
  setRealShadows(on) {
    this.realShadows = on;
    this.spread.visible = !on;
    for (const p of PARTS) this.meshes[p].castShadow = on;
  }

  updateCounts() {
    let hi = -1;
    for (let i = 0; i < this.capacity; i++) if (this.slots[i]) hi = i;
    this.used = hi + 1;
    for (const p of PARTS) this.meshes[p].count = this.used * PER[p];
    this.shadows.count = this.used;
    this.spread.count = this.used * 4;
  }

  alloc(owner) {
    const i = this.slots.indexOf(null);
    if (i < 0) return -1;
    this.slots[i] = owner;
    if (i >= this.used) this.updateCounts();
    return i;
  }
  free(i) { if (i >= 0) { this.slots[i] = null; this.hideSlot(i); this.updateCounts(); } }
  freeAll() { for (let i = 0; i < this.capacity; i++) { this.slots[i] = null; this.hideSlot(i); } this.updateCounts(); }

  hideSlot(i) {
    for (const p of PARTS) for (let k = 0; k < PER[p]; k++) this.meshes[p].setMatrixAt(i * PER[p] + k, this.zero);
    this.shadows.setMatrixAt(i, this.zero);
    for (let k = 0; k < 4; k++) this.spread.setMatrixAt(i * 4 + k, this.zero);
  }

  // colors: { jersey, helmet, pants, socks, skin, gloves, trim?, facemask?, cleats?, sleeve?,
  //           numFill?, numLine?, number?, visor? }. Missing gear colours are derived.
  setColors(i, c) {
    const o = i * PAL_W * 4, P = this.pal, col = this.col;
    const put = (k, hex) => { col.set(hex); P[o + k * 4] = col.r; P[o + k * 4 + 1] = col.g; P[o + k * 4 + 2] = col.b; P[o + k * 4 + 3] = 1; };
    const trim = c.trim ?? c.socks ?? 0xffffff;
    put(S.jersey, c.jersey); put(S.trim, trim); put(S.skin, c.skin); put(S.pants, c.pants); put(S.helmet, c.helmet);
    put(S.mask, c.facemask ?? (lum(c.helmet) > 0.55 ? 0x2b2f36 : 0xc4c8ce));
    put(S.socks, c.socks ?? trim); put(S.gloves, c.gloves ?? 0xf2f2f2); put(S.cleats, c.cleats ?? 0x16171a);
    let fill, line;
    if (lum(c.jersey) > 0.62) { fill = lum(trim) < 0.55 ? trim : 0x15171c; line = 0xffffff; } else { fill = 0xffffff; line = lum(trim) < 0.7 ? trim : 0x15171c; }
    put(S.numFill, c.numFill ?? fill); put(S.numLine, c.numLine ?? line);
    put(S.sleeve, c.sleeve ?? c.skin);
    if (c.visor) put(S.visor, 0x0c1016);
    else { col.set(c.skin).multiplyScalar(0.5); P[o + S.visor * 4] = col.r; P[o + S.visor * 4 + 1] = col.g; P[o + S.visor * 4 + 2] = col.b; }
    const n = c.number;
    const d = o + S.digits * 4;
    if (n === undefined || n === null || n < 0) { P[d] = 0; P[d + 1] = 0; P[d + 2] = 0; } else {
      const v = Math.floor(n) % 100;
      P[d] = Math.floor(v / 10); P[d + 1] = v % 10; P[d + 2] = v >= 10 ? 2 : 1;
    }
    this.palTex.needsUpdate = true;
  }

  // pose: {x,y,z,yaw,pitch,roll,scale,width, hip, legL,legR,kneeL,kneeR, armL,armR,armOutL,armOutR,elbowL,elbowR, headYaw, hideHead, hideArms}
  setPose(i, P) {
    const { mRoot, mA, mB, mC, mT, mR, v, q, s, e } = this;
    const sc = P.scale || 1, w = P.width || 1;
    // root: feet point -> yaw -> pitch (lean / fall) -> up to hips
    e.set(P.pitch || 0, P.yaw || 0, P.roll || 0, 'YXZ');
    q.setFromEuler(e);
    v.set(P.x, P.y || 0, P.z);
    s.set(sc * w, sc, sc);
    mRoot.compose(v, q, s);
    const hipY = (P.hip !== undefined ? P.hip : BODY.hip);
    mT.makeTranslation(0, hipY, 0);
    mRoot.multiply(mT);

    const put = (part, k, m) => this.meshes[part].setMatrixAt(i * PER[part] + k, m);
    // torso (bends forward a little extra with P.bend)
    mA.copy(mRoot);
    if (P.bend) { mR.makeRotationX(P.bend); mA.multiply(mR); }
    put('torso', 0, mA);
    const torsoM = mC.copy(mA);
    // helmet
    if (P.hideHead) put('helmet', 0, this.zero);
    else {
      mB.copy(torsoM); mT.makeTranslation(0, BODY.torso + 0.02, 0); mB.multiply(mT);
      if (P.headYaw) { mR.makeRotationY(P.headYaw); mB.multiply(mR); }
      put('helmet', 0, mB);
    }
    // arms
    for (let k = 0; k < 2; k++) {
      const sx = k === 0 ? -1 : 1;
      if (P.hideArms) { put('upper', k, this.zero); put('fore', k, this.zero); put('hand', k, this.zero); continue; }
      const swing = k === 0 ? P.armL : P.armR;
      const out = k === 0 ? (P.armOutL || 0.12) : (P.armOutR || 0.12);
      const elbow = k === 0 ? P.elbowL : P.elbowR;
      mB.copy(torsoM); mT.makeTranslation(sx * BODY.shoulder, BODY.torso - 0.08, 0); mB.multiply(mT);
      e.set(-(swing || 0), 0, sx * out, 'XYZ'); mR.makeRotationFromEuler(e); mB.multiply(mR);
      put('upper', k, mB);
      mT.makeTranslation(0, -BODY.upper, 0); mB.multiply(mT);
      mR.makeRotationX(-(elbow || 0)); mB.multiply(mR);
      put('fore', k, mB);
      mT.makeTranslation(0, -BODY.fore, 0); mB.multiply(mT);
      put('hand', k, mB);
    }
    // legs
    for (let k = 0; k < 2; k++) {
      const sx = k === 0 ? -1 : 1;
      const swing = k === 0 ? P.legL : P.legR;
      const knee = k === 0 ? P.kneeL : P.kneeR;
      mB.copy(mRoot); mT.makeTranslation(sx * BODY.hipW, 0, 0); mB.multiply(mT);
      e.set(-(swing || 0), 0, sx * (P.legOut || 0.03), 'XYZ'); mR.makeRotationFromEuler(e); mB.multiply(mR);
      put('thigh', k, mB);
      mT.makeTranslation(0, -BODY.thigh, 0); mB.multiply(mT);
      mR.makeRotationX(knee || 0); mB.multiply(mR);
      put('shin', k, mB);
    }
    // shadows: shrink and fade as the player leaves the ground
    const lift = Math.min(0.6, (P.y || 0) * 0.5);
    const sh = (P.shadow !== undefined ? P.shadow : 1) * sc * (1 - lift);
    const cs = this.realShadows ? 0.7 : 0.95;
    v.set(P.x, 0.03, P.z); q.identity(); s.set(sh * w * cs, 1, sh * cs);
    mA.compose(v, q, s);
    this.shadows.setMatrixAt(i, mA);
    if (!this.realShadows) {
      // four long faint shadows pointing away from the stadium's corner light banks
      for (let k = 0; k < 4; k++) {
        const ang = Math.PI / 4 + k * Math.PI / 2;
        const dx = Math.sin(ang), dz = Math.cos(ang);
        v.set(P.x + dx * 0.75 * sh, 0.028, P.z + dz * 0.75 * sh);
        q.setFromAxisAngle(this.up || (this.up = new THREE.Vector3(0, 1, 0)), ang);
        s.set(0.6 * sh * w, 1, 1.9 * sh);
        mA.compose(v, q, s);
        this.spread.setMatrixAt(i * 4 + k, mA);
      }
    }
  }

  commit() {
    for (const p of PARTS) this.meshes[p].instanceMatrix.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
    if (!this.realShadows) this.spread.instanceMatrix.needsUpdate = true;
  }
}

// Build a pose object from high-level animation state.
// a: { x, y, z, yaw, speed, phase, mode, t, fall, fallDir, scale, width, lookYaw }
export function animPose(a, out = {}) {
  const sp = Math.min(1, (a.speed || 0) / 8);
  const ph = a.phase || 0;
  out.x = a.x; out.y = a.y || 0; out.z = a.z; out.yaw = a.yaw;
  out.scale = a.scale || 1; out.width = a.width || 1;
  out.roll = 0; out.bend = 0; out.headYaw = a.lookYaw || 0; out.hideHead = !!a.hideHead; out.hideArms = !!a.hideArms;
  out.shadow = 1; out.legOut = 0.03;
  const s = Math.sin(ph), c = Math.cos(ph);
  // default: run cycle scaled by speed
  const legA = 0.25 + sp * 0.75;
  out.legL = s * legA * Math.min(1, sp * 3); out.legR = -out.legL;
  out.kneeL = (0.15 + Math.max(0, -c) * 1.3 * sp) * Math.min(1, sp * 3) + 0.05;
  out.kneeR = (0.15 + Math.max(0, c) * 1.3 * sp) * Math.min(1, sp * 3) + 0.05;
  out.armL = -s * 0.9 * sp; out.armR = s * 0.9 * sp;
  out.elbowL = 0.4 + sp * 1.0; out.elbowR = 0.4 + sp * 1.0;
  out.armOutL = 0.15; out.armOutR = 0.15;
  out.pitch = 0.05 + sp * 0.28;
  out.hip = BODY.hip - sp * 0.04 - Math.abs(s) * 0.03 * sp;

  switch (a.mode) {
    case 'stance': // receivers/defenders ready crouch
      out.pitch = 0.35; out.hip = 0.8; out.kneeL = out.kneeR = 0.7; out.legL = out.legR = 0.35;
      out.armL = out.armR = 0.5; out.elbowL = out.elbowR = 0.6; break;
    case 'threepoint': // linemen
      out.pitch = 1.05; out.hip = 0.68; out.legL = 0.9; out.legR = 0.5; out.kneeL = 1.5; out.kneeR = 1.1;
      out.armR = 1.45; out.elbowR = 0.05; out.armL = 0.8; out.elbowL = 0.8; break;
    case 'block':
      out.pitch = 0.42; out.hip = 0.84;
      out.armL = out.armR = 1.35 + Math.sin(a.t * 9) * 0.08; out.elbowL = out.elbowR = 0.45;
      out.legL = s * 0.35 + 0.25; out.legR = -s * 0.35 + 0.25; out.kneeL = out.kneeR = 0.6; break;
    case 'carry':
      out.armR = 0.3; out.elbowR = 2.1; out.armOutR = 0.05; break;
    case 'catch':
      out.armL = out.armR = 2.5; out.elbowL = out.elbowR = 0.35; out.armOutL = out.armOutR = 0.05; out.pitch = 0.05; break;
    case 'reach':
      out.armL = out.armR = 1.6; out.elbowL = out.elbowR = 0.2; out.armOutL = out.armOutR = 0.1; break;
    case 'dive': // tackle dive
      out.pitch = 1.25; out.hip = 0.75; out.armL = out.armR = 2.8; out.elbowL = out.elbowR = 0.2;
      out.legL = -0.5; out.legR = -0.2; out.kneeL = out.kneeR = 0.4; break;
    case 'fallen': {
      const f = a.fall || 0;
      out.pitch = (a.fallDir || 1) * f * 1.5;
      out.hip = BODY.hip * (1 - f * 0.78);
      out.armL = 2.2 * f; out.armR = 2.0 * f; out.armOutL = out.armOutR = 0.6 * f + 0.1;
      out.legL = -0.1; out.legR = 0.2; out.kneeL = 0.3; out.kneeR = 0.5; out.shadow = 1.4; out.y = 0.14 * f; break;
    }
    case 'celebrate':
      out.armL = out.armR = 2.9 + Math.sin(a.t * 10) * 0.15; out.armOutL = out.armOutR = 0.35; out.elbowL = out.elbowR = 0.2;
      out.y = Math.max(0, Math.sin(a.t * 7)) * 0.35; out.pitch = -0.05; break;
    case 'idle':
      out.armL = out.armR = 0.05; out.elbowL = out.elbowR = 0.25; out.pitch = 0.02 + Math.sin(a.t * 1.3) * 0.01;
      out.legL = out.legR = 0; out.kneeL = out.kneeR = 0.05; out.hip = BODY.hip; out.legOut = 0.06; break;
    case 'handsOnHips':
      out.armL = out.armR = 0.15; out.armOutL = out.armOutR = 0.7; out.elbowL = out.elbowR = 1.6; out.legL = out.legR = 0; out.kneeL = out.kneeR = 0.05; out.hip = BODY.hip; break;
    case 'kick':
      out.legR = 1.4 * Math.sin(Math.min(1, a.t * 3) * Math.PI); out.kneeR = 0.2; out.armL = 1.0; out.armOutL = 0.9; break;
  }
  return out;
}
