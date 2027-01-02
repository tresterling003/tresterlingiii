// The playing field: canvas-painted turf, end zones, goalposts, pylons and the
// broadcast-style line of scrimmage / first-down lines.
import * as THREE from 'three';
import { buildGrass } from './grass.js';
import { YD, FIELD, zOfYard, hex, shade } from '../core/util.js';
import { drawLogo, logoImage } from '../core/logos.js';

const W_YD = 53.333; // field width in yards
const L_YD = 120;    // including end zones

// Tileable grass-fibre detail texture (grey, mean ~0.5), sampled in world space.
function grassDetail() {
  const N = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, N, N);
  const blade = (x, y, len, ang, v) => {
    const dx = Math.sin(ang) * len, dy = -Math.cos(ang) * len;
    g.strokeStyle = `rgb(${v},${v},${v})`;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + dx + ox, y + dy + oy); g.stroke();
    }
  };
  g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    g.lineWidth = 0.8 + Math.random() * 1.2;
    const v = Math.round(70 + Math.random() * 120);
    blade(Math.random() * N, Math.random() * N, 3 + Math.random() * 7, (Math.random() - 0.5) * 1.2, v);
  }
  // rubber infill specks
  for (let i = 0; i < 1400; i++) {
    const v = Math.round(25 + Math.random() * 40);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * N, Math.random() * N, 1.2, 1.2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// A real lawn photo (CC0, ambientCG "Grass 004"), normalised so its average is 0.5 in every
// channel: it adds blades, clumps and yellow tips without changing the field's painted colour.
// Until it loads (or if it fails) a flat grey stands in, which changes nothing.
const GREY = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
GREY.needsUpdate = true;
let grassPhoto = null;
function grassPhotoTex(anis) {
  if (!grassPhoto) {
    grassPhoto = { tex: GREY, users: [] };
    new THREE.TextureLoader().load('assets/tex/turf_grass.jpg', (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = anis;
      grassPhoto.tex = t;
      for (const u of grassPhoto.users) u.value = t;
    });
  }
  return grassPhoto;
}

// Adds world-space grass detail, wet and snow looks to a turf material.
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE.needsUpdate = true;
function turfShader(mat, detailTex, anis) {
  detailTex.anisotropy = anis;
  const photo = grassPhotoTex(anis), uGrass = { value: photo.tex };
  photo.users.push(uGrass);
  mat.userData.turf = {
    uDetail: { value: detailTex }, uGrass, uWet: { value: 0 }, uSnow: { value: 0 },
    // where the stands shade the field (a low sun): a mask over a world rectangle
    uSunMask: { value: WHITE }, uSunRect: { value: new THREE.Vector4(-40, -72, 80, 144) }, uSunOn: { value: 0 },
    uGraze: { value: 0 },
    // sunlight vs sky light on the grass (x direct, y indirect): see Field.setLightBalance
    uLightBal: { value: new THREE.Vector2(1, 1) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.turf);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurfW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTurfW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurfW;\nuniform sampler2D uDetail;\nuniform sampler2D uGrass;\nuniform float uWet;\nuniform float uSnow;\nuniform sampler2D uSunMask;\nuniform vec4 uSunRect;\nuniform float uSunOn;\nuniform float uGraze;\nuniform vec2 uLightBal;\nfloat turfD;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          // real grass: the lawn photo at blade scale (a 1.25 m tile), again larger and turned to
          // break up the repeat, then soft patches from the fibre texture
          vec3 g1 = texture2D(uGrass, vTurfW.xz * 0.8).rgb * 2.0;
          vec3 g2 = texture2D(uGrass, vTurfW.zx * vec2(0.21, 0.19) + 0.31).rgb * 2.0;
          float d2 = texture2D(uDetail, vTurfW.zx * 0.11 + 0.37).r;
          float d3 = texture2D(uDetail, vTurfW.xz * 0.023 + 0.71).r;
          float dist = length(vTurfW - cameraPosition);
          float near = 1.0 - smoothstep(40.0, 120.0, dist);
          vec3 f = mix(vec3(1.0), g1, 0.95 * near) * mix(vec3(1.0), g2, 0.4) * (0.86 + 0.28 * d2) * (0.9 + 0.2 * d3);
          float d1 = clamp(dot(g1, vec3(0.3, 0.5, 0.2)) * 0.5, 0.0, 1.0);
          turfD = d1;
          diffuseColor.rgb *= f;
          diffuseColor.rgb *= 1.0 - uWet * 0.18;
          float snow = uSnow * smoothstep(0.35, 0.65, d2 * 0.6 + d3 * 0.7 - 0.15);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.88, 0.92), snow);
          // grass seen at a low angle looks paler and a little yellow (blade sides catch the light)
          vec3 vdir = normalize(cameraPosition - vTurfW);
          float graze = pow(1.0 - clamp(vdir.y, 0.0, 1.0), 5.0) * uGraze;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22, 1.2, 1.0) + vec3(0.012, 0.014, 0.0), graze);
          // mowed stripes: each 5-yard band's blades lean the other way, so a band looks light or
          // dark depending on which way you look along the field (strongest looking downfield)
          {
            float band = floor((vTurfW.z + ${FIELD.backZ.toFixed(3)}) / ${(5 * YD).toFixed(4)});
            float lean = mod(band, 2.0) < 0.5 ? 1.0 : -1.0;
            vec2 vh = vdir.xz / max(length(vdir.xz), 1e-4);
            float inPlay = 1.0 - step(${FIELD.goalZ.toFixed(3)}, abs(vTurfW.z));
            diffuseColor.rgb *= 1.0 + 0.11 * lean * vh.y * inPlay * (0.6 + 0.4 * (1.0 - clamp(vdir.y * 2.0, 0.0, 1.0)));
          }
          // the stands' shadow (open-air games with a low sun): only sky light reaches it
          float lit = texture2D(uSunMask, (vTurfW.xz - uSunRect.xy) / uSunRect.zw).r;
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.42, 0.52, 0.66), vec3(1.0), lit), uSunOn);
        }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.directDiffuse *= uLightBal.x; reflectedLight.indirectDiffuse *= uLightBal.y;`);
    if (sh.fragmentShader.includes('#include <roughnessmap_fragment>')) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.85 + 0.3 * turfD) - uWet * 0.45, 0.12, 1.0);`);
    }
  };
  mat.customProgramCacheKey = () => 'turf-' + (mat.isMeshStandardMaterial ? 's' : 'l');
  return mat;
}

function drawField(home, away, size) {
  const cw = size, ch = size / 2;
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d');
  // canvas x = along field length (yards 0..120 from the far/-Z end line), y = across (0..53.3)
  const px = cw / L_YD, py = ch / W_YD;
  const X = (yd) => yd * px, Y = (yd) => yd * py;

  // Mowed stripes every 5 yards, each shading slightly toward its edges like real cut grass.
  for (let i = 0; i < 24; i++) {
    const x0 = X(i * 5), x1 = X(i * 5 + 5);
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    // natural, sun-bleached grass rather than paint-green, with clear mow stripes
    const a = i % 2 ? [0x42, 0x5a, 0x30] : [0x50, 0x6a, 0x3a];
    const c = (k) => `rgb(${Math.round(a[0] * k)},${Math.round(a[1] * k)},${Math.round(a[2] * k)})`;
    gr.addColorStop(0, c(0.96)); gr.addColorStop(0.5, c(1.03)); gr.addColorStop(1, c(0.96));
    g.fillStyle = gr;
    g.fillRect(x0, 0, x1 - x0 + 1, ch);
  }
  // Large soft patches and wear between the hashes (lighter, slightly yellow)
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * cw, y = Math.random() * ch, r = (0.8 + Math.random() * 3.5) * px;
    const light = Math.random() < 0.5;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, light ? 'rgba(160,190,90,0.07)' : 'rgba(10,40,10,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 90; i++) {
    const x = X(15 + Math.random() * 90), y = Y(20 + Math.random() * 13.3), r = (1 + Math.random() * 2.5) * px;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(150,160,90,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine speckle
  const img = g.getImageData(0, 0, cw, ch);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 12;
    d[i] += n * 0.6; d[i + 1] += n; d[i + 2] += n * 0.5;
  }
  g.putImageData(img, 0, 0);

  // End zones (canvas x 0..10 is the opponent's end zone at -Z, 110..120 is ours at +Z)
  const ez = (x0, team, flip, text = team.name) => {
    g.fillStyle = hex(shade(team.primary, 0.85));
    g.fillRect(X(x0), 0, X(10), ch);
    // diagonal pattern
    g.save();
    g.beginPath(); g.rect(X(x0), 0, X(10), ch); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = X(0.7);
    for (let k = -60; k < 60; k += 2.5) { g.beginPath(); g.moveTo(X(x0 + k), 0); g.lineTo(X(x0 + k + 30), ch); g.stroke(); }
    g.restore();
    g.save();
    g.translate(X(x0 + 5), ch / 2);
    g.rotate(flip ? -Math.PI / 2 : Math.PI / 2);
    g.font = `900 ${Math.round(Y(7.2))}px Impact, "Arial Black", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = Y(0.9);
    g.strokeStyle = hex(team.secondary);
    g.fillStyle = '#ffffff';
    const label = text.toUpperCase();
    const fit = Math.min(1, Y(44) / g.measureText(label).width); // long school names fit the width
    g.scale(fit, 1);
    g.strokeText(label, 0, 0);
    g.fillText(label, 0, 0);
    g.restore();
  };
  // high schools: the town at one end, the mascot at the other
  ez(0, home, false, home.hs ? home.city : home.name);
  ez(110, home, true);

  g.globalAlpha = 0.93;
  g.fillStyle = '#f6f6f2';
  // Boundary (6 ft wide, outside the field) is drawn on the apron mesh; here draw
  // goal lines, yard lines, hashes.
  const line = (x, w) => g.fillRect(X(x) - X(w) / 2, 0, X(w), ch);
  for (let yd = 10; yd <= 110; yd += 5) line(yd, yd === 10 || yd === 110 ? 0.22 : 0.12);
  // Hash marks every yard: sidelines and inbound (NFL-style: 70'9" from each sideline)
  const hashIn = 70.75 / 3;
  for (let yd = 11; yd < 110; yd++) {
    if (yd % 5 === 0) continue;
    const w = X(0.11);
    g.fillRect(X(yd) - w / 2, Y(0.4), w, Y(0.67));
    g.fillRect(X(yd) - w / 2, ch - Y(1.07), w, Y(0.67));
    g.fillRect(X(yd) - w / 2, Y(hashIn) - Y(0.67), w, Y(0.67));
    g.fillRect(X(yd) - w / 2, ch - Y(hashIn), w, Y(0.67));
  }
  // Two-point marks
  g.fillRect(X(12) - X(0.05), ch / 2 - Y(0.5), X(0.11), Y(1));
  g.fillRect(X(108) - X(0.05), ch / 2 - Y(0.5), X(0.11), Y(1));

  // Yard numbers, 12 yards from sideline, 2 yards tall, facing each sideline
  g.font = `900 ${Math.round(Y(2.05))}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let n = 10; n <= 90; n += 10) {
    const label = String(n <= 50 ? n : 100 - n);
    const cx = X(10 + n);
    for (const side of [0, 1]) {
      g.save();
      const cy = side === 0 ? Y(12 - 1) : ch - Y(12 - 1);
      g.translate(cx, cy);
      if (side === 0) g.rotate(Math.PI);
      g.fillStyle = '#f4f4f4';
      g.fillText(label[0] + '  ' + (label[1] || ''), 0, 0);
      // direction arrow toward nearer goal
      if (n !== 50) {
        const toLeft = n < 50; // nearer the -Z end (canvas left)
        const dir = (side === 0 ? -1 : 1) * (toLeft ? -1 : 1);
        g.beginPath();
        const ax = dir * X(2.6);
        g.moveTo(ax + dir * X(0.6), -Y(0.4));
        g.lineTo(ax + dir * X(0.6), Y(0.4));
        g.lineTo(ax + dir * X(1.3), 0);
        g.closePath(); g.fill();
      }
      g.restore();
    }
  }

  g.globalAlpha = 1;
  // League marks at both 25-yard lines (pro fields)
  for (const yd of home.hs ? [] : [35, 85]) {
    g.save();
    g.translate(X(yd), ch / 2);
    g.rotate(-Math.PI / 2);
    const rr = Y(1.15);
    g.globalAlpha = 0.82;
    g.fillStyle = '#f6f6f2'; g.beginPath(); g.arc(0, 0, rr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#13294b'; g.beginPath(); g.arc(0, 0, rr * 0.86, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f6f6f2';
    g.font = `900 ${Math.round(rr * 0.8)}px Impact, "Arial Black", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('PGL', 0, rr * 0.05);
    g.restore();
  }
  // Midfield emblem
  g.save();
  g.translate(X(60), ch / 2);
  g.rotate(-Math.PI / 2);
  const r = Y(5.2);
  if (logoImage(home)) {
    // the school's logo (from its team card) painted on the grass
    g.globalAlpha = 0.94;
    drawLogo(g, home, 0, 0, r * 2.5);
    g.globalAlpha = 1;
    g.restore();
    return cv;
  }
  g.fillStyle = hex(home.secondary);
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = hex(home.primary);
  g.beginPath(); g.arc(0, 0, r * 0.84, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.font = `900 ${Math.round(r * 0.9)}px Impact, "Arial Black", sans-serif`;
  g.fillText(home.id, 0, r * 0.05);
  g.restore();

  return cv;
}

export class Field {
  constructor(scene, home, away, gfx, renderer) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.gfx = gfx;
    this.anis = renderer ? renderer.capabilities.getMaxAnisotropy() : 8;
    this.turfMats = [];
    this.build(home, away);
  }

  build(home, away) {
    const gfx = this.gfx;
    const tex = new THREE.CanvasTexture(drawField(home, away, gfx.fieldTex));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.anis;
    this.fieldTex = tex;
    const detail = grassDetail();
    const turfMat = (opts) => {
      const m = gfx.turfPBR ? new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, envMapIntensity: 0.5, ...opts }) : new THREE.MeshLambertMaterial(opts);
      if (gfx.turfDetail) turfShader(m, detail, this.anis);
      this.turfMats.push(m);
      return m;
    };
    const L = L_YD * YD, W = W_YD * YD;
    const geo = new THREE.PlaneGeometry(L, W);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI / 2); // length along Z
    // Canvas left (u=0) must be the -Z end (opponent end zone).
    const uv = geo.attributes.uv;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i), x = pos.getX(i);
      uv.setXY(i, (z + L / 2) / L, (x + W / 2) / W);
    }
    this.turf = new THREE.Mesh(geo, turfMat({ map: tex }));
    this.turf.receiveShadow = true;
    this.turf.position.y = 0.01;
    // Ground layers are a few mm apart, far below depth-buffer precision at range (worse in VR),
    // so they are drawn in a fixed order instead: apron, border, strips, then turf (which writes depth).
    this.turf.renderOrder = -3;
    this.group.add(this.turf);
    // GPU-instanced blades over the turf near you (world/grass.js)
    this.grass = buildGrass(gfx, tex, L, W);
    if (this.grass) this.group.add(this.grass);

    // Apron + boundary stripe + team-colour sideline area
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 30, L + 22).rotateX(-Math.PI / 2),
      turfMat({ color: 0x435a32, depthWrite: false }));
    apron.renderOrder = -6;
    apron.receiveShadow = true;
    this.group.add(apron);
    // the team-colour surround, painted on the grass out to the wall (the benches stand on it)
    {
      const ox = (W + 30) / 2, oz = (L + 22) / 2, ix = W / 2 + 8, iz = L / 2 + 3.2;
      const sh = new THREE.Shape([new THREE.Vector2(-ox, -oz), new THREE.Vector2(ox, -oz), new THREE.Vector2(ox, oz), new THREE.Vector2(-ox, oz)]);
      sh.holes.push(new THREE.Path([new THREE.Vector2(-ix, -iz), new THREE.Vector2(-ix, iz), new THREE.Vector2(ix, iz), new THREE.Vector2(ix, -iz)]));
      const surround = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), turfMat({ color: shade(home.primary, 0.62), depthWrite: false }));
      surround.position.y = 0.003;
      surround.renderOrder = -5.5;
      this.group.add(surround);
    }
    const border = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 3.66, L + 3.66).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0xe6e6e2, depthWrite: false }));
    border.position.y = 0.005;
    border.receiveShadow = true;
    border.renderOrder = -5;
    this.group.add(border);
    // Coaching box strips along the sidelines (between the 25s)
    const boxMat = new THREE.MeshLambertMaterial({ color: shade(home.primary, 0.7), depthWrite: false });
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(5, 50 * YD).rotateX(-Math.PI / 2), boxMat);
      strip.position.set(sx * (W / 2 + 4.6), 0.006, 0);
      strip.renderOrder = -4;
      this.group.add(strip);
    }

    // Goalposts at both end lines
    const yellow = new THREE.MeshStandardMaterial({ color: 0xffcf00, roughness: 0.35, metalness: 0.1, emissive: 0x1a1500 });
    const pad = new THREE.MeshStandardMaterial({ color: home.primary, roughness: 0.6 });
    const postGroup = new THREE.Group();
    const mkPost = (z, s) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 3.05, 16), yellow);
      base.position.set(0, 1.52, z + s * 1.8);
      const padding = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.0, 20), pad);
      padding.position.set(0, 1.0, z + s * 1.8);
      g.add(padding);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.8, 8), yellow);
      neck.rotation.x = Math.PI / 2; neck.position.set(0, 3.05, z + s * 0.9);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.64, 8), yellow);
      bar.rotation.z = Math.PI / 2; bar.position.set(0, 3.05, z);
      g.add(base, neck, bar);
      for (const ux of [-2.82, 2.82]) {
        const up = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 10.7, 8), yellow);
        up.position.set(ux, 3.05 + 5.35, z);
        g.add(up);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.1), new THREE.MeshBasicMaterial({ color: 0xff3d00, side: THREE.DoubleSide }));
        flag.position.set(ux, 14.2, z);
        g.add(flag);
      }
      postGroup.add(g);
    };
    mkPost(-FIELD.backZ, -1);
    mkPost(FIELD.backZ, 1);
    this.group.add(postGroup);
    this.uprights = { halfWidth: 2.82, bar: 3.05, z: FIELD.backZ };

    // Pylons
    const pylonGeo = new THREE.BoxGeometry(0.1, 0.46, 0.1);
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0x401800, roughness: 0.5 });
    const pyl = new THREE.InstancedMesh(pylonGeo, pylonMat, 8);
    let k = 0;
    const m = new THREE.Matrix4();
    for (const z of [FIELD.goalZ, FIELD.backZ, -FIELD.goalZ, -FIELD.backZ]) {
      for (const x of [-FIELD.halfWidth - 0.05, FIELD.halfWidth + 0.05]) {
        m.makeTranslation(x, 0.23, z);
        pyl.setMatrixAt(k++, m);
      }
    }
    this.group.add(pyl);

    // Broadcast lines: blue line of scrimmage, yellow line to gain
    const lineGeo = new THREE.PlaneGeometry(W, 0.16).rotateX(-Math.PI / 2);
    const lineOpts = { toneMapped: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 };
    this.losLine = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0x2f7bff, opacity: 0.85, ...lineOpts }));
    this.fdLine = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0xffe600, opacity: 0.9, ...lineOpts }));
    this.losLine.position.y = this.fdLine.position.y = 0.025;
    this.losLine.renderOrder = this.fdLine.renderOrder = 2;
    this.group.add(this.losLine, this.fdLine);
    this.setLines(25, 35, true);
  }

  setLines(losYard, fdYard, show) {
    this.losLine.visible = show;
    this.fdLine.visible = show && fdYard < 100;
    this.losLine.position.z = zOfYard(losYard);
    this.fdLine.position.z = zOfYard(Math.min(100, fdYard));
  }

  // Rain makes the turf darker and glossy; snow dusts it white.
  setWeather(mode) {
    for (const m of this.turfMats) {
      const u = m.userData.turf;
      if (!u) continue;
      u.uWet.value = mode === 'rain' ? 1 : 0;
      u.uSnow.value = mode === 'snow' ? 0.55 : 0;
      u.uGraze.value = mode === 'day' || mode === 'sunset' ? 1 : mode === 'night' ? 0.55 : 0.3;
    }
    if (this.grass) this.grass.visible = mode !== 'snow'; // under the snow
    this.weatherMode = mode;
  }

  // Sunlight vs sky light on the grass. With real (mapped) shadows on a sunny day the sun is
  // stronger and the sky fill weaker, so shadows on the grass are as deep as in the sun.
  setLightBalance(direct, indirect) {
    for (const m of this.turfMats) if (m.userData.turf) m.userData.turf.uLightBal.value.set(direct, indirect);
  }

  // m: { tex, rect } from Stadium.sunMask(), or null (no shade from the stands)
  setSunMask(m) {
    this.sunMaskData = m;
    if (this.grass) this.grass.setSunMask(m);
    for (const mat of this.turfMats) {
      const u = mat.userData.turf;
      if (!u) continue;
      u.uSunMask.value = m ? m.tex : WHITE;
      u.uSunOn.value = m ? 1 : 0;
      if (m) u.uSunRect.value.set(...m.rect);
    }
  }

  repaint(home, away) {
    this.group.clear();
    if (this.grass) { this.grass.geometry.dispose(); this.grass.material.dispose(); }
    this.fieldTex && this.fieldTex.dispose();
    this.turfMats = [];
    this.build(home, away);
    if (this.weatherMode) this.setWeather(this.weatherMode);
    if (this.sunMaskData) this.setSunMask(this.sunMaskData);
  }
}
