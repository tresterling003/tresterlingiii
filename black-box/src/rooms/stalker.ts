/** Finds the way over one floor, round the furniture, on a 25 cm grid. Used both for walking and for how far a sound carries. */
export class Paths {
  static readonly S = 0.25;
  readonly w: number; readonly h: number; private free: Uint8Array;
  constructor(readonly x0: number, readonly z0: number, x1: number, z1: number) { this.w = Math.ceil((x1 - x0) / Paths.S); this.h = Math.ceil((z1 - z0) / Paths.S); this.free = new Uint8Array(this.w * this.h); }
  scan(ok: (x: number, z: number) => boolean) { for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) this.free[j * this.w + i] = ok(this.x0 + i * Paths.S, this.z0 + j * Paths.S) ? 1 : 0; }
  cell(x: number, z: number) { const i = Math.round((x - this.x0) / Paths.S), j = Math.round((z - this.z0) / Paths.S); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  /** The open cell nearest to a point, within a metre and a bit. */
  near(x: number, z: number, max = 5) { const c = this.cell(x, z); if (c < 0) return -1; if (this.free[c]) return c; const ci = c % this.w, cj = Math.floor(c / this.w); let best = -1, bd = 1e9; for (let b = -max; b <= max; b++) for (let a = -max; a <= max; a++) { const i = ci + a, j = cj + b; if (i < 0 || j < 0 || i >= this.w || j >= this.h || !this.free[j * this.w + i]) continue; const d = a * a + b * b; if (d < bd) { bd = d; best = j * this.w + i; } } return best; }
  at(c: number) { return { x: this.x0 + (c % this.w) * Paths.S, z: this.z0 + Math.floor(c / this.w) * Paths.S }; }
  /** Walking distance in metres from one point to everywhere. */
  flood(x: number, z: number, max = 5): Float32Array {
    const out = new Float32Array(this.w * this.h).fill(Infinity), s = this.near(x, z, max); if (s < 0) return out; const cost = new Int32Array(out.length).fill(1 << 29), B: number[][] = [[s]]; cost[s] = 0;
    for (let d = 0; d < B.length; d++) for (const c of B[d] ?? []) { if (cost[c] !== d) continue; out[c] = d * Paths.S / 5; const i = c % this.w, j = (c - i) / this.w; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= this.w || q >= this.h) continue; const n = q * this.w + p; if (!this.free[n] || (a && b && (!this.free[j * this.w + p] || !this.free[q * this.w + i]))) continue; const e = d + (a && b ? 7 : 5); if (e < cost[n]) { cost[n] = e; (B[e] ??= []).push(n); } } }
    return out;
  }
  dist(f: Float32Array, x: number, z: number) { const c = this.near(x, z, 3); return c < 0 ? Infinity : f[c]; }
  /** Straight line with nothing in the way. */
  line(x0: number, z0: number, x1: number, z1: number) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.12); for (let i = 1; i < n; i++) { const c = this.cell(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); if (c < 0 || !this.free[c]) return false; } return true; }
  /** The next point to walk to: a few steps down the slope, as far ahead as can be reached in a straight line. */
  next(f: Float32Array, x: number, z: number) {
    let c = this.near(x, z, 3); if (c < 0 || f[c] === Infinity) return null; let to = this.at(c);
    for (let k = 0; k < 7; k++) { const i = c % this.w, j = (c - i) / this.w; let best = f[c], n = -1; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= this.w || q >= this.h) continue; const v = f[q * this.w + p]; if (v < best - 1e-6) { best = v; n = q * this.w + p; } } if (n < 0) break; const t = this.at(n); if (k && !this.line(x, z, t.x, t.z)) break; c = n; to = t; }
    return to;
  }
}
