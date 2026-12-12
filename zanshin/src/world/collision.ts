import * as THREE from 'three';

export class Heightfield {
  readonly size: number;
  readonly res: number; // vertices per side
  readonly h: Float32Array;
  readonly cell: number;
  constructor(size: number, res: number, fn: (x: number, z: number) => number) {
    this.size = size;
    this.res = res;
    this.cell = size / (res - 1);
    this.h = new Float32Array(res * res);
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const x = -size / 2 + i * this.cell;
        const z = -size / 2 + j * this.cell;
        this.h[j * res + i] = fn(x, z);
      }
    }
  }
  /** Exact height on the rendered triangles. */
  heightAt(x: number, z: number): number {
    const fx = (x + this.size / 2) / this.cell;
    const fz = (z + this.size / 2) / this.cell;
    const i = Math.max(0, Math.min(this.res - 2, Math.floor(fx)));
    const j = Math.max(0, Math.min(this.res - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i));
    const v = Math.max(0, Math.min(1, fz - j));
    const r = this.res;
    const h00 = this.h[j * r + i], h10 = this.h[j * r + i + 1], h01 = this.h[(j + 1) * r + i], h11 = this.h[(j + 1) * r + i + 1];
    // PlaneGeometry triangulation: (a=00, b=01, d=10) and (b=01, c=11, d=10)
    if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
    return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  }
  normalAt(x: number, z: number, out: THREE.Vector3) {
    const e = this.cell * 0.5;
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }
}

export interface Box {
  minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number;
  /** false = not walkable on top (e.g. sloped roofs) */
  top?: boolean;
}
export interface Circle { x: number; z: number; r: number; minY: number; maxY: number; top?: boolean }

export interface WaterRegion { x: number; z: number; r: number; level: number; rx?: number; rz?: number }

export interface ResolveResult { blocked: boolean; nx: number; nz: number; wallTop: number }

const CELL = 16;

export class Collision {
  readonly hf: Heightfield;
  readonly boxes: Box[] = [];
  readonly circles: Circle[] = [];
  readonly water: WaterRegion[] = [];
  private grid = new Map<number, { b: Box[]; c: Circle[] }>();
  bounds: number;

  constructor(hf: Heightfield, bounds: number) {
    this.hf = hf;
    this.bounds = bounds;
  }

  private key(ix: number, iz: number) {
    return (ix + 512) * 4096 + (iz + 512);
  }
  private cellOf(ix: number, iz: number) {
    const k = this.key(ix, iz);
    let c = this.grid.get(k);
    if (!c) {
      c = { b: [], c: [] };
      this.grid.set(k, c);
    }
    return c;
  }

  addBox(b: Box) {
    this.boxes.push(b);
    for (let ix = Math.floor(b.minX / CELL); ix <= Math.floor(b.maxX / CELL); ix++)
      for (let iz = Math.floor(b.minZ / CELL); iz <= Math.floor(b.maxZ / CELL); iz++) this.cellOf(ix, iz).b.push(b);
    return b;
  }
  /** Box centred at (x, z) with size w × d, from y0 up to y1; rotated boxes are approximated by their AABB. */
  addBoxAt(x: number, z: number, w: number, d: number, y0: number, y1: number, rot = 0, top = true) {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
    return this.addBox({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, minY: y0, maxY: y1, top });
  }
  addCircle(c: Circle) {
    this.circles.push(c);
    for (let ix = Math.floor((c.x - c.r) / CELL); ix <= Math.floor((c.x + c.r) / CELL); ix++)
      for (let iz = Math.floor((c.z - c.r) / CELL); iz <= Math.floor((c.z + c.r) / CELL); iz++) this.cellOf(ix, iz).c.push(c);
    return c;
  }
  addWater(w: WaterRegion) {
    this.water.push(w);
  }

  private near(x: number, z: number) {
    return this.grid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)));
  }

  waterAt(x: number, z: number): number {
    let lvl = -Infinity;
    for (const w of this.water) {
      const dx = (x - w.x) / (w.rx ?? w.r), dz = (z - w.z) / (w.rz ?? w.r);
      if (dx * dx + dz * dz < 1) lvl = Math.max(lvl, w.level);
    }
    return lvl;
  }

  terrain(x: number, z: number) {
    return this.hf.heightAt(x, z);
  }

  /** Highest walkable surface at (x, z) that is not above y + step. */
  groundAt(x: number, z: number, y: number, step = 0.6): number {
    let g = this.hf.heightAt(x, z);
    const w = this.waterAt(x, z);
    if (w > g) g = w;
    const cell = this.near(x, z);
    if (cell) {
      for (const b of cell.b) {
        if (b.top === false) continue;
        if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY <= y + step && b.maxY > g) g = b.maxY;
      }
      for (const c of cell.c) {
        if (c.top === false) continue;
        const dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz <= c.r * c.r && c.maxY <= y + step && c.maxY > g) g = c.maxY;
      }
    }
    return g;
  }

  /** Lowest ceiling above y (for jumping into the underside of things). */
  ceilingAt(x: number, z: number, y: number, h: number): number {
    let ceil = Infinity;
    const cell = this.near(x, z);
    if (!cell) return ceil;
    for (const b of cell.b) {
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.minY >= y + h * 0.5 && b.minY < ceil) ceil = b.minY;
    }
    return ceil;
  }

  /**
   * Pushes a vertical capsule (radius r, from y to y+h) out of boxes and circles.
   * Mutates pos; returns the wall normal of the last blocking contact.
   */
  resolve(pos: THREE.Vector3, r: number, h: number, step = 0.6): ResolveResult {
    const res: ResolveResult = { blocked: false, nx: 0, nz: 0, wallTop: 0 };
    const seen = new Set<Box | Circle>();
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const cell = this.grid.get(this.key(Math.floor(pos.x / CELL) + ox, Math.floor(pos.z / CELL) + oz));
        if (!cell) continue;
        for (const b of cell.b) {
          if (seen.has(b)) continue;
          seen.add(b);
          if (pos.y + h <= b.minY || pos.y + step >= b.maxY) continue;
          const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
          const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
          let dx = pos.x - cx, dz = pos.z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            dx /= d; dz /= d;
            pos.x = cx + dx * r;
            pos.z = cz + dz * r;
          } else {
            // centre inside the box: push out along the shallowest axis
            const pl = pos.x - b.minX, pr = b.maxX - pos.x, pb = pos.z - b.minZ, pf = b.maxZ - pos.z;
            const m = Math.min(pl, pr, pb, pf);
            dx = dz = 0;
            if (m === pl) { pos.x = b.minX - r; dx = -1; }
            else if (m === pr) { pos.x = b.maxX + r; dx = 1; }
            else if (m === pb) { pos.z = b.minZ - r; dz = -1; }
            else { pos.z = b.maxZ + r; dz = 1; }
          }
          res.blocked = true;
          res.nx = dx;
          res.nz = dz;
          res.wallTop = Math.max(res.wallTop, b.maxY);
        }
        for (const c of cell.c) {
          if (seen.has(c)) continue;
          seen.add(c);
          if (pos.y + h <= c.minY || pos.y + step >= c.maxY) continue;
          let dx = pos.x - c.x, dz = pos.z - c.z;
          const d = Math.hypot(dx, dz);
          const rr = c.r + r;
          if (d >= rr) continue;
          if (d < 1e-5) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
          pos.x = c.x + dx * rr;
          pos.z = c.z + dz * rr;
          res.blocked = true;
          res.nx = dx;
          res.nz = dz;
          res.wallTop = Math.max(res.wallTop, c.maxY);
        }
      }
    }
    // world bounds (soft circle)
    const d = Math.hypot(pos.x, pos.z);
    if (d > this.bounds) {
      pos.x *= this.bounds / d;
      pos.z *= this.bounds / d;
      res.blocked = true;
      res.nx = -pos.x / d;
      res.nz = -pos.z / d;
      res.wallTop = 999;
    }
    return res;
  }

  /** Fraction (0..1) along a→b before hitting terrain or a box; used to keep the camera out of walls. */
  raycast(a: THREE.Vector3, b: THREE.Vector3): number {
    let best = 1;
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      if (y < this.hf.heightAt(x, z) + 0.3) { best = Math.min(best, (i - 1) / steps); break; }
    }
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
    const seen = new Set<Box>();
    for (let ix = Math.floor(minX / CELL); ix <= Math.floor(maxX / CELL); ix++) {
      for (let iz = Math.floor(minZ / CELL); iz <= Math.floor(maxZ / CELL); iz++) {
        const cell = this.grid.get(this.key(ix, iz));
        if (!cell) continue;
        for (const bx of cell.b) {
          if (seen.has(bx)) continue;
          seen.add(bx);
          // slab test
          let t0 = 0, t1 = best;
          const slabs: [number, number, number, number][] = [[a.x, dx, bx.minX, bx.maxX], [a.y, dy, bx.minY, bx.maxY], [a.z, dz, bx.minZ, bx.maxZ]];
          let hit = true;
          for (const [o, dd, mn, mx] of slabs) {
            if (Math.abs(dd) < 1e-6) {
              if (o < mn || o > mx) { hit = false; break; }
            } else {
              let ta = (mn - o) / dd, tb = (mx - o) / dd;
              if (ta > tb) [ta, tb] = [tb, ta];
              t0 = Math.max(t0, ta);
              t1 = Math.min(t1, tb);
              if (t0 > t1) { hit = false; break; }
            }
          }
          if (hit && t0 > 0.02) best = Math.min(best, t0);
        }
      }
    }
    return best;
  }
}
