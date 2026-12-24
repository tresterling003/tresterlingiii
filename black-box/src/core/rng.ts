/** Deterministic seeded random numbers. Same seed string, same sequence, on every device. */
export class Rng {
  private s: number;
  constructor(seed: string | number) {
    let h = 2166136261 >>> 0;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    this.s = h || 1;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
  shuffle<T>(a: readonly T[]): T[] {
    const r = [...a];
    for (let i = r.length - 1; i > 0; i--) { const j = this.int(0, i); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
  }
}
