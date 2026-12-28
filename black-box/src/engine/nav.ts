export interface Rect { x0: number; z0: number; x1: number; z1: number; /** Blocks teleporting past it, not just standing in it. */ wall?: boolean }
export interface Spot { x: number; z: number }
const inside = (q: Rect, x: number, z: number) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1;
/** Whether the straight line from a to b touches the rectangle. Exact, so that thin walls count too. */
function crosses(q: Rect, ax: number, az: number, bx: number, bz: number) {
  let a = 0, b = 1; for (const [p, d, lo, hi] of [[ax, bx - ax, q.x0, q.x1], [az, bz - az, q.z0, q.z1]]) {
    if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; } const s = (lo - p) / d, t = (hi - p) / d; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); if (a >= b) return false;
  } return true;
}
/** Keeps the player on the floor and out of the furniture, for walking and teleporting alike. */
export class Nav {
  /** Areas that block only sometimes, such as a closed door. */
  extra: (() => Rect | null)[] = [];
  /** The last place a head in a headset was that is not inside or behind a wall. */
  safe: Spot | null = null;
  /** How high the floor is. Only a stairwell has anything but 0. */
  height: (x: number, z: number) => number = () => 0;
  constructor(private rects: Rect[], readonly r = 0.2) {}
  private *all() { yield* this.rects; for (const f of this.extra) { const q = f(); if (q) yield q; } }
  free(x: number, z: number, r = this.r) { for (const q of this.all()) if (x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r) return false; return true; }
  /** How far from the nearest obstacle. Below zero is how deep inside one. */
  private gap(x: number, z: number) { let g = 9; for (const q of this.all()) g = Math.min(g, Math.max(q.x0 - x, x - q.x1, q.z0 - z, z - q.z1)); return g; }
  /** Moves with sliding along obstacles. Somebody who is already too close to one (they leaned over it, or a door swung into them)
   *  may only move along it or away from it, never further in. */
  move(p: Spot, dx: number, dz: number) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.05)); const ok = (x: number, z: number) => this.free(x, z) || (!this.free(p.x, p.z) && this.gap(x, z) >= this.gap(p.x, p.z) - 1e-6 && this.clear(p.x, p.z, x, z));
    for (let i = 0; i < n; i++) { if (dx && ok(p.x + dx / n, p.z)) p.x += dx / n; if (dz && ok(p.x, p.z + dz / n)) p.z += dz / n; }
  }
  /** Straight-line walkability, so nobody gets through a wall. A door that shut on somebody lets them out. */
  clear(x0: number, z0: number, x1: number, z1: number) { for (const q of this.all()) if (q.wall && !inside(q, x0, z0) && crosses(q, x0, z0, x1, z1)) return false; return true; }
  /** For a head, which goes wherever the person goes: gives the place to put it back to when it went into a wall or through one, or null. */
  hold(x: number, z: number): Spot | null {
    const s = this.safe; if (!s) { this.safe = { x, z }; return null; }
    if (this.clear(s.x, s.z, x, z)) { s.x = x; s.z = z; return null; } return { ...s };
  }
  /** Whether a spot can be walked to from one of the others when every door is open. For saves made where nobody should have been. */
  reaches(x: number, z: number, from: Spot[]) {
    const k = 0.2, seen = new Set<string>(), q: Spot[] = from.map(p => ({ ...p })), shut = (a: number, b: number) => this.rects.some(w => a > w.x0 - 0.1 && a < w.x1 + 0.1 && b > w.z0 - 0.1 && b < w.z1 + 0.1);
    while (q.length && seen.size < 20000) { const p = q.pop()!, id = Math.round(p.x / k) + ',' + Math.round(p.z / k); if (seen.has(id)) continue; seen.add(id); if (Math.hypot(p.x - x, p.z - z) < 0.45) return true; for (const [a, b] of [[k, 0], [-k, 0], [0, k], [0, -k]]) if (!shut(p.x + a, p.z + b)) q.push({ x: p.x + a, z: p.z + b }); }
    return false;
  }
}
