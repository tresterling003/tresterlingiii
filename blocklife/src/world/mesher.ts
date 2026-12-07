// Greedy mesher with per-vertex ambient occlusion (after the 0fps.net articles).
// Runs inside the mesh workers. Everything is preallocated and reused between jobs.
//
// Vertex format (12 bytes):
//   position: Uint16 x4 = (x*8, y*8, z*8, face*4 + ao)   (local chunk coords in 1/8 block units)
//   color:    Uint8  x4 = (r, g, b, flags)               (flags: pattern | emissive)
import { B, COLOR_RGB, FLAGS, OPAQUE, TRANSPARENT } from './blocks';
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

const PX = CS + 2;
const PY = WH + 2;
const SX = 1;
const SZ = PX;
const SY = PX * PX;
/** Padded index of local (0,0,0). */
const ORIGIN = SY + SZ + SX;

export function pidx(x: number, y: number, z: number): number {
  return ((y + 1) * PX + (z + 1)) * PX + (x + 1);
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

  ensure(): void {
    if ((this.nv + 4) * 4 > this.pos.length) {
      const p = new Uint16Array(this.pos.length * 2);
      p.set(this.pos);
      this.pos = p;
      const c = new Uint8Array(this.col.length * 2);
      c.set(this.col);
      this.col = c;
    }
    if (this.ni + 6 > this.idx.length) {
      const i = new Uint32Array(this.idx.length * 2);
      i.set(this.idx);
      this.idx = i;
    }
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

export class Mesher {
  readonly pad = new Uint8Array(PX * PX * PY);
  private mask = new Int32Array(WH * CS);
  private opaque = new Builder();
  private trans = new Builder();
  private lo = [0, 0, 0];
  private hi = [CS, WH, CS];
  private p = [0, 0, 0];
  private minY8 = 0;
  private maxY8 = 0;

  /**
   * Copy the chunk and its 8 neighbours' borders into the padded volume.
   * `get` returns a chunk array or undefined when outside the world.
   */
  fill(cx: number, cz: number, get: (cx: number, cz: number) => Uint8Array | undefined): void {
    const pad = this.pad;
    // bottom padding is solid, top padding is air
    pad.fill(B.BEDROCK, 0, SY);
    pad.fill(0, (WH + 1) * SY, (WH + 2) * SY);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const data = get(cx + dx, cz + dz);
        const x0 = dx < 0 ? CS - 1 : 0;
        const x1 = dx > 0 ? 1 : CS;
        const z0 = dz < 0 ? CS - 1 : 0;
        const z1 = dz > 0 ? 1 : CS;
        const px = dx < 0 ? -1 : dx > 0 ? CS : 0;
        const pz = dz < 0 ? -1 : dz > 0 ? CS : 0;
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
        for (let d = 0; d < 3; d++) {
          this.sweep(d, 1);
          this.sweep(d, -1);
        }
      }
    }
    return {
      opaque: this.opaque.finish(),
      trans: this.trans.finish(),
      minY: this.maxY8 < 0 ? 0 : this.minY8 / 8,
      maxY: this.maxY8 < 0 ? 0 : this.maxY8 / 8,
    };
  }

  private sweep(d: number, dir: number): void {
    const pad = this.pad;
    const mask = this.mask;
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
    for (let s = this.lo[d]; s < this.hi[d]; s++) {
      let n = 0;
      let any = false;
      for (let j = 0; j < dv; j++) {
        let pi = ORIGIN + s * st0 + loU * stU + (loV + j) * stV;
        for (let i = 0; i < du; i++, pi += stU) {
          const a = pad[pi];
          if (a === 0) {
            mask[n++] = 0;
            continue;
          }
          const b = pad[pi + nOff];
          let visible: boolean;
          if (OPAQUE[a]) visible = OPAQUE[b] === 0;
          else visible = b !== a && OPAQUE[b] === 0;
          if (!visible) {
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

  private emit(d: number, u: number, v: number, dir: number, s: number, iu: number, jv: number, w: number, h: number, k: number): void {
    const block = k & 255;
    const ao = (k >> 8) & 255;
    const surf = (k >> 16) & 1;
    const face = d * 2 + (dir > 0 ? 0 : 1);
    const plane = dir > 0 ? s + 1 : s;
    const bld = TRANSPARENT[block] ? this.trans : this.opaque;
    bld.ensure();
    const ft = face === 2 ? 0 : face === 3 ? 2 : 1;
    const ci = block * 9 + ft * 3;
    const r = COLOR_RGB[ci];
    const g = COLOR_RGB[ci + 1];
    const bl = COLOR_RGB[ci + 2];
    const fl = FLAGS[block];
    // quad top (in y) for lowering water surfaces
    const topY = d === 1 ? plane : u === 1 ? iu + w : jv + h;
    const p = this.p;
    const base = bld.nv;
    const pos = bld.pos;
    const col = bld.col;
    for (let c = 0; c < 4; c++) {
      const cu = c === 0 || c === 3 ? iu : iu + w;
      const cv = c < 2 ? jv : jv + h;
      p[d] = plane;
      p[u] = cu;
      p[v] = cv;
      let y8 = p[1] * 8;
      if (surf && face !== 3 && p[1] === topY) y8 -= 1;
      const o = (base + c) * 4;
      pos[o] = p[0] * 8;
      pos[o + 1] = y8;
      pos[o + 2] = p[2] * 8;
      pos[o + 3] = face * 4 + ((ao >> (c * 2)) & 3);
      col[o] = r;
      col[o + 1] = g;
      col[o + 2] = bl;
      col[o + 3] = fl;
      if (y8 < this.minY8) this.minY8 = y8;
      if (y8 > this.maxY8) this.maxY8 = y8;
    }
    bld.nv += 4;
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
        idx[t++] = c0; idx[t++] = c1; idx[t++] = c3;
        idx[t++] = c1; idx[t++] = c2; idx[t++] = c3;
      } else {
        idx[t++] = c0; idx[t++] = c3; idx[t++] = c1;
        idx[t++] = c1; idx[t++] = c3; idx[t++] = c2;
      }
    } else if (dir > 0) {
      idx[t++] = c0; idx[t++] = c1; idx[t++] = c2;
      idx[t++] = c0; idx[t++] = c2; idx[t++] = c3;
    } else {
      idx[t++] = c0; idx[t++] = c2; idx[t++] = c1;
      idx[t++] = c0; idx[t++] = c3; idx[t++] = c2;
    }
    bld.ni = t;
  }
}
