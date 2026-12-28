#!/usr/bin/env node
// Bakes the stadium crowd's fans: real 3D people (MakeHuman's CC0 body, men and women of
// different builds, with hair styles, caps, beanies, signs, foam fingers and towels), posed and
// rendered from the front into two atlas textures the crowd shader colours per fan:
//
//   crowd_a.png  RGBA  R shirt, G skin, B hair, A coverage
//   crowd_b.png  RGB   R team colour (caps, foam fingers, sign stripes), G white (signs, towels),
//                      B light and shade (ambient occlusion, sun, shadows of arms and props)
//
// Every label is stored as the share of the pixel it covers (so mip maps blend correctly), and
// the rest of the coverage is dark (pants). The layout: 8 poses across (the crowd shader's pose
// numbers), 4 rows of different people; each cell holds two fans side by side, 0.5 m x 1.25 m
// each.
//
//   node crowd-bake.mjs [out folder]      (default assets/textures)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { PNG } from 'pngjs';
import { BONE, NB, PARENT } from '../../js/actors/rig.js';
import { makeBody } from './lib/anatomy.mjs';
import { vertexNormals } from './lib/makehuman.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.resolve(ROOT, process.argv[2] || 'assets/textures');
const log = (...a) => console.log('[crowd]', ...a);

// ---- layout ----
const FAN_W = 0.5, FAN_H = 1.25, PPM = 160, SS = 4;    // metres, pixels per metre, supersampling
const FW = Math.round(FAN_W * PPM), FH = Math.round(FAN_H * PPM);
const POSES = 8, ROWS = 4;
const HEAD_AT = 0.6;                                   // skull centre above the cell's bottom
const FAN_SCALE = 0.9;                                 // a touch under life size, so neighbours stay apart
const LAB = { none: 0, shirt: 1, skin: 2, hair: 3, sec: 4, white: 5, dark: 6 };

// ---- people: two per row (left and right fan of a cell) ----
const PEOPLE = [
  { sex: 'male', weight: 0.5, muscle: 0.5, hair: 'short', sleeves: 'short' },
  { sex: 'female', weight: 0.5, muscle: 0.5, hair: 'long', sleeves: 'short' },
  { sex: 'male', weight: 0.85, muscle: 0.5, hair: 'cap', sleeves: 'long' },
  { sex: 'female', weight: 0.5, muscle: 0.5, hair: 'bun', sleeves: 'long' },
  { sex: 'male', weight: 0.5, muscle: 0.8, hair: 'buzz', sleeves: 'short' },
  { sex: 'female', weight: 0.8, muscle: 0.5, hair: 'curly', sleeves: 'short' },
  { sex: 'male', weight: 0.6, muscle: 0.5, hair: 'beanie', sleeves: 'long' },
  { sex: 'male', weight: 0.5, muscle: 0.5, hair: 'afro', sleeves: 'short' },
];

// ---- poses: world directions (fan faces +z, its left is +x) for the bones that move ----
const v = (x, y, z) => [x, y, z];
const relaxed = (s) => ({ ['arm' + s]: v(s === 'L' ? 0.12 : -0.12, -1, 0.12), ['fore' + s]: v(s === 'L' ? -0.05 : 0.05, -0.95, 0.35) });
// an arm raised: the upper arm out and up, the forearm (elbow bent) more upright
const up = (s, out = 0.42, rise = 0.8, fore = -0.08) => ({
  ['clav' + s]: v(s === 'L' ? 0.9 : -0.9, 0.38, -0.05),
  ['arm' + s]: v(s === 'L' ? out : -out, rise, 0.15), ['fore' + s]: v(s === 'L' ? fore : -fore, 1, 0.12),
});
const POSE = [
  // 0 seated, hands in the lap
  { armL: v(0.1, -1, 0.3), foreL: v(-0.35, -0.25, 0.9), armR: v(-0.1, -1, 0.3), foreR: v(0.35, -0.25, 0.9) },
  // 1 clapping in front of the chest
  { armL: v(0.18, -0.75, 0.65), foreL: v(-0.55, 0.45, 0.7), armR: v(-0.18, -0.75, 0.65), foreR: v(0.55, 0.45, 0.7) },
  // 2 both arms up
  { ...up('L'), ...up('R') },
  // 3 fist pump (right hand)
  { ...relaxed('L'), ...up('R', 0.12, 1, -0.06) },
  // 4 sign over the head
  { ...up('L', 0.35, 0.8, -0.3), ...up('R', 0.35, 0.8, -0.3), prop: 'sign' },
  // 5 foam finger
  { ...relaxed('L'), ...up('R', 0.14, 1, -0.04), prop: 'finger' },
  // 6 towel wave
  { ...relaxed('L'), ...up('R', 0.22, 1, 0.12), prop: 'towel' },
  // 7 hands on the head
  { armL: v(0.8, 0.55, 0.2), foreL: v(-0.75, 0.55, 0.15), armR: v(-0.8, 0.55, 0.2), foreR: v(0.75, 0.55, 0.15),
    clavL: v(0.9, 0.3, -0.05), clavR: v(-0.9, 0.3, -0.05) },
];
// the right-hand fan of a cell strikes a different pose where the crowd shader allows it
const POSE_RIGHT = [0, 1, 2, 5, 3, 3, 2, 7];

const NAMES = Object.keys(BONE).sort((a, b) => BONE[a] - BONE[b]);
const CHILD = { pelvis: 'spine', spine: 'chest', chest: 'neck', neck: 'head', clavL: 'armL', clavR: 'armR', armL: 'foreL', armR: 'foreR',
  foreL: 'handL', foreR: 'handR', handL: 'fingerL', handR: 'fingerR', thighL: 'shinL', thighR: 'shinR', shinL: 'footL', shinR: 'footR', footL: 'toeL', footR: 'toeR' };

// Forward kinematics on the game skeleton: each named bone turns to point along its direction,
// the others ride on their parent. Returns one matrix per bone (rest -> posed).
function solve(J, spec) {
  const M = [], Q = [], ONE = new THREE.Vector3(1, 1, 1);
  for (let b = 0; b < NB; b++) {
    const name = NAMES[b], p = PARENT[b], rest = J[name];
    const at = p < 0 ? rest.clone() : rest.clone().applyMatrix4(M[p]);
    let q;
    if (spec[name]) {
      const d0 = J[CHILD[name]].clone().sub(rest).normalize();
      q = new THREE.Quaternion().setFromUnitVectors(d0, new THREE.Vector3(...spec[name]).normalize());
    } else q = p < 0 ? new THREE.Quaternion() : Q[p].clone();
    Q[b] = q;
    M[b] = new THREE.Matrix4().compose(at, q, ONE).multiply(new THREE.Matrix4().makeTranslation(-rest.x, -rest.y, -rest.z));
  }
  return M;
}

function skin(body, M) {
  const { P, w, n } = body, out = new Float32Array(n * 3), e = M.map((m) => m.elements);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    let X = 0, Y = 0, Z = 0;
    for (let b = 0; b < NB; b++) {
      const k = w[i * NB + b];
      if (k < 1e-4) continue;
      const m = e[b];
      X += k * (m[0] * x + m[4] * y + m[8] * z + m[12]);
      Y += k * (m[1] * x + m[5] * y + m[9] * z + m[13]);
      Z += k * (m[2] * x + m[6] * y + m[10] * z + m[14]);
    }
    out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z;
  }
  return out;
}

// What each body vertex is dressed in (rest pose): shirt, skin, hair or pants.
function dress(body, person) {
  const { P, w, n, J } = body, lab = new Uint8Array(n);
  const dom = (i) => { let a = 0; for (let b = 1; b < NB; b++) if (w[i * NB + b] > w[i * NB + a]) a = b; return a; };
  // the skull: from the head vertices' bounds
  let top = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) if (dom(i) === BONE.head) { top = Math.max(top, P[i * 3 + 1]); z0 = Math.min(z0, P[i * 3 + 2]); z1 = Math.max(z1, P[i * 3 + 2]); }
  const cz = (z0 + z1) / 2;
  const waist = J.pelvis.y + 0.05;
  const upperArm = (s) => J['fore' + s].distanceTo(J['arm' + s]);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], b = dom(i);
    let L = LAB.skin;
    if (b === BONE.head) {
      const scalp = y > top - 0.06 || (z < cz - 0.012 && y > top - 0.13) || (z < cz + 0.025 && y > top - 0.09 && Math.abs(x) > 0.06);
      if (scalp && person.hair !== 'bald') L = LAB.hair;
    } else if (b === BONE.neck) L = LAB.skin;
    else if (b === BONE.spine || b === BONE.chest || b === BONE.clavL || b === BONE.clavR) L = y > J.neck.y - 0.035 && z > J.neck.z ? LAB.skin : LAB.shirt;
    else if (b === BONE.pelvis) L = y > waist ? LAB.shirt : LAB.dark;
    else if (b === BONE.armL || b === BONE.armR) {
      const s = b === BONE.armL ? 'L' : 'R';
      const t = new THREE.Vector3(x, y, z).distanceTo(J['arm' + s]) / upperArm(s);
      L = person.sleeves === 'long' || t < 0.62 ? LAB.shirt : LAB.skin;
    } else if (b === BONE.foreL || b === BONE.foreR) L = person.sleeves === 'long' ? LAB.shirt : LAB.skin;
    else if (b === BONE.handL || b === BONE.handR) L = LAB.skin;
    else L = LAB.dark; // legs and feet
    lab[i] = L;
  }
  return { lab, top, cz };
}

// ---- simple shapes for hair, hats and props ----
class Parts {
  constructor() { this.P = []; this.N = []; this.L = []; this.idx = []; }
  add(P, N, idx, lab) {
    const o = this.P.length / 3;
    this.P.push(...P); this.N.push(...N);
    for (let i = 0; i < P.length / 3; i++) this.L.push(lab);
    for (const k of idx) this.idx.push(k + o);
  }
  // ellipsoid around c with radii r; keep(x, y, z) decides which triangles stay
  ellipsoid(c, r, lab, keep = () => true, seg = 24) {
    const P = [], N = [], idx = [];
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const th = (j / seg) * Math.PI, ph = (i / seg) * Math.PI * 2;
      const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
      P.push(c.x + r.x * nx, c.y + r.y * ny, c.z + r.z * nz);
      const nn = new THREE.Vector3(nx / r.x, ny / r.y, nz / r.z).normalize();
      N.push(nn.x, nn.y, nn.z);
    }
    const at = (i, j) => j * (seg + 1) + i;
    const ok = (k) => keep(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = at(i, j), b = at(i + 1, j), c2 = at(i, j + 1), d = at(i + 1, j + 1);
      if (ok(a) && ok(b) && ok(c2)) idx.push(a, c2, b);
      if (ok(b) && ok(c2) && ok(d)) idx.push(b, c2, d);
    }
    this.add(P, N, idx, lab);
  }
  // box centred on c, size s, turned by angle a about z then tilt t about x
  box(c, s, lab, a = 0, t = 0) {
    const rot = new THREE.Matrix4().makeRotationZ(a).multiply(new THREE.Matrix4().makeRotationX(t));
    const P = [], N = [], idx = [];
    const faces = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
    for (const [ax, sg] of faces) {
      const n = new THREE.Vector3(); n.setComponent(ax, sg);
      const u = new THREE.Vector3(), w = new THREE.Vector3();
      u.setComponent((ax + 1) % 3, 1); w.setComponent((ax + 2) % 3, 1);
      const o = P.length / 3;
      for (const [du, dw] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = new THREE.Vector3().addScaledVector(n, s.getComponent(ax) / 2)
          .addScaledVector(u, du * s.getComponent((ax + 1) % 3) / 2).addScaledVector(w, dw * s.getComponent((ax + 2) % 3) / 2)
          .applyMatrix4(rot).add(c);
        P.push(p.x, p.y, p.z);
        const nn = n.clone().transformDirection(rot);
        N.push(nn.x, nn.y, nn.z);
      }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    this.add(P, N, idx, lab);
  }
}

function extras(person, sc, hands, prop) {
  const X = new Parts(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const front = sc.z + 0.03;
  switch (person.hair) {
    case 'long':
      X.ellipsoid(V(0, sc.y - 0.07, sc.z - 0.03), V(0.112, 0.2, 0.105), LAB.hair, (x, y, z) => (y > sc.y + 0.02 ? z < sc.z - 0.02 : z < front) && y > sc.y - 0.28); break;
    case 'curly':
      X.ellipsoid(V(0, sc.y - 0.02, sc.z - 0.015), V(0.128, 0.15, 0.12), LAB.hair, (x, y, z) => (y > sc.y + 0.05 ? z < sc.z + 0.01 : z < front + 0.01) && y > sc.y - 0.17); break;
    case 'afro':
      X.ellipsoid(V(0, sc.y + 0.035, sc.z - 0.01), V(0.13, 0.12, 0.125), LAB.hair, (x, y, z) => z < front + 0.015 && y > sc.y - 0.06); break;
    case 'bun':
      X.ellipsoid(V(0, sc.y + 0.085, sc.z - 0.06), V(0.045, 0.042, 0.045), LAB.hair); break;
    case 'cap':
      X.ellipsoid(V(0, sc.y + 0.012, sc.z), V(0.104, 0.098, 0.108), LAB.sec, (x, y) => y > sc.y + 0.03);
      X.box(V(0, sc.y + 0.038, sc.z + 0.135), V(0.17, 0.012, 0.09), LAB.sec, 0, 0.18); break;
    case 'beanie':
      X.ellipsoid(V(0, sc.y + 0.02, sc.z - 0.004), V(0.106, 0.112, 0.11), LAB.sec, (x, y) => y > sc.y + 0.005); break;
    default: break;
  }
  const [hL, hR] = hands;
  if (prop === 'sign') {
    const c = hL.clone().add(hR).multiplyScalar(0.5).add(V(0, 0.06, 0.04));
    X.box(c, V(0.42, 0.24, 0.012), LAB.white);
    X.box(c.clone().add(V(0, 0, 0.008)), V(0.36, 0.07, 0.004), LAB.sec);
  } else if (prop === 'finger') {
    X.box(hR.clone().add(V(0, 0.03, 0.01)), V(0.1, 0.13, 0.06), LAB.sec);
    X.box(hR.clone().add(V(0.012, 0.16, 0.01)), V(0.036, 0.14, 0.036), LAB.sec);
  } else if (prop === 'towel') {
    X.box(hR.clone().add(V(0.07, 0.11, 0.03)), V(0.19, 0.3, 0.008), LAB.white, -0.55);
  }
  return X;
}

// ---- render one fan into a supersampled buffer and filter it down ----
const LIGHT = new THREE.Vector3(-0.38, 0.66, 0.65).normalize();

function shadeMesh(P, N, idx) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const bvh = new MeshBVH(geo), ray = new THREE.Ray();
  const n = P.length / 3, ao = new Float32Array(n), sun = new Float32Array(n);
  const K = 20, o = new THREE.Vector3(), nn = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    nn.fromArray(N, i * 3);
    if (nn.z < -0.35) { ao[i] = 0.6; sun[i] = 0; continue; } // faces away from the camera: never seen
    o.fromArray(P, i * 3).addScaledVector(nn, 0.004);
    t1.set(Math.abs(nn.x) < 0.9 ? 1 : 0, Math.abs(nn.x) < 0.9 ? 0 : 1, 0).cross(nn).normalize();
    t2.copy(nn).cross(t1);
    let open = 0;
    for (let k = 0; k < K; k++) {
      // cosine-weighted, stratified directions (the same for every vertex: no noise)
      const u1 = (k + 0.5) / K, u2 = (k * 0.618034) % 1;
      const r = Math.sqrt(u1), ph = 2 * Math.PI * u2;
      d.copy(nn).multiplyScalar(Math.sqrt(1 - u1)).addScaledVector(t1, r * Math.cos(ph)).addScaledVector(t2, r * Math.sin(ph));
      ray.origin.copy(o); ray.direction.copy(d);
      if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0, 0.3)) open++;
    }
    ao[i] = open / K;
    let lit = 0;
    for (const [jx, jy] of [[0, 0], [0.05, 0.02], [-0.04, 0.04], [0.02, -0.05]]) {
      ray.origin.copy(o); ray.direction.copy(LIGHT).add(d.set(jx, jy, 0)).normalize();
      if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0, 2)) lit += 0.25;
    }
    sun[i] = lit;
  }
  return { ao, sun };
}

function render(P, N, idx, VL, ao, sun, bottom) {
  const SW = FW * SS, SH = FH * SS, S = PPM * SS;
  const Z = new Float32Array(SW * SH).fill(-Infinity), LB = new Uint8Array(SW * SH), SHD = new Float32Array(SW * SH);
  const x0 = -FAN_W / 2, yTop = bottom + FAN_H;
  const sx = (i) => (P[i * 3] - x0) * S, sy = (i) => (yTop - P[i * 3 + 1]) * S;
  const nrm = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ax = sx(a), ay = sy(a), bx = sx(b), by = sy(b), cx = sx(c), cy = sy(c);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxX = Math.min(SW - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxY = Math.min(SH - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
      const qx = px + 0.5, qy = py + 0.5;
      const w0 = ((bx - qx) * (cy - qy) - (by - qy) * (cx - qx)) / area;
      const w1 = ((cx - qx) * (ay - qy) - (cy - qy) * (ax - qx)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * P[a * 3 + 2] + w1 * P[b * 3 + 2] + w2 * P[c * 3 + 2];
      const k = py * SW + px;
      if (z <= Z[k]) continue;
      Z[k] = z;
      LB[k] = w0 >= w1 && w0 >= w2 ? VL[a] : w1 >= w2 ? VL[b] : VL[c];
      nrm.set(w0 * N[a * 3] + w1 * N[b * 3] + w2 * N[c * 3], w0 * N[a * 3 + 1] + w1 * N[b * 3 + 1] + w2 * N[c * 3 + 1],
        w0 * N[a * 3 + 2] + w1 * N[b * 3 + 2] + w2 * N[c * 3 + 2]).normalize();
      const occ = w0 * ao[a] + w1 * ao[b] + w2 * ao[c], lit = w0 * sun[a] + w1 * sun[b] + w2 * sun[c];
      const y = w0 * P[a * 3 + 1] + w1 * P[b * 3 + 1] + w2 * P[c * 3 + 1];
      const sky = 0.55 + 0.45 * nrm.y, key = Math.max(0, nrm.dot(LIGHT)) * lit, fill = Math.max(0, nrm.z) * 0.14;
      // lower down, the row in front shades them
      const low = 0.55 + 0.45 * Math.min(1, Math.max(0, (y - bottom) / 0.4));
      SHD[k] = Math.min(1, (occ * 0.46 * sky + 0.6 * key * (0.55 + 0.45 * occ) + fill * occ) * low);
    }
  }
  // box filter SS x SS samples into one pixel
  const out = { a: new Uint8Array(FW * FH * 4), b: new Uint8Array(FW * FH * 4) };
  const q = 1 / (SS * SS), cnt = new Float32Array(7);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    cnt.fill(0); let sh = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const k = (y * SS + j) * SW + x * SS + i;
      if (!LB[k]) continue;
      cnt[LB[k]] += q; sh += SHD[k] * q;
    }
    const cov = cnt[1] + cnt[2] + cnt[3] + cnt[4] + cnt[5] + cnt[6], o = (y * FW + x) * 4;
    const b8 = (f) => Math.round(Math.min(1, f) * 255);
    out.a[o] = b8(cnt[LAB.shirt]); out.a[o + 1] = b8(cnt[LAB.skin]); out.a[o + 2] = b8(cnt[LAB.hair]); out.a[o + 3] = b8(cov);
    out.b[o] = b8(cnt[LAB.sec]); out.b[o + 1] = b8(cnt[LAB.white]); out.b[o + 2] = b8(sh); out.b[o + 3] = 255;
  }
  return out;
}

// ---- bake ----
const t0 = Date.now();
const bodies = new Map();
const bodyOf = (person) => {
  const key = `${person.sex}-${person.weight}-${person.muscle}`;
  if (!bodies.has(key)) {
    bodies.set(key, makeBody(ROOT, { makehuman: 'assets/source/makehuman', sex: person.sex,
      body: { muscle: person.muscle, weight: person.weight, height: 0.5, proportions: 0.5 }, local: {} }));
  }
  return bodies.get(key);
};

const AW = FW * 2 * POSES, AH = FH * ROWS;
const A = new PNG({ width: AW, height: AH }), B = new PNG({ width: AW, height: AH });
A.data.fill(0); B.data.fill(0);
for (let o = 3; o < B.data.length; o += 4) B.data[o] = 255;

for (let row = 0; row < ROWS; row++) for (let side = 0; side < 2; side++) {
  const person = PEOPLE[row * 2 + side], body = bodyOf(person);
  const { lab, top, cz } = dress(body, person);
  for (let pose = 0; pose < POSES; pose++) {
    const spec = POSE[side ? POSE_RIGHT[pose] : pose];
    const M = solve(body.J, spec);
    const PB = skin(body, M);
    // skull centre, carried by the head bone
    const sc = new THREE.Vector3(0, top - 0.095, cz - 0.01).applyMatrix4(M[BONE.head]);
    const palm = (s) => body.J['hand' + s].clone().lerp(body.J['finger' + s], 0.55).applyMatrix4(M[BONE['hand' + s]]);
    const X = extras(person, sc, [palm('L'), palm('R')], spec.prop);
    // one mesh: body + extras, scaled, the right-hand fan mirrored
    const nB = body.n, nX = X.P.length / 3;
    const P = new Float32Array((nB + nX) * 3);
    P.set(PB); P.set(X.P, nB * 3);
    const idx = new Uint32Array(body.idx.length + X.idx.length);
    idx.set(body.idx); for (let i = 0; i < X.idx.length; i++) idx[body.idx.length + i] = X.idx[i] + nB;
    const VL = new Uint8Array(nB + nX); VL.set(lab); VL.set(X.L, nB);
    const mirror = side === 1 ? -1 : 1;
    for (let i = 0; i < P.length; i += 3) { P[i] *= FAN_SCALE * mirror; P[i + 1] *= FAN_SCALE; P[i + 2] *= FAN_SCALE; }
    const NBody = vertexNormals(P.subarray(0, nB * 3), body.idx);
    // mirroring turns the triangles inside out: turn the normals back
    if (mirror < 0) for (let i = 0; i < NBody.length; i++) NBody[i] = -NBody[i];
    const N = new Float32Array(P.length);
    N.set(NBody);
    for (let i = 0; i < nX; i++) { N[(nB + i) * 3] = X.N[i * 3] * mirror; N[(nB + i) * 3 + 1] = X.N[i * 3 + 1]; N[(nB + i) * 3 + 2] = X.N[i * 3 + 2]; }
    const { ao, sun } = shadeMesh(P, N, idx);
    const bottom = sc.y * FAN_SCALE - HEAD_AT;
    const img = render(P, N, idx, VL, ao, sun, bottom);
    const ox = (pose * 2 + side) * FW, oy = row * FH;
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const s = (y * FW + x) * 4, d = ((oy + y) * AW + ox + x) * 4;
      for (let c = 0; c < 4; c++) { A.data[d + c] = img.a[s + c]; B.data[d + c] = img.b[s + c]; }
    }
  }
  log(`row ${row} ${side ? 'right' : 'left'}: ${person.sex}, ${person.hair} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'crowd_a.png'), PNG.sync.write(A));
fs.writeFileSync(path.join(OUT, 'crowd_b.png'), PNG.sync.write(B));
log(`wrote crowd_a.png and crowd_b.png (${AW}x${AH}) in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
