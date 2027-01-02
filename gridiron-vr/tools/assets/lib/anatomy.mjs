// The athlete's anatomy: an athletic body made from MakeHuman's CC0 data (lib/makehuman.mjs),
// posed onto the game skeleton, and the imported model fitted to it.
//
// The imported model keeps its skeleton, textures, helmet, hands and cleats. Its skin takes the
// new body's shape exactly; the jersey, pants, socks, belt and wristbands are fitted over it like
// real gear: tight to the body, over shoulder pads (broad and square at the top, a collar opening
// round the neck, caps over the deltoids), thigh and knee pads. Everything happens in the game's
// bind pose (arms and legs straight down), so animation is unchanged.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BONE, NB } from '../../../js/actors/rig.js';
import { readBase, applyTargets, humanTargets, groupMesh, jointPositions, vertexNormals } from './makehuman.mjs';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// MakeHuman bone -> game bone (js/actors/rig.js)
function gameBone(n) {
  const side = n.endsWith('.L') ? 'L' : n.endsWith('.R') ? 'R' : '';
  const b = n.replace(/\.[LR]$/, '');
  if (b === 'root' || b === 'spine05' || b === 'pelvis') return BONE.pelvis;
  if (b === 'spine04' || b === 'spine03') return BONE.spine;
  if (b === 'spine02' || b === 'spine01' || b === 'breast') return BONE.chest;
  if (/^neck/.test(b)) return BONE.neck;
  if (b === 'clavicle' || b === 'shoulder01') return BONE['clav' + side];
  if (/^upperarm/.test(b)) return BONE['arm' + side];
  if (/^lowerarm/.test(b)) return BONE['fore' + side];
  if (b === 'wrist' || /^metacarpal|^finger/.test(b)) return BONE['hand' + side];
  if (/^upperleg/.test(b)) return BONE['thigh' + side];
  if (/^lowerleg/.test(b)) return BONE['shin' + side];
  if (b === 'foot' || /^toe/.test(b)) return BONE['foot' + side];
  return BONE.head; // the head and every face bone
}

// The body, in MakeHuman's own pose (metres), with game-bone weights and landmark joints.
export function makeBody(ROOT, acfg) {
  const dir = path.resolve(ROOT, acfg.makehuman);
  const base = readBase(path.join(dir, 'base.obj'));
  const pos = applyTargets(base, path.join(dir, 'targets'), humanTargets(acfg.body, acfg.local, acfg.sex || 'male'));
  const m = groupMesh(base, pos, 'body');
  const skel = JSON.parse(fs.readFileSync(path.join(dir, 'default.mhskel'), 'utf8'));
  const { bone } = jointPositions(skel, pos);
  const V = (a) => new THREE.Vector3(...a);
  const J = {
    pelvis: V(bone('spine05').head), spine: V(bone('spine04').head), chest: V(bone('spine02').head),
    neck: V(bone('neck01').head), head: V(bone('head').head),
  };
  for (const s of ['L', 'R']) {
    J['clav' + s] = V(bone('clavicle.' + s).head); J['arm' + s] = V(bone('upperarm01.' + s).head);
    J['fore' + s] = V(bone('lowerarm01.' + s).head); J['hand' + s] = V(bone('wrist.' + s).head);
    J['finger' + s] = V(bone('finger3-1.' + s).head);
    J['thigh' + s] = V(bone('upperleg01.' + s).head); J['shin' + s] = V(bone('lowerleg01.' + s).head);
    J['foot' + s] = V(bone('foot.' + s).head); J['toe' + s] = V(bone('toe3-1.' + s).head);
  }
  // skin weights per base vertex, summed onto game bones
  const mhw = JSON.parse(fs.readFileSync(path.join(dir, 'default_weights.mhw'), 'utf8')).weights;
  const nBase = base.pos.length / 3, W = new Float32Array(nBase * NB);
  for (const [bn, list] of Object.entries(mhw)) {
    const g = gameBone(bn);
    for (const [v, w] of list) W[v * NB + g] += w;
  }
  const n = m.P.length / 3, w = new Float32Array(n * NB);
  for (let i = 0; i < n; i++) {
    let tot = 0; const o = m.src[i] * NB;
    for (let b = 0; b < NB; b++) tot += W[o + b];
    for (let b = 0; b < NB; b++) w[i * NB + b] = tot > 0 ? W[o + b] / tot : (b === BONE.chest ? 1 : 0);
  }
  // Shoulder width (acfg.shoulders, 1 = as MakeHuman builds it): the upper torso narrows and the
  // arms move in with their shoulder joints, so the arms keep their own shape.
  const kSh = acfg.shoulders ?? 1;
  if (kSh !== 1) {
    const ARMS = [BONE.armL, BONE.foreL, BONE.handL, BONE.armR, BONE.foreR, BONE.handR];
    const kx = (y) => 1 - (1 - kSh) * ss(J.chest.y, J.armL.y, y) * (1 - ss(J.neck.y, J.head.y, y));
    const shift = J.armL.x * (kSh - 1);
    for (let i = 0; i < n; i++) {
      let wa = 0;
      for (const b of ARMS) wa += w[i * NB + b];
      const x = m.P[i * 3], y = m.P[i * 3 + 1];
      const torsoX = x * kx(y), armX = x + Math.sign(x) * shift;
      m.P[i * 3] = torsoX * (1 - wa) + armX * wa;
    }
    for (const k of Object.keys(J)) {
      if (/^(arm|fore|hand|finger)[LR]$/.test(k)) J[k].x += Math.sign(J[k].x) * shift;
      else J[k].x *= kx(J[k].y);
    }
  }
  // Shoulder slope (acfg.slope, metres): the shoulder girdle and arms drop, so the trapezius runs
  // down from the neck to the shoulder instead of a flat, square shelf.
  const drop = acfg.slope ?? 0;
  if (drop) {
    const ARMS = [BONE.armL, BONE.foreL, BONE.handL, BONE.armR, BONE.foreR, BONE.handR];
    const ax = Math.abs(J.armL.x);
    const lat = (x) => ss(0.05, ax * 0.85, Math.abs(x));
    const up = (y) => ss(J.chest.y, J.armL.y - 0.03, y);
    for (let i = 0; i < n; i++) {
      let wa = 0;
      for (const b of ARMS) wa += w[i * NB + b];
      const x = m.P[i * 3], y = m.P[i * 3 + 1];
      m.P[i * 3 + 1] -= drop * Math.max(wa, lat(x) * up(y));
    }
    for (const k of Object.keys(J)) {
      if (/^(arm|fore|hand|finger)[LR]$/.test(k)) J[k].y -= drop;
      else J[k].y -= drop * lat(J[k].x) * up(J[k].y);
    }
  }
  return { P: m.P, N: vertexNormals(m.P, m.idx), idx: m.idx, w, J, n };
}

// The game skeleton for this body: the body's own joints, scaled so the head (and the kept
// helmet on it) sits where the model's did; limbs straight down, feet in the cleats.
export function bodySkeleton(body, tJ, acfg) {
  const { J } = body;
  let minY = Infinity;
  for (let i = 1; i < body.P.length; i += 3) minY = Math.min(minY, body.P[i]);
  const sole = acfg.sole ?? 0.02;
  const S = (tJ.head.y - sole) / (J.head.y - minY);
  const dz = tJ.pelvis.z - J.pelvis.z * S;
  const m = (v) => new THREE.Vector3(v.x * S, (v.y - minY) * S + sole, v.z * S + dz);
  const nJ = {};
  for (const k of ['pelvis', 'spine', 'chest', 'neck', 'head']) nJ[k] = m(J[k]).setX(0);
  const L = (a, b) => J[a].distanceTo(J[b]) * S;
  // the rig's pelvis joint sits above the hip joints (where the spine bends), as on the model
  nJ.pelvis.y = Math.max(nJ.pelvis.y, (J.thighL.y - minY) * S + sole + (tJ.pelvis.y - tJ.thighL.y));
  for (const s of ['L', 'R']) {
    const c = m(J['clav' + s]), a = m(J['arm' + s]), t = m(J['thigh' + s]), f = m(J['foot' + s]);
    nJ['clav' + s] = c;
    nJ['arm' + s] = a;
    nJ['fore' + s] = a.clone().setY(a.y - L('arm' + s, 'fore' + s));
    nJ['hand' + s] = nJ['fore' + s].clone().setY(nJ['fore' + s].y - L('fore' + s, 'hand' + s));
    nJ['thigh' + s] = t;
    nJ['shin' + s] = t.clone().setY(t.y - L('thigh' + s, 'shin' + s));
    nJ['foot' + s] = t.clone().setY(f.y);
  }
  // left and right exactly mirrored
  for (const b of ['clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot']) {
    const l = nJ[b + 'L'], r = nJ[b + 'R'];
    const x = (l.x - r.x) / 2, y = (l.y + r.y) / 2, z = (l.z + r.z) / 2;
    l.set(x, y, z); r.set(-x, y, z);
  }
  return { nJ, S, sole };
}

// Move the imported model (in its bind pose on skeleton tJ) onto skeleton nJ: limb segments
// slide to their new joints and stretch to the new lengths; the torso follows the new heights;
// head (with the helmet), hands and cleats move rigidly, the cleats staying on the ground.
export function retarget(parts, tJ, nJ) {
  const LAND = ['thighL', 'armL', 'neck', 'head']; // the same anatomical points on both skeletons
  const marks = LAND.map((k) => [tJ[k].y, nJ[k].y]).sort((a, b) => a[0] - b[0]);
  const mapY = (y) => {
    if (y <= marks[0][0]) return y + marks[0][1] - marks[0][0];
    for (let k = 1; k < marks.length; k++) if (y <= marks[k][0]) {
      const [a0, b0] = marks[k - 1], [a1, b1] = marks[k];
      return b0 + (y - a0) / (a1 - a0) * (b1 - b0);
    }
    const [a, b] = marks[marks.length - 1]; return y + b - a;
  };
  const kxSh = nJ.armL.x / tJ.armL.x, kxHip = nJ.thighL.x / tJ.thighL.x;
  const kx = (y) => kxHip + (kxSh - kxHip) * clamp((y - tJ.thighL.y) / (tJ.armL.y - tJ.thighL.y), 0, 1);
  const CHILD = {};
  for (const s of ['L', 'R']) Object.assign(CHILD, { ['arm' + s]: 'fore' + s, ['fore' + s]: 'hand' + s, ['thigh' + s]: 'shin' + s, ['shin' + s]: 'foot' + s });
  const NAME = Object.fromEntries(Object.entries(BONE).map(([k, v]) => [v, k]));
  const xf = (b, p, out) => {
    const nm = NAME[b];
    if (CHILD[nm]) {
      const j = nm, c = CHILD[nm];
      const k = (nJ[j].y - nJ[c].y) / (tJ[j].y - tJ[c].y);
      const dy = p.y - tJ[j].y;
      return out.set(nJ[j].x + p.x - tJ[j].x, nJ[j].y + (dy < 0 ? dy * k : dy), nJ[j].z + p.z - tJ[j].z);
    }
    if (nm === 'head' || nm === 'handL' || nm === 'handR') return out.copy(p).add(nJ[nm]).sub(tJ[nm]);
    if (nm === 'footL' || nm === 'footR') return out.set(p.x + nJ[nm].x - tJ[nm].x, p.y, p.z + nJ[nm].z - tJ[nm].z);
    return out.set(p.x * kx(p.y), mapY(p.y), p.z + nJ.pelvis.z - tJ.pelvis.z);
  };
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const part of parts) for (let i = 0; i < part.n; i++) {
    p.fromArray(part.BP, i * 3);
    xf(part.b0[i], p, a);
    if (part.w1[i] > 0 && part.b1[i] !== part.b0[i]) a.lerp(xf(part.b1[i], p, b), part.w1[i]);
    a.toArray(part.BP, i * 3);
  }
}

// Pose the body onto the game skeleton tJ (bind pose: limbs straight down, feet forward): the
// torso is scaled and fitted height by height to the skeleton's landmarks, each limb segment turns
// about its own joint, is stretched to the skeleton's segment length and moved onto its joint.
export function bindBody(body, tJ) {
  const { J } = body;
  const S = (tJ.neck.y - tJ.thighL.y) / (J.neck.y - J.thighL.y);
  // torso heights: piecewise linear through hip, shoulder, neck and head
  const marks = [['thighL', 'thighL'], ['armL', 'armL'], ['neck', 'neck'], ['head', 'head']]
    .map(([a, b]) => [J[a].y, tJ[b].y]).sort((p, q) => p[0] - q[0]);
  const mapY = (y) => {
    if (y <= marks[0][0]) return marks[0][1] + (y - marks[0][0]) * S;
    for (let k = 1; k < marks.length; k++) if (y <= marks[k][0]) {
      const [a0, b0] = marks[k - 1], [a1, b1] = marks[k];
      return b0 + (y - a0) / (a1 - a0) * (b1 - b0);
    }
    const [a, b] = marks[marks.length - 1]; return b + (y - a) * S;
  };
  const torso = (p, out) => out.set(p.x * S, mapY(p.y), (p.z - J.pelvis.z) * S + tJ.pelvis.z);
  const DOWN = new THREE.Vector3(0, -1, 0);
  const rotTo = (from, to) => new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  const XF = new Array(NB).fill(null);
  for (const s of ['L', 'R']) {
    const seg = (b, a, c, target, to = DOWN, axial = true) => {
      const d = J[c].clone().sub(J[a]);
      const L = axial ? tJ[target.next].distanceTo(tJ[target.at]) : 0;
      XF[BONE[b + s]] = { pivot: J[a], q: rotTo(d, to), at: tJ[target.at], k: axial ? L / (d.length() * S) : 1 };
    };
    seg('arm', 'arm' + s, 'fore' + s, { at: 'arm' + s, next: 'fore' + s });
    seg('fore', 'fore' + s, 'hand' + s, { at: 'fore' + s, next: 'hand' + s });
    seg('hand', 'hand' + s, 'finger' + s, { at: 'hand' + s }, DOWN, false);
    seg('thigh', 'thigh' + s, 'shin' + s, { at: 'thigh' + s, next: 'shin' + s });
    seg('shin', 'shin' + s, 'foot' + s, { at: 'shin' + s, next: 'foot' + s });
    const fd = J['toe' + s].clone().sub(J['foot' + s]);
    seg('foot', 'foot' + s, 'toe' + s, { at: 'foot' + s }, new THREE.Vector3(0, fd.y, Math.hypot(fd.x, fd.z)), false);
  }
  const xf = (b, p, out) => {
    const x = XF[b];
    if (!x) return torso(p, out);
    out.copy(p).sub(x.pivot).applyQuaternion(x.q).multiplyScalar(S);
    out.y *= x.k; // stretch along the (now vertical) limb
    return out.add(x.at);
  };
  const xfN = (b, nv, out) => (XF[b] ? out.copy(nv).applyQuaternion(XF[b].q) : out.copy(nv));
  const n = body.n, P = new Float32Array(n * 3), N = new Float32Array(n * 3), dom = new Uint8Array(n);
  const p = new THREE.Vector3(), nv = new THREE.Vector3(), acc = new THREE.Vector3(), accN = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    p.fromArray(body.P, i * 3); nv.fromArray(body.N, i * 3);
    acc.set(0, 0, 0); accN.set(0, 0, 0);
    let best = 0;
    for (let b = 0; b < NB; b++) {
      const w = body.w[i * NB + b];
      if (w <= 0) continue;
      acc.addScaledVector(xf(b, p, t), w); accN.addScaledVector(xfN(b, nv, t), w);
      if (w > body.w[i * NB + best]) best = b;
    }
    acc.toArray(P, i * 3); accN.normalize().toArray(N, i * 3); dom[i] = best;
  }
  return { P, N: vertexNormals(P, body.idx), idx: body.idx, dom, n, S, w: body.w };
}

// Regions of the body a part's vertex may fit onto (by its strongest bone).
const REGION = (b) => {
  if (b === BONE.armL || b === BONE.foreL) return 'armL';
  if (b === BONE.armR || b === BONE.foreR) return 'armR';
  if (b === BONE.thighL || b === BONE.shinL) return 'legL';
  if (b === BONE.thighR || b === BONE.shinR) return 'legR';
  if (b === BONE.handL || b === BONE.handR) return 'hand';
  if (b === BONE.footL || b === BONE.footR) return 'foot';
  if (b === BONE.head) return 'head';
  return 'torso';
};

function regionBVHs(bb) {
  const tris = { lower: [] };
  for (let t = 0; t < bb.idx.length; t += 3) {
    const r = [0, 1, 2].map((k) => REGION(bb.dom[bb.idx[t + k]]));
    const reg = r[0] === r[1] || r[0] === r[2] ? r[0] : r[1];
    (tris[reg] || (tris[reg] = [])).push(t);
    // hips, seat and waist: torso and legs as one surface (the seat is half pelvis, half thigh)
    if (reg === 'torso' || reg === 'legL' || reg === 'legR') tris.lower.push(t);
  }
  const out = {};
  for (const [reg, list] of Object.entries(tris)) {
    const idx = new Uint32Array(list.length * 3);
    list.forEach((t, k) => { idx[k * 3] = bb.idx[t]; idx[k * 3 + 1] = bb.idx[t + 1]; idx[k * 3 + 2] = bb.idx[t + 2]; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(bb.P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(bb.N, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    out[reg] = { g, bvh: new MeshBVH(g), idx };
  }
  return out;
}

const LAST = { a: 0, b: 0, c: 0, u: 1, v: 0, w: 0 };
// Closest point of a region and the body's smooth normal there.
const _tri = new THREE.Triangle(), _bary = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function closest(R, p, outP, outN) {
  const hit = R.bvh.closestPointToPoint(p);
  if (!hit) return Infinity;
  outP.copy(hit.point);
  const f = hit.faceIndex * 3, P = R.g.attributes.position.array, N = R.g.attributes.normal.array;
  const ia = R.idx[f], ib = R.idx[f + 1], ic = R.idx[f + 2];
  _tri.set(_a.fromArray(P, ia * 3), _b.fromArray(P, ib * 3), _c.fromArray(P, ic * 3));
  _tri.getBarycoord(outP, _bary);
  LAST.a = ia; LAST.b = ib; LAST.c = ic; LAST.u = _bary.x; LAST.v = _bary.y; LAST.w = _bary.z;
  outN.set(0, 0, 0)
    .addScaledVector(_a.fromArray(N, ia * 3), _bary.x).addScaledVector(_b.fromArray(N, ib * 3), _bary.y).addScaledVector(_c.fromArray(N, ic * 3), _bary.z).normalize();
  return hit.distance;
}

// Fit the imported parts (bind pose, p.BP / p.BN / p.dom) to the posed body. The skin takes the
// body's surface. Each piece of clothing keeps the distance it had from the model's own skin
// (its padding, looseness, folds and layering: jersey over belt over pants), now measured from
// the new body; acfg.gear can add to it (e.g. squarer shoulder pads).
export function fitParts(parts, bb, tJ, acfg, log) {
  const R = regionBVHs(bb);
  const old = oldSkin(parts);
  const shY = tJ.armL.y, neckY = tJ.neck.y, headY = tJ.head.y, hipY = tJ.thighL.y;
  // Pants, socks, belt and wristbands fit tight (football pants are stretch fabric) over thigh,
  // knee and hip pads; the jersey keeps the distance it had from the model's skin (its shoulder
  // pads and folds), within limits, and always covers the belt where they overlap.
  const LIMIT = { skin: [0, 0], shirt: [0.006, 0.045] };
  const TIGHT = { socks: 0.004, pants: 0.006, belt: 0.012, bands: 0.006 };
  // the jersey tucks into the pants: the top of the waistband
  let waistTop = -Infinity;
  for (const part of parts) if (part.group === 'pants') for (let i = 1; i < part.BP.length; i += 3) waistTop = Math.max(waistTop, part.BP[i]);
  const drape = torsoDrape(bb, waistTop - 0.01, tJ.armL.y - 0.07, tJ.neck.y + 0.03);
  // the jersey drapes over a smoothed torso (no abs or pecs showing through) and keeps clear of the real one
  const kneeY = tJ.shinL.y;
  const pantsPad = (sp, n) => {
    const u = (sp.y - kneeY) / (hipY - kneeY);
    const front = ss(0.15, 0.6, n.z), side = ss(0.4, 0.85, Math.abs(n.x)) * (Math.sign(n.x) === Math.sign(sp.x) ? 1 : 0);
    const thigh = ss(0.3, 0.4, u) * (1 - ss(0.78, 0.88, u)) * front * 0.009;
    const knee = ss(-0.14, -0.06, u) * (1 - ss(0.1, 0.18, u)) * front * 0.011;
    const hp = ss(0.95, 1.05, u) * (1 - ss(1.25, 1.35, u)) * side * 0.007;
    return Math.max(thigh, knee, hp);
  };
  const p = new THREE.Vector3(), s = new THREE.Vector3(), sn = new THREE.Vector3(), s2 = new THREE.Vector3(), sn2 = new THREE.Vector3(), q = new THREE.Vector3();
  const near = (RS, reg, pt, outP, outN) => {
    if ((reg === 'torso' || reg === 'legL' || reg === 'legR') && RS.lower && pt.y < hipY + 0.14 && pt.y > hipY - 0.22) return closest(RS.lower, pt, outP, outN);
    let d = RS[reg] ? closest(RS[reg], pt, outP, outN) : Infinity;
    const first = { ...LAST };
    // near the shoulder or the hip the torso may be the nearer surface
    if (((reg === 'armL' || reg === 'armR') && pt.y > shY - 0.1) || ((reg === 'legL' || reg === 'legR') && pt.y > hipY - 0.06)) {
      const d2 = RS.torso ? closest(RS.torso, pt, s2, sn2) : Infinity;
      if (d2 < d) { d = d2; outP.copy(s2); outN.copy(sn2); } else Object.assign(LAST, first);
    }
    return d;
  };
  // Skinning: fitted vertices take the body's own bone weights (made for this anatomy, so seats
  // and knees bend cleanly), blended with their old ones where the fit fades out. The jersey keeps
  // its own weights over the shoulder pads (pads ride on the chest, not the arms).
  const WB = new Float32Array(NB);
  const reweight = (part, i, reg, pt, k) => {
    if (k <= 0 || !Number.isFinite(near(R, reg, pt, c1, c2))) return;
    WB.fill(0);
    for (const [v, f] of [[LAST.a, LAST.u], [LAST.b, LAST.v], [LAST.c, LAST.w]]) for (let b = 0; b < NB; b++) WB[b] += bb.w[v * NB + b] * f * k;
    WB[part.b0[i]] += (1 - part.w1[i]) * (1 - k); WB[part.b1[i]] += part.w1[i] * (1 - k);
    // Two bones per vertex (the game's skinning). Where the second and third bones are close,
    // neighbouring vertices would pick different partners and tear apart in a crouch; measuring
    // both from the third (w - w3) makes the partner fade out before it changes.
    let a = 0, b2 = -1, b3 = -1;
    for (let b = 1; b < NB; b++) if (WB[b] > WB[a]) a = b;
    for (let b = 0; b < NB; b++) if (b !== a && (b2 < 0 || WB[b] > WB[b2])) b2 = b;
    for (let b = 0; b < NB; b++) if (b !== a && b !== b2 && (b3 < 0 || WB[b] > WB[b3])) b3 = b;
    const w3 = b3 >= 0 ? WB[b3] : 0, wa = WB[a] - w3, wb = b2 >= 0 ? WB[b2] - w3 : 0;
    part.b0[i] = a; part.b1[i] = wb > 0.005 ? b2 : a; part.w1[i] = wb > 0.005 ? wb / (wa + wb) : 0;
  };
  const stats = {};
  const c1 = new THREE.Vector3(), c2 = new THREE.Vector3();
  for (const part of parts) {
    const lim = LIMIT[part.group], tight = TIGHT[part.group];
    if (!lim && tight == null) continue;
    const shirt = part.group === 'shirt';
    const before = Float32Array.from(part.BP);
    const n = part.n, SP = new Float32Array(n * 3), SN = new Float32Array(n * 3), OFF = new Float32Array(n), K = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      p.fromArray(part.BP, i * 3);
      const reg = REGION(part.dom[i]);
      if (reg === 'hand' || reg === 'foot' || reg === 'head') continue;
      // how fully this vertex takes the new shape: none at the jaw, wrists and ankles (the kept
      // head, gloves and cleats meet the fitted body there)
      let k = 1;
      if (reg === 'torso') k *= 1 - ss(neckY + 0.04, headY - 0.01, p.y);
      if (reg === 'armL' || reg === 'armR') { const wy = (reg === 'armL' ? tJ.handL : tJ.handR).y; k *= ss(wy + 0.015, wy + 0.07, p.y); }
      if (reg === 'legL' || reg === 'legR') { const ay = tJ.footL.y; k *= ss(ay + 0.03, ay + 0.1, p.y); }
      if (k <= 0) continue;
      let off = tight ?? 0;
      const dOld = old ? near(old, reg, p, q, sn) : NaN;
      if (tight != null && Number.isFinite(dOld)) {
        // a quarter of the distance it had from the old skin: layers stay in order, bagginess goes;
        // round the waist (and for the belt) all of it, so jersey, belt and pants stay layered
        const waist = part.group === 'belt' ? 1 : ss(hipY - 0.08, hipY - 0.02, p.y);
        off = (1 - waist) * (off + 0.25 * clamp(dOld, 0, 0.05)) + waist * clamp(dOld, 0.003, 0.04);
      }
      if (lim && lim[1] > 0) off = Number.isFinite(dOld) ? dOld : lim[0];
      if (!Number.isFinite(near(R, reg, p, s, sn))) continue;
      if (part.group === 'pants') off += pantsPad(s, sn);
      s.toArray(SP, i * 3); sn.toArray(SN, i * 3); OFF[i] = off; K[i] = k;
    }
    let moved = 0, sum = 0, gap = 0, gapStatsAfter = null;
    if (shirt) {
      // The jersey keeps the model's own cut (its shoulder pads, its hang); it only moves out
      // where the new body needs room, by a smooth amount, and tucks into the pants.
      const D = new Float32Array(n * 3);
      // the fitted pants, to keep the jersey's tail inside them
      const ppos = [];
      for (const pp of parts) if (pp.group === 'pants' || pp.group === 'belt') for (const v of pp.idx) ppos.push(pp.BP[v * 3], pp.BP[v * 3 + 1], pp.BP[v * 3 + 2]);
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(ppos, 3));
      const pantsBVH = new MeshBVH(pg), pray = new THREE.Ray();
      // over the belt near the waist, like the model's own jersey
      let beltTop = -Infinity;
      for (const bp of parts) if (bp.group === 'belt') for (let j = 1; j < bp.BP.length; j += 3) beltTop = Math.max(beltTop, bp.BP[j]);
      // Stretch fit ("shirtFit" in the anatomy config): below the shoulder pads a game jersey is
      // pulled tight over the torso and tapers into the pants, instead of hanging straight down
      // from the pads like a T-shirt. fit.k of the bagginess goes, fully from fit.to below the
      // shoulders, fading in from fit.from (the pads' lower edge).
      const FIT = acfg.shirtFit;
      const comp = (y) => (FIT ? FIT.k * (1 - ss(shY - FIT.to, shY - FIT.from, y)) : 0);
      const gapStats = (label) => {
        const B = [[shY - 0.2, shY - 0.1], [shY - 0.32, shY - 0.2], [beltTop + 0.1, shY - 0.32], [beltTop - 0.02, beltTop + 0.1]], out = [];
        for (const [lo, hi] of B) {
          let sum = 0, c = 0;
          for (let i = 0; i < n; i++) {
            if (REGION(part.dom[i]) !== 'torso') continue;
            const y = part.BP[i * 3 + 1];
            if (y < lo || y >= hi) continue;
            const g = drape.gap(q.fromArray(part.BP, i * 3));
            if (Number.isFinite(g)) { sum += g; c++; }
          }
          out.push(`${(lo - shY).toFixed(2)}..${(hi - shY).toFixed(2)}: ${(sum / Math.max(1, c) * 100).toFixed(1)} cm`);
        }
        log('jersey off the torso', label, out.join(', '));
      };
      // Tucked in: just above the belt the jersey may stand out no further than a cone rising from
      // the belt (fit.tuck = how much wider per metre of height), so the waistband closes over it
      // instead of the jersey ballooning out over the belt like an untucked shirt
      const tray = new THREE.Ray(), tc = new THREE.Vector3();
      const tuck = (out) => {
        if (out.y > beltTop + 0.16 || out.y < beltTop - 0.04) return;
        const c = drape.centre(beltTop - 0.012), dx = out.x, dz = out.z - c, r = Math.hypot(dx, dz);
        if (r < 1e-4) return;
        tray.origin.set(0, beltTop - 0.012, c); tray.direction.set(dx / r, 0, dz / r);
        const hit = pantsBVH.raycastFirst(tray, THREE.DoubleSide, 0, 0.5);
        if (!hit) return;
        const rmax = hit.distance - 0.002 + FIT.tuck * Math.max(0, out.y - beltTop);
        if (r > rmax) { tc.set(dx * rmax / r, out.y, c + dz * rmax / r); out.x = tc.x; out.z = tc.z; }
      };
      gapStats('before');
      gapStatsAfter = () => gapStats('after');
      const clear = (i, out) => {
        out.fromArray(part.BP, i * 3).add(c2.fromArray(D, i * 3));
        const reg = REGION(part.dom[i]);
        if (reg === 'torso') { drape.apply(out, 0.008); drape.fit(out, FIT ? FIT.off : 0.008, comp(out.y)); if (FIT && FIT.tuck) tuck(out); }
        if (Number.isFinite(near(R, reg, out, c1, sn))) {
          const o = q.copy(out).sub(c1).dot(sn);
          if (o < 0.008) out.addScaledVector(sn, 0.008 - o);
        }
        return out;
      };
      for (let round = 0; round < 3; round++) {
        for (let i = 0; i < n; i++) if (K[i] > 0) { clear(i, s).sub(p.fromArray(part.BP, i * 3)).toArray(D, i * 3); }
        smoothVec(part, D, K, 10);
      }
      for (let i = 0; i < n; i++) {
        if (K[i] <= 0) continue;
        p.fromArray(part.BP, i * 3);
        clear(i, s);
        // round the waist the jersey keeps the layering it had over the model's skin (its tail
        // inside the pants, under the belt), measured from the new body
        const tw = ss(beltTop + 0.02, beltTop + 0.1, p.y);
        if (tw < 1) {
          // below the waistband compressed like the pants (0.006 + a quarter), and always at least
          // 3 mm inside them
          const dO = clamp(OFF[i], 0, 0.05), waist = ss(hipY - 0.08, hipY - 0.02, p.y);
          let off = (1 - waist) * (0.002 + 0.25 * dO) + waist * Math.max(0.002, dO);
          q.fromArray(SP, i * 3); c2.fromArray(SN, i * 3);
          if (p.y < beltTop) {
            pray.origin.copy(q).addScaledVector(c2, 0.0005); pray.direction.copy(c2);
            const hit = pantsBVH.raycastFirst(pray, THREE.DoubleSide, 0, 0.1);
            if (hit) off = Math.min(off, Math.max(0.0005, hit.distance - 0.003));
          }
          s.lerp(q.addScaledVector(c2, off), 1 - tw);
        }
        const d = p.distanceTo(s);
        p.lerp(s, K[i]); p.toArray(part.BP, i * 3);
        const reg = REGION(part.dom[i]);
        if (reg !== 'armL' && reg !== 'armR') reweight(part, i, reg, p, K[i] * (1 - ss(shY - 0.22, shY - 0.12, p.y)));
        moved++; sum += d; gap += d;
      }
    } else for (let i = 0; i < n; i++) {
      if (K[i] <= 0) continue;
      p.fromArray(part.BP, i * 3);
      const off = OFF[i];
      sn.fromArray(SN, i * 3);
      q.fromArray(SP, i * 3).addScaledVector(sn, off);
      p.lerp(q, K[i]);
      p.toArray(part.BP, i * 3);
      reweight(part, i, REGION(part.dom[i]), p, K[i]);
      // skin-tight: shaded like the body underneath (smooth, whatever the source's normals were)
      c1.fromArray(part.BN, i * 3).lerp(sn, K[i]).normalize().toArray(part.BN, i * 3);
      moved++; sum += p.distanceTo(q.fromArray(before, i * 3)); gap += off;
    }
    if (shirt) { recomputeNormals(part, before); if (gapStatsAfter) gapStatsAfter(); }
    // the pants took the normal of the nearest body point, which jumps from one thigh to the
    // other between the legs (sawtooth shading at the crotch and seat): shade the fitted surface
    else if (part.group === 'pants') recomputeNormals(part, before);
    stats[part.group] = (stats[part.group] || '') + `${moved}/${part.n} moved ${(sum / Math.max(1, moved) * 100).toFixed(1)} cm, ${(gap / Math.max(1, moved) * 100).toFixed(1)} cm out; `;
  }
  for (const [g, t] of Object.entries(stats)) log('fitted', g, t);

}

// The model's own skin as it was before fitting, by region (null if it has none).
function oldSkin(parts) {
  const skin = parts.filter((p) => p.group === 'skin');
  if (!skin.length) return null;
  let n = 0, t = 0;
  for (const p of skin) { n += p.n; t += p.idx.length; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), dom = new Uint8Array(n), idx = new Uint32Array(t);
  let o = 0, oi = 0;
  for (const p of skin) {
    P.set(p.BP, o * 3); N.set(p.BN, o * 3); dom.set(p.dom, o);
    for (let k = 0; k < p.idx.length; k++) idx[oi + k] = p.idx[k] + o;
    o += p.n; oi += p.idx.length;
  }
  return regionBVHs({ P, N, idx, dom });
}

// How fabric stretched over the torso sits: in each horizontal slice the convex hull of the body
// (no hollows between pecs or along the spine), and from the chest down to the waist the taut
// envelope of those slices (no abs, no hollow of the lower back): jerseys hang, they don't cling.
function torsoDrape(bb, yLo, yTaut, yHi) {
  const DY = 0.01, NT = 96, ny = Math.ceil((yHi - yLo) / DY) + 1;
  const slices = Array.from({ length: ny }, () => []);
  for (let i = 0; i < bb.n; i++) {
    if (REGION(bb.dom[i]) !== 'torso') continue;
    // each slice takes the body within 2 cm of it (a thin slice of a coarse mesh is ragged)
    const y = bb.P[i * 3 + 1], k = Math.round((y - yLo) / DY);
    for (let j = k - 2; j <= k + 2; j++) if (j >= 0 && j < ny) slices[j].push([bb.P[i * 3], bb.P[i * 3 + 2]]);
  }
  const cz = new Float32Array(ny), R = new Float32Array(ny * NT);
  for (let k = 0; k < ny; k++) {
    const h = hull2(slices[k]);
    if (h.length < 3) continue;
    let z0 = Infinity, z1 = -Infinity;
    for (const [, z] of h) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    cz[k] = (z0 + z1) / 2;
    for (let t = 0; t < NT; t++) {
      const a = (t / NT) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      let best = 0;
      for (let e = 0; e < h.length; e++) {
        const [ax, az] = h[e], [bx, bz] = h[(e + 1) % h.length];
        // ray (0, cz) + r (dx, dz) against segment a-b
        const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const ox = ax, oz = az - cz[k];
        const r = (ox * ez - oz * ex) / den, u = (ox * dz - oz * dx) / den;
        if (u >= -1e-6 && u <= 1 + 1e-6 && r > best) best = r;
      }
      R[k * NT + t] = best;
    }
  }
  // smooth from slice to slice
  for (let pass = 0; pass < 3; pass++) {
    const T = Float32Array.from(R);
    for (let k = 1; k + 1 < ny; k++) for (let t = 0; t < NT; t++) {
      const a = T[(k - 1) * NT + t], b = T[k * NT + t], c = T[(k + 1) * NT + t];
      if (a > 0 && b > 0 && c > 0) R[k * NT + t] = (a + 2 * b + c) / 4;
    }
  }
  // taut from the chest down: the upper hull of radius against height, per direction
  const kT = Math.min(ny - 1, Math.round((yTaut - yLo) / DY));
  for (let t = 0; t < NT; t++) {
    const pts = [];
    for (let k = 0; k <= kT; k++) if (R[k * NT + t] > 0) pts.push([k, R[k * NT + t]]);
    const up = [];
    for (const pt of pts) {
      while (up.length >= 2) {
        const [x1, y1] = up[up.length - 2], [x2, y2] = up[up.length - 1];
        if ((x2 - x1) * (pt[1] - y1) - (y2 - y1) * (pt[0] - x1) >= 0) up.pop(); else break;
      }
      up.push(pt);
    }
    for (let j = 0; j + 1 < up.length; j++) {
      const [k0, r0] = up[j], [k1, r1] = up[j + 1];
      for (let k = k0; k <= k1; k++) R[k * NT + t] = Math.max(R[k * NT + t], r0 + (r1 - r0) * (k - k0) / (k1 - k0));
    }
  }
  const at = (k, t) => R[k * NT + ((t % NT) + NT) % NT];
  // where q is against the drape: [centre z, radius of q, the drape's radius there] (null outside it)
  const look = (q) => {
    const fk = (q.y - yLo) / DY;
    if (fk < 0 || fk > ny - 1) return null;
    const k0 = Math.floor(fk), k1 = Math.min(ny - 1, k0 + 1), fy = fk - k0;
    const c = cz[k0] + (cz[k1] - cz[k0]) * fy;
    const dx = q.x, dz = q.z - c, r = Math.hypot(dx, dz);
    if (r < 1e-6) return null;
    const ft = ((Math.atan2(dx, dz) / (Math.PI * 2)) * NT + NT) % NT, t0 = Math.floor(ft), fa = ft - t0;
    const rr = (k) => at(k, t0) * (1 - fa) + at(k, t0 + 1) * fa;
    const rh = rr(k0) * (1 - fy) + rr(k1) * fy;
    return rh > 0 ? [c, r, rh] : null;
  };
  const setR = (q, c, r, want) => { q.x *= want / r; q.z = c + (q.z - c) * want / r; };
  return {
    // push q out to the drape (plus off) if it is inside
    apply(q, off) {
      const L = look(q);
      if (L && L[1] < L[2] + off) setR(q, L[0], L[1], L[2] + off);
    },
    // pull q in toward the drape (plus off) by the share k if it stands further out: stretch fabric
    fit(q, off, k) {
      const L = look(q);
      if (L && k > 0 && L[1] > L[2] + off) setR(q, L[0], L[1], L[1] + (L[2] + off - L[1]) * k);
    },
    gap(q) { const L = look(q); return L ? L[1] - L[2] : NaN; },
    centre(y) { const fk = clamp((y - yLo) / DY, 0, ny - 1), k0 = Math.floor(fk), k1 = Math.min(ny - 1, k0 + 1); return cz[k0] + (cz[k1] - cz[k0]) * (fk - k0); },
  };
}

function hull2(pts) {
  if (pts.length < 3) return pts;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

// Welded neighbours of each vertex of a triangle mesh (vertices at the same position are one).
function neighbours(P, idx, n) {
  const key = new Map(), weld = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`;
    if (!key.has(k)) key.set(k, i);
    weld[i] = key.get(k);
  }
  const adj = new Map();
  const add = (a, b) => { if (a === b) return; let l = adj.get(a); if (!l) adj.set(a, (l = new Set())); l.add(b); };
  for (let t = 0; t < idx.length; t += 3) {
    const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
    add(a, b); add(b, a); add(b, c); add(c, b); add(a, c); add(c, a);
  }
  return { weld, adj };
}

// Average per-vertex vectors with their neighbours (only where K > 0).
function smoothVec(part, D, K, iters) {
  const { weld, adj } = neighbours(part.BP, part.idx, part.n);
  const W = new Float32Array(part.n * 3), on = new Uint8Array(part.n);
  for (let i = 0; i < part.n; i++) if (K[i] > 0) { const w = weld[i]; on[w] = 1; for (let c = 0; c < 3; c++) W[w * 3 + c] = D[i * 3 + c]; }
  const T = new Float32Array(part.n * 3);
  for (let it = 0; it < iters; it++) {
    for (const [v, l] of adj) {
      if (!on[v]) continue;
      let x = W[v * 3], y = W[v * 3 + 1], z = W[v * 3 + 2], c = 1;
      for (const u of l) if (on[u]) { x += W[u * 3]; y += W[u * 3 + 1]; z += W[u * 3 + 2]; c++; }
      T[v * 3] = x / c; T[v * 3 + 1] = y / c; T[v * 3 + 2] = z / c;
    }
    for (const v of adj.keys()) if (on[v]) { W[v * 3] = T[v * 3]; W[v * 3 + 1] = T[v * 3 + 1]; W[v * 3 + 2] = T[v * 3 + 2]; }
  }
  for (let i = 0; i < part.n; i++) if (K[i] > 0) { const w = weld[i]; for (let c = 0; c < 3; c++) D[i * 3 + c] = W[w * 3 + c]; }
}

function recomputeNormals(part, oldP) {
  const P = part.BP, n = part.n, N = new Float32Array(n * 3);
  const key = new Map(), weld = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(oldP[i * 3] * 2e4)},${Math.round(oldP[i * 3 + 1] * 2e4)},${Math.round(oldP[i * 3 + 2] * 2e4)}`;
    if (!key.has(k)) key.set(k, i);
    weld[i] = key.get(k);
  }
  for (let t = 0; t < part.idx.length; t += 3) {
    const a = part.idx[t], b = part.idx[t + 1], c = part.idx[t + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    // inconsistent source winding: orient each face by the old stored normals
    const ox = part.BN[a * 3] + part.BN[b * 3] + part.BN[c * 3], oy = part.BN[a * 3 + 1] + part.BN[b * 3 + 1] + part.BN[c * 3 + 1], oz = part.BN[a * 3 + 2] + part.BN[b * 3 + 2] + part.BN[c * 3 + 2];
    if (fx * ox + fy * oy + fz * oz < 0) { fx = -fx; fy = -fy; fz = -fz; }
    for (const v of [a, b, c]) { const w = weld[v]; N[w * 3] += fx; N[w * 3 + 1] += fy; N[w * 3 + 2] += fz; }
  }
  for (let i = 0; i < n; i++) {
    const w = weld[i]; let x = N[w * 3], y = N[w * 3 + 1], z = N[w * 3 + 2];
    const l = Math.hypot(x, y, z);
    if (l < 1e-12) continue; // keep the old normal
    x /= l; y /= l; z /= l;
    part.BN[i * 3] = x; part.BN[i * 3 + 1] = y; part.BN[i * 3 + 2] = z;
  }
}

// The posed body alone, for checking it against the skeleton (BODY_OUT=file.glb node import-player.mjs).
export async function writeBodyGLB(bb, file) {
  const { Document, NodeIO } = await import('@gltf-transform/core');
  const doc = new Document(); const buf = doc.createBuffer();
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(bb.P).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(bb.N).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(bb.idx).setBuffer(buf))
    .setMaterial(doc.createMaterial('skin').setBaseColorFactor([0.78, 0.55, 0.47, 1]).setRoughnessFactor(0.55));
  doc.createScene().addChild(doc.createNode('body').setMesh(doc.createMesh('body').addPrimitive(prim)));
  await new NodeIO().write(file, doc);
}
