// MakeHuman's base mesh and shape targets (CC0, assets/source/makehuman) -> an anatomical body.
//
// The base mesh is one neutral human (decimetres, Y up, facing +Z). A target moves some of its
// vertices; targets blend by weight, the way MakeHuman's own sliders do (gender, age, muscle,
// weight, height, proportions, then local shapes such as a V-shaped torso or bigger calves).
// Only the data comes from MakeHuman; this reader and the blending are the game's own code.
import fs from 'node:fs';
import path from 'node:path';

export function readBase(file) {
  const txt = fs.readFileSync(file, 'utf8');
  const pos = [], uv = [], faces = [];
  let group = '';
  for (const line of txt.split('\n')) {
    if (line.startsWith('v ')) { const a = line.split(/\s+/); pos.push(+a[1], +a[2], +a[3]); }
    else if (line.startsWith('vt ')) { const a = line.split(/\s+/); uv.push(+a[1], +a[2]); }
    else if (line.startsWith('g ')) group = line.slice(2).trim();
    else if (line.startsWith('f ')) {
      const c = line.trim().split(/\s+/).slice(1).map((s) => s.split('/').map((x) => +x - 1));
      faces.push({ g: group, v: c.map((x) => x[0]), t: c.map((x) => x[1]) });
    }
  }
  return { pos: Float32Array.from(pos), uv: Float32Array.from(uv), faces };
}

export function readTarget(file) {
  const idx = [], d = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line || line[0] === '#') continue;
    const a = line.trim().split(/\s+/);
    if (a.length < 4) continue;
    idx.push(+a[0]); d.push(+a[1], +a[2], +a[3]);
  }
  return { idx: Uint32Array.from(idx), d: Float32Array.from(d) };
}

// Blend targets into a copy of the base positions. list: [[file, weight], ...]
export function applyTargets(base, dir, list) {
  const pos = Float32Array.from(base.pos);
  for (const [name, w] of list) {
    if (Math.abs(w) < 1e-4) continue;
    const t = readTarget(path.join(dir, name));
    for (let k = 0; k < t.idx.length; k++) {
      const i = t.idx[k] * 3;
      pos[i] += t.d[k * 3] * w; pos[i + 1] += t.d[k * 3 + 1] * w; pos[i + 2] += t.d[k * 3 + 2] * w;
    }
  }
  return pos;
}

// MakeHuman's three-way slider split: 0 = min, 0.5 = average, 1 = max.
const split3 = (v) => ({ min: Math.max(0, 1 - 2 * v), average: 1 - Math.abs(2 * v - 1), max: Math.max(0, 2 * v - 1) });

// The target list for a young adult male. s: { muscle, weight, height, proportions } (0..1, MakeHuman's
// slider values) and local: { 'torso/torso-vshape-incr': 0.6, ... } (folder/name: weight).
export function maleTargets(s, local = {}) { return humanTargets(s, local, 'male'); }

// The same for either sex ('male' or 'female'); a target file that is not in the folder is
// skipped by applyTargets' caller only if its weight is 0, so the config must ask for shapes
// whose files are there.
export function humanTargets(s, local = {}, sex = 'male') {
  const mus = split3(s.muscle), wgt = split3(s.weight);
  const list = [];
  for (const e of ['african', 'asian', 'caucasian']) list.push([`macrodetails__${e}-${sex}-young.target`, 1 / 3]);
  for (const m of ['average', 'max']) for (const w of ['average', 'max']) {
    const k = mus[m] * wgt[w];
    if (k < 1e-4) continue;
    const tag = `${sex}-young-${m}muscle-${w}weight`;
    list.push([`macrodetails__universal-${tag}.target`, k]);
    if (s.height > 0.5) list.push([`macrodetails__height__${tag}-maxheight.target`, k * (2 * s.height - 1)]);
    if (s.proportions > 0.5) list.push([`macrodetails__proportions__${tag}-idealproportions.target`, k * (2 * s.proportions - 1)]);
  }
  for (const [n, w] of Object.entries(local)) list.push([n.replace('/', '__') + '.target', w]);
  return list;
}

// The faces of one group (the body), as a welded triangle mesh with UVs: one vertex per
// (position, uv) pair; src maps each back to the base mesh vertex.
export function groupMesh(base, pos, group, scale = 0.1) {
  const key = new Map(), P = [], UV = [], src = [], idx = [];
  const vert = (v, t) => {
    const k = v * 100000 + t;
    let i = key.get(k);
    if (i === undefined) {
      i = src.length; key.set(k, i); src.push(v);
      P.push(pos[v * 3] * scale, pos[v * 3 + 1] * scale, pos[v * 3 + 2] * scale);
      UV.push(base.uv[t * 2], 1 - base.uv[t * 2 + 1]);
    }
    return i;
  };
  for (const f of base.faces) {
    if (f.g !== group) continue;
    const ids = f.v.map((v, k) => vert(v, f.t[k]));
    for (let k = 1; k + 1 < ids.length; k++) idx.push(ids[0], ids[k], ids[k + 1]);
  }
  return { P: Float32Array.from(P), UV: Float32Array.from(UV), src: Uint32Array.from(src), idx: Uint32Array.from(idx) };
}

// Joint positions of MakeHuman's skeleton (each joint is the mean of some helper vertices).
export function jointPositions(skel, pos, scale = 0.1) {
  const out = {};
  for (const [name, vs] of Object.entries(skel.joints)) {
    let x = 0, y = 0, z = 0;
    for (const v of vs) { x += pos[v * 3]; y += pos[v * 3 + 1]; z += pos[v * 3 + 2]; }
    out[name] = [x / vs.length * scale, y / vs.length * scale, z / vs.length * scale];
  }
  const bone = (b) => ({ head: out[skel.bones[b].head], tail: out[skel.bones[b].tail] });
  return { joint: out, bone };
}

// Smooth vertex normals of a triangle mesh (welded by position, so UV seams don't show).
export function vertexNormals(P, idx) {
  const n = P.length / 3, N = new Float32Array(n * 3);
  const key = new Map(), weld = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`;
    if (!key.has(k)) key.set(k, i);
    weld[i] = key.get(k);
  }
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { const w = weld[v]; N[w * 3] += fx; N[w * 3 + 1] += fy; N[w * 3 + 2] += fz; }
  }
  for (let i = 0; i < n; i++) {
    const w = weld[i], l = Math.hypot(N[w * 3], N[w * 3 + 1], N[w * 3 + 2]) || 1;
    N[i * 3] = N[w * 3] / l; N[i * 3 + 1] = N[w * 3 + 1] / l; N[i * 3 + 2] = N[w * 3 + 2] / l;
  }
  return N;
}
