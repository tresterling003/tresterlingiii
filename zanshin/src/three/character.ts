import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Look } from '../types';
import { Animator, BI, BONES, NB, type BoneName, type LocoParams } from './anim';
import { gradientMap, makeCanvasTexture, outlineMaterial } from './toon';

type Part = { geo: THREE.BufferGeometry; bone: BoneName; color: THREE.ColorRepresentation };

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();

function place(g: THREE.BufferGeometry, pos: THREE.Vector3Tuple, rot: THREE.Vector3Tuple = [0, 0, 0], scale: THREE.Vector3Tuple = [1, 1, 1]) {
  tmpE.set(rot[0], rot[1], rot[2]);
  tmpQ.setFromEuler(tmpE);
  tmpM.compose(tmpP.set(...pos), tmpQ, tmpS.set(...scale));
  g.applyMatrix4(tmpM);
  return g;
}

interface BindInfo { pos: THREE.Vector3; parent: BoneName | null }

function bindLayout(bw: number): Record<BoneName, BindInfo> {
  const L: Partial<Record<BoneName, [BoneName | null, THREE.Vector3Tuple]>> = {
    hips: [null, [0, 0.98, 0]],
    spine: ['hips', [0, 0.1, 0]],
    chest: ['spine', [0, 0.2, 0]],
    neck: ['chest', [0, 0.24, 0]],
    head: ['neck', [0, 0.08, 0]],
    armL: ['chest', [0.19 * bw, 0.19, 0]],
    foreL: ['armL', [0, -0.27, 0]],
    handL: ['foreL', [0, -0.25, 0]],
    armR: ['chest', [-0.19 * bw, 0.19, 0]],
    foreR: ['armR', [0, -0.27, 0]],
    handR: ['foreR', [0, -0.25, 0]],
    thighL: ['hips', [0.095 * bw, -0.04, 0]],
    shinL: ['thighL', [0, -0.42, 0]],
    footL: ['shinL', [0, -0.42, 0]],
    thighR: ['hips', [-0.095 * bw, -0.04, 0]],
    shinR: ['thighR', [0, -0.42, 0]],
    footR: ['shinR', [0, -0.42, 0]],
    scarf0: ['chest', [0, 0.19, -0.1]],
    scarf1: ['scarf0', [0, 0, -0.16]],
    scarf2: ['scarf1', [0, 0, -0.16]],
    scarf3: ['scarf2', [0, 0, -0.16]],
    coatB: ['hips', [0, 0.04, -0.12]],
    coatL: ['hips', [0.11 * bw, 0.04, 0.07]],
    coatR: ['hips', [-0.11 * bw, 0.04, 0.07]],
    hair0: ['head', [0, 0.17, -0.13]],
    hair1: ['hair0', [0, -0.22, 0]],
  };
  const out = {} as Record<BoneName, BindInfo>;
  for (const b of BONES) {
    const [parent, off] = L[b]!;
    const pos = new THREE.Vector3(...off);
    if (parent) pos.add(out[parent].pos);
    out[b] = { pos, parent };
  }
  return out;
}

function capsule(r: number, len: number, seg = 8) {
  return new THREE.CapsuleGeometry(r, len, 3, seg);
}
function sphere(r: number, w = 12, h = 10) {
  return new THREE.SphereGeometry(r, w, h);
}
function cone(r: number, h: number, seg = 6) {
  return new THREE.ConeGeometry(r, h, seg);
}
function cyl(rt: number, rb: number, h: number, seg = 10, open = false) {
  return new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
}
function box(w: number, h: number, d: number) {
  return new THREE.BoxGeometry(w, h, d);
}

/** Builds the body parts for a look; all positions are in bind-pose model space. */
function buildParts(look: Look, B: Record<BoneName, BindInfo>, bw: number, headR: number): Part[] {
  const parts: Part[] = [];
  const add = (geo: THREE.BufferGeometry, bone: BoneName, color: THREE.ColorRepresentation) => parts.push({ geo, bone, color });
  const at = (b: BoneName, x = 0, y = 0, z = 0): THREE.Vector3Tuple => [B[b].pos.x + x, B[b].pos.y + y, B[b].pos.z + z];
  const thick = [0.85, 1, 1.25][look.build] ?? 1;
  const skin = look.skin;
  const top = look.coat ? look.outfit2 : look.outfit;
  const pants = look.outfit2;
  const dark = '#18161e';

  // torso
  add(place(sphere(0.16, 12, 8), at('hips', 0, 0.01, 0), [0, 0, 0], [bw * 1.0, 0.75, 0.82]), 'hips', pants);
  add(place(cyl(0.15 * bw, 0.155 * bw, 0.06, 14), at('hips', 0, 0.06, 0), [0, 0, 0], [1, 1, 0.78]), 'hips', look.accent);
  add(place(box(0.1, 0.08, 0.06), at('hips', 0, 0.06, -0.12)), 'hips', '#5a4632'); // back pouch
  add(place(capsule(0.12 * bw, 0.1), at('spine', 0, 0.07, 0), [0, 0, 0], [1.05, 1, 0.78 * thick]), 'spine', top);
  add(place(sphere(0.18, 14, 10), at('chest', 0, 0.06, 0), [0, 0, 0], [bw * 1.08, 0.9, 0.72 * thick]), 'chest', top);
  // flak-vest panels / coat lapels
  add(place(box(0.13 * bw, 0.2, 0.04), at('chest', 0.075 * bw, 0.04, 0.11 * thick), [0.08, 0, -0.06]), 'chest', look.coat ? look.outfit : look.outfit2);
  add(place(box(0.13 * bw, 0.2, 0.04), at('chest', -0.075 * bw, 0.04, 0.11 * thick), [0.08, 0, 0.06]), 'chest', look.coat ? look.outfit : look.outfit2);
  add(place(new THREE.TorusGeometry(0.085, 0.03, 6, 14), at('chest', 0, 0.2, 0), [Math.PI / 2, 0, 0], [1, 0.85, 1]), 'chest', look.coat ? look.outfit : look.accent);
  // neck & head
  add(place(cyl(0.05, 0.058, 0.12), at('neck', 0, 0.02, 0)), 'neck', skin);
  add(place(sphere(headR, 16, 12), at('head', 0, headR * 0.82, 0.005), [0, 0, 0], [0.93, 1.02, 0.98]), 'head', skin);
  add(place(sphere(headR * 0.55, 10, 8), at('head', 0, headR * 0.35, 0.05), [0, 0, 0], [0.92, 0.8, 1]), 'head', skin); // jaw
  add(place(sphere(0.035, 6, 6), at('head', headR * 0.92, headR * 0.8, 0)), 'head', skin);
  add(place(sphere(0.035, 6, 6), at('head', -headR * 0.92, headR * 0.8, 0)), 'head', skin);

  // arms
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1;
    const arm = ('arm' + side) as BoneName, fore = ('fore' + side) as BoneName, hand = ('hand' + side) as BoneName;
    add(place(sphere(0.075 * thick, 8, 6), at(arm, 0, -0.01, 0), [0, 0, 0], [1, 0.9, 1]), arm, look.coat ? look.outfit : top);
    add(place(capsule(0.052 * thick, 0.2), at(arm, 0, -0.135, 0)), arm, look.coat ? look.outfit : top);
    add(place(capsule(0.047 * thick, 0.18), at(fore, 0, -0.12, 0)), fore, look.coat ? look.outfit : skin);
    add(place(cyl(0.054 * thick, 0.05 * thick, 0.1), at(fore, 0, -0.17, 0)), fore, '#e8e4dc'); // wrist wraps
    add(place(sphere(0.052, 8, 6), at(hand, 0, -0.045, 0.005), [0, 0, 0], [0.9, 1.1, 0.85]), hand, skin);
    void s;
  }
  // legs
  for (const side of ['L', 'R'] as const) {
    const thigh = ('thigh' + side) as BoneName, shin = ('shin' + side) as BoneName, foot = ('foot' + side) as BoneName;
    add(place(capsule(0.075 * thick, 0.3), at(thigh, 0, -0.2, 0)), thigh, pants);
    add(place(capsule(0.06 * thick, 0.3), at(shin, 0, -0.2, 0)), shin, pants);
    add(place(cyl(0.066 * thick, 0.058 * thick, 0.16), at(shin, 0, -0.3, 0)), shin, '#e8e4dc'); // leg wraps
    add(place(sphere(0.06, 8, 6), at(foot, 0, -0.02, 0.05), [0, 0, 0], [0.9, 0.7, 1.7]), foot, dark);
  }
  // kunai holster on the right thigh
  add(place(box(0.07, 0.11, 0.05), at('thighR', -0.07, -0.16, 0.02)), 'thighR', '#3a3a44');

  // ---- hair ----
  const hc = look.hairColor;
  const hy = headR * 0.82;
  // hair cap: top dome + back of the head (leaves the face clear)
  add(place(new THREE.SphereGeometry(headR * 1.07, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), at('head', 0, hy + 0.012, -0.01), [0, 0, 0], [0.98, 1, 1.02]), 'head', hc);
  add(place(new THREE.SphereGeometry(headR * 1.06, 12, 10, Math.PI * 0.92, Math.PI * 1.16, Math.PI * 0.12, Math.PI * 0.62), at('head', 0, hy + 0.005, -0.012), [0, 0, 0], [0.99, 1, 1.02]), 'head', hc);
  const spike = (bone: BoneName, x: number, y: number, z: number, rx: number, rz: number, r: number, h: number) =>
    add(place(cone(r, h, 5), at(bone, x, y, z), [rx, 0, rz]), bone, hc);
  switch (look.hairStyle) {
    case 0: // spiky
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 1.6 - Math.PI * 0.8;
        spike('head', Math.sin(a) * 0.09, hy + 0.1 + Math.cos(a) * 0.02, -0.04 - Math.cos(a) * 0.05, -0.9 - Math.cos(a) * 0.3, -Math.sin(a) * 0.9, 0.06, 0.2);
      }
      spike('head', 0, hy + 0.16, 0.02, -0.4, 0, 0.06, 0.18);
      for (let i = 0; i < 4; i++) spike('head', -0.09 + i * 0.06, hy + 0.06, 0.12, 0.6 + (i % 2) * 0.2, 0, 0.035, 0.12); // bangs
      break;
    case 1: // ponytail
      for (let i = 0; i < 5; i++) spike('head', -0.1 + i * 0.05, hy + 0.06, 0.13, 0.7, (i - 2) * 0.12, 0.03, 0.13);
      add(place(sphere(0.045, 8, 6), at('hair0', 0, 0, 0)), 'hair0', look.accent);
      add(place(cone(0.07, 0.3, 7), at('hair0', 0, -0.12, 0), [Math.PI, 0, 0]), 'hair0', hc);
      add(place(cone(0.05, 0.28, 7), at('hair1', 0, -0.12, 0), [Math.PI, 0, 0]), 'hair1', hc);
      break;
    case 2: // messy
      for (let i = 0; i < 14; i++) {
        const a = i * 2.39996;
        const rr = 0.06 + (i % 3) * 0.02;
        spike('head', Math.cos(a) * rr, hy + 0.1 - (i % 4) * 0.015, Math.sin(a) * rr - 0.02, Math.sin(a) * 1.2, -Math.cos(a) * 1.2, 0.04, 0.14);
      }
      for (let i = 0; i < 5; i++) spike('head', -0.1 + i * 0.05, hy + 0.05, 0.13, 0.8, (i - 2) * 0.2, 0.03, 0.14);
      break;
    case 3: // top knot
      add(place(sphere(0.07, 10, 8), at('head', 0, hy + 0.2, -0.04)), 'head', hc);
      add(place(cyl(0.035, 0.04, 0.05), at('head', 0, hy + 0.14, -0.03)), 'head', look.accent);
      for (let i = 0; i < 4; i++) spike('head', -0.08 + i * 0.055, hy + 0.06, 0.13, 0.9, 0, 0.03, 0.1);
      break;
    case 4: // long flowing
      for (let i = 0; i < 6; i++) spike('head', -0.12 + i * 0.048, hy + 0.04, 0.13, 0.65, (i - 2.5) * 0.12, 0.032, 0.17);
      add(place(box(0.26, 0.3, 0.05), at('hair0', 0, -0.1, -0.01)), 'hair0', hc);
      add(place(box(0.24, 0.3, 0.045), at('hair1', 0, -0.13, -0.01)), 'hair1', hc);
      add(place(cone(0.12, 0.12, 6), at('hair1', 0, -0.32, -0.01), [Math.PI, 0, 0], [1, 1, 0.4]), 'hair1', hc);
      spike('head', 0.15, hy - 0.08, 0.02, 0.1, 0.2, 0.035, 0.24);
      spike('head', -0.15, hy - 0.08, 0.02, 0.1, -0.2, 0.035, 0.24);
      break;
  }
  // ---- headband ----
  if (look.headband) {
    add(place(cyl(headR * 1.1, headR * 1.1, 0.05, 16, true), at('head', 0, hy + 0.05, -0.005), [0.12, 0, 0], [0.96, 1, 1.02]), 'head', '#20203a');
    add(place(box(0.13, 0.05, 0.02), at('head', 0, hy + 0.055, headR * 1.08)), 'head', '#c9d0da');
    add(place(box(0.03, 0.2, 0.012), at('head', 0.03, hy - 0.04, -headR * 1.05), [0.3, 0, 0.25]), 'head', '#20203a');
    add(place(box(0.03, 0.18, 0.012), at('head', -0.03, hy - 0.04, -headR * 1.05), [0.3, 0, -0.3]), 'head', '#20203a');
  }
  // ---- cloth mask (lower face) ----
  if (look.mask === 'cloth') {
    const g = new THREE.SphereGeometry(headR * 1.03, 14, 8, Math.PI * 0.05, Math.PI * 0.9, Math.PI * 0.55, Math.PI * 0.35);
    add(place(g, at('head', 0, hy, 0), [0, 0, 0], [0.95, 1, 1]), 'head', '#22222c');
  }
  // ---- scarf ----
  if (look.scarf) {
    add(place(new THREE.TorusGeometry(0.095, 0.045, 7, 14), at('chest', 0, 0.23, 0), [Math.PI / 2, 0, 0]), 'chest', look.accent);
    for (let i = 0; i < 4; i++) {
      const b = ('scarf' + i) as BoneName;
      add(place(box(0.13 - i * 0.012, 0.022, 0.17), at(b, 0, 0, -0.08)), b, look.accent);
    }
  }
  // ---- coat tails ----
  if (look.coat) {
    add(place(box(0.32 * bw, 0.58, 0.03), at('coatB', 0, -0.3, 0)), 'coatB', look.outfit);
    add(place(box(0.14 * bw, 0.55, 0.03), at('coatL', 0, -0.29, 0)), 'coatL', look.outfit);
    add(place(box(0.14 * bw, 0.55, 0.03), at('coatR', 0, -0.29, 0)), 'coatR', look.outfit);
    add(place(box(0.32 * bw, 0.04, 0.035), at('coatB', 0, -0.58, 0)), 'coatB', look.accent);
  }
  return parts;
}

function bakeColors(parts: Part[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  for (const p of parts) {
    let g = p.geo;
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    c.set(p.color as THREE.ColorRepresentation);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const bi = BI[p.bone];
    for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false)!;
  for (const g of geos) g.dispose();
  return merged;
}

// ---------------- face & masks ----------------
function faceTexture(look: Look): THREE.Texture {
  return makeCanvasTexture(256, 128, (g) => {
    g.clearRect(0, 0, 256, 128);
    const eye = (cx: number, flip: number) => {
      g.save();
      g.translate(cx, 58);
      g.scale(flip, 1);
      // upper lash line
      g.fillStyle = '#121018';
      g.beginPath();
      g.moveTo(-26, -6);
      g.quadraticCurveTo(-4, -26, 24, -14);
      g.lineTo(26, -8);
      g.quadraticCurveTo(0, -18, -24, -1);
      g.fill();
      // sclera
      g.fillStyle = '#fff';
      g.beginPath();
      g.ellipse(0, 6, 20, 17, 0, 0, Math.PI * 2);
      g.fill();
      // iris
      const grd = g.createLinearGradient(0, -10, 0, 24);
      grd.addColorStop(0, '#111');
      grd.addColorStop(0.45, look.eyes);
      grd.addColorStop(1, '#fff');
      g.fillStyle = grd;
      g.beginPath();
      g.ellipse(2, 6, 12, 16, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0a0a10';
      g.beginPath();
      g.ellipse(2, 4, 5, 8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(-3, -2, 4, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(6, 13, 2, 0, Math.PI * 2);
      g.fill();
      // brow
      g.strokeStyle = look.hairColor;
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-22, -30);
      g.quadraticCurveTo(0, -38, 22, -30);
      g.stroke();
      g.restore();
    };
    eye(82, 1);
    eye(174, -1);
    if (look.mask !== 'cloth') {
      g.strokeStyle = '#7a3b32';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(118, 112);
      g.quadraticCurveTo(128, 116, 138, 112);
      g.stroke();
    }
  });
}

function maskTexture(id: string): THREE.Texture {
  return makeCanvasTexture(256, 256, (g) => {
    const base: Record<string, string> = { fox: '#f6f3ee', cat: '#f2efe8', crow: '#1d1d26', oni: '#c2262e', hollow: '#f4f1ea' };
    g.fillStyle = base[id] ?? '#eee';
    g.fillRect(0, 0, 256, 256);
    g.lineCap = 'round';
    const slit = (x: number, y: number, rot: number, w = 34, h = 9, col = '#0b0a10') => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    if (id === 'fox') {
      g.strokeStyle = '#d8232f';
      g.lineWidth = 9;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(128 + s * 26, 70);
        g.quadraticCurveTo(128 + s * 60, 90, 128 + s * 70, 130);
        g.stroke();
      }
      slit(92, 120, 0.35);
      slit(164, 120, -0.35);
      g.fillStyle = '#d8232f';
      g.beginPath();
      g.arc(128, 60, 10, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#222';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(100, 200);
      g.quadraticCurveTo(128, 214, 156, 200);
      g.stroke();
    } else if (id === 'cat') {
      slit(92, 122, 0.15, 30, 12);
      slit(164, 122, -0.15, 30, 12);
      g.strokeStyle = '#333';
      g.lineWidth = 3;
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.moveTo(128 + s * 30, 180 + i * 8);
        g.lineTo(128 + s * 90, 170 + i * 14);
        g.stroke();
      }
      g.fillStyle = '#e05a8a';
      g.beginPath();
      g.moveTo(118, 168);
      g.lineTo(138, 168);
      g.lineTo(128, 180);
      g.fill();
      g.strokeStyle = '#3fb2ff';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(128, 40);
      g.lineTo(128, 90);
      g.stroke();
    } else if (id === 'crow') {
      slit(94, 112, 0.25, 26, 14, '#ffd23f');
      slit(162, 112, -0.25, 26, 14, '#ffd23f');
      slit(94, 112, 0.25, 8, 11, '#111');
      slit(162, 112, -0.25, 8, 11, '#111');
      g.strokeStyle = '#d8232f';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(60, 80);
      g.lineTo(110, 92);
      g.moveTo(196, 80);
      g.lineTo(146, 92);
      g.stroke();
    } else if (id === 'oni') {
      g.fillStyle = '#7a0f16';
      g.fillRect(0, 0, 256, 30);
      slit(92, 112, 0.45, 30, 13, '#ffd23f');
      slit(164, 112, -0.45, 30, 13, '#ffd23f');
      g.strokeStyle = '#111';
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(58, 78);
      g.lineTo(116, 98);
      g.moveTo(198, 78);
      g.lineTo(140, 98);
      g.stroke();
      g.fillStyle = '#111';
      g.beginPath();
      g.ellipse(128, 196, 46, 22, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      for (const x of [96, 160]) {
        g.beginPath();
        g.moveTo(x - 8, 180);
        g.lineTo(x + 8, 180);
        g.lineTo(x, 214);
        g.fill();
      }
    } else {
      // hollow: porcelain with diagonal black slits and a single red tear line
      slit(94, 116, 0.5, 36, 8);
      slit(162, 116, -0.5, 36, 8);
      g.strokeStyle = '#c2262e';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(98, 130);
      g.lineTo(90, 230);
      g.stroke();
      g.strokeStyle = '#b9b4aa';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(128, 20);
      g.lineTo(128, 236);
      g.stroke();
    }
  });
}

// ---------------- weapons ----------------
const steel = () => new THREE.MeshToonMaterial({ color: 0xdfe6f2, gradientMap: gradientMap(), emissive: 0x334455, emissiveIntensity: 0.4 });

export interface WeaponRig { obj: THREE.Object3D; bone: BoneName; base: THREE.Vector3; tip: THREE.Vector3 }

export function buildWeapon(kind: string, accent: string): WeaponRig[] {
  const tm = (c: THREE.ColorRepresentation) => new THREE.MeshToonMaterial({ color: c, gradientMap: gradientMap() });
  const rigs: WeaponRig[] = [];
  if (kind === 'katana') {
    const g = new THREE.Group();
    const blade = new THREE.Mesh(box(0.012, 0.03, 0.78), steel());
    blade.position.z = 0.48;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.08, 4), steel());
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.9;
    tip.scale.set(0.5, 1, 1);
    const guard = new THREE.Mesh(cyl(0.045, 0.045, 0.012, 10), tm('#c9a640'));
    guard.rotation.x = Math.PI / 2;
    guard.position.z = 0.09;
    const handle = new THREE.Mesh(cyl(0.017, 0.017, 0.22, 6), tm('#1c1c28'));
    handle.rotation.x = Math.PI / 2;
    handle.position.z = -0.02;
    g.add(blade, tip, guard, handle);
    rigs.push({ obj: g, bone: 'handR', base: new THREE.Vector3(0, 0, 0.18), tip: new THREE.Vector3(0, 0, 0.92) });
  } else if (kind === 'kunai') {
    for (const side of ['R', 'L'] as const) {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 4), steel());
      blade.rotation.x = Math.PI / 2;
      blade.position.z = 0.16;
      blade.scale.set(1, 1, 0.35);
      const handle = new THREE.Mesh(cyl(0.012, 0.012, 0.1, 6), tm('#1c1c28'));
      handle.rotation.x = Math.PI / 2;
      handle.position.z = 0.01;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 5, 10), tm('#888'));
      ring.position.z = -0.055;
      g.add(blade, handle, ring);
      rigs.push({ obj: g, bone: side === 'R' ? 'handR' : 'handL', base: new THREE.Vector3(0, 0, 0.05), tip: new THREE.Vector3(0, 0, 0.32) });
    }
  } else if (kind === 'staff') {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(cyl(0.022, 0.022, 1.9, 8), tm('#6b4426'));
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.2;
    for (const z of [-0.72, 1.12]) {
      const cap = new THREE.Mesh(cyl(0.03, 0.03, 0.1, 8), tm(accent));
      cap.rotation.x = Math.PI / 2;
      cap.position.z = z;
      g.add(cap);
    }
    g.add(shaft);
    rigs.push({ obj: g, bone: 'handR', base: new THREE.Vector3(0, 0, 0.5), tip: new THREE.Vector3(0, 0, 1.15) });
  } else if (kind === 'club') {
    const g = new THREE.Group();
    const head = new THREE.Mesh(cyl(0.11, 0.05, 0.85, 8), tm('#2a2a33'));
    head.rotation.x = -Math.PI / 2;
    head.position.z = 0.55;
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 4), tm('#c9c9d2'));
      const a = i * 2.4, z = 0.4 + (i / 10) * 0.5;
      const r = 0.07 + (z - 0.2) * 0.07;
      s.position.set(Math.cos(a) * r, Math.sin(a) * r, z);
      s.lookAt(Math.cos(a) * 2, Math.sin(a) * 2, z);
      s.rotateX(Math.PI / 2);
      g.add(s);
    }
    const handle = new THREE.Mesh(cyl(0.03, 0.03, 0.3, 6), tm('#5a3a22'));
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.02;
    g.add(head, handle);
    rigs.push({ obj: g, bone: 'handR', base: new THREE.Vector3(0, 0, 0.3), tip: new THREE.Vector3(0, 0, 1.0) });
  } else {
    // fists: trail from the right fist
    rigs.push({ obj: new THREE.Group(), bone: 'handR', base: new THREE.Vector3(0, -0.02, -0.05), tip: new THREE.Vector3(0, -0.06, 0.12) });
  }
  return rigs;
}

// ---------------- the character ----------------
export interface CharacterOpts {
  scale?: number;
  outline?: boolean;
  weapon?: string;
  shadow?: boolean;
}

export class CharacterModel {
  readonly root = new THREE.Group(); // world transform (position + yaw)
  readonly inner = new THREE.Group(); // pose root offsets (flips, lying down)
  mesh!: THREE.SkinnedMesh;
  outline: THREE.SkinnedMesh | null = null;
  bones = {} as Record<BoneName, THREE.Bone>;
  readonly anim = new Animator();
  weapons: WeaponRig[] = [];
  material!: THREE.MeshToonMaterial;
  private face: THREE.Mesh | null = null;
  private maskMesh: THREE.Object3D | null = null;
  private flashT = 0;
  private flashColor = new THREE.Color();
  look: Look;
  weaponKind: string;
  readonly scale: number;
  private opts: CharacterOpts;
  readonly height: number;

  constructor(look: Look, opts: CharacterOpts = {}) {
    this.look = look;
    this.opts = opts;
    this.scale = opts.scale ?? 1;
    this.weaponKind = opts.weapon ?? 'katana';
    this.height = 1.9 * this.scale;
    this.root.add(this.inner);
    this.build();
  }

  private build() {
    const look = this.look;
    const bw = [0.9, 1, 1.15][look.build] ?? 1;
    const headR = 0.16;
    const B = bindLayout(bw);
    // bones
    const bones: THREE.Bone[] = [];
    for (const name of BONES) {
      const b = new THREE.Bone();
      b.name = name;
      const info = B[name];
      const pp = info.parent ? B[info.parent].pos : new THREE.Vector3();
      b.position.copy(info.pos).sub(pp);
      if (info.parent) this.bones[info.parent].add(b);
      this.bones[name] = b;
      bones.push(b);
    }
    const geo = bakeColors(buildParts(look, B, bw, headR));
    this.material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() });
    const mesh = new THREE.SkinnedMesh(geo, this.material);
    // pivot the whole rig around the hips so flips rotate around the body centre
    const hipsY = B.hips.pos.y;
    mesh.position.y = -hipsY;
    this.inner.position.y = hipsY;
    mesh.add(this.bones.hips);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.castShadow = this.opts.shadow ?? false;
    mesh.frustumCulled = false;
    this.mesh = mesh;
    this.inner.add(mesh);
    if (this.opts.outline) {
      this.outline = new THREE.SkinnedMesh(geo, outlineMaterial(0.016));
      this.outline.bind(mesh.skeleton, mesh.bindMatrix);
      this.outline.position.copy(mesh.position);
      this.outline.frustumCulled = false;
      this.inner.add(this.outline);
    }
    // face decal
    const fullMask = look.mask !== 'none' && look.mask !== 'cloth';
    if (!fullMask) {
      const fg = new THREE.SphereGeometry(headR * 1.005, 16, 8, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.32, Math.PI * 0.42);
      const face = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: faceTexture(look), transparent: true, depthWrite: false }));
      face.position.set(0, headR * 0.82, 0.008);
      face.scale.set(0.95, 1.02, 0.99);
      face.renderOrder = 2;
      this.bones.head.add(face);
      this.face = face;
    } else {
      const mg = new THREE.SphereGeometry(headR * 1.06, 16, 10, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.22, Math.PI * 0.6);
      const m = new THREE.Mesh(mg, new THREE.MeshToonMaterial({ map: maskTexture(look.mask), gradientMap: gradientMap() }));
      m.position.set(0, headR * 0.82, 0.01);
      const grp = new THREE.Group();
      grp.add(m);
      if (look.mask === 'fox' || look.mask === 'cat') {
        for (const s of [-1, 1]) {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 4), new THREE.MeshToonMaterial({ color: look.mask === 'fox' ? 0xf6f3ee : 0x222222, gradientMap: gradientMap() }));
          ear.position.set(s * 0.095, headR * 0.82 + 0.15, 0.02);
          ear.rotation.z = -s * 0.35;
          grp.add(ear);
        }
        const snout = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 6), new THREE.MeshToonMaterial({ color: 0xf6f3ee, gradientMap: gradientMap() }));
        snout.rotation.x = Math.PI / 2;
        snout.position.set(0, headR * 0.6, headR + 0.04);
        if (look.mask === 'fox') grp.add(snout);
      } else if (look.mask === 'crow') {
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 6), new THREE.MeshToonMaterial({ color: 0xd8232f, gradientMap: gradientMap() }));
        beak.rotation.x = Math.PI / 2 + 0.35;
        beak.position.set(0, headR * 0.6, headR + 0.08);
        grp.add(beak);
      } else if (look.mask === 'oni') {
        for (const s of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 6), new THREE.MeshToonMaterial({ color: 0xf2e6c8, gradientMap: gradientMap() }));
          horn.position.set(s * 0.08, headR * 0.82 + 0.17, 0.06);
          horn.rotation.z = -s * 0.3;
          grp.add(horn);
        }
      }
      this.bones.head.add(grp);
      this.maskMesh = grp;
    }
    // weapons
    this.weapons = buildWeapon(this.weaponKind, look.accent);
    for (const w of this.weapons) {
      w.obj.position.set(0, -0.05, 0);
      this.bones[w.bone].add(w.obj);
    }
    this.inner.scale.setScalar(this.scale);
    this.inner.position.y = hipsY * this.scale;
  }

  rebuild(look: Look, weapon?: string) {
    this.disposeParts();
    this.look = look;
    if (weapon) this.weaponKind = weapon;
    this.inner.clear();
    this.bones = {} as Record<BoneName, THREE.Bone>;
    this.build();
  }

  private disposeParts() {
    this.mesh.geometry.dispose();
    this.material.dispose();
    const f = this.face?.material as THREE.MeshBasicMaterial | undefined;
    f?.map?.dispose();
    f?.dispose();
    this.maskMesh?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshToonMaterial | undefined;
      m?.map?.dispose();
    });
  }

  setWeaponVisible(v: boolean) {
    for (const w of this.weapons) w.obj.visible = v;
  }

  flash(color: THREE.ColorRepresentation, time = 0.12) {
    this.flashColor.set(color);
    this.flashT = time;
  }

  /** Writes the animator output into the bones. */
  update(dt: number, p: LocoParams) {
    this.anim.update(dt, p);
    const o = this.anim.out;
    for (let i = 0; i < NB; i++) {
      const b = this.bones[BONES[i]];
      b.rotation.set(o[i * 3], o[i * 3 + 1], o[i * 3 + 2]);
    }
    const r = NB * 3;
    const hipsY = 0.98 * this.scale;
    this.inner.position.set(o[r] * this.scale, hipsY + o[r + 1] * this.scale, o[r + 2] * this.scale);
    this.inner.rotation.set(o[r + 3], o[r + 4], o[r + 5]);
    if (this.flashT > 0) {
      this.flashT -= dt;
      this.material.emissive.copy(this.flashColor).multiplyScalar(Math.max(0, this.flashT) * 8);
    } else this.material.emissive.setRGB(0, 0, 0);
  }

  /** World-space trail points for weapon i. */
  trailPoints(i: number, base: THREE.Vector3, tip: THREE.Vector3) {
    const w = this.weapons[i];
    if (!w) return false;
    w.obj.updateWorldMatrix(true, false);
    base.copy(w.base).applyMatrix4(w.obj.matrixWorld);
    tip.copy(w.tip).applyMatrix4(w.obj.matrixWorld);
    return true;
  }

  boneWorld(name: BoneName, out: THREE.Vector3) {
    this.bones[name].updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(this.bones[name].matrixWorld);
  }

  /** Bakes the current pose into a static mesh for anime afterimages. */
  ghost(color: THREE.ColorRepresentation, opacity = 0.45): THREE.Mesh {
    const src = this.mesh;
    src.updateWorldMatrix(true, true);
    const pos = src.geometry.attributes.position;
    const n = pos.count;
    const step = n > 6000 ? 2 : 1;
    const arr = new Float32Array(Math.ceil(n / step / 3) * 9);
    const v = new THREE.Vector3();
    let k = 0;
    for (let tri = 0; tri < n; tri += 3 * step) {
      for (let j = 0; j < 3; j++) {
        v.fromBufferAttribute(pos, tri + j);
        src.applyBoneTransform(tri + j, v);
        v.applyMatrix4(src.matrixWorld);
        arr[k++] = v.x; arr[k++] = v.y; arr[k++] = v.z;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr.subarray(0, k), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    return m;
  }

  dispose() {
    this.disposeParts();
    this.root.removeFromParent();
  }
}
