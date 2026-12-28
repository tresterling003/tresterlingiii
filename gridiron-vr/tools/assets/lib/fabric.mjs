// Fabric finish for the jersey's atlas cell (run by import-player.mjs after lib/atlas.mjs).
//
// The source jersey's maps were made for offline renders: a rib knit two or three pixels apart
// and a deep diamond mesh. At game distances (and in the Quest's smaller maps) those turn into
// stripes and sparkle, and the front panel is left flat. This pass:
//   1. keeps the maps' broad relief (panel seams, piping, painted folds) and turns the fine weave
//      down: ribs off, mesh kept faint, so nothing aliases;
//   2. sculpts cloth folds the way a jersey hangs on pads: sag under the pads, pulls from the
//      armpits, a curtain down the back, bunching where it tucks into the pants. The folds are
//      laid out on the body in 3D (so they run straight across UV seams), turned into normals in
//      each pixel's own texture frame, and blended over the map;
//   3. darkens the folds' valleys a little in the albedo, so they read in flat light too.
// Everything is seeded: the same model gives the same maps.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Separable Gaussian blur of a W x H field, weighted by w (pixels outside the jersey don't count).
function blurW(src, w, W, H, sigma) {
  const r = Math.ceil(sigma * 2.5), k = new Float32Array(2 * r + 1);
  for (let i = -r; i <= r; i++) k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
  const a = new Float32Array(W * H), aw = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, sw = 0;
    for (let i = -r; i <= r; i++) { const xx = x + i; if (xx < 0 || xx >= W) continue; const o = y * W + xx, q = k[i + r] * w[o]; s += src[o] * q; sw += q; }
    a[y * W + x] = s; aw[y * W + x] = sw;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, sw = 0;
    for (let i = -r; i <= r; i++) { const yy = y + i; if (yy < 0 || yy >= H) continue; const o = yy * W + x; s += a[o] * k[i + r]; sw += aw[o] * k[i + r]; }
    out[y * W + x] = sw > 1e-6 ? s / sw : src[y * W + x];
  }
  return out;
}

// Smooth 3D value noise (deterministic), roughly -1..1.
function noise3(x, y, z) {
  const h = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295 * 2 - 1; };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}

// The folds, on a chart of the torso: s = arc length (m) around the body from the front centre
// line (front) or the back centre line (back), y = height (m). Each fold is a polyline with an
// amplitude (m, negative = a crease) and a half-width (m); it fades in and out along its length.
// L: landmarks (yS shoulder joint height, yH hem height).
function foldSet(L) {
  const { yS, yH } = L, F = [];
  const fold = (side, pts, a, w, taper = 0.25) => F.push({ side, pts, a: a * GAIN, w, taper });
  const both = (side, pts, a, w, taper, j = 0.004) => {
    // mirrored pair, the left a little different from the right so they don't look stamped
    fold(side, pts.map(([s, y], i) => [s, y + (i % 2 ? j : -j)]), a, w, taper);
    fold(side, pts.map(([s, y], i) => [-s * 1.03, y - (i % 2 ? j : -j) * 0.6]), a * 0.92, w * 1.05, taper);
  };
  // --- front
  // sag between the pads, across the top of the chest
  fold('front', [[-0.12, yS - 0.12], [-0.06, yS - 0.142], [0, yS - 0.15], [0.06, yS - 0.142], [0.12, yS - 0.12]], 0.0011, 0.014, 0.3);
  fold('front', [[-0.1, yS - 0.175], [0, yS - 0.198], [0.1, yS - 0.175]], 0.0007, 0.012, 0.35);
  // pulls from the armpits down toward the belly
  both('front', [[0.155, yS - 0.13], [0.115, yS - 0.22], [0.07, yS - 0.31], [0.045, yS - 0.36]], 0.0017, 0.015);
  both('front', [[0.175, yS - 0.2], [0.135, yS - 0.29], [0.1, yS - 0.37]], 0.0013, 0.014);
  both('front', [[0.2, yS - 0.15], [0.205, yS - 0.26], [0.2, yS - 0.34]], 0.0012, 0.016);
  // bunching above the belt, and pinches where it tucks in
  for (let k = 0; k < 3; k++) {
    const y0 = yH + 0.045 + 0.034 * k, pts = [];
    for (let s = -0.24; s <= 0.2401; s += 0.04) pts.push([s, y0 + 0.007 * Math.sin(s * 23 + k * 1.7) + 0.004 * Math.sin(s * 51 + k)]);
    fold('front', pts, 0.0021 * (1 - 0.28 * k), 0.012, 0.15);
  }
  for (const s of [-0.165, -0.075, 0.02, 0.105, 0.175]) fold('front', [[s, yH - 0.01], [s + 0.006, yH + 0.06]], -0.0011, 0.006, 0.4);
  // --- back
  fold('back', [[-0.13, yS - 0.105], [0, yS - 0.14], [0.13, yS - 0.105]], 0.0011, 0.014, 0.3);
  // the jersey hangs from the back of the pads like a curtain
  both('back', [[0.07, yS - 0.14], [0.064, yS - 0.27], [0.058, yS - 0.4]], 0.0015, 0.017, 0.3);
  both('back', [[0.155, yS - 0.16], [0.145, yS - 0.27], [0.13, yS - 0.38]], 0.0014, 0.016, 0.3);
  both('back', [[0.215, yS - 0.17], [0.215, yS - 0.3]], 0.0011, 0.016, 0.3);
  for (let k = 0; k < 2; k++) {
    const y0 = yH + 0.05 + 0.036 * k, pts = [];
    for (let s = -0.24; s <= 0.2401; s += 0.04) pts.push([s, y0 + 0.006 * Math.sin(s * 19 + k * 2.3)]);
    fold('back', pts, 0.0018 * (1 - 0.3 * k), 0.013, 0.15);
  }
  return F;
}

const GAIN = 1.55; // overall depth of the folds

// Height of the cloth (m) at a torso point (chart s, y) from the folds of one side.
function foldHeight(F, side, s, y) {
  let h = 0;
  for (const f of F) {
    if (f.side !== side) continue;
    const p = f.pts;
    let best = 1e9, bt = 0, acc = 0, total = 0;
    for (let i = 0; i + 1 < p.length; i++) total += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
    for (let i = 0; i + 1 < p.length; i++) {
      const ax = p[i][0], ay = p[i][1], bx = p[i + 1][0], by = p[i + 1][1];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
      const t = clamp(((s - ax) * dx + (y - ay) * dy) / (l2 || 1), 0, 1);
      const d = Math.hypot(s - ax - dx * t, y - ay - dy * t);
      if (d < best) { best = d; bt = (acc + t * l) / (total || 1); }
      acc += l;
    }
    if (best >= f.w) continue;
    const x = best / f.w, prof = (1 - x * x) * (1 - x * x);
    const env = sstep(0, f.taper, bt) * sstep(1, 1 - f.taper, bt);
    h += f.a * prof * env;
  }
  return h;
}

// atlas: from buildAtlas (2048 floats: albedo linear rgb, normal 0..1 rgb). cell: the jersey cell
// (rect). tris: { P: bind positions (9 per triangle), UV: atlas uv 0..1 (6), R: 1 = sleeve }.
// L: landmarks { yS shoulder joint height, armX, armZ, waist: top of the pants }.
export function finishShirt(atlas, cell, tris, L, log = () => {}, flatten = []) {
  const S = atlas.size, [ox, oy, W, H] = cell.rect;
  // plain fabric over leftovers of the source's print (a nameplate's stitched box): each row is
  // filled from the fabric on either side, so the weave carries straight through
  for (const [x0, y0, x1, y1] of flatten) {
    for (let y = y0; y <= y1; y++) {
      const l = (y * S + x0 - 1) * 3, r = (y * S + x1 + 1) * 3;
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0 + 1) / (x1 - x0 + 2), o = (y * S + x) * 3;
        for (const M of [atlas.normal, atlas.albedo]) for (let c = 0; c < 3; c++) M[o + c] = M[l + c] * (1 - t) + M[r + c] * t;
      }
    }
  }
  const nT = tris.R.length;
  // ---- rasterize the jersey into the cell: 3D point, sleeve flag, texels per metre
  const cover = new Uint8Array(W * H), P = new Float32Array(W * H * 3), tpm = new Float32Array(W * H), reg = new Uint8Array(W * H);
  let yMin = Infinity;
  for (let t = 0; t < nT; t++) if (!tris.R[t]) for (let k = 0; k < 3; k++) yMin = Math.min(yMin, tris.P[t * 9 + k * 3 + 1]);
  for (let t = 0; t < nT; t++) {
    const p = tris.P.subarray(t * 9, t * 9 + 9), uv = tris.UV.subarray(t * 6, t * 6 + 6);
    const cx = [uv[0] * S - ox, uv[2] * S - ox, uv[4] * S - ox], cy = [uv[1] * S - oy, uv[3] * S - oy, uv[5] * S - oy];
    const den = (cy[1] - cy[2]) * (cx[0] - cx[2]) + (cx[2] - cx[1]) * (cy[0] - cy[2]);
    if (Math.abs(den) < 1e-9) continue;
    // surface gradients of the texel coordinates (texels per metre)
    const e1 = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], e2 = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const nn = n[0] * n[0] + n[1] * n[1] + n[2] * n[2];
    if (nn < 1e-14) continue;
    const e2n = [e2[1] * n[2] - e2[2] * n[1], e2[2] * n[0] - e2[0] * n[2], e2[0] * n[1] - e2[1] * n[0]];
    const ne1 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
    const grad = (d1, d2) => Math.hypot(...[0, 1, 2].map((i) => (d1 * e2n[i] + d2 * ne1[i]) / nn));
    const tp = Math.max(grad(cx[1] - cx[0], cx[2] - cx[0]), grad(cy[1] - cy[0], cy[2] - cy[0]));
    const x0 = Math.max(0, Math.floor(Math.min(...cx) - 1)), x1 = Math.min(W - 1, Math.ceil(Math.max(...cx) + 1));
    const y0 = Math.max(0, Math.floor(Math.min(...cy) - 1)), y1 = Math.min(H - 1, Math.ceil(Math.max(...cy) + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const b0 = ((cy[1] - cy[2]) * (px - cx[2]) + (cx[2] - cx[1]) * (py - cy[2])) / den;
      const b1 = ((cy[2] - cy[0]) * (px - cx[2]) + (cx[0] - cx[2]) * (py - cy[2])) / den;
      const b2 = 1 - b0 - b1;
      if (b0 < -0.02 || b1 < -0.02 || b2 < -0.02) continue;
      const o = y * W + x;
      if (cover[o] && Math.min(b0, b1, b2) < 0) continue; // a texel inside another triangle keeps it
      cover[o] = 1; reg[o] = tris.R[t]; tpm[o] = tp;
      for (let i = 0; i < 3; i++) P[o * 3 + i] = p[i] * b0 + p[3 + i] * b1 + p[6 + i] * b2;
    }
  }
  let nCov = 0; for (let i = 0; i < W * H; i++) nCov += cover[i];
  // where the jersey goes into the pants (the waist folds sit just above it)
  const yH = isFinite(L.waist) ? L.waist - 0.02 : yMin;
  log(`fabric: ${nCov} jersey texels, tucked in at ${yH.toFixed(3)} m`);

  // torso axis: the middle of the jersey's depth at chest height
  let zLo = Infinity, zHi = -Infinity;
  for (let i = 0; i < W * H; i++) if (cover[i] && !reg[i] && Math.abs(P[i * 3 + 1] - (L.yS - 0.2)) < 0.03 && Math.abs(P[i * 3]) < 0.05) { zLo = Math.min(zLo, P[i * 3 + 2]); zHi = Math.max(zHi, P[i * 3 + 2]); }
  const zc = isFinite(zLo) ? (zLo + zHi) / 2 : 0;

  // ---- the cloth's height field
  const F = foldSet({ yS: L.yS, yH });
  const h = new Float32Array(W * H);
  for (let o = 0; o < W * H; o++) {
    if (!cover[o]) continue;
    const x = P[o * 3], y = P[o * 3 + 1], z = P[o * 3 + 2];
    // a little unevenness everywhere (two octaves, ~6 cm and ~2.5 cm)
    let v = 0.00035 * noise3(x * 16 + 3.1, y * 16, z * 16) + 0.00018 * noise3(x * 40, y * 40 + 7.7, z * 40);
    if (!reg[o]) {
      const dz = z - zc, r = Math.hypot(x, dz), th = Math.atan2(x, dz);
      // over the shoulders the chart folds over itself: no folds up there
      const wf = sstep(L.yS - 0.04, L.yS - 0.09, y);
      if (wf > 0) {
        const front = foldHeight(F, 'front', th * r, y), back = foldHeight(F, 'back', (Math.PI - Math.abs(th)) * r * Math.sign(th || 1), y);
        // front and back blend across the sides
        const k = sstep(-0.25, 0.25, Math.cos(th));
        v += wf * (front * k + back * (1 - k));
      }
    } else {
      // sleeves: snug over the pads; a couple of soft wrinkles under the arm only
      const sd = Math.sign(x) || 1, ax = (x - sd * L.armX) * sd, az = z - L.armZ, ph = Math.atan2(az, ax);
      const under = sstep(1.6, 2.6, Math.abs(ph));
      v += under * 0.0012 * Math.sin((L.yS - y) * 95 + ph * 2) * sstep(L.yS - 0.02, L.yS - 0.1, y);
    }
    h[o] = v;
  }

  // ---- normals: the map's broad relief + a faint weave + the folds
  const N = atlas.normal, A = atlas.albedo, M = atlas.mask;
  const nx = new Float32Array(W * H), ny = new Float32Array(W * H), wgt = new Float32Array(W * H);
  // shading of the albedo against the colour each pixel is recoloured from (its class mix, by the
  // mask): smoothing this leaves every colour edge exactly where it was
  const cls = atlas.classes[cell.key || cell.material] || {};
  const lumL = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const Lb = lumL(cls.base || [1, 1, 1]), L1 = lumL(cls.trim1 || [0.2, 0.02, 0.03]), L2 = lumL(cls.trim2 || [0.7, 0.35, 0.02]);
  const shd = new Float32Array(W * H), trimK = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, a = ((oy + y) * S + ox + x) * 3;
    nx[o] = N[a] * 2 - 1; ny[o] = N[a + 1] * 2 - 1; wgt[o] = cover[o] ? 1 : 0.02;
    const m0 = M[a], m1 = M[a + 1], cl = Math.max(1e-4, Lb * clamp(1 - m0 - m1 - M[a + 2], 0, 1) + L1 * m0 + L2 * m1 + Lb * M[a + 2]);
    shd[o] = lumL([A[a], A[a + 1], A[a + 2]]) / cl; trimK[o] = sstep(0.2, 0.6, m0 + m1);
  }
  const shLo = blurW(shd, wgt, W, H, 3.5);
  const lx = blurW(nx, wgt, W, H, 3.5), ly = blurW(ny, wgt, W, H, 3.5);
  // plain knit also has a softer rib a few texels apart that the small blur only dims: there
  // the relief comes from a wider blur (trims and the mesh keep the sharper one)
  const wx = blurW(nx, wgt, W, H, 6.5), wy = blurW(ny, wgt, W, H, 6.5);
  // what kind of weave: ribs tilt the normal one way only, the diamond mesh both ways
  const ex = new Float32Array(W * H), ey = new Float32Array(W * H);
  for (let o = 0; o < W * H; o++) { ex[o] = (nx[o] - lx[o]) ** 2; ey[o] = (ny[o] - ly[o]) ** 2; }
  const Ex = blurW(ex, wgt, W, H, 4), Ey = blurW(ey, wgt, W, H, 4);
  // valleys of the folds, for the albedo (cavity: the blurred height above this one)
  const hb = blurW(h, wgt, W, H, 9);
  let nMesh = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x;
    if (!cover[o]) continue;
    const a = ((oy + y) * S + ox + x) * 3;
    const iso = Math.min(Ex[o], Ey[o]) / Math.max(Ex[o], Ey[o], 1e-9), energy = Ex[o] + Ey[o];
    const mesh = sstep(0.3, 0.6, iso) * sstep(0.002, 0.01, energy);
    nMesh += mesh > 0.5;
    // trims (collar, cuffs, piping) come out clean: no weave in them at all
    // (even a few percent of the ribs shows as lines on a white number up close)
    const g = 0.26 * mesh * (1 - 0.8 * trimK[o]);
    const ga = (0.02 + 0.88 * mesh) * (1 - 0.85 * trimK[o]);
    const sh2 = shLo[o] + (shd[o] - shLo[o]) * ga, kA = shd[o] > 1e-4 ? clamp(sh2 / shd[o], 0.5, 2) : 1;
    const kw = (1 - mesh) * (1 - trimK[o]);
    const bx = lx[o] + (wx[o] - lx[o]) * kw + (nx[o] - lx[o]) * g, by = ly[o] + (wy[o] - ly[o]) * kw + (ny[o] - ly[o]) * g;
    const bz = Math.sqrt(Math.max(0.05, 1 - bx * bx - by * by));
    // fold slope in this texel's frame: x along +u (columns), y along +v (rows, glTF v down)
    const hx = (x > 0 && cover[o - 1] ? h[o] - h[o - 1] : 0) + (x < W - 1 && cover[o + 1] ? h[o + 1] - h[o] : 0);
    const hy = (y > 0 && cover[o - W] ? h[o] - h[o - W] : 0) + (y < H - 1 && cover[o + W] ? h[o + W] - h[o] : 0);
    const fx = -hx * 0.5 * tpm[o], fy = -hy * 0.5 * tpm[o];
    // whiteout blend
    let rx = bx + fx, ry = by + fy, rz = bz;
    const l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l;
    N[a] = rx * 0.5 + 0.5; N[a + 1] = ry * 0.5 + 0.5; N[a + 2] = rz * 0.5 + 0.5;
    const cav = hb[o] - h[o];
    const ao = 1 - clamp(cav * 130, -0.03, 0.18);
    for (let c = 0; c < 3; c++) A[a + c] *= ao * kA;
  }
  // grow the finished texels a few pixels into the gutters, so filtering at island edges blends
  // with the new maps and not the old weave
  const done = cover.slice();
  for (let pass = 0; pass < 6; pass++) {
    const add = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const o = y * W + x;
      if (done[o]) continue;
      let k = 0; const s = [0, 0, 0, 0, 0, 0];
      for (const q of [o - 1, o + 1, o - W, o + W]) {
        if (!done[q]) continue;
        const b = ((oy + Math.floor(q / W)) * S + ox + (q % W)) * 3;
        for (let c = 0; c < 3; c++) { s[c] += N[b + c]; s[3 + c] += A[b + c]; }
        k++;
      }
      if (k) add.push([o, s.map((v) => v / k)]);
    }
    for (const [o, s] of add) {
      const a = ((oy + Math.floor(o / W)) * S + ox + (o % W)) * 3;
      for (let c = 0; c < 3; c++) { N[a + c] = s[c]; A[a + c] = s[3 + c]; }
      done[o] = 1;
    }
  }
  log(`fabric: ${F.length} folds, mesh weave on ${(100 * nMesh / Math.max(1, nCov)).toFixed(0)}% of the jersey`);
  return { cover, h };
}
