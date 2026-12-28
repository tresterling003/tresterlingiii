#!/usr/bin/env node
// Gridiron VR asset pipeline: a downloaded, Mixamo-rigged character model -> game-ready athlete.
//
//   cd tools/assets && npm install
//   node import-player.mjs                       (uses configs/american_football_player.json)
//   node import-player.mjs configs/<model>.json  (another model, see README.md)
//
// What it does, in order:
//   1. Reads the source GLB (never modified) and poses it in its rest pose.
//   2. Builds the game skeleton (js/actors/rig.js, 19 bones) from the model's own proportions,
//      scaled to the game's 1.90 m reference athlete, with straight limbs (the rig's bind pose).
//   3. Re-poses every vertex onto that skeleton and maps the model's joints (74 for this one)
//      onto the game's 19 bones, two influences per vertex.
//   4. Sorts every vertex into a palette slot (jersey, trim, pants, skin, helmet, ...) from its
//      material, texture colour and body region, so teams, gear and skin tones recolour it.
//   5. Drops triangles nobody can see (skin under the jersey, the inside of the helmet).
//   6. Simplifies each part to a triangle budget per level of detail (meshoptimizer, weighted by
//      the source's normals so curved surfaces stay curved); a part whose source is too tangled
//      to simplify (the helmet shell) is shrink-wrapped instead (see wrapGroup).
//   7. Bakes ambient occlusion and jersey-number coordinates, and writes one skinned GLB per
//      level of detail plus manifest.json (sizes, credits, skeleton) into the output folder.
//   8. With an "atlas" section in the config: turns the model's own textures into a recolourable
//      albedo + normal + roughness/metal + team-colour mask atlas (lib/atlas.mjs): the source's
//      real colours and materials, recoloured per team in the game's shader.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { BONE, PARENT, NB } from '../../js/actors/rig.js';
import { S } from '../../js/actors/slots.js';
import { buildAtlas, writeAtlas, atlasUv, toLin } from './lib/atlas.mjs';
import { finishShirt } from './lib/fabric.mjs';
import { makeBody, bodySkeleton, retarget, bindBody, fitParts, writeBodyGLB } from './lib/anatomy.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..');
const cfgPath = path.resolve(HERE, process.argv[2] || 'configs/american_football_player.json');
const CFG = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const log = (...a) => console.log('[import]', ...a);
const t0 = Date.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- 1. read the source
const io = new NodeIO();
const srcPath = path.resolve(ROOT, CFG.source);
const doc = await io.read(srcPath);
const root = doc.getRoot();
const meta = root.getAsset().extras || {};
log('source', path.relative(ROOT, srcPath), (fs.statSync(srcPath).size / 1e6).toFixed(1) + ' MB',
  '| author:', meta.author || '?', '| license:', meta.license || '?');

const skin = root.listSkins()[0];
if (!skin) throw new Error('No skin: the importer needs a rigged (skinned) model.');
const joints = skin.listJoints();
const ibm = skin.getInverseBindMatrices().getArray();
const jointRest = joints.map((j) => new THREE.Matrix4().fromArray(j.getWorldMatrix()));
const jointSkin = joints.map((j, k) => jointRest[k].clone().multiply(new THREE.Matrix4().fromArray(ibm.slice(k * 16, k * 16 + 16))));
const jointPos = jointRest.map((m) => new THREE.Vector3().setFromMatrixPosition(m));

// Mixamo joint names -> game bones. Helper and twist joints ("LeftForeArm_010_0") share their
// main joint's bone; fingers ride on the hand, toes on the foot.
const baseName = (n) => n.replace(/^mixamorig\d*[_:]?/i, '').replace(/(_\d+)+$/, '');
const MAP = {
  Hips: 'pelvis', Spine: 'spine', Spine1: 'chest', Spine2: 'chest', Neck: 'neck', Head: 'head', HeadTop_End: 'head',
  LeftShoulder: 'clavL', LeftArm: 'armL', LeftForeArm: 'foreL', LeftHand: 'handL', LeftUpLeg: 'thighL', LeftLeg: 'shinL', LeftFoot: 'footL', LeftToeBase: 'footL', LeftToe_End: 'footL',
  RightShoulder: 'clavR', RightArm: 'armR', RightForeArm: 'foreR', RightHand: 'handR', RightUpLeg: 'thighR', RightLeg: 'shinR', RightFoot: 'footR', RightToeBase: 'footR', RightToe_End: 'footR',
};
const jointBone = joints.map((j) => {
  const b = baseName(j.getName());
  if (MAP[b]) return BONE[MAP[b]];
  if (/^LeftHand/.test(b)) return BONE.handL;
  if (/^RightHand/.test(b)) return BONE.handR;
  return -1;
});
for (let k = 0; k < joints.length; k++) { // unknown joints follow their parent
  if (jointBone[k] >= 0) continue;
  let p = joints[k].getParentNode();
  while (p && joints.indexOf(p) >= 0 && jointBone[joints.indexOf(p)] < 0) p = p.getParentNode();
  jointBone[k] = p && joints.indexOf(p) >= 0 ? jointBone[joints.indexOf(p)] : BONE.pelvis;
}
const findJoint = (b) => { const k = joints.findIndex((j) => baseName(j.getName()) === b); if (k < 0) throw new Error('Missing joint ' + b); return jointPos[k]; };
const J = Object.fromEntries(['Hips', 'Spine', 'Spine1', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand',
  'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((n) => [n, findJoint(n)]));
const midFinger = (side) => { const k = joints.findIndex((j) => baseName(j.getName()) === side + 'HandMiddle1'); return k >= 0 ? jointPos[k] : null; };

// ---------------------------------------------------------------- geometry in the rest pose
const parts = [];
const textures = new Map();
function decode(tex) {
  if (!tex) return null;
  if (textures.has(tex)) return textures.get(tex);
  const img = tex.getImage(); let out = null;
  try {
    if (tex.getMimeType() === 'image/png') { const p = PNG.sync.read(Buffer.from(img)); out = { w: p.width, h: p.height, d: p.data }; }
    else { const j = jpeg.decode(Buffer.from(img), { useTArray: true, maxMemoryUsageInMB: 1024 }); out = { w: j.width, h: j.height, d: j.data }; }
  } catch (e) { log('could not decode a texture:', e.message); }
  textures.set(tex, out); return out;
}
function readAttr(prim, name) {
  const a = prim.getAttribute(name); if (!a) return null;
  const n = a.getCount(), k = a.getElementSize(), out = new Float32Array(n * k), el = [];
  for (let i = 0; i < n; i++) { a.getElement(i, el); for (let c = 0; c < k; c++) out[i * k + c] = el[c]; }
  return out;
}
for (const node of root.listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const name = mesh.getName() || node.getName();
  const rule = CFG.rules.find((r) => new RegExp(r.mesh).test(name));
  if (!rule) { log('no rule for mesh', name, '- skipped'); continue; }
  if (rule.drop) { log('dropped', name, '(' + rule.drop + ')'); continue; }
  const skinned = !!node.getSkin();
  const world = new THREE.Matrix4().fromArray(node.getWorldMatrix());
  for (const prim of mesh.listPrimitives()) {
    const P = readAttr(prim, 'POSITION'), N = readAttr(prim, 'NORMAL'), UV = readAttr(prim, 'TEXCOORD_0');
    const JN = skinned ? readAttr(prim, 'JOINTS_0') : null, WT = skinned ? readAttr(prim, 'WEIGHTS_0') : null;
    const n = P.length / 3;
    const idx = prim.getIndices() ? Uint32Array.from(prim.getIndices().getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
    const mat = prim.getMaterial();
    const tex = mat && decode(mat.getBaseColorTexture());
    const factor = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1];
    // rest pose: skin with the joints' rest transforms (or the node's transform)
    const RP = new Float32Array(n * 3), RN = new Float32Array(n * 3);
    const v = new THREE.Vector3(), nv = new THREE.Vector3(), acc = new THREE.Vector3(), accN = new THREE.Vector3(), tmp = new THREE.Vector3();
    const nm = new THREE.Matrix3();
    const normalMats = skinned ? jointSkin.map((m) => new THREE.Matrix3().getNormalMatrix(m)) : null;
    if (!skinned) nm.getNormalMatrix(world);
    for (let i = 0; i < n; i++) {
      v.fromArray(P, i * 3); nv.set(N ? N[i * 3] : 0, N ? N[i * 3 + 1] : 1, N ? N[i * 3 + 2] : 0);
      if (skinned) {
        acc.set(0, 0, 0); accN.set(0, 0, 0);
        for (let c = 0; c < 4; c++) {
          const w = WT[i * 4 + c]; if (w <= 0) continue;
          const k = JN[i * 4 + c];
          acc.addScaledVector(tmp.copy(v).applyMatrix4(jointSkin[k]), w);
          accN.addScaledVector(tmp.copy(nv).applyMatrix3(normalMats[k]), w);
        }
      } else { acc.copy(v).applyMatrix4(world); accN.copy(nv).applyMatrix3(nm); }
      acc.toArray(RP, i * 3); accN.normalize().toArray(RN, i * 3);
    }
    parts.push({ name, rule, group: rule.group, skinned, n, RP, RN, UV, JN, WT, idx, tex, factor,
      mat: mat ? mat.getName() : null, nrm: mat ? decode(mat.getNormalTexture()) : null, mrTex: mat ? decode(mat.getMetallicRoughnessTexture()) : null,
      rough: mat ? mat.getRoughnessFactor() : 0.8, metal: mat ? mat.getMetallicFactor() : 0 });
  }
}
log('parts', parts.length, 'triangles in', parts.reduce((s, p) => s + p.idx.length / 3, 0));

// ---------------------------------------------------------------- 2. the game skeleton
const helmetTop = Math.max(...parts.filter((p) => p.group === 'helmet').flatMap((p) => { let m = -Infinity; for (let i = 1; i < p.RP.length; i += 3) m = Math.max(m, p.RP[i]); return [m]; }));
const SC = CFG.heightToHelmetTop / helmetTop;
const shCX = (J.LeftArm.x + J.RightArm.x) / 2;
const cx = (y) => J.Hips.x + (shCX - J.Hips.x) * clamp((y - J.Hips.y) / (J.LeftArm.y - J.Hips.y), 0, 1);
const torsoMap = (p, out) => out.set((p.x - cx(p.y)) * SC, p.y * SC, p.z * SC);
const avg2 = (a, b) => (a + b) / 2;
const len = (a, b) => a.distanceTo(b);
const tJ = {}; // target (bind) joints, before the floor shift
const T = (p) => torsoMap(p, new THREE.Vector3());
tJ.pelvis = T(J.Hips).setX(0); tJ.spine = T(J.Spine).setX(0); tJ.chest = T(J.Spine1).setX(0); tJ.neck = T(J.Neck).setX(0); tJ.head = T(J.Head).setX(0);
const sym = (a, b) => { const A = T(a), B = T(b); return { x: avg2(Math.abs(A.x), Math.abs(B.x)), y: avg2(A.y, B.y), z: avg2(A.z, B.z) }; };
const clav = sym(J.LeftShoulder, J.RightShoulder);
// Arms hang straight down in the bind pose, from about where the model's elbows are, so they
// clear the shoulder pads (rotating each upper arm about its elbow rather than its shoulder).
const elb = sym(J.LeftForeArm, J.RightForeArm), shd = sym(J.LeftArm, J.RightArm);
const Lua = avg2(len(J.LeftArm, J.LeftForeArm), len(J.RightArm, J.RightForeArm)) * SC;
const Lfa = avg2(len(J.LeftForeArm, J.LeftHand), len(J.RightForeArm, J.RightHand)) * SC;
const hip = sym(J.LeftUpLeg, J.RightUpLeg);
const Lth = avg2(len(J.LeftUpLeg, J.LeftLeg), len(J.RightUpLeg, J.RightLeg)) * SC;
const Lsh = avg2(len(J.LeftLeg, J.LeftFoot), len(J.RightLeg, J.RightFoot)) * SC;
const armX = Math.max(elb.x, shd.x);
for (const [sd, s] of [[1, 'L'], [-1, 'R']]) {
  tJ['clav' + s] = new THREE.Vector3(sd * clav.x, clav.y, clav.z);
  tJ['arm' + s] = new THREE.Vector3(sd * armX, shd.y, shd.z);
  tJ['fore' + s] = new THREE.Vector3(sd * armX, shd.y - Lua, shd.z);
  tJ['hand' + s] = new THREE.Vector3(sd * armX, shd.y - Lua - Lfa, shd.z);
  tJ['thigh' + s] = new THREE.Vector3(sd * hip.x, hip.y, hip.z);
  tJ['shin' + s] = new THREE.Vector3(sd * hip.x, hip.y - Lth, hip.z);
  tJ['foot' + s] = new THREE.Vector3(sd * hip.x, hip.y - Lth - Lsh, hip.z);
}
// One transform per game bone: the torso keeps its shape (scaled and centred), each limb
// segment turns about its own joint to point straight down (feet: straight ahead).
const DOWN = new THREE.Vector3(0, -1, 0);
const rotTo = (from, to) => new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
const seg = (pivot, target, q) => ({ pivot, target, q });
const XF = new Array(NB).fill(null); // null = torso map
for (const [sd, s] of [[1, 'Left'], [-1, 'Right']]) {
  const L = s === 'Left' ? 'L' : 'R';
  const A = J[s + 'Arm'], E = J[s + 'ForeArm'], W = J[s + 'Hand'], M = midFinger(s);
  XF[BONE['arm' + L]] = seg(A, tJ['arm' + L], rotTo(E.clone().sub(A), DOWN));
  XF[BONE['fore' + L]] = seg(E, tJ['fore' + L], rotTo(W.clone().sub(E), DOWN));
  XF[BONE['hand' + L]] = seg(W, tJ['hand' + L], M ? rotTo(M.clone().sub(W), DOWN) : XF[BONE['fore' + L]].q);
  const H = J[s + 'UpLeg'], K = J[s + 'Leg'], F = J[s + 'Foot'], Toe = J[s + 'ToeBase'];
  XF[BONE['thigh' + L]] = seg(H, tJ['thigh' + L], rotTo(K.clone().sub(H), DOWN));
  XF[BONE['shin' + L]] = seg(K, tJ['shin' + L], rotTo(F.clone().sub(K), DOWN));
  const fd = Toe.clone().sub(F);
  XF[BONE['foot' + L]] = seg(F, tJ['foot' + L], rotTo(fd, new THREE.Vector3(0, fd.y, Math.hypot(fd.x, fd.z))));
}
const _v = new THREE.Vector3();
function boneXf(b, p, out) {
  const x = XF[b];
  if (!x) return torsoMap(p, out);
  return out.copy(p).sub(x.pivot).applyQuaternion(x.q).multiplyScalar(SC).add(x.target);
}
function boneXfN(b, n, out) { const x = XF[b]; return x ? out.copy(n).applyQuaternion(x.q) : out.copy(n); }

// ---------------------------------------------------------------- 3. re-pose onto the skeleton
let floorY = Infinity;
for (const p of parts) {
  const n = p.n;
  p.BP = new Float32Array(n * 3); p.BN = new Float32Array(n * 3);
  p.b0 = new Uint8Array(n); p.b1 = new Uint8Array(n); p.w1 = new Float32Array(n); p.dom = new Uint8Array(n);
  const acc = new THREE.Vector3(), accN = new THREE.Vector3(), q = new THREE.Vector3(), qn = new THREE.Vector3(), rp = new THREE.Vector3(), rn = new THREE.Vector3();
  const bw = new Float32Array(NB);
  for (let i = 0; i < n; i++) {
    rp.fromArray(p.RP, i * 3); rn.fromArray(p.RN, i * 3);
    bw.fill(0);
    if (p.skinned) for (let c = 0; c < 4; c++) { const w = p.WT[i * 4 + c]; if (w > 0) bw[jointBone[p.JN[i * 4 + c]]] += w; }
    else bw[BONE[p.rule.attach || 'head']] = 1;
    acc.set(0, 0, 0); accN.set(0, 0, 0);
    let tot = 0;
    for (let b = 0; b < NB; b++) {
      if (bw[b] <= 0) continue;
      acc.addScaledVector(boneXf(b, rp, q), bw[b]); accN.addScaledVector(boneXfN(b, rn, qn), bw[b]); tot += bw[b];
    }
    acc.multiplyScalar(1 / tot); accN.normalize();
    acc.toArray(p.BP, i * 3); accN.toArray(p.BN, i * 3);
    // the two strongest bones
    let a = 0, b = -1;
    for (let k = 1; k < NB; k++) if (bw[k] > bw[a]) a = k;
    for (let k = 0; k < NB; k++) if (k !== a && (b < 0 || bw[k] > bw[b])) b = k;
    const wa = bw[a], wb = b >= 0 ? bw[b] : 0;
    p.b0[i] = a; p.b1[i] = wb > 0.02 ? b : a; p.w1[i] = wb > 0.02 ? wb / (wa + wb) : 0; p.dom[i] = a;
    if (p.group === 'shoes') floorY = Math.min(floorY, acc.y);
  }
}
for (const p of parts) for (let i = 1; i < p.BP.length; i += 3) p.BP[i] -= floorY;
for (const k in tJ) tJ[k].y -= floorY;
const JOINTS = new Float32Array(NB * 3);
for (const [name, b] of Object.entries(BONE)) tJ[name].toArray(JOINTS, b * 3);
log('scale', SC.toFixed(3), 'pelvis', tJ.pelvis.y.toFixed(3), 'hip', tJ.thighL.y.toFixed(3), 'shoulder', tJ.armL.y.toFixed(3), tJ.armL.x.toFixed(3), 'head', tJ.head.y.toFixed(3));

// 3b. Anatomy ("anatomy" in the config): an athletic body made from MakeHuman's CC0 base mesh and
// muscle targets. The skeleton takes the body's own proportions (its head where the model's was),
// the model moves onto it, and the uniform is refitted over the body with shoulder, thigh and knee
// pads (lib/anatomy.mjs). Head, hands, helmet and cleats keep their shape.
if (CFG.anatomy) {
  const acfg = JSON.parse(fs.readFileSync(path.resolve(HERE, CFG.anatomy), 'utf8'));
  const body = makeBody(ROOT, acfg);
  const { nJ, S } = bodySkeleton(body, tJ, acfg);
  retarget(parts, tJ, nJ);
  for (const k in tJ) tJ[k].copy(nJ[k]);
  for (const [name, b] of Object.entries(BONE)) tJ[name].toArray(JOINTS, b * 3);
  const bb = bindBody(body, tJ);
  log('anatomy: body scale', S.toFixed(3), 'pelvis', tJ.pelvis.y.toFixed(3), 'hip', tJ.thighL.y.toFixed(3), 'shoulder', tJ.armL.y.toFixed(3), tJ.armL.x.toFixed(3),
    'elbow', tJ.foreL.y.toFixed(3), 'wrist', tJ.handL.y.toFixed(3), 'knee', tJ.shinL.y.toFixed(3), 'ankle', tJ.footL.y.toFixed(3), 'head', tJ.head.y.toFixed(3));
  let breadth = 0;
  for (let i = 0; i < bb.n; i++) if (Math.abs(bb.P[i * 3 + 1] - tJ.armL.y + 0.06) < 0.14) breadth = Math.max(breadth, Math.abs(bb.P[i * 3]));
  log('anatomy: shoulder breadth', (2 * breadth).toFixed(3), 'm');
  fitParts(parts, bb, tJ, acfg, log);
  if (process.env.BODY_OUT) await writeBodyGLB(bb, process.env.BODY_OUT);
}

// Winding: some exporters wind faces inconsistently. Every triangle is turned to face the way
// its stored normals point (back-face culling would punch holes in the helmet and cleats, and
// the levels of detail rebuild their normals from the winding). 'flip' turns a part inside out
// (the visor's surface faces the player's eyes; seen from outside it would vanish).
{
  let turned = 0;
  for (const p of parts) {
    if (p.rule.flip) for (let i = 0; i < p.BN.length; i++) p.BN[i] = -p.BN[i];
    for (let t = 0; t < p.idx.length; t += 3) {
      const a = p.idx[t], b = p.idx[t + 1], c = p.idx[t + 2];
      const ux = p.BP[b * 3] - p.BP[a * 3], uy = p.BP[b * 3 + 1] - p.BP[a * 3 + 1], uz = p.BP[b * 3 + 2] - p.BP[a * 3 + 2];
      const vx = p.BP[c * 3] - p.BP[a * 3], vy = p.BP[c * 3 + 1] - p.BP[a * 3 + 1], vz = p.BP[c * 3 + 2] - p.BP[a * 3 + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      const nx = p.BN[a * 3] + p.BN[b * 3] + p.BN[c * 3], ny = p.BN[a * 3 + 1] + p.BN[b * 3 + 1] + p.BN[c * 3 + 1], nz = p.BN[a * 3 + 2] + p.BN[b * 3 + 2] + p.BN[c * 3 + 2];
      if (fx * nx + fy * ny + fz * nz < 0) { p.idx[t + 1] = c; p.idx[t + 2] = b; turned++; }
    }
  }
  log('triangles turned to face their normals', turned);
}

// Rounded shoulder pads: the source's pads meet the arm at a hard outer corner, which reads as a
// box from the front. Everything near that corner (pads, jersey, sleeves, arm) is pulled onto a
// quarter circle in the front view, by the same smooth warp, so nothing pokes through; the warp
// fades out a little further away. Normals follow the warp (inverse transpose of its Jacobian).
if (CFG.roundShoulders) {
  const R = CFG.roundShoulders.r ?? 0.06, [dx, dy] = CFG.roundShoulders.corner ?? [0.05, 0.005];
  const cx = armX + dx - R, cy = tJ.armL.y + dy - R;
  const warp = (x, y) => {
    const sd = Math.sign(x) || 1, vx = x * sd - cx, vy = y - cy;
    if (vx <= 0 || vy <= 0) return [x, y];
    const L = Math.hypot(vx, vy), k0 = Math.max(vx, vy) / L, k = k0 + (1 - k0) * ss(R * 1.25, R * 2.2, L);
    return [sd * (cx + vx * k), cy + vy * k];
  };
  let moved = 0;
  for (const p of parts) for (let i = 0; i < p.n; i++) {
    const x = p.BP[i * 3], y = p.BP[i * 3 + 1], [x2, y2] = warp(x, y);
    if (x2 === x && y2 === y) continue;
    const e = 1e-4, [ax, ay] = warp(x + e, y), [bx, by] = warp(x, y + e);
    const j00 = (ax - x2) / e, j10 = (ay - y2) / e, j01 = (bx - x2) / e, j11 = (by - y2) / e, det = j00 * j11 - j01 * j10;
    const nx = p.BN[i * 3], ny = p.BN[i * 3 + 1], nz = p.BN[i * 3 + 2];
    const mx = (j11 * nx - j10 * ny) / det, my = (-j01 * nx + j00 * ny) / det, l = Math.hypot(mx, my, nz) || 1;
    p.BP[i * 3] = x2; p.BP[i * 3 + 1] = y2;
    p.BN[i * 3] = mx / l; p.BN[i * 3 + 1] = my / l; p.BN[i * 3 + 2] = nz / l;
    moved++;
  }
  log('shoulder pads rounded', moved);
}

// ---------------------------------------------------------------- 4. palette slots
const isArm = (b, sd) => (sd > 0 ? [BONE.armL, BONE.foreL] : [BONE.armR, BONE.foreR]).includes(b);
const HAND = [BONE.handL, BONE.handR];
const shY = tJ.armL.y, neckY = tJ.neck.y;
function texel(p, i) {
  if (!p.tex || !p.UV) return [p.factor[0], p.factor[1], p.factor[2]];
  let u = p.UV[i * 2] % 1, v = p.UV[i * 2 + 1] % 1; if (u < 0) u += 1; if (v < 0) v += 1;
  const x = Math.min(p.tex.w - 1, Math.floor(u * p.tex.w)), y = Math.min(p.tex.h - 1, Math.floor(v * p.tex.h));
  const o = (y * p.tex.w + x) * 4;
  return [p.tex.d[o] / 255 * p.factor[0], p.tex.d[o + 1] / 255 * p.factor[1], p.tex.d[o + 2] / 255 * p.factor[2]];
}
const lumOf = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const satOf = (c) => { const mx = Math.max(...c), mn = Math.min(...c); return mx > 0.02 ? (mx - mn) / mx : 0; };
const CLASSIFY = {
  // with a texture atlas the white parts of the cleat come from its mask instead
  shoe: (p, i) => (!CFG.atlas && lumOf(texel(p, i)) > 0.5 ? S.white : S.cleats),
  // Pants and jersey stay one colour here: their stripes, sleeve bands and collar are drawn by
  // the game's shader (crisp at any level of detail, and in each team's colours). Lettering,
  // numbers and makers' marks in the source textures are deliberately not carried over.
  pants: () => S.pants,
  shirt: () => S.jersey,
  skin: (p, i) => {
    const b = p.dom[i], y = p.BP[i * 3 + 1];
    if (HAND.includes(b)) return S.gloves;
    if (isArm(b, 1)) return S.sleeve;
    if (isArm(b, -1)) return S.sleeveR;
    if (b === BONE.head) return S.face;
    if (b === BONE.neck || (y > shY - 0.02 && y < tJ.head.y)) return S.neck;
    return S.skin;
  },
};
for (const p of parts) {
  p.slot = new Uint8Array(p.n); p.vr = new Uint8Array(p.n);
  const fixed = p.rule.slot != null ? S[p.rule.slot] : -1;
  if (p.rule.slot != null && fixed == null) throw new Error('Unknown slot ' + p.rule.slot);
  for (let i = 0; i < p.n; i++) {
    p.slot[i] = fixed >= 0 ? fixed : CLASSIFY[p.rule.classify](p, i);
    // the bare head inside the helmet is swapped for a cap on coaches
    p.vr[i] = p.rule.var || (p.group === 'skin' && p.slot[i] === S.face ? 1 : 0);
  }
}

// Stripes: the jersey's collar and sleeve hems get trim-coloured bands; for the pants and helmet
// each vertex stores its distance (m) to the stripe line and the game's shader draws a crisp
// team-coloured stripe down the outside of each leg and over the crown. 9 = no stripe nearby.
{
  const qk = (x, y, z) => `${Math.round(x * 2500)},${Math.round(y * 2500)},${Math.round(z * 2500)}`;
  const helmetBox = new THREE.Box3();
  for (const p of parts) if (p.group === 'helmet') for (let i = 0; i < p.n; i++) helmetBox.expandByPoint(new THREE.Vector3().fromArray(p.BP, i * 3));
  const hc = helmetBox.getCenter(new THREE.Vector3());
  let pantsTop = -Infinity; for (const p of parts) if (p.group === 'pants') for (let i = 1; i < p.BP.length; i += 3) pantsTop = Math.max(pantsTop, p.BP[i]);
  const kneeY = tJ.shinL.y;
  for (const p of parts) {
    p.trim = new Float32Array(p.n).fill(9);
    if (CFG.atlas && (p.group === 'shirt' || p.group === 'pants')) {
      // textured: the jersey's and pants' own trim comes from the atlas mask
    } else if (p.group === 'shirt') {
      // open edges of the jersey (welded by position): the collar and the two sleeve hems
      const id = new Map(), ids = new Uint32Array(p.n);
      for (let i = 0; i < p.n; i++) { const k = qk(p.BP[i * 3], p.BP[i * 3 + 1], p.BP[i * 3 + 2]); if (!id.has(k)) id.set(k, id.size); ids[i] = id.get(k); }
      const edges = new Map();
      for (let t = 0; t < p.idx.length; t += 3) for (let e = 0; e < 3; e++) {
        const a = ids[p.idx[t + e]], b = ids[p.idx[t + (e + 1) % 3]], k = a < b ? a * 1e7 + b : b * 1e7 + a;
        edges.set(k, (edges.get(k) || 0) + 1);
      }
      const open = new Set(); for (const [k, c] of edges) if (c === 1) { open.add(Math.floor(k / 1e7)); open.add(k % 1e7); }
      const pts = [];
      for (let i = 0; i < p.n; i++) {
        if (!open.has(ids[i])) continue;
        const x = p.BP[i * 3], y = p.BP[i * 3 + 1], z = p.BP[i * 3 + 2];
        const collar = y > shY - 0.07 && Math.abs(x) < 0.16;
        const hem = Math.abs(x) > armX - 0.1 && y < shY + 0.02 && y > shY - 0.3;
        if (collar || hem) pts.push(x, y, z);
      }
      for (let i = 0; i < p.n; i++) {
        const x = p.BP[i * 3], y = p.BP[i * 3 + 1], z = p.BP[i * 3 + 2];
        let best = 81;
        for (let k = 0; k < pts.length; k += 3) { const d = (pts[k] - x) ** 2 + (pts[k + 1] - y) ** 2 + (pts[k + 2] - z) ** 2; if (d < best) best = d; }
        p.trim[i] = Math.min(9, Math.sqrt(best));
      }
      log('jersey trim edges', pts.length / 3);
      // collar and sleeve-hem bands become trim-coloured triangles here, at full resolution: the
      // simplifier keeps colour borders as clean edges (a shader stripe would zig-zag across the
      // large triangles of the low-detail meshes)
      for (let i = 0; i < p.n; i++) { if (p.trim[i] < 0.024) p.slot[i] = S.trim; p.trim[i] = 9; }
    } else if (p.group === 'pants') {
      for (let i = 0; i < p.n; i++) {
        const x = p.BP[i * 3], y = p.BP[i * 3 + 1], z = p.BP[i * 3 + 2];
        if (y < kneeY + 0.02 || y > pantsTop - 0.035) continue;
        const sd = Math.sign(x) || 1, dx = (x - sd * hip.x) * sd, dz = z - hip.z;
        if (dx <= 0) continue;
        p.trim[i] = Math.abs(Math.atan2(dz, dx)) * Math.hypot(dx, dz);
      }
    } else if (p.group === 'helmet') {
      for (let i = 0; i < p.n; i++) {
        const x = p.BP[i * 3], y = p.BP[i * 3 + 1], z = p.BP[i * 3 + 2];
        if (y > hc.y - 0.01 && z < helmetBox.max.z - 0.05) p.trim[i] = Math.abs(x);
      }
    }
  }
}

// atlas coordinates: textured materials keep their own UVs inside their atlas cell; every other
// material gets a flat cell in its own colour (a rule's flatColor overrides it: a hex colour, or
// "skin" for the skin texture's typical colour)
const ATL = CFG.atlas || null;
const flatKeys = [], flatDefs = [];
for (const p of parts) {
  p.auv = new Float32Array(p.n * 2);
  if (!ATL) continue;
  let cell = !p.rule.flatColor && p.UV ? ATL.cells.find((c) => c.material === p.mat) : null;
  if (!cell) {
    const key = p.rule.flatColor ? 'color:' + p.rule.flatColor : 'mat:' + p.mat;
    let k = flatKeys.indexOf(key);
    if (k < 0) { k = flatKeys.length; flatKeys.push(key); flatDefs.push({ key, part: p }); }
    cell = { flat: k };
  }
  for (let i = 0; i < p.n; i++) {
    const [u, v] = atlasUv(ATL, cell, cell.rect ? p.UV[i * 2] : 0, cell.rect ? p.UV[i * 2 + 1] : 0);
    p.auv[i * 2] = u; p.auv[i * 2 + 1] = v;
  }
}
// a shrink-wrapped part's inner liner gets a flat cell of its own colour
const innerUv = {};
for (const r of CFG.rules) {
  if (!ATL || !r.wrap || !r.wrap.inner) continue;
  const key = 'color:' + r.wrap.inner;
  let k = flatKeys.indexOf(key);
  if (k < 0) { k = flatKeys.length; flatKeys.push(key); flatDefs.push({ key, part: { rule: { flatColor: r.wrap.inner }, rough: 0.85, metal: 0, factor: [0, 0, 0] } }); }
  innerUv[r.group] = atlasUv(ATL, { flat: k }, 0, 0);
}

// ---------------------------------------------------------------- 5. hidden surfaces
// Occluders are split by region so an arm hanging at the side in the bind pose neither hides
// nor shades the torso (it moves away in every animation).
// Limbs are tested apart from each other (an inner thigh is not hidden by the other leg: the legs part when running).
const regionOf = (b) => ([BONE.armL, BONE.foreL, BONE.handL].includes(b) ? 1 : [BONE.armR, BONE.foreR, BONE.handR].includes(b) ? 2
  : [BONE.thighL, BONE.shinL, BONE.footL].includes(b) ? 3 : [BONE.thighR, BONE.shinR, BONE.footR].includes(b) ? 4 : 0);
function buildBVH(regions) {
  const pos = [];
  for (const p of parts) for (let t = 0; t < p.idx.length; t += 3) {
    const a = p.idx[t], b = p.idx[t + 1], c = p.idx[t + 2];
    if (!regions.includes(regionOf(p.dom[a]))) continue;
    for (const k of [a, b, c]) pos.push(p.BP[k * 3], p.BP[k * 3 + 1], p.BP[k * 3 + 2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new MeshBVH(g, { maxLeafTris: 8 });
}
// what can hide a triangle: the torso and legs hide each other, but not the other leg; arms only themselves
const BVH = [[0, 3, 4], [1], [2], [0, 3], [0, 4]].map(buildBVH);
const DIRS = []; // evenly spread directions
for (let i = 0, n = 64; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; DIRS.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
const ray = new THREE.Ray();
function escapes(o, n, bvh, need) {
  let esc = 0;
  for (const d of DIRS) {
    if (d.dot(n) < 0.15) continue;
    ray.origin.copy(o).addScaledVector(n, 0.0015); ray.direction.copy(d);
    if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0, 3)) { if (++esc >= need) return true; }
  }
  return false;
}
// Skin under the jersey: the collar, arm holes and sleeve hems let rays out, so the test above
// keeps a band of it, and the lighter meshes (simplified apart from the jersey) then poke it
// through the jersey's flatter panels. Skin with the uniform close in front of it in every
// direction goes. Torso skin is tested against the torso's uniform (over the shoulders also the
// pads and sleeve caps; not at the armpits, which a raised arm opens), an upper arm only against
// its own sleeve (never the torso it hangs next to).
const COVER = new Set([S.jersey, S.trim, S.pants, S.white, S.dark]);
const UNDER = new Set([S.skin, S.neck, S.sleeve, S.sleeveR]);
const coverBVH = [[0], [1], [2], [0, 1, 2]].map((rs) => {
  const pos = [];
  for (const p of parts) for (let t = 0; t < p.idx.length; t += 3) {
    const a = p.idx[t], b = p.idx[t + 1], c = p.idx[t + 2];
    if (!rs.includes(regionOf(p.dom[a])) || !COVER.has(p.slot[a])) continue;
    for (const k of [a, b, c]) pos.push(p.BP[k * 3], p.BP[k * 3 + 1], p.BP[k * 3 + 2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new MeshBVH(g, { maxLeafTris: 8 });
});
function covered(o, n, bvh) {
  const t1 = new THREE.Vector3(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize(), t2 = n.clone().cross(t1);
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ray.origin.copy(o).addScaledVector(n, 0.001);
    ray.direction.copy(n).addScaledVector(t1, a * 0.6).addScaledVector(t2, b * 0.6).normalize();
    const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, 0.15);
    if (!h) return false;
  }
  return true;
}
{
  let culled = 0, total = 0, underUniform = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), O = new THREE.Vector3(), Nn = new THREE.Vector3();
  for (const p of parts) {
    if (p.rule.keep) continue; // thin see-through parts (the visor behind the facemask bars)
    const keep = [];
    for (let t = 0; t < p.idx.length; t += 3) {
      const a = p.idx[t], b = p.idx[t + 1], c = p.idx[t + 2];
      A.fromArray(p.BP, a * 3); B.fromArray(p.BP, b * 3); C.fromArray(p.BP, c * 3);
      O.copy(A).add(B).add(C).multiplyScalar(1 / 3);
      Nn.subVectors(B, A).cross(C.clone().sub(A));
      if (Nn.lengthSq() < 1e-14) continue; // degenerate
      Nn.normalize();
      // trust the stored normals for the facing (some exporters wind faces inconsistently)
      const sn = new THREE.Vector3().fromArray(p.BN, a * 3).add(new THREE.Vector3().fromArray(p.BN, b * 3)).add(new THREE.Vector3().fromArray(p.BN, c * 3));
      if (sn.dot(Nn) < 0) Nn.negate();
      total++;
      const bvh = BVH[regionOf(p.dom[a])];
      if (!(escapes(O, Nn, bvh, 2) || escapes(O, Nn.clone().negate(), bvh, 3))) { culled++; continue; }
      const rg = regionOf(p.dom[a]);
      if (UNDER.has(p.slot[a]) && rg <= 2 && covered(O, Nn, coverBVH[rg === 0 && O.y > shY - 0.05 ? 3 : rg])) { underUniform++; continue; }
      keep.push(a, b, c);
    }
    p.idx = Uint32Array.from(keep);
  }
  log('hidden triangles dropped', culled, 'of', total, `+ ${underUniform} skin under the uniform`, `(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}

// ---------------------------------------------------------------- 6. simplify per part and LOD
await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true; // for the Prune flag
const groups = [...new Set(parts.map((p) => p.group))];
function weldGroup(g) {
  // one vertex per (position, slot, variant): attribute seams the simplifier keeps intact
  const map = new Map(), V = [], I = [];
  const q = (v) => Math.round(v * 2500) / 2500; // 0.4 mm: also closes cracks between split meshes
  for (const p of parts) {
    if (p.group !== g) continue;
    for (let t = 0; t < p.idx.length; t += 3) {
      // one slot per triangle (the majority of its corners), so colour borders are crisp edges
      // instead of colours blending across a triangle
      const c = [p.idx[t], p.idx[t + 1], p.idx[t + 2]];
      const sa = p.slot[c[0]], sb = p.slot[c[1]], sc = p.slot[c[2]];
      const sl = sb === sc ? sb : sa;
      const vr = Math.max(p.vr[c[0]], p.vr[c[1]], p.vr[c[2]]);
      for (const i of c) {
        const x = q(p.BP[i * 3]), y = q(p.BP[i * 3 + 1]), z = q(p.BP[i * 3 + 2]);
        const u = p.auv[i * 2], v = p.auv[i * 2 + 1];
        const key = `${x},${y},${z},${sl},${vr},${Math.round(u * 8192)},${Math.round(v * 8192)}`;
        let k = map.get(key);
        if (k === undefined) { k = V.length; map.set(key, k); V.push({ x, y, z, u, v, slot: sl, vr, b0: p.b0[i], b1: p.b1[i], w1: p.w1[i], dom: p.dom[i], trim: p.trim[i], nx: p.BN[i * 3], ny: p.BN[i * 3 + 1], nz: p.BN[i * 3 + 2] }); }
        I.push(k);
      }
    }
  }
  // drop triangles that collapsed in the weld
  const J2 = [];
  for (let t = 0; t < I.length; t += 3) if (I[t] !== I[t + 1] && I[t + 1] !== I[t + 2] && I[t] !== I[t + 2]) J2.push(I[t], I[t + 1], I[t + 2]);
  const P = new Float32Array(V.length * 3); V.forEach((v, k) => { P[k * 3] = v.x; P[k * 3 + 1] = v.y; P[k * 3 + 2] = v.z; });
  // the source's normals ride along, so the simplifier keeps curved surfaces curved even where
  // the source mesh is built from flat pieces (the helmet shell)
  const A = new Float32Array(V.length * 3); V.forEach((v, k) => { A[k * 3] = v.nx; A[k * 3 + 1] = v.ny; A[k * 3 + 2] = v.nz; });
  return { V, P, A, I: Uint32Array.from(J2) };
}
const welded = Object.fromEntries(groups.map((g) => [g, weldGroup(g)]));
const NW = CFG.normalWeight ?? 0.5; // how much the simplifier cares about normals vs. positions
function simplifyGroup(W, targetTris) {
  if (W.I.length / 3 <= targetTris) return { I: W.I, V: W.V };
  let best = W.I;
  for (const flags of [[], ['Prune']]) {
    let err = 0.02;
    for (let k = 0; k < 6; k++, err *= 2.5) {
      const [I] = MeshoptSimplifier.simplifyWithAttributes(W.I, W.P, 3, W.A, 3, [NW, NW, NW], null, targetTris * 3, err, flags);
      if (I.length / 3 < targetTris * 0.5) break; // pruned away whole pieces: not this way
      if (I.length < best.length) best = I;
      if (I.length / 3 <= targetTris * 1.1) return { I, V: W.V };
    }
  }
  // many tiny separate pieces or tangled topology (helmet hardware, cleat studs): cluster the rest
  return cluster(W, best, targetTris);
}
// Shrink-wrap, for a part whose source mesh is too tangled to simplify (the helmet shell is a
// soup of overlapping, non-manifold patches): the outermost surface as seen from the part's
// centre is recorded in a cube map of distances, a geodesic sphere is pulled onto it at the
// level of detail's budget, and the sphere is clipped where the part ends (the face opening,
// the neck hole), with the cut placed on the rim. Optional dark inner liner, so the inside of the
// shell is never see-through.
const wrapMaps = new Map();
function wrapMap(W, opt) {
  if (wrapMaps.has(W)) return wrapMaps.get(W);
  const P = W.P, n = P.length / 3, N = opt.res || 192;
  const b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { b[a * 2] = Math.min(b[a * 2], P[i * 3 + a]); b[a * 2 + 1] = Math.max(b[a * 2 + 1], P[i * 3 + a]); }
  const off = opt.centre || [0, 0, 0];
  const C = [(b[0] + b[1]) / 2 + off[0], (b[2] + b[3]) / 2 + off[1], (b[4] + b[5]) / 2 + off[2]];
  const D = new Float32Array(6 * N * N).fill(-1), SRC = new Int32Array(6 * N * N).fill(-1);
  const coord = (x, y, z) => {
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    let f, u, v, m;
    if (ax >= ay && ax >= az) { f = x > 0 ? 0 : 1; m = ax; u = y; v = z; } else if (ay >= az) { f = y > 0 ? 2 : 3; m = ay; u = x; v = z; } else { f = z > 0 ? 4 : 5; m = az; u = x; v = y; }
    return [f, (u / m * 0.5 + 0.5) * N - 0.5, (v / m * 0.5 + 0.5) * N - 0.5];
  };
  const texel = (x, y, z) => { const [f, u, v] = coord(x, y, z); return f * N * N + Math.min(N - 1, Math.max(0, Math.round(v))) * N + Math.min(N - 1, Math.max(0, Math.round(u))); };
  const step = 2 / N; // texel angle at a face's centre
  const I = W.I;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], bb = I[t + 1], c = I[t + 2];
    const pa = [P[a * 3] - C[0], P[a * 3 + 1] - C[1], P[a * 3 + 2] - C[2]], pb = [P[bb * 3] - C[0], P[bb * 3 + 1] - C[1], P[bb * 3 + 2] - C[2]], pc = [P[c * 3] - C[0], P[c * 3 + 1] - C[1], P[c * 3 + 2] - C[2]];
    const d = Math.max(1e-4, Math.min(Math.hypot(...pa), Math.hypot(...pb), Math.hypot(...pc)));
    const e = Math.max(Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]), Math.hypot(pb[0] - pc[0], pb[1] - pc[1], pb[2] - pc[2]), Math.hypot(pa[0] - pc[0], pa[1] - pc[1], pa[2] - pc[2]));
    const k = Math.min(48, Math.max(1, Math.ceil(e / (d * step * 0.6))));
    for (let i = 0; i <= k; i++) for (let j = 0; i + j <= k; j++) {
      const wa = 1 - (i + j) / k, wb = i / k, wc = j / k;
      const x = pa[0] * wa + pb[0] * wb + pc[0] * wc, y = pa[1] * wa + pb[1] * wb + pc[1] * wc, z = pa[2] * wa + pb[2] * wb + pc[2] * wc;
      const r = Math.hypot(x, y, z); if (r < 1e-5) continue;
      const tx = texel(x, y, z);
      if (r > D[tx]) { D[tx] = r; SRC[tx] = wa >= wb && wa >= wc ? a : wb >= wc ? bb : c; }
    }
  }
  // close pinholes between samples (never grows the rim: a texel needs most neighbours filled)
  for (let pass = 0; pass < 2; pass++) {
    const D2 = D.slice();
    for (let f = 0; f < 6; f++) for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const o = f * N * N + y * N + x; if (D[o] >= 0) continue;
      let s = 0, cnt = 0, src = -1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = o + dy * N + dx; if (D[q] >= 0) { s += D[q]; cnt++; src = SRC[q]; } }
      if (cnt >= 5) { D2[o] = s / cnt; SRC[o] = src; }
    }
    D.set(D2);
  }
  // distance in a direction (bilinear over filled texels), or -1 past the part's edge
  const sample = (x, y, z) => {
    const [f, u, v] = coord(x, y, z);
    const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
    let s = 0, w = 0, near = -1, src = -1, best = -1;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const xx = Math.min(N - 1, Math.max(0, x0 + i)), yy = Math.min(N - 1, Math.max(0, y0 + j)), o = f * N * N + yy * N + xx;
      const ww = (i ? fx : 1 - fx) * (j ? fy : 1 - fy);
      if (D[o] >= 0) { s += D[o] * ww; w += ww; if (ww > best) { best = ww; src = SRC[o]; near = D[o]; } }
    }
    if (best < 0) return null;
    // the nearest texel decides whether this direction is on the part (keeps the rim sharp)
    const o = f * N * N + Math.min(N - 1, Math.max(0, Math.round(v))) * N + Math.min(N - 1, Math.max(0, Math.round(u)));
    if (D[o] < 0) return null;
    return { r: w > 0.25 ? s / w : near, src };
  };
  const m = { C, sample };
  wrapMaps.set(W, m);
  return m;
}
function geodesic(f) {
  const t = (1 + Math.sqrt(5)) / 2;
  const B = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const dirs = [], keys = new Map(), tris = [];
  const vid = (p) => {
    const l = Math.hypot(...p), d = [p[0] / l, p[1] / l, p[2] / l], k = d.map((x) => Math.round(x * 1e6)).join();
    let i = keys.get(k); if (i === undefined) { i = dirs.length; keys.set(k, i); dirs.push(d); }
    return i;
  };
  for (const [ia, ib, ic] of F) {
    const A = B[ia], Bb = B[ib], Cc = B[ic], g = [];
    for (let i = 0; i <= f; i++) { g[i] = []; for (let j = 0; i + j <= f; j++) g[i][j] = vid([0, 1, 2].map((a) => A[a] + (Bb[a] - A[a]) * i / f + (Cc[a] - A[a]) * j / f)); }
    for (let i = 0; i < f; i++) for (let j = 0; i + j < f; j++) {
      tris.push(g[i][j], g[i + 1][j], g[i][j + 1]);
      if (i + j < f - 1) tris.push(g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]);
    }
  }
  return { dirs, tris };
}
function wrapGroup(W, targetTris, opt, inner) {
  const M = wrapMap(W, opt), C = M.C;
  // coverage, to pick the sphere's frequency for the budget (the liner doubles the count)
  const probe = geodesic(12); let on = 0;
  for (const d of probe.dirs) if (M.sample(...d)) on++;
  const cover = Math.max(0.05, on / probe.dirs.length), layers = inner ? 2 : 1;
  const f = Math.max(3, Math.round(Math.sqrt(targetTris / layers / (20 * cover))));
  const G = geodesic(f), jump = opt.jump ?? 0.18;
  const S0 = G.dirs.map((d) => M.sample(...d));
  const V = [], I = [], vids = new Map();
  const vert = (key, d, s) => {
    let i = vids.get(key); if (i !== undefined) return i;
    i = V.length; vids.set(key, i);
    V.push({ ...W.V[s.src], x: C[0] + d[0] * s.r, y: C[1] + d[1] * s.r, z: C[2] + d[2] * s.r, nx: 0, ny: 0, nz: 0 });
    return i;
  };
  const mid = (ia, ib) => {
    // the rim between an on-part and an off-part direction, found by bisection
    const key = ia < ib ? `${ia}_${ib}` : `${ib}_${ia}`;
    if (vids.has(key)) return vids.get(key);
    const A = G.dirs[ia], Bd = G.dirs[ib];
    let lo = 0, hi = 1, s = S0[ia];
    for (let k = 0; k < 8; k++) {
      const t = (lo + hi) / 2, p = [A[0] + (Bd[0] - A[0]) * t, A[1] + (Bd[1] - A[1]) * t, A[2] + (Bd[2] - A[2]) * t];
      const q = M.sample(...p); if (q) { lo = t; s = q; } else hi = t;
    }
    const p = [A[0] + (Bd[0] - A[0]) * lo, A[1] + (Bd[1] - A[1]) * lo, A[2] + (Bd[2] - A[2]) * lo], l = Math.hypot(...p);
    return vert(key, [p[0] / l, p[1] / l, p[2] / l], s);
  };
  const T = G.tris;
  for (let t = 0; t < T.length; t += 3) {
    const c = [T[t], T[t + 1], T[t + 2]], ok = c.map((i) => !!S0[i]), n = ok.filter(Boolean).length;
    if (n === 0) continue;
    if (n === 3) {
      const r = c.map((i) => S0[i].r);
      if (Math.max(...r) / Math.min(...r) > 1 + jump) continue; // a step to some other surface
      I.push(...c.map((i) => vert(i, G.dirs[i], S0[i])));
      continue;
    }
    // rotate so the corners read in their winding order starting from the odd one out
    let k = 0;
    if (n === 1) k = ok.indexOf(true); else k = ok.indexOf(false);
    const a = c[k], b2 = c[(k + 1) % 3], c2 = c[(k + 2) % 3];
    if (n === 1) I.push(vert(a, G.dirs[a], S0[a]), mid(a, b2), mid(a, c2));
    else {
      // a is off the part; b2, c2 are on it
      const ab = mid(b2, a), ac = mid(c2, a), vb = vert(b2, G.dirs[b2], S0[b2]), vc = vert(c2, G.dirs[c2], S0[c2]);
      I.push(vb, vc, ac, vb, ac, ab);
    }
  }
  // outward winding and smooth normals from the wrapped surface
  for (let t = 0; t < I.length; t += 3) {
    const a = V[I[t]], b = V[I[t + 1]], c = V[I[t + 2]];
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const ox = (a.x + b.x + c.x) / 3 - C[0], oy = (a.y + b.y + c.y) / 3 - C[1], oz = (a.z + b.z + c.z) / 3 - C[2];
    if (fx * ox + fy * oy + fz * oz < 0) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; fx = -fx; fy = -fy; fz = -fz; }
    for (const v of [a, b, c]) { v.nx += fx; v.ny += fy; v.nz += fz; }
  }
  for (const v of V) { const l = Math.hypot(v.nx, v.ny, v.nz) || 1; v.nx /= l; v.ny /= l; v.nz /= l; }
  if (inner) {
    // the liner: the same surface, moved in by the shell's thickness, facing inward, dark
    const base = V.length, th = opt.thickness ?? 0.008;
    for (let i = 0; i < base; i++) {
      const v = V[i];
      V.push({ ...v, x: v.x - v.nx * th, y: v.y - v.ny * th, z: v.z - v.nz * th, nx: -v.nx, ny: -v.ny, nz: -v.nz, slot: S.dark, u: inner[0], v: inner[1] });
    }
    const n0 = I.length;
    for (let t = 0; t < n0; t += 3) I.push(base + I[t], base + I[t + 2], base + I[t + 1]);
  }
  return { I: Uint32Array.from(I), V };
}

// Vertex clustering: snap vertices to a grid (per slot, so colour borders stay), one vertex per
// cell at the cell's average position, drop collapsed triangles. Coarser than the simplifier,
// but it always reaches the budget.
function cluster(W, I, targetTris) {
  const run = (h) => {
    // positions are averaged per grid cell and slot (so neighbouring pieces stay joined); a cell
    // keeps one vertex per atlas region, so it never joins far-apart pieces of the texture
    const pcells = new Map(), cells = new Map(), cellOf = new Map();
    for (const k of I) {
      if (cellOf.has(k)) continue;
      const v = W.V[k], pk = `${Math.floor(v.x / h)},${Math.floor(v.y / h)},${Math.floor(v.z / h)},${v.slot}`;
      let pc = pcells.get(pk); if (!pc) { pc = { sx: 0, sy: 0, sz: 0, n: 0 }; pcells.set(pk, pc); }
      pc.sx += v.x; pc.sy += v.y; pc.sz += v.z; pc.n++;
      const key = `${pk},${Math.floor(v.u * 24)},${Math.floor(v.v * 24)}`;
      let c = cells.get(key); if (!c) { c = { pc, k, id: cells.size }; cells.set(key, c); }
      cellOf.set(k, c);
    }
    const out = [], seen = new Set();
    for (let t = 0; t < I.length; t += 3) {
      const a = cellOf.get(I[t]).id, b = cellOf.get(I[t + 1]).id, c = cellOf.get(I[t + 2]).id;
      if (a === b || b === c || a === c) continue;
      const key = [a, b, c].sort((x, y) => x - y).join(',');
      if (seen.has(key)) continue;
      seen.add(key); out.push(a, b, c);
    }
    return { out, cells };
  };
  let lo = 0.002, hi = 0.2, best = run(hi);
  for (let k = 0; k < 14; k++) {
    const h = Math.sqrt(lo * hi), r = run(h);
    if (r.out.length / 3 > targetTris) lo = h; else { hi = h; best = r; }
  }
  const V = new Array(best.cells.size);
  for (const c of best.cells.values()) V[c.id] = { ...W.V[c.k], x: c.pc.sx / c.pc.n, y: c.pc.sy / c.pc.n, z: c.pc.sz / c.pc.n };
  return { I: Uint32Array.from(best.out), V };
}

// ---------------------------------------------------------------- 7. assemble, AO, numbers, write
const outDir = path.resolve(ROOT, CFG.out);
fs.mkdirSync(outDir, { recursive: true });
const armTop = shY - 0.1; // where the bare arm starts under the jersey sleeve (refined below)
const manifest = { id: CFG.id, title: CFG.title, generated: new Date().toISOString().slice(0, 10), source: CFG.source,
  credit: { title: meta.title || CFG.title, author: meta.author || null, license: meta.license || null, url: meta.source || null }, lods: [] };

// arm coordinate for tattoos and 3/4 sleeves: from the top of the wristband (or glove) up to
// the jersey sleeve hem, on the left arm
let armHem = -Infinity, bandTop = -Infinity, gloveTop = -Infinity;
for (const p of parts) for (let i = 0; i < p.n; i++) {
  const d = p.dom[i]; if (d !== BONE.armL && d !== BONE.foreL && d !== BONE.handL) continue;
  const y = p.BP[i * 3 + 1];
  if (p.slot[i] === S.sleeve) armHem = Math.max(armHem, y);
  if (p.group === 'bands') bandTop = Math.max(bandTop, y);
  if (p.slot[i] === S.gloves) gloveTop = Math.max(gloveTop, y);
}
if (!isFinite(armHem)) armHem = armTop;
let wristTop = isFinite(bandTop) ? bandTop : isFinite(gloveTop) ? gloveTop : tJ.handL.y + 0.06;
if (wristTop > armHem - 0.1) wristTop = tJ.handL.y + 0.06;

// jersey number panels, scaled from the game's original athlete (shoulders at 1.435)
const front = { w: 0.25, y0: shY - 0.3, h: 0.2 }, back = { w: 0.3, y0: shY - 0.345, h: 0.27 };
const shoulderUv = (x, y, z, kind) => [((Math.sign(x) || 1) * -(z - tJ.armL.z) + 0.068) / 0.136, (y - (shY - 0.11)) / 0.1, kind];
function numUv(x, y, z, nx, nz, slot, dom) {
  if (slot !== S.jersey) return [0, 0, 0];
  const sd = Math.sign(x) || 1;
  // the sleeve number goes on the sleeve only: not on the chest or pads beside it
  if (Math.abs(x) > armX - 0.06 && nx * sd > 0.35 && y > shY - 0.12 && y < shY + 0.04 && (dom === BONE.armL || dom === BONE.armR))
    return shoulderUv(x, y, z, 2);
  return nz >= 0 ? [(x + front.w / 2) / front.w, (y - front.y0) / front.h, 1] : [(-x + back.w / 2) / back.w, (y - back.y0) / back.h, -1];
}
function bakeAO(P, Nrm, dom) {
  const n = P.length / 3, ao = new Float32Array(n);
  const o = new THREE.Vector3(), nn = new THREE.Vector3(), hits = [];
  const R = 0.22;
  for (let i = 0; i < n; i++) {
    o.fromArray(P, i * 3); nn.fromArray(Nrm, i * 3);
    const bvh = BVH[regionOf(dom[i])];
    let occ = 0, wsum = 0;
    for (const d of DIRS) {
      const c = d.dot(nn); if (c < 0.1) continue;
      ray.origin.copy(o).addScaledVector(nn, 0.004); ray.direction.copy(d);
      const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, R);
      if (h) occ += c * (1 - h.distance / R);
      wsum += c;
    }
    ao[i] = clamp(1 - 1.35 * occ / Math.max(wsum, 1e-6), 0.3, 1);
  }
  return ao;
}

// ---- 8. the texture atlas (albedo, normal, roughness/metal, team-colour mask)
let atlasFiles = null;
if (ATL) {
  const sources = {};
  for (const p of parts) if (p.mat && p.tex && !sources[p.mat]) sources[p.mat] = { base: p.tex, normal: p.nrm, mr: p.mrTex, factor: p.factor, rough: p.rough, metal: p.metal };
  const skinCell = ATL.cells.find((c) => c.skin);
  const flats = (classes) => flatDefs.map(({ key, part }) => {
    const fc = part.rule.flatColor;
    let color;
    if (fc === 'skin') color = classes[skinCell.key || skinCell.material].base;
    else if (fc) color = [...fc.replace('#', '').match(/../g)].map((h) => toLin(parseInt(h, 16) / 255));
    else color = [part.factor[0], part.factor[1], part.factor[2]];
    // a rule can set the finish (the source's clearcoat is not read: a glossy shell needs it here)
    return { color, rough: part.rule.rough ?? part.rough, metal: part.rule.metal ?? part.metal, key };
  });
  const atlas = buildAtlas(ATL, sources, flats, log);
  // the jersey's cloth: weave turned down, folds sculpted in (lib/fabric.mjs)
  const fab = ATL.fabric && ATL.cells.find((c) => c.material === ATL.fabric.material);
  if (fab) {
    const Pt = [], Ut = [], Rt = [];
    const armBone = new Set([BONE.armL, BONE.armR, BONE.foreL, BONE.foreR]);
    for (const p of parts) {
      if (p.mat !== fab.material || p.rule.flatColor) continue;
      for (let t = 0; t < p.idx.length; t += 3) {
        let arm = 0;
        for (let k = 0; k < 3; k++) {
          const i = p.idx[t + k];
          Pt.push(p.BP[i * 3], p.BP[i * 3 + 1], p.BP[i * 3 + 2]); Ut.push(p.auv[i * 2], p.auv[i * 2 + 1]);
          arm += armBone.has(p.dom[i]);
        }
        Rt.push(arm >= 2 ? 1 : 0);
      }
    }
    let waist = -Infinity; for (const p of parts) if (p.group === 'pants') for (let i = 1; i < p.BP.length; i += 3) waist = Math.max(waist, p.BP[i]);
    finishShirt(atlas, fab, { P: Float32Array.from(Pt), UV: Float32Array.from(Ut), R: Uint8Array.from(Rt) }, { yS: shY, armX, armZ: tJ.armL.z, waist }, log, ATL.fabric.flatten || []);
  }
  atlasFiles = writeAtlas(atlas, outDir, ATL.files, log);
  if (skinCell) atlasFiles.skin = atlas.classes[skinCell.key || skinCell.material].base;
  atlasFiles.flatRegion = [ATL.flat[0] / ATL.size, ATL.flat[1] / ATL.size, (ATL.flat[0] + ATL.flat[2]) / ATL.size, (ATL.flat[1] + ATL.flat[3]) / ATL.size];
  manifest.atlas = atlasFiles;
}

for (let li = 0; li < CFG.lods.length; li++) {
  const target = CFG.lods[li];
  const pos = [], nor = [], uvs = [], slot = [], jnt = [], wgt = [], num = [], vr = [], dom = [], trim = [], idx = [];
  for (const g of groups) {
    const W = welded[g];
    const want = Math.max(12, Math.round(target * (CFG.budget[g] ?? 0.02)));
    const wrapRule = CFG.rules.find((r) => r.group === g && r.wrap);
    const R = wrapRule ? wrapGroup(W, want, wrapRule.wrap === true ? {} : wrapRule.wrap, innerUv[g]) : simplifyGroup(W, want), I = R.I, V = R.V;
    if (process.env.VERBOSE) log(`  ${g}: ${W.I.length / 3} -> ${I.length / 3} (want ${want}), ${W.V.length} verts`);
    // compact; normals smooth across slot seams (by position)
    const remap = new Map(); const local = [];
    for (const k of I) { if (!remap.has(k)) { remap.set(k, local.length); local.push(k); } }
    const base = pos.length / 3;
    const acc = new Map(), srcN = new Map();
    const keyOf = (v) => `${v.x},${v.y},${v.z}`;
    for (const k of local) { const v = V[k], key = keyOf(v), s = srcN.get(key) || [0, 0, 0]; s[0] += v.nx; s[1] += v.ny; s[2] += v.nz; srcN.set(key, s); }
    for (let t = 0; t < I.length; t += 3) {
      const a = V[I[t]], b = V[I[t + 1]], c = V[I[t + 2]];
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; // area-weighted
      for (const v of [a, b, c]) { const k = keyOf(v); const s = acc.get(k) || [0, 0, 0]; s[0] += fx; s[1] += fy; s[2] += fz; acc.set(k, s); }
    }
    for (const k of local) {
      const v = V[k], s = acc.get(keyOf(v)), l = Math.hypot(...s), n = srcN.get(keyOf(v)), ln = Math.hypot(...n);
      pos.push(v.x, v.y, v.z); uvs.push(v.u, v.v);
      // the source's own (smooth) normal; the simplified faces' normal where it has none
      if (ln > 1e-6) nor.push(n[0] / ln, n[1] / ln, n[2] / ln);
      else if (l > 1e-9) nor.push(s[0] / l, s[1] / l, s[2] / l); else nor.push(0, 1, 0);
      slot.push(v.slot); vr.push(v.vr); dom.push(v.dom); trim.push(v.trim);
      jnt.push(v.b0, v.b1, 0, 0); wgt.push(1 - v.w1, v.w1, 0, 0);
    }
    for (const k of I) idx.push(base + remap.get(k));
  }
  const P = Float32Array.from(pos), Nn = Float32Array.from(nor);
  const nv = P.length / 3;
  for (let i = 0; i < nv; i++) num.push(...numUv(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], Nn[i * 3], Nn[i * 3 + 2], slot[i], dom[i]));
  // a triangle that joins the sleeve number to the chest or back would blend two projections and
  // smear pieces of the digits across it: its other corners take the sleeve's projection, numberless
  for (let t = 0; t < idx.length; t += 3) {
    const k = [idx[t], idx[t + 1], idx[t + 2]];
    if (!k.some((i) => num[i * 3 + 2] === 2)) continue;
    for (const i of k) {
      if (num[i * 3 + 2] === 2 || slot[i] !== S.jersey) continue;
      // a corner inside its own front or back number keeps it (big low-detail triangles reach in)
      const u = num[i * 3], v = num[i * 3 + 1];
      if (u > -0.15 && u < 1.15 && v > -0.15 && v < 1.15) continue;
      num.splice(i * 3, 3, ...shoulderUv(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0));
    }
  }
  const ao = bakeAO(P, Nn, dom);
  for (let i = 0; i < nv; i++) if (slot[i] === S.face) ao[i] *= 0.85;

  // ---- write a skinned GLB on the game skeleton, with the palette data as custom attributes
  const out = new Document();
  const buf = out.createBuffer();
  const acc = (type, arr) => out.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const prim = out.createPrimitive()
    .setAttribute('POSITION', acc('VEC3', P))
    .setAttribute('NORMAL', acc('VEC3', Nn))
    .setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(jnt)))
    .setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(wgt)))
    .setAttribute('_SLOT', acc('SCALAR', Uint8Array.from(slot)))
    .setAttribute('_NUMUV', acc('VEC3', Float32Array.from(num)))
    .setAttribute('_AO', acc('SCALAR', ao))
    .setAttribute('_VAR', acc('SCALAR', Uint8Array.from(vr)))
    .setAttribute('_TRIM', acc('SCALAR', Float32Array.from(trim)))
    .setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.from(uvs)))
    .setIndices(acc('SCALAR', nv > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx)))
    .setMaterial(out.createMaterial('athlete').setBaseColorFactor([0.8, 0.8, 0.8, 1]).setRoughnessFactor(0.6));
  const mesh = out.createMesh('athlete').addPrimitive(prim);
  const names = Object.keys(BONE);
  const jn = names.map((nm) => out.createNode(nm));
  for (let b = 0; b < NB; b++) {
    const p = PARENT[b];
    const t = [JOINTS[b * 3] - (p >= 0 ? JOINTS[p * 3] : 0), JOINTS[b * 3 + 1] - (p >= 0 ? JOINTS[p * 3 + 1] : 0), JOINTS[b * 3 + 2] - (p >= 0 ? JOINTS[p * 3 + 2] : 0)];
    jn[b].setTranslation(t);
    if (p >= 0) jn[p].addChild(jn[b]);
  }
  const ibmArr = new Float32Array(NB * 16);
  for (let b = 0; b < NB; b++) ibmArr.set(new THREE.Matrix4().makeTranslation(-JOINTS[b * 3], -JOINTS[b * 3 + 1], -JOINTS[b * 3 + 2]).toArray(), b * 16);
  const sk = out.createSkin('rig').setSkeleton(jn[0]).setInverseBindMatrices(acc('MAT4', ibmArr));
  for (const j of jn) sk.addJoint(j);
  const body = out.createNode('athlete').setMesh(mesh).setSkin(sk);
  out.createScene('athlete').addChild(jn[0]).addChild(body);
  // sole of the cleat relative to the ankle (keeps feet on the ground), arm range, helmet size
  let heelZ = Infinity, toeZ = -Infinity, soleY = Infinity;
  for (let i = 0; i < nv; i++) if (dom[i] === BONE.footL) { heelZ = Math.min(heelZ, P[i * 3 + 2]); toeZ = Math.max(toeZ, P[i * 3 + 2]); soleY = Math.min(soleY, P[i * 3 + 1]); }
  const ank = tJ.footL;
  let hc = new THREE.Box3();
  for (let i = 0; i < nv; i++) if (slot[i] === S.helmet) hc.expandByPoint(new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
  const rig = {
    joints: Array.from(JOINTS, (v) => +v.toFixed(4)),
    sole: [[0, +(soleY - ank.y).toFixed(4), +(heelZ - ank.z + 0.015).toFixed(4)], [0, +(soleY - ank.y + 0.003).toFixed(4), +(toeZ - ank.z - 0.015).toFixed(4)]],
    body: { hip: +tJ.thighL.y.toFixed(4), pelvis: +tJ.pelvis.y.toFixed(4), shoulderY: +shY.toFixed(4), eye: +(tJ.head.y + 0.075).toFixed(4), height: CFG.heightToHelmetTop },
    arm: { x: +armX.toFixed(4), z: +tJ.armL.z.toFixed(4), y0: +wristTop.toFixed(4), y1: +armHem.toFixed(4) },
    brand: { x: -0.072, y: +(neckY - 0.07).toFixed(4) },
    helmet: { min: hc.min.toArray().map((v) => +v.toFixed(4)), max: hc.max.toArray().map((v) => +v.toFixed(4)) },
  };
  out.getRoot().setExtras({ gridiron: { version: 1, rig, atlas: atlasFiles, credit: manifest.credit, source: CFG.source } });
  const file = `athlete_lod${li}.glb`;
  const bytes = await new NodeIO().writeBinary(out);
  fs.writeFileSync(path.join(outDir, file), bytes);
  const tris = idx.length / 3;
  manifest.lods.push({ file, triangles: tris, vertices: nv, bytes: bytes.length });
  manifest.rig = rig;
  log(`LOD${li}: ${tris} triangles, ${nv} vertices, ${(bytes.length / 1024).toFixed(0)} KB -> ${path.relative(ROOT, path.join(outDir, file))}`);
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
log('done in', ((Date.now() - t0) / 1000).toFixed(0), 's');
