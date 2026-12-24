import { CELLS, HALF, N, type Terrain } from './terrain';
import type { Rect } from './types';

/** Walk cost per one-metre cell. 0 means nobody can walk there. */
const BLOCKED = 0, WALKWAY = 2, ROAD = 3, GROUND = 6, THICKET = 16;
const MAX_STEP = 1.15, WADE = -0.25;

export class NavGrid {
  readonly cost = new Uint8Array(CELLS * CELLS);
  /** Permanent features: 0 open, 1 road, 2 walkway, 3 solid, 4 bridge deck (walkable over water). */
  readonly fixed = new Uint8Array(CELLS * CELLS);
  readonly trees = new Uint8Array(CELLS * CELLS);
  version = 0;
  private g = new Float32Array(CELLS * CELLS);
  private from = new Int32Array(CELLS * CELLS);
  private stamp = new Int32Array(CELLS * CELLS);
  private closed = new Int32Array(CELLS * CELLS);
  private run = 0;

  cell(x: number, z: number): number {
    const ix = Math.floor(x + HALF), iz = Math.floor(z + HALF);
    return ix < 0 || iz < 0 || ix >= CELLS || iz >= CELLS ? -1 : iz * CELLS + ix;
  }
  walkable(x: number, z: number): boolean {
    const c = this.cell(x, z);
    return c >= 0 && this.cost[c]! > 0;
  }

  rebuild(terrain: Terrain, r: Rect = { x0: -HALF, z0: -HALF, x1: HALF, z1: HALF }): void {
    const h = terrain.heights;
    const x0 = Math.max(0, r.x0 + HALF - 1), x1 = Math.min(CELLS - 1, r.x1 + HALF);
    const z0 = Math.max(0, r.z0 + HALF - 1), z1 = Math.min(CELLS - 1, r.z1 + HALF);
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      const c = iz * CELLS + ix, i = iz * N + ix, f = this.fixed[c]!;
      if (f === 3) { this.cost[c] = BLOCKED; continue; }
      if (f === 4) { this.cost[c] = WALKWAY; continue; }
      const a = h[i]!, b = h[i + 1]!, d = h[i + N]!, e = h[i + N + 1]!;
      const lo = Math.min(a, b, d, e), hi = Math.max(a, b, d, e);
      if (hi - lo > MAX_STEP || (a + b + d + e) / 4 < WADE) this.cost[c] = BLOCKED;
      else this.cost[c] = f === 2 ? WALKWAY : f === 1 ? ROAD : this.trees[c] ? THICKET : GROUND + Math.round((hi - lo) * 6);
    }
    this.version++;
  }

  /** Closest walkable point, searching outward in rings. */
  nearest(x: number, z: number, maxR = 40): { x: number; z: number } | null {
    if (this.walkable(x, z)) return { x, z };
    for (let r = 1; r <= maxR; r++) {
      const n = Math.max(8, r * 6);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.walkable(px, pz)) return { x: px, z: pz };
      }
    }
    return null;
  }

  /** Every cell that can be walked to from a point, found in one sweep. 1 = reachable. */
  reachableFrom(x: number, z: number): Uint8Array {
    const seen = new Uint8Array(CELLS * CELLS), start = this.cell(x, z);
    if (start < 0 || !this.cost[start]) return seen;
    const queue = [start];
    seen[start] = 1;
    while (queue.length) {
      const c = queue.pop()!, cx = c % CELLS;
      for (const n of [c - CELLS, c + CELLS, cx > 0 ? c - 1 : -1, cx < CELLS - 1 ? c + 1 : -1]) {
        if (n >= 0 && n < seen.length && !seen[n] && this.cost[n]) { seen[n] = 1; queue.push(n); }
      }
    }
    return seen;
  }

  /** A* over the grid, then straightened. Returns flat x,z pairs after the start, or null if cut off. */
  path(sx: number, sz: number, tx: number, tz: number): number[] | null {
    const s = this.nearest(sx, sz, 6), t = this.nearest(tx, tz, 6);
    if (!s || !t) return null;
    const start = this.cell(s.x, s.z), goal = this.cell(t.x, t.z);
    if (start === goal) return [t.x, t.z];
    const run = ++this.run, { g, from, stamp, closed, cost } = this;
    const gx = goal % CELLS, gz = (goal / CELLS) | 0;
    const guess = (c: number) => {
      const dx = Math.abs((c % CELLS) - gx), dz = Math.abs(((c / CELLS) | 0) - gz);
      return WALKWAY * (Math.max(dx, dz) + 0.414 * Math.min(dx, dz));
    };
    const heap: number[] = [], keys: number[] = [];
    const push = (c: number, k: number) => {
      let i = heap.length;
      heap.push(c); keys.push(k);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (keys[p]! <= k) break;
        heap[i] = heap[p]!; keys[i] = keys[p]!; i = p;
      }
      heap[i] = c; keys[i] = k;
    };
    const pop = () => {
      const top = heap[0]!, c = heap.pop()!, k = keys.pop()!, n = heap.length;
      if (n) {
        let i = 0;
        for (;;) {
          let j = 2 * i + 1;
          if (j >= n) break;
          if (j + 1 < n && keys[j + 1]! < keys[j]!) j++;
          if (keys[j]! >= k) break;
          heap[i] = heap[j]!; keys[i] = keys[j]!; i = j;
        }
        heap[i] = c; keys[i] = k;
      }
      return top;
    };
    g[start] = 0; stamp[start] = run; from[start] = -1;
    push(start, guess(start));
    let found = false;
    while (heap.length) {
      const c = pop();
      if (closed[c] === run) continue;
      closed[c] = run;
      if (c === goal) { found = true; break; }
      const cx = c % CELLS, cz = (c / CELLS) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= CELLS || nz >= CELLS) continue;
        const n = nz * CELLS + nx, w = cost[n]!;
        if (!w || closed[n] === run) continue;
        if (dx && dz && (!cost[cz * CELLS + nx] || !cost[nz * CELLS + cx])) continue;
        const d = g[c]! + w * (dx && dz ? 1.414 : 1);
        if (stamp[n] === run && d >= g[n]!) continue;
        g[n] = d; stamp[n] = run; from[n] = c;
        push(n, d + guess(n));
      }
    }
    if (!found) return null;
    const cells: number[] = [];
    for (let c = goal; c !== -1; c = from[c]!) cells.push(c);
    cells.reverse();
    const px = (c: number) => (c % CELLS) - HALF + 0.5, pz = (c: number) => ((c / CELLS) | 0) - HALF + 0.5;
    const out: number[] = [];
    let a = 0;
    while (a < cells.length - 1) {
      let b = a + 1;
      while (b + 1 < cells.length && b - a < 24 && this.clear(cells[a]!, cells[b + 1]!)) b++;
      out.push(px(cells[b]!), pz(cells[b]!));
      a = b;
    }
    out[out.length - 2] = t.x; out[out.length - 1] = t.z;
    return out;
  }

  /** Whether a straight line stays on ground no worse than its two ends. */
  private clear(a: number, b: number): boolean {
    const ax = (a % CELLS) + 0.5, az = ((a / CELLS) | 0) + 0.5, bx = (b % CELLS) + 0.5, bz = ((b / CELLS) | 0) + 0.5;
    const worst = Math.max(this.cost[a]!, this.cost[b]!), n = Math.ceil(Math.hypot(bx - ax, bz - az) * 3);
    for (let i = 1; i < n; i++) {
      const t = i / n, w = this.cost[Math.floor(az + (bz - az) * t) * CELLS + Math.floor(ax + (bx - ax) * t)]!;
      if (!w || w > worst) return false;
    }
    return true;
  }
}
