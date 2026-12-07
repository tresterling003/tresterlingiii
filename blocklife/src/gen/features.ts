// Shared generation features (stamps clipped to the chunk being generated).
import { B, OPAQUE } from '../world/blocks';
import { CS, WH, cidx } from '../world/constants';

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
  if (cur === 0 || (cur === B.LEAVES && b !== B.LEAVES) || (!OPAQUE[cur] && cur !== B.WATER && cur !== B.GLASS)) out[i] = b;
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

/** A chunky toy tree: log trunk and a rounded leaf blob. r in [0,1) varies the shape. */
export function placeTree(out: Uint8Array, ox: number, oz: number, x: number, y: number, z: number, r: number): void {
  const trunk = 4 + Math.floor(r * 3);
  const top = y + trunk;
  // leaves first so the trunk overwrites them
  for (let dy = -2; dy <= 1; dy++) {
    const rad = dy <= -1 ? 2 : 1;
    for (let dz = -rad; dz <= rad; dz++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) {
          // trim corners, keep a few for variety
          if (((dx * 7 + dz * 13 + dy * 5 + Math.floor(r * 97)) & 3) !== 0) continue;
        }
        putSoft(out, ox, oz, x + dx, top + dy, z + dz, B.LEAVES);
      }
    }
  }
  putSoft(out, ox, oz, x, top + 2, z, B.LEAVES);
  for (let i = 0; i < trunk; i++) put(out, ox, oz, x, y + i, z, B.LOG);
}
