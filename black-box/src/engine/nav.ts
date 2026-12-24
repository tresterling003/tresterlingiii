export interface Rect { x0: number; z0: number; x1: number; z1: number; /** Blocks teleporting past it, not just standing in it. */ wall?: boolean }
/** Keeps the player on the floor and out of the furniture, for walking and teleporting alike. */
export class Nav {
  /** Areas that block only sometimes, such as a closed door. */
  extra: (() => Rect | null)[] = [];
  constructor(private rects: Rect[], readonly r = 0.2) {}
  private *all() { yield* this.rects; for (const f of this.extra) { const q = f(); if (q) yield q; } }
  free(x: number, z: number, r = this.r) { for (const q of this.all()) if (x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r) return false; return true; }
  /** Moves with sliding along obstacles. */
  move(p: { x: number; z: number }, dx: number, dz: number) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.05));
    for (let i = 0; i < n; i++) {
      const stuck = !this.free(p.x, p.z);
      if (this.free(p.x + dx / n, p.z) || stuck) p.x += dx / n;
      if (this.free(p.x, p.z + dz / n) || stuck) p.z += dz / n;
    }
  }
  /** Straight-line walkability, so nobody teleports through walls. */
  clear(x0: number, z0: number, x1: number, z1: number) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.1);
    for (let i = 1; i <= n; i++) for (const q of this.all()) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (q.wall && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return false; }
    return true;
  }
}
