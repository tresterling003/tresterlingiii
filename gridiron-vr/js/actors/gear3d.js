// Catalog gear built onto the master athlete model (the choices are listed in js/game/data.js):
// hair out the back of the helmet (locs, braids, twists, flow), a mouthpiece, a hand warmer, a
// back plate and a second hip towel. Each piece is fitted to the model's own surfaces (depth maps
// rasterised from its triangles) and carries a variant id (aVar), so the shader draws it only on
// players who wear it. Pieces are made in the model's bind pose and skinned with two bones like
// the rest of the body.
import { BONE as B, JOINT } from './rig.js';
import { S } from './slots.js';

// variant ids (aVar) and the code in aNumUv.z that tells the fragment shader which piece it is
export const VAR = { locs: 6, braids: 7, twists: 8, flow: 9, mouth: 10, warmer: 11, plate: 12, towelR: 13, farHair: 14 };
export const NUMZ = { hair: -6, mouth: -7, warmer: -8, plate: -9, towel: -10 };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The body seen along z over a box [x0, x1, y0, y1]: for each cell the front-most (front = true)
// or back-most z of the chosen triangles, holes filled from their neighbours. Returns a sampler
// (x, y) -> z, NaN well away from the body.
function depthMap(A, index, pick, box, cell, front) {
  const [x0, x1, y0, y1] = box, nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1;
  let Z = new Float32Array(nx * ny).fill(NaN);
  const P = A.POSITION;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    if (!pick(a) || !pick(b) || !pick(c)) continue;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
    const cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
    const mnx = Math.min(ax, bx, cx), mxx = Math.max(ax, bx, cx), mny = Math.min(ay, by, cy), mxy = Math.max(ay, by, cy);
    if (mxx < x0 || mnx > x1 || mxy < y0 || mny > y1) continue;
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-12) continue;
    const i0 = Math.max(0, Math.ceil((mnx - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((mxx - x0) / cell));
    const j0 = Math.max(0, Math.ceil((mny - y0) / cell)), j1 = Math.min(ny - 1, Math.floor((mxy - y0) / cell));
    for (let j = j0; j <= j1; j++) {
      const py = y0 + j * cell;
      for (let i = i0; i <= i1; i++) {
        const px = x0 + i * cell;
        const w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / d;
        const w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / d;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
        const z = w0 * az + w1 * bz + w2 * cz, k = j * nx + i, o = Z[k];
        if (o !== o || (front ? z > o : z < o)) Z[k] = z;
      }
    }
  }
  for (let pass = 0; pass < 10; pass++) {
    const N = Z.slice();
    let filled = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (Z[j * nx + i] === Z[j * nx + i]) continue;
      let s = 0, c = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const v = Z[jj * nx + ii];
        if (v === v) { s += v; c++; }
      }
      if (c >= 2) { N[j * nx + i] = s / c; filled++; }
    }
    Z = N;
    if (!filled) break;
  }
  return (x, y) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell)), fy = Math.max(0, Math.min(ny - 1.001, (y - y0) / cell));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    let s = 0, w = 0;
    for (const [di, dj, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
      const z = Z[(j + dj) * nx + i + di];
      if (z === z && k > 0) { s += z * k; w += k; }
    }
    return w > 0 ? s / w : NaN;
  };
}

// The helmet's lower edge around the back of the head: for an angle th (0 = straight back,
// + toward the player's left) the height of the rim and the shell's radius there.
function shellRim(A, cx, cz) {
  const N = 72, P = A.POSITION, n = P.length / 3;
  const bin = (x, z) => { const th = Math.atan2(x - cx, -(z - cz)); return ((Math.round(th / (Math.PI * 2) * N) % N) + N) % N; };
  const minY = new Float32Array(N).fill(9), rad = new Float32Array(N);
  for (let i = 0; i < n; i++) {
    if (A._SLOT[i] !== S.helmet || A._VAR[i] !== 1) continue;
    const b = bin(P[i * 3], P[i * 3 + 2]);
    minY[b] = Math.min(minY[b], P[i * 3 + 1]);
  }
  for (let i = 0; i < n; i++) {
    if (A._SLOT[i] !== S.helmet || A._VAR[i] !== 1) continue;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], b = bin(x, z);
    if (y < minY[b] + 0.015) rad[b] = Math.max(rad[b], Math.hypot(x - cx, z - cz));
  }
  // bins with no shell (the face opening) borrow from their neighbours, then a light smoothing
  for (let k = 0; k < N; k++) if (minY[k] > 8) { let a = k, b = k; while (minY[a] > 8) a = (a + N - 1) % N; while (minY[b] > 8) b = (b + 1) % N; minY[k] = (minY[a] + minY[b]) / 2; rad[k] = (rad[a] + rad[b]) / 2; }
  const sm = (arr) => arr.map((v, k) => (arr[(k + N - 1) % N] + 2 * v + arr[(k + 1) % N]) / 4);
  const Y = sm(sm(minY)), R = sm(sm(rad));
  return (th) => {
    const f = (((th / (Math.PI * 2)) * N) % N + N) % N, k = Math.floor(f), u = f - k, k2 = (k + 1) % N;
    return { y: Y[k] * (1 - u) + Y[k2] * u, r: R[k] * (1 - u) + R[k2] * u };
  };
}

// One strand through points pts: an elliptic tube (ra across the radial direction, rb sideways)
// with a pointed tip. aNumUv = (t along the strand, id + angle around it, hair code).
function strand(M, pts, ra, rb, sides, vr, id, outward, wf) {
  const n = pts.length, cols = sides + 1, rings = [];
  let T = [0, -1, 0];
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    T = norm(sub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]));
    let R = sub(outward, mul(T, dot(outward, T)));
    R = Math.hypot(...R) < 1e-4 ? norm(cross(T, [1, 0, 0])) : norm(R);
    const Sd = cross(T, R), a = ra(t), b = rb(t), row = [];
    for (let j = 0; j < cols; j++) {
      const ang = (j / sides) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      const p = add(pts[k], add(mul(R, ca * a), mul(Sd, sa * b)));
      const nn = norm(add(mul(R, ca / a), mul(Sd, sa / b)));
      const [b0, b1, w1] = wf(p);
      row.push(M.vert(p[0], p[1], p[2], nn[0], nn[1], nn[2], S.hair, b0, b1, w1, 'gear', vr, [t, id + j / sides, NUMZ.hair]));
    }
    rings.push(row);
  }
  for (let k = 1; k < n; k++) for (let j = 0; j < sides; j++) {
    const a = rings[k - 1][j], b = rings[k - 1][j + 1], c = rings[k][j], d = rings[k][j + 1];
    M.tri(a, c, d); M.tri(a, d, b);
  }
  const end = pts[n - 1], tip = add(end, mul(T, Math.min(ra(1), rb(1)) * 1.4)), [b0, b1, w1] = wf(tip);
  const ti = M.vert(tip[0], tip[1], tip[2], T[0], T[1], T[2], S.hair, b0, b1, w1, 'gear', vr, [1, id, NUMZ.hair]);
  for (let j = 0; j < sides; j++) M.tri(rings[n - 1][j], ti, rings[n - 1][j + 1]);
}

// Hair styles: how many strands, how long, how thick, how they hang.
const HAIR_SPEC = {
  // sheet: length of the hair mass under the strands (it fills the gaps, so no skin shows through)
  locs: { vr: VAR.locs, n: [20, 10], arc: 1.12, len: [0.17, 0.3], ra: 0.0068, rb: 0.0068, sides: [5, 3], rings: [10, 6], out: 0.25, grav: 1, flick: 0, layers: 2, sheet: 0.2 },
  braids: { vr: VAR.braids, n: [24, 12], arc: 1.2, len: [0.19, 0.26], ra: 0.0043, rb: 0.0043, sides: [4, 3], rings: [10, 6], out: 0.12, grav: 1, flick: 0, layers: 2, sheet: 0.17 },
  twists: { vr: VAR.twists, n: [18, 9], arc: 1.25, len: [0.035, 0.06], ra: 0.0058, rb: 0.0058, sides: [5, 3], rings: [4, 3], out: 1.5, grav: 0.35, flick: 0, layers: 2, sheet: 0.035 },
  // far away (and in sun shadows) one light set of long strands stands in for locs, long locs and braids
  farLong: { vr: VAR.farHair, n: [9, 9], arc: 1.14, len: [0.17, 0.28], ra: 0.0075, rb: 0.0075, sides: [3, 3], rings: [4, 4], out: 0.2, grav: 1, flick: 0, layers: 1, sheet: 0.18 },
  flow: { vr: VAR.flow, n: [16, 8], arc: 1.25, len: [0.085, 0.13], ra: 0.0042, rb: 0.012, sides: [6, 4], rings: [7, 5], out: 0.18, grav: 0.9, flick: 0.5, layers: 1, sheet: 0.085 },
};

function hair(M, style, ctx) {
  const H = HAIR_SPEC[style], f = ctx.far ? 1 : 0;
  let seed = 7 + style.length * 131;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const n = H.n[f];
  for (let i = 0; i < n; i++) {
    const layer = H.layers > 1 ? i % 2 : 0;
    const th = (-H.arc + (2 * H.arc * (i + 0.5)) / n) + (rnd() - 0.5) * (H.arc / n) * 0.8;
    const rim = ctx.rim(th);
    const radial = [Math.sin(th), 0, -Math.cos(th)];
    const inset = 0.0035 + layer * 0.005;
    let p = [ctx.cx + radial[0] * (rim.r - inset), rim.y + 0.006, ctx.cz + radial[2] * (rim.r - inset)];
    const L = H.len[0] + (H.len[1] - H.len[0]) * rnd() * (1 - 0.25 * Math.abs(th) / H.arc), rings = H.rings[f];
    const ds = L / (rings - 1), rad = Math.max(H.ra, H.rb);
    let dir = norm([radial[0] * H.out, -1, radial[2] * H.out]);
    const pts = [p];
    for (let k = 1; k < rings; k++) {
      const t = k / (rings - 1), fl = H.flick * t * t * (1 - 0.75 * Math.abs(th) / H.arc); // the sides fall straighter
      dir = norm(add(dir, [radial[0] * fl * 0.7, -H.grav * 0.35, radial[2] * fl * 0.7]));
      const q = add(p, mul(dir, ds));
      // rest on the neck and back, never inside them
      const zb = ctx.back(q[0], q[1]);
      if (zb === zb && q[1] < rim.y - 0.004) { const lim = zb - rad - 0.0025; if (q[2] > lim) q[2] = lim; }
      dir = norm(sub(q, p)); p = q; pts.push(q);
    }
    const r0 = H.ra * (0.9 + 0.2 * rnd()), r1 = H.rb * (0.9 + 0.2 * rnd());
    const taper = style === 'flow' ? (t) => 1 - 0.55 * t : style === 'locs' ? (t) => 1 - 0.18 * t : (t) => 1 - 0.3 * t;
    strand(M, pts, (t) => r0 * taper(t), (t) => r1 * taper(t), H.sides[f], H.vr, i, radial, ctx.hairW);
  }
  if (H.sheet) hairSheet(M, H, ctx);
}

// The hair mass under the strands: a sheet hanging from just inside the helmet's back rim, resting
// on the neck and back. aNumUv.y = 200 + across marks it for the shader (shaded as under-hair).
function hairSheet(M, H, ctx) {
  const f = ctx.far ? 1 : 0, cols = f ? 7 : 13, rows = f ? 3 : 5, arc = H.arc * 0.96;
  const G = [], P = [];
  for (let j = 0; j <= cols; j++) {
    const th = -arc + (2 * arc * j) / cols, rim = ctx.rim(th), radial = [Math.sin(th), 0, -Math.cos(th)];
    const r = rim.r - 0.0075, L = H.sheet * (1 - 0.3 * Math.abs(th) / arc), col = [], pos = [];
    for (let k = 0; k < rows; k++) {
      const t = k / (rows - 1), p = [ctx.cx + radial[0] * r, rim.y + 0.006 - L * t, ctx.cz + radial[2] * r];
      const zb = ctx.back(p[0], p[1]);
      if (zb === zb && p[1] < rim.y - 0.004) p[2] = Math.min(p[2], zb - 0.003);
      const [b0, b1, w1] = ctx.hairW(p);
      col.push(M.vert(p[0], p[1], p[2], radial[0], 0, radial[2], S.hair, b0, b1, w1, 'gear', H.vr, [t, 200 + j / cols, NUMZ.hair]));
      pos.push(p);
    }
    G.push(col); P.push(pos);
  }
  for (let j = 0; j < cols; j++) for (let k = 0; k < rows - 1; k++) {
    const a = G[j][k], b = G[j + 1][k], c = G[j][k + 1], d = G[j + 1][k + 1];
    const pa = P[j][k], n = cross(sub(P[j + 1][k], pa), sub(P[j][k + 1], pa));
    const th = -arc + (2 * arc * (j + 0.5)) / cols, out = n[0] * Math.sin(th) - n[2] * Math.cos(th) > 0;
    if (out) { M.tri(a, b, c); M.tri(b, d, c); } else { M.tri(a, c, b); M.tri(b, c, d); }
  }
}

// A lip guard over the mouth, following the face (face: front-most z of the head).
function mouthpiece(M, ctx, d) {
  const U = [6, 8, 10][d], V = 4, fx = ctx.faceX, my = ctx.mouthY;
  const grid = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const u = (i / U) * 2 - 1, v = (j / V) * 2 - 1;
    const x = fx + u * 0.029, y = my + v * 0.0145 * (1 - 0.3 * u * u);
    // cover the lips: the highest face point nearby, then a little proud of it
    let z = -9;
    for (const [dx, dy] of [[0, 0], [0.006, 0], [-0.006, 0], [0, 0.006], [0, -0.006]]) { const q = ctx.face(x + dx, y + dy); if (q === q) z = Math.max(z, q); }
    if (z < -1) z = ctx.mouthZ;
    grid.push([x, y, z + 0.0045 + 0.003 * (1 - u * u) * (1 - v * v), (u + 1) / 2, (v + 1) / 2]);
  }
  // smooth the depth so the guard reads as one moulded piece
  for (let pass = 0; pass < 2; pass++) {
    const zs = grid.map((g) => g[2]);
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
      let s = 0, c = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii <= U && jj <= V) { s += zs[jj * (U + 1) + ii]; c++; } }
      grid[j * (U + 1) + i][2] = Math.max(zs[j * (U + 1) + i], s / c);
    }
  }
  const at = (i, j) => grid[Math.max(0, Math.min(V, j)) * (U + 1) + Math.max(0, Math.min(U, i))];
  const ids = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const g = at(i, j), du = sub(at(i + 1, j), at(i - 1, j)), dv = sub(at(i, j + 1), at(i, j - 1));
    let nn = norm(cross(du, dv)); if (nn[2] < 0) nn = mul(nn, -1);
    ids.push(M.vert(g[0], g[1], g[2], nn[0], nn[1], nn[2], S.mouth, B.head, B.head, 0, 'gear', VAR.mouth, [g[3], g[4], NUMZ.mouth]));
  }
  for (let j = 1; j <= V; j++) for (let i = 1; i <= U; i++) {
    const a = ids[(j - 1) * (U + 1) + i - 1], b = ids[(j - 1) * (U + 1) + i], c = ids[j * (U + 1) + i - 1], e = ids[j * (U + 1) + i];
    M.tri(a, b, e); M.tri(a, e, c);
  }
}

// A padded muff strapped round the front of the waist, hand openings at each end.
function handWarmer(M, ctx, d) {
  // a puffy muff: fat in the middle, rounded down to gathered openings at the ends, pinched in
  // by two stitched channels (the quilting the shader draws lines up with them)
  const RINGS = [13, 19, 25][d], SIDES = [10, 12, 16][d], W = 0.126, yc = ctx.warmY, ry = 0.056, rz = 0.03;
  const wf = () => [B.pelvis, B.spine, 0.25];
  const prof = (u) => {
    const q = Math.abs(2 * u - 1);
    const end = 0.58 + 0.42 * Math.sqrt(Math.max(0, 1 - q ** 2.6));
    let pinch = 0; for (const k of [1 / 3, 2 / 3]) pinch += Math.exp(-(((u - k) / 0.028) ** 2));
    return end * (1 - 0.12 * pinch);
  };
  const P = [];
  for (let i = 0; i < RINGS; i++) {
    const u = i / (RINGS - 1), x = -W + 2 * W * u, e = prof(u), q = Math.abs(2 * u - 1);
    const zb = ctx.front(x, yc), cz = (zb === zb ? zb : ctx.warmZ) + rz * e * 0.9, row = [];
    for (let j = 0; j <= SIDES; j++) {
      const ang = (j / SIDES) * Math.PI * 2, sa = Math.sin(ang), ca = Math.cos(ang);
      // the elastic at each opening gathers the fabric into small ripples
      const g = 1 + 0.05 * Math.sin(ang * 9) * ss(0.82, 1, q);
      const y = yc + sa * ry * e * g;
      let z = cz + ca * rz * e * g;
      const body = ctx.front(x, y);
      const flat = body === body && z < body + 0.002;
      if (flat) z = body + 0.002;
      row.push([x, y, z, flat]);
    }
    P.push({ row, x, cz, e });
  }
  // normals from the surface itself, so the puffs and channels shade
  const at = (i, j) => P[Math.max(0, Math.min(RINGS - 1, i))].row[(j + SIDES) % SIDES];
  const rows = P.map((r, i) => r.row.map((p, j) => {
    if (p[3]) return M.vert(p[0], p[1], p[2], 0, 0, -1, S.warmer, ...wf(), 'gear', VAR.warmer, [i / (RINGS - 1), (j / SIDES + 0.5) % 1.0001, NUMZ.warmer]);
    const a = at(i + 1, j), b = at(i - 1, j), c = at(i, j + 1), e = at(i, j - 1);
    const tu = sub(a, b), tv = sub(c, e);
    let n = norm(cross(tu, tv));
    // outward: away from the muff's axis
    const out = [0, p[1] - yc, p[2] - r.cz];
    if (n[1] * out[1] + n[2] * out[2] < 0) n = mul(n, -1);
    return M.vert(p[0], p[1], p[2], n[0], n[1], n[2], S.warmer, ...wf(), 'gear', VAR.warmer, [i / (RINGS - 1), (j / SIDES + 0.5) % 1.0001, NUMZ.warmer]);
  }));
  for (let i = 1; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
    const a = rows[i - 1][j], b = rows[i - 1][j + 1], c = rows[i][j], e = rows[i][j + 1];
    M.tri(a, c, e); M.tri(a, e, b);
  }
  // the openings: a dark, recessed fleece lining
  for (const [k, sx] of [[0, -1], [RINGS - 1, 1]]) {
    const r = P[k], ci = M.vert(r.x - sx * 0.022, yc, r.cz, sx, 0, 0, S.warmer, ...wf(), 'gear', VAR.warmer, [k ? 1 : 0, 2.5, NUMZ.warmer]);
    for (let j = 0; j < SIDES; j++) M.tri(ci, rows[k][j], rows[k][j + 1]);
  }
}

// A back plate under the shoulder pads, over the lower back: a domed, rounded plate with a rim.
function backPlate(M, ctx, d) {
  // a shallow dome at the small of the back, hanging over the belt line, following the hips
  const J = [12, 16, 20][d], K = 3, hw = 0.094, hh = 0.07, yc = ctx.plateY;
  const wf = (y) => [B.pelvis, B.spine, ss(yc - hh, yc + hh, y)];
  const point = (s, ang) => {
    const c = Math.cos(ang), sn = Math.sin(ang);
    const x = hw * s * Math.sign(c) * Math.abs(c) ** 0.5, y = yc + hh * s * Math.sign(sn) * Math.abs(sn) ** 0.5;
    const z = ctx.back(x, y);
    return [x, y, (z === z ? z : ctx.plateZ) - (0.007 + 0.007 * (1 - s * s))];
  };
  // positions first (centre, then rings), normals from the surface itself so the dome shades right
  const P = [[point(0, 0)]];
  for (let k = 1; k <= K; k++) { const row = []; for (let j = 0; j <= J; j++) row.push(point(k / K, (j / J) * Math.PI * 2)); P.push(row); }
  const back = (n) => (n[2] > 0 ? mul(n, -1) : n);
  const normalAt = (k, j) => {
    if (k === 0) {
      let a = [0, 0, 0];
      for (let q = 0; q < J; q++) a = add(a, cross(sub(P[1][q], P[0][0]), sub(P[1][q + 1], P[0][0])));
      return back(norm(a));
    }
    const row = P[k], u = sub(row[(j + 1) % J], row[(j + J - 1) % J]);
    const v = sub(k < K ? P[k + 1][j] : row[j], k > 1 ? P[k - 1][j] : P[0][0]);
    return back(norm(cross(u, v)));
  };
  const V = P.map((row, k) => row.map((p, j) => {
    const nn = normalAt(k, j);
    return M.vert(p[0], p[1], p[2], nn[0], nn[1], nn[2], S.plate, ...wf(p[1]), 'gear', VAR.plate, [k / K, k ? j / J : 0, NUMZ.plate]);
  }));
  // wind every triangle to face out (away from the body: -z)
  const tri = (a, b, c, pa, pb, pc) => { if (cross(sub(pb, pa), sub(pc, pa))[2] < 0) M.tri(a, b, c); else M.tri(a, c, b); };
  for (let j = 0; j < J; j++) tri(V[0][0], V[1][j], V[1][j + 1], P[0][0], P[1][j], P[1][j + 1]);
  for (let k = 2; k <= K; k++) for (let j = 0; j < J; j++) {
    tri(V[k - 1][j], V[k][j], V[k][j + 1], P[k - 1][j], P[k][j], P[k][j + 1]);
    tri(V[k - 1][j], V[k][j + 1], V[k - 1][j + 1], P[k - 1][j], P[k][j + 1], P[k - 1][j + 1]);
  }
  // rim: the outer edge turned in toward the body
  const top = [], bot = [];
  for (let j = 0; j <= J; j++) {
    const ang = (j / J) * Math.PI * 2, p = P[K][j], c = Math.cos(ang), sn = Math.sin(ang);
    const out = norm([Math.sign(c) * Math.abs(c) ** 0.5 / hw, Math.sign(sn) * Math.abs(sn) ** 0.5 / hh, 0]);
    top.push(M.vert(p[0], p[1], p[2], out[0], out[1], out[2], S.plate, ...wf(p[1]), 'gear', VAR.plate, [1.1, j / J, NUMZ.plate]));
    bot.push(M.vert(p[0], p[1], p[2] + 0.01, out[0], out[1], out[2], S.plate, ...wf(p[1]), 'gear', VAR.plate, [1.2, j / J, NUMZ.plate]));
  }
  for (let j = 0; j < J; j++) {
    const pa = P[K][j], pb = add(P[K][j], [0, 0, 0.01]), pc = add(P[K][j + 1], [0, 0, 0.01]);
    const o = cross(sub(pb, pa), sub(pc, pa)), mid = add(pa, mul(sub(P[K][j + 1], pa), 0.5));
    const outward = o[0] * mid[0] + o[1] * (mid[1] - yc) > 0;
    if (outward) { M.tri(top[j], bot[j], bot[j + 1]); M.tri(top[j], bot[j + 1], top[j + 1]); } else { M.tri(top[j], bot[j + 1], bot[j]); M.tri(top[j], top[j + 1], bot[j + 1]); }
  }
}

// All catalog pieces for one level of detail. data: the model file; d: detail 0..2; far: the
// distant-player mesh (fewer strands); towel(M, x, y, z, vr, thigh): the hip towel builder.
export function addCatalogGear(M, data, d, far, towel) {
  const A = data.attrs, I = data.index, rig = data.info.rig, h = rig.helmet;
  if (!h) return;
  const cx = (h.min[0] + h.max[0]) / 2, cz = (h.min[2] + h.max[2]) / 2;
  const body = (i) => { const s = A._SLOT[i], v = A._VAR[i]; return (v === 0 && s !== S.helmet && s !== S.mask && s !== S.visor) || ((s === S.face || s === S.neck) && v === 1); };
  const back = depthMap(A, I, body, [-0.32, 0.32, 0.9, 1.95], 0.006, false);
  const torso = new Set([S.jersey, S.trim, S.pants, S.white, S.dark]);
  const front = depthMap(A, I, (i) => A._VAR[i] === 0 && torso.has(A._SLOT[i]) && A.POSITION[i * 3 + 2] > 0, [-0.22, 0.22, 0.78, 1.2], 0.006, true);
  const face = depthMap(A, I, (i) => A._SLOT[i] === S.face, [cx - 0.08, cx + 0.08, 1.6, 1.8], 0.004, true);
  const J = (b, k) => JOINT[b * 3 + k];
  const hy = J(B.head, 1), ny = J(B.neck, 1);
  const hairW = (p) => (p[1] > ny + 0.06 ? [B.head, B.neck, ss(hy + 0.04, ny + 0.06, p[1])] : [B.neck, B.chest, ss(ny + 0.06, ny - 0.05, p[1])]);
  const eye = rig.body ? rig.body.eye : J(B.head, 1) + 0.07;
  const ctx = {
    far, cx, cz, back, front, face, hairW, rim: shellRim(A, cx, cz),
    faceX: cx - 0.003, mouthY: eye - 0.056, mouthZ: h.max[2] - 0.045,
    warmY: J(B.pelvis, 1) - 0.035, warmZ: 0.13, plateY: J(B.pelvis, 1) + 0.03, plateZ: -0.14,
  };
  // far level of detail (every player past the closest few, and the sun shadows): only what reads
  // from a distance, long hair under the helmet and the towels; short hair, mouthpieces, hand
  // warmers and back plates are close-up gear
  if (far) hair(M, 'farLong', ctx);
  else {
    for (const st of ['locs', 'braids', 'twists', 'flow']) hair(M, st, ctx);
    mouthpiece(M, ctx, d);
    handWarmer(M, ctx, d);
    backPlate(M, ctx, d);
  }
  // hip towels tucked into the front of the waistband, either side of centre, hanging over the thighs
  const px = J(B.pelvis, 0), belt = J(B.pelvis, 1) - 0.03, yc = belt - 0.07;
  for (const [sd, vr, thigh] of [[1, 3, B.thighL], [-1, VAR.towelR, B.thighR]]) {
    const x = px + sd * 0.075, z = front(x, belt);
    if (!(z === z)) continue;
    towel(M, x, yc, z + 0.006, vr, thigh, front);
  }
}
