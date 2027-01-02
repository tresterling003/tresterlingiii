// Texture atlas for the game's athlete: the source model's own textures, packed into one set of
// images so every player is still a single draw call per renderer.
//
//   albedo (sRGB JPEG): the model's real colours (base texture x material colour). Untextured
//     materials (helmet shell, facemask, pads, socks...) get a small flat cell in their colour.
//   normal (JPEG): the model's tangent-space normal maps (jersey mesh, muscle, wrinkles).
//   mr (JPEG): G = roughness, B = metalness (textures x material factors), as glTF.
//   mask (RGB PNG): which team colour each pixel takes when the game recolours a uniform:
//     R = trim colour 1, G = trim colour 2, B = white accent; none = the part's base colour.
// Logos, numbers and lettering baked into the textures are erased inside boxes from the config:
// their pixels (found by colour) are filled from the fabric beside them in every map, so no
// colour or relief of the old print is left. The game draws numbers and wordmarks itself.

import fs from 'fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
export const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055);
const FLAT = 32; // flat cell size (px)

// UV of a vertex in the atlas (0..1, image space: v down, as glTF). cell: a textured cell, or a
// flat cell ({ flat: index }).
export function atlasUv(cfg, cell, u, v) {
  const S = cfg.size, p = cfg.pad ?? 4;
  if (!cell || cell.flat !== undefined) {
    const f = cfg.flat, per = Math.floor(f[2] / FLAT), k = cell ? cell.flat : 0;
    return [(f[0] + (k % per) * FLAT + FLAT / 2) / S, (f[1] + Math.floor(k / per) * FLAT + FLAT / 2) / S];
  }
  const [x, y, w, h] = cell.rect;
  return [(x + p + clamp(u, 0, 1) * (w - 2 * p)) / S, (y + p + clamp(v, 0, 1) * (h - 2 * p)) / S];
}

// Soft class weights for one colour (sRGB). "chroma" cells tell classes apart by tint (white
// and grey are the same class, only shaded differently); "rgb" cells by plain colour distance.
function classify(cell, r, g, b, out) {
  const L = lum(r, g, b);
  let sum = 0;
  for (let k = 0; k < cell._cls.length; k++) {
    const c = cell._cls[k];
    let d;
    if (cell.mode === 'rgb') d = (r - c.r) ** 2 + (g - c.g) ** 2 + (b - c.b) ** 2;
    else d = ((r - L) - c.cr) ** 2 + ((g - L) - c.cg) ** 2 + ((b - L) - c.cb) ** 2 + 0.08 * (L - c.L) ** 2;
    const w = Math.exp(-d / (cell.sigma ?? 0.006));
    out[k] = w; sum += w;
  }
  if (sum < 1e-9) { out.fill(0); out[0] = 1; return L; }
  for (let k = 0; k < cell._cls.length; k++) out[k] /= sum;
  return L;
}
const median = (a) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[a.length >> 1]; };

// sources: material name -> { base, normal, mr (decoded images or null), factor [r,g,b,a] (linear),
//   rough, metal }. flats: [{ color: [r,g,b] linear, rough, metal }] in flat-cell order, or a
//   function returning that list once the classes are known (for colours taken from them).
export function buildAtlas(cfg, sources, flats, log = () => {}) {
  const S = cfg.size, pad = cfg.pad ?? 4;
  const albedo = new Float32Array(S * S * 3).fill(0.5);
  const normal = new Float32Array(S * S * 3); for (let i = 0; i < S * S; i++) { normal[i * 3] = 0.5; normal[i * 3 + 1] = 0.5; normal[i * 3 + 2] = 1; }
  const mr = new Float32Array(S * S * 2); for (let i = 0; i < S * S; i++) { mr[i * 2] = 0.8; mr[i * 2 + 1] = 0; }
  const mask = new Float32Array(S * S * 3);
  const CH = { base: -1, trim1: 0, trim2: 1, accent: 2 };
  const classes = {};
  // texels with no real normal (the source's grey background) or no fabric (an empty, black
  // background between texture islands): padded from their neighbours once a cell is copied
  const badN = new Uint8Array(S * S), badA = new Uint8Array(S * S);
  const sample = (T, x, y) => { const o = ((clamp(y, 0, T.h - 1) | 0) * T.w + (clamp(x, 0, T.w - 1) | 0)) * 4; return [T.d[o] / 255, T.d[o + 1] / 255, T.d[o + 2] / 255]; };
  for (const cell of cfg.cells) {
    const src = sources[cell.material];
    if (!src || !src.base) { log('atlas: no texture for', cell.material); continue; }
    const T = src.base, N = src.normal, M = src.mr, F = src.factor || [1, 1, 1, 1];
    const names = cell.mode === 'single' ? ['base'] : Object.keys(cell.classes);
    cell._cls = names.map((nm) => {
      const [r, g, b] = cell.mode === 'single' ? [0.8, 0.6, 0.5] : hex(cell.classes[nm]);
      const L = lum(r, g, b);
      return { nm, ch: CH[nm.replace(/\d+$/, '')] ?? CH[nm] ?? -1, r, g, b, L, cr: r - L, cg: g - L, cb: b - L, lin: [[], [], []] };
    });
    const w = new Float32Array(names.length);
    const isEmpty = (r, g, b) => cell.emptyBelow !== undefined && lum(r, g, b) < cell.emptyBelow;
    // each class's typical colour (linear): the median of the pixels that clearly belong to it
    for (let i = 0; i < 80000; i++) {
      const [r, g, b] = sample(T, Math.random() * T.w, Math.random() * T.h);
      if (isEmpty(r, g, b)) continue;
      classify(cell, r, g, b, w);
      for (let k = 0; k < names.length; k++) if (w[k] > 0.9) { const c = cell._cls[k].lin; c[0].push(toLin(r) * F[0]); c[1].push(toLin(g) * F[1]); c[2].push(toLin(b) * F[2]); }
    }
    classes[cell.key || cell.material] = Object.fromEntries(cell._cls.map((c) => [c.nm, c.lin.map((a) => +median(a).toFixed(4))]));
    log(`atlas: ${cell.material} classes`, JSON.stringify(classes[cell.key || cell.material]));
    const [rx, ry, rw, rh] = cell.rect;
    const iw = rw - 2 * pad, ih = rh - 2 * pad;
    const ssx = Math.max(1, Math.ceil(T.w / iw)), ssy = Math.max(1, Math.ceil(T.h / ih));
    for (let ay = ry; ay < ry + rh; ay++) for (let ax = rx; ax < rx + rw; ax++) {
      // footprint of this atlas pixel in the source, supersampled
      const u0 = clamp((ax - rx - pad) / iw, 0, 1), v0 = clamp((ay - ry - pad) / ih, 0, 1);
      const u1 = clamp((ax + 1 - rx - pad) / iw, 0, 1), v1 = clamp((ay + 1 - ry - pad) / ih, 0, 1);
      let ar = 0, ag = 0, ab = 0, nx = 0, ny = 0, nz = 0, nl = 0, ro = 0, me = 0, m0 = 0, m1 = 0, m2 = 0, n = 0, nm = 0;
      for (let sy = 0; sy < ssy; sy++) for (let sx = 0; sx < ssx; sx++) {
        const u = u0 + (u1 - u0) * (sx + 0.5) / ssx, v = v0 + (v1 - v0) * (sy + 0.5) / ssy;
        const [r, g, b] = sample(T, u * T.w, v * T.h);
        ar += toLin(r) * F[0]; ag += toLin(g) * F[1]; ab += toLin(b) * F[2];
        if (N) { const q = sample(N, u * N.w, v * N.h), a = q[0] * 2 - 1, b = q[1] * 2 - 1, c = q[2] * 2 - 1; nx += a; ny += b; nz += c; nl += Math.hypot(a, b, c); }
        if (M) { const q = sample(M, u * M.w, v * M.h); ro += q[1]; me += q[2]; } else { ro += 1; me += 1; }
        n++;
        if (isEmpty(r, g, b)) continue;
        classify(cell, r, g, b, w);
        for (let k = 0; k < names.length; k++) { const c = cell._cls[k]; if (c.ch === 0) m0 += w[k]; else if (c.ch === 1) m1 += w[k]; else if (c.ch === 2) m2 += w[k]; }
        nm++;
      }
      const o = ay * S + ax;
      albedo[o * 3] = ar / n; albedo[o * 3 + 1] = ag / n; albedo[o * 3 + 2] = ab / n;
      if (N) { const l = Math.hypot(nx, ny, nz) || 1; normal[o * 3] = nx / l * 0.5 + 0.5; normal[o * 3 + 1] = ny / l * 0.5 + 0.5; normal[o * 3 + 2] = nz / l * 0.5 + 0.5; badN[o] = nl / n < 0.5 || nz / l < 0.05 ? 1 : 0; }
      badA[o] = cell.padEmpty && nm === 0 ? 1 : 0;
      mr[o * 2] = clamp(ro / n * (src.rough ?? 1), 0.04, 1); mr[o * 2 + 1] = clamp(me / n * (src.metal ?? 0), 0, 1);
      if (nm) { mask[o * 3] = m0 / nm; mask[o * 3 + 1] = m1 / nm; mask[o * 3 + 2] = m2 / nm; }
    }
    for (const e of cell.erase || []) cloneOut(cell, e);
    padCell(cell.rect, badN, [[normal, 3]], true);
    if (cell.padEmpty) padCell(cell.rect, badA, [[albedo, 3], [mr, 2]], false);
  }

  // Grow the good texels of a cell over its bad ones (the average of good neighbours, ring by
  // ring), so a seam that samples a little past its island finds more of the same surface
  // instead of a grey non-normal or a black gap. What is left after 40 rings goes flat.
  function padCell([rx, ry, rw, rh], bad, layers, isNormal) {
    let todo = 0;
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) todo += bad[y * S + x];
    if (!todo) return;
    const next = new Uint8Array(rw * rh);
    for (let ring = 0; ring < 40 && todo; ring++) {
      next.fill(0);
      for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) {
        const o = y * S + x;
        if (!bad[o]) continue;
        let c = 0; const acc = [0, 0, 0];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy;
          if (X < rx || Y < ry || X >= rx + rw || Y >= ry + rh) continue;
          const q = Y * S + X;
          if (bad[q]) continue;
          c++;
        }
        if (!c) continue;
        for (const [A, k] of layers) {
          acc[0] = acc[1] = acc[2] = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const X = x + dx, Y = y + dy;
            if (X < rx || Y < ry || X >= rx + rw || Y >= ry + rh) continue;
            const q = Y * S + X;
            if (bad[q]) continue;
            for (let j = 0; j < k; j++) acc[j] += A[q * k + j];
          }
          for (let j = 0; j < k; j++) A[o * k + j] = acc[j] / c;
        }
        next[(y - ry) * rw + (x - rx)] = 1;
      }
      for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) if (next[y * rw + x]) { bad[(y + ry) * S + x + rx] = 0; todo--; }
    }
    if (isNormal) for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) {
      const o = y * S + x;
      if (bad[o]) { normal[o * 3] = 0.5; normal[o * 3 + 1] = 0.5; normal[o * 3 + 2] = 1; bad[o] = 0; continue; }
      const a = normal[o * 3] * 2 - 1, b = normal[o * 3 + 1] * 2 - 1, c = normal[o * 3 + 2] * 2 - 1, l = Math.hypot(a, b, c) || 1;
      normal[o * 3] = a / l * 0.5 + 0.5; normal[o * 3 + 1] = b / l * 0.5 + 0.5; normal[o * 3 + 2] = c / l * 0.5 + 0.5;
    }
  }

  // Remove the print inside a box: pixels of the trim colours (lettering, numbers, logos and
  // their outlines, grown a few pixels to catch embroidery edges) are filled row by row from
  // the fabric on either side, so the fabric's own pattern and weave lines carry on through.
  function cloneOut(cell, e) {
    const [rx, ry, rw, rh] = cell.rect, iw = rw - 2 * pad, ih = rh - 2 * pad;
    const X0 = Math.round(rx + pad + e[0] * iw), Y0 = Math.round(ry + pad + e[1] * ih);
    const X1 = Math.round(rx + pad + e[2] * iw), Y1 = Math.round(ry + pad + e[3] * ih);
    const W = X1 - X0 + 1, H = Y1 - Y0 + 1;
    const print = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (Y0 + y) * S + X0 + x;
      if (mask[o * 3] + mask[o * 3 + 1] > 0.12) print[y * W + x] = 1;
    }
    const grown = (src, n) => { // grow a pixel set by n pixels (square)
      let h = src;
      for (let k = 0; k < n; k++) {
        const h2 = h.slice();
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (h[y * W + x]) continue;
          if ((x > 0 && h[y * W + x - 1]) || (x < W - 1 && h[y * W + x + 1]) || (y > 0 && h[(y - 1) * W + x]) || (y < H - 1 && h[(y + 1) * W + x])) h2[y * W + x] = 1;
        }
        h = h2;
      }
      return h;
    };
    // colour: just the print and its outline; relief (normal map): the embroidery's wide halo too
    const fill = (hole, maps) => {
      let n0 = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!hole[y * W + x]) continue;
        let x2 = x; while (x2 + 1 < W && hole[y * W + x2 + 1]) x2++;
        const L = (Y0 + y) * S + X0 + x - 1, R = (Y0 + y) * S + X0 + x2 + 1, n = x2 - x + 2;
        for (const [A, ch] of maps) for (let k = x; k <= x2; k++) {
          const t = (k - x + 1) / n, o = (Y0 + y) * S + X0 + k;
          for (let c = 0; c < ch; c++) A[o * ch + c] = A[L * ch + c] * (1 - t) + A[R * ch + c] * t;
        }
        n0 += x2 - x + 1; x = x2;
      }
      return n0;
    };
    const hole = grown(print, cell.eraseGrow ?? 4);
    const filled = fill(hole, [[albedo, 3], [mr, 2]]);
    fill(grown(print, cell.eraseRelief ?? 22), [[normal, 3]]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (hole[y * W + x]) { const o = (Y0 + y) * S + X0 + x; mask[o * 3] = mask[o * 3 + 1] = mask[o * 3 + 2] = 0; }
    log(`atlas: erased ${filled} px of print in box ${e.join(',')}`);
  }

  // flat cells: one colour each (untextured materials, or a forced colour)
  const f = cfg.flat, per = Math.floor(f[2] / FLAT);
  const flatList = typeof flats === 'function' ? flats(classes) : flats;
  flatList.forEach((fl, k) => {
    const x0 = f[0] + (k % per) * FLAT, y0 = f[1] + Math.floor(k / per) * FLAT;
    if (y0 + FLAT > f[1] + f[3]) throw new Error('atlas: flat region full');
    for (let y = y0; y < y0 + FLAT; y++) for (let x = x0; x < x0 + FLAT; x++) {
      const o = y * S + x;
      albedo[o * 3] = fl.color[0]; albedo[o * 3 + 1] = fl.color[1]; albedo[o * 3 + 2] = fl.color[2];
      mr[o * 2] = clamp(fl.rough ?? 0.8, 0.04, 1); mr[o * 2 + 1] = fl.metal ?? 0;
    }
  });
  return { size: S, albedo, normal, mr, mask, classes };
}

// Box-filter down to a smaller size (power-of-two steps).
function down(src, S, ch, to) {
  let cur = src, s = S;
  while (s > to) {
    const h = s >> 1, out = new Float32Array(h * h * ch);
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let c = 0; c < ch; c++) {
      const a = ((2 * y) * s + 2 * x) * ch + c, b = a + ch, d = a + s * ch, e = d + ch;
      out[(y * h + x) * ch + c] = (cur[a] + cur[b] + cur[d] + cur[e]) / 4;
    }
    cur = out; s = h;
  }
  return cur;
}

export function writeAtlas(atlas, dir, sizes, log = () => {}) {
  const files = { albedo: {}, normal: {}, mr: {}, mask: {} };
  const writeJpg = (name, s, px, q) => {
    const rgba = Buffer.alloc(s * s * 4);
    for (let i = 0; i < s * s; i++) { const [r, g, b] = px(i); rgba[i * 4] = clamp(Math.round(r * 255), 0, 255); rgba[i * 4 + 1] = clamp(Math.round(g * 255), 0, 255); rgba[i * 4 + 2] = clamp(Math.round(b * 255), 0, 255); rgba[i * 4 + 3] = 255; }
    const bytes = jpeg.encode({ data: rgba, width: s, height: s }, q).data;
    fs.writeFileSync(`${dir}/${name}`, bytes);
    log(`atlas: ${name} ${(bytes.length / 1024).toFixed(0)} KB`);
  };
  for (const s of sizes.albedo) {
    const a = down(atlas.albedo, atlas.size, 3, s), name = `athlete_albedo_${s}.jpg`;
    writeJpg(name, s, (i) => [toSrgb(a[i * 3]), toSrgb(a[i * 3 + 1]), toSrgb(a[i * 3 + 2])], 92);
    files.albedo[s] = name;
  }
  for (const s of sizes.normal) {
    const a = down(atlas.normal, atlas.size, 3, s), name = `athlete_normal_${s}.jpg`;
    writeJpg(name, s, (i) => { const x = a[i * 3] * 2 - 1, y = a[i * 3 + 1] * 2 - 1, z = a[i * 3 + 2] * 2 - 1, l = Math.hypot(x, y, z) || 1; return [x / l * 0.5 + 0.5, y / l * 0.5 + 0.5, z / l * 0.5 + 0.5]; }, 92);
    files.normal[s] = name;
  }
  for (const s of sizes.mr) {
    const a = down(atlas.mr, atlas.size, 2, s), name = `athlete_mr_${s}.jpg`;
    writeJpg(name, s, (i) => [1, a[i * 2], a[i * 2 + 1]], 90);
    files.mr[s] = name;
  }
  for (const s of sizes.mask) {
    const m = down(atlas.mask, atlas.size, 3, s);
    const png = new PNG({ width: s, height: s, colorType: 2, inputHasAlpha: true });
    for (let i = 0; i < s * s; i++) { for (let c = 0; c < 3; c++) png.data[i * 4 + c] = clamp(Math.round(m[i * 3 + c] * 255), 0, 255); png.data[i * 4 + 3] = 255; }
    const name = `athlete_mask_${s}.png`;
    const bytes = PNG.sync.write(png, { colorType: 2, inputHasAlpha: true });
    fs.writeFileSync(`${dir}/${name}`, bytes);
    files.mask[s] = name; log(`atlas: ${name} ${(bytes.length / 1024).toFixed(0)} KB`);
  }
  files.classes = atlas.classes;
  return files;
}
