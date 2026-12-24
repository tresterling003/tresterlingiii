import { clamp, lerp, noise2, smoothstep } from './rng';
import type { Rect } from './types';

/** Heightfield: 257 x 257 points, one metre apart, centred on 0,0. Sea level is 0. */
export const CELLS = 256, N = CELLS + 1, HALF = CELLS / 2;
/** The diorama is a disc. Outside EDIT_R the ground is held at RIM_H so it always meets the rock shell. */
export const WORLD_R = 124, EDIT_R = 117, RIM_H = -5;
export const MIN_H = -5, MAX_H = 48;

export type SculptMode = 'raise' | 'lower' | 'smooth' | 'flatten' | 'land';

export class Terrain {
  readonly heights = new Float32Array(N * N);
  readonly surface = new Uint8Array(N * N);
  /** 0 = free to sculpt, 1 = held firm under buildings and roads. Derived, never saved. */
  readonly hold = new Float32Array(N * N);

  heightAt(x: number, z: number): number {
    const gx = clamp(x + HALF, 0, CELLS - 1e-4), gz = clamp(z + HALF, 0, CELLS - 1e-4);
    const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz, i = iz * N + ix, h = this.heights;
    // Same diagonal the mesh uses, so feet and trunks meet the drawn ground exactly.
    const a = h[i]!, b = h[i + 1]!, c = h[i + N]!, d = h[i + N + 1]!;
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  slopeAt(x: number, z: number): number {
    const dx = this.heightAt(x + 1, z) - this.heightAt(x - 1, z), dz = this.heightAt(x, z + 1) - this.heightAt(x, z - 1);
    return Math.hypot(dx, dz) / 2;
  }

  /** Visit every grid point under a round brush with a soft 0..1 weight. Returns the touched area. */
  private brush(x: number, z: number, radius: number, visit: (i: number, w: number) => void, respectHold: boolean): Rect {
    const x0 = Math.max(0, Math.ceil(x - radius + HALF)), x1 = Math.min(CELLS, Math.floor(x + radius + HALF));
    const z0 = Math.max(0, Math.ceil(z - radius + HALF)), z1 = Math.min(CELLS, Math.floor(z + radius + HALF));
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const wx = ix - HALF, wz = iz - HALF, q = 1 - ((wx - x) ** 2 + (wz - z) ** 2) / (radius * radius);
        if (q <= 0) continue;
        const i = iz * N + ix;
        let w = q * q * (1 - smoothstep(EDIT_R - 6, EDIT_R, Math.hypot(wx, wz)));
        if (respectHold) w *= 1 - this.hold[i]!;
        if (w > 0.0005) visit(i, w);
      }
    }
    return { x0: x0 - HALF, z0: z0 - HALF, x1: x1 - HALF, z1: z1 - HALF };
  }

  /** `amount` is metres for raise/lower and a 0..1 blend for smooth/flatten. */
  sculpt(mode: SculptMode, x: number, z: number, radius: number, amount: number, level: number, before: (i: number) => void): Rect {
    const h = this.heights;
    const source = mode === 'smooth' ? h.slice() : h;
    return this.brush(x, z, radius, (i, w) => {
      before(i);
      let v = h[i]!;
      if (mode === 'raise') v += amount * w;
      else if (mode === 'lower') v -= amount * w;
      else if (mode === 'land') {
        // Grow a low, slightly ragged island out of the sea; never lowers what is there.
        const px = (i % N) - HALF, pz = Math.floor(i / N) - HALF, edge = w + 0.12 * noise2(px / 4, pz / 4, 17);
        const goal = lerp(MIN_H, 2.5 + 0.25 * noise2(px / 7, pz / 7, 18), smoothstep(0, 0.34, edge));
        if (goal > v) v += (goal - v) * clamp(amount, 0, 1);
      } else if (mode === 'flatten') v += (level - v) * clamp(amount * w, 0, 1);
      else {
        const avg = (source[i - 1]! + source[i + 1]! + source[i - N]! + source[i + N]!) / 4;
        v += (avg - v) * clamp(amount * w, 0, 1);
      }
      h[i] = clamp(v, MIN_H, MAX_H);
    }, true);
  }

  paint(x: number, z: number, radius: number, surface: number, before: (i: number) => void): Rect {
    return this.brush(x, z, radius, (i, w) => {
      if (w < 0.12) return;
      before(i);
      this.surface[i] = surface;
    }, false);
  }

  /** First point where a ray (world metres) meets the ground or, if asked, the sea. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, sea = true): { x: number; y: number; z: number; t: number } | null {
    const len = Math.hypot(dx, dy, dz);
    dx /= len; dy /= len; dz /= len;
    // Clip to the vertical cylinder of the diorama first.
    const a = dx * dx + dz * dz, b = ox * dx + oz * dz, c = ox * ox + oz * oz - WORLD_R * WORLD_R;
    let t0 = 0, t1 = 5000;
    if (a > 1e-9) {
      const disc = b * b - a * c;
      if (disc < 0) return null;
      t0 = Math.max(0, (-b - Math.sqrt(disc)) / a);
      t1 = (-b + Math.sqrt(disc)) / a;
    } else if (c > 0) return null;
    if (dy < -1e-6) t0 = Math.max(t0, (MAX_H + 1 - oy) / dy);
    const surf = (x: number, z: number) => (sea ? Math.max(0, this.heightAt(x, z)) : this.heightAt(x, z));
    let prev = t0;
    if (oy + dy * t0 < surf(ox + dx * t0, oz + dz * t0)) return null;
    for (let t = t0; t < t1;) {
      const y = oy + dy * t, gap = y - surf(ox + dx * t, oz + dz * t);
      if (gap <= 0) {
        let lo = prev, hi = t;
        for (let k = 0; k < 12; k++) {
          const m = (lo + hi) / 2;
          if (oy + dy * m > surf(ox + dx * m, oz + dz * m)) lo = m; else hi = m;
        }
        const x = ox + dx * hi, z = oz + dz * hi;
        return { x, y: surf(x, z), z, t: hi };
      }
      if (dy > 0 && y > MAX_H) return null;
      prev = t;
      t += Math.max(0.35, gap * 0.35);
    }
    return null;
  }
}
