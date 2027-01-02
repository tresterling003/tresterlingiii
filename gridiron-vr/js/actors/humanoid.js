// Skinned, instanced football players. Every player on the field is ONE draw call: a single
// procedurally sculpted athlete mesh (helmet, facemask, shoulder pads under the jersey,
// sleeves, gloves, pants with knee pads, socks, cleats) is smooth-skinned to a 19-bone
// skeleton, and the vertex shader skins each instance from a bone-matrix texture.
// A per-player palette texture colours the uniform (jersey, trim, helmet, numbers...),
// ambient occlusion is baked into the vertices, and the jersey numbers are projected
// from a digit atlas. Poses come from anim.js and are solved on the CPU by rig.js.
import * as THREE from 'three';
import { NB, JOINT, BONE as B, BODY as RIG_BODY, solvePose, setSkeleton, lastWorld } from './rig.js';
import { loadAthleteLOD, loadAthleteTextures } from './athleteModel.js';
import { animPose } from './anim.js';
import { GEAR_GLSL, CUT34 } from './gearglsl.js';
import { S } from './slots.js';
import { addCatalogGear, VAR as GVAR, NUMZ } from './gear3d.js';
import { logoImage, hasLogo } from '../core/logos.js';

export { animPose };
export const BODY = { hip: RIG_BODY.hip, torso: RIG_BODY.shoulderY - RIG_BODY.hip, eye: RIG_BODY.eye };
const refreshBody = () => Object.assign(BODY, { hip: RIG_BODY.hip, torso: RIG_BODY.shoulderY - RIG_BODY.hip, eye: RIG_BODY.eye });

// Palette columns (per player); the fixed slots S live in slots.js.
const PAL_W = 31;
const COL_BUILD = 18; // palette column: body type r = belly, g = muscle, b = neck
const COL_TRIM2 = 19; // palette column: second trim colour (textured uniforms)
const COL_NECK = 15, COL_SLEEVE_R = 16, COL_GEAR = 17; // palette columns; gear: r = tattoo, g/b = left/right arm bare, a = maker's mark
const COL_NATIVE = 20; // palette column: r = the model's own uniform colours (no recolour), g = the model's own cleats
const FLAGS = 14; // palette column: r = coach (bare head with cap + headset), g = towels (1 left, 2 right), b = helmet stripe
// Catalog gear (js/game/data.js, gear3d.js) palette columns:
//   HAIR rgb + a tips on, TIP rgb tip colour + a hair style, LOOK r helmet finish / g eye black / b headwear / a mouthpiece design,
//   MOUTH rgb + a cleat style, WARM rgb + a hand warmer on, PLATE rgb + a back plate (0 none, 1 plain, 2 chrome, 3 stripes),
//   TOWEL rgb + a arm band sides, BAND rgb + a facemask chrome, ACCENT rgb cleat accent + a iridescent visor, HW rgb headwear colour
const COL_HAIR = 21, COL_TIP = 22, COL_LOOK = 23, COL_MOUTH = 24, COL_WARM = 25, COL_PLATE = 26, COL_TOWEL = 27, COL_BAND = 28, COL_ACCENT = 29, COL_HW = 30;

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

  towel(M, d, 0.075, 0.93, 0.118);

  bakeAO(M);
  return toGeometry(M);
}

// Towel tucked in the front of the pants (some players), hanging from (x, y, z).
// surf(x, y): the body's front at that point (or NaN); the towel drapes over it, only ever
// hanging further out going down, as cloth does
function towel(M, d, x, y, z, vr = 3, thigh = B.thighL, surf = null) {
  const g = new THREE.PlaneGeometry(0.085, 0.2, 1, [3, 5, 8][d]);
  const p = g.attributes.position;
  const last = [-9, -9];
  for (let i = 0; i < p.count; i++) {
    const xx = p.getX(i), yy = p.getY(i), col = xx < 0 ? 0 : 1;
    let zz = Math.max(0, -yy) * 0.1;
    if (surf) { const f = surf(x + xx, y + yy); if (f === f) zz = Math.max(zz, f + 0.007 - z); }
    zz = Math.max(zz, last[col]); last[col] = zz;   // rows run top to bottom
    p.setZ(i, zz + 0.003 * Math.sin(yy * 20));
  }
  g.computeVertexNormals();
  g.translate(x, y, z);
  const wf = (px, py) => [B.pelvis, thigh, ss(y + 0.05, y - 0.09, py) * 0.6];
  const numf = (px, py) => [(px - x) / 0.085 + 0.5, (y - py) / 0.2 + 0.5, NUMZ.towel];
  M.geo(g, S.towel, wf, 'towel', vr, numf);
  const g2 = g.clone(); // back face
  const n2 = g2.attributes.normal; for (let i = 0; i < n2.count; i++) n2.setXYZ(i, -n2.getX(i), -n2.getY(i), -n2.getZ(i));
  const ix = g2.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  M.geo(g2, S.towel, wf, 'towel', vr, numf);
}

// How far out a helmet shell reaches at (y, z) on side sx (+1 / -1): the outermost shell point
// near there, from the shell's own vertices (pts: x, y, z, ...). null where there is no shell.
function shellReach(pts) {
  const cell = 0.008, map = new Map();
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i], key = (x > 0 ? 1 : -1) + ':' + Math.round(pts[i + 1] / cell) + ':' + Math.round(pts[i + 2] / cell);
    if (!(map.get(key) >= Math.abs(x))) map.set(key, Math.abs(x));
  }
  return (sx, y, z) => {
    const cy = Math.round(y / cell), cz = Math.round(z / cell);
    for (let r = 1; r <= 3; r++) {
      let best = -1;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const v = map.get(sx + ':' + (cy + a) + ':' + (cz + b)); if (v > best) best = v; }
      if (best >= 0) return best;
    }
    return null;
  };
}

// Team logos on both sides of a helmet shell centred at C with half-width hr. Teams with a logo
// image (from their team card, js/core/logos.js) get it as a decal laid on the shell (variant 5);
// the rest keep the plain two-colour disc (variant 4). Both are hidden on coaches.
// shell: the shell's vertex positions, so the decal follows its real curve just outside it.
const LOGO_R = 0.056;
function helmetLogos(M, d, C, hr, shell = null) {
  const add = (g, slot, vr, numf) => M.geo(g, slot, B.head, 'helmet', vr, numf);
  const cy = C.y + 0.012, cz = C.z - 0.018;
  const reach = shell && shell.length ? shellReach(shell) : null;
  const out = (sx, y, z, fallback) => { const r = reach && reach(sx, y, z); return r == null ? fallback : r; };
  for (const sx of [-1, 1]) {
    const x0 = out(sx, cy, cz, hr);
    add(new THREE.CircleGeometry(0.044, [6, 10, 18][d]).rotateY(sx * Math.PI / 2).translate(sx * (x0 + 0.003), cy, cz), S.trim, 4);
    add(new THREE.CircleGeometry(0.027, [6, 10, 18][d]).rotateY(sx * Math.PI / 2).translate(sx * (x0 + 0.005), cy, cz), S.jersey, 4);
    // the decal: a square grid laid 3 mm outside the shell
    const n = [4, 8, 12][d], g = new THREE.PlaneGeometry(LOGO_R * 2, LOGO_R * 2, n, n);
    const p = g.attributes.position, R = hr + 0.012;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i);           // u: toward the front (+z), v: up
      const sphere = Math.sqrt(Math.max(1e-4, R * R - u * u - v * v)) - 0.008;
      p.setXYZ(i, sx * (out(sx, cy + v, cz + u, sphere) + 0.003), cy + v, cz + u);
    }
    // laid this way the +x side's triangles face inwards: turn them round
    if (sx > 0) { const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } }
    g.computeVertexNormals();
    add(g, S.helmet, 5, (x, y, z) => [(z - cz) / (LOGO_R * 2) + 0.5, (y - cy) / (LOGO_R * 2) + 0.5, sx < 0 ? 4 : 5]);
  }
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
  helmetLogos(M, d, C, HR, M.P.filter((_, k) => M.slot[Math.floor(k / 3)] === S.helmet));
  for (const sx of [-1, 1]) {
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

function coachHead(M, d, SW, SH, dy = 0, dz = 0) {
  const add = (g, slot) => M.geo(g.translate(0, 0, dz), slot, B.head, 'helmet', 2);
  const y0 = 1.72 + dy;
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
  g.setAttribute('aTrim', new THREE.Float32BufferAttribute(new Float32Array(M.n).fill(9), 1));
  g.setIndex(M.n > 65535 ? new THREE.Uint32BufferAttribute(M.I, 1) : new THREE.Uint16BufferAttribute(M.I, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}

// The master athlete model (athleteModel.js) in the renderer's vertex format, plus the parts the
// file doesn't have: the coaches' cap and headset, the towel, team logos fitted to its helmet.
function modelGeometry(data, d, far = false) {
  const A = data.attrs, n = A.POSITION.length / 3, rig = data.info.rig;
  const M = new Builder();
  const SW = [10, 14, 22][d], SH = [6, 8, 14][d];
  coachHead(M, d, SW, SH, JOINT[B.head * 3 + 1] - 1.6, JOINT[B.head * 3 + 2] + 0.005);
  // the hip towels (left: variant 3, right: catalog) and the rest of the catalog gear
  addCatalogGear(M, data, d, far, (M2, x, y, z, vr, thigh, surf) => towel(M2, far ? 0 : d, x, y, z, vr, thigh, surf));
  if (rig.helmet) {
    const h = rig.helmet, C = { y: (h.min[1] + h.max[1]) / 2, z: (h.min[2] + h.max[2]) / 2 - 0.01 };
    const shell = [];
    for (let i = 0; i < n; i++) if (A._SLOT[i] === S.helmet && A._VAR[i] === 1) shell.push(A.POSITION[i * 3], A.POSITION[i * 3 + 1], A.POSITION[i * 3 + 2]);
    helmetLogos(M, d, C, h.max[0] - 0.004, shell);
  }
  const m = M.n, N = n + m;
  const cat = (a, b, k) => { const o = new Float32Array(N * k); o.set(a); o.set(b, n * k); return o; };
  const bones = new Float32Array(n * 2), w = new Float32Array(n);
  for (let i = 0; i < n; i++) { bones[i * 2] = A.JOINTS_0[i * 4]; bones[i * 2 + 1] = A.JOINTS_0[i * 4 + 1]; w[i] = A.WEIGHTS_0[i * 4 + 1]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(cat(A.POSITION, M.P, 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(cat(A.NORMAL, M.N, 3), 3));
  g.setAttribute('aSlot', new THREE.BufferAttribute(cat(A._SLOT, M.slot, 1), 1));
  g.setAttribute('aBones', new THREE.BufferAttribute(cat(bones, M.b, 2), 2));
  g.setAttribute('aW', new THREE.BufferAttribute(cat(w, M.w, 1), 1));
  g.setAttribute('aNumUv', new THREE.BufferAttribute(cat(A._NUMUV, M.num, 3), 3));
  g.setAttribute('aAO', new THREE.BufferAttribute(cat(A._AO, new Float32Array(m).fill(0.9), 1), 1));
  g.setAttribute('aVar', new THREE.BufferAttribute(cat(A._VAR, M.vr, 1), 1));
  const trimA = cat(A._TRIM, new Float32Array(m).fill(9), 1);
  // the low-detail meshes' pants cross texture seams (ragged dark marks): 8 = plain shaded colour there
  if (far) for (let i = 0; i < n; i++) if (A._SLOT[i] === S.pants) trimA[i] = 8;
  g.setAttribute('aTrim', new THREE.BufferAttribute(trimA, 1));
  // texture atlas coordinates; the game's own extra pieces (coach cap, towel, logos) are marked
  // with -1: they take their palette colour
  g.setAttribute('aUv', new THREE.BufferAttribute(cat(A.TEXCOORD_0 || new Float32Array(n * 2).fill(-1), new Float32Array(m * 2).fill(-1), 2), 2));
  const I = N > 65535 ? new Uint32Array(data.index.length + M.I.length) : new Uint16Array(data.index.length + M.I.length);
  I.set(data.index); for (let k = 0; k < M.I.length; k++) I[data.index.length + k] = M.I[k] + n;
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}

// Jersey digits atlas: 10 cells side by side. R = number fill, G = outline, B = the stitching
// that sews the tackle-twill fill onto the outline layer (a dashed line along the fill's edge).
function digitAtlas() {
  const cv = document.createElement('canvas');
  cv.width = 2048; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 256);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 248px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
  for (let i = 0; i < 10; i++) {
    const cx = (i + 0.5) * 204.8;
    g.save();
    g.translate(cx, 136); g.scale(0.78, 1);
    g.lineJoin = 'round';
    g.strokeStyle = '#00ff00'; g.lineWidth = 32; g.strokeText(String(i), 0, 0);
    g.fillStyle = '#ff0000'; g.fillText(String(i), 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.setLineDash([7, 5]); g.strokeStyle = '#0000ff'; g.lineWidth = 3; g.strokeText(String(i), 0, 0);
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

// Chest wordmarks (team lettering above the front number): one row per word, fill in red and
// outline in green like the digits, coloured with the number colours. Shared by all renderers.
const WORD_ROWS = 32, WORD_W = 512, WORD_H = 64;
let WORDS = null;
// Helmet logos: one 256 px cell per team with a helmet logo image (from its team card), 8 x 4
// cells. Shared by all renderers.
const LOGO_COLS = 8, LOGO_ROWS = 4, LOGO_CELL = 256;
let LOGOS = null;
function logoAtlas() {
  if (LOGOS) return LOGOS;
  const cv = document.createElement('canvas'); cv.width = LOGO_COLS * LOGO_CELL; cv.height = LOGO_ROWS * LOGO_CELL;
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
  LOGOS = { cv, g, tex, cells: new Map() };
  return LOGOS;
}
function logoCell(team) {
  if (!hasLogo(team, 'helmet')) return -1;
  const L = logoAtlas();
  if (L.cells.has(team.id)) return L.cells.get(team.id);
  if (L.cells.size >= LOGO_COLS * LOGO_ROWS) return -1;
  const i = L.cells.size; L.cells.set(team.id, i);
  const x = (i % LOGO_COLS) * LOGO_CELL, y = Math.floor(i / LOGO_COLS) * LOGO_CELL;
  const put = (img) => {
    L.g.clearRect(x, y, LOGO_CELL, LOGO_CELL);
    L.g.drawImage(img, x, y, LOGO_CELL, LOGO_CELL);
    L.tex.needsUpdate = true;
  };
  const img = logoImage(team, 'helmet', put); // drawn now, or as soon as it loads
  if (img) put(img);
  return i;
}

function wordAtlas() {
  if (WORDS) return WORDS;
  const cv = document.createElement('canvas'); cv.width = WORD_W; cv.height = WORD_ROWS * WORD_H;
  const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
  WORDS = { cv, g, tex, rows: new Map() };
  return WORDS;
}
function wordRow(text) {
  const W = wordAtlas(), key = String(text).toUpperCase().slice(0, 16);
  if (W.rows.has(key)) return W.rows.get(key);
  if (W.rows.size >= WORD_ROWS) return -1;
  const r = W.rows.size; W.rows.set(key, r);
  const g = W.g, y = r * WORD_H;
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 56px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
  const w = g.measureText(key).width;
  g.translate(WORD_W / 2, y + WORD_H / 2 + 3);
  g.scale(Math.min(1.25, (WORD_W - 24) / Math.max(1, w)), 1);
  g.lineJoin = 'round';
  g.strokeStyle = '#00ff00'; g.lineWidth = 9; g.strokeText(key, 0, 0);
  g.fillStyle = '#ff0000'; g.fillText(key, 0, 0);
  g.restore();
  W.tex.needsUpdate = true;
  return r;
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

// A player's shadow in the sun: a person-shaped silhouette, feet at the top of the canvas (the
// end at the player), head at the bottom (the far end, away from the sun). Sharp-edged and dark,
// like real midday shadows on grass.
function sunShadowTexture() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const g = cv.getContext('2d');
  g.filter = 'blur(2.2px)';
  g.fillStyle = 'rgba(0,0,0,0.78)';
  const leg = (x0) => { g.beginPath(); g.moveTo(x0 - 4, 6); g.lineTo(x0 + 4, 6); g.lineTo(x0 + 6, 66); g.lineTo(x0 - 6, 66); g.closePath(); g.fill(); };
  leg(25); leg(39);
  g.beginPath(); g.moveTo(17, 60); g.lineTo(47, 60); g.lineTo(52, 100); g.lineTo(12, 100); g.closePath(); g.fill(); // torso, shoulder pads
  g.beginPath(); g.ellipse(32, 110, 9, 10, 0, 0, Math.PI * 2); g.fill(); // helmet
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// ---------- shaders ----------
// Body landmarks baked into the shaders (they differ between the built-in athlete and the master
// model): arm axis and range for tattoos and 3/4 sleeves, the chest mark, body-type anchors.
function shaderCfg(info) {
  const J = JOINT, rig = info && info.rig, f = (v) => v.toFixed(4);
  const arm = rig && rig.arm, brand = rig && rig.brand;
  const at = info && info.atlas, tex = !!(at && at.albedo);
  const v3 = (c, d) => { const a = c || d; return `vec3(${a.map((x) => Math.max(0.002, x).toFixed(4)).join(', ')})`; };
  const cl = (at && at.classes) || {}, sh = cl.shirt || {}, pa = cl.pants || {};
  const fore = rig && rig.arm ? ((rig.joints[B.foreL * 3 + 1] + 0.035) - rig.arm.y0) / (rig.arm.y1 - rig.arm.y0) : 0.55;
  return {
    key: rig ? (tex ? 'm3' : 'm1') : 'p1', tex,
    cutFore: fore.toFixed(3), flat: tex ? at.flatRegion : [2, 2, 2, 2],
    glsl: tex ? `
      const vec3 SHIRT_BASE = ${v3(sh.base, [0.96, 0.96, 0.96])}, SHIRT_T1 = ${v3(sh.trim1, [0.2, 0.02, 0.03])}, SHIRT_T2 = ${v3(sh.trim2, [0.7, 0.35, 0.02])};
      const vec3 PANTS_BASE = ${v3(pa.base, [0.8, 0.8, 0.8])}, PANTS_T1 = ${v3(pa.trim1, [0.1, 0.02, 0.03])}, PANTS_T2 = ${v3(pa.trim2, [0.7, 0.3, 0.01])};
      const vec3 SKIN_BASE = ${v3(at.skin, [0.5, 0.3, 0.2])};` : '',
    armX: f(arm ? arm.x : J[B.armL * 3]), armZ: f(arm ? arm.z : J[B.armL * 3 + 2]),
    armY0: f(arm ? arm.y0 : 0.965), armLen: f(arm ? arm.y1 - arm.y0 : 0.345),
    brandX: f(brand ? -brand.x : 0.078), brandY: f(brand ? brand.y : 1.452),
    pel: f(J[B.pelvis * 3 + 1]), chest: f(J[B.chest * 3 + 1]), neckZ: f(J[B.neck * 3 + 2]),
    hipX: f(J[B.thighL * 3]), hipZ: f(J[B.thighL * 3 + 2]), hipY: f(J[B.thighL * 3 + 1]), kneeY: f(J[B.shinL * 3 + 1]),
    // catalog gear landmarks: face centre and eyes, feet, back plate, arm band (along the arm, 0 = wrist)
    faceX: f(rig && rig.helmet ? (rig.helmet.min[0] + rig.helmet.max[0]) / 2 - 0.003 : 0), eyeY: f(rig && rig.body ? rig.body.eye : 1.68), eyeDX: f(0.031), gloveTop: f(0.92),
    footX: f(J[B.footL * 3]), footZ: f(J[B.footL * 3 + 2]), plateY: f(J[B.pelvis * 3 + 1] + 0.03),
    band0: f(arm ? (1.29 - arm.y0) / (arm.y1 - arm.y0) : 0.68), band1: f(arm ? (1.318 - arm.y0) / (arm.y1 - arm.y0) : 0.73),
  };
}
const skinGLSL = (C) => `
  attribute vec2 aBones;
  attribute float aW;
  attribute float aVar;
  attribute float aInst; // which player (palette and bone row) this instance draws
  #define INST int(aInst + 0.5)
  uniform highp sampler2D uBones;
  uniform highp sampler2D uPal;
  mat4 boneM(int pl, int b) {
    vec4 r0 = texelFetch(uBones, ivec2(b * 3, pl), 0);
    vec4 r1 = texelFetch(uBones, ivec2(b * 3 + 1, pl), 0);
    vec4 r2 = texelFetch(uBones, ivec2(b * 3 + 2, pl), 0);
    return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
  }
  mat4 skinMat() {
    int pl = INST;
    mat4 m = boneM(pl, int(aBones.x + 0.5));
    if (aW > 0.001) m = m * (1.0 - aW) + boneM(pl, int(aBones.y + 0.5)) * aW;
    return m;
  }
  bool hiddenVariant() {
    if (aVar < 0.5) return false;
    vec4 fl = texelFetch(uPal, ivec2(${FLAGS}, INST), 0);
    if (aVar < 1.5) return fl.r > 0.5;   // helmet: hidden on coaches
    if (aVar < 2.5) return fl.r < 0.5;   // bare head + cap: coaches only
    int tw = int(fl.g + 0.5);
    if (aVar < 3.5) return (tw & 1) == 0 || fl.r > 0.5;   // left hip towel
    if (aVar < 5.5) {
      float lg = texelFetch(uPal, ivec2(${COL_NATIVE}, INST), 0).a;
      if (aVar < 4.5) return fl.r > 0.5 || lg > 0.5;   // plain helmet discs: teams without a logo
      return fl.r > 0.5 || lg < 0.5;                   // helmet logo decal
    }
    // catalog gear: never on coaches
    if (fl.r > 0.5) return true;
    int v = int(aVar + 0.5);
    if (v == ${GVAR.farHair}) { int hs = int(texelFetch(uPal, ivec2(${COL_TIP}, INST), 0).a + 0.5); return hs < 1 || hs > 3; }
    if (v <= ${GVAR.flow}) {
      int hs = int(texelFetch(uPal, ivec2(${COL_TIP}, INST), 0).a + 0.5);
      // locs and long locs share strands (locs are cut short in the fragment shader)
      int want = hs == 1 || hs == 2 ? ${GVAR.locs} : hs == 3 ? ${GVAR.braids} : hs == 4 ? ${GVAR.twists} : hs == 5 ? ${GVAR.flow} : -1;
      return v != want;
    }
    if (v == ${GVAR.mouth}) return texelFetch(uPal, ivec2(${COL_LOOK}, INST), 0).a < 0.5;
    if (v == ${GVAR.warmer}) return texelFetch(uPal, ivec2(${COL_WARM}, INST), 0).a < 0.5;
    if (v == ${GVAR.plate}) return texelFetch(uPal, ivec2(${COL_PLATE}, INST), 0).a < 0.5;
    if (v == ${GVAR.towelR}) return (tw & 2) == 0;
    return false;
  }
  // Body type per player (palette column ${COL_BUILD}): r = belly, g = muscle, b = neck, applied in
  // the bind pose before skinning, blended across the vertex's two bones so joints stay smooth.
  vec3 morphB(vec3 p, int b, vec4 mo) {
    if (b <= 2) {
      float k = mo.r * smoothstep(${C.pel} - 0.12, ${C.pel} + 0.05, p.y) * (1.0 - smoothstep(${C.chest}, ${C.chest} + 0.16, p.y));
      p.z += k * 0.09 * smoothstep(-0.05, 0.1, p.z);
      p.x *= 1.0 + k * 0.13;
      float c = mo.g * smoothstep(${C.chest} - 0.06, ${C.chest} + 0.08, p.y);
      p.z += c * 0.02 * smoothstep(0.0, 0.1, p.z);
      p.x *= 1.0 + c * 0.05;
    } else if (b == 3) {
      vec2 ax = vec2(0.0, ${C.neckZ}); p.xz = ax + (p.xz - ax) * (1.0 + mo.b * 0.3);
    } else if (b >= 7 && b <= 10) {
      vec2 ax = vec2(sign(p.x) * ${C.armX}, ${C.armZ}); p.xz = ax + (p.xz - ax) * (1.0 + mo.g * 0.22);
    } else if (b >= 13 && b <= 16) {
      vec2 ax = vec2(sign(p.x) * ${C.hipX}, ${C.hipZ}); p.xz = ax + (p.xz - ax) * (1.0 + mo.g * 0.12 + mo.r * 0.1);
      // padded girdle (a): thigh pads on the front of the thighs
      if (b <= 14 && mo.a > 0.5) {
        float k = smoothstep(${C.kneeY} + 0.1, ${C.kneeY} + 0.18, p.y) * (1.0 - smoothstep(${C.hipY} - 0.13, ${C.hipY} - 0.05, p.y)) * smoothstep(0.0, 0.05, p.z - ${C.hipZ});
        p.z += k * 0.011;
      }
    }
    // padded girdle: hip pads on the sides
    if (b == 0 && mo.a > 0.5) p.x += sign(p.x) * 0.007 * smoothstep(0.1, 0.15, abs(p.x)) * smoothstep(${C.hipY} - 0.07, ${C.hipY} - 0.02, p.y) * (1.0 - smoothstep(${C.hipY} + 0.04, ${C.hipY} + 0.09, p.y));
    return p;
  }
  vec3 bindPos() {
    vec4 mo = texelFetch(uPal, ivec2(${COL_BUILD}, INST), 0);
    if (mo.r + mo.g + mo.b + mo.a < 0.001) return position;
    vec3 p0 = morphB(position, int(aBones.x + 0.5), mo);
    return aW > 0.001 ? mix(p0, morphB(position, int(aBones.y + 0.5), mo), aW) : p0;
  }`;

// Self-shadowing without a shadow map: the body as capsules around the skeleton's bones (torso,
// shoulders, helmet, upper and lower arms and legs), written per player each frame. Every vertex
// looks toward the sun and darkens where a capsule of its own body is in the way, with a soft
// edge that widens with distance, so arms shade the chest, the helmet the shoulders, one leg the
// other. Players inside the stands' shadow (the field's sun mask) get no sun at all.
// [joint a, joint b, radius] (radius for a 1.0-scale, 1.0-width player). Joint -1 = top of the helmet.
const CAPS = [[0, 3, 0.135], [7, 8, 0.095], [4, -1, 0.13], [7, 9, 0.052], [8, 10, 0.052], [9, 11, 0.044], [10, 12, 0.044],
  [13, 15, 0.08], [14, 16, 0.08], [15, 17, 0.056], [16, 18, 0.056]];
const NCAP = CAPS.length;
// the capsule each bone's own vertices belong to (never shadowed by it)
const CAP_OF = [0, 0, 0, 2, 2, 1, 1, 3, 4, 5, 6, 5, 6, 7, 8, 9, 10, 9, 10];
const CAPS_GLSL = `
  uniform highp sampler2D uCaps;
  uniform vec3 uSunL;
  uniform float uSelfSh;
  uniform sampler2D uSunMask;
  uniform vec4 uSunRect;
  uniform float uSunMaskOn;
  const int CAP_OF[19] = int[19](${CAP_OF.join(', ')});
  // how much sun reaches ro along rd past capsule a-b (radius r): 1 = clear, 0 = blocked
  float capVis(vec3 ro, vec3 rd, vec3 a, vec3 b, float r) {
    vec3 ba = b - a, oa = ro - a;
    float A = dot(ba, ba), Bq = dot(oa, ba), Cq = dot(rd, ba), D = dot(oa, rd);
    float sg = clamp((Bq - Cq * D) / max(A - Cq * Cq, 1e-5), 0.0, 1.0);
    float t = Cq * sg - D;
    if (t <= 0.0) return 1.0;               // behind the point (away from the sun)
    float h = length(oa + rd * t - ba * sg) - r;
    return clamp(h / (0.012 + t * 0.16), 0.0, 1.0);
  }
  float sunVis(vec3 wp, vec3 n, int pl, int bone) {
    // (the stands' shade on the field, uSunMask, is looked up per pixel in the fragment shader:
    // per vertex, its edge crossed the body in triangle-sized teeth)
    float v = 1.0;
    if (uSelfSh < 0.5 || dot(n, uSunL) < -0.15) return v;
    // only players near the camera shade themselves (the capsule loop is the costliest vertex
    // work); it fades out between 21 and 26 m, where the detail is too small to see
    float fd = distance(wp, cameraPosition);
    if (fd > 26.0) return v;
    float v0 = v;
    vec3 ro = wp + n * 0.012;
    int own = CAP_OF[bone];
    for (int k = 0; k < ${NCAP}; k++) {
      if (k == own) continue;
      vec4 A = texelFetch(uCaps, ivec2(k * 2, pl), 0);
      if (A.w < 0.001) continue;
      v = min(v, capVis(ro, uSunL, A.xyz, texelFetch(uCaps, ivec2(k * 2 + 1, pl), 0).xyz, A.w));
    }
    return mix(v, v0, smoothstep(21.0, 26.0, fd));
  }`;

// The catalog gear's looks in the player fragment shader (after the model's texture and the
// uniform's details): hair strands, headwear and eye black, helmet finish, chrome facemask,

// Eye black under the eyes, in the face's bind space (q: from between the eyes; eb: style; cov:
// how much headwear covers it). Used on the face and on the no-visor shade behind the facemask.
const eyeBlackGLSL = (C, cov) => `
              if (eb > 0.5 && ${cov} < 0.99) {
                vec2 e = vec2(abs(q.x) - ${C.eyeDX}, q.y);
                float wide = eb > 1.5 && eb < 2.5 ? 1.0 : 0.0;
                vec2 c = vec2(0.002 + 0.004 * wide, 0.0068 - 0.002 * wide), hs = vec2(0.012 + 0.006 * wide, 0.0048 + 0.003 * wide);  // upper cheekbone, under the lower lid
                // a half-moon under each eye: an almost flat top along the lower lid, a rounded
                // bottom (deeper toward the nose), drawn to points at both ends
                vec2 r = e - c;
                float xn = clamp(r.x / hs.x, -1.0, 1.0), w2 = max(0.0, 1.0 - xn * xn);
                float top = hs.y * 0.9 * (1.0 - 0.3 * xn * xn) + hs.y * 0.12 * xn;
                float bot = top - 2.0 * hs.y * 0.9 * pow(w2, 0.55) * (1.0 - 0.18 * xn);
                float dist = max(max(r.y - top, bot - r.y), abs(r.x) - hs.x);
                // hand-applied: the edge wanders a little
                dist += 0.00022 * (sin(e.x * 1130.0 + 1.7) + 0.6 * sin(e.x * 2710.0 + e.y * 830.0));
                float m = 1.0 - smoothstep(-0.0007, 0.0007, dist);
                if (eb > 2.5 && eb < 3.5) { float dw = mix(0.0016, 0.0005, smoothstep(0.004, -0.03, e.y)); m = max(m, (1.0 - smoothstep(dw, dw + 0.0008, abs(e.x - 0.003 + (e.y - 0.004) * 0.12))) * smoothstep(-0.034, -0.02, e.y) * step(e.y, 0.006)); }
                vec3 ec = vec3(0.012);
                if (eb > 3.5) ec = mix(ec, vTrimCol, 1.0 - smoothstep(0.0012, 0.0022, abs(e.y - c.y)));
                diffuseColor.rgb = mix(diffuseColor.rgb, ec, m * (1.0 - ${cov}));
                if (m > 0.5) { gRough = 0.55; gMetal = 0.0; }
              }`;

// iridescent visor, mouthpiece designs, the hand warmer's quilting, the back plate, terry towels,
// bicep bands and cleat styles. gRough / gMetal (-1 = keep) feed the roughness stage; gChrome adds
// a sky reflection that works without an environment map.
const gearFrag = (C) => `
        float gRough = -1.0, gMetal = -1.0, gChrome = 0.0;
        if (vGear > 0.5) {
          int gs = int(vSl + 0.5);
          float lumP = dot(vPal, vec3(0.299, 0.587, 0.114));
          if (gs == 21) {
            float t = vNumUv.x, sid = floor(vNumUv.y), ph = fract(vNumUv.y), st = floor(vLook.x + 0.5);
            float vis = st < 1.5 ? 0.5 : 1.0;   // locs: the first half of the long-locs strands
            if (t > vis) discard;
            float h1 = fract(sin(sid * 12.9898 + 4.1) * 43758.5453);
            float pat;
            if (st < 2.5) pat = 0.76 + 0.24 * smoothstep(0.15, 0.85, abs(fract(t * (30.0 + 10.0 * h1) + h1) - 0.5) * 2.0);
            else if (st < 3.5) { float b = fract(t * 64.0 + step(0.5, ph) * 0.5); pat = 0.6 + 0.4 * smoothstep(0.0, 0.45, b) * (1.0 - smoothstep(0.55, 1.0, b)); }
            else if (st < 4.5) pat = 0.68 + 0.32 * smoothstep(0.1, 0.9, abs(fract(t * 8.0 + ph) - 0.5) * 2.0);
            else pat = 0.8 + 0.2 * sin(ph * 44.0 + h1 * 30.0 + t * 4.0);
            vec3 hc = vPal * (0.78 + 0.44 * h1) * pat;
            if (vLook.y > 0.5) hc = mix(hc, vAux * (0.85 + 0.3 * h1), smoothstep(0.58, 0.8, t / vis));
            hc *= mix(0.35, 1.0, smoothstep(0.0, st > 3.5 && st < 4.5 ? 0.5 : 0.16, t));
            if (sid > 199.5) hc *= 0.6;          // the hair mass under the strands
            diffuseColor.rgb = hc;
            gRough = 0.48 + 0.3 * (1.0 - pat);
          } else if (gs == 16) {
            // face and head: headwear over it, eye black under the eyes
            float hw = floor(vLook.x + 0.5);
            vec3 q = vBP - vec3(${C.faceX}, ${C.eyeY}, 0.0);
            float cov = 0.0;
            if (hw > 1.5 && hw < 2.5) cov = 1.0 - smoothstep(-0.068, -0.062, q.y);
            else if (hw > 2.5 && hw < 3.5) cov = smoothstep(0.034, 0.04, q.y);
            else if (hw > 3.5) cov = 1.0 - (1.0 - smoothstep(0.056, 0.062, abs(q.x))) * smoothstep(-0.036, -0.03, q.y) * (1.0 - smoothstep(0.03, 0.036, q.y));
            float eb = floor(vLook.y + 0.5);
            if (vBP.z > 0.11) { q.xy = vNumUv.xy; ${eyeBlackGLSL(C, 'cov')} }
            if (cov > 0.001) {
              float kn = 2600.0, aa = clamp(1.0 - fwidth(vBP.y * kn) * 0.4, 0.0, 1.0);
              float knit = 0.93 + 0.07 * aa * sin(vBP.y * kn) * sin((vBP.x + vBP.z) * kn);
              diffuseColor.rgb = mix(diffuseColor.rgb, vAux * knit, cov);
              if (cov > 0.5) gRough = 0.86;
            }
          } else if (gs == ${S.dark} && vNumUv.z < -6.5) {
            // eyes: sclera, iris and pupil, shaded under the upper lid (only seen with the visor off)
            vec2 e = vec2(vNumUv.x - (vNumUv.x < 0.0 ? -0.0346 : 0.0314), vNumUv.y - 0.0245);
            float ell = length(e / vec2(0.0125, 0.0072)), r = length(e * vec2(1.0, 1.08));
            vec3 ec = vec3(0.74, 0.70, 0.66) * (0.5 + 0.5 * smoothstep(0.006, -0.003, e.y)) * (1.0 - 0.55 * smoothstep(0.55, 1.0, ell));
            ec = mix(ec, vec3(0.11, 0.065, 0.035), 1.0 - smoothstep(0.0046, 0.0054, r));
            ec = mix(ec, vec3(0.008), 1.0 - smoothstep(0.0018, 0.0024, r));
            diffuseColor.rgb = ec; gRough = 0.12; gMetal = 0.0;
          } else if (gs == ${S.gloves} && abs(vLook.x - 1.0) > 0.5 && vArmP.y > 0.0) {
            // glove styles over the plain glove: 0 team panel on the back of the hand, 2 two-tone
            // fingers, 3 lineman (padded knuckle bars, a thick dark cuff)
            float st = floor(vLook.x + 0.5), t = vArmP.y, bk = smoothstep(0.05, 0.4, vArmP.x);
            float sh = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) / max(dot(vPal, vec3(0.299, 0.587, 0.114)), 0.03);
            vec3 tc = vAux * clamp(sh, 0.6, 1.25);
            float aw = fwidth(t) + 0.001;
            if (st < 0.5) {
              float bp2 = smoothstep(0.25, 0.6, vArmP.x);
              float pan = bp2 * smoothstep(0.07 - aw, 0.07 + aw, t) * (1.0 - smoothstep(0.135 - aw, 0.135 + aw, t));
              float pipe = bp2 * (1.0 - smoothstep(0.0, aw + 0.0015, abs(t - 0.07)));
              diffuseColor.rgb = mix(diffuseColor.rgb, tc, pan);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9) * sh, pipe * 0.8);
            } else if (st < 2.5) {
              diffuseColor.rgb = mix(diffuseColor.rgb, tc, smoothstep(0.125 - aw, 0.125 + aw, t));
            } else {
              float bars = bk * smoothstep(0.11 - aw, 0.11 + aw, t) * (1.0 - smoothstep(0.2 - aw, 0.2 + aw, t));
              float rib = smoothstep(0.25, 0.6, abs(fract(t / 0.022) - 0.5) * 2.0);
              vec3 padC = lumP > 0.4 ? diffuseColor.rgb * 0.62 : diffuseColor.rgb * 0.55 + vec3(0.11);
              diffuseColor.rgb = mix(diffuseColor.rgb, padC, bars * (0.45 + 0.55 * rib));
              float cuff = 1.0 - smoothstep(0.05 - aw, 0.05 + aw, t);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06) * clamp(sh, 0.6, 1.3), cuff);
              gRough = 0.82;
            }
          } else if (gs == 4 && vNumUv.z < 3.5) {
            float fin = floor(vLook.x + 0.5);
            if (fin > 0.5 && fin < 1.5) gRough = 0.6;
            else if (fin > 1.5 && fin < 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92), 0.32); gRough = 0.1; gMetal = 0.92; gChrome = 1.0; }  // candy chrome: even black reads as smoked silver
            else if (fin > 2.5) {
              float fl = fract(sin(dot(floor(vBP * 2200.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
              diffuseColor.rgb *= 0.9 + 0.2 * fl;
              gRough = 0.18 + 0.12 * fl; gMetal = 0.45;
            }
          } else if (gs == 5 && vLook.x > 0.5) {
            gRough = 0.14; gMetal = 0.92; gChrome = 1.0;
          } else if (gs == 12 && vLook.y > 0.5 && vLook.y < 1.5) {
            float nv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
            vec3 iri = 0.5 + 0.5 * cos(6.2832 * (nv * 1.7 + vec3(0.0, 0.33, 0.67)));
            diffuseColor.rgb = mix(diffuseColor.rgb, iri * 0.55, 0.7);
          } else if (gs == 22) {
            float ds = floor(vLook.x + 0.5);
            vec2 m = vNumUv.xy;
            gRough = 0.2;
            if (ds < 1.5) { diffuseColor.rgb = vPal * 0.6; gRough = 0.06; }
            else if (ds > 4.5 && ds < 6.5) {
              // teeth along the top (fangs: two long ones); gold grill: gold teeth on a dark plate
              float tx = fract(m.x * 8.0), ti = floor(m.x * 8.0);
              float tip = 0.5 - 0.07 * (1.0 - pow(abs(tx - 0.5) * 2.0, 2.0));
              if (ds < 5.5 && (ti == 2.0 || ti == 5.0)) tip = 0.12 + 0.4 * pow(abs(tx - 0.5) * 2.0, 1.4);
              float tooth = smoothstep(tip - 0.03, tip + 0.03, m.y) * smoothstep(0.0, 0.1, min(tx, 1.0 - tx)) * (1.0 - smoothstep(0.9, 0.97, m.y));
              vec3 tc = ds < 5.5 ? vec3(0.9, 0.89, 0.84) : vPal;
              diffuseColor.rgb = mix(ds < 5.5 ? vPal : vec3(0.03), tc, tooth);
              if (ds > 5.5 && tooth > 0.5) { gMetal = 0.95; gRough = 0.2; gChrome = 1.0; }
            }
            else if (ds > 6.5) { gMetal = 0.95; gRough = 0.12; gChrome = 1.0; }
          } else if (gs == 23) {
            vec2 m = vNumUv.xy;
            if (m.y > 2.0) { diffuseColor.rgb = vPal * 0.25 + 0.02; gRough = 0.95; }
            else {
              float qu = abs(fract(m.x * 3.0) - 0.5) * 2.0, aa = fwidth(m.x * 3.0) * 1.5;
              float seam = smoothstep(0.93 - aa, 0.97, qu);
              float pip = 1.0 - smoothstep(0.012, 0.02, min(abs(m.y - 0.25), abs(m.y - 0.75)));
              diffuseColor.rgb = vPal * (0.78 + 0.22 * (1.0 - qu * qu)) * (1.0 - 0.35 * seam) * (1.0 - 0.25 * pip);
              gRough = 0.8;
            }
          } else if (gs == 24) {
            float fin = floor(vLook.x + 0.5);
            vec2 m = vNumUv.xy;
            vec3 pc = vPal;
            if (fin > 2.5) pc = mix(pc, vec3(0.93), (1.0 - smoothstep(-0.0008, 0.0008, abs(abs(vBP.x) - 0.03) - 0.006)) * step(m.x, 0.97));
            // a raised border just inside the edge, and the rim darker where it turns in
            float bord = smoothstep(0.78, 0.82, m.x) * (1.0 - smoothstep(0.86, 0.9, m.x));
            pc *= (1.0 - 0.22 * bord) * (1.0 - 0.25 * smoothstep(0.92, 1.0, m.x)) * (m.x > 1.05 ? 0.55 : 1.0);
            diffuseColor.rgb = pc;
            bool chrome = fin > 1.5 && fin < 2.5;
            gRough = chrome ? 0.1 : 0.3; gMetal = chrome ? 0.92 : 0.0; gChrome = chrome ? 1.0 : 0.0;
          } else if (gs == 25) {
            vec2 m = vNumUv.xy;
            float terry = fract(sin(dot(floor(vBP.xy * 900.0 + vBP.z * 300.0), vec2(12.9898, 78.233))) * 43758.5453);
            float aa = clamp(1.0 - fwidth(vBP.y * 900.0) * 0.5, 0.0, 1.0);
            float band = smoothstep(0.76, 0.78, m.y) * (1.0 - smoothstep(0.85, 0.87, m.y));
            diffuseColor.rgb = mix(vPal * (1.0 - 0.2 * terry * aa), lumP > 0.6 ? vTrimCol : vec3(0.92), band * 0.85);
            gRough = 0.95;
          } else if (gs == 11 || gs == 20) {
            int bits = int(vLook.x + 0.5), arm = int(vLook.y + 0.5);
            if ((bits & arm) != 0) {
              float y = vArmP.y, aa = fwidth(y) * 1.5 + 0.002;
              float k = smoothstep(${C.band0} - aa, ${C.band0} + aa, y) * (1.0 - smoothstep(${C.band1} - aa, ${C.band1} + aa, y));
              float rib = 0.9 + 0.1 * sin(atan(vArmP.z, vArmP.x) * 60.0);
              diffuseColor.rgb = mix(diffuseColor.rgb, vAux * rib, k);
              if (k > 0.5) gRough = 0.7;
            }
          } else if (gs == 8 || gs == 6) {
            float cs = floor(vLook.x + 0.5);
            vec3 f = vec3(abs(vBP.x) - ${C.footX}, vBP.y, vBP.z - (${C.footZ}));
            if (gs == 8 && cs > 0.5 && cs < 1.5) {
              float k = max(1.0 - smoothstep(0.03, 0.034, f.y), (1.0 - smoothstep(-0.032, -0.028, f.z)) * (1.0 - smoothstep(0.085, 0.09, f.y)));
              diffuseColor.rgb = mix(diffuseColor.rgb, vAux, k * step(0.012, f.y));
            } else if (gs == 8 && cs > 1.5 && cs < 2.5) {
              float sp = (f.z + 0.06) / 0.28, line = 0.032 + 0.05 * (1.0 - sp);
              float k = (1.0 - smoothstep(0.005, 0.008, abs(f.y - line))) * step(0.0, sp) * step(sp, 1.0) * step(0.028, abs(f.x));
              diffuseColor.rgb = mix(diffuseColor.rgb, vAux, k);
            } else if (cs > 2.5) {
              // spats: tape over the cleat and up over the ankle, in the cleat colour
              float k = gs == 8 ? smoothstep(0.024, 0.03, f.y) : 1.0 - smoothstep(0.17, 0.18, f.y);
              float wrap = 0.9 + 0.1 * smoothstep(0.3, 0.5, abs(fract(f.y * 55.0 + f.z * 22.0 + f.x * 22.0) - 0.5) * 2.0);
              diffuseColor.rgb = mix(diffuseColor.rgb, (gs == 8 ? vPal : vAux) * wrap, k);
              if (k > 0.5) gRough = 0.6;
            }
          }
        }`;

// Standard (PBR) material whose colour, roughness and metalness come from the palette.
// Tackle-twill numbers stand about a millimetre off the jersey: the height (numH, set where the
// numbers are drawn) tilts the normal by its screen-space slope, so their edges and the stitching
// catch the light (bump mapping from derivatives; no extra texture).
const TWILL_BUMP = /* glsl */`
        {
          vec2 dNH = vec2(dFdx(numH), dFdy(numH)) * 0.0011;
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          if (uFabric > 0.5 && numK > 0.0) {
            vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
            float det = dot(dpx, r1);
            vec3 gr = sign(det) * (dNH.x * r1 + dNH.y * r2);
            vec3 bn = abs(det) * normal - gr;
            if (dot(bn, bn) > 1e-20) normal = normalize(bn);
          }
        }`;

// Cloth and skin under the key light (the sun, or the stadium's light banks), added after the
// standard lighting. Jerseys: a soft sheen that brightens toward grazing angles, as knit fabric
// does (the "Charlie" sheen lobe). Pants: stretch satin, whose highlights are drawn out along the
// leg (an anisotropic, Kajiya-Kay lobe around the limb's axis). Skin: light bleeds past the
// shadow line, reddest where it travels furthest under the skin, and glows through thin edges
// (ears, fingers) when lit from behind: subsurface scattering, approximated.
const FABRIC_LIGHT = /* glsl */`
        #if NUM_DIR_LIGHTS > 0
        if (uFabric > 0.5) {
          int fm = int(vMode + 0.5);
          if (fm >= 1 && fm <= 3) {
            vec3 fL = directionalLights[0].direction, fV = normalize(vViewPosition), fH = normalize(fL + fV);
            float fNL0 = dot(normal, fL), fNL = saturate(fNL0), fNV = saturate(dot(normal, fV)), fNH = saturate(dot(normal, fH));
            vec3 fLit = directionalLights[0].color * sunLit * uBal.x;
            vec3 fC = fLit * fNL * mix(1.0, vAO, 0.5);
            if (fm == 1) {
              float s2 = max(1.0 - fNH * fNH, 0.0078125);
              float sD = (2.0 + 1.0 / 0.45) * pow(s2, 0.5 / 0.45) / 6.2831853;
              float sV = 1.0 / (4.0 * (fNL + fNV - fNL * fNV) + 1e-3);
              reflectedLight.directSpecular += mix(diffuseColor.rgb, vec3(1.0), 0.35) * 0.55 * (1.0 - 0.6 * numK) * sD * sV * fC;
            } else if (fm == 2) {
              vec3 fT = cross(vAxis, normal);
              float tl = length(fT);
              if (tl > 1e-3) {
                float th = dot(fT / tl, fH), sn = sqrt(max(1.0 - th * th, 0.0));
                reflectedLight.directSpecular += mix(diffuseColor.rgb, vec3(1.0), 0.55) * (pow(sn, 80.0) * 0.32 + pow(sn, 10.0) * 0.05) * fC;
              }
            } else {
              vec3 wrapW = vec3(0.5, 0.2, 0.12);
              vec3 past = saturate((fNL0 + wrapW) / (1.0 + wrapW)) - fNL;
              float back = pow(saturate(dot(fV, -normalize(fL + normal * 0.35))), 3.0) * pow(1.0 - fNV, 1.5);
              reflectedLight.directDiffuse += diffuseColor.rgb * fLit * (past * 0.85 + back * vec3(0.9, 0.28, 0.16) * 0.6) * RECIPROCAL_PI * vAO;
            }
          }
        }
        #endif`;

function makeMaterial(palette, bones, digits, C, LU) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
  if (C.tex && C.texNormal) { mat.normalMap = C.texNormal; mat.normalScale.set(1, 1); }
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPal = { value: palette };
    sh.uniforms.uBones = { value: bones };
    sh.uniforms.uDigits = { value: digits };
    sh.uniforms.uRimI = { value: 0.07 };
    sh.uniforms.uWords = { value: wordAtlas().tex };
    sh.uniforms.uLogos = { value: logoAtlas().tex };
    Object.assign(sh.uniforms, LU);
    if (C.tex) {
      sh.uniforms.uAlbedo = { value: C.texAlbedo }; sh.uniforms.uMR = { value: C.texMR }; sh.uniforms.uMask = { value: C.texMask };
      sh.uniforms.uFlat = { value: new THREE.Vector4(C.flat[0] - 0.001, C.flat[1] - 0.001, 0, 0) };
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${skinGLSL(C)}
        ${CAPS_GLSL}
        varying float vSunVis;
        attribute float aSlot;
        attribute float aTrim;
        varying float vRef;
        varying vec3 vBP;
        varying float vLogo;
        varying vec2 vTrim;
        varying vec3 vTrimCol;
        ${C.tex ? 'attribute vec2 aUv; varying vec2 vAUv; varying vec3 vTrim2Col; varying vec3 vSkinTone; varying float vMode; varying vec2 vNat; varying vec3 vAxis;' : ''}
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
        varying float vWord;
        //                   jersey trim  skin  pants helm  mask  socks glove cleat nFill nLine sleeve visor dig  white dark  face  sole  cap   neck  sleeveR
        const float ROUGH[26] = float[26](0.78, 0.66, 0.55, 0.5, 0.16, 0.3, 0.86, 0.6, 0.34, 0.66, 0.66, 0.55, 0.05, 0.6, 0.62, 0.8, 0.72, 0.85, 0.75, 0.66, 0.55, 0.55, 0.22, 0.8, 0.32, 0.95);
        const float METAL[26] = float[26](0.0, 0.0, 0.0, 0.0, 0.06, 0.5, 0.0, 0.0, 0.05, 0.0, 0.0, 0.0, 0.3, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        const float RIM[26] = float[26](1.0, 0.9, 0.5, 0.75, 0.15, 0.1, 0.8, 0.6, 0.2, 0.9, 0.9, 0.6, 0.0, 0.0, 0.6, 0.2, 0.0, 0.0, 0.8, 0.6, 0.6, 0.5, 0.2, 0.9, 0.3, 1.0);
        // cloth: how much it shines (fabric scatters light instead of mirroring it) and its least roughness
        const float SPEC[26] = float[26](0.42, 0.5, 0.75, 0.6, 1.0, 1.0, 0.3, 0.55, 0.85, 0.42, 0.42, 0.5, 1.0, 0.42, 0.5, 0.45, 0.7, 0.6, 0.45, 0.5, 0.5, 0.55, 1.0, 0.35, 1.0, 0.25);
        const float RMIN[26] = float[26](0.58, 0.5, 0.4, 0.42, 0.0, 0.0, 0.66, 0.5, 0.25, 0.55, 0.55, 0.5, 0.0, 0.55, 0.5, 0.6, 0.45, 0.6, 0.6, 0.5, 0.5, 0.3, 0.0, 0.7, 0.0, 0.85);
        flat varying float vSl;
        flat varying vec4 vLook;
        flat varying float vGear;
        flat varying vec3 vAux;
        varying vec2 vCloth;`)
      .replace('#include <beginnormal_vertex>', `
        mat4 skinM = skinMat();
        vec3 objectNormal = (skinM * vec4(normal, 0.0)).xyz;
        objectNormal = dot(objectNormal, objectNormal) > 1e-10 ? normalize(objectNormal) : vec3(0.0, 1.0, 0.0);
        ${C.tex ? 'vAxis = mat3(modelViewMatrix) * (skinM * vec4(0.0, 1.0, 0.0, 0.0)).xyz;' : ''}`)
      .replace('#include <begin_vertex>', `
        vec3 bp = bindPos();
        vec3 transformed = (skinM * vec4(bp, 1.0)).xyz;
        bool hid = hiddenVariant();
        if (hid) transformed = vec3(0.0, -100.0, 0.0);
        int pl = INST;
        int sl = int(aSlot + 0.5);
        vSunVis = hid ? 0.0 : sunVis(transformed, objectNormal, pl, int(aBones.x + 0.5));
        if (sl == 14) vPal = vec3(0.82);
        else if (sl == 15) vPal = vec3(0.03);
        else if (sl == 16) vPal = texelFetch(uPal, ivec2(2, pl), 0).rgb * 0.55;
        else if (sl == 17) vPal = texelFetch(uPal, ivec2(8, pl), 0).rgb * 0.35 + 0.02;
        else if (sl == 18) vPal = texelFetch(uPal, ivec2(0, pl), 0).rgb;
        else if (sl == 19) vPal = texelFetch(uPal, ivec2(${COL_NECK}, pl), 0).rgb;
        else if (sl == 20) vPal = texelFetch(uPal, ivec2(${COL_SLEEVE_R}, pl), 0).rgb;
        else if (sl == 21) vPal = texelFetch(uPal, ivec2(${COL_HAIR}, pl), 0).rgb;
        else if (sl == 22) vPal = texelFetch(uPal, ivec2(${COL_MOUTH}, pl), 0).rgb;
        else if (sl == 23) vPal = texelFetch(uPal, ivec2(${COL_WARM}, pl), 0).rgb;
        else if (sl == 24) vPal = texelFetch(uPal, ivec2(${COL_PLATE}, pl), 0).rgb;
        else if (sl == 25) vPal = texelFetch(uPal, ivec2(${COL_TOWEL}, pl), 0).rgb;
        else vPal = texelFetch(uPal, ivec2(sl, pl), 0).rgb;
        // tattoos on a bare arm (bind-pose position around the arm), the maker's mark on the chest
        vec4 gear = texelFetch(uPal, ivec2(${COL_GEAR}, pl), 0);
        vInk = 0.0; vArmP = vec3(0.0); vBrand = 0.0; vBrandUv = vec3(9.0);
        vSkin = vec4(0.0, 0.0, 0.0, -1.0);
        if (sl == 11 || sl == 20) {
          float sd = sl == 11 ? 1.0 : -1.0;
          float am = sl == 11 ? gear.g : gear.b;
          vInk = gear.r * step(0.5, am);
          // 2 = 3/4 sleeve (skin below the cut), 3 = forearm sleeve (skin above the elbow)
          if (am > 1.5) vSkin = vec4(texelFetch(uPal, ivec2(2, pl), 0).rgb, am > 2.5 ? 1.0 + ${C.cutFore} : ${CUT34.toFixed(3)});
          vArmP = vec3((bp.x - sd * ${C.armX}) * sd, (bp.y - ${C.armY0}) / ${C.armLen}, bp.z - (${C.armZ}));
        }
        if (sl == 0) { vBrand = gear.a; vBrandUv = vec3((bp.x + ${C.brandX}) / 0.026, (bp.y - ${C.brandY}) / 0.026, bp.z); }
        // catalog gear: what the fragment shader needs per piece (style numbers in vLook, a colour in vAux)
        vSl = float(sl); vLook = vec4(0.0); vAux = vec3(0.0);
        if (sl == 21) { vec4 tp = texelFetch(uPal, ivec2(${COL_TIP}, pl), 0); vLook = vec4(tp.a, texelFetch(uPal, ivec2(${COL_HAIR}, pl), 0).a, 0.0, 0.0); vAux = tp.rgb; }
        else if (sl == 16) { vec4 lk = texelFetch(uPal, ivec2(${COL_LOOK}, pl), 0); vLook = vec4(lk.b, lk.g, 0.0, 0.0); vAux = texelFetch(uPal, ivec2(${COL_HW}, pl), 0).rgb; }
        else if (sl == 4) vLook.x = texelFetch(uPal, ivec2(${COL_LOOK}, pl), 0).r;
        ${C.tex ? `else if (sl == ${S.gloves}) {
          // glove styles: x = style, aux = a team colour that stands out from the glove
          vec3 gc = texelFetch(uPal, ivec2(${S.gloves}, pl), 0).rgb, sk = texelFetch(uPal, ivec2(${S.skin}, pl), 0).rgb;
          if (distance(gc, sk) > 0.01) {
            vec3 jc = texelFetch(uPal, ivec2(${S.jersey}, pl), 0).rgb, tr = texelFetch(uPal, ivec2(${S.trim}, pl), 0).rgb;
            vec3 tc = dot(jc, vec3(0.299, 0.587, 0.114)) > 0.7 ? tr : jc;
            if (distance(tc, gc) < 0.15) tc = dot(gc, vec3(0.299, 0.587, 0.114)) > 0.5 ? vec3(0.07) : vec3(0.9);
            vLook.x = texelFetch(uPal, ivec2(${COL_HW}, pl), 0).a; vAux = tc;
            // x: +1 back of the hand .. -1 palm; y: down from the top of the cuff (unmorphed)
            vArmP = vec3(dot(normal, vec3(sign(position.x), 0.0, 0.0)), ${C.gloveTop} - position.y, 0.0);
          }
        }` : ''}
        else if (sl == 5) vLook.x = texelFetch(uPal, ivec2(${COL_BAND}, pl), 0).a;
        else if (sl == 12) vLook.y = texelFetch(uPal, ivec2(${COL_ACCENT}, pl), 0).a;
        else if (sl == 22) vLook.x = texelFetch(uPal, ivec2(${COL_LOOK}, pl), 0).a;
        else if (sl == 23) { vBrand = gear.a; vBrandUv = vec3((aNumUv.x - 0.5) * 0.252 / 0.016, (aNumUv.y - 0.5) * 0.25 / 0.016, 1.0); }
        else if (sl == 24) vLook.x = texelFetch(uPal, ivec2(${COL_PLATE}, pl), 0).a;
        else if (sl == 11 || sl == 20) { vLook = vec4(texelFetch(uPal, ivec2(${COL_TOWEL}, pl), 0).a, sl == 11 ? 1.0 : 2.0, 0.0, 0.0); vAux = texelFetch(uPal, ivec2(${COL_BAND}, pl), 0).rgb; }
        else if (sl == 8) { vLook.x = texelFetch(uPal, ivec2(${COL_MOUTH}, pl), 0).a; vAux = texelFetch(uPal, ivec2(${COL_ACCENT}, pl), 0).rgb; }
        else if (sl == 6) { vLook.x = texelFetch(uPal, ivec2(${COL_MOUTH}, pl), 0).a; vAux = texelFetch(uPal, ivec2(8, pl), 0).rgb; }
        // stripes drawn from the baked distance to the stripe line (master model only)
        float hStripe = texelFetch(uPal, ivec2(${FLAGS}, pl), 0).b;
        vTrim = vec2(aTrim, sl == 0 ? 1.0 : sl == 3 ? 2.0 : (sl == 4 && hStripe > 0.5) ? 3.0 : 0.0);
        vTrimCol = texelFetch(uPal, ivec2(1, pl), 0).rgb;
        // officials: black and white stripes on the shirt and sleeves
        vRef = (texelFetch(uPal, ivec2(${COL_NATIVE}, pl), 0).b > 0.5 && (sl == 0 || sl == 11 || sl == 20)) ? 1.0 : 0.0;
        vBP = bp;
        vLogo = texelFetch(uPal, ivec2(${COL_NATIVE}, pl), 0).a;
        ${C.tex ? `vAUv = aUv;
        vTrim2Col = texelFetch(uPal, ivec2(${COL_TRIM2}, pl), 0).rgb;
        vSkinTone = texelFetch(uPal, ivec2(2, pl), 0).rgb;
        vNat = texelFetch(uPal, ivec2(${COL_NATIVE}, pl), 0).rg;
        // how this vertex takes its colour from the model's texture (see the fragment shader)
        if (aUv.x < 0.0) vMode = 0.0;                    // the game's own pieces: palette colour
        else if (sl == 0) vMode = 1.0;                   // jersey
        else if (sl == 3) vMode = 2.0;                   // pants
        else if (sl == 2 || sl == 16) vMode = 3.0;       // bare skin
        else if (sl == 7 || sl == 19) vMode = distance(vPal, vSkinTone) < 0.01 ? 3.0 : 4.0; // hands / neck: bare or gloved
        else if (sl == 11 || sl == 20) { float am = sl == 11 ? gear.g : gear.b; vMode = (am > 0.5 && am < 1.5) ? 3.0 : 4.0; }
        else if (sl == 14 || sl == 15) vMode = 5.0;      // the model's own colour (pads, bands, eyes)
        else if (sl == 1) vMode = 6.0;                   // belt, jaw pads: trim colour
        else if (sl == 8) vMode = 7.0;                   // cleats
        else vMode = 8.0;                                // helmet, facemask, socks, visor: team colour, the model's material` : ''}
        vRM = vec3(ROUGH[sl], METAL[sl], RIM[sl]);
        vCloth = vec2(SPEC[sl], RMIN[sl]);
        vNumUv = aNumUv;
        // the face: its unmorphed position from between the eyes, so eye black sits under the mesh's own eyes whatever the build does
        if (sl == 16) vNumUv = vec3(position.x - (${C.faceX}), position.y - (${C.eyeY}), 0.0);
        ${C.tex ? `// the model's eyes (dark under its visor): flagged -7 so they can be drawn when the visor is off
        else if (sl == ${S.dark} && position.z > 0.14 && position.z < 0.17 && position.y > 1.74 && position.y < 1.775 && abs(position.x - (${C.faceX})) < 0.06)
          vNumUv = vec3(position.x - (${C.faceX}), position.y - (${C.eyeY}), -7.0);` : ''}
        // only pieces that wear catalog gear run the gear shading (most of each player is plain uniform)
        if (sl >= 21) vGear = 1.0;
        else if (sl == 11 || sl == 20) vGear = (int(vLook.x + 0.5) & int(vLook.y + 0.5)) != 0 ? 1.0 : 0.0;
        else if (sl == ${S.gloves}) vGear = vArmP.y > 0.0 && abs(vLook.x - 1.0) > 0.5 ? 1.0 : 0.0;
        else if (sl == ${S.visor}) vGear = vLook.y > 0.5 && vLook.y < 1.5 ? 1.0 : 0.0;
        else vGear = vNumUv.z < -6.5 || vLook.x > 0.5 || vLook.y > 0.5 ? 1.0 : 0.0;
        vNumFill = texelFetch(uPal, ivec2(9, pl), 0).rgb;
        vNumLine = texelFetch(uPal, ivec2(10, pl), 0).rgb;
        vDigits = texelFetch(uPal, ivec2(13, pl), 0).rgb;
        vWord = texelFetch(uPal, ivec2(${FLAGS}, pl), 0).a;
        vAO = aAO;`)
      .replace('#include <uv_vertex>', `
        {
          // Skip players outside this view (all of them are drawn in one instanced call, and in a
          // headset once per eye): a sphere around the hips against the view frustum, before any
          // skinning, palette or shadow work. Every vertex of a skipped player lands beyond the far
          // plane, so its triangles are clipped.
          int cpl = INST;
          vec4 c0 = texelFetch(uBones, ivec2(0, cpl), 0), c1 = texelFetch(uBones, ivec2(1, cpl), 0), c2 = texelFetch(uBones, ivec2(2, cpl), 0);
          vec4 cc = projectionMatrix * (viewMatrix * vec4(c0.y + c0.w, c1.y + c1.w, c2.y + c2.w, 1.0));
          float rx = 2.4 * abs(projectionMatrix[0][0]), ry = 2.4 * abs(projectionMatrix[1][1]);
          if (cc.w < -2.4 || (cc.w > 0.5 && (cc.x - rx > cc.w || cc.x + rx < -cc.w || cc.y - ry > cc.w || cc.y + ry < -cc.w))) {
            gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
            return;
          }
          // gear this player isn't wearing (other hairstyles, coach caps, towels...): skip it the same way
          if (hiddenVariant()) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          ${C.tex ? `// no visor: drop the shade piece so the athlete's own eyes (and eye black) show through the facemask
          if (int(aSlot + 0.5) == ${S.visor} && texelFetch(uPal, ivec2(${COL_ACCENT}, cpl), 0).a > 1.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }` : ''}
        }
        #include <uv_vertex>
        ${C.tex ? '#ifdef USE_NORMALMAP\n vNormalMapUv = aUv;\n#endif' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uDigits;
        uniform sampler2D uWords;
        varying float vWord;
        uniform float uRimI;
        uniform vec2 uBal;
        uniform float uFabric;
        uniform sampler2D uSunMask; uniform vec4 uSunRect; uniform float uSunMaskOn; uniform vec3 uSunL;
        // in the stands' shade? (the field's sun mask, under this pixel along the sun)
        float sunMaskF() {
          if (uSunMaskOn < 0.5 || uSunL.y < 0.02) return 1.0;
          vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix);
          vec2 g = wp.xz - uSunL.xz * (wp.y / uSunL.y);
          return texture2D(uSunMask, (g - uSunRect.xy) / uSunRect.zw).r;
        }
        varying float vSunVis;
        varying vec3 vPal;
        varying vec3 vRM;
        varying vec2 vCloth;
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
        varying vec2 vTrim;
        varying vec3 vTrimCol;
        varying float vRef;
        varying vec3 vBP;
        varying float vLogo;
        uniform sampler2D uLogos;
        flat varying float vSl;
        flat varying vec4 vLook;
        flat varying float vGear;
        flat varying vec3 vAux;
        ${C.tex ? `uniform sampler2D uAlbedo; uniform sampler2D uMR; uniform sampler2D uMask; uniform vec4 uFlat;
        varying vec2 vAUv; varying vec3 vTrim2Col; varying vec3 vSkinTone; varying float vMode; varying vec2 vNat; varying vec3 vAxis;
        ${C.glsl}
        float lumL(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        // a team colour with the model's shading: the pixel's brightness relative to its class
        vec3 recol(vec3 o, vec3 t, vec3 c) { return t * clamp(lumL(o) / max(lumL(c), 0.004), 0.0, 1.8); }
        bool inFlat(vec2 uv) { return uv.x > uFlat.x && uv.y > uFlat.y; }
        vec4 atlasTex(sampler2D t, vec2 uv) { return inFlat(uv) ? textureLod(t, uv, 0.0) : texture2D(t, uv); }` : ''}
        ${GEAR_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = vPal;
        vec3 skinC = vSkin.rgb;
        float shade = 1.0; // fabric shading under the numbers
        float numH = 0.0, numK = 0.0; // tackle-twill numbers: their height (bump) and coverage
        ${C.tex ? `if (vMode > 0.5) {
          // the model's own texture; recoloured only where this player's colours differ from it
          vec3 o = atlasTex(uAlbedo, vAUv).rgb, c = o;
          int md = int(vMode + 0.5);
          if (md == 1 || md == 2) {
            vec3 cb = md == 1 ? SHIRT_BASE : PANTS_BASE;
            if (vNat.x < 0.5 && abs(vTrim.x - 8.0) > 0.5) {
              vec3 m = texture2D(uMask, vAUv).rgb;
              float w0 = clamp(1.0 - m.r - m.g - m.b, 0.0, 1.0);
              c = recol(o, vPal, cb) * w0 + recol(o, vTrimCol, md == 1 ? SHIRT_T1 : PANTS_T1) * m.r
                + recol(o, vTrim2Col, md == 1 ? SHIRT_T2 : PANTS_T2) * m.g + o * m.b;
            } else if (vNat.x < 0.5) c = vPal * 0.94;
            shade = abs(vTrim.x - 8.0) > 0.5 ? clamp(lumL(o) / lumL(cb), 0.7, 1.15) : 1.0;
          }
          else if (md == 3) c = o * vSkinTone / SKIN_BASE;
          else if (md == 4) c = vPal * clamp(lumL(o) / lumL(SKIN_BASE), 0.55, 1.3);
          else if (md == 6) c = vNat.x > 0.5 ? o : recol(o, vTrimCol, SHIRT_T1);
          else if (md == 7) {
            if (vNat.y < 0.5) { vec3 m = texture2D(uMask, vAUv).rgb; c = mix(o, vPal * (0.55 + 6.0 * lumL(o)), clamp(1.0 - m.r - m.g - m.b, 0.0, 1.0)); }
          }
          else if (md == 8) c = vPal;
          diffuseColor.rgb = any(isnan(c)) ? vPal : c;
          skinC = o * vSkinTone / SKIN_BASE;
        }` : ''}
        if (vTrim.x < 1.0 && vTrim.y > 0.5) {
          float td = vTrim.x, ta = max(fwidth(td), 0.0008), tk;
          if (vTrim.y < 1.5) tk = 1.0 - smoothstep(0.018 - ta, 0.018 + ta, td) + smoothstep(0.026 - ta, 0.026 + ta, td) * (1.0 - smoothstep(0.034 - ta, 0.034 + ta, td));
          else if (vTrim.y < 2.5) tk = 1.0 - smoothstep(0.013 - ta, 0.013 + ta, td);
          else tk = 1.0 - smoothstep(0.016 - ta, 0.016 + ta, td);
          diffuseColor.rgb = mix(diffuseColor.rgb, vTrimCol, clamp(tk, 0.0, 1.0));
        }
        if (vNumUv.z > 3.5) {
          // helmet logo decal: cell (index - 1) of the logo atlas. The left side (+x) shows it as on
          // the team card (the card's helmet faces left); the right side reads the same way from outside.
          float li = floor(vLogo - 0.5);   // rounded: the interpolated index wobbles around a whole number
          vec2 lu = clamp(vNumUv.xy, 0.0, 1.0);
          if (vNumUv.z > 4.5) lu.x = 1.0 - lu.x;
          vec2 lc = vec2(mod(li, ${LOGO_COLS.toFixed(1)}), floor(li / ${LOGO_COLS.toFixed(1)}));
          vec4 lt = texture2D(uLogos, vec2((lc.x + lu.x) / ${LOGO_COLS.toFixed(1)}, 1.0 - (lc.y + 1.0 - lu.y) / ${LOGO_ROWS.toFixed(1)}));
          if (lt.a < 0.5) discard;
          diffuseColor.rgb = pow(lt.rgb, vec3(2.2));
        }
        if (vRef > 0.5) {
          // stripes around the body, about an inch wide (a whole number of them, so they meet at the back)
          float sa = atan(vBP.x, vBP.z) * ${(18 / Math.PI).toFixed(6)};
          float sw = max(fwidth(sa), 0.001);
          float sk = smoothstep(0.5 - sw, 0.5 + sw, abs(fract(sa) - 0.5) * 2.0);
          diffuseColor.rgb = mix(vec3(0.88), vec3(0.025), sk) * clamp(shade, 0.75, 1.1);
        }
        float bareK = 1.0;
        if (vSkin.a > 1.0) {
          // forearm sleeve: skin above the elbow
          bareK = smoothstep(vSkin.a - 1.012, vSkin.a - 0.988, vArmP.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, skinC, bareK);
        } else if (vSkin.a > 0.0) {
          // 3/4 sleeve: skin below the hem
          bareK = 1.0 - smoothstep(vSkin.a - 0.012, vSkin.a + 0.012, vArmP.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, skinC, bareK);
        }
        if (vInk > 0.5) {
          float ink = tattooInk(atan(vArmP.z, vArmP.x) / 6.2832 + 0.5, vArmP.y, floor(vInk + 0.5));
          diffuseColor.rgb = mix(diffuseColor.rgb, INK, ink * 0.78 * bareK);
        }
        ${gearFrag(C)}
        if (vBrand > 0.5 && vBrandUv.z > 0.04) {
          float bm = brandMark(vBrandUv.xy, floor(vBrand + 0.5));
          vec3 mc = dot(vPal, vec3(0.299, 0.587, 0.114)) > 0.6 ? vec3(0.06) : vec3(0.95);
          diffuseColor.rgb = mix(diffuseColor.rgb, mc, bm);
        }
        {
          vec2 nuv = vNumUv.xy;
          bool front = vNumUv.z > 0.5 && vNumUv.z < 1.5;
          if (vWord > 0.5 && front) {
            // team wordmark across the chest; the number moves down a little under it
            vec2 wuv = vec2((nuv.x - 0.04) / 0.92, (nuv.y - 0.86) / 0.25);
            if (wuv.x > 0.0 && wuv.x < 1.0 && wuv.y > 0.0 && wuv.y < 1.0) {
              vec2 wc = vec2(wuv.x, 1.0 - (floor(vWord - 0.5) + 1.0 - wuv.y) / ${WORD_ROWS.toFixed(1)});
              vec4 wt = texture2D(uWords, wc);
              diffuseColor.rgb = mix(diffuseColor.rgb, vNumLine * shade, wt.g);
              diffuseColor.rgb = mix(diffuseColor.rgb, vNumFill * shade, wt.r);
            }
            nuv.y = (nuv.y + 0.2) / 1.02;
          }
          float cnt = vDigits.z;
          float inPanel = step(0.9, abs(vNumUv.z)) * step(abs(vNumUv.z), 3.0) * step(0.0, nuv.x) * step(nuv.x, 1.0) * step(0.0, nuv.y) * step(nuv.y, 1.0) * step(0.5, cnt);
          float two = step(1.5, cnt);
          float sx = nuv.x * 2.0;
          float lx = mix(sx - 0.5, fract(sx), two);
          float dg = mix(vDigits.y, nuv.x < 0.5 ? vDigits.x : vDigits.y, two);
          float inDigit = step(0.0, lx) * step(lx, 1.0);
          vec2 tc = vec2((dg + clamp(lx, 0.02, 0.98)) / 10.0, nuv.y);
          vec2 tgx = dFdx(vec2(sx / 10.0, nuv.y)), tgy = dFdy(vec2(sx / 10.0, nuv.y));
          vec4 t = textureGrad(uDigits, tc, tgx, tgy);
          float m = inPanel * inDigit;
          float cov = max(t.r, t.g);
          // the twill stands off the jersey: a soft shadow just below it (a blurred, lower sample)
          vec4 tsh = textureGrad(uDigits, tc + vec2(0.0, 0.035), tgx * 10.0 + vec2(0.004, 0.0), tgy * 10.0 + vec2(0.0, 0.03));
          diffuseColor.rgb *= 1.0 - 0.26 * max(tsh.r, tsh.g) * (1.0 - cov) * m * uFabric;
          diffuseColor.rgb = mix(diffuseColor.rgb, vNumLine * shade, t.g * m);
          diffuseColor.rgb = mix(diffuseColor.rgb, vNumFill * shade, t.r * m);
          diffuseColor.rgb *= 1.0 - 0.32 * t.b * m * uFabric; // the stitching sinks into the twill
          numH = (t.r * 0.55 + cov * 0.45 - t.b * 0.35) * m;
          numK = cov * m;
        }`)
      .replace('#include <roughnessmap_fragment>', C.tex ? `
        float roughnessFactor = vRM.x;
        float metalnessFactor = vRM.y;
        if (vMode > 0.5 && abs(vMode - 4.0) > 0.5) {
          // the model's own material (gloves and sleeves keep the game's fabric)
          vec2 rm = atlasTex(uMR, vAUv).gb;
          roughnessFactor = rm.x; metalnessFactor = rm.y;
        }
        roughnessFactor = max(roughnessFactor, vCloth.y);
        roughnessFactor = mix(roughnessFactor, 0.44, numK * 0.85 * uFabric); // polyester twill has a low shine
        if (gRough >= 0.0) roughnessFactor = gRough;
        if (gMetal >= 0.0) metalnessFactor = gMetal;` : 'float roughnessFactor = max(vRM.x, vCloth.y); roughnessFactor = mix(roughnessFactor, 0.44, numK * 0.85 * uFabric); if (gRough >= 0.0) roughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', C.tex ? '' : 'float metalnessFactor = gMetal >= 0.0 ? gMetal : vRM.y;')
      .replace('#include <normal_fragment_maps>', C.tex ? `
        #ifdef USE_NORMALMAP_TANGENTSPACE
        // textured cells only (flat colour cells and the game's pieces have no usable UV slope)
        vec2 duv = abs(dFdx(vNormalMapUv)) + abs(dFdy(vNormalMapUv));
        if (vAUv.x >= 0.0 && !inFlat(vAUv) && duv.x + duv.y > 1e-6 && abs(vTrim.x - 8.0) > 0.5) {
          vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale;
          vec3 nm = tbn * mapN;
          if (dot(nm, nm) > 1e-8 && !any(isnan(nm))) normal = normalize(nm);
        }
        #endif
        ${TWILL_BUMP}` : '#include <normal_fragment_maps>\n' + TWILL_BUMP)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float nv = saturate(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance += diffuseColor.rgb * vRM.z * uRimI * pow(1.0 - nv, 3.0) * vAO;
          if (gChrome > 0.5) {
            // chrome: a soft sky-over-turf reflection, so it shines without an environment map too
            vec3 rv = reflect(-normalize(vViewPosition), normal);
            float up = dot(rv, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
            vec3 sky = mix(vec3(0.05, 0.07, 0.05), vec3(0.75, 0.8, 0.88), smoothstep(-0.15, 0.35, up)) + 0.6 * smoothstep(0.02, 0.0, abs(up - 0.08));
            totalEmissiveRadiance += diffuseColor.rgb * sky * 0.45 * uBal.y * vAO;
          }
        }`)
      .replace('#include <aomap_fragment>', `
        float sunLit = vSunVis * sunMaskF();
        reflectedLight.directDiffuse *= sunLit * uBal.x;
        reflectedLight.directSpecular *= sunLit * uBal.x * vCloth.x;
        reflectedLight.indirectSpecular *= mix(1.0, vCloth.x, 0.7);
        reflectedLight.indirectDiffuse *= uBal.y;
        reflectedLight.indirectDiffuse *= vAO;
        reflectedLight.indirectSpecular *= mix(1.0, vAO, 0.8);
        reflectedLight.directDiffuse *= mix(1.0, vAO, 0.55);
        reflectedLight.directSpecular *= mix(1.0, vAO, 0.4);
        ${C.tex ? `if (abs(vMode - 2.0) < 0.5) {
          // light pants between the legs mirror the turf: keep its brightness, not all its green
          vec3 lw = vec3(0.2126, 0.7152, 0.0722);
          reflectedLight.indirectSpecular = mix(vec3(dot(reflectedLight.indirectSpecular, lw)), reflectedLight.indirectSpecular, 0.35);
          reflectedLight.indirectDiffuse = mix(vec3(dot(reflectedLight.indirectDiffuse, lw)) * diffuseColor.rgb / max(dot(diffuseColor.rgb, lw), 0.02), reflectedLight.indirectDiffuse, 0.55);
        }
        ${FABRIC_LIGHT}` : ''}`);
  };
  mat.customProgramCacheKey = () => 'gridiron-athlete-v12-' + C.key;
  return mat;
}

function makeDepthMaterial(palette, bones, C) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPal = { value: palette };
    sh.uniforms.uBones = { value: bones };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${skinGLSL(C)}`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = (skinMat() * vec4(bindPos(), 1.0)).xyz;
        if (hiddenVariant()) transformed = vec3(0.0, -100.0, 0.0);`);
  };
  mat.customProgramCacheKey = () => 'gridiron-athlete-depth-v6-' + C.key;
  return mat;
}

// The shadow caster: one rounded prism per body part, built around the bind-pose joints and
// fixed to that part's bone, so it bends and runs exactly like the player.
function shadowProxy() {
  const J = (b, dx = 0, dy = 0, dz = 0) => [JOINT[b * 3] + dx, JOINT[b * 3 + 1] + dy, JOINT[b * 3 + 2] + dz];
  const P = [], BN = [], I = [];
  const prism = (bone, a, b, rx, rz, sides = 6) => {
    const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...ax) || 1;
    const d = ax.map((v) => v / L);
    // a frame around the segment: u along x where possible, v = d x u
    let u = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
    const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
    u = [u[0] - k * d[0], u[1] - k * d[1], u[2] - k * d[2]];
    const ul = Math.hypot(...u); u = u.map((x) => x / ul);
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const base = P.length / 3;
    for (const c of [a, b]) {
      for (let i = 0; i < sides; i++) {
        const t = (i / sides) * Math.PI * 2, cu = Math.cos(t) * rx, sv = Math.sin(t) * rz;
        P.push(c[0] + u[0] * cu + v[0] * sv, c[1] + u[1] * cu + v[1] * sv, c[2] + u[2] * cu + v[2] * sv);
        BN.push(bone, bone);
      }
    }
    for (let i = 0; i < sides; i++) {
      const i1 = (i + 1) % sides;
      I.push(base + i, base + sides + i, base + i1, base + i1, base + sides + i, base + sides + i1);
      if (i > 0 && i < sides - 1) I.push(base, base + i1, base + i, base + sides, base + sides + i, base + sides + i1);
    }
  };
  const O = B;
  const pel = J(O.pelvis), sp = J(O.spine), ch = J(O.chest), nk = J(O.neck), hd = J(O.head);
  prism(O.pelvis, [pel[0], pel[1] - 0.1, pel[2]], sp, 0.17, 0.13);
  prism(O.spine, sp, ch, 0.18, 0.13);
  prism(O.chest, ch, [nk[0], nk[1] + 0.02, nk[2]], 0.29, 0.16, 8);
  prism(O.neck, nk, hd, 0.07, 0.07, 5);
  prism(O.head, [hd[0], hd[1] - 0.03, hd[2] + 0.02], [hd[0], hd[1] + 0.28, hd[2] + 0.02], 0.13, 0.15, 8);
  for (const [arm, fore, hand] of [[O.armL, O.foreL, O.handL], [O.armR, O.foreR, O.handR]]) {
    prism(arm, J(arm), J(fore), 0.068, 0.068);
    prism(fore, J(fore), J(hand), 0.05, 0.05);
    prism(hand, J(hand), J(hand, 0, -0.17, 0.01), 0.045, 0.03, 5);
  }
  for (const [th, sh, ft] of [[O.thighL, O.shinL, O.footL], [O.thighR, O.shinR, O.footR]]) {
    prism(th, J(th), J(sh), 0.09, 0.09);
    prism(sh, J(sh), J(ft), 0.065, 0.065);
    prism(ft, J(ft, 0, -0.03, -0.05), J(ft, 0, -0.045, 0.19), 0.05, 0.04, 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aBones', new THREE.Float32BufferAttribute(BN, 2));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3), 1));
  g.setAttribute('aVar', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3), 1));
  g.setIndex(I);
  return g;
}

// Sun shadows on the field: each player's own (skinned, animated) body flattened onto the ground
// along the sun's rays, so the shadow has his exact pose, like a shadow map on a flat field but
// without one. The colour multiplies what is already drawn (grass lit only by the sky); the
// stencil lets each pixel darken once where arms and legs overlap. No shadow inside the stands'
// shadow (the field's sun mask).
function makeSunShadowMaterial(palette, bones, C) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPal: { value: palette }, uBones: { value: bones },
      uSunD: { value: new THREE.Vector3(0, 1, 0) }, uShade: { value: new THREE.Color(0.36, 0.46, 0.58) },
      uMask: { value: null }, uRect: { value: new THREE.Vector4(-40, -72, 80, 144) }, uMaskOn: { value: 0 },
    },
    vertexShader: `
      ${skinGLSL(C)}
      uniform vec3 uSunD;
      varying vec2 vXZ;
      void main() {
        vec3 p = (skinMat() * vec4(bindPos(), 1.0)).xyz;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        if (hiddenVariant()) w.y = -100.0;
        float h = max(w.y - 0.025, 0.0);
        w.xyz -= uSunD * (h / uSunD.y);
        w.y = 0.025;
        vXZ = w.xz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 uShade;
      uniform sampler2D uMask;
      uniform vec4 uRect;
      uniform float uMaskOn;
      varying vec2 vXZ;
      void main() {
        float lit = uMaskOn > 0.5 ? texture2D(uMask, (vXZ - uRect.xy) / uRect.zw).r : 1.0;
        gl_FragColor = vec4(mix(vec3(1.0), uShade, lit), 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: true, premultipliedAlpha: true, blending: THREE.MultiplyBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false, fog: false,
    stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp,
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp,
  });
}

const U_MASK = (r) => !!r.LU.uSunMask.value;
// Every renderer, so the skeleton and all meshes switch to the master model in the same frame.
const RENDERERS = new Set();
let MODEL = null; // { info, cfg } once the master athlete model is in use

// Load the master athlete model (local files) and switch every player renderer to it. Until it
// arrives, and if it can't load, players use the built-in procedural athlete.
// hiTex: load the large texture atlas (desktops, newer headsets)
// Levels of detail per renderer detail setting: every player far away uses FAR, the NEAR_K
// players closest to the viewer (within NEAR_D metres) use NEAR.
const FAR_LOD = [0, 0, 1], NEAR_LOD = [1, 2, 3], NEAR_K = [3, 4, 10], NEAR_D = 16;
const VIEW = new THREE.Vector3(0, 1.7, 0);
// Where the viewer is (each frame, before commit): picks who gets the detailed mesh.
export function setViewer(v) { VIEW.copy(v); }

export async function useAthleteModel(opts = {}) {
  if (MODEL) return true;
  const lods = [...new Set([...RENDERERS].flatMap((r) => [FAR_LOD[r.detail], NEAR_LOD[r.detail]]))];
  try {
    const datas = await Promise.all(lods.map((l) => loadAthleteLOD(l)));
    const info = datas[0].info;
    if (!info.rig) throw new Error('model file has no skeleton');
    const cfg = shaderCfg(info);
    if (cfg.tex) {
      try { Object.assign(cfg, await loadAthleteTextures(info.atlas, opts.texLevel ?? 1)); }
      catch (e) { console.warn('Athlete textures not loaded; flat colours.', e); cfg.tex = false; cfg.key = 'm1'; }
    }
    setSkeleton(info.rig); refreshBody();
    MODEL = { info, cfg };
    for (const r of RENDERERS) r.applyModel(datas[lods.indexOf(FAR_LOD[r.detail])], datas[lods.indexOf(NEAR_LOD[r.detail])]);
    return true;
  } catch (e) {
    console.warn('Master athlete model not loaded; using the built-in athlete.', e);
    return false;
  }
}
export const athleteModelInfo = () => (MODEL ? MODEL.info : null);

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
    // body capsules for self-shadowing (see CAPS), and the lighting every player shares
    this.caps = new Float32Array(NCAP * 2 * 4 * capacity);
    this.capsTex = new THREE.DataTexture(this.caps, NCAP * 2, capacity, THREE.RGBAFormat, THREE.FloatType);
    this.capsTex.minFilter = this.capsTex.magFilter = THREE.NearestFilter;
    this.capsTex.needsUpdate = true;
    this.LU = {
      uCaps: { value: this.capsTex }, uSunL: { value: new THREE.Vector3(0, 1, 0) }, uSelfSh: { value: 0 },
      uSunMask: { value: null }, uSunRect: { value: new THREE.Vector4(-40, -72, 80, 144) }, uSunMaskOn: { value: 0 },
      uBal: { value: new THREE.Vector2(1, 1) },
      uFabric: { value: detail >= 1 ? 1 : 0 },
    };
    const C = MODEL ? MODEL.cfg : shaderCfg(null);
    // two meshes: far (every player) and near (the closest few, in more detail); aInst lists the
    // players each one draws this frame
    this.instFar = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    this.instNear = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    const mat = makeMaterial(this.palTex, this.boneTex, this.digits, C, this.LU), depth = makeDepthMaterial(this.palTex, this.boneTex, C);
    this.mesh = new THREE.InstancedMesh(this.withInst(buildAthlete(detail), this.instFar), mat, capacity);
    this.near = new THREE.InstancedMesh(this.withInst(new THREE.BufferGeometry(), this.instNear), mat, capacity);
    this.near.count = 0; this.near.visible = false;
    for (const m of [this.mesh, this.near]) { m.customDepthMaterial = depth; m.frustumCulled = false; scene.add(m); }
    // day games: pose-true sun shadows of every player, drawn from the far level of detail
    this.instAll = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    this.sunShadow = new THREE.InstancedMesh(this.shadowGeo(), makeSunShadowMaterial(this.palTex, this.boneTex, C), capacity);
    this.sunShadow.count = 0; this.sunShadow.visible = false; this.sunShadow.frustumCulled = false;
    this.sunShadow.renderOrder = 1;
    scene.add(this.sunShadow);
    RENDERERS.add(this);
    if (MODEL) this.loadModel(detail);
    // Contact shadow under each player, plus four soft shadows thrown by the corner light banks.
    const blob = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const shOpts = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, toneMapped: false };
    this.shadows = new THREE.InstancedMesh(blob, new THREE.MeshBasicMaterial({ map: shadowTexture(false), ...shOpts }), capacity);
    this.spread = new THREE.InstancedMesh(blob, new THREE.MeshBasicMaterial({ map: shadowTexture(true), opacity: 0.55, ...shOpts }), capacity * 4);
    for (const m of [this.shadows, this.spread]) { m.frustumCulled = false; m.renderOrder = 1; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.realShadows = false;
    this.shadowOnly = new Set(); // slots that cast a sun shadow but aren't drawn (your own body)
    this.slots = new Array(capacity).fill(null);
    this.used = 0;
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) this.hideSlot(i);
    this.updateCounts();
    this.mA = new THREE.Matrix4(); this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.col = new THREE.Color();
  }

  withInst(g, attr) { g.setAttribute('aInst', attr); return g; }

  // A light stand-in body for casting shadows (about 300 triangles), skinned like the real one.
  shadowGeo() { return this.withInst(shadowProxy(), this.instAll); }
  refreshShadowGeo() {
    if (!this.sunShadow) return;
    const old = this.sunShadow.geometry;
    this.sunShadow.geometry = this.shadowGeo(); // the skeleton's proportions may have changed
    old.dispose();
  }

  loadModel(detail) {
    Promise.all([loadAthleteLOD(FAR_LOD[detail]), loadAthleteLOD(NEAR_LOD[detail])])
      .then(([f, n]) => { if (this.detail === detail) this.applyModel(f, n); }).catch(() => {});
  }

  // Swap in geometry of another detail level (graphics setting changed).
  setDetail(detail) {
    if (detail === this.detail) return;
    this.detail = detail;
    this.LU.uFabric.value = detail >= 1 ? 1 : 0; // cloth sheen, twill numbers, skin scattering
    if (MODEL) { this.loadModel(detail); return; }
    this.mesh.geometry.dispose();
    this.mesh.geometry = this.withInst(buildAthlete(detail), this.instFar);
    this.refreshShadowGeo();
  }

  // Use the master athlete model (far and near levels of detail, shaders for its landmarks).
  applyModel(far, near) {
    const ex = Math.min(2, this.detail);
    for (const [m, data, attr, isFar] of [[this.mesh, far, this.instFar, true], [this.near, near, this.instNear, false]]) {
      const old = m.geometry;
      m.geometry = this.withInst(modelGeometry(data, ex, isFar), attr);
      old.dispose();
    }
    this.refreshShadowGeo();
    this.near.visible = true;
    if (this.modelKey !== MODEL.cfg.key) {
      this.modelKey = MODEL.cfg.key;
      this.mesh.material.dispose(); this.mesh.customDepthMaterial.dispose();
      const mat = makeMaterial(this.palTex, this.boneTex, this.digits, MODEL.cfg, this.LU), depth = makeDepthMaterial(this.palTex, this.boneTex, MODEL.cfg);
      for (const m of [this.mesh, this.near]) { m.material = mat; m.customDepthMaterial = depth; }
      const old = this.sunShadow.material, sm = makeSunShadowMaterial(this.palTex, this.boneTex, MODEL.cfg);
      for (const k of ['uSunD', 'uShade', 'uMask', 'uRect', 'uMaskOn']) sm.uniforms[k].value = old.uniforms[k].value;
      this.sunShadow.material = sm; old.dispose();
    }
  }

  dispose() { RENDERERS.delete(this); }

  // With a real shadow map the four spread blobs are dropped and the contact shadow shrinks.
  setRealShadows(on) {
    this.realShadows = on;
    this.spread.visible = !on && !this.sunK;
    this.sunShadow.visible = !on && !!this.sunK;
    this.mesh.castShadow = this.near.castShadow = on;
    this.LU.uSelfSh.value = !on && this.sunK && !this.selfShOff ? 1 : 0;
  }

  // Turn the players' capsule self-shadowing off to save vertex work (core/perf.js on a slow device).
  limitSelfShadow(off) { this.selfShOff = off; if (off) this.LU.uSelfSh.value = 0; else this.setRealShadows(this.realShadows); }

  // Where the stands shade the field (the field's sun mask), so players there throw no shadow.
  setSunMask(m) {
    const U = this.sunShadow.material.uniforms;
    U.uMaskOn.value = m ? 1 : 0;
    U.uMask.value = m ? m.tex : null;
    if (m) U.uRect.value.set(...m.rect);
    // the players themselves: no sun inside the stands' shadow
    const L = this.LU;
    L.uSunMaskOn.value = m && this.sunK ? 1 : 0; L.uSunMask.value = m ? m.tex : null;
    if (m) L.uSunRect.value.set(...m.rect);
  }

  // Sunlit day: more sun and less sky on the players, as on a bright afternoon (the sky fill is
  // tuned for the field and stands). 1, 1 under lights.
  setLightBalance(direct, indirect) { this.LU.uBal.value.set(direct, indirect); }

  // dir: toward the sun in a day game, or null under the stadium lights (four soft shadows).
  setSun(dir) {
    const M = this.spread.material;
    if (!this.softTex) { this.softTex = M.map; this.sunTex = sunShadowTexture(); }
    if (!dir || dir.y <= 0.05) {
      this.sunK = null; M.opacity = 0.55; M.map = this.softTex;
      this.sunShadow.visible = false; this.spread.visible = !this.realShadows;
      this.LU.uSelfSh.value = 0; this.LU.uSunMaskOn.value = 0;
      return;
    }
    const h = Math.hypot(dir.x, dir.z) || 1;
    const dx = -dir.x / h, dz = -dir.z / h;
    this.sunK = { dx, dz, ang: Math.atan2(dx, dz), len: Math.min(5.5, 1.9 * h / dir.y) };
    M.opacity = 0.82; M.map = this.sunTex;
    // a very low sun stretches shadows too far: clamp the ray to 22 degrees
    const d = this.sunShadow.material.uniforms.uSunD.value.copy(dir);
    if (d.y < 0.375) { d.y = 0; d.setLength(0.927); d.y = 0.375; }
    d.normalize();
    this.sunShadow.visible = !this.realShadows;
    this.spread.visible = false; // the body's own shadow replaces the soft blobs
    this.LU.uSunL.value.copy(dir).normalize();
    this.LU.uSelfSh.value = this.realShadows || this.selfShOff ? 0 : 1;
    this.LU.uSunMaskOn.value = U_MASK(this) ? 1 : 0;
  }

  updateCounts() {
    let hi = -1;
    for (let i = 0; i < this.capacity; i++) if (this.slots[i]) hi = i;
    this.used = hi + 1;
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
  free(i) { if (i >= 0) { this.slots[i] = null; this.shadowOnly.delete(i); this.hideSlot(i); this.updateCounts(); } }
  freeAll() { for (let i = 0; i < this.capacity; i++) { this.slots[i] = null; this.hideSlot(i); } this.shadowOnly.clear(); this.updateCounts(); }
  setShadowOnly(i, on) { if (i >= 0) { if (on) this.shadowOnly.add(i); else this.shadowOnly.delete(i); } }
  get sunOn() { return this.sunShadow.visible; }

  hideSlot(i) {
    this.bones.fill(0, i * NB * 12, (i + 1) * NB * 12);
    this.caps.fill(0, i * NCAP * 8, (i + 1) * NCAP * 8);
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
    // headwear: 1 turtleneck, 2 neck gaiter, 3 skull cap (bare neck), 4 balaclava
    const hw = c.headwear ?? (c.neck != null ? 1 : 0);
    putCol(COL_NECK, hw === 3 ? c.skin : c.neck ?? c.skin);
    putCol(COL_HW, c.neck ?? 0x15171c);
    P[o + COL_HW * 4 + 3] = c.gloveStyle ?? 1; // glove style (GLOVE_STYLES)
    const gq = o + COL_GEAR * 4;
    // arm: 1 = bare, 0 = full sleeve, 2 = 3/4 sleeve (skin and ink below the hem)
    // arm: 1 = bare, 0 = full sleeve, 2 = 3/4 sleeve (skin and ink below the hem), 3 = forearm sleeve
    const style = c.sleeve34 ? 2 : c.sleeveFore ? 3 : 0;
    P[gq] = c.tattoo || 0; P[gq + 1] = sl == null ? 1 : style; P[gq + 2] = sr == null ? 1 : style; P[gq + 3] = c.brand || 0;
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
    P[f] = c.coach ? 1 : 0; P[f + 1] = c.towel === true ? 1 : (c.towel | 0); P[f + 2] = c.helmetStripe === false ? 0 : 1;
    P[f + 3] = c.wordmark && !c.coach ? wordRow(c.wordmark) + 1 : 0;
    // second trim colour (textured uniforms): given, or the helmet colour, or white/black
    putCol(COL_TRIM2, c.trim2 ?? (c.helmet !== trim && c.helmet !== c.jersey ? c.helmet : lum(c.jersey) > 0.6 ? 0x15171c : 0xf2f2f2));
    // the master model's own uniform (no recolour) and cleats
    const nq = o + COL_NATIVE * 4;
    P[nq] = c.native ? 1 : 0; P[nq + 1] = lum(c.cleats ?? 0x16171a) < 0.2 ? 1 : 0; P[nq + 2] = c.ref ? 1 : 0;
    { const li = c.logoTeam ? logoCell(c.logoTeam) : -1; P[nq + 3] = li < 0 ? 0 : li + 1; }
    // body type: belly, muscle, neck (0..1 each; see body.js)
    const bt = c.build || {}, q = o + COL_BUILD * 4;
    P[q] = bt.belly || 0; P[q + 1] = bt.muscle || 0; P[q + 2] = bt.neck || 0; P[q + 3] = c.girdle ? 1 : 0;
    // catalog gear (see the COL_ constants)
    const put4 = (k, hex, a) => { col.set(hex); const i4 = o + k * 4; P[i4] = col.r; P[i4 + 1] = col.g; P[i4 + 2] = col.b; P[i4 + 3] = a; };
    put4(COL_HAIR, c.hairHex ?? 0x120e0c, c.hairTip != null ? 1 : 0);
    put4(COL_TIP, c.hairTip ?? 0xd2a02a, c.hair | 0);
    { const l = o + COL_LOOK * 4; P[l] = c.helmetFinish | 0; P[l + 1] = c.eyeBlack | 0; P[l + 2] = hw; P[l + 3] = c.mouth | 0; }
    put4(COL_MOUTH, c.mouthHex ?? 0xdfe6ea, c.cleatStyle | 0);
    put4(COL_WARM, c.warmerHex ?? 0x15171c, c.handWarmer ? 1 : 0);
    put4(COL_PLATE, c.plateHex ?? 0x141518, c.backPlate ? (c.plateChrome ? 2 : c.plateStripes ? 3 : 1) : 0);
    put4(COL_TOWEL, c.towelHex ?? 0xf0f0f0, c.armBands | 0);
    put4(COL_BAND, c.bandHex ?? 0x15171c, c.facemaskChrome ? 1 : 0);
    put4(COL_ACCENT, c.cleatAccent ?? trim, c.visorIri ? 1 : c.visorHex == null && !c.visor ? 2 : 0);
    this.palTex.needsUpdate = true;
  }

  // P: pose from animPose() — { ch, x, y, z, yaw, scale, width, leanF, leanS, hideHead, hideArms, shadow }
  setPose(i, P) {
    if (!P.info) P.info = {};
    solvePose(P, this.bones, i * NB * 12, P.info);
    const { mA, v, q, s } = this;
    const sc = P.scale || 1, w = P.width || 1;
    if (this.LU.uSelfSh.value) this.writeCaps(i, sc, w, P);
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
      v.set(cx + K.dx * L * 0.48, 0.028, cz + K.dz * L * 0.48);
      q.setFromAxisAngle(this.up, K.ang);
      s.set(0.95 * sh * w, 1, L * 1.02 + 0.2 * sh);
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

  // Body capsules of the pose just solved (world joint positions from rig.js), for self-shadowing.
  writeCaps(i, sc, w, P) {
    const { WT, WR } = lastWorld(), C = this.caps, o = i * NCAP * 8;
    const hide = (k) => (P.hideHead && k === 2) || (P.hideArms && k >= 3 && k <= 6);
    for (let k = 0; k < NCAP; k++) {
      const [a, b, r] = CAPS[k], q = o + k * 8;
      if (hide(k)) { C[q + 3] = 0; continue; }
      C[q] = WT[a * 3]; C[q + 1] = WT[a * 3 + 1]; C[q + 2] = WT[a * 3 + 2];
      C[q + 3] = r * sc * (k <= 1 ? w : 1);
      if (b >= 0) { C[q + 4] = WT[b * 3]; C[q + 5] = WT[b * 3 + 1]; C[q + 6] = WT[b * 3 + 2]; } else {
        // top of the helmet: up the head bone from the skull pivot
        const h = 0.17, R = 4 * 9; // (the rotation rows carry the scale)
        C[q + 4] = WT[12] + WR[R + 1] * h; C[q + 5] = WT[13] + WR[R + 4] * h; C[q + 6] = WT[14] + WR[R + 7] * h;
      }
    }
  }

  // Who is drawn by which mesh: the closest few players (by pelvis position) in full detail.
  pickLods() {
    const B3 = this.bones, pj = B.pelvis, jx = JOINT[pj * 3], jy = JOINT[pj * 3 + 1], jz = JOINT[pj * 3 + 2];
    const K = this.near.visible ? Math.round(NEAR_K[this.detail] * (this.nearScale ?? 1)) : 0;
    const near = this.nearPick || (this.nearPick = []);
    near.length = 0;
    let nf = 0;
    const F = this.instFar.array, N = this.instNear.array;
    const SO = this.shadowOnly;
    for (let i = 0; i < this.used; i++) {
      if (!this.slots[i] || (SO.size && SO.has(i))) continue;
      if (K) {
        const o = i * NB * 12 + pj * 12;
        const x = B3[o] * jx + B3[o + 1] * jy + B3[o + 2] * jz + B3[o + 3];
        const y = B3[o + 4] * jx + B3[o + 5] * jy + B3[o + 6] * jz + B3[o + 7];
        const z = B3[o + 8] * jx + B3[o + 9] * jy + B3[o + 10] * jz + B3[o + 11];
        const d = (x - VIEW.x) ** 2 + (y - VIEW.y) ** 2 + (z - VIEW.z) ** 2;
        if (d < NEAR_D * NEAR_D) {
          if (near.length < K) { near.push([d, i]); continue; }
          let w = 0; for (let k = 1; k < near.length; k++) if (near[k][0] > near[w][0]) w = k;
          if (d < near[w][0]) { F[nf++] = near[w][1]; near[w] = [d, i]; continue; }
        }
      }
      F[nf++] = i;
    }
    for (let k = 0; k < near.length; k++) N[k] = near[k][1];
    this.mesh.count = nf; this.near.count = near.length;
    this.instFar.needsUpdate = true; this.instNear.needsUpdate = true;
    if (this.sunShadow.visible) {
      const A = this.instAll.array; let na = 0;
      for (let i = 0; i < this.used; i++) if (this.slots[i]) A[na++] = i;
      this.sunShadow.count = na; this.instAll.needsUpdate = true;
    }
  }

  commit() {
    this.pickLods();
    this.boneTex.needsUpdate = true;
    if (this.LU.uSelfSh.value) this.capsTex.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
    if (!this.realShadows) this.spread.instanceMatrix.needsUpdate = true;
  }
}
