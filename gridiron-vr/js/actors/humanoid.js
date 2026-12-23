// Skinned, instanced football players. Every player on the field is ONE draw call: a single
// procedurally sculpted athlete mesh (helmet, facemask, shoulder pads under the jersey,
// sleeves, gloves, pants with knee pads, socks, cleats) is smooth-skinned to a 19-bone
// skeleton, and the vertex shader skins each instance from a bone-matrix texture.
// A per-player palette texture colours the uniform (jersey, trim, helmet, numbers...),
// ambient occlusion is baked into the vertices, and the jersey numbers are projected
// from a digit atlas. Poses come from anim.js and are solved on the CPU by rig.js.
import * as THREE from 'three';
import { NB, JOINT, BONE as B, BODY as RIG_BODY, solvePose } from './rig.js';
import { animPose } from './anim.js';
import { GEAR_GLSL, CUT34 } from './gearglsl.js';

export { animPose };
export const BODY = { hip: RIG_BODY.hip, torso: RIG_BODY.shoulderY - RIG_BODY.hip, eye: RIG_BODY.eye };

// Palette columns (per player) and fixed slots.
// sleeve is the left arm's sleeve, sleeveR the right's; neck is bare skin or a turtleneck
const S = { jersey: 0, trim: 1, skin: 2, pants: 3, helmet: 4, mask: 5, socks: 6, gloves: 7, cleats: 8, numFill: 9, numLine: 10, sleeve: 11, visor: 12, digits: 13, white: 14, dark: 15, face: 16, sole: 17, cap: 18, neck: 19, sleeveR: 20 };
const PAL_W = 20;
const ARM_X = JOINT[B.armL * 3], ARM_Z = JOINT[B.armL * 3 + 2]; // arm axis in the bind pose (tattoo mapping)
const COL_NECK = 15, COL_SLEEVE_R = 16, COL_GEAR = 17; // palette columns; gear: r = tattoo, g/b = left/right arm bare, a = maker's mark
const FLAGS = 14; // palette column: r = coach (bare head with cap + headset), g = towel

// ---------- mesh builder ----------
class Builder {
  constructor() { this.P = []; this.N = []; this.slot = []; this.b = []; this.w = []; this.num = []; this.vr = []; this.grp = []; this.I = []; }
  get n() { return this.P.length / 3; }
  vert(x, y, z, nx, ny, nz, slot, b0, b1, w1, grp, vr = 0, num = null) {
    this.P.push(x, y, z); this.N.push(nx, ny, nz); this.slot.push(slot); this.b.push(b0, b1); this.w.push(w1);
    this.num.push(num ? num[0] : 0, num ? num[1] : 0, num ? num[2] : 0); this.vr.push(vr); this.grp.push(grp);
    return this.n - 1;
  }
  // triangle, wound so its face agrees with the vertex normals
  tri(a, b, c) {
    const P = this.P, N = this.N;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const nx = N[a * 3] + N[b * 3] + N[c * 3], ny = N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], nz = N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2];
    if (fx * nx + fy * ny + fz * nz < 0) this.I.push(a, c, b); else this.I.push(a, b, c);
  }
  // add a three.js geometry (already placed in bind space). wf(x, y, z) -> [b0, b1, w1]
  geo(g, slot, wf, grp, vr = 0, numf = null) {
    const p = g.attributes.position, nr = g.attributes.normal, base = this.n;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const [b0, b1, w1] = typeof wf === 'number' ? [wf, wf, 0] : wf(x, y, z);
      this.vert(x, y, z, nr.getX(i), nr.getY(i), nr.getZ(i), slot, b0, b1, w1, grp, vr, numf ? numf(x, y, z, nr.getX(i), nr.getY(i), nr.getZ(i)) : null);
    }
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) this.I.push(base + a[i], base + a[i + 1], base + a[i + 2]); }
    else for (let i = 0; i < p.count; i += 3) this.I.push(base + i, base + i + 1, base + i + 2);
    g.dispose();
  }
  // Tube through rings. Each ring: { c: [x, y, z], ru, rv0, rv1, p, slot } — cross-section in the plane of
  // axes (u, v) around the tube axis; rv0 is the radius toward +v, rv1 toward -v; p = superellipse power.
  // The band below a ring takes that ring's slot (vertices are split where the slot changes).
  tube(rings, seg, axes, wf, grp, o = {}) {
    const [U, V] = axes; // unit vectors
    const a0 = o.arc ? o.arc[0] : 0, a1 = o.arc ? o.arc[1] : Math.PI * 2, closed = !o.arc;
    const cols = closed ? seg : seg + 1;
    const pts = rings.map((r) => {
      const row = [];
      const pw = 2 / (r.p || 2);
      for (let k = 0; k < cols; k++) {
        const th = a0 + (a1 - a0) * k / seg;
        const cu = Math.sin(th), cv = Math.cos(th);
        const su = Math.sign(cu) * Math.abs(cu) ** pw, sv = Math.sign(cv) * Math.abs(cv) ** pw;
        const rv = cv >= 0 ? r.rv0 : r.rv1;
        const infl = o.inflate || 0;
        const du = su * (r.ru + infl), dv = sv * (rv + infl);
        row.push([r.c[0] + U[0] * du + V[0] * dv, r.c[1] + U[1] * du + V[1] * dv, r.c[2] + U[2] * du + V[2] * dv]);
      }
      return row;
    });
    // normals from neighbouring points
    const nrm = pts.map((row, i) => row.map((p, k) => {
      const pa = pts[Math.max(0, i - 1)][k], pb = pts[Math.min(pts.length - 1, i + 1)][k];
      const kl = closed ? (k - 1 + cols) % cols : Math.max(0, k - 1), kr = closed ? (k + 1) % cols : Math.min(cols - 1, k + 1);
      const ql = row[kl], qr = row[kr];
      const t1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], t2 = [qr[0] - ql[0], qr[1] - ql[1], qr[2] - ql[2]];
      let n = [t1[1] * t2[2] - t1[2] * t2[1], t1[2] * t2[0] - t1[0] * t2[2], t1[0] * t2[1] - t1[1] * t2[0]];
      const c = rings[i].c, out = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = n.map((v) => -v);
      const l = Math.hypot(...n) || 1;
      return n.map((v) => v / l);
    }));
    const row = (i, slot) => pts[i].map((p, k) => {
      const n = nrm[i][k];
      const [b0, b1, w1] = wf(p[0], p[1], p[2]);
      return this.vert(p[0], p[1], p[2], n[0], n[1], n[2], slot, b0, b1, w1, grp, o.vr || 0, o.num ? o.num(p[0], p[1], p[2], n[0], n[1], n[2], slot) : null);
    });
    let prev = row(0, rings[0].slot);
    for (let i = 1; i < rings.length; i++) {
      const upperSlot = rings[i - 1].slot;
      const top = rings[i].slot === upperSlot ? null : row(i, upperSlot);
      const cur = row(i, rings[i].slot);
      const bot = top || cur;
      for (let k = 0; k < seg; k++) {
        const k2 = closed ? (k + 1) % cols : k + 1;
        this.tri(prev[k], bot[k], bot[k2]); this.tri(prev[k], bot[k2], prev[k2]);
      }
      prev = cur;
    }
    if (o.capEnd) { // fan-close the last ring
      const r = rings[rings.length - 1], c = r.c;
      const ci = this.vert(c[0] + (o.capEnd[0] || 0), c[1] + (o.capEnd[1] || 0), c[2] + (o.capEnd[2] || 0), o.capN[0], o.capN[1], o.capN[2], r.slot, ...wf(c[0], c[1], c[2]), grp, o.vr || 0);
      for (let k = 0; k < seg; k++) this.tri(ci, prev[k], prev[(k + 1) % cols]);
    }
  }
}

const XZ = [[1, 0, 0], [0, 0, 1]];
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const J = (b) => [JOINT[b * 3], JOINT[b * 3 + 1], JOINT[b * 3 + 2]];

function roundedBox(w, h, d, r, seg) {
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
  return g;
}
const sphere = (rx, ry, rz, x, y, z, ws, hs, t0 = 0, tl = Math.PI) => new THREE.SphereGeometry(1, ws, hs, 0, Math.PI * 2, t0, tl).scale(rx, ry, rz).translate(x, y, z);
const capsule = (r, len, cs, rs) => new THREE.CapsuleGeometry(r, len, cs, rs);

// ---------- the athlete ----------
// d = detail: 0 low, 1 Quest, 2 high
function buildAthlete(d) {
  const M = new Builder();
  const SEG_T = [12, 16, 26][d], SEG_L = [8, 10, 16][d], SEG_A = [7, 9, 14][d];
  const SW = [10, 14, 22][d], SH = [6, 8, 14][d];

  // ---- torso: pants, belt, tucked jersey, shoulder pads under the jersey ----
  const T = (y, ru, rf, rb, cz, p, slot) => ({ c: [0, y, cz], ru, rv0: rf, rv1: rb, p, slot });
  const torsoRings = [
    T(1.552, 0.086, 0.07, 0.064, 0.0, 2, S.jersey),
    T(1.54, 0.15, 0.098, 0.088, -0.012, 2.4, S.jersey),
    T(1.523, 0.214, 0.128, 0.118, -0.014, 2.8, S.jersey),
    T(1.495, 0.26, 0.148, 0.134, -0.014, 3.2, S.jersey),
    T(1.455, 0.284, 0.158, 0.144, -0.014, 3.4, S.jersey),
    T(1.41, 0.281, 0.16, 0.144, -0.014, 3.2, S.jersey),
    T(1.372, 0.26, 0.156, 0.141, -0.014, 2.8, S.jersey),
    T(1.348, 0.224, 0.149, 0.134, -0.014, 2.4, S.jersey),
    T(1.3, 0.204, 0.141, 0.127, -0.016, 2.2, S.jersey),
    T(1.22, 0.19, 0.131, 0.117, -0.013, 2.1, S.jersey),
    T(1.14, 0.176, 0.121, 0.107, -0.007, 2.0, S.jersey),
    T(1.07, 0.167, 0.114, 0.106, 0, 2.0, S.jersey),
    T(1.036, 0.166, 0.113, 0.11, 0, 2.0, S.jersey),
    T(1.03, 0.169, 0.116, 0.114, 0, 2.0, S.dark),
    T(1.004, 0.171, 0.118, 0.12, 0, 2.0, S.pants),
    T(0.97, 0.172, 0.118, 0.134, 0, 2.0, S.pants),
    T(0.92, 0.163, 0.11, 0.134, -0.005, 2.0, S.pants),
    T(0.878, 0.13, 0.09, 0.106, -0.005, 2.0, S.pants),
    T(0.85, 0.064, 0.052, 0.054, 0, 2.0, S.pants),
  ];
  const torsoW = (x, y, z) => {
    if (y >= 1.33) return [B.chest, B.chest, 0];
    if (y >= 1.2) return [B.spine, B.chest, ss(1.2, 1.33, y)];
    if (y >= 1.12) return [B.spine, B.spine, 0];
    if (y >= 1.0) return [B.pelvis, B.spine, ss(1.0, 1.12, y)];
    // seat and crotch follow the thighs a little
    const th = x >= 0 ? B.thighL : B.thighR;
    return [B.pelvis, th, 0.38 * ss(0.96, 0.86, y) * ss(0.0, 0.06, Math.abs(x))];
  };
  // jersey numbers: front panel and a larger back panel (planar projection)
  const torsoNum = (x, y, z, nx, ny, nz, slot) => {
    if (slot !== S.jersey) return null;
    return nz >= 0 ? [(x + 0.13) / 0.26, (y - 1.165) / 0.2, 1] : [(-x + 0.155) / 0.31, (y - 1.12) / 0.27, -1];
  };
  M.tube(torsoRings, SEG_T, XZ, torsoW, 'torso', { num: torsoNum, capEnd: [0, -0.01, 0], capN: [0, -1, 0] });
  // collar (covers the gap around the neck)
  M.geo(new THREE.TorusGeometry(0.08, 0.019, [4, 5, 8][d], SEG_T).rotateX(Math.PI / 2).scale(1.08, 1, 0.92).translate(0, 1.553, -0.003), S.trim, B.chest, 'pads');

  // ---- neck ----
  M.tube([
    { c: [0, 1.67, -0.008], ru: 0.055, rv0: 0.058, rv1: 0.058, slot: S.neck },
    { c: [0, 1.6, -0.016], ru: 0.06, rv0: 0.062, rv1: 0.062, slot: S.neck },
    { c: [0, 1.52, -0.02], ru: 0.068, rv0: 0.07, rv1: 0.07, slot: S.neck },
  ], SEG_A, XZ, (x, y) => (y > 1.6 ? [B.neck, B.head, ss(1.6, 1.66, y)] : [B.chest, B.neck, ss(1.53, 1.6, y)]), 'neck');

  // ---- helmet (players) ----
  helmet(M, d, SW, SH);
  // ---- bare head with cap and headset (coaches) ----
  coachHead(M, d, SW, SH);

  // ---- arms ----
  for (const sd of [1, -1]) {
    const L = sd > 0;
    const cl = L ? B.clavL : B.clavR, ar = L ? B.armL : B.armR, fo = L ? B.foreL : B.foreR, ha = L ? B.handL : B.handR;
    const [sx, , sz] = J(ar);
    const A = (y, ru, rf, rb, slot, dx = 0) => ({ c: [sx + sd * dx, y, sz], ru, rv0: rf, rv1: rb, slot: slot === S.sleeve && !L ? S.sleeveR : slot });
    const armRings = [
      A(1.5, 0.06, 0.06, 0.06, S.jersey),
      A(1.465, 0.078, 0.08, 0.078, S.jersey),
      A(1.41, 0.081, 0.083, 0.08, S.jersey, 0.004),
      A(1.355, 0.078, 0.079, 0.077, S.jersey, 0.004),
      A(1.33, 0.076, 0.077, 0.076, S.trim, 0.004),
      A(1.31, 0.073, 0.075, 0.073, S.sleeve, 0.003),
      A(1.25, 0.068, 0.074, 0.066, S.sleeve, 0.002),
      A(1.19, 0.061, 0.063, 0.06, S.sleeve),
      A(1.145, 0.055, 0.055, 0.057, S.sleeve),
      A(1.1, 0.057, 0.059, 0.056, S.sleeve),
      A(1.03, 0.051, 0.052, 0.05, S.sleeve),
      A(0.965, 0.043, 0.043, 0.042, S.sleeve),
      A(0.935, 0.04, 0.041, 0.039, S.white),
      A(0.89, 0.038, 0.038, 0.038, S.gloves),
      A(0.865, 0.04, 0.034, 0.034, S.gloves),
    ];
    const armW = (x, y) => {
      if (y > 1.43) return [cl, ar, ss(1.5, 1.43, y)];
      if (y > 1.17) return [ar, ar, 0];
      if (y > 1.1) return [ar, fo, ss(1.17, 1.1, y)];
      if (y > 0.9) return [fo, fo, 0];
      return [fo, ha, ss(0.9, 0.865, y)];
    };
    // "TV numbers" on the outside of each sleeve
    const armNum = (x, y, z, nx, ny, nz, slot) => {
      if (slot !== S.jersey) return null;
      return [(sd * -(z - sz) + 0.068) / 0.136, (y - 1.355) / 0.1, nx * sd > 0.35 ? 2 : 0];
    };
    M.tube(armRings, SEG_A, XZ, armW, L ? 'armL' : 'armR', { num: armNum });
    // glove: palm, fingers, thumb, team-colour back panel
    const hx = sx, hy = JOINT[ha * 3 + 1], hz = JOINT[ha * 3 + 2];
    const place = (g, x, y, z, rz = 0, rx = 0) => g.rotateZ(rz).rotateX(rx).translate(hx + x * sd, hy + y, hz + z);
    M.geo(place(roundedBox(0.034, 0.1, 0.088, 0.015, [1, 2, 2][d]), 0.002, -0.058, 0.004), S.gloves, ha, 'hand');
    if (d >= 1) {
      for (let f = 0; f < 4; f++) {
        const len = [0.074, 0.082, 0.077, 0.062][f];
        const g = capsule(0.0105, len, d >= 2 ? 2 : 1, [5, 5, 8][d]);
        g.translate(0, -len / 2, 0).rotateZ(-sd * 0.22).translate(0, -0.006, 0);
        M.geo(g.translate(hx - sd * 0.004, hy - 0.108, hz + 0.034 - f * 0.0225), S.gloves, ha, 'hand');
      }
    } else M.geo(place(roundedBox(0.026, 0.085, 0.084, 0.012, 1), -0.006, -0.145, 0.006, -sd * 0.2), S.gloves, ha, 'hand');
    const th = capsule(0.0125, 0.042, d >= 2 ? 2 : 1, [5, 5, 8][d]);
    th.translate(0, -0.021, 0).rotateX(-0.5).rotateZ(-sd * 0.5).translate(hx - sd * 0.012, hy - 0.04, hz + 0.042);
    M.geo(th, S.gloves, ha, 'hand');
    M.geo(place(roundedBox(0.006, 0.06, 0.058, 0.003, 1), 0.019, -0.06, 0.004), S.trim, ha, 'hand');
  }

  // ---- legs ----
  for (const sd of [1, -1]) {
    const L = sd > 0;
    const th = L ? B.thighL : B.thighR, sh = L ? B.shinL : B.shinR, ft = L ? B.footL : B.footR;
    const [lx] = J(th);
    const G = (y, ru, rf, rb, cz, slot, dx = 0) => ({ c: [lx + sd * dx, y, cz], ru, rv0: rf, rv1: rb, slot });
    const legRings = [
      G(1.0, 0.09, 0.09, 0.1, -0.005, S.pants),
      G(0.93, 0.108, 0.105, 0.112, 0, S.pants, 0.004),
      G(0.86, 0.104, 0.106, 0.1, 0.004, S.pants, 0.004),
      G(0.78, 0.095, 0.102, 0.09, 0.006, S.pants, 0.002),
      G(0.7, 0.085, 0.092, 0.08, 0.006, S.pants),
      G(0.62, 0.074, 0.08, 0.07, 0.006, S.pants),
      G(0.565, 0.066, 0.076, 0.062, 0.008, S.pants),
      G(0.525, 0.064, 0.08, 0.06, 0.01, S.pants),
      G(0.48, 0.062, 0.075, 0.058, 0.01, S.pants),
      G(0.448, 0.061, 0.066, 0.062, 0.006, S.pants),
      G(0.435, 0.06, 0.062, 0.064, 0.004, S.socks),
      G(0.38, 0.062, 0.058, 0.075, 0, S.socks),
      G(0.3, 0.057, 0.052, 0.068, -0.004, S.socks),
      G(0.22, 0.048, 0.046, 0.052, -0.008, S.socks),
      G(0.15, 0.04, 0.04, 0.042, -0.01, S.socks),
      G(0.095, 0.038, 0.038, 0.04, -0.012, S.socks),
    ];
    const legW = (x, y) => {
      if (y > 0.9) return [B.pelvis, th, ss(1.0, 0.9, y)];
      if (y > 0.565) return [th, th, 0];
      if (y > 0.445) return [th, sh, ss(0.565, 0.445, y)];
      if (y > 0.15) return [sh, sh, 0];
      return [sh, ft, ss(0.15, 0.09, y)];
    };
    M.tube(legRings, SEG_L, XZ, legW, L ? 'legL' : 'legR');
    // side stripe down the pants
    M.tube(legRings.slice(1, 10).map((r) => ({ ...r, slot: S.trim })), 2, XZ, legW, L ? 'legL' : 'legR',
      { arc: [sd * Math.PI / 2 - 0.16, sd * Math.PI / 2 + 0.16], inflate: 0.0025 });
    // cleat: built along +Z from heel to toe, sole in a darker colour
    const [ax, ay, az] = J(ft);
    const F = (z, hw, yt, yb, slot) => ({ c: [ax, ay - 0.088 + (yt + yb) / 2, az + z], ru: hw, rv0: (yt - yb) / 2, rv1: (yt - yb) / 2, p: 2.6, slot });
    const shoe = [
      F(0.197, 0.008, 0.026, 0.016, S.cleats),
      F(0.186, 0.026, 0.036, 0.01, S.cleats),
      F(0.16, 0.042, 0.048, 0.004, S.cleats),
      F(0.12, 0.05, 0.062, 0.002, S.cleats),
      F(0.07, 0.052, 0.082, 0.0, S.cleats),
      F(0.02, 0.05, 0.112, 0.0, S.cleats),
      F(-0.035, 0.048, 0.128, 0.0, S.cleats),
      F(-0.078, 0.04, 0.112, 0.004, S.cleats),
      F(-0.092, 0.018, 0.085, 0.02, S.cleats),
    ];
    const footW = (x, y) => (y > 0.115 ? [ft, sh, 0.35 * ss(0.115, 0.14, y)] : [ft, ft, 0]);
    M.tube(shoe, [8, 10, 14][d], [[1, 0, 0], [0, 1, 0]], footW, L ? 'footL' : 'footR', { capEnd: [0, 0, -0.004], capN: [0, 0, -1] });
    M.geo(roundedBox(0.098, 0.012, 0.29, 0.005, 1).translate(ax, 0.006, az + 0.052), S.sole, ft, L ? 'footL' : 'footR');
  }

  // ---- towel tucked in the front of the pants (some players) ----
  {
    const g = new THREE.PlaneGeometry(0.085, 0.2, 1, [2, 3, 4][d]);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, 0.004 * Math.sin(y * 20) + Math.max(0, -y) * 0.1); }
    g.computeVertexNormals();
    g.translate(0.075, 0.93, 0.118);
    M.geo(g, S.white, (x, y) => [B.pelvis, B.thighL, ss(0.98, 0.84, y) * 0.6], 'towel', 3);
    const g2 = g.clone(); // back face
    const n2 = g2.attributes.normal; for (let i = 0; i < n2.count; i++) n2.setXYZ(i, -n2.getX(i), -n2.getY(i), -n2.getZ(i));
    const ix = g2.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    M.geo(g2, S.white, (x, y) => [B.pelvis, B.thighL, ss(0.98, 0.84, y) * 0.6], 'towel', 3);
  }

  bakeAO(M);
  return toGeometry(M);
}

// Helmet on the head bone: shell with an open face, facemask, crown stripe, side logos,
// visor, chin strap and cup, ear holes and a back bumper.
function helmet(M, d, SW, SH) {
  const C = { y: 1.735, z: -0.0 }, HR = 0.135, ZS = 1.13;
  const add = (g, slot) => M.geo(g, slot, B.head, 'helmet', 1);
  const thW = Math.acos(0.03 / HR);
  const shTop = Math.max(4, Math.round(SH * 0.75));
  const alpha = 0.78;
  const shellTop = new THREE.SphereGeometry(HR, SW, shTop, 0, Math.PI * 2, 0, thW);
  const shellLow = new THREE.SphereGeometry(HR, SW, Math.max(2, SH >> 1), Math.PI / 2 + alpha, Math.PI * 2 - alpha * 2, thW, 0.74 * Math.PI - thW);
  for (const g of [shellTop, shellLow]) { g.scale(1, 1, ZS); g.translate(0, C.y, C.z); add(g, S.helmet); }
  // padding visible inside the face opening
  add(new THREE.SphereGeometry(HR * 0.93, SW, Math.max(2, SH >> 1), Math.PI / 2 - alpha, alpha * 2, 1.05, 1.0).scale(-1, 1, ZS).translate(0, C.y, C.z), S.dark);
  // face
  add(sphere(0.088, 0.112, 0.098, 0, C.y - 0.04, C.z + 0.026, [8, 10, 14][d], [5, 6, 9][d]), S.face);
  const BT = [5, 7, 12][d], BR = [3, 3, 5][d];
  const bar = (rb, yb, arc) => add(new THREE.TorusGeometry(rb, 0.0068, BR, BT, arc).rotateX(Math.PI / 2).rotateY(arc / 2 - Math.PI / 2).scale(1, 1, ZS).translate(0, C.y + yb, C.z), S.mask);
  const vbar = (ang, y0, y1, rb) => add(new THREE.CylinderGeometry(0.0066, 0.0066, y0 - y1, BR + 1).translate(Math.sin(ang) * rb, C.y + (y0 + y1) / 2, C.z + Math.cos(ang) * rb * ZS), S.mask);
  bar(0.143, 0.012, 1.75); bar(0.149, -0.035, 2.0); bar(0.149, -0.072, 1.9);
  vbar(0, 0.012, -0.075, 0.15); vbar(0.55, 0.0, -0.075, 0.15); vbar(-0.55, 0.0, -0.075, 0.15);
  // crown stripe
  {
    const w = 0.017, steps = [6, 10, 20][d];
    const ry = Math.sqrt(HR * HR - w * w) * 1.006, rz = ry * ZS;
    const g = new THREE.BufferGeometry(); const pos = [], nor = [], idx = [];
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
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    add(g, S.trim);
  }
  // side logos, ear holes
  for (const sx of [-1, 1]) {
    add(new THREE.CircleGeometry(0.044, [6, 10, 18][d]).rotateY(sx * Math.PI / 2).translate(sx * (HR + 0.002), C.y + 0.012, C.z - 0.018), S.trim);
    add(new THREE.CircleGeometry(0.027, [6, 10, 18][d]).rotateY(sx * Math.PI / 2).translate(sx * (HR + 0.004), C.y + 0.012, C.z - 0.018), S.jersey);
    add(new THREE.CircleGeometry(0.011, 6).rotateY(sx * Math.PI / 2).rotateX(-0.2).translate(sx * (HR * 0.985), C.y - 0.045, C.z + 0.004), S.dark);
    // chin strap from the cup back to the shell
    const st = roundedBox(0.008, 0.012, 0.1, 0.003, 1);
    st.rotateX(0.62).translate(sx * 0.07, C.y - 0.098, C.z + 0.08);
    add(st, S.white);
  }
  // visor
  const visor = new THREE.SphereGeometry(0.131, [4, 6, 12][d], 1, Math.PI / 2 - 0.72, 1.44, 1.56, 0.34);
  visor.scale(1, 1, ZS).translate(0, C.y, C.z);
  add(visor, S.visor);
  // chin cup, back bumper
  add(roundedBox(0.062, 0.036, 0.032, 0.013, 1).translate(0, C.y - 0.108, C.z + 0.11), S.white);
  add(new THREE.TorusGeometry(0.1, 0.012, BR, BT, 1.6).rotateX(Math.PI / 2).rotateY(Math.PI / 2 - 0.8).scale(1, 1, 1.15).translate(0, C.y - 0.083, C.z - 0.012), S.dark);
}

function coachHead(M, d, SW, SH) {
  const add = (g, slot) => M.geo(g, slot, B.head, 'helmet', 2);
  const y0 = 1.72;
  add(sphere(0.085, 0.112, 0.1, 0, y0, 0.01, SW, SH), S.skin);
  add(sphere(0.02, 0.03, 0.02, 0, y0 - 0.02, 0.105, 6, 4), S.skin);   // nose
  for (const sx of [-1, 1]) add(sphere(0.012, 0.026, 0.02, sx * 0.085, y0 - 0.005, 0.0, 6, 4), S.skin);
  // cap (team colour) with brim
  add(sphere(0.093, 0.075, 0.104, 0, y0 + 0.035, 0.004, SW, Math.max(4, SH >> 1), 0, Math.PI / 2), S.cap);
  add(new THREE.CylinderGeometry(0.09, 0.094, 0.012, SW, 1, false, -1.1, 2.2).scale(1, 1, 1.25).translate(0, y0 + 0.035, 0.04), S.cap);
  // headset band, ear cup and mic boom
  add(new THREE.TorusGeometry(0.097, 0.007, 3, SW, Math.PI).rotateY(Math.PI / 2).translate(0, y0 + 0.01, -0.005), S.dark);
  for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10).rotateZ(Math.PI / 2).translate(sx * 0.093, y0 - 0.01, 0), S.dark);
  add(new THREE.CylinderGeometry(0.004, 0.004, 0.11, 4).rotateX(Math.PI / 2 - 0.3).rotateY(0.5).translate(0.065, y0 - 0.04, 0.06), S.dark);
}

// Ambient occlusion from sphere proxies of the body (bind pose), per vertex.
function bakeAO(M) {
  const occ = [
    { c: [0, 0.95, -0.01], r: 0.15, g: 'torso' }, { c: [0, 1.1, 0], r: 0.15, g: 'torso' }, { c: [0, 1.29, -0.01], r: 0.17, g: 'torso' },
    { c: [0.17, 1.45, -0.014], r: 0.13, g: 'pads' }, { c: [-0.17, 1.45, -0.014], r: 0.13, g: 'pads' },
    { c: [0.098, 0.8, 0], r: 0.1, g: 'legL' }, { c: [0.098, 0.64, 0], r: 0.08, g: 'legL' },
    { c: [-0.098, 0.8, 0], r: 0.1, g: 'legR' }, { c: [-0.098, 0.64, 0], r: 0.08, g: 'legR' },
    { c: [0, 1.735, 0], r: 0.15, g: 'helmet' },
  ];
  const skip = { torso: ['torso', 'pads'], pads: ['torso', 'pads'], legL: ['legL'], legR: ['legR'], helmet: ['helmet'], neck: [], armL: ['torso', 'pads', 'legL', 'legR'], armR: ['torso', 'pads', 'legL', 'legR'], hand: ['torso', 'pads', 'legL', 'legR'], footL: ['legL'], footR: ['legR'], towel: ['torso'] };
  const n = M.n; M.ao = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const px = M.P[i * 3], py = M.P[i * 3 + 1], pz = M.P[i * 3 + 2];
    const nx = M.N[i * 3], ny = M.N[i * 3 + 1], nz = M.N[i * 3 + 2];
    const g = M.grp[i], sk = skip[g] || [];
    let ao = 1;
    for (const o of occ) {
      if (sk.includes(o.g)) continue;
      const dx = o.c[0] - px, dy = o.c[1] - py, dz = o.c[2] - pz, dd = Math.hypot(dx, dy, dz) || 1;
      const cosA = (nx * dx + ny * dy + nz * dz) / dd;
      if (cosA <= 0) continue;
      ao *= 1 - Math.min(1, cosA * (o.r * o.r) / (dd * dd));
    }
    // jersey just under the pad flare, armpits, inner arms
    if (g === 'torso' && py < 1.36 && py > 1.2) ao *= 1 - 0.28 * ss(1.2, 1.345, py) * ss(0.1, 0.2, Math.abs(px));
    if ((g === 'armL' || g === 'armR') && py > 1.25) { const inward = -Math.sign(px) * nx; if (inward > 0) ao *= 1 - 0.35 * inward * ss(1.25, 1.42, py); }
    if (g === 'helmet' && M.slot[i] === S.face) ao *= 0.7;
    if (g === 'neck') ao *= 0.8;
    M.ao[i] = Math.max(0.3, ao);
  }
}

function toGeometry(M) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(M.P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(M.N, 3));
  g.setAttribute('aSlot', new THREE.Float32BufferAttribute(M.slot, 1));
  g.setAttribute('aBones', new THREE.Float32BufferAttribute(M.b, 2));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(M.w, 1));
  g.setAttribute('aNumUv', new THREE.Float32BufferAttribute(M.num, 3));
  g.setAttribute('aAO', new THREE.BufferAttribute(M.ao, 1));
  g.setAttribute('aVar', new THREE.Float32BufferAttribute(M.vr, 1));
  g.setIndex(M.n > 65535 ? new THREE.Uint32BufferAttribute(M.I, 1) : new THREE.Uint16BufferAttribute(M.I, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}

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

// ---------- shaders ----------
const SKIN_GLSL = `
  attribute vec2 aBones;
  attribute float aW;
  attribute float aVar;
  uniform highp sampler2D uBones;
  uniform highp sampler2D uPal;
  mat4 boneM(int pl, int b) {
    vec4 r0 = texelFetch(uBones, ivec2(b * 3, pl), 0);
    vec4 r1 = texelFetch(uBones, ivec2(b * 3 + 1, pl), 0);
    vec4 r2 = texelFetch(uBones, ivec2(b * 3 + 2, pl), 0);
    return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
  }
  mat4 skinMat() {
    int pl = gl_InstanceID;
    mat4 m = boneM(pl, int(aBones.x + 0.5));
    if (aW > 0.001) m = m * (1.0 - aW) + boneM(pl, int(aBones.y + 0.5)) * aW;
    return m;
  }
  bool hiddenVariant() {
    if (aVar < 0.5) return false;
    vec4 fl = texelFetch(uPal, ivec2(${FLAGS}, gl_InstanceID), 0);
    if (aVar < 1.5) return fl.r > 0.5;   // helmet: hidden on coaches
    if (aVar < 2.5) return fl.r < 0.5;   // bare head + cap: coaches only
    return fl.g < 0.5;                   // towel
  }`;

// Standard (PBR) material whose colour, roughness and metalness come from the palette.
function makeMaterial(palette, bones, digits) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPal = { value: palette };
    sh.uniforms.uBones = { value: bones };
    sh.uniforms.uDigits = { value: digits };
    sh.uniforms.uRimI = { value: 0.22 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${SKIN_GLSL}
        attribute float aSlot;
        attribute vec3 aNumUv;
        attribute float aAO;
        varying vec3 vPal;
        varying vec3 vRM;
        varying vec3 vNumUv;
        varying vec3 vNumFill;
        varying vec3 vNumLine;
        varying vec3 vDigits;
        varying float vAO;
        varying float vInk;
        varying vec3 vArmP;
        varying vec4 vSkin;
        varying float vBrand;
        varying vec3 vBrandUv;
        //                   jersey trim  skin  pants helm  mask  socks glove cleat nFill nLine sleeve visor dig  white dark  face  sole  cap   neck  sleeveR
        const float ROUGH[21] = float[21](0.78, 0.66, 0.55, 0.5, 0.16, 0.3, 0.86, 0.6, 0.34, 0.66, 0.66, 0.55, 0.05, 0.6, 0.62, 0.8, 0.72, 0.85, 0.75, 0.66, 0.55);
        const float METAL[21] = float[21](0.0, 0.0, 0.0, 0.0, 0.06, 0.5, 0.0, 0.0, 0.05, 0.0, 0.0, 0.0, 0.3, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        const float RIM[21] = float[21](1.0, 0.9, 0.5, 0.75, 0.15, 0.1, 0.8, 0.6, 0.2, 0.9, 0.9, 0.6, 0.0, 0.0, 0.6, 0.2, 0.0, 0.0, 0.8, 0.6, 0.6);`)
      .replace('#include <beginnormal_vertex>', `
        mat4 skinM = skinMat();
        vec3 objectNormal = normalize((skinM * vec4(normal, 0.0)).xyz);`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = (skinM * vec4(position, 1.0)).xyz;
        if (hiddenVariant()) transformed = vec3(0.0, -100.0, 0.0);
        int pl = gl_InstanceID;
        int sl = int(aSlot + 0.5);
        if (sl == 14) vPal = vec3(0.82);
        else if (sl == 15) vPal = vec3(0.03);
        else if (sl == 16) vPal = texelFetch(uPal, ivec2(2, pl), 0).rgb * 0.55;
        else if (sl == 17) vPal = texelFetch(uPal, ivec2(8, pl), 0).rgb * 0.35 + 0.02;
        else if (sl == 18) vPal = texelFetch(uPal, ivec2(0, pl), 0).rgb;
        else if (sl == 19) vPal = texelFetch(uPal, ivec2(${COL_NECK}, pl), 0).rgb;
        else if (sl == 20) vPal = texelFetch(uPal, ivec2(${COL_SLEEVE_R}, pl), 0).rgb;
        else vPal = texelFetch(uPal, ivec2(sl, pl), 0).rgb;
        // tattoos on a bare arm (bind-pose position around the arm), the maker's mark on the chest
        vec4 gear = texelFetch(uPal, ivec2(${COL_GEAR}, pl), 0);
        vInk = 0.0; vArmP = vec3(0.0); vBrand = 0.0; vBrandUv = vec3(9.0);
        vSkin = vec4(0.0, 0.0, 0.0, -1.0);
        if (sl == 11 || sl == 20) {
          float sd = sl == 11 ? 1.0 : -1.0;
          float am = sl == 11 ? gear.g : gear.b;
          vInk = gear.r * step(0.5, am);
          if (am > 1.5) vSkin = vec4(texelFetch(uPal, ivec2(2, pl), 0).rgb, ${CUT34.toFixed(3)});
          vArmP = vec3((position.x - sd * ${ARM_X.toFixed(4)}) * sd, position.y, position.z - (${ARM_Z.toFixed(4)}));
        }
        if (sl == 0) { vBrand = gear.a; vBrandUv = vec3((position.x + 0.078) / 0.026, (position.y - 1.452) / 0.026, position.z); }
        vRM = vec3(ROUGH[sl], METAL[sl], RIM[sl]);
        vNumUv = aNumUv;
        vNumFill = texelFetch(uPal, ivec2(9, pl), 0).rgb;
        vNumLine = texelFetch(uPal, ivec2(10, pl), 0).rgb;
        vDigits = texelFetch(uPal, ivec2(13, pl), 0).rgb;
        vAO = aAO;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uDigits;
        uniform float uRimI;
        varying vec3 vPal;
        varying vec3 vRM;
        varying vec3 vNumUv;
        varying vec3 vNumFill;
        varying vec3 vNumLine;
        varying vec3 vDigits;
        varying float vAO;
        varying float vInk;
        varying vec3 vArmP;
        varying vec4 vSkin;
        varying float vBrand;
        varying vec3 vBrandUv;
        ${GEAR_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = vPal;
        float bareK = 1.0;
        if (vSkin.a > 0.0) {
          // 3/4 sleeve: skin below the hem
          bareK = 1.0 - smoothstep(vSkin.a - 0.012, vSkin.a + 0.012, (vArmP.y - 0.965) / 0.345);
          diffuseColor.rgb = mix(diffuseColor.rgb, vSkin.rgb, bareK);
        }
        if (vInk > 0.5) {
          float ink = tattooInk(atan(vArmP.z, vArmP.x) / 6.2832 + 0.5, (vArmP.y - 0.965) / 0.345, floor(vInk + 0.5));
          diffuseColor.rgb = mix(diffuseColor.rgb, INK, ink * 0.78 * bareK);
        }
        if (vBrand > 0.5 && vBrandUv.z > 0.04) {
          float bm = brandMark(vBrandUv.xy, floor(vBrand + 0.5));
          vec3 mc = dot(vPal, vec3(0.299, 0.587, 0.114)) > 0.6 ? vec3(0.06) : vec3(0.95);
          diffuseColor.rgb = mix(diffuseColor.rgb, mc, bm);
        }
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
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float nv = saturate(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance += diffuseColor.rgb * vRM.z * uRimI * pow(1.0 - nv, 3.0) * vAO;
        }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= vAO;
        reflectedLight.indirectSpecular *= mix(1.0, vAO, 0.8);
        reflectedLight.directDiffuse *= mix(1.0, vAO, 0.55);
        reflectedLight.directSpecular *= mix(1.0, vAO, 0.4);`);
  };
  mat.customProgramCacheKey = () => 'gridiron-athlete-v4';
  return mat;
}

function makeDepthMaterial(palette, bones) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPal = { value: palette };
    sh.uniforms.uBones = { value: bones };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${SKIN_GLSL}`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = (skinMat() * vec4(position, 1.0)).xyz;
        if (hiddenVariant()) transformed = vec3(0.0, -100.0, 0.0);`);
  };
  mat.customProgramCacheKey = () => 'gridiron-athlete-depth-v2';
  return mat;
}

const lum = (hex) => { const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

export class HumanoidRenderer {
  // detail: 0 low, 1 Quest, 2 high.
  constructor(scene, capacity = 80, detail = 1) {
    this.scene = scene;
    this.capacity = capacity;
    this.detail = detail;
    this.pal = new Float32Array(PAL_W * capacity * 4);
    this.palTex = new THREE.DataTexture(this.pal, PAL_W, capacity, THREE.RGBAFormat, THREE.FloatType);
    this.palTex.minFilter = this.palTex.magFilter = THREE.NearestFilter;
    this.palTex.needsUpdate = true;
    this.bones = new Float32Array(NB * 12 * capacity);
    this.boneTex = new THREE.DataTexture(this.bones, NB * 3, capacity, THREE.RGBAFormat, THREE.FloatType);
    this.boneTex.minFilter = this.boneTex.magFilter = THREE.NearestFilter;
    this.boneTex.needsUpdate = true;
    this.digits = digitAtlas();
    this.mesh = new THREE.InstancedMesh(buildAthlete(detail), makeMaterial(this.palTex, this.boneTex, this.digits), capacity);
    this.mesh.customDepthMaterial = makeDepthMaterial(this.palTex, this.boneTex);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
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
    this.mA = new THREE.Matrix4(); this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.col = new THREE.Color();
  }

  // Swap in geometry of another detail level (graphics setting changed).
  setDetail(detail) {
    if (detail === this.detail) return;
    this.detail = detail;
    this.mesh.geometry.dispose();
    this.mesh.geometry = buildAthlete(detail);
  }

  // With a real shadow map the four spread blobs are dropped and the contact shadow shrinks.
  setRealShadows(on) {
    this.realShadows = on;
    this.spread.visible = !on;
    this.mesh.castShadow = on;
  }

  // dir: toward the sun in a day game, or null under the stadium lights (four soft shadows).
  setSun(dir) {
    if (!dir || dir.y <= 0.05) { this.sunK = null; this.spread.material.opacity = 0.55; return; }
    const h = Math.hypot(dir.x, dir.z) || 1;
    const dx = -dir.x / h, dz = -dir.z / h;
    this.sunK = { dx, dz, ang: Math.atan2(dx, dz), len: Math.min(4, 1.9 * h / dir.y) };
    this.spread.material.opacity = 0.62;
  }

  updateCounts() {
    let hi = -1;
    for (let i = 0; i < this.capacity; i++) if (this.slots[i]) hi = i;
    this.used = hi + 1;
    this.mesh.count = this.used;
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
    this.bones.fill(0, i * NB * 12, (i + 1) * NB * 12);
    this.shadows.setMatrixAt(i, this.zero);
    for (let k = 0; k < 4; k++) this.spread.setMatrixAt(i * 4 + k, this.zero);
  }

  // colors: { jersey, helmet, pants, socks, skin, gloves, trim?, facemask?, cleats?, sleeve?,
  //           numFill?, numLine?, number?, visor?, coach?, towel? }. Missing gear colours are derived.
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
    // sleeves per arm (left uses the sleeve slot), turtleneck, tattoos on bare arms, maker's mark
    const putCol = (k, hex) => { col.set(hex); P[o + k * 4] = col.r; P[o + k * 4 + 1] = col.g; P[o + k * 4 + 2] = col.b; P[o + k * 4 + 3] = 1; };
    const sl = c.sleeveL ?? c.sleeve, sr = c.sleeveR ?? c.sleeve;
    put(S.sleeve, sl ?? c.skin);
    putCol(COL_SLEEVE_R, sr ?? c.skin);
    putCol(COL_NECK, c.neck ?? c.skin);
    const gq = o + COL_GEAR * 4;
    // arm: 1 = bare, 0 = full sleeve, 2 = 3/4 sleeve (skin and ink below the hem)
    P[gq] = c.tattoo || 0; P[gq + 1] = sl == null ? 1 : c.sleeve34 ? 2 : 0; P[gq + 2] = sr == null ? 1 : c.sleeve34 ? 2 : 0; P[gq + 3] = c.brand || 0;
    if (c.visorHex != null) put(S.visor, c.visorHex);
    else if (c.visor) put(S.visor, 0x0c1016);
    else { col.set(c.skin).multiplyScalar(0.5); P[o + S.visor * 4] = col.r; P[o + S.visor * 4 + 1] = col.g; P[o + S.visor * 4 + 2] = col.b; }
    const n = c.number;
    const d = o + S.digits * 4;
    if (n === undefined || n === null || n < 0) { P[d] = 0; P[d + 1] = 0; P[d + 2] = 0; } else {
      const v = Math.floor(n) % 100;
      P[d] = Math.floor(v / 10); P[d + 1] = v % 10; P[d + 2] = v >= 10 ? 2 : 1;
    }
    const f = o + FLAGS * 4;
    P[f] = c.coach ? 1 : 0; P[f + 1] = c.towel ? 1 : 0; P[f + 2] = 0; P[f + 3] = 1;
    this.palTex.needsUpdate = true;
  }

  // P: pose from animPose() — { ch, x, y, z, yaw, scale, width, leanF, leanS, hideHead, hideArms, shadow }
  setPose(i, P) {
    if (!P.info) P.info = {};
    solvePose(P, this.bones, i * NB * 12, P.info);
    const { mA, v, q, s } = this;
    const sc = P.scale || 1, w = P.width || 1;
    const pel = P.info.pelvis;
    const cx = pel ? pel[0] : P.x, cz = pel ? pel[2] : P.z;
    // shadows: shrink and fade as the player leaves the ground
    const lift = Math.min(0.6, Math.max(0, (pel ? pel[1] : 0.98 * sc + (P.y || 0)) - 1.0 * sc) * 0.6);
    const sh = (P.shadow !== undefined ? P.shadow : 1) * sc * (1 - lift);
    const cs = this.realShadows ? 0.7 : 0.95;
    v.set(cx, 0.03, cz); q.setFromAxisAngle(this.up, P.yaw || 0); s.set(sh * w * cs, 1, sh * cs * (P.shadow > 1 ? 1.6 : 1));
    mA.compose(v, q, s);
    this.shadows.setMatrixAt(i, mA);
    if (!this.realShadows && this.sunK) {
      // daylight: one long shadow thrown away from the sun
      const K = this.sunK, L = K.len * sh;
      v.set(cx + K.dx * L * 0.5, 0.028, cz + K.dz * L * 0.5);
      q.setFromAxisAngle(this.up, K.ang);
      s.set(0.7 * sh * w, 1, L * 1.1 + 0.3 * sh);
      mA.compose(v, q, s);
      this.spread.setMatrixAt(i * 4, mA);
      for (let k = 1; k < 4; k++) this.spread.setMatrixAt(i * 4 + k, this.zero);
    } else if (!this.realShadows) {
      for (let k = 0; k < 4; k++) {
        const ang = Math.PI / 4 + k * Math.PI / 2;
        const dx = Math.sin(ang), dz = Math.cos(ang);
        v.set(cx + dx * 0.75 * sh, 0.028, cz + dz * 0.75 * sh);
        q.setFromAxisAngle(this.up, ang);
        s.set(0.6 * sh * w, 1, 1.9 * sh);
        mA.compose(v, q, s);
        this.spread.setMatrixAt(i * 4 + k, mA);
      }
    }
  }

  commit() {
    this.boneTex.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
    if (!this.realShadows) this.spread.instanceMatrix.needsUpdate = true;
  }
}
