// Bakes the first-person glove hand from MakeHuman's base mesh (CC0, assets/source/makehuman):
// the right hand and forearm of the athlete body (same shape targets as tools/assets/configs/
// athlete_body.json), re-rigged onto the glove's finger bones and written to
// js/actors/handmesh.js as a small module the game imports directly.
//
//   node hand-bake.mjs [out.js]
//
// Glove space (metres): fingers point -Z, the back of the hand faces +X (the palm -X on the
// right hand), the thumb and index side is +Y, the origin is the middle of the palm.
// Per vertex it stores the bind position and normal, four skin weights on the glove bones and
// aCs = (x, y, along, finger): coordinates round the nearest finger (or the forearm) for the
// shader's seams, knuckle pads and tattoos; finger is how much the vertex belongs to a finger
// (negative on the thumb). Everything else (grip palm, back panel, cuff, tape, forearm) is drawn
// by the glove shader from these, so region edges stay smooth at any distance.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBase, applyTargets, humanTargets, groupMesh, jointPositions } from './lib/makehuman.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = process.argv[2] || path.join(ROOT, 'js/actors/handmesh.js');
const SCALE = 0.95;                       // the athlete's hands, a touch smaller than MakeHuman's
const CUT = 0.205;                        // forearm length kept past the wrist (never reaches the eyes)

const acfg = JSON.parse(fs.readFileSync(path.join(HERE, 'configs/athlete_body.json'), 'utf8'));
const dir = path.resolve(ROOT, acfg.makehuman);
const base = readBase(path.join(dir, 'base.obj'));
const pos = applyTargets(base, path.join(dir, 'targets'), humanTargets(acfg.body, acfg.local, acfg.sex || 'male'));
const m = groupMesh(base, pos, 'body');
const skel = JSON.parse(fs.readFileSync(path.join(dir, 'default.mhskel'), 'utf8'));
const { bone } = jointPositions(skel, pos);
const mhw = JSON.parse(fs.readFileSync(path.join(dir, 'default_weights.mhw'), 'utf8')).weights;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));

// --- glove frame from the joints
const W = bone('wrist.R').head, M = bone('finger3-1.R').head, I = bone('finger2-1.R').head, P = bone('finger5-1.R').head;
const f = nrm(sub(M, W));
let side = sub(I, P); side = nrm(sub(side, mul(f, dot(side, f))));
const Zg = mul(f, -1), Yg = side, Xg = cross(Yg, Zg);          // Xg: the back of the hand
if (dot(sub(bone('finger1-3.R').tail, W), Xg) > 0) throw new Error('the thumb should sit on the palm side');
const O = mul(add(W, M), 0.5);
const G = (p) => { const d = sub(p, O); return [dot(d, Xg) * SCALE, dot(d, Yg) * SCALE, dot(d, Zg) * SCALE]; };
const GD = (d) => [dot(d, Xg), dot(d, Yg), dot(d, Zg)];
const wristZ = G(W)[2];

// --- glove bones: root (palm), four fingers of three, a thumb of three
const FING = ['2', '3', '4', '5'];
const BONES = [{ name: 'root', parent: -1, at: [0, 0, 0] }];
const mhToGlove = new Map();
for (const b of ['wrist.R', 'metacarpal1.R', 'metacarpal2.R', 'metacarpal3.R', 'metacarpal4.R', 'lowerarm01.R', 'lowerarm02.R']) mhToGlove.set(b, 0);
const flex = [];
const PALM = [-1, 0, 0];
for (let i = 0; i < 4; i++) {
  let parent = 0;
  for (let j = 1; j <= 3; j++) {
    const b = bone(`finger${FING[i]}-${j}.R`);
    const at = G(b.head), d = nrm(GD(sub(b.tail, b.head)));
    BONES.push({ name: `f${i}${j}`, parent, at });
    parent = BONES.length - 1;
    mhToGlove.set(`finger${FING[i]}-${j}.R`, parent);
    flex.push(nrm(cross(d, PALM)));
  }
}
{
  let parent = 0;
  const THUMB_FLEX = nrm([-0.55, -0.85, 0]);                        // across the palm toward the pinky
  for (let j = 1; j <= 3; j++) {
    const b = bone(`finger1-${j}.R`);
    const at = G(b.head), d = nrm(GD(sub(b.tail, b.head)));
    BONES.push({ name: `t${j}`, parent, at });
    parent = BONES.length - 1;
    mhToGlove.set(`finger1-${j}.R`, parent);
    flex.push(nrm(cross(d, THUMB_FLEX)));
  }
}
flex.unshift([0, 1, 0]);                                              // root: unused

// --- vertex selection: the right hand and forearm, welded on base-mesh vertices
const nBase = base.pos.length / 3;
const WB = new Map();                                                 // base vertex -> Map(gloveBone -> weight)
const armW = new Float32Array(nBase);
for (const [bn, list] of Object.entries(mhw)) {
  if (!mhToGlove.has(bn)) continue;
  const g = mhToGlove.get(bn);
  for (const [v, w] of list) {
    let e = WB.get(v); if (!e) WB.set(v, (e = new Map()));
    e.set(g, (e.get(g) || 0) + w);
    armW[v] += w;
  }
}
const keep = new Map(), PV = [];                                      // base vertex -> new index
const inArm = (v) => armW[v] > 0.6 && G([pos[v * 3] * 0.1, pos[v * 3 + 1] * 0.1, pos[v * 3 + 2] * 0.1])[2] < wristZ + CUT;
const tris = [];
for (let t = 0; t < m.idx.length; t += 3) {
  const vs = [m.src[m.idx[t]], m.src[m.idx[t + 1]], m.src[m.idx[t + 2]]];
  if (!vs.every(inArm)) continue;
  tris.push(vs.map((v) => { if (!keep.has(v)) { keep.set(v, PV.length); PV.push(v); } return keep.get(v); }));
}
const n0 = PV.length;
const Pg = PV.map((v) => G([pos[v * 3] * 0.1, pos[v * 3 + 1] * 0.1, pos[v * 3 + 2] * 0.1]));

// keep only the largest connected piece (drops stray bits of nearby geometry)
{
  const par = Array.from({ length: n0 }, (_, i) => i);
  const find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (const [a, b, c] of tris) { par[find(a)] = find(b); par[find(b)] = find(c); }
  const cnt = new Map(); for (let i = 0; i < n0; i++) cnt.set(find(i), (cnt.get(find(i)) || 0) + 1);
  const big = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0];
  for (let t = tris.length - 1; t >= 0; t--) if (find(tris[t][0]) !== big) tris.splice(t, 1);
}

// --- cap the cut end of the forearm: order the boundary loop and fan it to a domed centre
{
  const edges = new Map();
  for (const [a, b, c] of tris) for (const [u, v] of [[a, b], [b, c], [c, a]]) {
    const k = u < v ? `${u},${v}` : `${v},${u}`;
    edges.set(k, edges.has(k) ? null : [u, v]);
  }
  const nextOf = new Map();
  for (const e of edges.values()) if (e) nextOf.set(e[1], e[0]);    // reverse of the face's edge: the hole's own winding
  const loops = [], seen = new Set();
  for (const s of nextOf.keys()) {
    if (seen.has(s)) continue;
    const loop = []; let v = s;
    while (v !== undefined && !seen.has(v)) { seen.add(v); loop.push(v); v = nextOf.get(v); }
    loops.push(loop);
  }
  loops.sort((a, b) => b.length - a.length);
  if (!loops.length) throw new Error('no cut boundary');
  const loop = loops[0];
  let c = [0, 0, 0]; for (const v of loop) c = add(c, Pg[v]); c = mul(c, 1 / loop.length);
  if (c[2] < wristZ + CUT * 0.7) throw new Error('largest hole is not the forearm cut');
  const ci = Pg.length; Pg.push(add(c, [0, 0, 0.012])); PV.push(-1);
  for (let k = 0; k < loop.length; k++) tris.push([loop[k], loop[(k + 1) % loop.length], ci]);
  console.log('boundary loops', loops.map((l) => l.length).join(' '), '(capped the first)');
}
const n = Pg.length;

// --- normals (area weighted), then a little thickness for the glove, cuff and tape
const normals = (Pp) => {
  const N = Pp.map(() => [0, 0, 0]);
  for (const [a, b, c] of tris) {
    const fn = cross(sub(Pp[b], Pp[a]), sub(Pp[c], Pp[a]));
    for (const v of [a, b, c]) N[v] = add(N[v], fn);
  }
  return N.map(nrm);
};
let N = normals(Pg);
const zone = (p) => p[2] - wristZ;                                    // + toward the elbow
const thick = (p) => { const z = zone(p); return z < 0.012 ? 0.0014 : z < 0.052 ? 0.0028 : z < 0.105 ? 0.0011 : 0; };
const Pt = Pg.map((p, i) => add(p, mul(N[i], thick(p))));
N = normals(Pt);

// --- skin weights (top four) and finger coordinates
const SI = new Uint8Array(n * 4), SW = new Float32Array(n * 4), CS = new Float32Array(n * 4);
const FB = BONES.map((b, i) => i).filter((i) => i > 0);
const armAxis = [0, 0, 1];
for (let i = 0; i < n; i++) {
  const v = PV[i];
  const e = v >= 0 ? [...WB.get(v).entries()] : [[0, 1]];
  e.sort((a, b) => b[1] - a[1]);
  const top = e.slice(0, 4), tot = top.reduce((s, x) => s + x[1], 0) || 1;
  top.forEach(([g, w], k) => { SI[i * 4 + k] = g; SW[i * 4 + k] = w / tot; });
  // how much the vertex belongs to a finger, and which one
  let fw = 0, thumb = 0, best = -1, bw = 0;
  for (const [g, w] of e) if (g > 0) { fw += w; if (BONES[g].name[0] === 't') thumb += w; if (w > bw) { bw = w; best = g; } }
  const p = Pt[i];
  if (best > 0 && fw > 0.05) {
    // the finger's first joint and its direction through the segments
    let g0 = best; while (BONES[g0].parent > 0) g0 = BONES[g0].parent;
    const hd = BONES[g0].at;
    let tip = g0; while (true) { const ch = BONES.findIndex((b) => b.parent === tip); if (ch < 0) break; tip = ch; }
    const d = nrm(sub(BONES[tip].at, hd));
    const rel = sub(p, hd), along = dot(rel, d);
    const radial = sub(rel, mul(d, along));
    const sx = nrm(sub([1, 0, 0], mul(d, d[0]))), sy = cross(d, sx);
    CS.set([dot(radial, sx), dot(radial, sy), -along, (thumb > fw * 0.5 ? -1 : 1) * Math.min(1, fw)], i * 4);
  } else if (zone(p) > 0) {
    // round the forearm: centre on the line from the wrist joint up the arm
    const wj = G(W), rel = sub(p, wj);
    const radial = sub(rel, mul(armAxis, dot(rel, armAxis)));
    CS.set([radial[0], radial[1], dot(rel, armAxis), 0], i * 4);
  }
}

// --- write the module
const P32 = new Float32Array(n * 3), N32 = new Float32Array(n * 3), IDX = new Uint16Array(tris.length * 3);
Pt.forEach((p, i) => P32.set(p, i * 3)); N.forEach((p, i) => N32.set(p, i * 3)); tris.forEach((t, i) => IDX.set(t, i * 3));
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const r4 = (a) => a.map((x) => +x.toFixed(5));
const hdr = `// Generated by tools/assets/hand-bake.mjs from MakeHuman's base mesh, skeleton and weights
// (CC0, assets/source/makehuman): the athlete's right hand and forearm in glove space. Do not edit.
`;
const body = `export const HAND = {
  count: ${n}, wristZ: ${wristZ.toFixed(5)},
  bones: ${JSON.stringify(BONES.map((b) => ({ name: b.name, parent: b.parent, at: r4(b.at) })))},
  flex: ${JSON.stringify(flex.map(r4))},
  position: '${b64(P32)}',
  normal: '${b64(N32)}',
  skinIndex: '${b64(SI)}',
  skinWeight: '${b64(SW)}',
  cs: '${b64(CS)}',
  index: '${b64(IDX)}',
};
`;
fs.writeFileSync(OUT, hdr + body);
let mn = [9, 9, 9], mx = [-9, -9, -9]; for (const p of Pt) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
console.log(`hand: ${n} vertices, ${tris.length} triangles, wrist z ${wristZ.toFixed(3)}, bbox ${mn.map((x) => x.toFixed(3))} .. ${mx.map((x) => x.toFixed(3))}`);
console.log('bones', BONES.map((b) => `${b.name}@${b.at.map((x) => x.toFixed(3)).join(',')}`).join(' '));
console.log(`wrote ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
