// Chunk mesher, run inside the mesh workers. Three passes:
//  1. Built blocks: greedy-merged cube faces with per-vertex ambient occlusion (0fps.net), and
//     which edges of each merged quad are outer (convex) edges, so the shader can round them.
//  2. Roof slopes: where roof blocks step diagonally, the notches above and below the steps are
//     filled with slanted quads (and end caps), and the stair faces they cover are left out.
//  3. Natural ground and foliage (grass, dirt, sand, stone, leaves, hedges): a smooth surface.
//     Surface nets over the solid/empty field, relaxation, normals and colours shared between
//     neighbouring quads, extra points where it curves, and flat areas merged into fans.
// Everything is preallocated and reused between jobs.
//
// Vertex format (12 bytes):
//   position: Uint16 x4 = ((x+1)*8, (y+1)*8, (z+1)*8, w)   chunk-local, 1/8 block units, offset by
//             one block so smooth vertices just outside the chunk stay positive.
//             cube faces:      w = ao (2) | face 0..5 (3) << 2 | quad corner 0..3 (2) << 5 | outer edges (4) << 7
//             FLAG_OCT verts:  w = ao (2) | octahedral normal u (7) << 2 | v (7) << 9
//   color:    Uint8 x4 = (r, g, b, flags)   flags: pattern (3 bits) | emissive 8 | smooth 16 | oct 32
import { B, COLOR_RGB, FLAGS, FLAG_OCT, FLAG_SMOOTH, OPAQUE, SMOOTH, TRANSPARENT } from './blocks';
import { CS, WH, outsideBlock } from './constants';

export interface MeshBuffers {
  pos: Uint16Array;
  col: Uint8Array;
  idx: Uint16Array | Uint32Array;
}

export interface MeshResult {
  opaque: MeshBuffers | null;
  trans: MeshBuffers | null;
  minY: number;
  maxY: number;
}

/** Relaxation steps of the smooth surface (more = gentler slopes between terraces). */
const RELAX = 1;
/** Padding around the chunk: the smooth pass needs the field, one voxel per relaxation step, and the normals. */
export const PAD = 2 + RELAX;
const P = PAD;
const PX = CS + 2 * P;
const PY = WH + 2 * P;
const SX = 1;
const SZ = PX;
const SY = PX * PX;
/** Padded index of local (0,0,0). */
const ORIGIN = P * SY + P * SZ + P * SX;

export function pidx(x: number, y: number, z: number): number {
  return ((y + P) * PX + (z + P)) * PX + (x + P);
}

// Smooth-pass cells: cell (i,j,k) spans the voxel centres i..i+1 (etc.). Range -P .. CS+P-2.
const CX = CS + 2 * P - 1;
const CY = WH + 2 * P - 1;
const CSZ = CX;
const CSY = CX * CX;
function cellIdx(i: number, j: number, k: number): number {
  return ((j + P) * CX + (k + P)) * CX + (i + P);
}

/** Octahedral normal code, already shifted into the w channel. */
export function octCode(nx: number, ny: number, nz: number): number {
  const L = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1;
  let u = nx / L;
  let v = nz / L;
  if (ny < 0) {
    const ou = u;
    u = (1 - Math.abs(v)) * (ou >= 0 ? 1 : -1);
    v = (1 - Math.abs(ou)) * (v >= 0 ? 1 : -1);
  }
  return (Math.round((u + 1) * 63) << 2) | (Math.round((v + 1) * 63) << 9);
}

/** Unit normal of the octahedral code in bits 2..15 of w (inverse of octCode). */
export function octDecode(w: number, out: Float64Array): void {
  const fx = ((w >> 2) & 127) / 63 - 1;
  const fz = ((w >> 9) & 127) / 63 - 1;
  let x = fx;
  const y = 1 - Math.abs(fx) - Math.abs(fz);
  let z = fz;
  const t = Math.max(-y, 0);
  x += x >= 0 ? -t : t;
  z += z >= 0 ? -t : t;
  const l = Math.hypot(x, y, z) || 1;
  out[0] = x / l;
  out[1] = y / l;
  out[2] = z / l;
}

/** Phong tessellation shape factor (0 = flat midpoints, 1 = fully on the tangent planes). */
const PHONG = 0.75;
const NA = new Float64Array(3);
const NB = new Float64Array(3);
const NS = new Float64Array(3);

const UP_OCT = octCode(0, 1, 0);
/** Cube face index of an axis direction. */
function faceOf(dx: number, dy: number, dz: number): number {
  return dx ? (dx > 0 ? 0 : 1) : dy ? (dy > 0 ? 2 : 3) : dz > 0 ? 4 : 5;
}
const SQRT1_2 = Math.SQRT1_2;
/** supp bit: this empty cell is filled by a roof slope. Bits 0..5 are cube faces to leave out. */
const NOTCH = 64;

// Surface nets lookup: for each 8-corner inside mask, the average of the crossing edge midpoints.
// Corner c of a cell is the voxel at (+(c & 1), +((c >> 1) & 1), +((c >> 2) & 1)).
const SN_OFF = new Float32Array(256 * 3);
const POPCNT = new Uint8Array(256);
(() => {
  const edges: [number, number][] = [];
  for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) if (!(c & bit)) edges.push([c, c | bit]);
  for (let m = 0; m < 256; m++) {
    let n = 0;
    let x = 0;
    let y = 0;
    let z = 0;
    for (const [a, b] of edges) {
      if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      x += ((a & 1) + (b & 1)) / 2;
      y += (((a >> 1) & 1) + ((b >> 1) & 1)) / 2;
      z += (((a >> 2) & 1) + ((b >> 2) & 1)) / 2;
      n++;
    }
    if (n) {
      SN_OFF[m * 3] = x / n;
      SN_OFF[m * 3 + 1] = y / n;
      SN_OFF[m * 3 + 2] = z / n;
    }
    let k = 0;
    for (let b = 0; b < 8; b++) k += (m >> b) & 1;
    POPCNT[m] = k;
  }
})();

const NO_SMOOTH = new Uint8Array(256);

/** Add one quad's normal and colour to a smooth vertex, and track whether it is flat ground. */
function acc(
  sv: SmoothVerts,
  q: number,
  nx: number,
  ny: number,
  nz: number,
  r: number,
  g: number,
  b: number,
  up: boolean,
  s: number,
): void {
  sv.nx[q] += nx;
  sv.ny[q] += ny;
  sv.nz[q] += nz;
  sv.cr[q] += r;
  sv.cg[q] += g;
  sv.cb[q] += b;
  sv.cw[q] += 1;
  const f = sv.flat[q];
  sv.flat[q] = !up ? 255 : f === 0 ? s : f === s ? s : 255;
}

class Builder {
  pos = new Uint16Array(4 * 32768);
  col = new Uint8Array(4 * 32768);
  idx = new Uint32Array(6 * 8192);
  nv = 0;
  ni = 0;

  reset(): void {
    this.nv = 0;
    this.ni = 0;
  }

  ensure(verts: number, inds: number): void {
    if ((this.nv + verts) * 4 > this.pos.length) {
      const p = new Uint16Array(Math.max(this.pos.length * 2, (this.nv + verts) * 4));
      p.set(this.pos);
      this.pos = p;
      const c = new Uint8Array(p.length);
      c.set(this.col);
      this.col = c;
    }
    if (this.ni + inds > this.idx.length) {
      const i = new Uint32Array(Math.max(this.idx.length * 2, this.ni + inds));
      i.set(this.idx);
      this.idx = i;
    }
  }

  vert(x8: number, y8: number, z8: number, w: number, r: number, g: number, b: number, fl: number): number {
    const o = this.nv * 4;
    this.pos[o] = x8;
    this.pos[o + 1] = y8;
    this.pos[o + 2] = z8;
    this.pos[o + 3] = w;
    this.col[o] = r;
    this.col[o + 1] = g;
    this.col[o + 2] = b;
    this.col[o + 3] = fl;
    return this.nv++;
  }

  finish(): MeshBuffers | null {
    if (this.ni === 0) return null;
    const pos = this.pos.slice(0, this.nv * 4);
    const col = this.col.slice(0, this.nv * 4);
    const idx = this.nv <= 65535 ? new Uint16Array(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni);
    return { pos, col, idx };
  }
}

function vao(s1: number, s2: number, c: number): number {
  if (s1 && s2) return 0;
  return 3 - (s1 + s2 + c);
}

/** Per-vertex data of the smooth pass (one entry per surface cell). */
class SmoothVerts {
  cap = 0;
  n = 0;
  cell = new Int32Array(0);
  px = new Float32Array(0);
  py = new Float32Array(0);
  pz = new Float32Array(0);
  sx = new Float32Array(0);
  sy = new Float32Array(0);
  sz = new Float32Array(0);
  nx = new Float32Array(0);
  ny = new Float32Array(0);
  nz = new Float32Array(0);
  cr = new Float32Array(0);
  cg = new Float32Array(0);
  cb = new Float32Array(0);
  cw = new Float32Array(0);
  occ = new Uint8Array(0);
  /** 0: no quads yet, block id: only upward quads of that block, 255: anything else. */
  flat = new Uint8Array(0);
  out = new Int32Array(0);

  constructor() {
    this.grow(8192);
  }

  grow(cap: number): void {
    const f = (a: Float32Array) => {
      const b = new Float32Array(cap);
      b.set(a.subarray(0, Math.min(a.length, cap)));
      return b;
    };
    const old = this;
    this.cell = (() => {
      const b = new Int32Array(cap);
      b.set(old.cell.subarray(0, Math.min(old.cell.length, cap)));
      return b;
    })();
    this.px = f(this.px);
    this.py = f(this.py);
    this.pz = f(this.pz);
    this.sx = f(this.sx);
    this.sy = f(this.sy);
    this.sz = f(this.sz);
    this.nx = f(this.nx);
    this.ny = f(this.ny);
    this.nz = f(this.nz);
    this.cr = f(this.cr);
    this.cg = f(this.cg);
    this.cb = f(this.cb);
    this.cw = f(this.cw);
    const occ = new Uint8Array(cap);
    occ.set(this.occ.subarray(0, Math.min(this.occ.length, cap)));
    this.occ = occ;
    const flat = new Uint8Array(cap);
    flat.set(this.flat.subarray(0, Math.min(this.flat.length, cap)));
    this.flat = flat;
    const out = new Int32Array(cap);
    out.set(this.out.subarray(0, Math.min(this.out.length, cap)));
    this.out = out;
    this.cap = cap;
  }
}

export class Mesher {
  readonly pad = new Uint8Array(PX * PX * PY);
  /** Mesh natural blocks as a smooth surface (off: everything is cubes). */
  smooth = true;
  /**
   * Extra detail on the smooth surface: an edge whose end normals differ by more than about
   * `detailAngle` degrees gets a midpoint (0 = off). Decided per edge from the stored vertices,
   * so both quads at an edge, and both chunks at a border, agree.
   */
  detailAngle = 14;
  private mask = new Int32Array(WH * CS);
  private opaque = new Builder();
  private trans = new Builder();
  private lo = [0, 0, 0];
  private hi = [CS, WH, CS];
  private p = [0, 0, 0];
  private minY8 = 0;
  private maxY8 = 0;
  private sm: Uint8Array = SMOOTH;
  // smooth pass
  private cellVert = new Int32Array(CX * CX * CY).fill(-1);
  private sv = new SmoothVerts();
  private quads = new Int32Array(8 * 4096);
  private nq = 0;
  private flatMask = new Uint8Array(CS * CS * WH);
  private colMask = new Uint8Array(PX);
  private mids = new Map<number, number>();
  /** Cube faces left out of the sweep (bit per face), set by the roof slopes; cleared per job. */
  private supp = new Uint8Array(PX * PX * PY);
  private suppIdx = new Int32Array(PX * PX * PY);
  private nSupp = 0;
  private ring = new Int32Array(8);
  private splitCos = 2;

  /**
   * Copy the chunk and its 8 neighbours' borders into the padded volume.
   * `get` returns a chunk array or undefined when outside the world.
   */
  fill(cx: number, cz: number, get: (cx: number, cz: number) => Uint8Array | undefined): void {
    const pad = this.pad;
    // bottom padding is solid, top padding is air
    pad.fill(B.BEDROCK, 0, P * SY);
    pad.fill(0, (WH + P) * SY, PY * SY);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const data = get(cx + dx, cz + dz);
        const x0 = dx < 0 ? CS - P : 0;
        const x1 = dx > 0 ? P : CS;
        const z0 = dz < 0 ? CS - P : 0;
        const z1 = dz > 0 ? P : CS;
        const px = dx < 0 ? -P : dx > 0 ? CS : 0;
        const pz = dz < 0 ? -P : dz > 0 ? CS : 0;
        for (let y = 0; y < WH; y++) {
          const ob = data ? 0 : outsideBlock(y, B.WATER, B.STONE);
          for (let z = z0; z < z1; z++) {
            let di = (y * CS + z) * CS + x0;
            let pi = pidx(px, y, pz + (z - z0));
            if (data) {
              for (let x = x0; x < x1; x++) pad[pi++] = data[di++];
            } else {
              for (let x = x0; x < x1; x++) pad[pi++] = ob;
            }
          }
        }
      }
    }
  }

  /** Mesh the padded volume currently loaded by fill(). */
  mesh(): MeshResult {
    const pad = this.pad;
    this.sm = this.smooth ? SMOOTH : NO_SMOOTH;
    // Find the vertical range that can contain faces.
    let maxY = -1;
    let minOpen = WH;
    for (let y = WH - 1; y >= 0 && maxY < 0; y--) {
      for (let z = 0; z < CS && maxY < 0; z++) {
        let pi = pidx(0, y, z);
        for (let x = 0; x < CS; x++) {
          if (pad[pi++] !== 0) {
            maxY = y;
            break;
          }
        }
      }
    }
    for (let y = 0; y < WH && minOpen === WH; y++) {
      for (let z = -1; z <= CS && minOpen === WH; z++) {
        let pi = pidx(-1, y, z);
        for (let x = -1; x <= CS; x++) {
          if (!OPAQUE[pad[pi++]]) {
            minOpen = y;
            break;
          }
        }
      }
    }
    this.opaque.reset();
    this.trans.reset();
    this.minY8 = 1 << 20;
    this.maxY8 = -1;
    if (maxY >= 0) {
      const yLo = Math.max(0, minOpen - 1);
      this.lo[0] = 0;
      this.lo[1] = yLo;
      this.lo[2] = 0;
      this.hi[0] = CS;
      this.hi[1] = maxY + 1;
      this.hi[2] = CS;
      if (this.hi[1] > this.lo[1]) {
        this.slopes(this.lo[1], this.hi[1]);
        for (let d = 0; d < 3; d++) {
          this.sweep(d, 1);
          this.sweep(d, -1);
        }
        if (this.smooth) this.smoothPass();
      }
    }
    return {
      opaque: this.opaque.finish(),
      trans: this.trans.finish(),
      minY: this.maxY8 < 0 ? 0 : this.minY8 / 8 - 1,
      maxY: this.maxY8 < 0 ? 0 : this.maxY8 / 8 - 1,
    };
  }

  // ---------------- cubes ----------------

  private sweep(d: number, dir: number): void {
    const pad = this.pad;
    const mask = this.mask;
    const sm = this.sm;
    const u = (d + 1) % 3;
    const v = (d + 2) % 3;
    const st0 = d === 0 ? SX : d === 1 ? SY : SZ;
    const stU = u === 0 ? SX : u === 1 ? SY : SZ;
    const stV = v === 0 ? SX : v === 1 ? SY : SZ;
    const loU = this.lo[u];
    const loV = this.lo[v];
    const du = this.hi[u] - loU;
    const dv = this.hi[v] - loV;
    const nOff = dir * st0;
    const supp = this.supp;
    const faceBit = 1 << (d * 2 + (dir > 0 ? 0 : 1));
    for (let s = this.lo[d]; s < this.hi[d]; s++) {
      let n = 0;
      let any = false;
      for (let j = 0; j < dv; j++) {
        let pi = ORIGIN + s * st0 + loU * stU + (loV + j) * stV;
        for (let i = 0; i < du; i++, pi += stU) {
          const a = pad[pi];
          if (a === 0 || sm[a]) {
            // air, or a natural block (the smooth pass draws those)
            mask[n++] = 0;
            continue;
          }
          const b = pad[pi + nOff];
          let visible: boolean;
          // built blocks show their faces against smooth neighbours: the smooth surface can dip below
          if (OPAQUE[a]) visible = OPAQUE[b] === 0 || sm[b] === 1;
          else visible = b !== a && OPAQUE[b] === 0;
          if (!visible || supp[pi] & faceBit) {
            mask[n++] = 0;
            continue;
          }
          let ao = 0xff;
          let surf = 0;
          if (OPAQUE[a]) {
            const f = pi + nOff;
            const um = OPAQUE[pad[f - stU]];
            const up = OPAQUE[pad[f + stU]];
            const vm = OPAQUE[pad[f - stV]];
            const vp = OPAQUE[pad[f + stV]];
            const a0 = vao(um, vm, OPAQUE[pad[f - stU - stV]]);
            const a1 = vao(up, vm, OPAQUE[pad[f + stU - stV]]);
            const a2 = vao(up, vp, OPAQUE[pad[f + stU + stV]]);
            const a3 = vao(um, vp, OPAQUE[pad[f - stU + stV]]);
            ao = a0 | (a1 << 2) | (a2 << 4) | (a3 << 6);
          } else if (a === B.GLASS) {
            ao = 0xff;
          } else if (a === B.WATER && pad[pi + SY] !== B.WATER) {
            surf = 1;
          }
          mask[n++] = (1 << 24) | (surf << 16) | (ao << 8) | a;
          any = true;
        }
      }
      if (!any) continue;
      // Greedy merge.
      n = 0;
      for (let j = 0; j < dv; j++) {
        for (let i = 0; i < du; ) {
          const k = mask[n];
          if (k === 0) {
            i++;
            n++;
            continue;
          }
          let w = 1;
          while (i + w < du && mask[n + w] === k) w++;
          let h = 1;
          outer: while (j + h < dv) {
            const row = n + h * du;
            for (let kk = 0; kk < w; kk++) if (mask[row + kk] !== k) break outer;
            h++;
          }
          this.emit(d, u, v, dir, s, loU + i, loV + j, w, h, k);
          for (let hh = 0; hh < h; hh++) {
            const row = n + hh * du;
            for (let kk = 0; kk < w; kk++) mask[row + kk] = 0;
          }
          i += w;
          n += w;
        }
      }
    }
  }

  private emit(
    d: number,
    u: number,
    v: number,
    dir: number,
    s: number,
    iu: number,
    jv: number,
    w: number,
    h: number,
    k: number,
  ): void {
    const block = k & 255;
    const ao = (k >> 8) & 255;
    const surf = (k >> 16) & 1;
    const face = d * 2 + (dir > 0 ? 0 : 1);
    const plane = dir > 0 ? s + 1 : s;
    const bld = TRANSPARENT[block] ? this.trans : this.opaque;
    bld.ensure(4, 6);
    const ft = face === 2 ? 0 : face === 3 ? 2 : 1;
    const ci = block * 9 + ft * 3;
    const r = COLOR_RGB[ci];
    const g = COLOR_RGB[ci + 1];
    const bl = COLOR_RGB[ci + 2];
    const fl = FLAGS[block];
    const edges = OPAQUE[block] ? this.outerEdges(d, u, v, s, iu, jv, w, h) : 0;
    const wf = (face << 2) | (edges << 7);
    // quad top (in y) for lowering water surfaces
    const topY = d === 1 ? plane : u === 1 ? iu + w : jv + h;
    const p = this.p;
    const base = bld.nv;
    for (let c = 0; c < 4; c++) {
      const cu = c === 0 || c === 3 ? iu : iu + w;
      const cv = c < 2 ? jv : jv + h;
      p[d] = plane;
      p[u] = cu;
      p[v] = cv;
      let y8 = (p[1] + 1) * 8;
      if (surf && face !== 3 && p[1] === topY) y8 -= 1;
      bld.vert((p[0] + 1) * 8, y8, (p[2] + 1) * 8, ((ao >> (c * 2)) & 3) | wf | (c << 5), r, g, bl, fl);
      if (y8 < this.minY8) this.minY8 = y8;
      if (y8 > this.maxY8) this.maxY8 = y8;
    }
    const a0 = ao & 3;
    const a1 = (ao >> 2) & 3;
    const a2 = (ao >> 4) & 3;
    const a3 = (ao >> 6) & 3;
    const idx = bld.idx;
    let t = bld.ni;
    const c0 = base;
    const c1 = base + 1;
    const c2 = base + 2;
    const c3 = base + 3;
    if (a0 + a2 < a1 + a3) {
      // split along c1-c3
      if (dir > 0) {
        idx[t++] = c0;
        idx[t++] = c1;
        idx[t++] = c3;
        idx[t++] = c1;
        idx[t++] = c2;
        idx[t++] = c3;
      } else {
        idx[t++] = c0;
        idx[t++] = c3;
        idx[t++] = c1;
        idx[t++] = c1;
        idx[t++] = c3;
        idx[t++] = c2;
      }
    } else if (dir > 0) {
      idx[t++] = c0;
      idx[t++] = c1;
      idx[t++] = c2;
      idx[t++] = c0;
      idx[t++] = c2;
      idx[t++] = c3;
    } else {
      idx[t++] = c0;
      idx[t++] = c2;
      idx[t++] = c1;
      idx[t++] = c0;
      idx[t++] = c3;
      idx[t++] = c2;
    }
    bld.ni = t;
  }

  /**
   * Which edges of a merged quad are outer (convex) edges: every block along the edge has open
   * space beyond it, so the surface turns away there. Bits: 1 = v-min edge (c0-c1), 2 = u-max
   * (c1-c2), 4 = v-max (c2-c3), 8 = u-min (c3-c0).
   */
  private outerEdges(d: number, u: number, v: number, s: number, iu: number, jv: number, w: number, h: number): number {
    const pad = this.pad;
    const stD = d === 0 ? SX : d === 1 ? SY : SZ;
    const stU = u === 0 ? SX : u === 1 ? SY : SZ;
    const stV = v === 0 ? SX : v === 1 ? SY : SZ;
    const supp = this.supp;
    const base = ORIGIN + s * stD + iu * stU + jv * stV;
    let edges = 15;
    for (let i = 0; i < w && edges; i++) {
      const a = base + i * stU - stV;
      const b = base + i * stU + h * stV;
      if (OPAQUE[pad[a]] || supp[a] & NOTCH) edges &= ~1;
      if (OPAQUE[pad[b]] || supp[b] & NOTCH) edges &= ~4;
    }
    for (let j = 0; j < h && edges; j++) {
      const a = base + j * stV - stU;
      const b = base + j * stV + w * stU;
      if (OPAQUE[pad[a]] || supp[a] & NOTCH) edges &= ~8;
      if (OPAQUE[pad[b]] || supp[b] & NOTCH) edges &= ~2;
    }
    return edges;
  }

  // ---------------- roof slopes ----------------

  private mark(pi: number, bits: number): void {
    if (!this.supp[pi]) this.suppIdx[this.nSupp++] = pi;
    this.supp[pi] |= bits;
  }

  private suppress(x: number, y: number, z: number, face: number): void {
    if (x < 0 || x >= CS || z < 0 || z >= CS || y < 0 || y >= WH) return;
    this.mark(pidx(x, y, z), 1 << face);
  }

  /**
   * Find roof blocks that step diagonally (b, and n one up and one over) and turn the stairs into
   * a slope: the empty notch above b (upper) and the one beside b under n (lower) each get a
   * slanted quad along their diagonal, and the cube faces those slants cover are suppressed for
   * the sweep. Collision still uses the blocks.
   */
  private slopes(yLo: number, yHi: number): void {
    const pad = this.pad;
    for (let i = 0; i < this.nSupp; i++) this.supp[this.suppIdx[i]] = 0;
    this.nSupp = 0;
    const R = B.ROOF;
    // one block further out than the faces we draw: outerEdges needs to know which cells just
    // outside the chunk are slope fill (NOTCH), so edges next to a slope stay sharp
    for (let y = Math.max(0, yLo - 1); y <= Math.min(WH - 2, yHi); y++) {
      for (let z = -2; z <= CS + 1; z++) {
        for (let x = -2; x <= CS + 1; x++) {
          if (pad[pidx(x, y, z)] !== R) continue;
          for (let k = 0; k < 4; k++) {
            const dx = k === 0 ? 1 : k === 1 ? -1 : 0;
            const dz = k === 2 ? 1 : k === 3 ? -1 : 0;
            if (pad[pidx(x + dx, y + 1, z + dz)] !== R) continue;
            if (pad[pidx(x, y + 1, z)] === 0) {
              this.mark(pidx(x, y + 1, z), NOTCH);
              this.suppress(x, y, z, 2);
              this.suppress(x + dx, y + 1, z + dz, faceOf(-dx, 0, -dz));
              if (x >= 0 && x < CS && z >= 0 && z < CS) this.notch(x, y + 1, z, dx, dz, true, x, y, z);
            }
            if (pad[pidx(x + dx, y, z + dz)] === 0) {
              this.mark(pidx(x + dx, y, z + dz), NOTCH);
              this.suppress(x, y, z, faceOf(dx, 0, dz));
              this.suppress(x + dx, y + 1, z + dz, 3);
              const lx = x + dx;
              const lz = z + dz;
              if (lx >= 0 && lx < CS && lz >= 0 && lz < CS) this.notch(lx, y, lz, dx, dz, false, x, y, z);
            }
          }
        }
      }
    }
  }

  /** Is the cell at offset (ex, ez) from notch cell (cx, cy, cz) filled the same way? */
  private sameNotch(
    cx: number,
    cy: number,
    cz: number,
    ex: number,
    ez: number,
    bx: number,
    by: number,
    bz: number,
    dx: number,
    dz: number,
  ): boolean {
    const pad = this.pad;
    return (
      pad[pidx(cx + ex, cy, cz + ez)] === 0 &&
      pad[pidx(bx + ex, by, bz + ez)] === B.ROOF &&
      pad[pidx(bx + dx + ex, by + 1, bz + dz + ez)] === B.ROOF
    );
  }

  /** Slanted fill of one notch cell (+ end caps where the slope ends sideways). */
  private notch(
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dz: number,
    upper: boolean,
    bx: number,
    by: number,
    bz: number,
  ): void {
    const bld = this.opaque;
    bld.ensure(10, 12);
    const alongX = dx !== 0;
    const dd = alongX ? dx : dz;
    const c = alongX ? cx : cz; // cell coordinate along the slope
    const e = alongX ? cz : cx; // and across it
    const lo = dd > 0 ? c : c + 1; // low edge of the diagonal (towards b)
    const hi = dd > 0 ? c + 1 : c;
    const pt = (a: number, y: number, ee: number): [number, number, number] => (alongX ? [a, y, ee] : [ee, y, a]);
    const ci = B.ROOF * 9 + (upper ? 0 : 6);
    const r = COLOR_RGB[ci];
    const g = COLOR_RGB[ci + 1];
    const b = COLOR_RGB[ci + 2];
    const fl = FLAGS[B.ROOF];
    // the slant: from the low edge at the bottom of the cell to the high edge at the top
    const nx = (upper ? -dx : dx) * SQRT1_2;
    const ny = (upper ? 1 : -1) * SQRT1_2;
    const nz = (upper ? -dz : dz) * SQRT1_2;
    this.poly(
      [pt(lo, cy, e), pt(lo, cy, e + 1), pt(hi, cy + 1, e + 1), pt(hi, cy + 1, e)],
      nx,
      ny,
      nz,
      3 | octCode(nx, ny, nz),
      r,
      g,
      b,
      fl | FLAG_OCT,
    );
    // end caps: the triangle of the fill, on each side where the neighbour isn't filled too
    const ex = alongX ? 0 : 1;
    const ez = alongX ? 1 : 0;
    for (const side of [-1, 1]) {
      const ox = ex * side;
      const oz = ez * side;
      if (OPAQUE[this.pad[pidx(cx + ox, cy, cz + oz)]]) continue;
      if (this.sameNotch(cx, cy, cz, ox, oz, bx, by, bz, dx, dz)) continue;
      const ee = side > 0 ? e + 1 : e;
      const tri: [number, number, number][] = upper
        ? [pt(lo, cy, ee), pt(hi, cy, ee), pt(hi, cy + 1, ee)]
        : [pt(lo, cy, ee), pt(hi, cy + 1, ee), pt(lo, cy + 1, ee)];
      this.poly(
        tri,
        ox,
        0,
        oz,
        3 | (faceOf(ox, 0, oz) << 2),
        COLOR_RGB[B.ROOF * 9 + 3],
        COLOR_RGB[B.ROOF * 9 + 4],
        COLOR_RGB[B.ROOF * 9 + 5],
        fl,
      );
    }
  }

  /** A flat convex polygon (3 or 4 corners, block units), wound to face (nx, ny, nz). */
  private poly(
    pts: [number, number, number][],
    nx: number,
    ny: number,
    nz: number,
    w: number,
    r: number,
    g: number,
    b: number,
    fl: number,
  ): void {
    const bld = this.opaque;
    const [p0, p1, p2] = pts;
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    const flip = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz < 0;
    const base = bld.nv;
    for (const p of pts) {
      const y8 = (p[1] + 1) * 8;
      if (y8 < this.minY8) this.minY8 = y8;
      if (y8 > this.maxY8) this.maxY8 = y8;
      bld.vert((p[0] + 1) * 8, y8, (p[2] + 1) * 8, w, r, g, b, fl);
    }
    const idx = bld.idx;
    let t = bld.ni;
    for (let i = 1; i + 1 < pts.length; i++) {
      idx[t++] = base;
      idx[t++] = base + (flip ? i + 1 : i);
      idx[t++] = base + (flip ? i : i + 1);
    }
    bld.ni = t;
  }

  // ---------------- smooth natural surfaces ----------------

  private smoothPass(): void {
    const pad = this.pad;
    const sm = this.sm;
    const cellVert = this.cellVert;
    const sv = this.sv;
    // Vertical range over the whole padded area, so both chunks at a border see the same quads.
    // Vertical range over the whole padded area, so both chunks at a border see the same quads.
    // Each padded layer is one contiguous run of SY voxels.
    let yLo = WH;
    for (let y = 0; y < WH && yLo === WH; y++) {
      const e = pidx(-P, y, -P) + SY;
      for (let i = e - SY; i < e; i++) {
        if (!OPAQUE[pad[i]]) {
          yLo = Math.max(0, y - 1);
          break;
        }
      }
    }
    let maxY = -1;
    for (let y = WH - 1; y >= 0 && maxY < 0; y--) {
      const e = pidx(-P, y, -P) + SY;
      for (let i = e - SY; i < e; i++) {
        if (pad[i] !== 0) {
          maxY = y;
          break;
        }
      }
    }
    // natural blocks: nothing to do above the highest one, or below the first open layer
    let smHi = -1;
    for (let y = maxY; y >= yLo && smHi < 0; y--) {
      const e = pidx(-P, y, -P) + SY;
      for (let i = e - SY; i < e; i++) {
        if (sm[pad[i]]) {
          smHi = y;
          break;
        }
      }
    }
    let smLo = WH;
    for (let y = yLo; y <= smHi && smLo === WH; y++) {
      const e = pidx(-P, y, -P) + SY;
      for (let i = e - SY; i < e; i++) {
        if (sm[pad[i]]) {
          smLo = y;
          break;
        }
      }
    }
    if (smHi < 0 || maxY < 0 || yLo === WH) return;
    // Cells that can hold vertices we need: quads only touch cells smLo-2 .. smHi+1, and each
    // relaxation step reads one cell further. Towers above the natural blocks are skipped.
    const yc0 = Math.max(-P, yLo - 4, smLo - 2 - RELAX);
    const yc1 = Math.min(WH + P - 2, maxY + 3, smHi + 1 + RELAX);
    cellVert.fill(-1);
    sv.n = 0;
    this.mids.clear();
    this.splitCos = this.detailAngle > 0 ? Math.cos((this.detailAngle * Math.PI) / 180) : 2;

    // 1. a vertex in every cell that straddles a surface (built surfaces too: they steady the
    //    relaxation next to sidewalks and walls, but only natural quads are drawn)
    const col = this.colMask;
    for (let j = yc0; j <= yc1; j++) {
      for (let k = -P; k <= CS + P - 2; k++) {
        // the 2x2 (y, z) corners of each voxel column, in corner bit order (x is bit 0)
        const p0 = pidx(-P, j, k);
        for (let x = 0; x < PX; x++) {
          const pi = p0 + x;
          col[x] = OPAQUE[pad[pi]] | (OPAQUE[pad[pi + SY]] << 2) | (OPAQUE[pad[pi + SZ]] << 4) | (OPAQUE[pad[pi + SZ + SY]] << 6);
        }
        let ci = cellIdx(-P, j, k);
        for (let i = -P; i <= CS + P - 2; i++, ci++) {
          const m = col[i + P] | (col[i + P + 1] << 1);
          if (m === 0 || m === 255) continue;
          if (sv.n >= sv.cap) sv.grow(sv.cap * 2);
          const v = sv.n++;
          sv.cell[v] = ci;
          sv.px[v] = i + 0.5 + SN_OFF[m * 3];
          sv.py[v] = j + 0.5 + SN_OFF[m * 3 + 1];
          sv.pz[v] = k + 0.5 + SN_OFF[m * 3 + 2];
          sv.occ[v] = POPCNT[m];
          sv.nx[v] = sv.ny[v] = sv.nz[v] = 0;
          sv.cr[v] = sv.cg[v] = sv.cb[v] = sv.cw[v] = 0;
          sv.flat[v] = 0;
          sv.out[v] = -1;
          cellVert[ci] = v;
        }
      }
    }
    if (!sv.n) return;

    // 2. relaxation: each step moves every vertex halfway towards the average of its neighbours
    const nbr = [1, -1, CSZ, -CSZ, CSY, -CSY];
    const cellMax = CX * CX * CY;
    for (let it = 0; it < RELAX; it++) {
      if (it > 0) {
        sv.px.set(sv.sx.subarray(0, sv.n));
        sv.py.set(sv.sy.subarray(0, sv.n));
        sv.pz.set(sv.sz.subarray(0, sv.n));
      }
      for (let v = 0; v < sv.n; v++) {
        const ci = sv.cell[v];
        let ax = 0;
        let ay = 0;
        let az = 0;
        let cnt = 0;
        for (let q = 0; q < 6; q++) {
          const nc = ci + nbr[q];
          if (nc < 0 || nc >= cellMax) continue;
          const w = cellVert[nc];
          if (w < 0) continue;
          ax += sv.px[w];
          ay += sv.py[w];
          az += sv.pz[w];
          cnt++;
        }
        const x = sv.px[v];
        const y = sv.py[v];
        const z = sv.pz[v];
        if (!cnt) {
          sv.sx[v] = x;
          sv.sy[v] = y;
          sv.sz[v] = z;
          continue;
        }
        const i = (ci % CX) - P;
        const k = (Math.floor(ci / CX) % CX) - P;
        const j = Math.floor(ci / CSY) - P;
        // stay inside the cell so the surface never folds over itself
        sv.sx[v] = Math.min(i + 1.5, Math.max(i + 0.5, x + (ax / cnt - x) * 0.5));
        sv.sy[v] = Math.min(j + 1.5, Math.max(j + 0.5, y + (ay / cnt - y) * 0.5));
        sv.sz[v] = Math.min(k + 1.5, Math.max(k + 0.5, z + (az / cnt - z) * 0.5));
      }
    }

    // 3. every natural/empty voxel pair is one quad: accumulate normals and colours on its four
    //    vertices, and keep the quads this chunk owns for emitting.
    this.nq = 0;
    const yA0 = Math.max(-1, yLo - 1, smLo - 1);
    const yA1 = Math.min(WH, maxY + 1, smHi + 1);
    for (let y = yA0; y <= yA1; y++) {
      for (let z = -1; z <= CS; z++) {
        for (let x = -1; x <= CS; x++) {
          const pa = pidx(x, y, z);
          const A = pad[pa];
          const own = x >= 0 && x < CS && z >= 0 && z < CS && y >= 0 && y < WH;
          for (let d = 0; d < 3; d++) {
            const st = d === 0 ? SX : d === 1 ? SY : SZ;
            const Bv = pad[pa + st];
            let s: number;
            let dir: number;
            if (sm[A] && !OPAQUE[Bv]) {
              s = A;
              dir = 1;
            } else if (sm[Bv] && !OPAQUE[A]) {
              s = Bv;
              dir = -1;
            } else continue;
            const cu = d === 0 ? CSZ : d === 1 ? 1 : CSY; // cell strides across the quad
            const cv = d === 0 ? CSY : d === 1 ? CSZ : 1; // (q0..q3 wind counter-clockwise seen from +d)
            const ca = cellIdx(x, y, z);
            const q0 = cellVert[ca - cu - cv];
            const q1 = cellVert[ca - cu];
            const q2 = cellVert[ca];
            const q3 = cellVert[ca - cv];
            if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;
            // normal from the diagonals (points along +d for this corner order)
            const e1x = sv.sx[q2] - sv.sx[q0];
            const e1y = sv.sy[q2] - sv.sy[q0];
            const e1z = sv.sz[q2] - sv.sz[q0];
            const e2x = sv.sx[q3] - sv.sx[q1];
            const e2y = sv.sy[q3] - sv.sy[q1];
            const e2z = sv.sz[q3] - sv.sz[q1];
            const nx = (e1y * e2z - e1z * e2y) * dir;
            const ny = (e1z * e2x - e1x * e2z) * dir;
            const nz = (e1x * e2y - e1y * e2x) * dir;
            const ft = d === 1 ? (dir > 0 ? 0 : 2) : 1;
            const ci = s * 9 + ft * 3;
            const r = COLOR_RGB[ci];
            const g = COLOR_RGB[ci + 1];
            const b = COLOR_RGB[ci + 2];
            const up = d === 1 && dir > 0;
            acc(sv, q0, nx, ny, nz, r, g, b, up, s);
            acc(sv, q1, nx, ny, nz, r, g, b, up, s);
            acc(sv, q2, nx, ny, nz, r, g, b, up, s);
            acc(sv, q3, nx, ny, nz, r, g, b, up, s);
            if (!own) continue;
            if (this.nq * 8 + 8 > this.quads.length) {
              const nq = new Int32Array(this.quads.length * 2);
              nq.set(this.quads);
              this.quads = nq;
            }
            const o = this.nq * 8;
            this.quads[o] = q0;
            this.quads[o + 1] = q1;
            this.quads[o + 2] = q2;
            this.quads[o + 3] = q3;
            this.quads[o + 4] = s;
            this.quads[o + 5] = dir;
            this.quads[o + 6] = d;
            this.quads[o + 7] = (y * CS + z) * CS + x;
            this.nq++;
          }
        }
      }
    }
    if (!this.nq) return;

    // 4. finish vertices: normalise, and find the ones on perfectly flat ground
    for (let v = 0; v < sv.n; v++) {
      const l = Math.hypot(sv.nx[v], sv.ny[v], sv.nz[v]);
      if (l > 0) {
        sv.nx[v] /= l;
        sv.ny[v] /= l;
        sv.nz[v] /= l;
      } else sv.ny[v] = 1;
      if (sv.cw[v] > 0) {
        sv.cr[v] /= sv.cw[v];
        sv.cg[v] /= sv.cw[v];
        sv.cb[v] /= sv.cw[v];
      }
      const f = sv.flat[v];
      if (f > 0 && f < 255) {
        const ci = sv.cell[v];
        const i = (ci % CX) - P;
        const k = (Math.floor(ci / CX) % CX) - P;
        const j = Math.floor(ci / CSY) - P;
        const ok = sv.sx[v] === i + 1 && sv.sy[v] === j + 1 && sv.sz[v] === k + 1 && sv.ny[v] > 0.9995 && sv.occ[v] <= 4;
        if (!ok) sv.flat[v] = 255;
      }
    }

    // 5. emit: flat quads go into a mask to be merged, the rest share vertices
    const bld = this.opaque;
    const fm = this.flatMask;
    let flatLo = WH;
    let flatHi = -1;
    for (let n = 0; n < this.nq; n++) {
      const o = n * 8;
      const q0 = this.quads[o];
      const q1 = this.quads[o + 1];
      const q2 = this.quads[o + 2];
      const q3 = this.quads[o + 3];
      const s = this.quads[o + 4];
      const dir = this.quads[o + 5];
      const d = this.quads[o + 6];
      if (d === 1 && dir > 0 && sv.flat[q0] === s && sv.flat[q1] === s && sv.flat[q2] === s && sv.flat[q3] === s) {
        const cell = this.quads[o + 7];
        fm[cell] = s;
        const y = Math.floor(cell / (CS * CS));
        if (y < flatLo) flatLo = y;
        if (y > flatHi) flatHi = y;
        continue;
      }
      bld.ensure(9, 24);
      const o0 = this.outVert(q0);
      const o1 = this.outVert(q1);
      const o2 = this.outVert(q2);
      const o3 = this.outVert(q3);
      const m0 = this.edgeMid(o0, o1);
      const m1 = this.edgeMid(o1, o2);
      const m2 = this.edgeMid(o2, o3);
      const m3 = this.edgeMid(o3, o0);
      const idx = bld.idx;
      let t = bld.ni;
      if (m0 < 0 && m1 < 0 && m2 < 0 && m3 < 0) {
        // split along the shorter diagonal
        const d02 = (sv.sx[q2] - sv.sx[q0]) ** 2 + (sv.sy[q2] - sv.sy[q0]) ** 2 + (sv.sz[q2] - sv.sz[q0]) ** 2;
        const d13 = (sv.sx[q3] - sv.sx[q1]) ** 2 + (sv.sy[q3] - sv.sy[q1]) ** 2 + (sv.sz[q3] - sv.sz[q1]) ** 2;
        if (d02 <= d13) {
          if (dir > 0) {
            idx[t++] = o0;
            idx[t++] = o1;
            idx[t++] = o2;
            idx[t++] = o0;
            idx[t++] = o2;
            idx[t++] = o3;
          } else {
            idx[t++] = o0;
            idx[t++] = o2;
            idx[t++] = o1;
            idx[t++] = o0;
            idx[t++] = o3;
            idx[t++] = o2;
          }
        } else if (dir > 0) {
          idx[t++] = o0;
          idx[t++] = o1;
          idx[t++] = o3;
          idx[t++] = o1;
          idx[t++] = o2;
          idx[t++] = o3;
        } else {
          idx[t++] = o0;
          idx[t++] = o3;
          idx[t++] = o1;
          idx[t++] = o1;
          idx[t++] = o3;
          idx[t++] = o2;
        }
      } else {
        // a curved quad: fan from a rounded centre through the corners and edge midpoints
        const c = this.faceCentre(o0, o1, o2, o3);
        const ring = this.ring;
        let n = 0;
        ring[n++] = o0;
        if (m0 >= 0) ring[n++] = m0;
        ring[n++] = o1;
        if (m1 >= 0) ring[n++] = m1;
        ring[n++] = o2;
        if (m2 >= 0) ring[n++] = m2;
        ring[n++] = o3;
        if (m3 >= 0) ring[n++] = m3;
        for (let i = 0; i < n; i++) {
          const a = ring[i];
          const b = ring[i + 1 < n ? i + 1 : 0];
          idx[t++] = c;
          idx[t++] = dir > 0 ? a : b;
          idx[t++] = dir > 0 ? b : a;
        }
      }
      bld.ni = t;
    }
    // greedy-merge the flat tops, layer by layer
    for (let y = flatLo; y <= flatHi; y++) {
      const base = y * CS * CS;
      for (let z = 0; z < CS; z++) {
        for (let x = 0; x < CS; ) {
          const s = fm[base + z * CS + x];
          if (!s) {
            x++;
            continue;
          }
          let w = 1;
          while (x + w < CS && fm[base + z * CS + x + w] === s) w++;
          let h = 1;
          outer: while (z + h < CS) {
            const row = base + (z + h) * CS + x;
            for (let kk = 0; kk < w; kk++) if (fm[row + kk] !== s) break outer;
            h++;
          }
          for (let hh = 0; hh < h; hh++) fm.fill(0, base + (z + hh) * CS + x, base + (z + hh) * CS + x + w);
          const ci = s * 9;
          const r = COLOR_RGB[ci];
          const g = COLOR_RGB[ci + 1];
          const b = COLOR_RGB[ci + 2];
          const fl = (FLAGS[s] & 7) | FLAG_SMOOTH | FLAG_OCT;
          const y8 = (y + 2) * 8;
          // A fan from the centre through every grid point on the rim, so the rim has a vertex
          // wherever a neighbouring quad does (no T-junction cracks), counter-clockwise from above.
          const np = 2 * (w + h);
          bld.ensure(np + 1, np * 3);
          const c = bld.vert((2 * x + w + 2) * 4, y8, (2 * z + h + 2) * 4, 3 | UP_OCT, r, g, b, fl);
          const x0 = (x + 1) * 8;
          const z0 = (z + 1) * 8;
          const x1 = (x + w + 1) * 8;
          const z1 = (z + h + 1) * 8;
          for (let i = 0; i < h; i++) bld.vert(x0, y8, z0 + i * 8, 3 | UP_OCT, r, g, b, fl);
          for (let i = 0; i < w; i++) bld.vert(x0 + i * 8, y8, z1, 3 | UP_OCT, r, g, b, fl);
          for (let i = 0; i < h; i++) bld.vert(x1, y8, z1 - i * 8, 3 | UP_OCT, r, g, b, fl);
          for (let i = 0; i < w; i++) bld.vert(x1 - i * 8, y8, z0, 3 | UP_OCT, r, g, b, fl);
          const idx = bld.idx;
          let t = bld.ni;
          for (let i = 0; i < np; i++) {
            idx[t++] = c;
            idx[t++] = c + 1 + i;
            idx[t++] = c + 1 + ((i + 1) % np);
          }
          bld.ni = t;
          if (y8 < this.minY8) this.minY8 = y8;
          if (y8 > this.maxY8) this.maxY8 = y8;
          x += w;
        }
      }
    }
  }

  /**
   * Midpoint of a smooth edge, or -1 when the surface is nearly flat along it. Phong
   * tessellation: the average of the midpoint projected onto both ends' tangent planes, so
   * curved surfaces bulge into rounder shapes. Worked out from the stored (quantised) vertices
   * only, so it comes out the same in both chunks at a border.
   */
  private edgeMid(a: number, b: number): number {
    if (this.splitCos > 1) return -1;
    const key = a < b ? a * 2097152 + b : b * 2097152 + a;
    const got = this.mids.get(key);
    if (got !== undefined) return got;
    const bld = this.opaque;
    const pos = bld.pos;
    const col = bld.col;
    const wa = pos[a * 4 + 3];
    const wb = pos[b * 4 + 3];
    octDecode(wa, NA);
    octDecode(wb, NB);
    if (NA[0] * NB[0] + NA[1] * NB[1] + NA[2] * NB[2] >= this.splitCos) {
      this.mids.set(key, -1);
      return -1;
    }
    const ax = pos[a * 4];
    const ay = pos[a * 4 + 1];
    const az = pos[a * 4 + 2];
    const bx = pos[b * 4];
    const by = pos[b * 4 + 1];
    const bz = pos[b * 4 + 2];
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const mz = (az + bz) / 2;
    const da = (mx - ax) * NA[0] + (my - ay) * NA[1] + (mz - az) * NA[2];
    const db = (mx - bx) * NB[0] + (my - by) * NB[1] + (mz - bz) * NB[2];
    const k = PHONG * 0.5;
    const y8 = Math.round(my - k * (da * NA[1] + db * NB[1]));
    if (y8 < this.minY8) this.minY8 = y8;
    if (y8 > this.maxY8) this.maxY8 = y8;
    const v = bld.vert(
      Math.round(mx - k * (da * NA[0] + db * NB[0])),
      y8,
      Math.round(mz - k * (da * NA[2] + db * NB[2])),
      (((wa & 3) + (wb & 3) + 1) >> 1) | octCode(NA[0] + NB[0], NA[1] + NB[1], NA[2] + NB[2]),
      (col[a * 4] + col[b * 4] + 1) >> 1,
      (col[a * 4 + 1] + col[b * 4 + 1] + 1) >> 1,
      (col[a * 4 + 2] + col[b * 4 + 2] + 1) >> 1,
      col[a * 4 + 3],
    );
    this.mids.set(key, v);
    return v;
  }

  /** Rounded centre of a curved quad (Phong tessellation over its four corners). */
  private faceCentre(o0: number, o1: number, o2: number, o3: number): number {
    const bld = this.opaque;
    const pos = bld.pos;
    const col = bld.col;
    const cx = (pos[o0 * 4] + pos[o1 * 4] + pos[o2 * 4] + pos[o3 * 4]) / 4;
    const cy = (pos[o0 * 4 + 1] + pos[o1 * 4 + 1] + pos[o2 * 4 + 1] + pos[o3 * 4 + 1]) / 4;
    const cz = (pos[o0 * 4 + 2] + pos[o1 * 4 + 2] + pos[o2 * 4 + 2] + pos[o3 * 4 + 2]) / 4;
    let ox = 0;
    let oy = 0;
    let oz = 0;
    let ao = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    NS[0] = NS[1] = NS[2] = 0;
    for (const o of [o0, o1, o2, o3]) {
      const w = pos[o * 4 + 3];
      octDecode(w, NA);
      const d = (cx - pos[o * 4]) * NA[0] + (cy - pos[o * 4 + 1]) * NA[1] + (cz - pos[o * 4 + 2]) * NA[2];
      ox += d * NA[0];
      oy += d * NA[1];
      oz += d * NA[2];
      NS[0] += NA[0];
      NS[1] += NA[1];
      NS[2] += NA[2];
      ao += w & 3;
      r += col[o * 4];
      g += col[o * 4 + 1];
      b += col[o * 4 + 2];
    }
    const k = PHONG / 4;
    const y8 = Math.round(cy - k * oy);
    if (y8 < this.minY8) this.minY8 = y8;
    if (y8 > this.maxY8) this.maxY8 = y8;
    return bld.vert(
      Math.round(cx - k * ox),
      y8,
      Math.round(cz - k * oz),
      ((ao + 2) >> 2) | octCode(NS[0], NS[1], NS[2]),
      (r + 2) >> 2,
      (g + 2) >> 2,
      (b + 2) >> 2,
      col[o0 * 4 + 3],
    );
  }

  /** Output vertex for a smooth-pass vertex (created once, then shared). */
  private outVert(v: number): number {
    const sv = this.sv;
    if (sv.out[v] >= 0) return sv.out[v];
    const occ = sv.occ[v];
    const ao = occ <= 4 ? 3 : occ === 5 ? 2 : occ === 6 ? 1 : 0;
    const y8 = Math.round((sv.sy[v] + 1) * 8);
    if (y8 < this.minY8) this.minY8 = y8;
    if (y8 > this.maxY8) this.maxY8 = y8;
    const o = this.opaque.vert(
      Math.round((sv.sx[v] + 1) * 8),
      y8,
      Math.round((sv.sz[v] + 1) * 8),
      ao | octCode(sv.nx[v], sv.ny[v], sv.nz[v]),
      Math.round(sv.cr[v]),
      Math.round(sv.cg[v]),
      Math.round(sv.cb[v]),
      1 | FLAG_SMOOTH | FLAG_OCT,
    );
    sv.out[v] = o;
    return o;
  }
}
