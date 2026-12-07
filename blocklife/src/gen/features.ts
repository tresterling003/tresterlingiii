// Shared generation features (stamps clipped to the chunk being generated).
import { B, OPAQUE } from '../world/blocks';
import { CS, WH, cidx } from '../world/constants';
import { hash3 } from './rng';

/** Write a block at world coords into the chunk `out` whose origin is (ox, oz). Clipped. */
export function put(out: Uint8Array, ox: number, oz: number, x: number, y: number, z: number, b: number): void {
  const lx = x - ox;
  const lz = z - oz;
  if (lx < 0 || lz < 0 || lx >= CS || lz >= CS || y < 0 || y >= WH) return;
  out[cidx(lx, y, lz)] = b;
}

/** Write only into air (or leaves). */
export function putSoft(out: Uint8Array, ox: number, oz: number, x: number, y: number, z: number, b: number): void {
  const lx = x - ox;
  const lz = z - oz;
  if (lx < 0 || lz < 0 || lx >= CS || lz >= CS || y < 0 || y >= WH) return;
  const i = cidx(lx, y, lz);
  const cur = out[i];
  if (cur === 0 || (!OPAQUE[cur] && cur !== B.WATER && cur !== B.GLASS)) out[i] = b;
}

/** Fill a box (inclusive min, exclusive max) clipped to the chunk. */
export function fillBox(
  out: Uint8Array,
  ox: number,
  oz: number,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  b: number,
): void {
  const ax = Math.max(x0, ox);
  const az = Math.max(z0, oz);
  const bx = Math.min(x1, ox + CS);
  const bz = Math.min(z1, oz + CS);
  const ay = Math.max(0, y0);
  const by = Math.min(WH, y1);
  for (let y = ay; y < by; y++)
    for (let z = az; z < bz; z++) for (let x = ax; x < bx; x++) out[cidx(x - ox, y, z - oz)] = b;
}

/**
 * Trees at half-block detail. r in [0,1) picks the kind and shape:
 * round oak (most), layered pine, or a low bush. Canopies get a noisy, rounded edge.
 */
export function placeTree(out: Uint8Array, ox: number, oz: number, x: number, y: number, z: number, r: number): void {
  const seed = Math.floor(r * 1e6);
  if (r < 0.58) {
    // round oak: thin trunk, a couple of branches, a lumpy ellipsoid canopy
    const trunk = 6 + Math.floor(r * 37) % 4;
    const rx = 3.4 + (r * 13 % 1) * 1.2;
    const ry = 2.8 + (r * 7 % 1) * 0.8;
    const cy = y + trunk + 1;
    const lobeX = (r * 29 % 1) < 0.5 ? 1 : -1;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const e = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + (dz * dz) / (rx * rx);
          const lx = dx - lobeX * 1.6;
          const e2 = (lx * lx) / 6.2 + ((dy + 1) * (dy + 1)) / 4 + (dz * dz) / 6.2;
          const jitter = (hash3(x + dx, cy + dy, z + dz, seed) - 0.5) * 0.36;
          if (Math.min(e, e2) < 1 + jitter) putSoft(out, ox, oz, x + dx, cy + dy, z + dz, B.LEAVES);
        }
      }
    }
    for (let i = 0; i < trunk + 1; i++) put(out, ox, oz, x, y + i, z, B.LOG);
    put(out, ox, oz, x + lobeX, y + trunk - 1, z, B.LOG);
    put(out, ox, oz, x - lobeX, y + trunk, z + 1, B.LOG);
  } else if (r < 0.86) {
    // layered pine: tiers that shrink toward the top
    const trunk = 10 + Math.floor(r * 53) % 4;
    const top = y + trunk + 2;
    for (let yy = y + 3; yy <= top; yy++) {
      const t = (yy - (y + 3)) / (top - (y + 3));
      const tier = (yy - y) % 3 === 0 ? 0.6 : 0;
      const rad = (1 - t) * 3.4 + tier + 0.4;
      for (let dz = -4; dz <= 4; dz++)
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.hypot(dx, dz) + (hash3(x + dx, yy, z + dz, seed) - 0.5) * 0.5;
          if (d <= rad) putSoft(out, ox, oz, x + dx, yy, z + dz, B.HEDGE);
        }
    }
    put(out, ox, oz, x, top + 1, z, B.HEDGE);
    for (let i = 0; i < trunk; i++) put(out, ox, oz, x, y + i, z, B.LOG);
  } else {
    // bush
    for (let dy = 0; dy <= 2; dy++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          const e = (dx * dx) / 5 + (dy * dy) / 4.5 + (dz * dz) / 5 + (hash3(x + dx, y + dy, z + dz, seed) - 0.5) * 0.4;
          if (e < 1) putSoft(out, ox, oz, x + dx, y + dy, z + dz, B.LEAVES);
        }
  }
}
